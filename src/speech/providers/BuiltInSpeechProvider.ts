import { desktop, SpeechWorkerEvent } from '@/lib/desktop';
import {
  ISpeechProvider,
  TranscriptCallback,
  VolumeCallback,
  ErrorCallback,
  SpeechEngineType,
} from '../ISpeechProvider';
import { channelCountOf, createChannelCapture, openMicrophone, explainMicrophoneError } from '../audioInput';
import { deviceSound, loadListenFrom, onDeviceSound, setHearing, type ListenFrom } from '../remoteVoice';
import { RECORD_RATE, SermonRecording } from '../sermonRecording';

interface BuiltInProviderConfig {
  audioDeviceId: string | null;
  audioDeviceName?: string | null;
  /** One channel of a multichannel input (e.g. the pulpit mic in a desk feed), or null */
  audioChannel: number | null;
}

interface BuiltInProviderCallbacks {
  onTranscript: (text: string, isFinal: boolean) => void;
  onVolumeUpdate: (volume: number) => void;
  onError: (err: Error) => void;
}

const SAMPLE_RATE = 16000;
const CHUNK = SAMPLE_RATE / 10; // send 100 ms at a time
/** Desk then device: the desk counts as quiet below this level, for this long (1.19.32) */
const QUIET_LEVEL = 3;
const QUIET_MS = 10_000;
/** …and is back when it has been above it for this long */
const BACK_MS = 1_000;

/**
 * Built-in on-device speech recognition (desktop app only).
 *
 * Captures the microphone at 16 kHz and streams it to the speech worker in the
 * Electron main process (electron/speech), which runs voice activity detection
 * and NVIDIA Parakeet locally. No internet connection or API key is needed.
 */
export class BuiltInSpeechProvider implements ISpeechProvider {
  private session: number | null = null;
  private stream: MediaStream | null = null;
  private audioContext: AudioContext | null = null;
  private unsubscribe: (() => void) | null = null;
  private buffer = new Float32Array(CHUNK);
  private buffered = 0;
  private connected = false;
  /** Where the preacher's voice comes from (1.19.32): the desk, a paired device, or the desk then the device */
  private from: ListenFrom = 'desk';
  private hearing: 'desk' | 'device' = 'desk';
  private deskLoudAt = Date.now();
  private deskLoudSince = 0;
  private stopDevice: (() => void) | null = null;
  private muted = false;
  /** The sermon kept for After the service (1.19.34): what the engine hears, at 32 kHz */
  private recording: SermonRecording | null = null;
  private recordContext: AudioContext | null = null;
  /** Seconds of sound sent to the engine, to line its sentences up with the recording */
  private sentSamples = 0;

  private transcriptCallback: TranscriptCallback;
  private volumeCallback: VolumeCallback;
  private errorCallback: ErrorCallback;

  constructor(
    private config: BuiltInProviderConfig,
    callbacks: BuiltInProviderCallbacks,
  ) {
    this.transcriptCallback = callbacks.onTranscript;
    this.volumeCallback = callbacks.onVolumeUpdate;
    this.errorCallback = callbacks.onError;
  }

  static isSupported(): boolean {
    return desktop !== null;
  }

  getEngineType(): SpeechEngineType {
    return 'builtin';
  }

  isConnected(): boolean {
    return this.connected;
  }

  onTranscript(cb: TranscriptCallback): void {
    this.transcriptCallback = cb;
  }

  onVolumeUpdate(cb: VolumeCallback): void {
    this.volumeCallback = cb;
  }

  onError(cb: ErrorCallback): void {
    this.errorCallback = cb;
  }

  setMicrophoneMuted(muted: boolean): void {
    this.muted = muted;
    this.stream?.getAudioTracks().forEach((track) => {
      track.enabled = !muted;
    });
  }

  async init(): Promise<void> {
    if (!desktop) {
      throw new Error('Built-in speech recognition is only available in the Voice Verses desktop app.');
    }
    try {
      this.unsubscribe = desktop.speech.onEvent((event) => this.handleEvent(event));
      // Loads the model on first use (a few seconds)
      this.session = await desktop.speech.start('live');

      this.from = loadListenFrom();
      this.hearing = this.from === 'device' ? 'device' : 'desk';
      this.deskLoudAt = Date.now();
      if (this.from !== 'desk') this.stopDevice = onDeviceSound((frame) => this.deviceFrame(frame));
      this.announce();
      this.sentSamples = 0;
      this.recording = await SermonRecording.begin(this.from === 'device' ? 'device' : 'desk');
      if (this.from === 'device') {
        // Only the device: no microphone on this computer
        this.connected = true;
        return;
      }

      this.stream = await openMicrophone({ deviceId: this.config.audioDeviceId, deviceName: this.config.audioDeviceName, channel: this.config.audioChannel });

      // The browser resamples the microphone to the model's 16 kHz
      this.audioContext = new AudioContext({ sampleRate: SAMPLE_RATE });
      const source = this.audioContext.createMediaStreamSource(this.stream);
      const capture = await createChannelCapture(
        this.audioContext,
        source,
        channelCountOf(this.stream),
        this.config.audioChannel ?? 0,
      );
      capture.port.onmessage = (e: MessageEvent<Float32Array>) => this.deskFrame(e.data);

      // The same input again at the recording's rate, for a clearer sermon than the engine needs
      if (this.recording) {
        this.recordContext = new AudioContext({ sampleRate: RECORD_RATE });
        const keep = await createChannelCapture(this.recordContext, this.recordContext.createMediaStreamSource(this.stream), channelCountOf(this.stream), this.config.audioChannel ?? 0);
        keep.port.onmessage = (e: MessageEvent<Float32Array>) => {
          if (this.hearing === 'desk') this.recording?.push(e.data);
        };
      }

      this.connected = true;
    } catch (error) {
      this.disconnect();
      throw new Error(error instanceof DOMException ? explainMicrophoneError(error) : error instanceof Error ? error.message : 'Could not start built-in speech recognition');
    }
  }

  private announce(): void {
    setHearing({ from: this.hearing, device: this.hearing === 'device' ? deviceSound().device : null });
  }

  /** The desk's sound: heard unless the device has taken over (desk then device, after 10 s of quiet) */
  private deskFrame(frame: Float32Array): void {
    if (this.from === 'desk-then-device') {
      const now = Date.now();
      let sum = 0;
      for (let i = 0; i < frame.length; i++) sum += frame[i] * frame[i];
      const loud = Math.sqrt(sum / frame.length) * 1000 >= QUIET_LEVEL;
      if (loud) {
        this.deskLoudAt = now;
        this.deskLoudSince ||= now;
      } else this.deskLoudSince = 0;
      if (this.hearing === 'desk' && now - this.deskLoudAt > QUIET_MS && deviceSound().flowing) {
        this.hearing = 'device';
        this.announce();
      } else if (this.hearing === 'device' && (this.deskLoudSince && now - this.deskLoudSince >= BACK_MS || !deviceSound().flowing)) {
        this.hearing = 'desk';
        this.announce();
      }
    }
    if (this.hearing === 'desk') this.handleFrame(frame);
  }

  /** The paired device's sound (the preacher's own microphone) */
  private deviceFrame(frame: Float32Array): void {
    if (this.hearing !== 'device' || this.muted) return;
    this.announce();
    this.recording?.push16k(frame);
    this.handleFrame(frame);
  }

  private handleFrame(frame: Float32Array): void {
    let sum = 0;
    for (let i = 0; i < frame.length; i++) sum += frame[i] * frame[i];
    this.volumeCallback?.(Math.min(100, Math.floor(Math.sqrt(sum / frame.length) * 1000)));

    let offset = 0;
    while (offset < frame.length) {
      const n = Math.min(CHUNK - this.buffered, frame.length - offset);
      this.buffer.set(frame.subarray(offset, offset + n), this.buffered);
      this.buffered += n;
      offset += n;
      if (this.buffered === CHUNK && this.session !== null) {
        desktop!.speech.sendAudio(this.session, this.buffer.slice());
        this.sentSamples += CHUNK;
        this.buffered = 0;
      }
    }
  }

  private handleEvent(event: SpeechWorkerEvent): void {
    if (event.session !== undefined && event.session !== this.session) return;
    switch (event.type) {
      case 'partial':
        this.transcriptCallback?.(event.text, false);
        break;
      case 'final':
        this.transcriptCallback?.(event.text, true);
        if (this.recording) {
          // The engine's clock (sound sent to it) against the recording's
          const offset = this.recording.now() - this.sentSamples / SAMPLE_RATE;
          this.recording.line(event.text, event.start + offset, event.end + offset);
        }
        break;
      case 'error':
        this.errorCallback?.(new Error(event.message));
        break;
    }
  }

  disconnect(): void {
    void this.recording?.end();
    this.recording = null;
    this.recordContext?.close().catch(() => {});
    this.recordContext = null;
    this.stopDevice?.();
    this.stopDevice = null;
    setHearing(null);
    if (this.session !== null) desktop?.speech.stop(this.session);
    this.session = null;
    this.unsubscribe?.();
    this.unsubscribe = null;
    this.stream?.getTracks().forEach((track) => track.stop());
    this.stream = null;
    this.audioContext?.close().catch(() => {});
    this.audioContext = null;
    this.buffered = 0;
    this.connected = false;
  }
}
