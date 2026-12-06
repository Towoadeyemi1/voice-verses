/**
 * People and roles at the booth (1.19.38, approved mock-up docs/design/roles.html, D50).
 *
 * Off until a church turns it on. When on, the app asks who is at the booth: each person taps their
 * name and types a 4-digit code they chose. Everyone sees every page; each person changes only the
 * parts their role looks after. Live, Clear, Logo and alerts are never locked, so a service never
 * waits. At most two super admins add people, choose roles and set new codes.
 *
 * Everything stays on this computer and works offline. Codes are kept only as a salted hash. This
 * protects a shared booth computer from mistakes and curious hands, not from someone determined who
 * owns the computer (said plainly in Settings → People and roles).
 */

export type PartId = 'live' | 'alerts' | 'screens' | 'services' | 'songs' | 'media' | 'listening' | 'connections' | 'after' | 'computer';
export type Level = 'see' | 'change';

export interface Person {
  id: string;
  name: string;
  /** The colour behind their initials */
  colour: string;
  /** The role they started from (a preset id), or 'own' once parts were changed by hand */
  preset: PresetId | 'own';
  parts: Partial<Record<PartId, Level>>;
  superAdmin: boolean;
  /** Absent until they choose their code at the booth (new people, and after New code) */
  salt?: string;
  codeHash?: string;
  /** Wrong codes in a row, and when they may try again after 5 */
  wrong?: number;
  waitUntil?: number;
}

export interface People {
  /** Ask who is at the booth */
  enabled: boolean;
  people: Person[];
}

export interface AtBooth {
  personId: string;
  since: string;
}

const KEY = 'voice-verses-people';
const AT_KEY = 'voice-verses-at-booth';
export const PEOPLE_CHANGED = 'voice-verses-people-changed';
export const MAX_SUPER_ADMINS = 2;
export const CODE_LENGTH = 4;
export const TRIES_BEFORE_WAIT = 5;
export const WAIT_MS = 60_000;

/** Parts that are never locked: the service never waits for a code */
export const ALWAYS: PartId[] = ['live', 'alerts'];

export const PARTS: { id: PartId; label: string; desc: string }[] = [
  { id: 'live', label: 'Live', desc: 'Take slides, verses and songs; Clear; Logo. Never locked, so the service never waits.' },
  { id: 'alerts', label: 'Alerts and countdowns', desc: 'Never locked, so a message can always go up.' },
  { id: 'screens', label: 'Screens and outputs', desc: 'Which display shows what, DeckLink, NDI, network outputs' },
  { id: 'services', label: 'Services', desc: 'The order of service, its parts and times' },
  { id: 'songs', label: 'Songs', desc: 'Adding songs and changing their words' },
  { id: 'media', label: 'Media, slides and looks', desc: 'Pictures, videos, looks, colour teams and the logo' },
  { id: 'listening', label: 'Listening, Bibles, spirit and cues', desc: 'The microphone, features, translations, spirit and its cues' },
  { id: 'connections', label: 'ProPresenter, Planning Center and devices', desc: 'Connections to other apps and devices' },
  { id: 'after', label: 'After the service and podcast', desc: 'The recording, the episode and where sermons go' },
  { id: 'computer', label: 'This computer', desc: 'What it is for, the library folder and updates' },
];

export const partLabel = (id: PartId) => PARTS.find((p) => p.id === id)?.label ?? id;

export type PresetId = 'present' | 'plan' | 'songs' | 'sound' | 'podcast' | 'admin';

export const PRESETS: { id: PresetId; label: string; desc: string; parts: PartId[] }[] = [
  { id: 'present', label: 'Runs the presentation', desc: 'Live, alerts and countdowns', parts: [] },
  { id: 'plan', label: 'Plans services', desc: 'Services, media and slides, Planning Center', parts: ['services', 'media', 'songs', 'connections'] },
  { id: 'songs', label: 'Songs', desc: 'Adds and edits songs', parts: ['songs'] },
  { id: 'sound', label: 'Sound and listening', desc: 'Listening, Bibles, spirit and cues', parts: ['listening'] },
  { id: 'podcast', label: 'Podcast', desc: 'After the service and where sermons go', parts: ['after'] },
  { id: 'admin', label: 'Admin', desc: 'Everything except people and roles', parts: ['screens', 'services', 'songs', 'media', 'listening', 'connections', 'after', 'computer'] },
];

export const presetParts = (id: PresetId): Partial<Record<PartId, Level>> => {
  const preset = PRESETS.find((p) => p.id === id) ?? PRESETS[0];
  return Object.fromEntries(PARTS.map((p) => [p.id, ALWAYS.includes(p.id) || preset.parts.includes(p.id) ? 'change' : 'see'])) as Record<PartId, Level>;
};

/** What a person is, in a few words: "Super admin", a role's name, or the parts they change */
export const describe = (p: Person): string => {
  if (p.superAdmin) return 'Super admin';
  if (p.preset !== 'own') return PRESETS.find((x) => x.id === p.preset)?.label ?? 'Runs the presentation';
  const parts = changeableParts(p).filter((x) => !ALWAYS.includes(x));
  return parts.length ? `Changes ${parts.map((x) => partLabel(x).toLowerCase()).join(', ')}` : 'Runs the presentation';
};

export const changeableParts = (p: Person): PartId[] => PARTS.map((x) => x.id).filter((id) => ALWAYS.includes(id) || p.superAdmin || p.parts[id] === 'change');

export const initials = (name: string) => {
  const words = name.replace(/[^\p{L}\p{N} ]/gu, ' ').split(/\s+/).filter(Boolean);
  if (!words.length) return '?';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[words.length - 1][0]).toUpperCase();
};

/** Colours white initials read on (4.5:1 or more) */
export const COLOURS = ['#7c3aed', '#1f5fa3', '#9a3a27', '#156e37', '#8f5410', '#1c6e65', '#5b4bd8', '#a3245e', '#4a5568', '#2f6f8f'];

const newId = () => `p-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

// ── Storage ───────────────────────────────────────────────────────────────────

export function loadPeople(): People {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (raw && Array.isArray(raw.people)) return { enabled: !!raw.enabled, people: raw.people };
  } catch {
    /* a damaged list reads as off: the booth is never locked by a bad file */
  }
  return { enabled: false, people: [] };
}

function savePeople(next: People) {
  localStorage.setItem(KEY, JSON.stringify(next));
  window.dispatchEvent(new Event(PEOPLE_CHANGED));
}

function update(change: (p: People) => People) {
  savePeople(change(loadPeople()));
}

export function loadAtBooth(): AtBooth | null {
  try {
    const raw = JSON.parse(localStorage.getItem(AT_KEY) || 'null');
    return raw && typeof raw.personId === 'string' ? raw : null;
  } catch {
    return null;
  }
}

/** The person at the booth, when asking who is at the booth is on */
export function currentPerson(people = loadPeople()): Person | null {
  if (!people.enabled) return null;
  const at = loadAtBooth();
  return (at && people.people.find((p) => p.id === at.personId)) || null;
}

function setAtBooth(personId: string | null) {
  if (personId) localStorage.setItem(AT_KEY, JSON.stringify({ personId, since: new Date().toISOString() }));
  else localStorage.removeItem(AT_KEY);
  window.dispatchEvent(new Event(PEOPLE_CHANGED));
}

// ── What someone can change ───────────────────────────────────────────────────

/** Parts a super admin opened once for whoever is at the booth (until they leave that page) */
const openedOnce = new Set<PartId>();
/** Show me the fix is under way: a problem on screen is fixed by whoever is at the booth */
let fixing = 0;
export function beginFix() {
  fixing++;
  window.dispatchEvent(new Event(PEOPLE_CHANGED));
}
export function endFix() {
  fixing = Math.max(0, fixing - 1);
  window.dispatchEvent(new Event(PEOPLE_CHANGED));
}

export function canChange(part: PartId, people = loadPeople()): boolean {
  if (!people.enabled || ALWAYS.includes(part)) return true;
  const person = currentPerson(people);
  if (!person) return false;
  return person.superAdmin || person.parts[part] === 'change' || openedOnce.has(part) || fixing > 0;
}

/** Only super admins change People and roles */
export function canManagePeople(people = loadPeople()): boolean {
  if (!people.enabled) return true;
  return !!currentPerson(people)?.superAdmin;
}

/** Who looks after a part: the people (not super admins) who change it, else the super admins */
export function whoLooksAfter(part: PartId, people = loadPeople()): Person[] {
  const keepers = people.people.filter((p) => !p.superAdmin && p.parts[part] === 'change');
  return keepers.length ? keepers : people.people.filter((p) => p.superAdmin);
}

export const namesList = (names: string[]) => (names.length <= 1 ? names[0] ?? '' : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`);

export function openOnce(part: PartId) {
  openedOnce.add(part);
  window.dispatchEvent(new Event(PEOPLE_CHANGED));
}

export function closeOpenedOnce(part: PartId) {
  if (openedOnce.delete(part)) window.dispatchEvent(new Event(PEOPLE_CHANGED));
}

// ── Codes ─────────────────────────────────────────────────────────────────────

const hex = (buf: ArrayBuffer | Uint8Array) => Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');

export async function hashCode(code: string, salt: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(code), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode(salt), iterations: 120_000 }, key, 256);
  return hex(bits);
}

export const isCode = (code: string) => new RegExp(`^\\d{${CODE_LENGTH}}$`).test(code);

/** Codes nobody should choose: the same digit four times, or straight runs */
export const tooEasy = (code: string) => /^(\d)\1{3}$/.test(code) || '0123456789'.includes(code) || '9876543210'.includes(code);

export async function setCode(personId: string, code: string): Promise<void> {
  if (!isCode(code)) throw new Error(`The code is ${CODE_LENGTH} digits`);
  const salt = hex(crypto.getRandomValues(new Uint8Array(16)));
  const codeHash = await hashCode(code, salt);
  update((p) => ({ ...p, people: p.people.map((x) => (x.id === personId ? { ...x, salt, codeHash, wrong: 0, waitUntil: undefined } : x)) }));
}

export type CodeResult = { ok: boolean; wait?: number; triesLeft?: number };

/** Seconds still to wait before this person may try again (0 when they may) */
export const waitLeft = (p: Person, now = Date.now()) => (p.waitUntil && p.waitUntil > now ? Math.ceil((p.waitUntil - now) / 1000) : 0);

export async function checkCode(personId: string, code: string, now = Date.now()): Promise<CodeResult> {
  const person = loadPeople().people.find((p) => p.id === personId);
  if (!person?.salt || !person.codeHash) return { ok: false };
  const wait = waitLeft(person, now);
  if (wait) return { ok: false, wait };
  const right = (await hashCode(code, person.salt)) === person.codeHash;
  if (right) {
    update((p) => ({ ...p, people: p.people.map((x) => (x.id === personId ? { ...x, wrong: 0, waitUntil: undefined } : x)) }));
    return { ok: true };
  }
  const wrong = (person.wrong ?? 0) + 1;
  const waitUntil = wrong >= TRIES_BEFORE_WAIT ? now + WAIT_MS : undefined;
  update((p) => ({ ...p, people: p.people.map((x) => (x.id === personId ? { ...x, wrong: waitUntil ? 0 : wrong, waitUntil } : x)) }));
  return waitUntil ? { ok: false, wait: Math.ceil(WAIT_MS / 1000) } : { ok: false, triesLeft: TRIES_BEFORE_WAIT - wrong };
}

/** Sign in with a code. Switching person never touches what is on the screens. */
export async function signIn(personId: string, code: string): Promise<CodeResult> {
  const result = await checkCode(personId, code);
  if (result.ok) {
    openedOnce.clear();
    setAtBooth(personId);
    const person = loadPeople().people.find((p) => p.id === personId);
    if (person) logChange({ part: 'people', what: 'signed in', detail: describe(person) });
  }
  return result;
}

/** First time at the booth: the code they choose, then signed in */
export async function chooseCodeAndSignIn(personId: string, code: string): Promise<void> {
  await setCode(personId, code);
  openedOnce.clear();
  setAtBooth(personId);
  const person = loadPeople().people.find((p) => p.id === personId);
  if (person) logChange({ part: 'people', what: 'chose their code and signed in', detail: describe(person) });
}

// ── Changing the list (super admins) ──────────────────────────────────────────

/** Turning it on: the person turning it on becomes the first super admin and is at the booth */
export async function turnOn(name: string, code: string): Promise<Person> {
  const people = loadPeople();
  const existing = people.people.filter((p) => p.superAdmin && p.codeHash);
  if (existing.length) {
    update((p) => ({ ...p, enabled: true }));
    return existing[0];
  }
  const person: Person = { id: newId(), name: name.trim(), colour: COLOURS[0], preset: 'admin', parts: presetParts('admin'), superAdmin: true };
  savePeople({ enabled: true, people: [person, ...people.people] });
  await setCode(person.id, code);
  setAtBooth(person.id);
  logChange({ part: 'people', what: 'turned on Ask who is at the booth', detail: 'Super admin' });
  return person;
}

export function turnOff() {
  logChange({ part: 'people', what: 'turned off Ask who is at the booth', detail: 'Anyone can change anything, as before' });
  update((p) => ({ ...p, enabled: false }));
}

export function addPerson(name: string, preset: PresetId = 'present'): Person {
  const people = loadPeople();
  const used = new Set(people.people.map((p) => p.colour));
  const person: Person = { id: newId(), name: name.trim(), colour: COLOURS.find((c) => !used.has(c)) ?? COLOURS[people.people.length % COLOURS.length], preset, parts: presetParts(preset), superAdmin: false };
  savePeople({ ...people, people: [...people.people, person] });
  logChange({ part: 'people', what: `added ${person.name}`, detail: describe(person) });
  return person;
}

export function setPreset(personId: string, preset: PresetId) {
  update((p) => ({ ...p, people: p.people.map((x) => (x.id === personId ? { ...x, preset, parts: presetParts(preset) } : x)) }));
  const person = loadPeople().people.find((x) => x.id === personId);
  if (person) logChange({ part: 'people', what: `set ${person.name} to ${PRESETS.find((x) => x.id === preset)?.label}`, detail: 'People and roles' });
}

export function setPart(personId: string, part: PartId, level: Level) {
  if (ALWAYS.includes(part)) return;
  update((p) => ({
    ...p,
    people: p.people.map((x) => {
      if (x.id !== personId) return x;
      const parts = { ...x.parts, [part]: level };
      const matches = PRESETS.find((pr) => PARTS.every((pt) => (presetParts(pr.id)[pt.id] ?? 'see') === (parts[pt.id] ?? 'see')));
      return { ...x, parts, preset: matches?.id ?? 'own' };
    }),
  }));
  const person = loadPeople().people.find((x) => x.id === personId);
  if (person) logChange({ part: 'people', what: `${level === 'change' ? 'let' : 'set'} ${person.name} ${level === 'change' ? 'change' : 'to only see'} ${partLabel(part).toLowerCase()}`, detail: 'People and roles' });
}

export function renamePerson(personId: string, name: string) {
  if (!name.trim()) return;
  update((p) => ({ ...p, people: p.people.map((x) => (x.id === personId ? { ...x, name: name.trim() } : x)) }));
}

/** New code: they choose another the next time they tap their name */
export function clearCode(personId: string) {
  update((p) => ({ ...p, people: p.people.map((x) => (x.id === personId ? { ...x, salt: undefined, codeHash: undefined, wrong: 0, waitUntil: undefined } : x)) }));
  const person = loadPeople().people.find((x) => x.id === personId);
  if (person) logChange({ part: 'people', what: `set a new code for ${person.name}`, detail: 'They choose it the next time they tap their name' });
}

export type RemoveProblem = 'last-super-admin' | 'at-booth';

export function canRemove(personId: string, people = loadPeople()): RemoveProblem | null {
  const person = people.people.find((p) => p.id === personId);
  if (!person) return null;
  if (person.superAdmin && people.people.filter((p) => p.superAdmin).length <= 1) return 'last-super-admin';
  if (loadAtBooth()?.personId === personId) return 'at-booth';
  return null;
}

export function removePerson(personId: string) {
  if (canRemove(personId)) return;
  const person = loadPeople().people.find((x) => x.id === personId);
  update((p) => ({ ...p, people: p.people.filter((x) => x.id !== personId) }));
  if (person) logChange({ part: 'people', what: `removed ${person.name}`, detail: describe(person) });
}

export type SuperProblem = 'full' | 'last';

/** Make someone a super admin (at most two), or step one down (never the last) */
export function setSuperAdmin(personId: string, on: boolean): SuperProblem | null {
  const people = loadPeople();
  const supers = people.people.filter((p) => p.superAdmin);
  if (on && supers.length >= MAX_SUPER_ADMINS) return 'full';
  if (!on && supers.length <= 1) return 'last';
  update((p) => ({ ...p, people: p.people.map((x) => (x.id === personId ? { ...x, superAdmin: on, ...(on ? { preset: 'admin' as const, parts: presetParts('admin') } : {}) } : x)) }));
  const person = loadPeople().people.find((x) => x.id === personId);
  if (person) logChange({ part: 'people', what: on ? `made ${person.name} a super admin` : person.id === loadAtBooth()?.personId ? 'stepped down as super admin' : `stepped ${person.name} down as super admin`, detail: 'People and roles' });
  return null;
}

/** Switch: back to Who is at the booth?, keeping everything on the screens */
export function switchPerson() {
  openedOnce.clear();
  window.dispatchEvent(new Event(SWITCH_REQUESTED));
}
export const SWITCH_REQUESTED = 'voice-verses-switch-person';

// ── Who changed what ──────────────────────────────────────────────────────────

export type LogPart = PartId | 'people';

/** How to put a change back */
export type Undo =
  | { type: 'key'; key: string; before: string | null; after: string | null }
  | { type: 'service' | 'media'; id: string; before: unknown | null; after: unknown | null }
  | { type: 'screens'; before: unknown; after: unknown };

export interface Change {
  id: string;
  at: string;
  /** Who: a person's id, or empty for the app or another app (named in `by`) */
  personId?: string;
  by: string;
  part: LogPart;
  what: string;
  detail?: string;
  undo?: Undo;
  /** It was put back (by whom) */
  putBack?: string;
  /** Changes to the same thing by the same person a few minutes apart become one */
  coalesce?: string;
}

export const LOG_DAYS = 30;
const LOG_MAX = 600;
const LOG_FILE = 'people-changes';
/** A value bigger than this is listed but can't be put back (a logo picture, say) */
const UNDO_MAX = 256 * 1024;
export const LOG_CHANGED = 'voice-verses-changes-changed';

let log: Change[] | null = null;
let loading: Promise<Change[]> | null = null;
let writing = Promise.resolve();

type FileStore = { getFile(id: string): Promise<Blob | undefined>; saveFile(id: string, b: Blob): Promise<void> };
let files: FileStore | null = null;
/** Where the log is kept (IndexedDB in the app; memory in the checks) */
export function setLogStore(store: FileStore | null) {
  files = store;
  log = null;
  loading = null;
}

const fresh = (list: Change[], now = Date.now()) => list.filter((c) => now - new Date(c.at).getTime() < LOG_DAYS * 86_400_000).slice(-LOG_MAX);

export async function loadLog(): Promise<Change[]> {
  if (log) return log;
  if (!loading) {
    loading = (async () => {
      try {
        const blob = await files?.getFile(LOG_FILE);
        const list = blob ? JSON.parse(await blob.text()) : [];
        log = fresh(Array.isArray(list) ? list : []);
      } catch {
        log = [];
      }
      return log;
    })();
  }
  return loading;
}

/** The whole list stays small: the oldest changes lose Put it back first */
const LOG_BYTES = 6 * 1024 * 1024;
function trim(list: Change[]) {
  let size = JSON.stringify(list).length;
  for (const c of list) {
    if (size <= LOG_BYTES) break;
    if (!c.undo) continue;
    size -= JSON.stringify(c.undo).length;
    c.undo = undefined;
  }
}

function persist() {
  const list = log ?? [];
  trim(list);
  writing = writing.then(() => files?.saveFile(LOG_FILE, new Blob([JSON.stringify(list)], { type: 'application/json' })).catch(() => {}));
  window.dispatchEvent(new Event(LOG_CHANGED));
}

const small = (v: unknown) => {
  if (v === null || v === undefined) return true;
  const text = typeof v === 'string' ? v : JSON.stringify(v);
  return text.length <= UNDO_MAX;
};

/** Write down one change. Only while Ask who is at the booth is on (a church that hasn't turned it on keeps no list). */
export function logChange(change: { part: LogPart; what: string; detail?: string; undo?: Undo; by?: string; byPerson?: string; coalesce?: string }) {
  const people = loadPeople();
  if (!people.enabled) return;
  const person = change.byPerson ? people.people.find((p) => p.id === change.byPerson) ?? null : change.by ? null : currentPerson(people);
  const by = person?.name ?? change.by ?? 'Someone';
  const undo = change.undo && small(change.undo.before) && small(change.undo.after) ? change.undo : undefined;
  void loadLog().then((list) => {
    const last = list[list.length - 1];
    // A slider, a typed name or a sermon sent as it is written: one change per person and thing, a few minutes apart
    if (change.coalesce && last && last.coalesce === change.coalesce && last.by === by && !last.putBack && Date.now() - new Date(last.at).getTime() < 3 * 60_000) {
      if (last.undo && undo && last.undo.type === undo.type) last.undo = { ...last.undo, after: undo.after } as Undo;
      else last.undo = undefined;
      last.at = new Date().toISOString();
      if (last.undo?.type === 'key' && last.undo.before === last.undo.after) list.pop();
    } else {
      list.push({ id: `c-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`, at: new Date().toISOString(), personId: person?.id, by, part: change.part, what: change.what, detail: change.detail, undo, coalesce: change.coalesce });
    }
    log = fresh(list);
    persist();
  });
}

export async function markPutBack(id: string) {
  const list = await loadLog();
  const entry = list.find((c) => c.id === id);
  if (!entry) return;
  entry.putBack = currentPerson()?.name ?? 'Someone';
  persist();
}

// ── Settings kept in localStorage: which part each belongs to ─────────────────

export const WATCHED_KEYS: Record<string, { part: PartId; what: string }> = {
  'voice-verses-screen-shapes': { part: 'screens', what: 'the shape of a screen' },
  'voice-verses-network': { part: 'screens', what: 'the network outputs' },
  'cornerstone-confidence-settings': { part: 'screens', what: 'the stage monitor' },
  'voice-verses-features': { part: 'listening', what: 'the features' },
  'cornerstone-bible-version': { part: 'listening', what: 'the Bible translation' },
  'voice-verses-listen-from': { part: 'listening', what: 'where the booth hears the preacher' },
  transcription_language: { part: 'listening', what: 'the language' },
  'ai-assistant-settings': { part: 'listening', what: 'the AI' },
  'voice-verses-templates': { part: 'media', what: 'the looks' },
  'voice-verses-template-assignments': { part: 'media', what: 'which look each screen uses' },
  'voice-verses-look-themes': { part: 'media', what: 'the saved themes' },
  'voice-verses-color-team': { part: 'media', what: 'the colour team' },
  'global-service-logo': { part: 'media', what: 'the church logo' },
  'voice-verses-propresenter': { part: 'connections', what: 'ProPresenter' },
  'voice-verses-api': { part: 'connections', what: 'other apps and devices' },
  'podcast-settings': { part: 'after', what: 'where sermons go' },
  'voice-verses-church-types': { part: 'services', what: 'the types of service' },
  'voice-verses-checklists': { part: 'services', what: 'the checklists' },
  'voice-verses-role': { part: 'computer', what: 'what this computer is for' },
};

let watching = false;
let quiet = 0;

/** Make a change without writing it down (putting a change back is written down once, by itself) */
export async function withoutLog<T>(fn: () => T | Promise<T>): Promise<T> {
  quiet++;
  try {
    return await fn();
  } finally {
    quiet--;
  }
}
export const logging = () => quiet === 0;

/** In the operator window: write down changes to the settings above, made by the person at the booth */
export function watchSettings() {
  if (watching || typeof Storage === 'undefined') return;
  watching = true;
  const set = Storage.prototype.setItem;
  const remove = Storage.prototype.removeItem;
  const note = (store: Storage, key: string, after: string | null) => {
    if (store !== window.localStorage) return;
    const watched = WATCHED_KEYS[key];
    if (!watched || quiet || !loadPeople().enabled) return;
    const before = store.getItem(key);
    if (before === after) return;
    logChange({ part: watched.part, what: `changed ${watched.what}`, detail: partLabel(watched.part), undo: { type: 'key', key, before, after }, coalesce: key });
  };
  Storage.prototype.setItem = function (key: string, value: string) {
    try {
      note(this, key, String(value));
    } catch {
      /* the list never stops a setting saving */
    }
    return set.call(this, key, value);
  };
  Storage.prototype.removeItem = function (key: string) {
    try {
      note(this, key, null);
    } catch {
      /* the list never stops a setting saving */
    }
    return remove.call(this, key);
  };
}

/** A log line reads "<who> <what>" */
export const sentence = (c: Change) => `${c.by} ${c.what}`;
