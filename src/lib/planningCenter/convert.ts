/**
 * A Planning Center plan as a Voice Verses service (1.19.27, approved mock-up
 * docs/design/planning-center.html, D42). Pure: what it needs from the rest of the app (verses,
 * songs already in the library, the CCLI licence) is passed in, so it is checked without a browser
 * (tools/checks/planning-center.ts).
 *
 *  - Headers are the parts of the order; items under a header are its contents. Items before the
 *    first header, and every item when there are no headers, are parts of their own.
 *  - Items before and after the service (service_position pre/post) go in "Before the service" and
 *    "After the service".
 *  - Songs: their words from the arrangement, in its sequence (or the item's own), with the song's
 *    credits; a song with no words in Planning Center uses the library's words if the church has them.
 *  - Items: a reference written in the title or description ("Scripture Reading: John 3:16-21")
 *    becomes scripture slides (listening then expects them); a chapter alone is a mention, not a reading.
 *  - Media: pictures and videos as placeholders (`pco-file:<media>/<attachment>`), downloaded later.
 *  - Notes (item notes and an item's description) go on the stage monitor; length becomes the item's
 *    time, for the timeline and Move on by time.
 * Each item carries `origin` (its Planning Center id and a signature of what came), so a later check
 * can tell what changed there and what was changed here (merge.ts).
 */
import { buildSongSlides, parseSongSections, type Song } from '@/lib/songs';
import { findWrittenReferences } from '@/lib/importers/references';
import type { ImageSlide, LyricsSlide, ScriptureSlide, ServiceSection, ServiceSubsection, Slide, VideoSlide } from '@/types/service';
import type { SongChoice } from './songChoices';

export const APP = 'Planning Center';

/** A JSON:API resource as Planning Center sends it */
export interface Resource {
  type: string;
  id: string;
  attributes: Record<string, unknown>;
  relationships?: Record<string, { data: { type: string; id: string } | { type: string; id: string }[] | null }>;
}
export interface Doc {
  data: Resource[];
  included?: Resource[];
}

/** A song from the library, as convert needs it: chosen by the church for this Planning Center song, or found by itself */
export type LibrarySong = Song & { id?: string; chosen?: boolean; source?: 'songselect' | 'library' };

export interface ConvertHelp {
  /** A written reference as scripture slides (none when it isn't in the Bible) */
  scriptureSlides(reference: string): Promise<ScriptureSlide[]>;
  /** The church's own copy of a song: the one chosen for this Planning Center song, else by CCLI number or title */
  librarySong(title: string, ccli?: string, pcoSongId?: string): LibrarySong | null;
  /** Songs with words that may be this one (songChoices.ts) */
  choicesFor?(title: string, author?: string): SongChoice[];
  licence?: string;
}

/** Something on a service from Planning Center that needs a look, or a choice made for it */
export interface Attention {
  text: string;
  /** A song with no words: its title (Add its words) and its Planning Center id */
  song?: string;
  songId?: string;
  /** Songs Voice Verses has that may be it (1.19.28) */
  choices?: SongChoice[];
  /** Its words were chosen: from which song */
  chosen?: { name: string; source: 'songselect' | 'library' };
}

export interface Converted {
  sections: ServiceSection[];
  /** Songs with words to keep in the song library (if not there yet) */
  songs: Song[];
  counts: { items: number; songs: number; readings: number; pictures: number };
  attention: Attention[];
}

/** A Planning Center song whose words aren't in Planning Center: what is needed to put words in later, without asking it again */
export interface PcoSong {
  id: string;
  title: string;
  /** The order to sing it in (the item's own, else the arrangement's) */
  sequence: string[];
  author?: string;
  copyright?: string;
  ccli?: string;
  /** The signature of what came from Planning Center for the item */
  base: string;
}

/** The signature of words taken from the library, so a later check sees the same item */
export const libraryWordsSig = (lib: Song) => sig({ l: lib.lyrics, arr: lib.arrangement ?? null, a: lib.author ?? null, c: lib.copyright ?? null, n: lib.ccliNumber ?? null });

/** A Planning Center song's slides from a library song's words, with Planning Center's credits first */
export function songSlides(info: Omit<PcoSong, 'base'>, lib: Song, licence?: string): LyricsSlide[] {
  const order = arrangementFor(info.sequence, lib.lyrics);
  const slides = buildSongSlides(
    { title: info.title, lyrics: lib.lyrics, author: info.author ?? lib.author, copyright: info.copyright ?? lib.copyright, ccliNumber: info.ccli ?? lib.ccliNumber, arrangement: order.length ? order : lib.arrangement },
    { licence },
  );
  slides.forEach((s) => (s.id = newId('slide')));
  return slides;
}

/** A short signature of anything (FNV-1a), to tell when it changed */
export function sig(value: unknown): string {
  const text = typeof value === 'string' ? value : JSON.stringify(value);
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36);
}

/** How an item looks here (its name, slides, notes and time): changed here when this changes */
export const localSig = (s: ServiceSubsection) =>
  sig({ n: s.name, s: s.slides.map(({ id: _id, ...rest }) => rest), p: s.presenterNotes ?? '', c: s.countdown?.durationMinutes ?? null });

const str = (v: unknown) => (typeof v === 'string' ? v : v == null ? '' : String(v));
const rel = (r: Resource, name: string) => {
  const d = r.relationships?.[name]?.data;
  return Array.isArray(d) ? d : d ? [d] : [];
};

/** HTML Planning Center sometimes sends in descriptions and notes, as plain lines */
export const plainText = (html: string) =>
  html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|h\d)>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&rsquo;/g, '’')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

/**
 * Planning Center's sequence ("Verse 1", "Chorus 1", "Chorus 1", "Bridge") as the song's own
 * section names, matched without minding case or a "1" the lyrics don't have.
 */
export function arrangementFor(sequence: string[], lyrics: string): string[] {
  const labels = parseSongSections(lyrics).map((s) => s.label);
  const find = (name: string) => {
    const want = name.trim().toLowerCase();
    return labels.find((l) => l.toLowerCase() === want) ?? labels.find((l) => l.toLowerCase() === want.replace(/\s+1$/, '')) ?? null;
  };
  return sequence.map(find).filter((l): l is string => !!l);
}

const minutes = (seconds: unknown) => {
  const n = Number(seconds);
  // Whole minutes (Planning Center keeps seconds; a part's time is shown and counted in minutes)
  return Number.isFinite(n) && n > 0 ? Math.max(1, Math.round(n / 60)) : null;
};

let counter = 0;
const newId = (kind: string) => `pco-${Date.now().toString(36)}-${kind}${counter++}`;

/** The plan's items (with song, arrangement, item_notes, media and media.attachments included) as parts */
export async function convertPlan(doc: Doc, help: ConvertHelp): Promise<Converted> {
  const included = new Map((doc.included ?? []).map((r) => [`${r.type}:${r.id}`, r]));
  const get = (ref: { type: string; id: string }) => included.get(`${ref.type}:${ref.id}`);
  const items = [...doc.data].sort((a, b) => Number(a.attributes.sequence ?? 0) - Number(b.attributes.sequence ?? 0));
  const counts = { items: 0, songs: 0, readings: 0, pictures: 0 };
  const attention: Converted['attention'] = [];
  const songs: Song[] = [];

  const before: ServiceSubsection[] = [];
  const after: ServiceSubsection[] = [];
  const during: ServiceSection[] = [];
  let header: ServiceSection | null = null;

  for (const item of items) {
    const a = item.attributes;
    const type = str(a.item_type);
    const title = str(a.title).trim() || 'Untitled';
    if (type === 'header') {
      header = { id: newId('part'), name: title, subsections: [] };
      during.push(header);
      continue;
    }
    counts.items++;
    const notes = [
      plainText(str(a.description)),
      ...rel(item, 'item_notes')
        .map(get)
        .filter(Boolean)
        .map((n) => {
          const content = plainText(str(n!.attributes.content));
          const category = str(n!.attributes.category_name).trim();
          return content ? (category ? `${category}: ${content}` : content) : '';
        }),
    ].filter(Boolean);
    let slides: Slide[] = [];
    let name = title;
    // A song without words in Planning Center, and the signature of the library words used for it
    let noWords: Omit<PcoSong, 'base'> | null = null;
    let wordsSig = '';
    // What came from Planning Center for this item, for its signature
    const came: Record<string, unknown> = { type, title, notes, length: a.length ?? null };

    if (type === 'song') {
      counts.songs++;
      const song = rel(item, 'song').map(get)[0];
      const arrangement = rel(item, 'arrangement').map(get)[0];
      const songTitle = str(song?.attributes.title).trim() || title;
      const ccli = song?.attributes.ccli_number ? String(song.attributes.ccli_number) : undefined;
      const lyrics = arrangement && arrangement.attributes.lyrics_enabled !== false ? str(arrangement.attributes.lyrics).replace(/\r/g, '').trim() : '';
      const own = (a.custom_arrangement_sequence as string[] | undefined)?.length ? (a.custom_arrangement_sequence as string[]) : ((arrangement?.attributes.sequence as string[] | undefined) ?? []);
      const credits: Song = { title: songTitle, lyrics, author: str(song?.attributes.author).trim() || undefined, copyright: str(song?.attributes.copyright).trim() || undefined, ccliNumber: ccli };
      name = songTitle;
      came.song = { id: song?.id, title: songTitle, lyrics, own, credits: [credits.author, credits.copyright, credits.ccliNumber] };
      if (lyrics) {
        songs.push({ ...credits, arrangement: arrangement?.attributes.sequence ? arrangementFor(arrangement.attributes.sequence as string[], lyrics) : undefined });
        const order = arrangementFor(own, lyrics);
        slides = buildSongSlides({ ...credits, lyrics, arrangement: order.length ? order : credits.arrangement }, { licence: help.licence });
        slides.forEach((s) => (s.id = newId('slide')));
      } else {
        // No words in Planning Center: the library's, chosen or found by itself; else the songs that may be it
        const info = { id: song?.id ?? `item-${item.id}`, title: songTitle, sequence: own, author: credits.author, copyright: credits.copyright, ccli };
        const lib = help.librarySong(songTitle, ccli, info.id);
        noWords = info;
        if (lib?.lyrics) {
          slides = songSlides(info, lib, help.licence);
          wordsSig = libraryWordsSig(lib);
          if (lib.chosen) attention.push({ text: `${songTitle}: the words from ${lib.source === 'songselect' ? 'SongSelect' : 'your song library'}${lib.title !== songTitle ? ` (“${lib.title}”)` : ''}.`, song: songTitle, songId: info.id, chosen: { name: lib.title, source: lib.source ?? 'library' } });
        } else attention.push({ text: `“${songTitle}” has no words in Planning Center.`, song: songTitle, songId: info.id, choices: help.choicesFor?.(songTitle, credits.author) ?? [] });
      }
    } else if (type === 'media') {
      for (const media of rel(item, 'media').map(get).filter(Boolean)) {
        const files = rel(media!, 'attachments').map(get).filter(Boolean);
        for (const f of files) {
          const kind = str(f!.attributes.content_type).toLowerCase();
          const label = str(f!.attributes.display_name || f!.attributes.filename).replace(/\.[a-z0-9]+$/i, '') || str(media!.attributes.title) || title;
          const placeholder = `pco-file:${media!.id}/${f!.id}`;
          if (kind.startsWith('image/')) {
            slides.push({ id: newId('slide'), type: 'image', title: label, imageUrl: placeholder } as ImageSlide);
            counts.pictures++;
          } else if (kind.startsWith('video/')) {
            slides.push({ id: newId('slide'), type: 'video', title: label, mediaId: placeholder, loop: false, sound: true } as VideoSlide);
            counts.pictures++;
          }
        }
        came.media = [...((came.media as unknown[]) ?? []), { id: media!.id, files: files.map((f) => [f!.id, str(f!.attributes.updated_at), str(f!.attributes.content_type)]) }];
      }
      if (!slides.length) attention.push({ text: `“${title}” has no picture or video Voice Verses can show.` });
    } else {
      // A reading written in the item: its verses as slides (a chapter alone is a mention, not a reading)
      const refs = findWrittenReferences(`${title}\n${plainText(str(a.description))}`).filter((r) => !r.chapterOnly);
      for (const r of refs) slides.push(...(await help.scriptureSlides(r.reference)));
      if (refs.length) counts.readings += refs.length;
      came.refs = refs.map((r) => r.reference);
    }

    const sub: ServiceSubsection = { id: newId('item'), name, slides };
    const length = minutes(a.length);
    if (length) sub.countdown = { enabled: false, durationMinutes: length, displayTargets: ['confidence'], alertEnabled: false };
    if (notes.length) sub.presenterNotes = notes.join('\n\n');
    const base = sig(came);
    sub.origin = { app: APP, id: item.id, sig: wordsSig ? sig([base, wordsSig]) : base, made: '', ...(noWords ? { song: { ...noWords, base } } : {}) };
    sub.origin.made = localSig(sub);

    const position = str(a.service_position);
    if (position === 'pre') before.push(sub);
    else if (position === 'post') after.push(sub);
    else if (header) header.subsections.push(sub);
    else during.push({ id: newId('part'), name, subsections: [sub] });
  }

  const sections: ServiceSection[] = [];
  if (before.length) sections.push({ id: newId('part'), name: 'Before the service', subsections: before });
  sections.push(...during.filter((s) => s.subsections.length));
  if (after.length) sections.push({ id: newId('part'), name: 'After the service', subsections: after });
  return { sections, songs, counts, attention };
}

/** "14 items, 4 songs, 1 reading, 3 pictures" */
export function summaryOf(c: Converted['counts']): string {
  const n = (k: number, one: string, many: string) => `${k} ${k === 1 ? one : many}`;
  return [n(c.items, 'item', 'items'), c.songs && n(c.songs, 'song', 'songs'), c.readings && n(c.readings, 'reading', 'readings'), c.pictures && n(c.pictures, 'picture or video', 'pictures and videos')].filter(Boolean).join(', ');
}
