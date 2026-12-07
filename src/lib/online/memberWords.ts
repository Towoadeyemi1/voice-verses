import type { DevotionalDay } from '@/ai/sermonWriter';
import type { RecordingMark } from '@/speech/sermonRecording';

/**
 * The members' app in words (approved mock-ups docs/design/members-app.html and sunday-week.html;
 * D60). Pure, so CHECK 34 can test it; the database decides what members can read, and when.
 */

export interface PageChapter {
  at: number;
  title: string;
  verses?: number;
}

export interface PageDay {
  day: number;
  showsOn: string;
  title: string;
  reference: string | null;
  verse: string | null;
  bible: string | null;
  thought: string;
  today: string | null;
  clipAt: number | null;
}

export interface PageSermon {
  id: string;
  title: string;
  preacher: string | null;
  preachedAt: string;
  seconds: number;
  description: string | null;
  audioPath: string | null;
  chapters: PageChapter[];
}

export interface FullSermon extends PageSermon {
  notes: { points: { title: string; text?: string }[]; scriptures: { reference: string; text?: string }[] };
  transcript: { at: number; text: string }[];
  days: PageDay[];
}

export interface MembersPage {
  church: { name: string; timeZone: string; morning: string };
  sermons: PageSermon[];
  week: { sermonId: string; sermonTitle: string; total: number; days: PageDay[]; nextOn: string | null } | null;
}

export const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

const pad = (n: number) => String(n).padStart(2, '0');
/** A calendar date (yyyy-mm-dd) as the computer's own day */
export const isoDay = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const fromIso = (day: string) => {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
};

/**
 * The days a sermon's devotional shows: day 1 is the Monday after the sermon, day 7 the Sunday
 * (as Write with AI writes them). A sermon on a Sunday starts the next day; on a Friday, the
 * Monday after.
 */
export function showsOn(preachedAt: Date, day: number): string {
  const d = new Date(preachedAt.getFullYear(), preachedAt.getMonth(), preachedAt.getDate());
  const toMonday = (8 - d.getDay()) % 7 || 7;
  d.setDate(d.getDate() + toMonday + (day - 1));
  return isoDay(d);
}

/** "Tuesday" */
export const dayName = (day: string) => DAYS[fromIso(day).getDay()];
/** "Sunday 6 December" */
export const dateWords = (when: string | Date) => {
  const d = typeof when === 'string' ? (/^\d{4}-\d{2}-\d{2}$/.test(when) ? fromIso(when) : new Date(when)) : when;
  return `${DAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}`;
};
/** "41 min", "1 hr 5 min" */
export function minutes(seconds: number): string {
  const m = Math.max(1, Math.round(seconds / 60));
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} hr${m % 60 ? ` ${m % 60} min` : ''}`;
}
/** "6:10", "1:02:05" */
export function clockOf(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h ? `${h}:${pad(m)}:${pad(s % 60)}` : `${m}:${pad(s % 60)}`;
}

/** "Tuesday · Day 2 of 7" */
export const dayLabel = (d: Pick<PageDay, 'day' | 'showsOn'>, total: number) => `${dayName(d.showsOn)} · Day ${d.day} of ${total}`;

/** When the next day shows, in words: "Wednesday’s comes at 6:00", or nothing when the week is done */
export function nextLine(nextOn: string | null, morning: string, today = new Date()): string | null {
  if (!nextOn) return null;
  const time = morning.replace(/^0(\d)/, '$1');
  const tomorrow = new Date(today);
  tomorrow.setDate(today.getDate() + 1);
  if (nextOn === isoDay(today)) return `Today’s comes at ${time}`;
  if (nextOn === isoDay(tomorrow)) return `Tomorrow’s comes at ${time}`;
  return `${dayName(nextOn)}’s comes at ${time}`;
}

const norm = (ref: string) => ref.toLowerCase().replace(/\s+/g, ' ').replace(/[–—]/g, '-').trim();
/** a begins with b, and b isn't the start of a longer number in a ("John 3:1" isn't in "John 3:16") */
const startsWithRef = (a: string, b: string) => a.startsWith(b) && !/\d/.test(a.charAt(b.length) || ' ') && !!b;

/**
 * Where in the sermon a day came from, to hear Pastor say it: the first time its scripture went up
 * between the handles, in seconds from the start of the sermon's sound. Null when it never did.
 */
export function clipAt(reference: string | undefined | null, marks: Pick<RecordingMark, 'at' | 'kind' | 'title'>[], trim: { from: number; to: number }): number | null {
  if (!reference) return null;
  const want = norm(reference);
  const hit = [...marks]
    .sort((a, b) => a.at - b.at)
    .find((m) => m.kind === 'verse' && m.at >= trim.from - 0.5 && m.at <= trim.to && (startsWithRef(norm(m.title), want) || startsWithRef(want, norm(m.title))));
  return hit ? Math.max(0, Math.round((hit.at - trim.from) * 10) / 10) : null;
}

/** How long "Hear Pastor say it" plays */
export const CLIP_SECONDS = 45;

/** How many scriptures went up in each chapter, for "2 verses" on the phone */
export function versesPerChapter(chapters: { at: number; title: string }[], marks: Pick<RecordingMark, 'at' | 'kind'>[], trim: { from: number; to: number }): PageChapter[] {
  const verses = marks.filter((m) => m.kind === 'verse' && m.at >= trim.from - 0.5 && m.at <= trim.to).map((m) => m.at - trim.from);
  return chapters.map((c, i) => {
    const end = chapters[i + 1]?.at ?? Infinity;
    const n = verses.filter((v) => v >= c.at - 0.5 && v < end - 0.5).length;
    return n ? { ...c, verses: n } : { ...c };
  });
}

/** "2 verses", "1 verse" */
export const versesWords = (n: number) => `${n} verse${n === 1 ? '' : 's'}`;

/** The week as the booth sees it: the sermon itself, then each day; "8 of 11 checked" */
export function weekChecked(episodeChecked: boolean, days: Pick<DevotionalDay, 'checked'>[]) {
  const done = (episodeChecked ? 1 : 0) + days.filter((d) => d.checked).length;
  const total = 1 + days.length;
  return { done, total, words: `${done} of ${total} checked` };
}

/** What Publish the week sends: only the days the pastor checked, each on its morning */
export function daysToPublish(days: DevotionalDay[], preachedAt: Date, marks: Pick<RecordingMark, 'at' | 'kind' | 'title'>[], trim: { from: number; to: number }) {
  return days
    .filter((d) => d.checked && d.day >= 1 && d.day <= 7 && d.title.trim() && d.thought.trim())
    .map((d) => ({
      day: d.day,
      shows_on: showsOn(preachedAt, d.day),
      title: d.title.trim().slice(0, 200),
      reference: d.reference?.trim().slice(0, 80) || null,
      verse: d.verse?.replace(/[{}]/g, '').replace(/\s+/g, ' ').trim().slice(0, 2000) || null,
      thought: d.thought.trim().slice(0, 4000),
      today: d.today?.trim().slice(0, 1000) || null,
      clip_at: clipAt(d.reference, marks, trim),
    }));
}

/** What Publish the week will do, in words, before it is pressed */
export function publishWords(checkedDays: number, allDays: number, morning: string, open: boolean): string {
  const time = morning.replace(/^0(\d)/, '$1');
  const parts = ['Members get the sermon now'];
  if (checkedDays) parts.push(`and each checked day at ${time} on its morning`);
  let out = `${parts.join(', ')}.`;
  if (allDays > checkedDays)
    out += ` ${allDays - checkedDays} ${allDays - checkedDays === 1 ? 'day isn’t' : 'days aren’t'} checked, so ${allDays - checkedDays === 1 ? 'it stays' : 'they stay'} here.`;
  if (!open) out += ' Your church’s page is closed: open it in Voice Verses Online → Members.';
  return out;
}

/** The chapter playing at a moment of the sermon */
export function chapterAt(chapters: PageChapter[], at: number): number {
  let n = -1;
  chapters.forEach((c, i) => {
    if (at >= c.at - 0.25) n = i;
  });
  return n;
}

/** A quote to share, with where it came from */
export const quoteText = (quote: string, sermon: Pick<PageSermon, 'title' | 'preacher'>, church: string) =>
  `“${quote.trim()}” ${sermon.preacher ? `${sermon.preacher}, ` : ''}${sermon.title} · ${church}`;

/** Days a member has marked "Done for today", kept on their phone only */
export const doneKey = (code: string) => `voice-verses-members-done-${code}`;
export function doneDays(code: string): string[] {
  try {
    const list = JSON.parse(localStorage.getItem(doneKey(code)) || '[]');
    return Array.isArray(list) ? list.filter((x) => typeof x === 'string').slice(-60) : [];
  } catch {
    return [];
  }
}
export function markDone(code: string, key: string, on: boolean): string[] {
  const now = doneDays(code).filter((k) => k !== key);
  if (on) now.push(key);
  try {
    localStorage.setItem(doneKey(code), JSON.stringify(now.slice(-60)));
  } catch {
    // a private window: kept for this visit only
  }
  return now;
}
/** The church page this phone last opened, so the home-screen app opens straight to it */
export const LAST_PAGE_KEY = 'voice-verses-members-last-page';
