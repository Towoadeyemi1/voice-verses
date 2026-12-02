/**
 * The preacher's voice from a paired device (1.19.32, approved mock-up docs/design/pulpit-connection.html,
 * screens 4 and 5): a preacher's laptop or iPad sends the sound of a microphone on the preacher to the
 * booth (POST /api/v1/audio), and the booth listens to it as it would to the desk. The booth chooses:
 * the desk, the device, or the desk with the device taking over when the desk goes quiet. Detection's
 * rule is unchanged: on the screens by itself only when said outright or 99% sure.
 */
import { desktop } from '@/lib/desktop';

export type ListenFrom = 'desk' | 'device' | 'desk-then-device';
const KEY = 'voice-verses-listen-from';
export const LISTEN_FROM_CHANGED = 'voice-verses-listen-from-changed';
/** What listening hears now, for the live screen: { from, device } */
export const LISTENING_TO = 'voice-verses-listening-to';

export function loadListenFrom(): ListenFrom {
  try {
    const v = localStorage.getItem(KEY);
    return v === 'device' || v === 'desk-then-device' ? v : 'desk';
  } catch {
    return 'desk';
  }
}
export function saveListenFrom(v: ListenFrom): void {
  localStorage.setItem(KEY, v);
  window.dispatchEvent(new Event(LISTEN_FROM_CHANGED));
  // Listening that is running starts again with it (SPEECH_INPUT_CHANGED)
  window.dispatchEvent(new Event('voice-verses-speech-input-changed'));
}

// ---- The device's sound, as it arrives ----
type Frame = (samples: Float32Array) => void;
const listeners = new Set<Frame>();
let device: string | null = null;
/** The last device that sent its sound (to name it once it has stopped) */
let lastName: string | null = null;
let lastFrame = 0;
let started = false;

function start() {
  if (started || !desktop?.api?.onAudio) return;
  started = true;
  desktop.api.onAudio((m) => {
    if (m.type === 'start') device = lastName = m.device;
    if (m.type === 'stop' && device === m.device) device = null;
    if (m.type !== 'pcm' || !m.pcm) return;
    device = lastName = m.device;
    lastFrame = Date.now();
    const bytes = m.pcm;
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const out = new Float32Array(bytes.byteLength >> 1);
    for (let i = 0; i < out.length; i++) out[i] = view.getInt16(i * 2, true) / 32768;
    for (const l of listeners) l(out);
  });
}

/** Hear the device's sound (16 kHz mono); returns the way to stop */
export function onDeviceSound(fn: Frame): () => void {
  start();
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** The device sending sound now, and whether it has sent any in the last few seconds */
export function deviceSound(): { device: string | null; name: string | null; flowing: boolean; lastFrame: number } {
  start();
  return { device, name: device ?? lastName, flowing: Date.now() - lastFrame < 3000, lastFrame };
}

// ---- What listening hears now (set by the speech provider) ----
let hearing: { from: 'desk' | 'device'; device: string | null } | null = null;
export function setHearing(next: { from: 'desk' | 'device'; device: string | null } | null): void {
  if (hearing?.from === next?.from && hearing?.device === next?.device) return;
  hearing = next;
  window.dispatchEvent(new CustomEvent(LISTENING_TO, { detail: next }));
}
export const listeningTo = () => hearing;
