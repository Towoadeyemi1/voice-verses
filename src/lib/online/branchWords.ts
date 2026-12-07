/**
 * Branches (D62), in words and rules: where each branch's sermons go, the three ways of setting it
 * (one podcast for the whole church, each branch its own, some of each), how each place reads on a
 * branch's card, and how a branch's booth follows its part while keeping what was set only on it.
 * Pure, so CHECK 36 can check it.
 */
import { HOST_KINDS, isSendHost, newPlaceId, READY_HOSTS, type PlaceKind, type PodcastPlace, type PodcastSettings } from '@/lib/podcastPlaces';

export interface BranchPlace {
  kind: PlaceKind;
  /** What the church calls it there ("Youth Nights") */
  name?: string;
  /** Our podcast: published at once (else it waits for the main church); a host: published (else a draft) */
  publish?: boolean;
}

export interface Branch {
  id: string;
  name: string;
  isMain: boolean;
  places: BranchPlace[];
}

export type BranchMode = 'one' | 'each' | 'some';

export const MODES: { id: BranchMode; label: string }[] = [
  { id: 'one', label: 'One podcast for the whole church' },
  { id: 'each', label: 'Each branch its own' },
  { id: 'some', label: 'Some of each' },
];

const KINDS: PlaceKind[] = ['computer', 'ours', ...HOST_KINDS];

/** Only well-made places, each kind once, from what was saved */
export function placesFrom(raw: unknown): BranchPlace[] {
  if (!Array.isArray(raw)) return [];
  const out: BranchPlace[] = [];
  for (const p of raw) {
    if (!p || typeof p !== 'object') continue;
    const kind = (p as { kind?: unknown }).kind as PlaceKind;
    if (!KINDS.includes(kind) || out.some((o) => o.kind === kind)) continue;
    const name = (p as { name?: unknown }).name;
    const publish = (p as { publish?: unknown }).publish;
    out.push({ kind, ...(typeof name === 'string' && name.trim() ? { name: name.trim().slice(0, 120) } : {}), ...(typeof publish === 'boolean' ? { publish } : {}) });
  }
  return out;
}

/** Which of the three ways the branches are set: worked out from where they send */
export function modeOf(branches: Branch[]): BranchMode {
  if (!branches.length) return 'one';
  const shares = (k: PlaceKind) => branches.filter((b) => b.places.some((p) => p.kind === k)).length;
  const hosts = branches.some((b) => b.places.some((p) => p.kind !== 'ours' && p.kind !== 'computer'));
  if (shares('ours') === branches.length && !hosts) return 'one';
  if (shares('ours') <= 1 && KINDS.filter((k) => k !== 'computer').every((k) => shares(k) <= 1)) return 'each';
  return 'some';
}

/**
 * Choosing one of the three ways. One podcast: every branch sends to Our podcast, the main church
 * published at once and the others waiting for it to approve (this computer kept where it was).
 * Each branch its own: Our podcast stays with the main church only; a branch left with nowhere keeps
 * its sermons on its computer. Some of each changes nothing: each branch is set by itself.
 */
export function applyMode(mode: BranchMode, branches: Branch[]): Branch[] {
  if (mode === 'some') return branches;
  return branches.map((b) => {
    const computer = b.places.filter((p) => p.kind === 'computer');
    if (mode === 'one') return { ...b, places: [{ kind: 'ours', publish: b.isMain }, ...computer] };
    const own = b.isMain ? b.places : b.places.filter((p) => p.kind !== 'ours');
    return { ...b, places: own.length ? own : [{ kind: 'computer' }] };
  });
}

/** A place's name as the church sees it */
export const kindName = (k: PlaceKind) => (k === 'computer' ? 'This computer' : k === 'ours' ? 'Our podcast' : READY_HOSTS[k].name);

/** How one place reads on a branch's card: its name and, smaller, how it goes */
export function chip(p: BranchPlace, isMain: boolean, podcastTitle: string | null, only: boolean): { name: string; how: string } {
  if (p.kind === 'computer') return only ? { name: 'This computer only', how: 'saved, no internet needed' } : { name: 'This computer', how: '' };
  if (p.kind === 'ours') {
    const published = p.publish ?? isMain;
    return { name: 'Our podcast', how: `${podcastTitle ? `${podcastTitle} · ` : ''}${published ? 'published' : 'waits for the main church to approve'}` };
  }
  const how = isSendHost(p.kind) ? (p.publish ? 'published' : 'a draft') : 'made ready';
  return { name: kindName(p.kind), how: p.name ? `${p.name} · ${how}` : how };
}

/** Our podcast for a branch: published at once unless set to wait (the main church publishes) */
export const oursPublishes = (b: Pick<Branch, 'isMain' | 'places'>) => b.places.find((p) => p.kind === 'ours')?.publish ?? b.isMain;

/**
 * The booth follows its branch: each place the church set for it is there (made if missing, with no
 * welcome or closing until chosen here), marked as the church's, with how it is published; a place
 * the church took away goes. Places set only on this computer stay, and so do the welcome and
 * closing, folders and connections chosen here.
 */
export function followBranch(local: PodcastSettings, branch: Pick<Branch, 'isMain' | 'places'>): PodcastSettings {
  const wanted = new Set(branch.places.map((p) => p.kind));
  let places = local.places.filter((p) => !(p.church && !wanted.has(p.kind)));
  for (const bp of branch.places) {
    const publish = bp.kind === 'ours' ? (bp.publish ?? branch.isMain) : bp.publish;
    const i = places.findIndex((p) => p.kind === bp.kind);
    if (i >= 0) {
      const p = places[i];
      places = places.map((x, j) => (j === i ? { ...p, church: true, ...(publish !== undefined ? { publish } : {}), name: p.name || (bp.name ?? '') } : x));
    } else {
      const made: PodcastPlace = {
        id: bp.kind === 'ours' ? 'ours' : newPlaceId(),
        kind: bp.kind,
        name: bp.name ?? '',
        url: bp.kind !== 'computer' && bp.kind !== 'ours' ? READY_HOSTS[bp.kind].url : undefined,
        folder: '',
        start: '',
        end: '',
        on: true,
        church: true,
        ...(publish !== undefined ? { publish } : {}),
      };
      places = [...places, made];
    }
  }
  return { ...local, places };
}

/** Did following the branch change anything? */
export const samePlaces = (a: PodcastSettings, b: PodcastSettings) => JSON.stringify(a.places) === JSON.stringify(b.places);

/** "2 of 3 branches", when the licence has a limit */
export const limitLine = (count: number, limit: number | null) => (limit ? `${count} of ${limit} branch${limit === 1 ? '' : 'es'} your licence allows` : '');

/** Can another branch be added? */
export const canAdd = (count: number, limit: number | null) => limit === null || count < limit;
