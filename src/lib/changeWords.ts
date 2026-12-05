import type { MediaItem, Service } from '@/types/service';

/**
 * Who changed what (1.19.38): a change to a service or a song in plain words, e.g. "added Communion
 * to “Sunday Celebration”". Null when nothing anyone would notice changed (a save with no change).
 */

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
/** Everything but when it was saved */
const body = <T extends { updatedAt?: string }>(x: T) => ({ ...x, updatedAt: undefined });

const parts = (s: Service) => s.sections.flatMap((sec) => sec.subsections.map((sub) => ({ id: sub.id, name: sub.name, section: sec.name, sub })));

export function describeServiceChange(before: Service | null, after: Service): { what: string; detail: string } | null {
  const name = `“${after.name}”`;
  if (!before) return { what: `added ${after.isTemplate ? 'the template ' : 'the service '}${name}`, detail: 'Services' };
  if (same(body(before), body(after))) return null;
  if (before.name !== after.name) return { what: `renamed “${before.name}” to ${name}`, detail: 'Services' };
  const was = parts(before);
  const now = parts(after);
  const added = now.filter((p) => !was.some((w) => w.id === p.id));
  const removed = was.filter((w) => !now.some((p) => p.id === w.id));
  if (added.length === 1 && !removed.length) return { what: `added ${added[0].name} to ${name}`, detail: `Services · ${added[0].section}` };
  if (removed.length === 1 && !added.length) return { what: `removed ${removed[0].name} from ${name}`, detail: `Services · ${removed[0].section}` };
  if (added.length || removed.length) return { what: `changed the parts of ${name}`, detail: `Services · ${added.length} added, ${removed.length} removed` };
  const changed = now.filter((p) => !same(p.sub, was.find((w) => w.id === p.id)?.sub));
  if (changed.length === 1) return { what: `changed ${changed[0].name} in ${name}`, detail: `Services · ${changed[0].section}` };
  const moved = now.map((p) => p.id).join() !== was.map((p) => p.id).join();
  if (moved && !changed.length) return { what: `changed the order of ${name}`, detail: 'Services' };
  if (before.startTime !== after.startTime || new Date(before.date).getTime() !== new Date(after.date).getTime()) return { what: `changed when ${name} is`, detail: 'Services' };
  return { what: `changed ${name}`, detail: 'Services' };
}

const kindWord = (m: MediaItem) => (m.type === 'song' ? 'the song' : m.type === 'video' ? 'the video' : m.type === 'presentation' ? 'the slides' : 'the picture');

export function describeMediaChange(before: MediaItem | null, after: MediaItem): { what: string; detail: string } | null {
  const name = `“${after.name}”`;
  const detail = after.type === 'song' ? 'Songs' : 'Media';
  if (!before) return { what: `added ${kindWord(after)} ${name}`, detail };
  if (same(body(before), body(after))) return null;
  if (before.name !== after.name) return { what: `renamed “${before.name}” to ${name}`, detail };
  if (after.type === 'song' && (before.lyrics ?? '') !== (after.lyrics ?? '')) return { what: `changed the words of ${name}`, detail };
  if (after.type === 'song' && !same(before.arrangement, after.arrangement)) return { what: `changed the order of ${name}`, detail };
  return { what: `changed ${kindWord(after)} ${name}`, detail };
}
