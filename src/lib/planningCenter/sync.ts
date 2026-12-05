/**
 * Planning Center in Voice Verses (1.19.27, approved mock-up docs/design/planning-center.html, D42):
 * connecting with a Personal Access Token, the services that come in (each as one of the church's
 * types of service), and the check that brings plans in: when connected, then every 30 minutes
 * while Voice Verses is open, and on Check now.
 *
 *  - By themselves (the default): the next 2 weeks' plans come in; changes come in by themselves,
 *    with a note of what changed, until an hour before the service. From then until the end of that
 *    day they wait for "Bring them in", so nothing moves under the operator.
 *  - When I choose: plans are listed on the Services page, each with Bring in; changes always wait.
 * What was changed in Voice Verses stays (merge.ts). Pictures and videos are downloaded and kept on
 * this computer (Planning Center removes a plan's files 15 days after it). Voice Verses never
 * changes anything in Planning Center.
 */
import { toast } from 'sonner';
import { desktop } from '@/lib/desktop';
import { clearSecret, setSecret } from '@/lib/secrets';
import { ServiceStorage } from '@/lib/serviceStorage';
import { indexedDBService } from '@/lib/indexedDBService';
import { ccliLicence } from '@/lib/songs';
import { serviceType } from '@/lib/serviceTypes';
import { scriptureSlidesFor } from '@/lib/servicePackage';
import { publish, subscribe } from '@/core/bus';
import type { MediaItem, Service, ServiceSection, ServiceSubsection } from '@/types/service';
import { APP, convertPlan, libraryWordsSig, localSig, sig, songSlides, summaryOf, type Converted, type LibrarySong } from './convert';
import { songChoices } from './songChoices';
import { changesWait, mergeSections, type Change } from './merge';
import * as api from './api';

export { APP };
export type { Change };

export interface PcoType {
  id: string;
  name: string;
  on: boolean;
  /** The church's type of service it comes in as */
  as: string;
  /** "Sunday 6 December, 9:00 and 11:00" */
  next?: string;
}

export interface PcoState {
  connected?: { org: string; person: string; at: string };
  types: PcoType[];
  mode: 'auto' | 'choose';
  lastChecked?: string;
  problem?: { text: string; kind: string };
  /** When I choose: plans not brought in yet */
  available: { key: string; typeId: string; planId: string; name: string; startsAt: string; title: string; items: number }[];
  /** Changes waiting for "Bring them in", by service */
  waiting: Record<string, { name: string; startsAt: string; changes: Change[]; sig: string; notNow?: boolean }>;
  /** Changes that came in by themselves, as a note on the service until read */
  changed: Record<string, { changes: Change[]; at: string }>;
  /** Plan times whose service was deleted here: they don't come back by themselves */
  removed?: string[];
  /** Words chosen for a Planning Center song that has none (1.19.28): its id there → the library song */
  songWords?: Record<string, string>;
}

const KEY = 'voice-verses-planning-center';
export const PCO_CHANGED = 'voice-verses-planning-center-changed';
const EMPTY: PcoState = { types: [], mode: 'auto', available: [], waiting: {}, changed: {} };

export function pcoState(): PcoState {
  try {
    return { ...EMPTY, ...(JSON.parse(localStorage.getItem(KEY) || '{}') as Partial<PcoState>) };
  } catch {
    return { ...EMPTY };
  }
}

function saveState(change: Partial<PcoState> | ((s: PcoState) => Partial<PcoState>)): PcoState {
  const now = pcoState();
  const next = { ...now, ...(typeof change === 'function' ? change(now) : change) };
  localStorage.setItem(KEY, JSON.stringify(next));
  window.dispatchEvent(new Event(PCO_CHANGED));
  return next;
}

export const setMode = (mode: PcoState['mode']) => saveState({ mode });
export const setType = (id: string, change: Partial<Pick<PcoType, 'on' | 'as'>>) => saveState((s) => ({ types: s.types.map((t) => (t.id === id ? { ...t, ...change } : t)) }));
export const notNow = (serviceId: string) => saveState((s) => (s.waiting[serviceId] ? { waiting: { ...s.waiting, [serviceId]: { ...s.waiting[serviceId], notNow: true } } } : {}));
export const readChanges = (serviceId: string) => saveState((s) => ({ changed: Object.fromEntries(Object.entries(s.changed).filter(([id]) => id !== serviceId)) }));

// ---- When and what a plan time is -----------------------------------------------------------

const pad = (n: number) => String(n).padStart(2, '0');
const hhmm = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
const dayOf = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
/** When a service starts, from its day and time here */
export const startOf = (s: Pick<Service, 'date' | 'startTime'>) => {
  const d = new Date(s.date);
  const [h, m] = (s.startTime || '10:00').split(':').map(Number);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), h || 0, m || 0);
};
const nextText = (plan: api.PlanInfo) => {
  const times = plan.times.length ? plan.times.map((t) => new Date(t.startsAt)) : [new Date(plan.sortDate)];
  const day = times[0].toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
  return `${day}, ${times.map(hhmm).join(' and ')}`;
};

// ---- Pictures and videos: downloaded and kept on this computer ------------------------------

const dataUrl = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });

type Got = { image: string } | { video: string };

/** Downloads what the fresh items' pictures and videos point to; a file that fails is left out, and tried again next time */
async function download(sections: ServiceSection[], fresh: Set<ServiceSubsection>, attention: Converted['attention'], cache: Map<string, Got>): Promise<void> {
  const library = await ServiceStorage.getMedia();
  for (const sec of sections) {
    for (const sub of sec.subsections) {
      if (!fresh.has(sub)) continue;
      const slides = [];
      let failed = false;
      for (const slide of sub.slides) {
        const placeholder = slide.type === 'image' ? slide.imageUrl : slide.type === 'video' ? slide.mediaId : '';
        if (!placeholder.startsWith('pco-file:')) {
          slides.push(slide);
          continue;
        }
        const [mediaId, fileId] = placeholder.slice('pco-file:'.length).split('/');
        try {
          let got = cache.get(fileId);
          const known = library.find((m) => m.id === `pco-video-${fileId}`);
          if (!got && slide.type === 'video' && known) got = { video: known.id };
          if (!got) {
            if (!desktop?.planningCenter) throw new api.PcoError('Downloading needs Voice Verses 1.19.27 or later.');
            const file = await desktop.planningCenter.download(await api.fileAddress(mediaId, fileId), fileId);
            const blob = new Blob([file.bytes], { type: file.type });
            if (file.type.startsWith('image/')) got = { image: await dataUrl(blob) };
            else {
              const item: MediaItem = { id: `pco-video-${fileId}`, type: 'video', name: slide.title ?? 'Video', category: APP, mimeType: file.type, sizeBytes: blob.size, createdAt: new Date() };
              await indexedDBService.saveFile(item.id, blob);
              await ServiceStorage.saveMediaItem(item, { by: 'Planning Center' });
              library.push(item);
              got = { video: item.id };
            }
            cache.set(fileId, got);
          }
          if (slide.type === 'image' && 'image' in got) slides.push({ ...slide, imageUrl: got.image });
          else if (slide.type === 'video' && 'video' in got) slides.push({ ...slide, mediaId: got.video });
        } catch (e) {
          failed = true;
          attention.push({ text: `A picture or video in “${sub.name}” didn’t download (${(e as Error).message.replace(/\.$/, '')}). Check now tries again.` });
        }
      }
      sub.slides = slides;
      // A file that didn't come: the next check sees this item as different and tries again
      if (failed && sub.origin) sub.origin.sig = `incomplete-${sub.origin.sig}`;
      if (sub.origin) sub.origin.made = localSig(sub);
    }
  }
}

/** Songs with words go into the song library too, unless it has them already */
async function keepSongs(conv: Converted): Promise<void> {
  if (!conv.songs.length) return;
  const library = (await ServiceStorage.getMedia()).filter((m) => m.type === 'song');
  for (const s of conv.songs) {
    const known = library.find((m) => (s.ccliNumber && m.ccliNumber === s.ccliNumber) || m.name.trim().toLowerCase() === s.title.trim().toLowerCase());
    if (known) continue;
    const item: MediaItem = { id: `pco-song-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`, type: 'song', name: s.title, lyrics: s.lyrics, author: s.author, copyright: s.copyright, ccliNumber: s.ccliNumber, arrangement: s.arrangement, category: APP, createdAt: new Date() };
    await ServiceStorage.saveMediaItem(item, { by: 'Planning Center' });
    library.push(item);
  }
}

/** The library's words for a Planning Center song: the ones chosen for it, else the same CCLI number or title */
function librarySongFor(library: MediaItem[], title: string, ccli?: string, pcoSongId?: string): LibrarySong | null {
  const as = (m: MediaItem, chosen: boolean): LibrarySong => ({ id: m.id, title: m.name, lyrics: m.lyrics ?? '', author: m.author, copyright: m.copyright, ccliNumber: m.ccliNumber, arrangement: m.arrangement, chosen, source: m.category === 'SongSelect' ? 'songselect' : 'library' });
  const chosenId = pcoSongId ? pcoState().songWords?.[pcoSongId] : undefined;
  const chosen = chosenId ? library.find((m) => m.id === chosenId && m.lyrics?.trim()) : undefined;
  if (chosen) return as(chosen, true);
  const m = library.find((x) => x.type === 'song' && ((ccli && x.ccliNumber === ccli) || x.name.trim().toLowerCase() === title.trim().toLowerCase()));
  return m?.lyrics ? as(m, false) : null;
}

async function convert(typeId: string, planId: string, items: Map<string, Promise<api.Doc>>): Promise<Converted> {
  if (!items.has(planId)) items.set(planId, api.planItems(typeId, planId));
  const doc = await items.get(planId)!;
  const library = (await ServiceStorage.getMedia()).filter((m) => m.type === 'song');
  return convertPlan(doc, {
    scriptureSlides: (ref) => scriptureSlidesFor(ref, () => `pco-${Math.random().toString(36).slice(2, 10)}`),
    librarySong: (title, ccli, pcoSongId) => librarySongFor(library, title, ccli, pcoSongId),
    choicesFor: (title, author) => songChoices(title, author, library),
    licence: ccliLicence(),
  });
}

/**
 * Puts the words in (or takes them out) for one Planning Center song, in every service from Planning
 * Center that sings it, from what each item kept (no need to ask Planning Center, so it works offline).
 * An item whose words were changed here is left as it is.
 */
async function refreshSong(pcoSongId: string): Promise<number> {
  const library = (await ServiceStorage.getMedia()).filter((m) => m.type === 'song');
  const licence = ccliLicence();
  let count = 0;
  for (const service of await ServiceStorage.getServices()) {
    if (service.from?.app !== APP) continue;
    let touched = false;
    let entry: NonNullable<NonNullable<Service['from']>['attention']>[number] | null = null;
    const sections = service.sections.map((sec) => ({
      ...sec,
      subsections: sec.subsections.map((sub) => {
        const info = sub.origin?.song;
        if (!info || info.id !== pcoSongId) return sub;
        if (sub.slides.length && localSig(sub) !== sub.origin!.made) return sub;
        const lib = librarySongFor(library, info.title, info.ccli, info.id);
        const next: ServiceSubsection = lib?.lyrics
          ? { ...sub, slides: songSlides(info, lib, licence), origin: { ...sub.origin!, sig: sig([info.base, libraryWordsSig(lib)]) } }
          : { ...sub, slides: [], origin: { ...sub.origin!, sig: info.base } };
        next.origin!.made = localSig(next);
        entry = lib?.lyrics
          ? lib.chosen
            ? { text: `${info.title}: the words from ${lib.source === 'songselect' ? 'SongSelect' : 'your song library'}${lib.title !== info.title ? ` (“${lib.title}”)` : ''}.`, song: info.title, songId: info.id, chosen: { name: lib.title, source: lib.source ?? 'library' } }
            : null
          : { text: `“${info.title}” has no words in Planning Center.`, song: info.title, songId: info.id, choices: songChoices(info.title, info.author, library) };
        touched = true;
        return next;
      }),
    }));
    if (!touched) continue;
    const attention = [...(service.from.attention ?? []).filter((a) => a.songId !== pcoSongId), ...(entry ? [entry] : [])];
    await ServiceStorage.saveService({ ...service, sections, from: { ...service.from, attention } }, { by: 'Planning Center' });
    count++;
  }
  return count;
}

/** Use these words: the library song's words for this Planning Center song, now and from now on */
export async function chooseSongWords(pcoSongId: string, librarySongId: string): Promise<number> {
  saveState((s) => ({ songWords: { ...(s.songWords ?? {}), [pcoSongId]: librarySongId } }));
  return refreshSong(pcoSongId);
}

/** Words typed for a song (Add its words): every Planning Center song with that title gets them now */
export async function refreshSongsTitled(title: string): Promise<number> {
  const want = title.trim().toLowerCase();
  const ids = new Set<string>();
  for (const s of await ServiceStorage.getServices())
    for (const sec of s.from?.app === APP ? s.sections : []) for (const sub of sec.subsections) if (sub.origin?.song && sub.origin.song.title.trim().toLowerCase() === want) ids.add(sub.origin.song.id);
  let n = 0;
  for (const id of ids) n += await refreshSong(id);
  return n;
}

/** Change: forget the words chosen for this song, and offer the songs that may be it again */
export async function forgetSongWords(pcoSongId: string): Promise<number> {
  saveState((s) => ({ songWords: Object.fromEntries(Object.entries(s.songWords ?? {}).filter(([id]) => id !== pcoSongId)) }));
  return refreshSong(pcoSongId);
}

interface Instance {
  key: string;
  type: PcoType;
  plan: api.PlanInfo;
  startsAt: Date;
}

const instancesOf = (type: PcoType, plan: api.PlanInfo): Instance[] =>
  (plan.times.length ? plan.times : [{ id: 'plan', startsAt: plan.sortDate, name: '' }]).map((t) => ({ key: `${plan.id}:${t.id}`, type, plan, startsAt: new Date(t.startsAt) }));

const planNotes = (plan: api.PlanInfo) => [plan.seriesTitle && `Series: ${plan.seriesTitle}`, plan.title && `Plan: ${plan.title}`].filter(Boolean).join('\n') || undefined;

/** A plan time as a new service */
async function bringInNew(inst: Instance, items: Map<string, Promise<api.Doc>>, cache: Map<string, Got>): Promise<Service> {
  const conv = await convert(inst.type.id, inst.plan.id, items);
  const fresh = new Set(conv.sections.flatMap((s) => s.subsections));
  await download(conv.sections, fresh, conv.attention, cache);
  await keepSongs(conv);
  const service: Service = {
    id: `pco-${inst.plan.id}-${inst.key.split(':')[1]}`,
    name: inst.type.name,
    date: dayOf(inst.startsAt),
    startTime: hhmm(inst.startsAt),
    type: inst.type.as || serviceType({ name: inst.type.name, date: inst.startsAt }),
    sections: conv.sections,
    isTemplate: false,
    notes: planNotes(inst.plan),
    from: { app: APP, id: inst.key, updatedAt: inst.plan.updatedAt, receivedAt: new Date().toISOString(), summary: summaryOf(conv.counts), attention: conv.attention },
  };
  await ServiceStorage.saveService(service, { by: 'Planning Center' });
  publish('package.received', { serviceId: service.id, name: service.name, date: `${service.date.getFullYear()}-${pad(service.date.getMonth() + 1)}-${pad(service.date.getDate())}`, from: APP, created: true, warnings: conv.attention.length }, 'planningcenter');
  return service;
}

/** What a newer plan would change in a service that came from it before */
async function changesFor(service: Service, inst: Instance, items: Map<string, Promise<api.Doc>>, useTheirs?: Set<string>) {
  const conv = await convert(inst.type.id, inst.plan.id, items);
  const merged = mergeSections(service.sections, conv.sections, { useTheirs });
  const changes = [...merged.changes];
  const time = hhmm(inst.startsAt);
  const moved = dayOf(inst.startsAt).getTime() !== dayOf(new Date(service.date)).getTime();
  if (time !== service.startTime || moved) changes.unshift({ kind: 'changed', text: moved ? `Now on ${inst.startsAt.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })} at ${time}` : `Starts at ${time} (was ${service.startTime})` });
  return { conv, merged, changes };
}

async function apply(service: Service, inst: Instance, found: Awaited<ReturnType<typeof changesFor>>, cache: Map<string, Got>): Promise<Service> {
  const attention = [...found.conv.attention];
  await download(found.merged.sections, found.merged.fresh, attention, cache);
  await keepSongs(found.conv);
  const next: Service = {
    ...service,
    date: dayOf(inst.startsAt),
    startTime: hhmm(inst.startsAt),
    sections: found.merged.sections,
    notes: planNotes(inst.plan) ?? service.notes,
    from: { app: APP, id: inst.key, updatedAt: inst.plan.updatedAt, receivedAt: new Date().toISOString(), summary: summaryOf(found.conv.counts), attention },
  };
  await ServiceStorage.saveService(next, { by: 'Planning Center' });
  return next;
}

// ---- The check ---------------------------------------------------------------------------------

let running: Promise<void> | null = null;

/** Looks at Planning Center now (one check at a time); problems are kept in the state, in words */
export function checkNow(): Promise<void> {
  if (running) return running;
  running = (async () => {
    const state = pcoState();
    if (!state.connected || !desktop) return;
    window.dispatchEvent(new Event(PCO_CHANGED));
    try {
      const known = await api.serviceTypes();
      const types: PcoType[] = known.map((t) => state.types.find((x) => x.id === t.id) ?? { id: t.id, name: t.name, on: true, as: serviceType({ name: t.name, date: new Date() }) }).map((t, i) => ({ ...t, name: known[i].name }));
      const services = await ServiceStorage.getServices();
      const items = new Map<string, Promise<api.Doc>>();
      const cache = new Map<string, Got>();
      const available: PcoState['available'] = [];
      const waiting: PcoState['waiting'] = {};
      const changed = { ...state.changed };
      let added = 0;
      let updated = 0;
      for (const type of types) {
        const plans = await api.upcomingPlans(type.id);
        type.next = plans[0] ? nextText(plans[0]) : undefined;
        if (!type.on) continue;
        for (const plan of plans) {
          for (const inst of instancesOf(type, plan)) {
            const service = services.find((s) => s.from?.app === APP && s.from.id === inst.key);
            if (!service) {
              // Deleted here: it doesn't come back by itself (When I choose still lists it)
              if (state.mode === 'auto' && state.removed?.includes(inst.key)) continue;
              if (state.mode === 'choose') available.push({ key: inst.key, typeId: type.id, planId: plan.id, name: type.name, startsAt: inst.startsAt.toISOString(), title: plan.title, items: plan.itemsCount });
              else {
                await bringInNew(inst, items, cache);
                added++;
              }
              continue;
            }
            const found = await changesFor(service, inst, items);
            if (!found.changes.length) continue;
            if (state.mode === 'choose' || changesWait(startOf({ date: inst.startsAt, startTime: hhmm(inst.startsAt) }))) {
              const s = sig(found.changes.map((c) => c.text));
              const before = state.waiting[service.id];
              // Named as it is here (the time the operator knows), not as it will be
              waiting[service.id] = { name: `${service.name} · ${service.startTime}`, startsAt: inst.startsAt.toISOString(), changes: found.changes, sig: s, notNow: before?.sig === s ? before.notNow : false };
              if (before?.sig !== s)
                toast(`Planning Center changed ${service.name} · ${service.startTime}`, {
                  description: 'The changes wait for you on the Services page.',
                  action: { label: 'Look', onClick: () => (location.hash = `#/service-planner?service=${encodeURIComponent(service.id)}`) },
                  duration: 12_000,
                });
            } else {
              await apply(service, inst, found, cache);
              changed[service.id] = { changes: found.changes, at: new Date().toISOString() };
              updated++;
            }
          }
        }
      }
      // Choices made while the check ran (a service switched off, its type) are kept
      saveState((now) => ({
        types: types.map((t) => {
          const chosen = now.types.find((x) => x.id === t.id);
          return chosen ? { ...t, on: chosen.on, as: chosen.as } : t;
        }),
        available,
        waiting,
        changed: { ...now.changed, ...changed },
        lastChecked: new Date().toISOString(),
        problem: undefined,
      }));
      publish('planningcenter.checked', { added, updated, waiting: Object.keys(waiting).length, available: available.length }, 'planningcenter');
    } catch (e) {
      const err = e as api.PcoError;
      saveState({ problem: { text: err.message || 'Planning Center didn’t answer.', kind: err.kind ?? 'other' }, lastChecked: new Date().toISOString() });
      publish('planningcenter.checked', { added: 0, updated: 0, waiting: 0, available: 0, problem: err.message }, 'planningcenter');
    }
  })().finally(() => {
    running = null;
    window.dispatchEvent(new Event(PCO_CHANGED));
  });
  return running;
}

export const isChecking = () => running !== null;

async function instanceFor(key: string): Promise<Instance> {
  const [planId] = key.split(':');
  const state = pcoState();
  for (const type of state.types) {
    const plans = await api.upcomingPlans(type.id, 60);
    const plan = plans.find((p) => p.id === planId);
    if (plan) {
      const inst = instancesOf(type, plan).find((i) => i.key === key);
      if (inst) return inst;
    }
  }
  throw new api.PcoError('Planning Center doesn’t have that plan any more.');
}

/** When I choose: brings one plan time in */
export async function bringIn(key: string): Promise<Service> {
  const service = await bringInNew(await instanceFor(key), new Map(), new Map());
  saveState((s) => ({ available: s.available.filter((a) => a.key !== key), removed: (s.removed ?? []).filter((k) => k !== key) }));
  return service;
}

/** Brings waiting changes in (or Planning Center's version of one item changed in both places) */
export async function bringInChanges(serviceId: string, useTheirs?: Set<string>): Promise<Change[]> {
  const service = (await ServiceStorage.getServices()).find((s) => s.id === serviceId);
  if (!service?.from?.id) throw new api.PcoError('That service isn’t from Planning Center.');
  const inst = await instanceFor(service.from.id);
  const found = await changesFor(service, inst, new Map(), useTheirs);
  await apply(service, inst, found, new Map());
  saveState((s) => ({ waiting: Object.fromEntries(Object.entries(s.waiting).filter(([id]) => id !== serviceId)), changed: { ...s.changed, [serviceId]: { changes: found.changes, at: new Date().toISOString() } } }));
  return found.changes;
}

// ---- Connecting ---------------------------------------------------------------------------------

export async function connect(applicationId: string, secret: string): Promise<void> {
  const id = applicationId.trim();
  const pass = secret.trim();
  if (!id || !pass) throw new api.PcoError('Paste both the Application ID and the Secret.', 'key');
  if (/\s|:/.test(id)) throw new api.PcoError('The Application ID is one long code with no spaces. Copy it again from Planning Center.', 'key');
  await setSecret('planningcenter', `${id}:${pass}`);
  try {
    const who = await api.whoAmI();
    const types = (await api.serviceTypes()).map((t) => ({ id: t.id, name: t.name, on: true, as: serviceType({ name: t.name, date: new Date() }) }));
    saveState({ connected: { ...who, at: new Date().toISOString() }, types, problem: undefined, available: [], waiting: {}, changed: {} });
  } catch (e) {
    await clearSecret('planningcenter').catch(() => {});
    throw e;
  }
  void checkNow();
}

/** Forgets the key here (the services that came in stay) */
export async function disconnect(): Promise<void> {
  await clearSecret('planningcenter').catch(() => {});
  localStorage.removeItem(KEY);
  window.dispatchEvent(new Event(PCO_CHANGED));
}

// ---- Running: when connected, then every 30 minutes while Voice Verses is open ---------------------

let timer: ReturnType<typeof setInterval> | null = null;
export function startPlanningCenter(): void {
  if (!desktop || timer) return;
  // A service from Planning Center deleted here: remember its plan time, so it doesn't come back
  subscribe(
    'service.deleted',
    (event) => {
      const m = /^pco-([^-]+)-(.+)$/.exec((event.data as { id: string }).id);
      if (m && pcoState().connected) saveState((s) => ({ removed: [...(s.removed ?? []).filter((k) => k !== `${m[1]}:${m[2]}`), `${m[1]}:${m[2]}`].slice(-200) }));
    },
    { fromOtherWindows: false },
  );
  setTimeout(() => void checkNow(), 4000);
  timer = setInterval(() => void checkNow(), Number(localStorage.getItem('vv-test-pco-every')) || 30 * 60_000);
}
