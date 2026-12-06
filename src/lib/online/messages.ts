import type { SupabaseClient } from '@supabase/supabase-js';
import { inWords, online } from './client';
import { OnlineError } from './api';
import type { EmailResult, Message, Recipient, RunSheetPart, SentTo, Swap } from './messageWords';

/** Messages to a team, swaps and their emails (D55). The database's rules decide; these only ask. */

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

const MESSAGE = 'id, team_id, group_id, author_id, sent_to, event_id, position_id, person_id, reply_to, body, pinned, run_sheet, ask_coming, created_at, reminded_at';
const toMessage = (r: Row): Message => ({
  id: r.id as string,
  teamId: (r.team_id as string | null) ?? null,
  groupId: (r.group_id as string | null) ?? null,
  authorId: (r.author_id as string | null) ?? null,
  sentTo: r.sent_to as SentTo,
  eventId: (r.event_id as string | null) ?? null,
  positionId: (r.position_id as string | null) ?? null,
  personId: (r.person_id as string | null) ?? null,
  replyTo: (r.reply_to as string | null) ?? null,
  body: r.body as string,
  pinned: !!r.pinned,
  runSheet: !!r.run_sheet,
  askComing: !!r.ask_coming,
  createdAt: r.created_at as string,
  remindedAt: (r.reminded_at as string | null) ?? null,
});

/** The messages this person may see (a team's, or every team's they can), with who read them */
export async function messages(filter: { churchId: string; teamId?: string; groupId?: string }): Promise<{ messages: Message[]; recipients: Recipient[] }> {
  const c = need();
  let q = c.from('messages').select(MESSAGE).eq('church_id', filter.churchId).order('created_at', { ascending: false }).limit(200);
  if (filter.teamId) q = q.eq('team_id', filter.teamId);
  if (filter.groupId) q = q.eq('group_id', filter.groupId);
  const list = (ok(await q) as Row[]).map(toMessage);
  if (!list.length) return { messages: [], recipients: [] };
  const rec = ok(await c.from('message_recipients').select('message_id, member_id, read_at, coming, emailed_at').in('message_id', list.map((m) => m.id))) as Row[];
  return {
    messages: list,
    recipients: rec.map((r) => ({
      messageId: r.message_id as string,
      memberId: r.member_id as string,
      readAt: (r.read_at as string | null) ?? null,
      coming: (r.coming as boolean | null) ?? null,
      emailedAt: (r.emailed_at as string | null) ?? null,
    })),
  };
}

/** Email it to whoever chose email; null when the email service couldn't be reached */
export async function notify(kind: 'requests' | 'message' | 'swap' | 'swap-taken', ids: string[], unreadOnly = false): Promise<EmailResult[] | null> {
  if (!ids.length) return [];
  try {
    const r = await need().functions.invoke('notify', { body: { kind, ids, unread_only: unreadOnly } });
    if (r.error) return null;
    return (r.data as { results: EmailResult[] }).results;
  } catch {
    return null;
  }
}

export interface Compose {
  teamId: string;
  sentTo: SentTo;
  body: string;
  eventId?: string | null;
  positionId?: string | null;
  personId?: string | null;
  pinned?: boolean;
  runSheet?: boolean;
  askComing?: boolean;
}

/** Send to the team: in the app at once, then by email for those who chose it */
export async function sendMessage(m: Compose): Promise<{ id: string; emailed: EmailResult[] | null }> {
  const id = ok(
    await need().rpc('send_message', {
      team: m.teamId,
      sent_to: m.sentTo,
      body: m.body.trim(),
      for_event: m.eventId ?? null,
      for_position: m.positionId ?? null,
      for_person: m.personId ?? null,
      pinned: !!m.pinned,
      run_sheet: !!m.runSheet,
      ask_coming: !!m.askComing,
    }),
  ) as string;
  return { id, emailed: await notify('message', [id]) };
}

export async function reply(messageId: string, body: string): Promise<{ id: string; emailed: EmailResult[] | null }> {
  const id = ok(await need().rpc('reply', { message: messageId, body: body.trim() })) as string;
  return { id, emailed: await notify('message', [id]) };
}

export const readMessage = async (id: string) => void ok(await need().rpc('read_message', { message: id }));
export const answerMessage = async (id: string, coming: boolean) => void ok(await need().rpc('answer_message', { message: id, coming }));
export const setPinned = async (id: string, pinned: boolean) => void ok(await need().from('messages').update({ pinned }).eq('id', id));
export const removeMessage = async (id: string) => void ok(await need().from('messages').delete().eq('id', id));
/** Email again those who haven't read it */
export const remind = (id: string) => notify('message', [id], true);

/** The run sheet the booth sent for a service */
export async function runSheetOf(eventId: string): Promise<{ title: string; startsAt: string; parts: RunSheetPart[] } | null> {
  const r = ok(await need().from('events').select('title, starts_at, parts').eq('id', eventId).maybeSingle()) as Row | null;
  if (!r) return null;
  return { title: r.title as string, startsAt: r.starts_at as string, parts: (r.parts as RunSheetPart[] | null) ?? [] };
}

/** In the app only, or by email too: each person's own choice */
export async function hearByEmail(memberId: string): Promise<boolean> {
  const r = ok(await need().from('members').select('hear_by_email').eq('id', memberId).single()) as { hear_by_email: boolean };
  return r.hear_by_email;
}
export const setHearByEmail = async (memberId: string, on: boolean) => void ok(await need().from('members').update({ hear_by_email: on }).eq('id', memberId));

// ---- Swaps

const toSwap = (r: Row): Swap => ({
  id: r.id as string,
  placeId: r.assignment_id as string,
  teamId: r.team_id as string,
  askedBy: r.asked_by as string,
  offeredTo: (r.offered_to as string | null) ?? null,
  note: (r.note as string | null) ?? null,
  state: r.state as Swap['state'],
  takenBy: (r.taken_by as string | null) ?? null,
  createdAt: r.created_at as string,
  decidedAt: (r.decided_at as string | null) ?? null,
  kind: r.kind === 'stand_in' ? 'stand_in' : 'swap',
  forMember: (r.for_member as string | null) ?? null,
});

export async function swaps(churchId: string, teamIds?: string[]): Promise<Swap[]> {
  let q = need().from('swaps').select('id, assignment_id, team_id, asked_by, offered_to, note, state, taken_by, created_at, decided_at, kind, for_member').eq('church_id', churchId).order('created_at', { ascending: false }).limit(200);
  if (teamIds) q = q.in('team_id', teamIds);
  return (ok(await q) as Row[]).map(toSwap);
}

export async function askForSwap(placeId: string, offeredTo: string | null, note: string): Promise<{ id: string; emailed: EmailResult[] | null }> {
  const id = ok(await need().rpc('ask_for_swap', { place: placeId, offered_to: offeredTo, note: note.trim() || null })) as string;
  return { id, emailed: await notify('swap', [id]) };
}
export async function takeSwap(id: string): Promise<EmailResult[] | null> {
  ok(await need().rpc('take_swap', { swap: id }));
  return notify('swap-taken', [id]);
}
/** On the day: a leader asks for a stand-in for someone who isn't here yet (D57) */
export async function askStandIn(placeId: string, note?: string): Promise<{ id: string; emailed: EmailResult[] | null }> {
  const id = ok(await need().rpc('ask_stand_in', { place: placeId, note: note?.trim() || null })) as string;
  return { id, emailed: await notify('swap', [id]) };
}
export const withdrawSwap = async (id: string) => void ok(await need().rpc('withdraw_swap', { swap: id }));

/** Messages this person hasn't read yet */
export async function unreadCount(memberId: string): Promise<number> {
  const r = await need().from('message_recipients').select('message_id', { count: 'exact', head: true }).eq('member_id', memberId).is('read_at', null);
  if (r.error) throw new OnlineError(inWords(r.error));
  return r.count ?? 0;
}
