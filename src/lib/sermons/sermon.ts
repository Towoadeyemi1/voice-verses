/**
 * Sermons (1.19.30, approved mock-up docs/design/sermon-preparation.html): what a preacher prepares,
 * kept on this computer (it works without the internet), as blocks in order: points, words to say,
 * scriptures and pictures. A sermon is for a day and one or more of the booth's services that day;
 * it reaches the booth as a sermon package (toService.ts) and becomes the sermon part of each.
 */
import { indexedDBService } from '@/lib/indexedDBService';

export type SermonBlock =
  | { id: string; kind: 'point'; text: string }
  | { id: string; kind: 'words'; text: string }
  | { id: string; kind: 'scripture'; reference: string }
  | { id: string; kind: 'picture'; name: string; dataUrl: string };

export interface Sermon {
  id: string;
  title: string;
  /** YYYY-MM-DD, or '' while not decided */
  date: string;
  /** The booth's services it is for, as the booth named them */
  services: { id: string; name: string; time: string }[];
  blocks: SermonBlock[];
  createdAt: string;
  updatedAt: string;
  /** When it last reached the booth, and what it was then (to know whether it changed since) */
  sentAt?: string;
  sentSig?: string;
}

export const SERMONS_CHANGED = 'voice-verses-sermons-changed';
const FILE = 'sermons';

export const newBlockId = () => `b${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

export async function loadSermons(): Promise<Sermon[]> {
  const blob = await indexedDBService.getFile(FILE);
  if (!blob) return [];
  const list = JSON.parse(await blob.text());
  return Array.isArray(list) ? list : [];
}

async function saveAll(list: Sermon[]): Promise<void> {
  await indexedDBService.saveFile(FILE, new Blob([JSON.stringify(list)], { type: 'application/json' }));
  window.dispatchEvent(new Event(SERMONS_CHANGED));
}

export async function saveSermon(sermon: Sermon): Promise<Sermon> {
  const list = await loadSermons();
  const next = { ...sermon, updatedAt: new Date().toISOString() };
  await saveAll([...list.filter((s) => s.id !== sermon.id), next]);
  return next;
}

/** Remembers that it reached the booth (without counting as a change) */
export async function markSent(id: string, sig: string): Promise<void> {
  const list = await loadSermons();
  await saveAll(list.map((s) => (s.id === id ? { ...s, sentAt: new Date().toISOString(), sentSig: sig } : s)));
}

export async function deleteSermon(id: string): Promise<void> {
  await saveAll((await loadSermons()).filter((s) => s.id !== id));
}

export function newSermon(date = ''): Sermon {
  const now = new Date().toISOString();
  return { id: `sermon-${Date.now().toString(36)}`, title: 'Untitled sermon', date, services: [], blocks: [{ id: newBlockId(), kind: 'point', text: 'Opening' }], createdAt: now, updatedAt: now };
}

/** "4 scriptures · 3 points · 1 picture" */
export function summary(s: Sermon): string {
  const n = (k: SermonBlock['kind']) => s.blocks.filter((b) => b.kind === k).length;
  const words = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;
  return [words(n('scripture'), 'scripture', 'scriptures'), words(n('point'), 'point', 'points'), n('picture') && words(n('picture'), 'picture', 'pictures')].filter(Boolean).join(' · ');
}

export interface SermonPart {
  title: string;
  blocks: SermonBlock[];
}

/** The sermon in parts: each point starts one; what comes before the first is the opening */
export function partsOf(s: Sermon): SermonPart[] {
  const parts: SermonPart[] = [];
  for (const b of s.blocks) {
    if (b.kind === 'point' || !parts.length) parts.push({ title: b.kind === 'point' ? b.text || 'A point' : 'Opening', blocks: [] });
    parts[parts.length - 1].blocks.push(b);
  }
  return parts;
}

