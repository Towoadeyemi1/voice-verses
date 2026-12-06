import type { SupabaseClient } from '@supabase/supabase-js';
import { inWords, online, onlineConfig } from './client';
import { OnlineError } from './api';
import type { HouseholdLink } from './schedule';
import type { EmailResult } from './messageWords';

/**
 * Planning a month (D56): who has checked their away days, asking and reminding, resting from
 * serving, households, and each person's calendar link. The database's rules decide; these ask.
 */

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
const first = (month: string) => `${month.slice(0, 7)}-01`;

// ---- Checking a month

/** Who has checked these months: member → the months they checked (YYYY-MM) */
export async function monthChecks(memberIds: string[], months: string[]): Promise<Map<string, string[]>> {
  const out = new Map<string, string[]>();
  if (!memberIds.length || !months.length) return out;
  const rows = ok(await need().from('month_checks').select('member_id, month').in('member_id', memberIds).in('month', months.map(first))) as Row[];
  for (const r of rows) out.set(r.member_id as string, [...(out.get(r.member_id as string) ?? []), (r.month as string).slice(0, 7)]);
  return out;
}

export const checkMonth = async (memberId: string, month: string, checked = true) =>
  void ok(
    await need().rpc('check_month', {
      member: memberId,
      month: first(month),
      checked,
    }),
  );

/** When each of these teams asked about these months */
export async function monthAsks(
  teamIds: string[],
  months?: string[],
): Promise<
  {
    teamId: string;
    month: string;
    askedAt: string;
    remindedAt: string | null;
  }[]
> {
  if (!teamIds.length) return [];
  let q = need().from('month_asks').select('team_id, month, asked_at, reminded_at').in('team_id', teamIds);
  if (months?.length) q = q.in('month', months.map(first));
  const rows = ok(await q) as Row[];
  return rows.map((r) => ({
    teamId: r.team_id as string,
    month: (r.month as string).slice(0, 7),
    askedAt: r.asked_at as string,
    remindedAt: (r.reminded_at as string | null) ?? null,
  }));
}

/** Ask everyone on the team to check a month (or remind those who haven't): their phones show it, and those who chose email get one */
export async function askToCheck(teamId: string, month: string): Promise<EmailResult[] | null> {
  const r = await need().functions.invoke('notify', {
    body: { kind: 'check', ids: [teamId], month: month.slice(0, 7) },
  });
  if (r.error) {
    // Email may not be set up; the asking itself is noted by the database either way
    const asked = await need().rpc('ask_to_check', {
      team: teamId,
      month: first(month),
    });
    if (asked.error) throw new OnlineError(inWords(asked.error));
    return null;
  }
  return (r.data as { results: EmailResult[] }).results;
}

// ---- Resting

export const restUntil = async (memberId: string, until: string | null) => void ok(await need().rpc('rest_until', { member: memberId, until }));

// ---- Households

export interface Household {
  a: string;
  b: string;
  together: boolean;
}

export async function households(churchId: string): Promise<Household[]> {
  const rows = ok(await need().from('households').select('member_a, member_b, together').eq('church_id', churchId)) as Row[];
  return rows.map((r) => ({
    a: r.member_a as string,
    b: r.member_b as string,
    together: !!r.together,
  }));
}

const pair = (x: string, y: string) => (x < y ? { member_a: x, member_b: y } : { member_a: y, member_b: x });
export const addHousehold = async (memberId: string, partnerId: string, together: boolean) =>
  void ok(
    await need()
      .from('households')
      .insert({ ...pair(memberId, partnerId), together }),
  );
export const setTogether = async (memberId: string, partnerId: string, together: boolean) => {
  const p = pair(memberId, partnerId);
  void ok(await need().from('households').update({ together }).eq('member_a', p.member_a).eq('member_b', p.member_b));
};
export const endHousehold = async (memberId: string, partnerId: string) => {
  const p = pair(memberId, partnerId);
  void ok(await need().from('households').delete().eq('member_a', p.member_a).eq('member_b', p.member_b));
};

export async function householdsOfTeam(teamId: string, from: Date, until: Date): Promise<HouseholdLink[]> {
  const rows = ok(
    await need().rpc('households_of_team', {
      team: teamId,
      from_at: from.toISOString(),
      until_at: until.toISOString(),
    }),
  ) as Row[] | null;
  return (rows ?? []).map((r) => ({
    memberId: r.member_id as string,
    partnerId: r.partner_id as string,
    partnerName: r.partner_name as string,
    together: !!r.together,
    eventId: (r.event_id as string | null) ?? null,
  }));
}

// ---- The calendar link

/** This person's private calendar link (https, and webcal:// to open it in a calendar app) */
export async function calendarLink(churchId: string, fresh = false): Promise<{ https: string; webcal: string }> {
  const token = ok(await need().rpc('calendar_link', { church: churchId, fresh })) as string;
  const base = onlineConfig()?.url.replace(/\/$/, '') ?? '';
  const https = `${base}/functions/v1/calendar?t=${token}`;
  return { https, webcal: https.replace(/^https?:/, 'webcal:') };
}
