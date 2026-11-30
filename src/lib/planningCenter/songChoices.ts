/**
 * Songs Voice Verses already has that may be the one Planning Center sent without words (1.19.28,
 * approved mock-up docs/design/song-choices.html): a title that is nearly the same, or the same
 * writers. Songs from SongSelect first, up to 3. The same CCLI number or title is not a choice: it is
 * used by itself (convert.ts). Pure, checked by tools/checks/planning-center.ts.
 */
import { parseSongSections } from '@/lib/songs';
import type { MediaItem } from '@/types/service';

export interface SongChoice {
  /** The song in the library */
  id: string;
  name: string;
  source: 'songselect' | 'library';
  /** "Traditional Irish · CCLI Song # 30639 · 4 verses" */
  about: string;
  /** Its first line, to recognise it */
  firstLine: string;
}

const SMALL = new Set(['the', 'a', 'an', 'of', 'and', 'to', 'in', 'my', 'o', 'oh']);
/** A title as compared: lower case, no brackets, punctuation or small words */
export const titleWords = (title: string) =>
  title
    .toLowerCase()
    .replace(/\([^)]*\)|\[[^\]]*\]/g, ' ')
    .replace(/[’']/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .split(' ')
    .filter((w) => w && !SMALL.has(w));

const writers = (text?: string) => new Set((text ?? '').toLowerCase().split(/[,;&/|]|\band\b/).map((s) => s.replace(/[^a-z ]/g, '').trim()).filter((s) => s.length > 2));

/** How alike two songs look, 0 to 1: the title's words, and a writer in common */
export function likeness(title: string, author: string | undefined, song: Pick<MediaItem, 'name' | 'author'>): number {
  const a = titleWords(title);
  const b = titleWords(song.name);
  if (!a.length || !b.length) return 0;
  const shared = a.filter((w) => b.includes(w)).length;
  let score = shared / Math.max(a.length, b.length);
  // One title inside the other ("Be Thou My Vision" and "Be Thou My Vision (Slane)" already match fully)
  if (shared === Math.min(a.length, b.length) && shared >= 2) score = Math.max(score, 0.85);
  const w1 = writers(author);
  const w2 = writers(song.author);
  if (w1.size && w2.size && [...w1].some((w) => w2.has(w))) score += 0.2;
  return Math.min(1, score);
}

const verses = (lyrics: string) => parseSongSections(lyrics).length;
const firstLineOf = (lyrics: string) => parseSongSections(lyrics)[0]?.lines[0] ?? '';

/** Up to 3 songs with words that may be this one, SongSelect's first */
export function songChoices(title: string, author: string | undefined, library: MediaItem[]): SongChoice[] {
  return library
    .filter((m) => m.type === 'song' && m.lyrics?.trim())
    .map((m) => ({ m, score: likeness(title, author, m) }))
    .filter((x) => x.score >= 0.6)
    .sort((x, y) => Number(y.m.category === 'SongSelect') - Number(x.m.category === 'SongSelect') || y.score - x.score)
    .slice(0, 3)
    .map(({ m }) => {
      const n = verses(m.lyrics!);
      return {
        id: m.id,
        name: m.name,
        source: m.category === 'SongSelect' ? 'songselect' : 'library',
        about: [m.author, m.ccliNumber && `CCLI Song # ${m.ccliNumber}`, `${n} ${n === 1 ? 'section' : 'sections'}`].filter(Boolean).join(' · '),
        firstLine: firstLineOf(m.lyrics!),
      };
    });
}
