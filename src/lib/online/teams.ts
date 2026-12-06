import type { SupabaseClient } from '@supabase/supabase-js';
import { inWords, online } from './client';
import { OnlineError, type MyChurch } from './api';
import type { AwayDay, DayPart, OnlineEvent, Place, Repeat, TeamPerson } from './schedule';

/** Teams, schedules, answers and away days (D54). The database's rules decide; these only ask. */

export interface Team {
  id: string;
  name: string;
  mostAMonth: number;
  askWeeksAhead: number;
  /** The day each month the next month is planned (null: no set day) */
  planDay: number | null;
  positions: { id: string; name: string; sort: number }[];
  /** Only the people this person may see: every team's for admins and leaders, their own teams' otherwise */
  people: TeamPerson[];
}

const need = (): SupabaseClient => {
  const c = online();
  if (!c) throw new OnlineError('Voice Verses Online isn’t open yet.');
  return c;
};
const ok = <T>(r: { data: T; error: unknown }): T => {
  if (r.error) throw new OnlineError(inWords(r.error));
  return r.data;
};

type Row = Record<string, unknown>;

export async function teams(churchId: string): Promise<Team[]> {
  const c = need();
  // Anyone who kept their dates and has served the last one leaves the old team now (D58)
  await c.rpc('tidy_moves', { church: churchId });
  const [t, p, tm, mp, m] = await Promise.all([
    c.from('teams').select('id, name, most_a_month, ask_weeks_ahead, plan_day').eq('church_id', churchId).order('name'),
    c.from('positions').select('id, team_id, name, sort').eq('church_id', churchId).order('sort').order('name'),
    c.from('team_members').select('team_id, member_id, is_leader, leaving_after, moving_to').eq('church_id', churchId),
    c.from('member_positions').select('team_id, member_id, position_id').eq('church_id', churchId),
    c.from('members').select('id, name, most_a_month, status, resting_until').eq('church_id', churchId).neq('status', 'left'),
  ]);
  const tRows = ok(t) as Row[];
  const pRows = ok(p) as Row[];
  const tmRows = ok(tm) as Row[];
  const mpRows = ok(mp) as Row[];
  const people = new Map((ok(m) as Row[]).map((r) => [r.id as string, r]));
  return tRows.map((r) => ({
    id: r.id as string,
    name: r.name as string,
    mostAMonth: r.most_a_month as number,
    askWeeksAhead: r.ask_weeks_ahead as number,
    planDay: (r.plan_day as number | null) ?? null,
    positions: pRows.filter((x) => x.team_id === r.id).map((x) => ({ id: x.id as string, name: x.name as string, sort: x.sort as number })),
    people: tmRows
      .filter((x) => x.team_id === r.id && people.has(x.member_id as string))
      .map((x) => {
        const person = people.get(x.member_id as string)!;
        return {
          memberId: x.member_id as string,
          name: person.name as string,
          isLeader: !!x.is_leader,
          mostAMonth: (person.most_a_month as number | null) ?? null,
          status: person.status as string,
          restingUntil: (person.resting_until as string | null) ?? null,
          leavingAfter: (x.leaving_after as string | null) ?? null,
          movingTo: x.moving_to ? ((tRows.find((y) => y.id === x.moving_to)?.name as string | undefined) ?? 'another team') : null,
          positions: mpRows.filter((y) => y.team_id === r.id && y.member_id === x.member_id).map((y) => y.position_id as string),
        };
      })
      .sort((a, b) => Number(b.isLeader) - Number(a.isLeader) || a.name.localeCompare(b.name)),
  }));
}

/** Admins run every team; leaders their own */
export const runsTeam = (church: MyChurch, team: Team) => church.role !== 'member' || team.people.some((p) => p.memberId === church.memberId && p.isLeader);

export async function addTeam(churchId: string, name: string, positions: string[]): Promise<string> {
  const c = need();
  const row = ok(await c.from('teams').insert({ church_id: churchId, name: name.trim() }).select('id').single()) as { id: string };
  if (positions.length) ok(await c.from('positions').insert(positions.map((p, i) => ({ team_id: row.id, name: p, sort: i }))));
  return row.id;
}
export const renameTeam = async (id: string, name: string) => void ok(await need().from('teams').update({ name: name.trim() }).eq('id', id));
export const removeTeam = async (id: string) => void ok(await need().from('teams').delete().eq('id', id));
export const setTeamRules = async (id: string, mostAMonth: number, askWeeksAhead: number, planDay?: number | null) =>
  void ok(await need().from('teams').update({ most_a_month: mostAMonth, ask_weeks_ahead: askWeeksAhead, ...(planDay !== undefined ? { plan_day: planDay } : {}) }).eq('id', id));

export const addPosition = async (teamId: string, name: string, sort: number) => void ok(await need().from('positions').insert({ team_id: teamId, name: name.trim(), sort }));
export const renamePosition = async (id: string, name: string) => void ok(await need().from('positions').update({ name: name.trim() }).eq('id', id));
export const removePosition = async (id: string) => void ok(await need().from('positions').delete().eq('id', id));

export const addToTeam = async (teamId: string, memberId: string) => void ok(await need().from('team_members').insert({ team_id: teamId, member_id: memberId }));
export const takeOffTeam = async (teamId: string, memberId: string) => void ok(await need().from('team_members').delete().eq('team_id', teamId).eq('member_id', memberId));
export const setLeader = async (teamId: string, memberId: string, isLeader: boolean) =>
  void ok(await need().from('team_members').update({ is_leader: isLeader }).eq('team_id', teamId).eq('member_id', memberId));
export async function setHolds(teamId: string, memberId: string, positionId: string, holds: boolean) {
  const c = need();
  if (holds) ok(await c.from('member_positions').insert({ team_id: teamId, member_id: memberId, position_id: positionId }));
  else ok(await c.from('member_positions').delete().eq('member_id', memberId).eq('position_id', positionId));
}

// ---- Services and events

export async function events(churchId: string, from: Date, until: Date): Promise<OnlineEvent[]> {
  const rows = ok(
    await need().from('events').select('id, title, kind, starts_at').eq('church_id', churchId).gte('starts_at', from.toISOString()).lt('starts_at', until.toISOString()).order('starts_at'),
  ) as Row[];
  return rows.map((r) => ({ id: r.id as string, title: r.title as string, kind: (r.kind as string | null) ?? null, startsAt: r.starts_at as string }));
}

export const addEvent = async (churchId: string, title: string, kind: string | null, startsAt: Date) =>
  void ok(await need().from('events').insert({ church_id: churchId, title: title.trim(), kind, starts_at: startsAt.toISOString() }));

// ---- Places

const toPlace = (r: Row): Place => ({
  id: r.id as string,
  eventId: r.event_id as string,
  teamId: r.team_id as string,
  positionId: r.position_id as string,
  memberId: (r.member_id as string | null) ?? null,
  status: r.status as Place['status'],
  notNeeded: !!r.not_needed,
  note: (r.note as string | null) ?? null,
  askedBy: (r.asked_by as string | null) ?? null,
  askedAt: (r.asked_at as string | null) ?? null,
  answeredAt: (r.answered_at as string | null) ?? null,
  checkedInAt: (r.checked_in_at as string | null) ?? null,
  checkedInBy: (r.checked_in_by as string | null) ?? null,
});
const PLACE = 'id, event_id, team_id, position_id, member_id, status, not_needed, note, asked_by, asked_at, answered_at, checked_in_at, checked_in_by';

export async function places(filter: { teamId?: string; memberId?: string; eventIds: string[] }): Promise<Place[]> {
  if (!filter.eventIds.length) return [];
  let q = need().from('assignments').select(PLACE).in('event_id', filter.eventIds);
  if (filter.teamId) q = q.eq('team_id', filter.teamId);
  if (filter.memberId) q = q.eq('member_id', filter.memberId);
  return (ok(await q) as Row[]).map(toPlace);
}

/** Put someone in a place (a new place, or the one that was open), still to ask */
export async function putInPlace(teamId: string, eventId: string, positionId: string, memberId: string | null, placeId?: string) {
  const c = need();
  if (placeId) ok(await c.from('assignments').update({ member_id: memberId, not_needed: false, status: 'draft' }).eq('id', placeId));
  else ok(await c.from('assignments').insert({ team_id: teamId, event_id: eventId, position_id: positionId, member_id: memberId }));
}
export async function markNotNeeded(teamId: string, eventId: string, positionId: string, notNeeded: boolean) {
  const c = need();
  if (notNeeded) {
    ok(await c.from('assignments').delete().eq('event_id', eventId).eq('position_id', positionId).is('member_id', null));
    ok(await c.from('assignments').insert({ team_id: teamId, event_id: eventId, position_id: positionId, not_needed: true }));
  } else ok(await c.from('assignments').delete().eq('event_id', eventId).eq('position_id', positionId).eq('not_needed', true));
}
export const removePlace = async (placeId: string) => void ok(await need().from('assignments').delete().eq('id', placeId));

export const sendRequests = async (teamId: string, placeIds: string[]) => ok(await need().rpc('send_requests', { team: teamId, places: placeIds })) as number;
/** I'm here, or a leader ticks someone; false takes it back (from 4 hours before the service) */
export const checkIn = async (placeId: string, here = true) => void ok(await need().rpc('check_in', { place: placeId, here }));
export const answerPlace = async (placeId: string, coming: boolean, note?: string) =>
  void ok(await need().rpc('answer_place', { place: placeId, coming, note: note?.trim() || null }));

export async function servingElsewhere(teamId: string, from: Date, until: Date) {
  const rows = ok(await need().rpc('serving_elsewhere', { team: teamId, from_at: from.toISOString(), until_at: until.toISOString() })) as Row[] | null;
  return (rows ?? []).map((r) => ({ memberId: r.member_id as string, eventId: r.event_id as string, teamName: r.team_name as string }));
}

/** The names of people this person may see, for "Samuel asks" */
export async function names(churchId: string): Promise<Record<string, string>> {
  const rows = ok(await need().from('members').select('id, name').eq('church_id', churchId)) as Row[];
  return Object.fromEntries(rows.map((r) => [r.id as string, r.name as string]));
}

// ---- Away days

export async function awayDays(memberIds: string[]): Promise<AwayDay[]> {
  if (!memberIds.length) return [];
  const c = need();
  const rows = ok(
    await c
      .from('away_days')
      .select('id, member_id, team_id, starts_on, ends_on, part, repeat, repeat_until, check_back_on, share_reason, away_reasons(reason)')
      .in('member_id', memberIds)
      .order('starts_on'),
  ) as Row[];
  return rows.map((r) => {
    const reason = r.away_reasons as { reason: string } | { reason: string }[] | null;
    return {
      id: r.id as string,
      memberId: r.member_id as string,
      teamId: (r.team_id as string | null) ?? null,
      startsOn: r.starts_on as string,
      endsOn: r.ends_on as string,
      part: r.part as DayPart,
      repeat: r.repeat as Repeat,
      repeatUntil: (r.repeat_until as string | null) ?? null,
      checkBackOn: (r.check_back_on as string | null) ?? null,
      shareReason: !!r.share_reason,
      reason: (Array.isArray(reason) ? reason[0]?.reason : reason?.reason) ?? null,
    };
  });
}

export async function addAwayDay(a: Omit<AwayDay, 'id'>): Promise<string> {
  const c = need();
  const row = ok(
    await c
      .from('away_days')
      .insert({
        member_id: a.memberId,
        team_id: a.teamId,
        starts_on: a.startsOn,
        ends_on: a.endsOn,
        part: a.part,
        repeat: a.repeat,
        repeat_until: a.repeatUntil,
        check_back_on: a.checkBackOn,
        share_reason: a.shareReason,
      })
      .select('id')
      .single(),
  ) as { id: string };
  if (a.reason?.trim()) ok(await c.from('away_reasons').insert({ away_day_id: row.id, reason: a.reason.trim() }));
  return row.id;
}
export const removeAwayDay = async (id: string) => void ok(await need().from('away_days').delete().eq('id', id));

export const setMyMost = async (memberId: string, most: number | null) => void ok(await need().from('members').update({ most_a_month: most }).eq('id', memberId));
export async function myMost(memberId: string): Promise<number | null> {
  const r = ok(await need().from('members').select('most_a_month').eq('id', memberId).single()) as { most_a_month: number | null };
  return r.most_a_month;
}
