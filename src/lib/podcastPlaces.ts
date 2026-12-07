import { clock } from './afterService';

/**
 * Where sermons go (1.19.37, approved mock-up docs/design/where-sermons-go.html): the places this
 * computer sends each sermon, and which welcome and closing go around it in each. Kept in
 * localStorage (`podcast-settings`). Hosts that take episodes from another app with a key the church
 * copies from its account (Buzzsprout, Transistor, Podbean, Podigee, Captivate) are sent straight to,
 * once connected (part C2, 1.19.40, D52; the key is kept by the desktop app, never here). The rest
 * (Spreaker, Spotify for Creators, any other) are made ready for the operator to upload in a few
 * copy-and-paste steps.
 */
import type { SendHost } from './desktop';

/** The podcast hosts a church can choose (the approved mock-up's "Add a place"), in that order */
export type HostKind = 'buzzsprout' | 'transistor' | 'podbean' | 'captivate' | 'spreaker' | 'podigee' | 'spotify' | 'other';
/** 'ours': the church's own podcast, kept by Voice Verses Online (part C3a, 1.19.49, D61) */
export type PlaceKind = 'computer' | 'ours' | HostKind;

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
  /** For a host sent straight to: which of the church's podcasts there, and as a draft or published
   * (for our podcast: published at once, or waiting for an admin to approve it) */
  podcastId?: string;
  podcastTitle?: string;
  publish?: boolean;
  /** Set for this computer's branch by the church's admin (D62): followed, not changed here */
  church?: boolean;
}

export interface PodcastSettings {
  /** The church's name, written inside every episode */
  author: string;
  places: PodcastPlace[];
}

export const PODCAST_KEY = 'podcast-settings';
export const PODCAST_CHANGED_EVENT = 'podcast-settings-changed';

const direct = (name: string, url: string) => ({
  name,
  url,
  /** Sent straight there once connected (1.19.40) */
  send: true,
  why: `${name} isn’t connected on this computer yet, so the episode is saved and made ready for you to put up. Connect it in Settings → Podcast to send it straight there.`,
});

export const READY_HOSTS: Record<HostKind, { name: string; url: string; why: string; send?: boolean }> = {
  buzzsprout: direct('Buzzsprout', 'https://www.buzzsprout.com/'),
  transistor: direct('Transistor', 'https://dashboard.transistor.fm/'),
  podbean: direct('Podbean', 'https://www.podbean.com/'),
  captivate: direct('Captivate', 'https://my.captivate.fm/'),
  spreaker: {
    name: 'Spreaker',
    url: 'https://www.spreaker.com/',
    why: 'Spreaker only takes episodes from apps it has registered, after you sign in to Spreaker through them. Voice Verses isn’t one yet, so you put it up there.',
  },
  podigee: direct('Podigee', 'https://app.podigee.com/'),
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

/** What each host sent straight to asks for, and where the church finds it */
export const SEND_HOSTS: Record<SendHost, { fields: string[]; where: string }> = {
  buzzsprout: { fields: ['Buzzsprout’s API token'], where: 'In Buzzsprout: your profile, then API. Copy the API token.' },
  transistor: { fields: ['Transistor’s API key'], where: 'In Transistor: your account, then API key.' },
  podbean: { fields: ['Client ID', 'Client secret'], where: 'In Podbean’s developer site (developers.podbean.com): My Apps, add an app for your podcast, then copy its client ID and secret. Your Podbean plan needs to include the API.' },
  podigee: { fields: ['Podigee’s API key'], where: 'In Podigee: My account, then API. Not every Podigee plan has it.' },
  captivate: { fields: ['User ID', 'API key'], where: 'In Captivate: your name at the top right, My Account, then API key. Copy the user ID and the API key.' },
};

export const isSendHost = (kind: PlaceKind): kind is SendHost => kind in SEND_HOSTS;

/** Two-part keys are kept as "first:second" */
export const joinKey = (parts: string[]) => parts.map((p) => p.trim()).join(':');

/** A place sent straight to its host: connected here, with its podcast chosen */
export const sendsStraight = (p: PodcastPlace, connected: Partial<Record<SendHost, boolean>>) => isSendHost(p.kind) && !!connected[p.kind] && !!p.podcastId;

/** In words: how a host place is sent */
export function sendInWords(p: PodcastPlace, connected: Partial<Record<SendHost, boolean>>): string {
  if (!isSendHost(p.kind)) return '';
  const host = READY_HOSTS[p.kind].name;
  if (!connected[p.kind]) return `Not connected yet: saved, and made ready for you to put up in 3 steps. Connect ${host} below to send it straight there.`;
  if (!p.podcastId) return `Connected. Choose which podcast on ${host} it goes to.`;
  return `Sent straight to “${p.podcastTitle || 'your podcast'}” on ${host}, ${p.publish ? 'published' : 'as a draft to check'}.`;
}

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
      .filter((p: Partial<PodcastPlace>) => p && typeof p.id === 'string' && ['computer', 'ours', ...HOST_KINDS].includes(String(p.kind)))
      .map((p: PodcastPlace) => ({ ...p, name: String(p.name || ''), start: String(p.start || ''), end: String(p.end || ''), on: p.on !== false, podcastId: p.podcastId ? String(p.podcastId) : undefined, podcastTitle: p.podcastTitle ? String(p.podcastTitle) : undefined, publish: p.publish === true, ...(p.church === true ? { church: true } : {}) }));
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
export const placeName = (p: PodcastPlace) => p.name.trim() || (p.kind === 'computer' ? 'This computer' : p.kind === 'ours' ? 'Our podcast' : READY_HOSTS[p.kind].name);

/** A place in someone else's hands: a podcast host (not this computer, not our own podcast) */
export const isHost = (kind: PlaceKind): kind is HostKind => kind !== 'computer' && kind !== 'ours';

/** The place for our podcast, the first time it is added */
export const ourPlace = (): PodcastPlace => ({ id: 'ours', kind: 'ours', name: '', start: '', end: '', on: true, publish: true });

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
