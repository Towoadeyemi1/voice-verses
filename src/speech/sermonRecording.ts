/**
 * Keeping the sermon (After the service, 1.19.34). While the built-in engine listens, the sound it
 * hears is kept on this computer (electron/recordings.js) at 32 kHz, with every sentence it heard
 * and its time, and what went on the screens and when: the parts, the verses, songs and slides,
 * the sermon's points. After the service turns these into the podcast episode, the notes and the
 * transcript. Never while practising, and only with the feature on (Settings → Features).
 */
import { desktop } from '@/lib/desktop';
import { loadFeatures } from '@/lib/features';
import { practising } from '@/lib/practice';
import { subscribe } from '@/core/bus';

/** The sound is kept at this rate: clear speech for a podcast, a third of the size of 48 kHz */
export const RECORD_RATE = 32000;
const FLUSH = RECORD_RATE / 2; // half a second at a time

export interface TranscriptLine {
  /** Seconds into the recording */
  at: number;
  end: number;
  text: string;
}

export type MarkKind = 'part' | 'verse' | 'song' | 'slide' | 'point';

export interface RecordingMark {
  at: number;
  kind: MarkKind;
  title: string;
  /** The words of a verse, a slide or a point */
  detail?: string;
  /** A part's section ("The Word") */
  section?: string;
  id?: string;
}

export interface RecordingSession {
  version: 1;
  service: string;
  serviceId: string;
  startedAt: string;
  lines: TranscriptLine[];
  marks: RecordingMark[];
}

let service = { name: '', id: '' };
/** The live screen says which service is running, so a recording knows what it belongs to */
export function recordingService(name: string, id: string): void {
  service = { name, id };
  if (current && !current.session.serviceId) {
    current.session.service = name;
    current.session.serviceId = id;
  }
}

let current: SermonRecording | null = null;
export const currentRecording = () => current;

/** Something went on the screens or a part began: noted with its time in the recording */
export function markRecording(mark: Omit<RecordingMark, 'at'>): void {
  current?.mark(mark);
}

export class SermonRecording {
  readonly session: RecordingSession;
  private samples = 0;
  private buffer = new Int16Array(FLUSH);
  private filled = 0;
  private lastDevice = 0;
  private saving: Promise<void> = Promise.resolve();
  private unsaved = 0;
  private stopBus: () => void;
  private ended = false;

  private constructor(readonly id: string) {
    this.session = { version: 1, service: service.name, serviceId: service.id, startedAt: new Date().toISOString(), lines: [], marks: [] };
    // What went on the screens, from the bus (the same events other apps hear)
    this.stopBus = subscribe('live.changed', (event) => {
      const d = event.data as { kind: string; reference?: string; text?: string; slide?: { type: string; title?: string; songTitle?: string; content?: string } };
      if (d.kind === 'verse' && d.reference) this.mark({ kind: 'verse', title: d.reference, detail: d.text });
      else if (d.kind === 'slide' && d.slide) {
        const s = d.slide;
        if (s.type === 'lyrics' && s.songTitle) this.mark({ kind: 'song', title: s.songTitle });
        else if (s.type !== 'scripture' && (s.title || s.content)) this.mark({ kind: 'slide', title: s.title || (s.content ?? '').split('\n')[0], detail: s.content?.slice(0, 400) });
      }
    });
  }

  /** Starts keeping the sermon, if this computer does that and nobody is practising */
  static async begin(source: string): Promise<SermonRecording | null> {
    if (!desktop?.recordings || practising() || !loadFeatures().recordSermon || current) return null;
    try {
      const id = await desktop.recordings.start({ rate: RECORD_RATE, service: service.name, serviceId: service.id, source });
      current = new SermonRecording(id);
      return current;
    } catch {
      return null;
    }
  }

  /** Seconds kept so far */
  now(): number {
    return (this.samples + this.filled) / RECORD_RATE;
  }

  /** Sound at the recording's own rate */
  push(frame: Float32Array): void {
    for (let i = 0; i < frame.length; i++) this.add(frame[i]);
  }

  /** Sound at 16 kHz (a paired device): twice as many samples, each new one halfway between its neighbours */
  push16k(frame: Float32Array): void {
    for (let i = 0; i < frame.length; i++) {
      this.add((this.lastDevice + frame[i]) / 2);
      this.add(frame[i]);
      this.lastDevice = frame[i];
    }
  }

  private add(v: number): void {
    if (this.ended) return;
    this.buffer[this.filled++] = Math.max(-32768, Math.min(32767, Math.round(v * 32767)));
    if (this.filled === FLUSH) this.flush();
  }

  private flush(): void {
    if (!this.filled) return;
    desktop!.recordings.append(this.id, this.buffer.slice(0, this.filled));
    this.samples += this.filled;
    this.filled = 0;
  }

  /** A sentence heard, timed from the start of the recording */
  line(text: string, at: number, end: number): void {
    const words = text.trim();
    if (!words || this.ended) return;
    this.session.lines.push({ at: Math.max(0, round(at)), end: Math.max(0, round(end)), text: words });
    if (++this.unsaved >= 10) this.save();
  }

  mark(mark: Omit<RecordingMark, 'at'>): void {
    if (this.ended || practising() || !mark.title) return;
    const last = [...this.session.marks].reverse().find((m) => m.kind === mark.kind);
    // The same verse again, the next slide of the same song: noted once
    if (last && last.title === mark.title && (mark.kind !== 'slide' || last.detail === mark.detail)) return;
    this.session.marks.push({ ...mark, at: round(this.now()) });
    this.save();
  }

  /** Writes the words and marks beside the sound (one write at a time) */
  save(): Promise<void> {
    this.unsaved = 0;
    const snapshot = JSON.parse(JSON.stringify(this.session)) as RecordingSession;
    this.saving = this.saving.then(() => desktop!.recordings.saveSession(this.id, snapshot)).catch(() => {});
    return this.saving;
  }

  async end(): Promise<void> {
    if (this.ended) return;
    this.flush();
    this.ended = true;
    this.stopBus();
    if (current === this) current = null;
    await this.save();
    await desktop!.recordings.stop(this.id).catch(() => null);
  }
}

const round = (n: number) => Math.round(n * 100) / 100;
