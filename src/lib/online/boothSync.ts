import { subscribe } from '@/core/bus';
import { ServiceStorage } from '@/lib/serviceStorage';
import { startsAt } from '@/lib/checklists';
import { serviceType } from '@/lib/serviceTypes';
import { buildRunSheet } from '@/lib/runSheet';
import type { Service } from '@/types/service';
import { online } from './client';
import { session, type MyChurch } from './api';
import { keepToday } from './today';
import { saveQueue, saveToday } from './todayWords';
import { boothBranch, listBranches } from './branches';
import { followBranch, samePlaces } from './branchWords';
import { loadPodcast, savePodcast } from '@/lib/podcastPlaces';

/**
 * The booth connected to Voice Verses Online (docs/design/online-start.html, screen 2; D53):
 * services go online by themselves (the next 8 weeks, their times and types; never the words of
 * songs or scriptures), so leaders can plan who serves. The booth never waits for it: everything
 * here runs in the background, a failure is kept as "last in touch", and it tries again.
 */
export interface BoothState {
  churchId: string;
  churchName: string;
  boothId: string;
  /** Services go online by themselves */
  sendServices: boolean;
  /** When the booth last reached Voice Verses Online (ISO) */
  lastInTouch?: string;
  /** Why the last try didn't reach it, in words */
  problem?: string;
  /** The branch this booth is at (D62), as last heard */
  branchId?: string;
  branchName?: string;
  branchIsMain?: boolean;
}

export const BOOTH_KEY = 'voice-verses-online-booth';
export const BOOTH_CHANGED = 'voice-verses-online-booth-changed';
const WEEKS = 8;
const EVERY = 5 * 60_000;

export function boothState(): BoothState | null {
  try {
    const s = JSON.parse(localStorage.getItem(BOOTH_KEY) || 'null');
    return s && typeof s.churchId === 'string' && typeof s.boothId === 'string' ? s : null;
  } catch {
    return null;
  }
}

function saveBooth(s: BoothState | null) {
  try {
    if (s) localStorage.setItem(BOOTH_KEY, JSON.stringify(s));
    else localStorage.removeItem(BOOTH_KEY);
  } catch {
    // kept for this run only
  }
  window.dispatchEvent(new CustomEvent(BOOTH_CHANGED));
}

export const updateBooth = (change: Partial<BoothState>) => {
  const s = boothState();
  if (s) saveBooth({ ...s, ...change });
};

/** Connects this computer as one of the church's booths (an admin's sign-in) */
export async function connectBooth(church: MyChurch, computerName: string): Promise<BoothState> {
  const c = online();
  if (!c) throw new Error('Voice Verses Online isn’t open yet.');
  const { data, error } = await c
    .from('booths')
    .insert({ church_id: church.churchId, name: computerName.slice(0, 80) || 'Booth computer', connected_by: church.memberId, last_seen_at: new Date().toISOString() })
    .select('id')
    .single();
  if (error || !data) throw new Error('Only an admin can connect the booth. Ask a super admin to make you an admin, or to sign in here.');
  const state: BoothState = { churchId: church.churchId, churchName: church.name, boothId: (data as { id: string }).id, sendServices: true, lastInTouch: new Date().toISOString() };
  saveBooth(state);
  void syncNow();
  return state;
}

/** This computer stops keeping in touch; the church stays online */
export async function disconnectBooth() {
  const s = boothState();
  saveBooth(null);
  saveToday(null);
  saveQueue([]);
  const c = online();
  if (s && c) await c.from('booths').delete().eq('id', s.boothId).then(() => undefined, () => undefined);
}

/** The services to send: this booth's own, from yesterday to 8 weeks ahead, never templates or samples */
export function servicesToSend(services: Service[], now = new Date()): Service[] {
  const from = now.getTime() - 86_400_000;
  const to = now.getTime() + WEEKS * 7 * 86_400_000;
  return services.filter((s) => !s.isTemplate && !s.sample && startsAt(s).getTime() >= from && startsAt(s).getTime() <= to);
}

/**
 * What goes online for one service: its name, time and type, and its run sheet (each part's name,
 * what it holds by title, when it starts and how long it is). Never the words of songs or scriptures.
 */
export function eventFor(s: Service, booth: BoothState) {
  const start = startsAt(s);
  let sheet: ReturnType<typeof buildRunSheet> = null;
  try {
    sheet = buildRunSheet(s, null);
  } catch {
    // a service the run sheet can't read still goes online, without one
  }
  return {
    church_id: booth.churchId,
    booth_id: booth.boothId,
    booth_service_id: s.id,
    title: (s.name || 'Service').slice(0, 120),
    kind: serviceType(s).slice(0, 40),
    starts_at: start.toISOString(),
    parts: (sheet?.parts ?? []).slice(0, 80).map((p) => ({ name: p.name.slice(0, 120), section: p.section.slice(0, 60), about: p.about.slice(0, 160), start: p.start, minutes: p.minutes })),
  };
}

let running: Promise<void> | null = null;

export function syncNow(): Promise<void> {
  if (!running) running = sync().finally(() => (running = null));
  return running;
}

async function sync() {
  const booth = boothState();
  const c = online();
  if (!booth || !c || !(await session())) return;
  try {
    if (booth.sendServices) {
      const sending = servicesToSend(await ServiceStorage.getServices());
      if (sending.length) {
        const { error } = await c.from('events').upsert(sending.map((s) => eventFor(s, booth)), { onConflict: 'church_id,booth_service_id' });
        if (error) throw error;
      }
      // This booth's services that are gone from it (from yesterday on) come off; nobody else's
      const { data: there, error } = await c
        .from('events')
        .select('id, booth_service_id')
        .eq('church_id', booth.churchId)
        .eq('booth_id', booth.boothId)
        .gte('starts_at', new Date(Date.now() - 86_400_000).toISOString());
      if (error) throw error;
      const keep = new Set(sending.map((s) => s.id));
      const gone = (there as { id: string; booth_service_id: string }[]).filter((e) => !keep.has(e.booth_service_id)).map((e) => e.id);
      if (gone.length) {
        const del = await c.from('events').delete().in('id', gone);
        if (del.error) throw del.error;
      }
    }
    await c.from('booths').update({ last_seen_at: new Date().toISOString() }).eq('id', booth.boothId);
    // Who serves today, kept for a service without internet: the sign-in, the run sheet, Serving today (D57)
    await keepToday(booth.churchId).catch(() => undefined);
    // Where this branch's sermons go, as the church's admin set it (D62)
    await followMyBranch().catch(() => undefined);
    updateBooth({ lastInTouch: new Date().toISOString(), problem: undefined });
  } catch (e) {
    const msg = e && typeof e === 'object' && 'message' in e ? String((e as { message: unknown }).message) : '';
    updateBooth({ problem: /fetch|network|failed/i.test(msg) || !navigator.onLine ? 'No internet' : 'Voice Verses Online didn’t answer' });
  }
}

/**
 * This booth follows its branch: which branch it is at, and where that branch's sermons go, into
 * Settings → Podcast. Not at a branch: the places the church had set stay, as this computer's own.
 */
export async function followMyBranch() {
  const booth = boothState();
  if (!booth) return;
  const branchId = await boothBranch(booth.boothId);
  const branch = branchId ? (await listBranches(booth.churchId)).find((b) => b.id === branchId) : undefined;
  const local = loadPodcast();
  if (!branch) {
    if (booth.branchId) updateBooth({ branchId: undefined, branchName: undefined, branchIsMain: undefined });
    if (local.places.some((p) => p.church)) savePodcast({ ...local, places: local.places.map(({ church: _church, ...p }) => p) });
    return;
  }
  if (booth.branchId !== branch.id || booth.branchName !== branch.name || booth.branchIsMain !== branch.isMain) updateBooth({ branchId: branch.id, branchName: branch.name, branchIsMain: branch.isMain });
  const next = followBranch(local, branch);
  if (!samePlaces(local, next)) savePodcast(next);
}

let started = false;

/** Started once by the operator's window: every 5 minutes, after a service changes, and when the internet is back */
export function startBoothSync() {
  if (started) return;
  started = true;
  let soon: ReturnType<typeof setTimeout> | null = null;
  const later = () => {
    if (soon) clearTimeout(soon);
    soon = setTimeout(() => void syncNow(), 3000);
  };
  subscribe('service.*', later);
  window.addEventListener('online', later);
  setInterval(() => void syncNow(), EVERY);
  later();
}
