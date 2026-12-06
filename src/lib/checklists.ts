import type { Service } from '@/types/service';
import { serviceType } from '@/lib/serviceTypes';

/**
 * Checklists before the service (1.19.39, approved mock-up docs/design/serving-teams.html, screen 9).
 * A leader makes a list once for one or more positions at the booth (Presentation, Sound, Camera 1),
 * for the types of service it fits, due a set time before the start. The people serving tick it each
 * time at the booth; "Can't do this one" says why, and the live screen shows it at once. What
 * Voice Verses can see for itself (the projector showing, the microphone heard) ticks itself.
 * Who is ready shows on this page and in the booth check. A checklist never stops the service.
 *
 * The lists are settings (localStorage, every window); the ticks are kept per service and day for
 * two weeks. On phones they come with Voice Verses Online.
 */

export type StepKind = 'tick' | 'note';
/** What Voice Verses can check for itself */
export type AutoCheck = 'projector' | 'stage' | 'lowerThird' | 'microphone' | 'speech' | 'bible' | 'service' | 'propresenter';

export const AUTO_CHECKS: { id: AutoCheck; label: string; ticked: string }[] = [
  { id: 'projector', label: 'The projector is showing', ticked: 'the projector is showing' },
  { id: 'stage', label: 'The stage monitor is showing', ticked: 'the stage monitor is showing' },
  { id: 'lowerThird', label: 'The lower third is going out', ticked: 'the lower third is going out' },
  { id: 'microphone', label: 'The preacher’s microphone is heard', ticked: 'the microphone is heard' },
  { id: 'speech', label: 'Speech recognition is ready', ticked: 'speech recognition is ready' },
  { id: 'bible', label: 'The Bible is ready', ticked: 'the Bible is ready' },
  { id: 'service', label: 'Today’s service is loaded', ticked: 'today’s service is loaded' },
  { id: 'propresenter', label: 'ProPresenter is connected', ticked: 'ProPresenter is connected' },
];

export interface ChecklistStep {
  id: string;
  text: string;
  kind: StepKind;
  /** For a note: what to write ("Write who answered") */
  hint?: string;
  /** Voice Verses ticks it when it sees this for itself */
  auto?: AutoCheck;
}

export interface Checklist {
  id: string;
  name: string;
  /** The positions that do it, each on their own: "Camera 1", "Camera 2" */
  positions: string[];
  /** The types of service it is for; empty for every service */
  types: string[];
  /** Done by this many minutes before the start */
  dueBefore: number;
  steps: ChecklistStep[];
  /** Who made it (the person at the booth, or typed) */
  madeBy?: string;
  updatedAt: string;
}

export interface StepMark {
  state: 'done' | 'cant';
  at: number;
  /** A note step's words */
  note?: string;
  /** Why it can't be done */
  why?: string;
  by?: string;
  /** Ticked by Voice Verses itself */
  auto?: boolean;
}

export interface ChecklistRun {
  /** Who is doing it ("Kemi") */
  by?: string;
  marks: Record<string, StepMark>;
  /** The service's day, to forget it after two weeks */
  day: string;
}

export const CHECKLISTS_KEY = 'voice-verses-checklists';
export const RUNS_KEY = 'voice-verses-checklist-runs';
export const CHECKLISTS_CHANGED = 'voice-verses-checklists-changed';
const KEEP_DAYS = 14;

/** Positions offered when making a list; any name can be typed */
export const POSITIONS = ['Presentation', 'Sound', 'Stream', 'Camera 1', 'Camera 2', 'Lighting', 'Stage'];

const newId = (prefix: string) => `${prefix}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
export const dayOf = (d: Date | string) => {
  const x = new Date(d);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
};
const changed = () => {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(CHECKLISTS_CHANGED));
};

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

// ── The lists ────────────────────────────────────────────────────────────────

const cleanStep = (s: Partial<ChecklistStep>): ChecklistStep | null => {
  const text = String(s.text ?? '').trim();
  if (!text) return null;
  const auto = AUTO_CHECKS.some((a) => a.id === s.auto) ? s.auto : undefined;
  return { id: s.id || newId('step'), text, kind: s.kind === 'note' ? 'note' : 'tick', ...(s.hint?.trim() ? { hint: s.hint.trim() } : {}), ...(auto ? { auto } : {}) };
};

export function cleanChecklist(c: Partial<Checklist>): Checklist {
  const unique = (list: unknown) => [...new Set((Array.isArray(list) ? list : []).map((x) => String(x).trim()).filter(Boolean))];
  const due = Number(c.dueBefore);
  return {
    id: c.id || newId('list'),
    name: String(c.name ?? '').trim() || 'Before the service',
    positions: unique(c.positions),
    types: unique(c.types),
    dueBefore: Number.isFinite(due) ? Math.min(240, Math.max(0, Math.round(due))) : 15,
    steps: (Array.isArray(c.steps) ? c.steps : []).map(cleanStep).filter((s): s is ChecklistStep => !!s),
    ...(c.madeBy?.trim() ? { madeBy: c.madeBy.trim() } : {}),
    updatedAt: c.updatedAt || new Date().toISOString(),
  };
}

export function loadChecklists(): Checklist[] {
  const stored = read<{ lists?: Partial<Checklist>[] }>(CHECKLISTS_KEY, {});
  return (Array.isArray(stored.lists) ? stored.lists : []).map(cleanChecklist);
}

function saveLists(lists: Checklist[]) {
  localStorage.setItem(CHECKLISTS_KEY, JSON.stringify({ lists }));
  changed();
}

/** Adds the list, or replaces the one with its id */
export function saveChecklist(list: Partial<Checklist>): Checklist {
  const clean = cleanChecklist({ ...list, updatedAt: new Date().toISOString() });
  const lists = loadChecklists();
  const at = lists.findIndex((l) => l.id === clean.id);
  if (at >= 0) lists[at] = clean;
  else lists.push(clean);
  saveLists(lists);
  return clean;
}

export function removeChecklist(id: string) {
  saveLists(loadChecklists().filter((l) => l.id !== id));
}

/** Ready-made lists to start from: the church changes them to fit its booth */
export const STARTERS: { name: string; positions: string[]; dueBefore: number; steps: Omit<ChecklistStep, 'id'>[] }[] = [
  {
    name: 'Presentation before the service',
    positions: ['Presentation'],
    dueBefore: 15,
    steps: [
      { text: 'The projector is showing', kind: 'tick', auto: 'projector' },
      { text: 'The stage monitor is showing', kind: 'tick', auto: 'stage' },
      { text: 'Today’s service is loaded', kind: 'tick', auto: 'service' },
      { text: 'The preacher’s microphone is heard', kind: 'tick', auto: 'microphone' },
      { text: 'Songs gone through with the worship leader', kind: 'tick' },
      { text: 'Announcements checked for spelling', kind: 'tick' },
    ],
  },
  {
    name: 'Sound before the service',
    positions: ['Sound'],
    dueBefore: 30,
    steps: [
      { text: 'Every microphone tested from the platform', kind: 'tick' },
      { text: 'Spare batteries for the radio microphones', kind: 'tick' },
      { text: 'The band’s line check done', kind: 'tick' },
      { text: 'The preacher’s channel goes to Voice Verses', kind: 'tick', auto: 'microphone' },
      { text: 'Anything not working', kind: 'note', hint: 'Write what, and which channel' },
    ],
  },
  {
    name: 'Stream before the service',
    positions: ['Stream'],
    dueBefore: 15,
    steps: [
      { text: 'The stream is set up with today’s title', kind: 'tick' },
      { text: 'The lower third is going out', kind: 'tick', auto: 'lowerThird' },
      { text: 'Sound reaches the stream at the right level', kind: 'tick' },
      { text: 'The countdown is ready', kind: 'tick' },
    ],
  },
  {
    name: 'Camera before the service',
    positions: ['Camera 1', 'Camera 2'],
    dueBefore: 15,
    steps: [
      { text: 'Battery charged, and the spare in the bag', kind: 'tick' },
      { text: 'Card has room: at least an hour', kind: 'tick' },
      { text: 'White balance set on the pulpit', kind: 'tick' },
      { text: 'Headset: talk to the booth', kind: 'note', hint: 'Write who answered' },
    ],
  },
];

export const fromStarter = (starter: (typeof STARTERS)[number], madeBy?: string): Checklist =>
  cleanChecklist({ ...starter, types: [], madeBy, steps: starter.steps.map((s) => ({ ...s, id: newId('step') })) });

// ── For a service ────────────────────────────────────────────────────────────

const toMinutes = (hhmm: string) => {
  const [h, m] = (hhmm || '10:00').split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
};

/** When the service starts */
export function startsAt(service: Pick<Service, 'date' | 'startTime'>): Date {
  const d = new Date(service.date);
  const mins = toMinutes(service.startTime);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), Math.floor(mins / 60), mins % 60);
}

export const dueAt = (service: Pick<Service, 'date' | 'startTime'>, list: Pick<Checklist, 'dueBefore'>) => new Date(startsAt(service).getTime() - list.dueBefore * 60_000);

/** The lists for this service: those for every service, and those for its type */
export function listsFor(service: Pick<Service, 'name' | 'date'> & { type?: string }, lists = loadChecklists()): Checklist[] {
  const type = serviceType(service);
  return lists.filter((l) => l.positions.length && l.steps.length && (!l.types.length || l.types.includes(type)));
}

export const serviceKey = (service: Pick<Service, 'id' | 'date'>) => `${service.id}|${dayOf(service.date)}`;
const runKey = (service: Pick<Service, 'id' | 'date'>, listId: string, position: string) => `${serviceKey(service)}|${listId}|${position}`;

type Runs = Record<string, ChecklistRun>;
export function loadRuns(): Runs {
  const runs = read<Runs>(RUNS_KEY, {});
  return runs && typeof runs === 'object' ? runs : {};
}

function saveRuns(runs: Runs) {
  // Forget the ticks of services more than two weeks ago
  const oldest = dayOf(new Date(Date.now() - KEEP_DAYS * 86_400_000));
  for (const [key, run] of Object.entries(runs)) if (!run?.day || run.day < oldest) delete runs[key];
  localStorage.setItem(RUNS_KEY, JSON.stringify(runs));
  changed();
}

export function runFor(service: Pick<Service, 'id' | 'date'>, listId: string, position: string, runs = loadRuns()): ChecklistRun {
  return runs[runKey(service, listId, position)] ?? { marks: {}, day: dayOf(service.date) };
}

function updateRun(service: Pick<Service, 'id' | 'date'>, listId: string, position: string, change: (run: ChecklistRun) => void) {
  const runs = loadRuns();
  const key = runKey(service, listId, position);
  const run: ChecklistRun = runs[key] ? { ...runs[key], marks: { ...runs[key].marks } } : { marks: {}, day: dayOf(service.date) };
  change(run);
  runs[key] = run;
  saveRuns(runs);
}

export function markStep(service: Pick<Service, 'id' | 'date'>, listId: string, position: string, stepId: string, mark: Omit<StepMark, 'at'> | null) {
  updateRun(service, listId, position, (run) => {
    if (mark) run.marks[stepId] = { ...mark, at: Date.now() };
    else delete run.marks[stepId];
  });
}

export function setDoer(service: Pick<Service, 'id' | 'date'>, listId: string, position: string, by: string) {
  updateRun(service, listId, position, (run) => {
    run.by = by.trim() || undefined;
  });
}

export type Readiness = 'ready' | 'problem' | 'started' | 'not-started';

export interface ChecklistEntry {
  list: Checklist;
  position: string;
  run: ChecklistRun;
  done: number;
  total: number;
  /** Steps that can't be done, with why */
  problems: { step: ChecklistStep; why: string }[];
  /** Steps Voice Verses ticked */
  byApp: ChecklistStep[];
  state: Readiness;
  due: Date;
  late: boolean;
}

/** A step counts as done when ticked, or for a note when its words are written */
const isDone = (step: ChecklistStep, mark?: StepMark) => mark?.state === 'done' && (step.kind !== 'note' || !!mark.note?.trim() || !!mark.auto);

export function entriesFor(service: Service, now = Date.now(), lists = loadChecklists(), runs = loadRuns()): ChecklistEntry[] {
  return listsFor(service, lists).flatMap((list) =>
    list.positions.map((position) => {
      const run = runFor(service, list.id, position, runs);
      const done = list.steps.filter((s) => isDone(s, run.marks[s.id])).length;
      const problems = list.steps.filter((s) => run.marks[s.id]?.state === 'cant').map((step) => ({ step, why: run.marks[step.id].why ?? '' }));
      const byApp = list.steps.filter((s) => run.marks[s.id]?.auto && run.marks[s.id].state === 'done');
      const total = list.steps.length;
      const touched = Object.values(run.marks).some((m) => !m.auto);
      const state: Readiness = problems.length ? 'problem' : done === total ? 'ready' : touched || done ? 'started' : 'not-started';
      const due = dueAt(service, list);
      return { list, position, run, done, total, problems, byApp, state, due, late: state !== 'ready' && now > due.getTime() };
    }),
  );
}

// ── Ticked by Voice Verses ───────────────────────────────────────────────────

let heardAt = 0;
/** The live screen calls this while it hears sound from the preacher's input */
export const soundHeard = () => {
  heardAt = Date.now();
};
export const heardRecently = (now = Date.now()) => heardAt > 0 && now - heardAt < 5 * 60_000;

/** What Voice Verses can see now, from the booth check's results (ids in lib/boothCheck.ts) */
export function autoResults(items: { id: string; state: string }[], heard = heardRecently()): Partial<Record<AutoCheck, boolean>> {
  const ok = (test: (id: string) => boolean) => {
    const found = items.filter((i) => test(i.id));
    return found.length ? found.every((i) => i.state === 'ok') : undefined;
  };
  const output = (name: string) => ok((id) => id === `screen-${name}` || id === `sdi-${name}` || id === `ndi-${name}`);
  return {
    projector: output('projection'),
    stage: output('confidence'),
    lowerThird: output('lowerThird'),
    microphone: heard || undefined,
    speech: ok((id) => id === 'speech'),
    bible: ok((id) => id === 'bible'),
    service: ok((id) => id === 'service'),
    propresenter: ok((id) => id === 'propresenter'),
  };
}

/**
 * Ticks the steps Voice Verses can see for itself in the lists for this service. A step someone has
 * marked already is left as they marked it; a tick by the app stays once given (it was seen).
 * Returns how many were ticked.
 */
export function applyAuto(service: Service, results: Partial<Record<AutoCheck, boolean>>): number {
  let ticked = 0;
  const runs = loadRuns();
  for (const list of listsFor(service)) {
    for (const step of list.steps) {
      if (!step.auto || results[step.auto] !== true) continue;
      for (const position of list.positions) {
        const key = runKey(service, list.id, position);
        const run = runs[key] ?? { marks: {}, day: dayOf(service.date) };
        if (run.marks[step.id]) continue;
        run.marks = { ...run.marks, [step.id]: { state: 'done', at: Date.now(), auto: true, by: 'Voice Verses' } };
        runs[key] = run;
        ticked++;
      }
    }
  }
  if (ticked) saveRuns(runs);
  return ticked;
}

// ── In words ─────────────────────────────────────────────────────────────────

export const clock = (d: Date) => `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;

/** "Not started · due 8:45", "5 of 7", "Can't: white balance, the pulpit light is off" */
export function entryDetail(e: ChecklistEntry): string {
  if (e.problems.length) {
    const first = e.problems[0];
    const rest = e.problems.length > 1 ? ` and ${e.problems.length - 1} more` : '';
    return `Can’t: ${first.step.text.charAt(0).toLowerCase()}${first.step.text.slice(1)}${first.why ? `, ${first.why}` : ''}${rest}`;
  }
  if (e.state === 'ready') {
    const app = e.byApp.map((s) => AUTO_CHECKS.find((a) => a.id === s.auto)?.ticked ?? s.text.toLowerCase());
    return `${e.done} of ${e.total}${app.length ? ` · ${app.length} ticked by the app: ${app.join(', ')}` : ''}`;
  }
  if (e.state === 'not-started') return `Not started · due ${clock(e.due)}`;
  return `${e.done} of ${e.total} · due ${clock(e.due)}`;
}

export const READINESS_WORD: Record<Readiness, string> = { ready: 'Ready', problem: 'A problem', started: '', 'not-started': 'Not started' };
export const entryPill = (e: ChecklistEntry) => READINESS_WORD[e.state] || `${e.done} of ${e.total}`;
export const entryId = (e: Pick<ChecklistEntry, 'list' | 'position'>) => `${e.list.id}|${e.position}`;
/** "Every service", or the types it is for */
export const typesInWords = (types: string[]) => (types.length ? types.join(', ') : 'Every service');
export const dueInWords = (m: number) => (m === 0 ? 'done by the start' : `done ${m} minutes before the start`);
export const entryName = (e: ChecklistEntry) => (e.run.by ? `${e.position} · ${e.run.by}` : e.position);

/** For the booth check: one line for every checklist of this service */
export function summary(entries: ChecklistEntry[]): { state: 'ok' | 'warn'; detail: string } {
  const ready = entries.filter((e) => e.state === 'ready').length;
  const problems = entries.filter((e) => e.state === 'problem');
  if (ready === entries.length) return { state: 'ok', detail: entries.length === 1 ? `${entryName(entries[0])} is ready.` : `All ${entries.length} are ready.` };
  const late = entries.filter((e) => e.late && e.state !== 'problem');
  const bits = [
    `${ready} of ${entries.length} ready`,
    problems.length ? `${problems.map((e) => e.position).join(', ')} ${problems.length === 1 ? 'has a problem' : 'have problems'}` : '',
    late.length ? `${late.map((e) => e.position).join(', ')} not done by ${clock(late[0].due)}` : '',
  ].filter(Boolean);
  return { state: 'warn', detail: `${bits.join('; ')}.` };
}
