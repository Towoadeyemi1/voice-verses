import type { SupabaseClient } from '@supabase/supabase-js';
import { inWords, online } from './client';
import { OnlineError } from './api';
import type { Mark, OnlineChecklist, Step } from './checklistWords';

/** Checklists on phones (D59). The database's rules decide who may make and tick what; these only ask. */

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

const LIST = 'id, name, team_id, group_id, position_ids, kinds, due_before, steps, made_by';
const toList = (r: Row): OnlineChecklist => ({
  id: r.id as string,
  name: r.name as string,
  teamId: (r.team_id as string | null) ?? null,
  groupId: (r.group_id as string | null) ?? null,
  positionIds: (r.position_ids as string[] | null) ?? [],
  kinds: (r.kinds as string[] | null) ?? [],
  dueBefore: r.due_before as number,
  steps: ((r.steps as Step[] | null) ?? []).map((s) => ({ id: s.id, text: s.text, kind: s.kind === 'note' ? 'note' : 'tick' })),
  madeBy: (r.made_by as string | null) ?? null,
});

/** The lists this person sees: their teams' and groups', or every one for an admin */
export async function checklists(churchId: string): Promise<OnlineChecklist[]> {
  return (ok(await need().from('checklists').select(LIST).eq('church_id', churchId).order('name')) as Row[]).map(toList);
}

export type ChecklistDraft = Omit<OnlineChecklist, 'id' | 'madeBy'> & { id?: string };

export async function saveChecklist(churchId: string, l: ChecklistDraft): Promise<string> {
  const c = need();
  const row = { name: l.name.trim(), position_ids: l.positionIds, kinds: l.kinds, due_before: l.dueBefore, steps: l.steps };
  if (l.id) {
    ok(await c.from('checklists').update(row).eq('id', l.id));
    return l.id;
  }
  const r = ok(
    await c
      .from('checklists')
      .insert({ ...row, church_id: churchId, team_id: l.teamId, group_id: l.groupId })
      .select('id')
      .single(),
  ) as Row;
  return r.id as string;
}
export const removeChecklist = async (id: string) => void ok(await need().from('checklists').delete().eq('id', id));

/** The marks this person may see for these services: their own, and every mark on lists they look after */
export async function marks(eventIds: string[]): Promise<Mark[]> {
  if (!eventIds.length) return [];
  const rows = ok(await need().from('checklist_marks').select('checklist_id, event_id, member_id, step_id, state, note, marked_at, marked_by').in('event_id', eventIds)) as Row[];
  return rows.map((r) => ({
    listId: r.checklist_id as string,
    eventId: r.event_id as string,
    memberId: r.member_id as string,
    stepId: r.step_id as string,
    state: r.state === 'cant' ? 'cant' : 'done',
    note: (r.note as string | null) ?? null,
    at: r.marked_at as string,
    by: (r.marked_by as string | null) ?? null,
  }));
}

/**
 * Tick a step, say it can't be done (with why), or take the mark back (null). For someone else
 * (a leader, or the booth) pass their member id. "Can't" tells the leaders at once; `told` is
 * false when they couldn't be emailed (they still see it in Voice Verses Online).
 */
export async function markStep(o: {
  listId: string;
  eventId: string;
  stepId: string;
  state: 'done' | 'cant' | null;
  note?: string | null;
  forMember?: string | null;
}): Promise<{ told: boolean | null }> {
  const c = need();
  ok(await c.rpc('mark_step', { list: o.listId, event: o.eventId, step: o.stepId, state: o.state, note: o.note?.trim() || null, for_member: o.forMember ?? null }));
  if (o.state !== 'cant') return { told: null };
  try {
    const member = o.forMember ?? (await myMemberFor(c, o.listId));
    const r = await c.functions.invoke('notify', { body: { kind: 'cant', ids: [o.listId], event: o.eventId, member, step: o.stepId } });
    return { told: !r.error };
  } catch {
    return { told: false };
  }
}

async function myMemberFor(c: SupabaseClient, listId: string): Promise<string | null> {
  const list = ok(await c.from('checklists').select('church_id').eq('id', listId).single()) as Row;
  const u = (await c.auth.getUser()).data.user;
  if (!u) return null;
  const m = ok(
    await c
      .from('members')
      .select('id')
      .eq('church_id', list.church_id as string)
      .eq('user_id', u.id)
      .maybeSingle(),
  ) as Row | null;
  return (m?.id as string | undefined) ?? null;
}
