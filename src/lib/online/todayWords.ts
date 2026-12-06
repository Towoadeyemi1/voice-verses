import { dayOf, longDay, timeOf, type OnlineEvent, type Place } from './schedule';

/**
 * On the day (approved mock-up docs/design/serving-teams.html, screen 5; D57): who is here, who
 * isn't yet, and what the booth keeps for a service without internet. Pure, so CHECK 31 runs it in
 * Node and every page says the same.
 */

const HOUR = 3_600_000;
/** Checking in opens 4 hours before a service and closes 6 hours after it starts (as the database) */
export const OPENS_BEFORE = 4 * HOUR;
export const CLOSES_AFTER = 6 * HOUR;

export const onTheDay = (e: Pick<OnlineEvent, 'startsAt'>, now = Date.now()) => {
  const at = new Date(e.startsAt).getTime();
  return now >= at - OPENS_BEFORE && now <= at + CLOSES_AFTER;
};

/** Today's services (this calendar day, or within the check-in hours) not yet over, soonest first */
export const todaysEvents = <T extends Pick<OnlineEvent, 'startsAt'>>(events: T[], now = Date.now()) =>
  events.filter((e) => onTheDay(e, now) || (dayOf(e.startsAt) === dayOf(new Date(now)) && new Date(e.startsAt).getTime() + CLOSES_AFTER >= now)).sort((a, b) => a.startsAt.localeCompare(b.startsAt));

export type HereState = 'here' | 'missing' | 'open';

/** "Said yes on Thursday", "Said yes today", "Said yes on 3 Dec" */
function saidYes(at: string | null | undefined, now: number): string {
  if (!at) return 'Said yes';
  const day = dayOf(at);
  const today = dayOf(new Date(now));
  if (day === today) return 'Said yes today';
  const ago = (new Date(today).getTime() - new Date(day).getTime()) / 86_400_000;
  if (ago > 0 && ago < 7) return `Said yes on ${longDay(day).split(' ')[0]}`;
  return `Said yes on ${longDay(day).split(' ').slice(1).join(' ')}`;
}

/** One place on the day, in words: "Here since 8:02", "Said yes on Thursday · not checked in" */
export function hereWords(p: Place, names: Record<string, string>, now = Date.now()): { state: HereState; words: string; pill: string } {
  if (!p.memberId || p.status === 'no' || p.status === 'draft') {
    return { state: 'open', words: p.status === 'no' ? `${names[p.memberId ?? ''] ?? 'They'} can’t come${p.note ? `: ${p.note}` : ''}` : 'Nobody asked yet', pill: 'Open' };
  }
  if (p.checkedInAt) {
    const by = p.checkedInBy && p.checkedInBy !== p.memberId ? ` · ticked by ${names[p.checkedInBy] ?? 'a leader'}` : '';
    return { state: 'here', words: `Here since ${timeOf(p.checkedInAt)}${by}`, pill: 'Here' };
  }
  return { state: 'missing', words: `${p.status === 'yes' ? saidYes(p.answeredAt, now) : 'Hasn’t answered'} · not checked in`, pill: 'Not here yet' };
}

export const notHere = (places: Place[]) => places.filter((p) => p.memberId && (p.status === 'yes' || p.status === 'asked') && !p.checkedInAt);

/** "1 not here yet", "Everyone is here" */
export const notHereWords = (places: Place[]) => {
  const n = notHere(places).length;
  return n ? `${n} not here yet` : 'Everyone is here';
};

/** A stand-in is asked once the service is near: from an hour before (the mock-up's "by 8:45") */
export const standInFrom = (e: Pick<OnlineEvent, 'startsAt'>) => new Date(new Date(e.startsAt).getTime() - HOUR);

// ---- What the booth keeps (localStorage; the operator's window refreshes it every 5 minutes)

export interface TodayPerson {
  placeId: string;
  memberId: string;
  name: string;
  team: string;
  position: string;
  status: 'asked' | 'yes';
  checkedInAt: string | null;
}
export interface TodayService {
  id: string;
  title: string;
  startsAt: string;
  /** The booth's own service this came from, for the run sheet */
  boothServiceId: string | null;
  people: TodayPerson[];
}
export interface TodayCache {
  churchId: string;
  fetchedAt: string;
  services: TodayService[];
}

export const TODAY_KEY = 'voice-verses-online-today';
export const TODAY_QUEUE_KEY = 'voice-verses-online-today-queue';
export const TODAY_CHANGED = 'voice-verses-online-today-changed';

const read = <T>(key: string, fallback: T): T => {
  try {
    return (JSON.parse(localStorage.getItem(key) || 'null') as T) ?? fallback;
  } catch {
    return fallback;
  }
};
const write = (key: string, value: unknown) => {
  try {
    if (value == null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // kept for this run only
  }
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(TODAY_CHANGED));
};

export function loadToday(): TodayCache | null {
  const c = read<TodayCache | null>(TODAY_KEY, null);
  return c && Array.isArray(c.services) ? c : null;
}
export const saveToday = (c: TodayCache | null) => write(TODAY_KEY, c);

/** Built from what Voice Verses Online returned */
export function todayCache(
  churchId: string,
  events: (OnlineEvent & { boothServiceId?: string | null })[],
  places: Place[],
  names: Record<string, string>,
  label: (p: Place) => { team: string; position: string },
  now = Date.now(),
): TodayCache {
  return {
    churchId,
    fetchedAt: new Date(now).toISOString(),
    services: todaysEvents(events, now).map((e) => ({
      id: e.id,
      title: e.title,
      startsAt: e.startsAt,
      boothServiceId: e.boothServiceId ?? null,
      people: places
        .filter((p) => p.eventId === e.id && p.memberId && !p.notNeeded && (p.status === 'yes' || p.status === 'asked'))
        .map((p) => ({ placeId: p.id, memberId: p.memberId!, name: names[p.memberId!] ?? 'Someone', ...label(p), status: p.status as 'asked' | 'yes', checkedInAt: p.checkedInAt ?? null }))
        .sort((a, b) => a.team.localeCompare(b.team) || a.position.localeCompare(b.position)),
    })),
  };
}

/** Today's services still on (the cache may be from earlier in the day) */
export const servicesNow = (c: TodayCache | null, now = Date.now()) => (c ? todaysEvents(c.services, now) : []);

/** "As of 8:20 (no internet)" */
export const asOfWords = (c: TodayCache) => `As of ${timeOf(c.fetchedAt)} (no internet)`;

// ---- Ticks made without internet wait here, and go when it is back

export interface QueuedTick {
  placeId: string;
  here: boolean;
  at: string;
}
export const queuedTicks = (): QueuedTick[] => read<QueuedTick[]>(TODAY_QUEUE_KEY, []).filter((q) => q && typeof q.placeId === 'string');
export const saveQueue = (q: QueuedTick[]) => write(TODAY_QUEUE_KEY, q.length ? q : null);

/** A tick at the booth without internet: kept to send, and shown at once in the kept copy */
export function tickOffline(placeId: string, here: boolean, now = Date.now()) {
  const at = new Date(now).toISOString();
  saveQueue([...queuedTicks().filter((q) => q.placeId !== placeId), { placeId, here, at }]);
  const c = loadToday();
  if (c) saveToday(applyTicks(c, [{ placeId, here, at }]));
}

export function applyTicks(c: TodayCache, ticks: QueuedTick[]): TodayCache {
  if (!ticks.length) return c;
  return {
    ...c,
    services: c.services.map((s) => ({
      ...s,
      people: s.people.map((p) => {
        const t = ticks.find((x) => x.placeId === p.placeId);
        return t ? { ...p, checkedInAt: t.here ? (p.checkedInAt ?? t.at) : null, status: t.here ? 'yes' : p.status } : p;
      }),
    })),
  };
}

/** The internet is down (or Voice Verses Online can't be reached), rather than a refusal */
export const noInternet = (e: unknown) =>
  (typeof navigator !== 'undefined' && navigator.onLine === false) || /can’t reach|can't reach|fetch|network|failed to|load failed/i.test(String((e as Error)?.message ?? e));

/** Sends what waited; a tick the database refuses (the day is over, the place changed) is dropped */
export async function sendQueued(send: (placeId: string, here: boolean) => Promise<void>): Promise<number> {
  let sent = 0;
  for (const t of queuedTicks()) {
    try {
      await send(t.placeId, t.here);
      sent++;
    } catch (e) {
      if (noInternet(e)) break;
    }
    saveQueue(queuedTicks().filter((q) => q.placeId !== t.placeId));
  }
  return sent;
}

// ---- The booth knows who is serving

const TITLES = /^(pastor|brother|sister|bro\.?|sis\.?|mama|papa|deacon|deaconess|elder|minister|dr\.?|mr\.?|mrs\.?|ms\.?|miss)\s+/i;
const plain = (name: string) => name.trim().toLowerCase().replace(/\s+/g, ' ');
const bare = (name: string) => plain(name).replace(TITLES, '');

/**
 * The person at the booth (by name) who serves today: the same name, or the same name without
 * "Sister" or "Brother", or a first name only they have.
 */
export function servingMatch(boothName: string, today: TodayPerson[]): TodayPerson[] {
  const same = today.filter((t) => plain(t.name) === plain(boothName));
  if (same.length) return same;
  const noTitle = today.filter((t) => bare(t.name) === bare(boothName));
  if (noTitle.length) return noTitle;
  const first = (n: string) => bare(n).split(' ')[0];
  const byFirst = today.filter((t) => first(t.name) === first(boothName));
  const ids = new Set(byFirst.map((t) => t.memberId));
  return ids.size === 1 && bare(boothName).split(' ').length === 1 ? byFirst : [];
}

/** "Serving today · Presentation", "Serving today · Sound and Stream" */
export const servingWords = (serving: TodayPerson[]) => (serving.length ? `Serving today · ${[...new Set(serving.map((s) => s.position))].join(' and ')}` : '');

/** The booth's sign-in list: today's serving people first (in the list's own order), then the rest */
export function boothOrder<T extends { name: string }>(people: T[], today: TodayPerson[]): { person: T; serving: string }[] {
  const tagged = people.map((person) => ({ person, serving: servingWords(servingMatch(person.name, today)) }));
  return [...tagged.filter((x) => x.serving), ...tagged.filter((x) => !x.serving)];
}

/** Who serves at a service, by team, for the run sheet: "Media: Sister Ruth (Presentation), David (Stream)" */
export function servingLine(s: TodayService | null | undefined): { team: string; people: string }[] {
  if (!s) return [];
  const teams = [...new Set(s.people.map((p) => p.team))];
  return teams.map((team) => ({
    team,
    people: s.people
      .filter((p) => p.team === team)
      .map((p) => `${p.name} (${p.position})`)
      .join(', '),
  }));
}

/** The kept service for the booth's own service (by its id), or the one on now */
export function todayFor(c: TodayCache | null, boothServiceId: string | null | undefined, now = Date.now()): TodayService | null {
  const on = servicesNow(c, now);
  return (boothServiceId && on.find((s) => s.boothServiceId === boothServiceId)) || null;
}
