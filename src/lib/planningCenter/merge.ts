/**
 * Bringing a newer Planning Center plan into a service that came from it before (1.19.27, D42):
 * what changed there comes in, and what was changed here stays.
 *  - An item changed only in Planning Center: the new one comes in (CHANGED).
 *  - An item changed here (its slides, name, notes or time differ from how it came in): it stays.
 *    If Planning Center changed it too, it is listed so the operator can choose theirs instead.
 *  - Something added here (an item or a part Planning Center doesn't know) stays where it was put:
 *    after the item it followed.
 *  - An item removed in Planning Center goes, unless it was changed here.
 * Pure (no storage, no network): checked by tools/checks/planning-center.ts.
 */
import type { ServiceSection, ServiceSubsection } from '@/types/service';
import { APP, localSig } from './convert';

export interface Change {
  kind: 'added' | 'changed' | 'removed' | 'kept' | 'yours';
  text: string;
  /** For "yours": the Planning Center item, to take theirs instead */
  itemId?: string;
}

export interface Merged {
  sections: ServiceSection[];
  changes: Change[];
  /** The items that came in from Planning Center this time (their pictures to download) */
  fresh: Set<ServiceSubsection>;
}

const fromPco = (s: ServiceSubsection) => s.origin?.app === APP;
const changedHere = (s: ServiceSubsection) => fromPco(s) && localSig(s) !== s.origin!.made;
const q = (name: string) => `“${name}”`;

/** In words, how Planning Center's item differs from what is here */
function describe(was: ServiceSubsection, now: ServiceSubsection): string {
  const a = was.countdown?.durationMinutes;
  const b = now.countdown?.durationMinutes;
  if (was.name !== now.name) return `${q(was.name)} is now ${q(now.name)}`;
  if (!was.slides.length && now.slides.length && now.slides[0].type === 'lyrics') return `${now.name}: its words came in`;
  const words = (s: ServiceSubsection) => s.slides.map((x) => ('content' in x ? x.content : x.type === 'scripture' ? x.title : x.type)).join('|');
  if (words(was) !== words(now)) return `${now.name}: ${now.slides[0]?.type === 'lyrics' ? 'new words or order' : 'new slides'}`;
  if (a !== b && b) return `${now.name}: ${a ?? 0} → ${b} minutes`;
  if ((was.presenterNotes ?? '') !== (now.presenterNotes ?? '')) return `${now.name}: new notes`;
  return `${now.name} changed`;
}

export function mergeSections(current: ServiceSection[], incoming: ServiceSection[], { useTheirs = new Set<string>() }: { useTheirs?: Set<string> } = {}): Merged {
  const changes: Change[] = [];
  const kept: Change[] = [];
  const here = new Map<string, ServiceSubsection>();
  for (const sec of current) for (const sub of sec.subsections) if (fromPco(sub)) here.set(sub.origin!.id, sub);
  const used = new Set<string>();
  const fresh = new Set<ServiceSubsection>();
  const take = (sub: ServiceSubsection) => (fresh.add(sub), sub);

  // Planning Center's order, with what is here where it may stay
  const out: ServiceSection[] = incoming.map((sec) => {
    const same = current.find((c) => c.name === sec.name);
    const subsections: ServiceSubsection[] = [];
    sec.subsections.forEach((theirs, i) => {
      const id = theirs.origin!.id;
      const mine = here.get(id);
      used.add(id);
      if (!mine) {
        const prev = subsections[subsections.length - 1] ?? null;
        changes.push({ kind: 'added', text: prev ? `${q(theirs.name)}, after ${q(prev.name)}` : i === 0 && sec.subsections.length > 1 ? `${q(theirs.name)}, at the start of ${sec.name}` : `${q(theirs.name)}, in ${sec.name}` });
        subsections.push(take(theirs));
        return;
      }
      const theyChanged = mine.origin!.sig !== theirs.origin!.sig;
      if (!changedHere(mine)) {
        if (theyChanged) {
          changes.push({ kind: 'changed', text: describe(mine, theirs) });
          subsections.push(take({ ...theirs, id: mine.id }));
        } else subsections.push(mine);
      } else if (useTheirs.has(id)) {
        // Chosen: Planning Center's version, even when it was offered before
        changes.push({ kind: 'changed', text: describe(mine, theirs) });
        subsections.push(take({ ...theirs, id: mine.id }));
      } else if (!theyChanged) subsections.push(mine);
      else {
        // Changed in both: what is here stays, and the newer one is offered
        changes.push({ kind: 'yours', text: `You changed ${q(mine.name)} here, so yours is kept. Planning Center changed it too.`, itemId: id });
        subsections.push({ ...mine, origin: { ...mine.origin!, sig: theirs.origin!.sig } });
      }
    });
    return { ...sec, id: same?.id ?? sec.id, collapsed: same?.collapsed, operatorNotes: same?.operatorNotes, subsections };
  });

  // What is here and not in Planning Center's plan: added here (stays), or removed there
  const place = (sectionName: string, after: ServiceSubsection | null, sub: ServiceSubsection, sectionIndex: number) => {
    let sec = out.find((s) => s.name === sectionName);
    if (!sec) {
      // A part added here: after the part that came before it here
      const before = current.slice(0, sectionIndex).reverse().map((c) => out.findIndex((o) => o.name === c.name)).find((i) => i >= 0);
      const original = current[sectionIndex];
      sec = { ...original, subsections: [] };
      out.splice(before === undefined ? 0 : before + 1, 0, sec);
    }
    const at = after ? sec.subsections.findIndex((s) => s.id === after.id || (after.origin && s.origin?.id === after.origin.id)) : -1;
    sec.subsections.splice(at + 1, 0, sub);
  };
  current.forEach((sec, si) => {
    let previous: ServiceSubsection | null = null;
    for (const sub of sec.subsections) {
      const pco = fromPco(sub);
      if (pco && used.has(sub.origin!.id)) {
        previous = sub;
        continue;
      }
      if (pco && !changedHere(sub)) {
        changes.push({ kind: 'removed', text: q(sub.name) });
        continue;
      }
      if (pco) changes.push({ kind: 'yours', text: `Planning Center removed ${q(sub.name)}. You changed it here, so it stays.` });
      else kept.push({ kind: 'kept', text: `${q(sub.name)}, which you added in Voice Verses, stays where you put it.` });
      place(sec.name, previous, sub, si);
      previous = sub;
    }
  });

  // Words about what was kept only when something else changed
  return { sections: out.filter((s) => s.subsections.length || current.some((c) => c.id === s.id)), changes: changes.length ? [...changes, ...kept] : [], fresh };
}

/**
 * Whether changes wait for the operator (the approved rule): from an hour before the service starts
 * until the end of its day, so nothing moves under the operator. Before that they come in by themselves.
 */
export function changesWait(start: Date, now = new Date()): boolean {
  const end = new Date(start);
  end.setHours(23, 59, 59, 999);
  return now.getTime() >= start.getTime() - 60 * 60_000 && now.getTime() <= end.getTime();
}
