import { online, inWords } from './client';
import { placesFrom, type Branch, type BranchPlace } from './branchWords';

/**
 * Branches (D62): the places a church meets, which branch each booth is at, and where each branch's
 * sermons go. Admins add, remove and set them (the booth signs in as one); everyone in the church
 * sees them.
 */

const need = () => {
  const c = online();
  if (!c) throw new Error('Voice Verses Online isn’t open yet.');
  return c;
};
const ok = <T>(r: { data: T; error: unknown }): T => {
  if (r.error) throw new Error(inWords(r.error));
  return r.data;
};

type Row = { id: string; name: string; is_main: boolean; places: unknown };
const fromRow = (r: Row): Branch => ({ id: r.id, name: r.name, isMain: r.is_main, places: placesFrom(r.places) });

/** The church's branches, the main church first */
export async function listBranches(churchId: string): Promise<Branch[]> {
  const rows = ok(await need().from('branches').select('id, name, is_main, places').eq('church_id', churchId).order('is_main', { ascending: false }).order('created_at')) as Row[];
  return rows.map(fromRow);
}

/** How many branches the church's licence allows (null: no limit) */
export async function branchLimit(churchId: string): Promise<number | null> {
  const row = ok(await need().from('churches').select('branch_limit').eq('id', churchId).maybeSingle()) as { branch_limit: number | null } | null;
  return row?.branch_limit ?? null;
}

/** The database's error in words about branches (inWords would read a duplicate as an email) */
const plain = (error: { message?: string }) => {
  const m = String(error?.message ?? '');
  if (/duplicate|branches_name/i.test(m)) return 'There is a branch with that name already.';
  if (/row-level|policy|permission denied/i.test(m)) return 'Only an admin can change the church’s branches.';
  return inWords(error);
};

export async function addBranch(churchId: string, name: string, places: BranchPlace[] = []): Promise<Branch> {
  const made = await need()
    .from('branches')
    .insert({ church_id: churchId, name: name.trim().slice(0, 80), places })
    .select('id, name, is_main, places')
    .single();
  if (made.error) throw new Error(plain(made.error));
  return fromRow(made.data as Row);
}

export async function renameBranch(id: string, name: string) {
  const r = await need()
    .from('branches')
    .update({ name: name.trim().slice(0, 80) })
    .eq('id', id);
  if (r.error) throw new Error(plain(r.error));
}

export async function removeBranch(id: string) {
  const r = await need().from('branches').delete().eq('id', id);
  if (r.error) throw new Error(plain(r.error));
}

export async function setBranchPlaces(id: string, places: BranchPlace[]) {
  const r = await need().from('branches').update({ places }).eq('id', id);
  if (r.error) throw new Error(plain(r.error));
}

/** Which branch this booth is at (null: none chosen) */
export async function boothBranch(boothId: string): Promise<string | null> {
  const row = ok(await need().from('booths').select('branch_id').eq('id', boothId).maybeSingle()) as { branch_id: string | null } | null;
  return row?.branch_id ?? null;
}

export async function setBoothBranch(boothId: string, branchId: string | null) {
  const r = await need().from('booths').update({ branch_id: branchId }).eq('id', boothId);
  if (r.error) throw new Error(plain(r.error));
}
