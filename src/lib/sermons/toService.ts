/**
 * A sermon in the booth (1.19.30): the sermon package a pulpit sends (POST /api/v1/sermons), and how
 * it becomes the sermon part of each service it is for. Each point is a slide of its words, each
 * scripture its verse slides (listening then expects them, rule 1 unchanged), each picture a picture
 * slide; the words to say go with the item before them, on the stage monitor. Sent again, it replaces
 * what it put there before and nothing else, in the same place. Pure: checked by tools/checks/sermon-check.ts.
 */
import { z } from 'zod';
import type { ServiceSection, ServiceSubsection, Slide } from '@/types/service';
import type { Sermon } from './sermon';

export const SERMON_APP = 'Sermon';
/** A part a sermon goes in (as Services and service packages already recognise one) */
const SERMON_PART = /word|sermon|message|preach|teaching|bible/i;

export interface SermonPackage {
  id: string;
  title: string;
  date: string;
  /** The booth's services it is for */
  services: string[];
  items: SermonItem[];
}

export type SermonItem =
  | { id: string; kind: 'point'; text: string; notes?: string }
  | { id: string; kind: 'scripture'; reference: string; notes?: string }
  | { id: string; kind: 'picture'; name: string; dataUrl: string; notes?: string };

/** What a sermon sends: its points, scriptures and pictures, each with the words to say after it */
export function packageOf(s: Sermon): SermonPackage {
  const items: SermonItem[] = [];
  let leading: string[] = [];
  for (const b of s.blocks) {
    if (b.kind === 'words') {
      if (!b.text.trim()) continue;
      const last = items[items.length - 1];
      if (last) last.notes = [last.notes, b.text.trim()].filter(Boolean).join('\n\n');
      else leading.push(b.text.trim());
      continue;
    }
    if (b.kind === 'point' && b.text.trim()) items.push({ id: b.id, kind: 'point', text: b.text.trim() });
    if (b.kind === 'scripture' && b.reference.trim()) items.push({ id: b.id, kind: 'scripture', reference: b.reference.trim() });
    if (b.kind === 'picture' && b.dataUrl) items.push({ id: b.id, kind: 'picture', name: b.name, dataUrl: b.dataUrl });
    if (leading.length && items.length === 1) {
      items[0].notes = leading.join('\n\n');
      leading = [];
    }
  }
  return { id: s.id, title: s.title.trim() || 'Sermon', date: s.date, services: s.services.map((x) => x.id), items };
}

/** The id of a slide a sermon item makes, so the pulpit can show exactly that slide */
export const slideId = (sermonId: string, itemId: string, n = 0) => `sermon-${sermonId}-${itemId}-${n}`;

/** The sermon's items as service items (scripture slides come from the Bible here) */
export async function itemsOf(pkg: SermonPackage, scriptureSlides: (reference: string, newId: () => string) => Promise<Slide[]>): Promise<{ items: ServiceSubsection[]; missing: string[] }> {
  const items: ServiceSubsection[] = [];
  const missing: string[] = [];
  for (const it of pkg.items) {
    const origin = { app: SERMON_APP, id: `${pkg.id}:${it.id}`, sig: '', made: '' };
    let slides: Slide[] = [];
    let name = '';
    if (it.kind === 'point') {
      name = it.text;
      slides = [{ id: slideId(pkg.id, it.id), type: 'announcement', title: it.text, content: it.text }];
    } else if (it.kind === 'scripture') {
      name = it.reference;
      let n = 0;
      slides = await scriptureSlides(it.reference, () => slideId(pkg.id, it.id, n++));
      if (!slides.length) missing.push(it.reference);
    } else {
      name = it.name || 'Picture';
      slides = [{ id: slideId(pkg.id, it.id), type: 'image', title: name, imageUrl: it.dataUrl }];
    }
    if (!slides.length) continue;
    items.push({ id: `sermon-${pkg.id}-${it.id}`, name, slides, ...(it.notes ? { presenterNotes: it.notes } : {}), origin });
  }
  return { items, missing };
}

/** A service with the sermon in its sermon part (a part "The Word" is added when it has none) */
export function putSermon(sections: ServiceSection[], pkgId: string, items: ServiceSubsection[]): ServiceSection[] {
  const mine = (sub: ServiceSubsection) => sub.origin?.app === SERMON_APP && sub.origin.id.startsWith(`${pkgId}:`);
  // Where it was before, else the sermon part, else a new part at the end
  let at = sections.findIndex((sec) => sec.subsections.some(mine));
  let index = at >= 0 ? sections[at].subsections.findIndex(mine) : -1;
  const out = sections.map((sec) => ({ ...sec, subsections: sec.subsections.filter((sub) => !mine(sub)) }));
  if (at < 0) {
    at = out.findIndex((sec) => SERMON_PART.test(sec.name));
    index = at >= 0 ? out[at].subsections.length : -1;
  }
  if (at < 0) {
    out.push({ id: `sermon-part-${pkgId}`, name: 'The Word', subsections: [] });
    at = out.length - 1;
    index = 0;
  }
  out[at] = { ...out[at], subsections: [...out[at].subsections.slice(0, index), ...items, ...out[at].subsections.slice(index)] };
  return out;
}

const Item = z.discriminatedUnion('kind', [
  z.object({ id: z.string().max(80), kind: z.literal('point'), text: z.string().max(400), notes: z.string().max(8000).optional() }),
  z.object({ id: z.string().max(80), kind: z.literal('scripture'), reference: z.string().max(80), notes: z.string().max(8000).optional() }),
  z.object({ id: z.string().max(80), kind: z.literal('picture'), name: z.string().max(200), dataUrl: z.string().max(6_000_000).regex(/^data:image\/(png|jpe?g|gif|webp);base64,/), notes: z.string().max(8000).optional() }),
]);
const Package = z.object({ id: z.string().min(1).max(80), title: z.string().max(200), date: z.string().max(10), services: z.array(z.string().max(120)).max(10), items: z.array(Item).max(200) });

/** Checks a sermon package; throws with what is wrong, in words */
export function parseSermonPackage(input: unknown): SermonPackage {
  const r = Package.safeParse(input);
  if (!r.success) throw new Error(`This isn’t a sermon Voice Verses can read (${r.error.issues[0]?.path.join('.') || 'sermon'}: ${r.error.issues[0]?.message}).`);
  return r.data as SermonPackage;
}
