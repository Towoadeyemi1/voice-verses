import type { Service, ServiceSubsection } from '@/types/service';
import { timelineParts } from '@/components/live/ServiceTimeline';

/**
 * The run sheet (approved mock-up docs/design/church-online.html, screens 1 and 2): the order of
 * service on any big screen, with ON AIR on the part now and its countdown, the parts done, what's
 * next, the service clock and how far ahead or behind. The live screen writes it here; the run sheet
 * window, another computer's browser (network outputs) and a phone read it.
 */
export interface RunSheetPart {
  id: string;
  name: string;
  section: string;
  /** What is in it, in words: "Holy, Holy, Holy, then Amazing Grace", "2 slides, 1 video" */
  about: string;
  /** Planned start, in minutes after the service starts */
  start: number;
  minutes: number;
  color: string;
}

export interface RunSheet {
  service: string;
  /** "10:00" */
  startTime: string;
  /** The service's day, "2026-12-06" */
  day: string;
  parts: RunSheetPart[];
  /** The part on air, and when it went on air (ms since 1970) */
  liveId: string | null;
  liveAt: number | null;
  updatedAt: number;
  /** Who serves today, by team (from Voice Verses Online, kept at the booth; D57) */
  serving?: { team: string; people: string }[];
}

const KEY = 'voice-verses-run-sheet';
export const RUN_SHEET_CHANGED = 'voice-verses-run-sheet-changed';

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** What a part holds, in words a team member understands at a glance. */
export function aboutPart(item: ServiceSubsection): string {
  const songs = [...new Set(item.slides.filter((s) => s.type === 'lyrics').map((s) => ('songTitle' in s ? s.songTitle : '')).filter(Boolean))];
  if (songs.length) return songs.length > 2 ? `${songs.slice(0, 2).join(', ')} and ${plural(songs.length - 2, 'more song')}` : songs.join(', then ');
  const verses = [...new Set(item.slides.filter((s) => s.type === 'scripture').map((s) => ('verse' in s ? `${s.verse.book} ${s.verse.chapter}` : '')).filter(Boolean))];
  if (verses.length) return verses.slice(0, 3).join(', ');
  const count = (t: string) => item.slides.filter((s) => s.type === t).length;
  const bits = [
    count('announcement') && plural(count('announcement'), 'slide'),
    count('image') && plural(count('image'), 'picture'),
    count('video') && plural(count('video'), 'video'),
  ].filter(Boolean) as string[];
  return bits.join(', ');
}

const dayOf = (d: Date | string) => {
  const x = new Date(d);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
};

export function buildRunSheet(service: Service | null, live: { id: string; at: number } | null): RunSheet | null {
  if (!service) return null;
  const parts = timelineParts(service).map((p) => ({
    id: p.item.id,
    name: p.item.name,
    section: p.section,
    about: aboutPart(p.item),
    start: p.start,
    minutes: p.minutes,
    color: p.color,
  }));
  const on = live && parts.some((p) => p.id === live.id) ? live : null;
  return { service: service.name, startTime: service.startTime || '10:00', day: dayOf(service.date), parts, liveId: on?.id ?? null, liveAt: on?.at ?? null, updatedAt: Date.now() };
}

export function loadRunSheet(): RunSheet | null {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || 'null');
    return saved && Array.isArray(saved.parts) ? (saved as RunSheet) : null;
  } catch {
    return null;
  }
}

/** Saves it for every window (and the network outputs); only when something a viewer sees changed. */
export function saveRunSheet(sheet: RunSheet | null): void {
  const was = loadRunSheet();
  const same = (a: RunSheet | null, b: RunSheet | null) => JSON.stringify(a && { ...a, updatedAt: 0 }) === JSON.stringify(b && { ...b, updatedAt: 0 });
  if (same(was, sheet)) return;
  try {
    if (sheet) localStorage.setItem(KEY, JSON.stringify(sheet));
    else localStorage.removeItem(KEY);
  } catch {
    // Storage full: the run sheet keeps what it had
  }
  window.dispatchEvent(new Event(RUN_SHEET_CHANGED));
}

const toMinutes = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
};
/** "10:05" from minutes since midnight */
export const clockOf = (minutes: number) => `${Math.floor(minutes / 60) % 24}:${String(Math.floor(minutes % 60)).padStart(2, '0')}`;
/** "6:12" from milliseconds */
export const mmss = (ms: number) => {
  const s = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

export type PartState = 'done' | 'on' | 'next' | 'later';

export interface RunSheetView {
  rows: (RunSheetPart & { state: PartState; at: string })[];
  now: RunSheetPart | null;
  next: RunSheetPart | null;
  /** Time left in the part on air (ms; negative when over), and its planned length */
  left: number | null;
  of: number | null;
  /** How far through the part on air, 0 to 1 */
  progress: number;
  /** The planned end of the service, moved by how late it is running */
  ends: string;
  /** Minutes behind (positive) or ahead (negative) of the plan; null before the service */
  drift: number | null;
}

/** What the run sheet shows at a moment: pure, so every screen and a test agree. */
export function runSheetView(sheet: RunSheet, nowMs: number): RunSheetView {
  const begins = toMinutes(sheet.startTime);
  const index = sheet.parts.findIndex((p) => p.id === sheet.liveId);
  const now = index >= 0 ? sheet.parts[index] : null;
  const next = sheet.parts[index + 1] ?? (index < 0 ? sheet.parts[0] ?? null : null);
  const rows = sheet.parts.map((p, i) => ({
    ...p,
    at: clockOf(begins + p.start),
    state: (index < 0 ? (i === 0 ? 'next' : 'later') : i < index ? 'done' : i === index ? 'on' : i === index + 1 ? 'next' : 'later') as PartState,
  }));
  let left: number | null = null;
  let of: number | null = null;
  let progress = 0;
  let drift: number | null = null;
  if (now && sheet.liveAt) {
    of = now.minutes * 60_000;
    const elapsed = nowMs - sheet.liveAt;
    left = of - elapsed;
    progress = Math.min(1, Math.max(0, elapsed / of));
    // When it was due to start on the day, against when it did, plus any time over
    const [y, mo, d] = sheet.day.split('-').map(Number);
    const due = new Date(y, mo - 1, d, 0, 0, 0, 0).getTime() + (begins + now.start) * 60_000;
    drift = Math.round((sheet.liveAt - due) / 60_000 + Math.max(0, -left) / 60_000);
    // More than two hours off the plan is a rehearsal or a sample, not the service running late
    if (Math.abs(drift) > 120) drift = null;
  }
  const last = sheet.parts[sheet.parts.length - 1];
  const planned = last ? begins + last.start + last.minutes : begins;
  return { rows, now, next, left, of, progress, ends: clockOf(planned + Math.max(0, drift ?? 0)), drift };
}

export function onRunSheet(callback: (sheet: RunSheet | null) => void): () => void {
  const changed = () => callback(loadRunSheet());
  window.addEventListener(RUN_SHEET_CHANGED, changed);
  window.addEventListener('storage', changed);
  return () => {
    window.removeEventListener(RUN_SHEET_CHANGED, changed);
    window.removeEventListener('storage', changed);
  };
}
