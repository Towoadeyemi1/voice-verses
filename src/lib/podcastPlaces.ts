import { clock } from './afterService';

/**
 * Where sermons go (1.19.37, approved mock-up docs/design/where-sermons-go.html): the places this
 * computer sends each sermon, and which welcome and closing go around it in each. Kept in
 * localStorage (`podcast-settings`). Places that take episodes straight from another app (Buzzsprout,
 * Transistor, Podbean, Captivate, Spreaker, Podigee) are sent straight to next (part C2); for now every
 * host is made ready for the operator to upload in a few copy-and-paste steps.
 */

/** The podcast hosts a church can choose (the approved mock-up's "Add a place"), in that order */
export type HostKind = 'buzzsprout' | 'transistor' | 'podbean' | 'captivate' | 'spreaker' | 'podigee' | 'spotify' | 'other';
export type PlaceKind = 'computer' | HostKind;

export interface PodcastPlace {
  id: string;
  kind: PlaceKind;
  /** What the church calls it: "Grace Chapel Podcast on Podbean" */
  name: string;
  /** For a host made ready: its upload page */
  url?: string;
  /** For this computer: the folder ('' is Music › Sermons) */
  folder?: string;
  /** The welcome and closing recordings for this place ('' for none) */
  start: string;
  end: string;
  /** Ticked when sending, unless unticked for one sermon */
  on: boolean;
}

export interface PodcastSettings {
  /** The church's name, written inside every episode */
  author: string;
  places: PodcastPlace[];
}

export const PODCAST_KEY = 'podcast-settings';
export const PODCAST_CHANGED_EVENT = 'podcast-settings-changed';

const soon = (name: string, url: string) => ({
  name,
  url,
  /** Sent straight from Voice Verses comes next (part C2); until then, made ready */
  soon: true,
  why: `Sending straight to ${name} comes in the next update. Until then, the episode is saved and made ready, so you put it up there.`,
});

export const READY_HOSTS: Record<HostKind, { name: string; url: string; why: string; soon?: boolean }> = {
  buzzsprout: soon('Buzzsprout', 'https://www.buzzsprout.com/'),
  transistor: soon('Transistor', 'https://dashboard.transistor.fm/'),
  podbean: soon('Podbean', 'https://www.podbean.com/'),
  captivate: soon('Captivate', 'https://my.captivate.fm/'),
  spreaker: soon('Spreaker', 'https://www.spreaker.com/'),
  podigee: soon('Podigee', 'https://app.podigee.com/'),
  spotify: {
    name: 'Spotify for Creators',
    url: 'https://creators.spotify.com/',
    why: 'Spotify doesn’t take episodes from other apps, so you put it up there.',
  },
  other: {
    name: 'Another host',
    url: '',
    why: 'This host doesn’t take episodes from other apps, so you put it up there.',
  },
};

export const HOST_KINDS = Object.keys(READY_HOSTS) as HostKind[];

export const DEFAULT_PODCAST: PodcastSettings = {
  author: '',
  places: [{ id: 'computer', kind: 'computer', name: 'This computer', folder: '', start: '', end: '', on: true }],
};

export function loadPodcast(): PodcastSettings {
  try {
    const raw = JSON.parse(localStorage.getItem(PODCAST_KEY) || 'null');
    if (!raw || !Array.isArray(raw.places)) return DEFAULT_PODCAST;
    const places = raw.places
      .filter((p: Partial<PodcastPlace>) => p && typeof p.id === 'string' && ['computer', ...HOST_KINDS].includes(String(p.kind)))
      .map((p: PodcastPlace) => ({ ...p, name: String(p.name || ''), start: String(p.start || ''), end: String(p.end || ''), on: p.on !== false }));
    return { author: String(raw.author || ''), places };
  } catch {
    return DEFAULT_PODCAST;
  }
}

export function savePodcast(settings: PodcastSettings) {
  localStorage.setItem(PODCAST_KEY, JSON.stringify(settings));
  window.dispatchEvent(new CustomEvent(PODCAST_CHANGED_EVENT));
}

export const newPlaceId = () => `place-${Math.random().toString(36).slice(2, 8)}`;

/** A place's name, or what it is when unnamed */
export const placeName = (p: PodcastPlace) => p.name.trim() || (p.kind === 'computer' ? 'This computer' : READY_HOSTS[p.kind].name);

/** The welcome and closing a place puts around the sermon, unless left off for this sermon */
export const bumpersFor = (p: PodcastPlace, plain: boolean) => (plain ? { start: '', end: '' } : { start: p.start, end: p.end });

/** The different episodes the ticked places need (one per welcome-and-closing pair), each with its places */
export function episodesNeeded(places: PodcastPlace[], plain: boolean): { start: string; end: string; places: PodcastPlace[] }[] {
  const out: { start: string; end: string; places: PodcastPlace[] }[] = [];
  for (const p of places) {
    const b = bumpersFor(p, plain);
    const same = out.find((e) => e.start === b.start && e.end === b.end);
    if (same) same.places.push(p);
    else out.push({ ...b, places: [p] });
  }
  return out;
}

const CHAPTERS = /(^|\n+)Chapters\n(?:\d+:\d{2}(?::\d{2})? [^\n]*(?:\n|$))+/;

/** The description with its chapter list as the finished episode has them (moved on by the welcome) */
export function withChapters(description: string, chapters: { at: number; title: string }[]): string {
  const list = chapters.length > 1 ? `Chapters\n${chapters.map((c) => `${clock(c.at)} ${c.title}`).join('\n')}` : '';
  const text = description.trimEnd();
  if (CHAPTERS.test(text)) return text.replace(CHAPTERS, list ? `$1${list}\n` : '').trimEnd();
  return list ? `${text}${text ? '\n\n' : ''}${list}` : text;
}

/** In words: what a place puts around the sermon */
export function aroundIt(start: string, end: string, sounds: { id: string; name: string }[]): string {
  const name = (id: string) => sounds.find((s) => s.id === id)?.name;
  const a = start && name(start);
  const b = end && name(end);
  if (a && b) return `${a} before, ${b} after`;
  if (a) return `${a} before`;
  if (b) return `${b} after`;
  return 'The sermon alone';
}
