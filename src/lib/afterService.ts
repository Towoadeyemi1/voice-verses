/**
 * After the service, part B (1.19.35): what the review page makes from a recording kept in part A
 * (D47): where the sermon is in it, the podcast episode's chapters and description, the sermon's
 * notes, and the transcript as text or subtitles. Plain functions, checked by
 * tools/checks/after-service-check.ts (CI CHECK 20).
 */
import type { RecordingMark, RecordingSession, TranscriptLine } from '@/speech/sermonRecording';
import type { Writing } from '@/ai/sermonWriter';

/** A part of the service that is the sermon (the same words the booth uses for sermons, D44) */
export const SERMON_PART = /word|sermon|message|preach|teach|bible/i;

/** What the church changed on the review page, kept with the recording */
export interface Review {
  from: number;
  to: number;
  title: string;
  description: string;
  /** The trim was moved by hand */
  moved?: boolean;
  /** Drafts written with AI from this sermon (1.19.36), each checked by a person before use */
  writing?: Writing;
  /** Where sermons go (1.19.37): the welcome and closing left off this one */
  plain?: boolean;
  /** Places this sermon was sent or made ready for, by place id */
  sent?: Record<string, { at: string; path?: string; state?: 'draft' | 'published'; url?: string }>;
  /** The members' app (1.19.48): the sermon checked for the church's page, and when it was published */
  episodeChecked?: boolean;
  published?: { at: string; sermonId: string; days: number };
}

export interface StoredSession extends RecordingSession {
  review?: Review;
}

export interface Trim {
  from: number;
  to: number;
  /** Why it was trimmed there, in words */
  why: string;
}

const byTime = <T extends { at: number }>(list: T[]) => [...list].sort((a, b) => a.at - b.at);

/**
 * Where the sermon is: from when the sermon's part began to when the next part began (from its first
 * words to its last), else from the first words heard to the last, else the whole recording.
 */
export function findSermon(session: Pick<RecordingSession, 'lines' | 'marks'> | null, seconds: number): Trim {
  const lines = byTime(session?.lines ?? []);
  const parts = byTime((session?.marks ?? []).filter((m) => m.kind === 'part'));
  const whole: Trim = { from: 0, to: seconds, why: 'The whole recording. Drag either end to change it.' };
  const sermon = [...parts].reverse().find((p) => SERMON_PART.test(p.title)) ?? [...parts].reverse().find((p) => SERMON_PART.test(p.section ?? ''));
  if (sermon) {
    const next = parts.find((p) => p.at > sermon.at);
    const end = next ? next.at : seconds;
    const inside = lines.filter((l) => l.at >= sermon.at - 1 && l.at < end);
    const from = inside.length ? Math.max(sermon.at, inside[0].at - 1) : sermon.at;
    const to = inside.length ? Math.min(end, inside[inside.length - 1].end + 2) : end;
    if (to - from >= 10) {
      const first = inside[0] ? `“${quote(inside[0].text)}”` : `when “${sermon.title}” began`;
      const last = next ? `when “${next.title}” began` : 'the end';
      return { from: round(from), to: round(Math.min(to, seconds)), why: `Trimmed by itself from ${first} to ${last}. Drag either end to change it.` };
    }
  }
  if (lines.length) {
    const from = Math.max(0, lines[0].at - 1);
    const to = Math.min(seconds, lines[lines.length - 1].end + 2);
    if (to - from >= 10) return { from: round(from), to: round(to), why: `Trimmed by itself from the first words heard, “${quote(lines[0].text)}”, to the last. Drag either end to change it.` };
  }
  return whole;
}

/** The first few words of a sentence, for saying where a trim starts */
const quote = (text: string) => {
  const words = text.trim().replace(/[.,;:!?]+$/, '').split(/\s+/);
  return words.length > 7 ? `${words.slice(0, 7).join(' ')}…` : words.join(' ');
};

const round = (n: number) => Math.round(n * 100) / 100;

/** 41:12, or 1:02:03 */
export function clock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}

/** How long, in words: "41 minutes", "1 hour 5 minutes", "45 seconds" */
export function howLong(seconds: number): string {
  const m = Math.round(seconds / 60);
  if (seconds < 60) return `${Math.round(seconds)} seconds`;
  if (m < 60) return `${m} minute${m === 1 ? '' : 's'}`;
  const h = Math.floor(m / 60);
  const r = m % 60;
  return `${h} hour${h === 1 ? '' : 's'}${r ? ` ${r} minute${r === 1 ? '' : 's'}` : ''}`;
}

export interface Chapter {
  /** Seconds from the start of the trimmed sermon */
  at: number;
  title: string;
}

/** What happened inside the trim, in order */
export const within = <T extends { at: number }>(list: T[], trim: { from: number; to: number }) => byTime(list).filter((x) => x.at >= trim.from - 0.5 && x.at <= trim.to);

/**
 * The episode's chapters: by the sermon's points when it has them, else by its scriptures; starting
 * at 0:00, at least 20 seconds apart (as podcast apps want).
 */
export function chapters(marks: RecordingMark[], trim: { from: number; to: number }): Chapter[] {
  const inside = within(marks, trim);
  const points = inside.filter((m) => m.kind === 'point');
  const use = points.length ? points.map((m) => ({ at: m.at, title: m.detail ? `${m.title}: ${m.detail}` : m.title })) : inside.filter((m) => m.kind === 'verse').map((m) => ({ at: m.at, title: m.title }));
  const out: Chapter[] = [];
  for (const c of use) {
    const at = Math.max(0, round(c.at - trim.from));
    const title = c.title.replace(/\s+/g, ' ').trim().slice(0, 120);
    if (out.length && at - out[out.length - 1].at < 20) continue;
    if (out.some((o) => o.title === title)) continue;
    out.push({ at, title });
  }
  if (out.length && out[0].at > 0) out.unshift({ at: 0, title: 'Opening' });
  return out.length > 1 ? out : [];
}

export interface Notes {
  points: { title: string; text?: string }[];
  scriptures: { reference: string; text?: string }[];
}

/** The sermon's points and scriptures, in the order they went up, each once */
export function sermonNotes(marks: RecordingMark[], trim: { from: number; to: number }): Notes {
  const inside = within(marks, trim);
  const points: Notes['points'] = [];
  const scriptures: Notes['scriptures'] = [];
  for (const m of inside) {
    if (m.kind === 'point' && !points.some((p) => p.title === m.title && p.text === m.detail)) points.push({ title: m.title, text: m.detail });
    if (m.kind === 'verse' && !scriptures.some((s) => s.reference === m.title)) scriptures.push({ reference: m.title, text: m.detail });
  }
  return { points, scriptures };
}

/** A Bible's added words are kept as {word}; in notes they read plainly */
const plain = (text = '') => text.replace(/[{}]/g, '').replace(/\s+/g, ' ').trim();

/** The episode's first title: the service and its day */
export function episodeTitle(session: Pick<RecordingSession, 'service' | 'startedAt'>): string {
  const day = new Date(session.startedAt).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  return session.service ? `${session.service}, ${day}` : `The sermon, ${day}`;
}

/** The episode's first description: the scriptures, the points and the chapters, from what went up */
export function episodeDescription(notes: Notes, list: Chapter[]): string {
  const parts: string[] = [];
  if (notes.scriptures.length) parts.push(`Scriptures: ${notes.scriptures.map((s) => s.reference).join(', ')}.`);
  if (notes.points.length) parts.push(notes.points.map((p) => (p.text ? `${p.title}: ${plain(p.text)}` : p.title)).join('\n'));
  if (list.length) parts.push(`Chapters\n${list.map((c) => `${clock(c.at)} ${c.title}`).join('\n')}`);
  return parts.join('\n\n');
}

/** The notes as a text file */
export function notesText(title: string, notes: Notes): string {
  const out = [title, ''];
  if (notes.points.length) {
    out.push('POINTS');
    for (const p of notes.points) out.push(p.text ? `${p.title}: ${plain(p.text)}` : p.title);
    out.push('');
  }
  if (notes.scriptures.length) {
    out.push('SCRIPTURES');
    for (const s of notes.scriptures) out.push(s.text ? `${s.reference}\n${plain(s.text)}\n` : s.reference);
  }
  return `${out.join('\n').trim()}\n`;
}

export type TranscriptFormat = 'txt' | 'srt' | 'vtt';

const stamp = (seconds: number, comma: boolean) => {
  const ms = Math.max(0, Math.round(seconds * 1000));
  const h = Math.floor(ms / 3_600_000);
  const m = Math.floor((ms % 3_600_000) / 60_000);
  const s = Math.floor((ms % 60_000) / 1000);
  const p = (n: number, w = 2) => String(n).padStart(w, '0');
  return `${p(h)}:${p(m)}:${p(s)}${comma ? ',' : '.'}${p(ms % 1000, 3)}`;
};

/** The sermon's words, timed from the start of the trimmed sermon: plain text, or subtitles */
export function transcript(lines: TranscriptLine[], trim: { from: number; to: number }, format: TranscriptFormat): string {
  const inside = within(lines, trim).map((l) => ({ at: Math.max(0, l.at - trim.from), end: Math.max(0, Math.min(trim.to, l.end) - trim.from), text: l.text.trim() }));
  if (format === 'txt') return `${inside.map((l) => `[${clock(l.at)}] ${l.text}`).join('\n')}\n`;
  if (format === 'srt') return `${inside.map((l, i) => `${i + 1}\n${stamp(l.at, true)} --> ${stamp(Math.max(l.end, l.at + 0.5), true)}\n${l.text}\n`).join('\n')}`;
  return `WEBVTT\n\n${inside.map((l) => `${stamp(l.at, false)} --> ${stamp(Math.max(l.end, l.at + 0.5), false)}\n${l.text}\n`).join('\n')}`;
}

/** A file name from the day and the service: "2026-12-06 Sunday Celebration - sermon.wav" */
export function fileName(session: Pick<RecordingSession, 'service' | 'startedAt'>, what: string, ext: string): string {
  const d = new Date(session.startedAt);
  const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const name = (session.service || 'Service').replace(/[\\/:*?"<>|]/g, '-').trim();
  return `${day} ${name} - ${what}.${ext}`;
}

/** Keeps the trim inside the recording, at least 10 seconds long */
export function clampTrim(from: number, to: number, seconds: number): { from: number; to: number } {
  const len = Math.min(10, seconds);
  const a = Math.max(0, Math.min(from, seconds - len));
  const b = Math.min(seconds, Math.max(to, a + len));
  return { from: round(a), to: round(b) };
}
