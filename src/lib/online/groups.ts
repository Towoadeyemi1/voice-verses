import type { SupabaseClient } from '@supabase/supabase-js';
import { inWords, online } from './client';
import { OnlineError } from './api';
import { notify } from './messages';
import type { EmailResult } from './messageWords';
import type { Group, GroupKind } from './groupWords';

/** Groups and moving between teams (D58). The database's rules decide; these only ask. */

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

const ORDER: Record<GroupKind, number> = { all_workers: 0, heads: 1, chosen: 2 };

/** The groups this person sees: every group for an admin, the ones they are in otherwise */
export async function groups(churchId: string): Promise<Group[]> {
  const c = need();
  const [g, gp, gt] = await Promise.all([
    c.from('groups').select('id, name, kind').eq('church_id', churchId),
    c.from('group_people').select('group_id, member_id').eq('church_id', churchId),
    c.from('group_teams').select('group_id, team_id').eq('church_id', churchId),
  ]);
  const people = ok(gp) as Row[];
  const teams = ok(gt) as Row[];
  return (ok(g) as Row[])
    .map((r) => ({
      id: r.id as string,
      name: r.name as string,
      kind: r.kind as GroupKind,
      people: people.filter((x) => x.group_id === r.id).map((x) => x.member_id as string),
      teams: teams.filter((x) => x.group_id === r.id).map((x) => x.team_id as string),
    }))
    .sort((a, b) => ORDER[a.kind] - ORDER[b.kind] || a.name.localeCompare(b.name));
}

export async function makeGroup(churchId: string, name: string, me: string): Promise<string> {
  const r = ok(await need().from('groups').insert({ church_id: churchId, name: name.trim(), created_by: me }).select('id').single()) as Row;
  return r.id as string;
}
export const renameGroup = async (id: string, name: string) => void ok(await need().from('groups').update({ name: name.trim() }).eq('id', id));
export const removeGroup = async (id: string) => void ok(await need().from('groups').delete().eq('id', id));
export async function choosePerson(groupId: string, memberId: string, on: boolean) {
  const c = need();
  if (on) ok(await c.from('group_people').insert({ group_id: groupId, member_id: memberId }));
  else ok(await c.from('group_people').delete().eq('group_id', groupId).eq('member_id', memberId));
}
export async function chooseTeam(groupId: string, teamId: string, on: boolean) {
  const c = need();
  if (on) ok(await c.from('group_teams').insert({ group_id: groupId, team_id: teamId }));
  else ok(await c.from('group_teams').delete().eq('group_id', groupId).eq('team_id', teamId));
}

/** Write once to a group (admins): in the app at once, then by email for those who chose it */
export async function sendGroupMessage(groupId: string, body: string, pinned = false): Promise<{ id: string; emailed: EmailResult[] | null }> {
  const id = ok(await need().rpc('send_group_message', { grp: groupId, body: body.trim(), pinned })) as string;
  return { id, emailed: await notify('message', [id]) };
}

export interface Moved {
  handedBack: string[];
  /** When their dates were kept: the last day they serve in the old team */
  keepsUntil: string | null;
  /** Whether the leaders could be emailed (null: the email service couldn't be reached) */
  told: boolean | null;
}

/** Move someone to another team: their dates still to come handed back, or kept until done */
export async function moveToTeam(o: { memberId: string; fromTeam: string; toTeam: string; toPosition: string | null; handBack: boolean }): Promise<Moved> {
  const c = need();
  const r = ok(await c.rpc('move_to_team', { member: o.memberId, from_team: o.fromTeam, to_team: o.toTeam, to_position: o.toPosition, hand_back: o.handBack })) as {
    handed_back: string[];
    keeps_until: string | null;
  };
  let told: boolean | null = null;
  try {
    const e = await c.functions.invoke('notify', { body: { kind: 'moved', ids: [o.memberId], from: o.fromTeam, to: o.toTeam, places: r.handed_back, keeps_until: r.keeps_until } });
    told = !e.error;
  } catch {
    told = null;
  }
  return { handedBack: r.handed_back ?? [], keepsUntil: r.keeps_until ?? null, told };
}
