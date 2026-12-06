import { andList } from './groupWords';
import { timeOf, type OnlineEvent, type Place } from './schedule';

/**
 * Checklists on phones, in words (approved mock-up docs/design/serving-teams.html, screen 9; D59).
 * Pure, so CHECK 33 can test it; the database decides who may tick what, and when.
 */

export type StepKind = 'tick' | 'note';
export interface Step {
  id: string;
  text: string;
  kind: StepKind;
}

export interface OnlineChecklist {
  id: string;
  name: string;
  teamId: string | null;
  groupId: string | null;
  /** A team's list: these positions, or everyone serving on the team when empty */
  positionIds: string[];
  /** Types of service; empty: every service */
  kinds: string[];
  dueBefore: number;
  steps: Step[];
  madeBy: string | null;
}

export interface Mark {
  listId: string;
  eventId: string;
  memberId: string;
  stepId: string;
  state: 'done' | 'cant';
  note: string | null;
  at: string;
  by: string | null;
}

export type Readiness = 'ready' | 'problem' | 'started' | 'not-started';

export const DUE_CHOICES = [0, 5, 10, 15, 20, 30, 45, 60, 90, 120];

/** Does the list fit this service? (its types of service) */
export const fitsEvent = (list: Pick<OnlineChecklist, 'kinds'>, event: Pick<OnlineEvent, 'kind'>) => !list.kinds.length || (!!event.kind && list.kinds.includes(event.kind));

/**
 * The lists for one person's place at a service: the same rule as private.checklist_people() in
 * the database. A group's list counts when `inGroup` says they are in it.
 */
export function listsForPlace(
  lists: OnlineChecklist[],
  place: Pick<Place, 'teamId' | 'positionId' | 'status' | 'memberId'>,
  event: Pick<OnlineEvent, 'kind'>,
  inGroup: (groupId: string) => boolean,
): OnlineChecklist[] {
  if (!place.memberId || (place.status !== 'asked' && place.status !== 'yes')) return [];
  return lists.filter(
    (l) =>
      fitsEvent(l, event) && ((l.teamId !== null && l.teamId === place.teamId && (!l.positionIds.length || l.positionIds.includes(place.positionId))) || (l.groupId !== null && inGroup(l.groupId))),
  );
}

/** Each list once per person and service, however many of their places it fits */
export function myLists(
  lists: OnlineChecklist[],
  places: Pick<Place, 'eventId' | 'teamId' | 'positionId' | 'status' | 'memberId'>[],
  events: OnlineEvent[],
  memberId: string,
  inGroup: (groupId: string) => boolean,
) {
  const out: { list: OnlineChecklist; event: OnlineEvent; place: Pick<Place, 'eventId' | 'teamId' | 'positionId' | 'status' | 'memberId'> }[] = [];
  for (const place of places.filter((p) => p.memberId === memberId)) {
    const event = events.find((e) => e.id === place.eventId);
    if (!event) continue;
    for (const list of listsForPlace(lists, place, event, inGroup)) if (!out.some((x) => x.list.id === list.id && x.event.id === event.id)) out.push({ list, event, place });
  }
  return out.sort((a, b) => a.event.startsAt.localeCompare(b.event.startsAt) || a.list.name.localeCompare(b.list.name));
}

export const dueAt = (event: Pick<OnlineEvent, 'startsAt'>, list: Pick<OnlineChecklist, 'dueBefore'>) => new Date(new Date(event.startsAt).getTime() - list.dueBefore * 60_000);

/** "done 15 minutes before the start", "done by the start" */
export const dueInWords = (m: number) => (m === 0 ? 'done by the start' : `done ${m} minutes before the start`);

/** "For: Camera 1, Camera 2 · Sunday service · done 15 minutes before the start" */
export function forWords(list: Pick<OnlineChecklist, 'positionIds' | 'kinds' | 'dueBefore' | 'groupId'>, positions: { id: string; name: string }[], whole: string): string {
  const who = list.groupId ? whole : list.positionIds.length ? andList(list.positionIds.map((id) => positions.find((p) => p.id === id)?.name ?? 'a position')) : `everyone serving on ${whole}`;
  return `For: ${who} · ${list.kinds.length ? andList(list.kinds) : 'every service'} · ${dueInWords(list.dueBefore)}`;
}

export interface Progress {
  done: number;
  total: number;
  /** The first step someone said can't be done */
  problem: { step: Step; mark: Mark } | null;
  state: Readiness;
  /** The next step still to do */
  next: Step | null;
}

/** How far one person is through one list at one service */
export function progressOf(list: Pick<OnlineChecklist, 'steps' | 'id'>, marks: Mark[], eventId: string, memberId: string): Progress {
  const mine = marks.filter((m) => m.listId === list.id && m.eventId === eventId && m.memberId === memberId);
  const markOf = (s: Step) => mine.find((m) => m.stepId === s.id);
  const done = list.steps.filter((s) => markOf(s)?.state === 'done').length;
  const bad = list.steps.find((s) => markOf(s)?.state === 'cant');
  const total = list.steps.length;
  const next = list.steps.find((s) => !markOf(s)) ?? null;
  const state: Readiness = bad ? 'problem' : total > 0 && done === total ? 'ready' : mine.length ? 'started' : 'not-started';
  return { done, total, problem: bad ? { step: bad, mark: markOf(bad)! } : null, state, next };
}

const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

/** Who is ready, in words: "6 of 6", "Can't: white balance set, the pulpit light is off", "Not started · due 8:45" */
export function readinessLine(p: Progress, due: Date): string {
  if (p.problem) return `Can’t: ${lower(p.problem.step.text)}, ${lower(p.problem.mark.note ?? 'no reason given')}`;
  if (p.state === 'not-started') return `Not started · due ${timeOf(due.toISOString())}`;
  return `${p.done} of ${p.total}`;
}
export const READINESS_PILL: Record<Readiness, string> = { ready: 'Ready', problem: 'A problem', started: '', 'not-started': 'Not started' };
export const readinessPill = (p: Progress) => READINESS_PILL[p.state] || `${p.done} of ${p.total}`;

/** A step on the phone, in words: "8:31", "Can't: the pulpit light is off · Samuel told" */
export function markLine(mark: Mark | undefined, leaders: string): string | null {
  if (!mark) return null;
  if (mark.state === 'cant') return `Can’t: ${mark.note ?? ''}${leaders ? ` · ${leaders} told` : ''}`;
  return mark.note ? `${mark.note} · ${timeOf(mark.at)}` : timeOf(mark.at);
}

/** Steps as the editor keeps them: words trimmed, empty steps left out, ids kept or made */
export function cleanSteps(steps: { id?: string; text: string; kind?: StepKind }[], makeId: () => string): Step[] {
  const seen = new Set<string>();
  const out: Step[] = [];
  for (const s of steps) {
    const text = s.text.trim().slice(0, 200);
    if (!text) continue;
    let id = s.id && /^[\w-]{1,40}$/.test(s.id) ? s.id : makeId();
    while (seen.has(id)) id = makeId();
    seen.add(id);
    out.push({ id, text, kind: s.kind === 'note' ? 'note' : 'tick' });
  }
  return out.slice(0, 40);
}
