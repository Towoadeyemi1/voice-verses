import type { Session, SupabaseClient } from '@supabase/supabase-js';
import { CHURCH_KEY, inWords, online } from './client';
import type { Invitee } from './invites';

/** Everything the pages ask of Voice Verses Online (D53). The database's rules decide; these only ask. */

export type Role = 'super_admin' | 'admin' | 'member';
export type MemberStatus = 'invited' | 'asked' | 'joined' | 'added' | 'left';

export interface MyChurch {
  churchId: string;
  name: string;
  memberId: string;
  myName: string;
  role: Role;
  status: MemberStatus;
  /** Leads at least one team: may invite and let people in */
  leads: boolean;
}

export interface Member {
  id: string;
  name: string;
  role: Role;
  status: MemberStatus;
  userId: string | null;
  invitedBy: string | null;
  answeredBy: string | null;
  createdAt: string;
  joinedAt: string | null;
  email: string | null;
  phone: string | null;
}

export class OnlineError extends Error {}

const need = (): SupabaseClient => {
  const c = online();
  if (!c) throw new OnlineError('Voice Verses Online isn’t open yet.');
  return c;
};

/** Throws the problem in words */
const ok = <T>(r: { data: T; error: unknown }): T => {
  if (r.error) throw new OnlineError(inWords(r.error));
  return r.data;
};

// ---- Signing in

export async function session(): Promise<Session | null> {
  const c = online();
  if (!c) return null;
  const { data } = await c.auth.getSession();
  return data.session;
}

export async function sendCode(email: string): Promise<void> {
  ok(await need().auth.signInWithOtp({ email: email.trim(), options: { shouldCreateUser: true } }));
}

export async function verifyCode(email: string, code: string): Promise<void> {
  ok(await need().auth.verifyOtp({ email: email.trim(), token: code.trim(), type: 'email' }));
  await claimInvitations();
}

/** The button in the email (token_hash in #/online/welcome) */
export async function verifyLink(tokenHash: string, type: 'email' | 'invite' | 'magiclink' | 'signup'): Promise<void> {
  ok(await need().auth.verifyOtp({ token_hash: tokenHash, type: type === 'magiclink' || type === 'signup' ? 'email' : type }));
  await claimInvitations();
}

export async function signOut(): Promise<void> {
  const c = online();
  if (!c) return;
  // Signs out here even with no internet: the session is dropped on this device first
  await c.auth.signOut({ scope: 'local' }).catch(() => {});
  try {
    localStorage.removeItem(CHURCH_KEY);
  } catch {
    // nothing kept
  }
}

/** Invitations sent to the email just proved become this person's */
export async function claimInvitations(): Promise<string[]> {
  return (ok(await need().rpc('claim_invitations')) as string[] | null) ?? [];
}

// ---- Churches

export async function myChurches(): Promise<MyChurch[]> {
  const c = need();
  const s = await session();
  if (!s) return [];
  const rows = ok(
    await c
      .from('members')
      .select('id, name, role, status, church_id, churches(name)')
      .eq('user_id', s.user.id)
      .in('status', ['joined', 'asked']),
  ) as unknown as { id: string; name: string; role: Role; status: MemberStatus; church_id: string; churches: { name: string } | null }[];
  const ids = rows.map((r) => r.id);
  const leading = ids.length
    ? ((ok(await c.from('team_members').select('member_id').in('member_id', ids).eq('is_leader', true)) as { member_id: string }[]) ?? [])
    : [];
  return rows
    .map((r) => ({
      churchId: r.church_id,
      name: r.churches?.name ?? 'Your church',
      memberId: r.id,
      myName: r.name,
      role: r.role,
      status: r.status,
      leads: leading.some((l) => l.member_id === r.id),
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export const canInvite = (c: Pick<MyChurch, 'role' | 'leads' | 'status'> | null | undefined) =>
  !!c && c.status === 'joined' && (c.role !== 'member' || c.leads);

export function chosenChurch(list: MyChurch[]): MyChurch | null {
  let id: string | null = null;
  try {
    id = localStorage.getItem(CHURCH_KEY);
  } catch {
    // none kept
  }
  const joined = list.filter((c) => c.status === 'joined');
  return joined.find((c) => c.churchId === id) ?? joined[0] ?? null;
}

export function chooseChurch(id: string) {
  try {
    localStorage.setItem(CHURCH_KEY, id);
  } catch {
    // kept for this visit only
  }
}

export async function createChurch(churchName: string, yourName: string): Promise<string> {
  const id = ok(await need().rpc('create_church', { church_name: churchName.trim(), your_name: yourName.trim() })) as string;
  chooseChurch(id);
  return id;
}

export async function renameChurch(churchId: string, name: string) {
  ok(await need().from('churches').update({ name: name.trim() }).eq('id', churchId));
}

// ---- Joining with the church's link

export async function churchForCode(code: string): Promise<{ id: string; name: string } | null> {
  const rows = ok(await need().rpc('church_for_code', { code })) as { id: string; name: string }[] | null;
  return rows?.[0] ?? null;
}

export async function askToJoin(code: string, yourName: string): Promise<string> {
  return ok(await need().rpc('ask_to_join', { code, your_name: yourName.trim() })) as string;
}

export async function joinCode(churchId: string): Promise<string | null> {
  return ok(await need().rpc('join_link_code', { church: churchId })) as string | null;
}

export async function newJoinCode(churchId: string): Promise<string> {
  return ok(await need().rpc('new_join_link', { church: churchId })) as string;
}

// ---- People

export async function people(churchId: string): Promise<Member[]> {
  const rows = ok(
    await need()
      .from('members')
      .select('id, name, role, status, user_id, invited_by, answered_by, created_at, joined_at, member_contacts(email, phone)')
      .eq('church_id', churchId)
      .neq('status', 'left')
      .order('name'),
  ) as unknown as {
    id: string;
    name: string;
    role: Role;
    status: MemberStatus;
    user_id: string | null;
    invited_by: string | null;
    answered_by: string | null;
    created_at: string;
    joined_at: string | null;
    member_contacts: { email: string | null; phone: string | null } | { email: string | null; phone: string | null }[] | null;
  }[];
  return rows.map((r) => {
    const contact = Array.isArray(r.member_contacts) ? r.member_contacts[0] : r.member_contacts;
    return {
      id: r.id,
      name: r.name,
      role: r.role,
      status: r.status,
      userId: r.user_id,
      invitedBy: r.invited_by,
      answeredBy: r.answered_by,
      createdAt: r.created_at,
      joinedAt: r.joined_at,
      email: contact?.email ?? null,
      phone: contact?.phone ?? null,
    };
  });
}

export type Sent = { name: string; email: string; memberId?: string; sent: 'invitation' | 'code' | 'not-sent'; why?: string };

/** Adds each person as invited, then has the invitations emailed */
export async function invite(church: MyChurch, list: Invitee[]): Promise<Sent[]> {
  const c = need();
  const out: Sent[] = [];
  for (const p of list) {
    const added = await c.from('members').insert({ church_id: church.churchId, name: p.name, status: 'invited', invited_by: church.memberId }).select('id').single();
    if (added.error || !added.data) {
      out.push({ ...p, sent: 'not-sent', why: inWords(added.error) });
      continue;
    }
    const id = (added.data as { id: string }).id;
    const contact = await c.from('member_contacts').insert({ member_id: id, email: p.email });
    if (contact.error) {
      // Leave no one invited without an email
      await c.rpc('withdraw_invitation', { member: id });
      out.push({ ...p, sent: 'not-sent', why: inWords(contact.error) });
      continue;
    }
    out.push({ ...p, memberId: id, sent: 'not-sent' });
  }
  const ids = out.filter((o) => o.memberId).map((o) => o.memberId as string);
  if (ids.length) {
    const results = await sendInvitations(church.churchId, ids);
    for (const o of out) {
      const r = results.find((x) => x.member_id === o.memberId);
      if (r) Object.assign(o, { sent: r.sent, why: r.why });
    }
  }
  return out;
}

export async function sendInvitations(churchId: string, memberIds: string[]): Promise<{ member_id: string; sent: Sent['sent']; why?: string }[]> {
  const r = await need().functions.invoke('invite', { body: { church_id: churchId, member_ids: memberIds } });
  if (r.error) {
    return memberIds.map((id) => ({ member_id: id, sent: 'not-sent' as const, why: 'The invitation email couldn’t be sent. Send again in a minute.' }));
  }
  return (r.data as { results: { member_id: string; sent: Sent['sent']; why?: string }[] }).results;
}

/** Someone with no phone or email: a leader answers for them */
export async function addWithoutPhone(church: MyChurch, name: string): Promise<void> {
  ok(await need().from('members').insert({ church_id: church.churchId, name: name.trim(), status: 'added', invited_by: church.memberId, answered_by: church.memberId }));
}

export const letIn = async (memberId: string) => void ok(await need().rpc('let_in', { member: memberId }));
export const turnAway = async (memberId: string) => void ok(await need().rpc('turn_away', { member: memberId }));
export const withdrawInvitation = async (memberId: string) => void ok(await need().rpc('withdraw_invitation', { member: memberId }));
export const setRole = async (memberId: string, role: Role) => void ok(await need().rpc('set_role', { member: memberId, new_role: role }));
export const removeMember = async (memberId: string) => void ok(await need().rpc('remove_member', { member: memberId }));

export async function renameMember(memberId: string, name: string) {
  ok(await need().from('members').update({ name: name.trim() }).eq('id', memberId));
}
