import { inWords, online } from './client';
import { OnlineError } from './api';
import { checkIn, names as loadNames, places as loadPlaces, teams as loadTeams, type Team } from './teams';
import type { OnlineEvent, Place } from './schedule';
import { saveToday, sendQueued, todayCache, todaysEvents, type TodayCache } from './todayWords';

/** On the day (D57): today's services, everyone in them and whether they're here. */

export interface Today {
  events: (OnlineEvent & { boothServiceId: string | null })[];
  places: Place[];
  teams: Team[];
  names: Record<string, string>;
}

/** Is there a service today (for the Serving today tab)? */
export async function hasServiceToday(churchId: string, now = Date.now()): Promise<boolean> {
  const c = online();
  if (!c) return false;
  const r = await c
    .from('events')
    .select('starts_at')
    .eq('church_id', churchId)
    .gte('starts_at', new Date(now - 30 * 3_600_000).toISOString())
    .lt('starts_at', new Date(now + 30 * 3_600_000).toISOString());
  return (
    !r.error &&
    todaysEvents(
      (r.data as { starts_at: string }[]).map((x) => ({ startsAt: x.starts_at })),
      now,
    ).length > 0
  );
}

export async function loadToday(churchId: string, now = Date.now()): Promise<Today> {
  const c = online();
  if (!c) throw new OnlineError('Voice Verses Online isn’t open yet.');
  const from = new Date(now - 30 * 3_600_000);
  const until = new Date(now + 30 * 3_600_000);
  const r = await c
    .from('events')
    .select('id, title, kind, starts_at, booth_service_id')
    .eq('church_id', churchId)
    .gte('starts_at', from.toISOString())
    .lt('starts_at', until.toISOString())
    .order('starts_at');
  if (r.error) throw new OnlineError(inWords(r.error));
  const events = todaysEvents(
    (r.data as Record<string, unknown>[]).map((x) => ({
      id: x.id as string,
      title: x.title as string,
      kind: (x.kind as string | null) ?? null,
      startsAt: x.starts_at as string,
      boothServiceId: (x.booth_service_id as string | null) ?? null,
    })),
    now,
  );
  const [teams, names, places] = await Promise.all([loadTeams(churchId), loadNames(churchId), loadPlaces({ eventIds: events.map((e) => e.id) })]);
  return { events, teams, names, places: places.filter((p) => !p.notNeeded) };
}

export const placeLabel = (teams: Team[]) => (p: Place) => {
  const t = teams.find((x) => x.id === p.teamId);
  return { team: t?.name ?? 'Team', position: t?.positions.find((x) => x.id === p.positionId)?.name ?? 'Serving' };
};

/** The booth keeps today's schedule, sending any ticks made without internet first */
export async function keepToday(churchId: string): Promise<TodayCache> {
  await sendQueued((placeId, here) => checkIn(placeId, here));
  const t = await loadToday(churchId);
  const cache = todayCache(churchId, t.events, t.places, t.names, placeLabel(t.teams));
  saveToday(cache);
  return cache;
}
