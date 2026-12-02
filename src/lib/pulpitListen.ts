/**
 * Listen with this computer (1.19.32, approved mock-up docs/design/pulpit-connection.html, screen 4):
 * on the preacher's computer, a microphone on the preacher (a clip-on, wired or wireless, or this
 * computer's own) is sent to the booth as 16 kHz mono 16-bit sound, 100 ms at a time. The booth does
 * the listening. Kept here, not in a page, so it goes on whatever page the preacher opens. Never
 * started by itself: the preacher switches it on.
 */
import { desktop } from '@/lib/desktop';
import { channelCountOf, createChannelCapture, explainMicrophoneError, openMicrophone } from '@/speech/audioInput';

const MIC_KEY = 'voice-verses-pulpit-mic';
const RATE = 16000;
const CHUNK = RATE / 10;
export const PULPIT_LISTEN_CHANGED = 'voice-verses-pulpit-listen-changed';

export interface PulpitMic {
  deviceId: string | null;
  name: string | null;
}

let on = false;
let level = 0;
let problem: string | null = null;
let stream: MediaStream | null = null;
let context: AudioContext | null = null;
const buffer = new Int16Array(CHUNK);
let filled = 0;

const changed = () => window.dispatchEvent(new Event(PULPIT_LISTEN_CHANGED));

export function loadPulpitMic(): PulpitMic {
  try {
    const v = JSON.parse(localStorage.getItem(MIC_KEY) || 'null');
    return v && typeof v === 'object' ? { deviceId: v.deviceId ?? null, name: v.name ?? null } : { deviceId: null, name: null };
  } catch {
    return { deviceId: null, name: null };
  }
}
export function savePulpitMic(mic: PulpitMic): void {
  localStorage.setItem(MIC_KEY, JSON.stringify(mic));
  if (on) void start();
  changed();
}

export const pulpitListen = () => ({ on, level, problem, mic: loadPulpitMic() });

function frame(samples: Float32Array) {
  let sum = 0;
  for (let i = 0; i < samples.length; i++) {
    const x = Math.max(-1, Math.min(1, samples[i]));
    sum += x * x;
    buffer[filled++] = x < 0 ? x * 0x8000 : x * 0x7fff;
    if (filled === CHUNK) {
      desktop?.booth?.audio(new Uint8Array(buffer.buffer.slice(0)));
      filled = 0;
    }
  }
  const next = Math.min(100, Math.floor(Math.sqrt(sum / samples.length) * 1000));
  // The meter: often enough to move, not on every frame
  if (Math.abs(next - level) > 2) {
    level = next;
    changed();
  }
}

function release() {
  stream?.getTracks().forEach((t) => t.stop());
  stream = null;
  void context?.close().catch(() => {});
  context = null;
  filled = 0;
  level = 0;
}

/** Starts (or restarts with the chosen microphone) */
export async function start(): Promise<void> {
  release();
  problem = null;
  try {
    if (!desktop?.booth) throw new Error('Listening with this computer needs the desktop app.');
    await desktop.microphone?.ask?.();
    const mic = loadPulpitMic();
    stream = await openMicrophone({ deviceId: mic.deviceId, deviceName: mic.name, channel: null });
    context = new AudioContext({ sampleRate: RATE });
    const source = context.createMediaStreamSource(stream);
    const capture = await createChannelCapture(context, source, channelCountOf(stream), 0);
    capture.port.onmessage = (e: MessageEvent<Float32Array>) => frame(e.data);
    on = true;
    await desktop.booth.listen(true);
    void desktop.setListening?.(true);
  } catch (e) {
    release();
    on = false;
    problem = e instanceof DOMException ? explainMicrophoneError(e) : e instanceof Error ? e.message : 'The microphone didn’t start.';
    void desktop?.booth?.listen(false);
  }
  changed();
}

export async function stop(): Promise<void> {
  on = false;
  release();
  await desktop?.booth?.listen(false);
  void desktop?.setListening?.(false);
  changed();
}
