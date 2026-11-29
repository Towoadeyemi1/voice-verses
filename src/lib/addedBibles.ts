/**
 * The Bibles a church adds (1.19.24, approved mock-up docs/design/bible-page.html): free public-domain
 * translations from eBible.org, added in one click, and Bible files. Each is kept whole on this
 * computer (IndexedDB, too big for localStorage), so it works without the internet; the list (names,
 * short names, verse counts) is in localStorage, so every window can label them. A version is
 * `added:<id>` (e.g. added:bsb).
 */
import type { BibleBook } from '@/lib/bibleFiles';
import { indexedDBService } from '@/lib/indexedDBService';

export interface AddedBible {
  id: string;
  /** Its short name on the screens: BSB, YLT */
  abbreviation: string;
  name: string;
  verses: number;
  /** Where it came from: eBible.org (one click) or a file */
  source: 'ebible' | 'file';
  /** "Public domain", or what the file said */
  licence?: string;
  addedAt: string;
}

export const ADDED_BIBLES_CHANGED = 'voice-verses-added-bibles-changed';
const LIST = 'voice-verses-added-bibles';
const fileKey = (id: string) => `bible-${id}`;
const loaded = new Map<string, Promise<BibleBook[] | null>>();

export const addedVersion = (id: string) => `added:${id}` as const;
export const isAddedVersion = (version: string): version is `added:${string}` => version.startsWith('added:');
export const addedIdOf = (version: string) => version.slice('added:'.length);

export function addedBibles(): AddedBible[] {
  try {
    const list = JSON.parse(localStorage.getItem(LIST) || '[]');
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

export const addedBible = (id: string) => addedBibles().find((b) => b.id === id) ?? null;

function saveList(list: AddedBible[]) {
  localStorage.setItem(LIST, JSON.stringify(list));
  window.dispatchEvent(new Event(ADDED_BIBLES_CHANGED));
}

/** An id from a short name that isn't taken yet: bsb, bsb-2… */
export function newAddedId(abbreviation: string): string {
  const base = abbreviation.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'bible';
  const taken = new Set(addedBibles().map((b) => b.id));
  let id = base;
  for (let n = 2; taken.has(id); n++) id = `${base}-${n}`;
  return id;
}

/** Keeps a Bible on this computer and lists it; adding the same id again replaces it. */
export async function addBible(books: BibleBook[], info: Omit<AddedBible, 'addedAt'>): Promise<AddedBible> {
  await indexedDBService.saveFile(fileKey(info.id), new Blob([JSON.stringify(books)], { type: 'application/json' }));
  loaded.set(info.id, Promise.resolve(books));
  const entry: AddedBible = { ...info, addedAt: new Date().toISOString() };
  saveList([...addedBibles().filter((b) => b.id !== info.id), entry]);
  return entry;
}

export async function removeBible(id: string): Promise<void> {
  await indexedDBService.deleteFile(fileKey(id)).catch(() => {});
  loaded.delete(id);
  saveList(addedBibles().filter((b) => b.id !== id));
}

/** The whole Bible, read once from this computer (null when it isn't here any more) */
export function loadAddedBible(id: string): Promise<BibleBook[] | null> {
  let bible = loaded.get(id);
  if (!bible) {
    bible = (async () => {
      try {
        const blob = await indexedDBService.getFile(fileKey(id));
        return blob ? (JSON.parse(await blob.text()) as BibleBook[]) : null;
      } catch {
        return null;
      }
    })();
    bible.then((b) => b ?? loaded.delete(id));
    loaded.set(id, bible);
  }
  return bible;
}
