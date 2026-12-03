/**
 * The welcome and closing recordings (1.19.37): a chosen file (MP3, M4A, WAV…) or one recorded here,
 * turned into a mono 16-bit WAV at the sermon recordings' rate, which the desktop app keeps.
 */
export const SOUND_RATE = 32000;

export function monoWav(samples: Float32Array, rate = SOUND_RATE): Uint8Array {
  const bytes = samples.length * 2;
  const view = new DataView(new ArrayBuffer(44 + bytes));
  const text = (at: number, s: string) => [...s].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
  text(0, 'RIFF');
  view.setUint32(4, 36 + bytes, true);
  text(8, 'WAVEfmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  text(36, 'data');
  view.setUint32(40, bytes, true);
  for (let i = 0; i < samples.length; i++) view.setInt16(44 + i * 2, Math.round(Math.max(-1, Math.min(1, samples[i])) * 32767), true);
  return new Uint8Array(view.buffer);
}

/** Any sound file the computer can play, as a mono WAV (silence at either end trimmed) */
export async function toMonoWav(file: ArrayBuffer, rate = SOUND_RATE): Promise<{ wav: Uint8Array; seconds: number }> {
  let audio: AudioBuffer;
  try {
    audio = await new OfflineAudioContext(1, 1, rate).decodeAudioData(file.slice(0));
  } catch {
    throw new Error('That file couldn’t be read as sound. Choose an MP3, M4A or WAV file.');
  }
  const mono = new Float32Array(audio.length);
  for (let c = 0; c < audio.numberOfChannels; c++) {
    const d = audio.getChannelData(c);
    for (let i = 0; i < d.length; i++) mono[i] += d[i] / audio.numberOfChannels;
  }
  // Trim silence (quieter than about -50 dB) at the start and end, keeping a tenth of a second
  const quiet = 0.003;
  let a = 0;
  let b = mono.length;
  while (a < b && Math.abs(mono[a]) < quiet) a++;
  while (b > a && Math.abs(mono[b - 1]) < quiet) b--;
  const pad = Math.round(rate * 0.1);
  const out = mono.subarray(Math.max(0, a - pad), Math.min(mono.length, b + pad));
  if (out.length < rate / 2) throw new Error('That sound is too short, or silent');
  return { wav: monoWav(out, rate), seconds: out.length / rate };
}

/** Records from the computer's microphone until `stop` is called; resolves with the recording's bytes */
export async function recordHere(): Promise<{ stop: () => Promise<ArrayBuffer>; cancel: () => void; level: () => number }> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
  const recorder = new MediaRecorder(stream);
  const chunks: Blob[] = [];
  recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  const context = new AudioContext();
  const analyser = context.createAnalyser();
  context.createMediaStreamSource(stream).connect(analyser);
  const data = new Float32Array(analyser.fftSize);
  recorder.start(250);
  const end = () => {
    stream.getTracks().forEach((t) => t.stop());
    void context.close();
  };
  return {
    level: () => {
      analyser.getFloatTimeDomainData(data);
      let peak = 0;
      for (const v of data) peak = Math.max(peak, Math.abs(v));
      return peak;
    },
    cancel: () => {
      recorder.stop();
      end();
    },
    stop: () =>
      new Promise((resolve) => {
        recorder.onstop = () => {
          end();
          void new Blob(chunks, { type: recorder.mimeType }).arrayBuffer().then(resolve);
        };
        recorder.stop();
      }),
  };
}
