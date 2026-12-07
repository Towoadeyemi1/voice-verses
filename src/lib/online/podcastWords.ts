/**
 * Our podcast (D61), in words: where people listen and how to add it there, what each episode
 * says in the list, and the cover's size. Pure, so CHECK 35 can check it.
 */

export type ListenPlace = 'apple' | 'spotify' | 'youtube' | 'amazon';

export interface ListenGuide {
  name: string;
  /** Where the church adds the podcast, once */
  url: string;
  /** Each step, in the church's words; the link and email are filled in by the page */
  steps: string[];
}

/** The four apps most people listen in, in the approved mock-up's order (screen 4) */
export const LISTEN_PLACES: Record<ListenPlace, ListenGuide> = {
  apple: {
    name: 'Apple Podcasts',
    url: 'https://podcastsconnect.apple.com/',
    steps: [
      'Sign in with the church’s Apple Account.',
      'Press +, then New Show, then Add a show with an RSS feed.',
      'Paste the podcast’s link, then Add.',
      'Press Submit for Review. Apple checks it and emails the podcast’s address when it is listed.',
    ],
  },
  spotify: {
    name: 'Spotify',
    url: 'https://creators.spotify.com/',
    steps: [
      'Sign in to Spotify for Creators with the church’s Spotify account.',
      'Choose to add a podcast you already have (it is somewhere else), and paste the podcast’s link.',
      'Spotify emails a code to the podcast’s address. Type it in.',
      'Check the details and press Submit. It shows on Spotify once Spotify has checked it.',
    ],
  },
  youtube: {
    name: 'YouTube Music',
    url: 'https://studio.youtube.com/',
    steps: [
      'Sign in to YouTube Studio with the church’s YouTube channel.',
      'Press Create, then New podcast, then Submit RSS feed.',
      'Paste the podcast’s link. YouTube emails a code to the podcast’s address; type it in.',
      'Press Submit. Each new sermon then comes in by itself.',
    ],
  },
  amazon: {
    name: 'Amazon Music',
    url: 'https://podcasters.amazon.com/',
    steps: [
      'Sign in to Amazon Music for Podcasters with the church’s Amazon account.',
      'Choose Add your podcast, and paste the podcast’s link.',
      'Amazon emails a code to the podcast’s address. Type it in.',
      'Press Submit. It shows on Amazon Music once Amazon has checked it.',
    ],
  },
};

export const LISTEN_ORDER: ListenPlace[] = ['apple', 'spotify', 'youtube', 'amazon'];

export interface Listed {
  /** The day it was marked listed: "2026-11-02" */
  at: string;
  /** The podcast's page there, if the church pasted it */
  url?: string;
}

/** Only well-made marks, from what was saved */
export function listedFrom(raw: unknown): Partial<Record<ListenPlace, Listed>> {
  const out: Partial<Record<ListenPlace, Listed>> = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const k of LISTEN_ORDER) {
    const v = (raw as Record<string, unknown>)[k] as { at?: unknown; url?: unknown } | undefined;
    if (v && typeof v.at === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v.at)) out[k] = { at: v.at, ...(typeof v.url === 'string' && /^https:\/\//.test(v.url) ? { url: v.url } : {}) };
  }
  return out;
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const SHORT_MONTHS = MONTHS.map((m) => m.slice(0, 3));
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** "Listed since 2 November" (with the year when it isn't this one) */
export function listedLine(at: string, now = new Date()): string {
  const [y, m, d] = at.split('-').map(Number);
  return `Listed since ${d} ${MONTHS[m - 1]}${y !== now.getFullYear() ? ` ${y}` : ''}`;
}

/** What it takes to add one, before it is listed */
export const addLine = (k: ListenPlace) => (k === 'apple' || k === 'spotify' ? 'About 2 minutes, once. We show you each step.' : 'About 2 minutes, once.');

/** "41 min" or "1 h 2 min" */
export function lengthWords(seconds: number): string {
  const m = Math.max(1, Math.round(seconds / 60));
  return m >= 60 ? `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}` : `${m} min`;
}

/** "Sun 6 Dec · North campus · 41 min", in the computer's own time (the branch when there is one) */
export function episodeLine(e: { preachedAt: string; seconds: number; branch?: string | null }): string {
  const d = new Date(e.preachedAt);
  return `${DAYS[d.getDay()]} ${d.getDate()} ${SHORT_MONTHS[d.getMonth()]}${e.branch ? ` · ${e.branch}` : ''} · ${lengthWords(e.seconds)}`;
}

/** "Kept for you by Voice Verses Online · 48 sermons" */
export const keptLine = (count: number) => `Kept for you by Voice Verses Online · ${count === 0 ? 'no sermons yet' : `${count} sermon${count === 1 ? '' : 's'}`}`;

/**
 * The cover as podcast apps need it: square, from 1400 to 3000 pixels. The middle square of the
 * picture is used; a small one is enlarged to 1400, a large one made 3000.
 */
export function coverSquare(width: number, height: number): { sx: number; sy: number; side: number; size: number } {
  const side = Math.min(width, height);
  return { sx: Math.round((width - side) / 2), sy: Math.round((height - side) / 2), side, size: Math.min(3000, Math.max(1400, side)) };
}

/** A picture too small to look sharp in podcast apps */
export const coverTooSmall = (width: number, height: number) => Math.min(width, height) < 700;

/** Where the episode's file goes in the church's folder */
export const episodePath = (churchId: string, sourceId: string) => `${churchId}/podcast/${sourceId.replace(/[^\w-]/g, '-').slice(0, 80)}.mp3`;

/** The podcast's title the first time: "Grace Chapel Sermons" */
export const firstTitle = (church: string) => `${church.trim() || 'Our church'} Sermons`.slice(0, 200);

/** Is this an email address a podcast app can send a code to? */
export const isEmail = (s: string) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(s.trim()) && s.trim().length <= 200;

/** The languages offered, most churches' first */
export const LANGUAGES: { code: string; name: string }[] = [
  { code: 'en', name: 'English' },
  { code: 'en-GB', name: 'English (UK)' },
  { code: 'en-US', name: 'English (US)' },
  { code: 'fr', name: 'French' },
  { code: 'es', name: 'Spanish' },
  { code: 'pt', name: 'Portuguese' },
  { code: 'de', name: 'German' },
  { code: 'nl', name: 'Dutch' },
  { code: 'it', name: 'Italian' },
  { code: 'yo', name: 'Yoruba' },
  { code: 'ig', name: 'Igbo' },
  { code: 'ha', name: 'Hausa' },
  { code: 'sw', name: 'Swahili' },
  { code: 'tw', name: 'Twi' },
  { code: 'ko', name: 'Korean' },
  { code: 'zh', name: 'Chinese' },
];
