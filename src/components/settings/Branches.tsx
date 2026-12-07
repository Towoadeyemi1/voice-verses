import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Check, Plus } from 'lucide-react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Checkbox } from '@/components/ui/checkbox';
import { BOOTH_CHANGED, boothState, followMyBranch, type BoothState } from '@/lib/online/boothSync';
import { addBranch, boothBranch, branchLimit, listBranches, removeBranch, setBoothBranch, setBranchPlaces } from '@/lib/online/branches';
import { applyMode, canAdd, chip, kindName, limitLine, modeOf, MODES, type Branch, type BranchMode, type BranchPlace } from '@/lib/online/branchWords';
import { ourPodcast } from '@/lib/online/podcast';
import { HOST_KINDS, isSendHost, loadPodcast, type PlaceKind } from '@/lib/podcastPlaces';
import { List, Note, Row, Section, Seg } from './kit';

const plainError = (e: unknown) => (e instanceof Error ? e.message : String(e));
const NONE = 'none';
const pill = { marginLeft: 0, fontSize: 13, padding: '4px 10px' } as const;

function useBooth() {
  const [booth, setBooth] = useState<BoothState | null>(boothState);
  useEffect(() => {
    const changed = () => setBooth(boothState());
    window.addEventListener(BOOTH_CHANGED, changed);
    return () => window.removeEventListener(BOOTH_CHANGED, changed);
  }, []);
  return booth;
}

/**
 * Settings → Online, the booth connected: the church's branches and which one this booth is at
 * (D62). A church that meets in one place never needs one.
 */
export function BoothBranchSection() {
  const booth = useBooth();
  const [branches, setBranches] = useState<Branch[] | null>(null);
  const [limit, setLimit] = useState<number | null>(null);
  const [mine, setMine] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const [removing, setRemoving] = useState('');

  const load = async () => {
    if (!booth) return;
    try {
      const [list, lim, at] = await Promise.all([listBranches(booth.churchId), branchLimit(booth.churchId), boothBranch(booth.boothId)]);
      setBranches(list);
      setLimit(lim);
      setMine(at);
    } catch (e) {
      setBranches([]);
      setProblem(plainError(e));
    }
  };
  useEffect(() => void load(), [booth?.churchId, booth?.boothId]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!booth || branches === null) return null;

  const run = async (what: () => Promise<unknown>) => {
    setBusy(true);
    setProblem('');
    try {
      await what();
      await load();
      await followMyBranch();
    } catch (e) {
      setProblem(plainError(e));
    } finally {
      setBusy(false);
    }
  };
  const add = () =>
    run(async () => {
      if (!branches.length) {
        // The first time: this booth's church becomes the main church, sending where it sends now
        const here = loadPodcast().places;
        const ours = here.some((p) => p.kind === 'ours');
        const main = await addBranch(booth.churchId, 'Main church', [...(ours ? [{ kind: 'ours' as const, publish: true }] : []), { kind: 'computer' as const }]);
        await setBoothBranch(booth.boothId, main.id);
        await addBranch(booth.churchId, name, ours ? [{ kind: 'ours', publish: false }] : [{ kind: 'computer' }]);
        toast.success(`${name.trim()} is added`, { description: 'This booth is the main church’s. Choose where each branch’s sermons go in Settings → Podcast.' });
      } else {
        const ours = branches.some((b) => b.places.some((p) => p.kind === 'ours'));
        await addBranch(booth.churchId, name, ours ? [{ kind: 'ours', publish: false }] : [{ kind: 'computer' }]);
        toast.success(`${name.trim()} is added`);
      }
      setName('');
    });

  const adding = (
    <span className="flex flex-wrap gap-2">
      <input
        className="st-input w-[220px] max-w-full"
        value={name}
        onChange={(e) => setName(e.target.value)}
        maxLength={80}
        placeholder="North campus"
        aria-label="The branch’s name"
        data-branch-name
      />
      <button type="button" className="st-btn soft" onClick={() => void add()} disabled={busy || !name.trim() || !canAdd(branches.length, limit)} data-add-branch>
        <Plus /> Add a branch
      </button>
    </span>
  );

  return (
    <Section title="Branches" aside="For a church that meets in more than one place" data-booth-branches>
      {!branches.length ? (
        <List>
          <Row title="One place?" desc="You don’t need branches. Add one when your church meets in more than one place: this booth becomes the main church’s.">
            {adding}
          </Row>
        </List>
      ) : (
        <>
          <List label="Branches">
            <Row title="This booth is at" desc="Its sermons go where the church’s admin set for this branch, in Settings → Podcast.">
              <Select value={mine ?? NONE} onValueChange={(v) => void run(() => setBoothBranch(booth.boothId, v === NONE ? null : v))}>
                <SelectTrigger className="st-select-trigger w-[220px]" aria-label="This booth is at" data-booth-branch>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>Not at a branch</SelectItem>
                  {branches.map((b) => (
                    <SelectItem key={b.id} value={b.id}>
                      {b.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Row>
            {branches.map((b) => (
              <Row key={b.id} title={b.name} desc={b.isMain ? 'The main church: it approves the branches’ sermons for Our podcast.' : undefined} data-branch={b.name}>
                <span className="flex flex-wrap items-center gap-2">
                  {b.isMain && (
                    <span className="st-pill" style={pill}>
                      Main church
                    </span>
                  )}
                  {mine === b.id && (
                    <span className="st-pill accent" style={pill}>
                      This booth
                    </span>
                  )}
                  {!b.isMain &&
                    (removing === b.id ? (
                      <>
                        <button type="button" className="st-btn soft" onClick={() => void run(() => removeBranch(b.id)).then(() => setRemoving(''))} disabled={busy} data-remove-branch-yes>
                          Remove {b.name}
                        </button>
                        <button type="button" className="st-btn ghost" onClick={() => setRemoving('')}>
                          Keep
                        </button>
                      </>
                    ) : (
                      <button type="button" className="st-btn ghost" onClick={() => setRemoving(b.id)} data-remove-branch={b.name}>
                        Remove
                      </button>
                    ))}
                </span>
              </Row>
            ))}
            <Row title="Add a branch" desc={limitLine(branches.length, limit) || 'Each branch’s booth says which branch it is at.'}>
              {adding}
            </Row>
          </List>
          {!canAdd(branches.length, limit) && <Note>Your church’s licence allows {limit} branches. Ask Voice Verses about more.</Note>}
        </>
      )}
      {problem && (
        <p className="st-field-problem" role="alert">
          {problem}
        </p>
      )}
    </Section>
  );
}

const EDIT_KINDS: PlaceKind[] = ['ours', 'computer', ...HOST_KINDS];

/**
 * Settings → Podcast: where each branch's sermons go (approved mock-up
 * docs/design/where-sermons-go.html, screen 2; D62). Set once by the church's admin; each branch's
 * booth follows its own part. Shown only to a church with branches.
 */
export function BranchesSection() {
  const booth = useBooth();
  const [branches, setBranches] = useState<Branch[] | null>(null);
  const [title, setTitle] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState<BranchPlace[]>([]);
  const [busy, setBusy] = useState(false);

  const load = async () => {
    if (!booth) return;
    try {
      const [list, podcast] = await Promise.all([listBranches(booth.churchId), ourPodcast(booth.churchId).catch(() => null)]);
      setBranches(list);
      setTitle(podcast?.title ?? null);
    } catch {
      setBranches([]);
    }
  };
  useEffect(() => void load(), [booth?.churchId, booth?.branchId]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!booth || !branches || branches.length < 2) return null;

  const save = async (changed: Branch[]) => {
    setBusy(true);
    try {
      for (const b of changed) await setBranchPlaces(b.id, b.places);
      await load();
      await followMyBranch();
      setEditing(null);
      toast.success('Saved', { description: 'Each branch’s booth follows it the next time it is in touch.' });
    } catch (e) {
      toast.error('That couldn’t be saved', { description: plainError(e) });
    } finally {
      setBusy(false);
    }
  };
  const choose = (mode: BranchMode) => {
    if (mode === 'some') return void toast('Change where each branch’s sermons go on its card below.');
    const next = applyMode(mode, branches);
    void save(next.filter((b, i) => JSON.stringify(b.places) !== JSON.stringify(branches[i].places)));
  };
  const toggle = (k: PlaceKind, on: boolean, isMain: boolean) =>
    setDraft((d) => (on ? [...d.filter((p) => p.kind !== k), { kind: k, ...(k === 'ours' ? { publish: isMain } : isSendHost(k) ? { publish: false } : {}) }] : d.filter((p) => p.kind !== k)));
  const setPublish = (k: PlaceKind, publish: boolean) => setDraft((d) => d.map((p) => (p.kind === k ? { ...p, publish } : p)));

  return (
    <Section title="Where each branch’s sermons go" aside="Set once by the church’s admin. Each branch’s booth knows its own part, and sends with one press after the service." data-branches>
      <Seg options={MODES} value={modeOf(branches)} onChange={choose} label="Podcasts" />
      <div className="grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 300px), 1fr))' }}>
        {branches.map((b) => {
          const open = editing === b.id;
          const only = b.places.length === 1 && b.places[0].kind === 'computer';
          return (
            <div key={b.id} className="grid gap-2.5 content-start rounded-2xl p-4 bg-[var(--s-fill)]" data-branch-card={b.name}>
              <h4 className="m-0 flex flex-wrap items-center gap-2 text-[16px] font-bold">
                {b.name}
                {booth.branchId === b.id && (
                  <span className="st-pill accent" style={pill}>
                    This computer
                  </span>
                )}
              </h4>
              {!open && (
                <span className="flex flex-wrap gap-1.5" data-branch-chips>
                  {b.places.length === 0 && <span className="text-[13px] text-[var(--s-ink-2)]">Nowhere yet: its sermons stay on its booth.</span>}
                  {b.places.map((p) => {
                    const c = chip(p, b.isMain, title, only);
                    return (
                      <span key={p.kind} className="rounded-[10px] px-2.5 py-1.5 bg-[var(--s-fill-2)] text-[13px] font-semibold text-[var(--s-ink)] leading-snug">
                        {c.name}
                        {c.how && <small className="block text-[13px] font-normal text-[var(--s-ink-2)]">{c.how}</small>}
                      </span>
                    );
                  })}
                </span>
              )}
              {open ? (
                <div className="grid gap-1" data-branch-edit>
                  {EDIT_KINDS.map((k) => {
                    const p = draft.find((x) => x.kind === k);
                    return (
                      <div key={k} className="flex flex-wrap items-center gap-x-3 gap-y-1 min-h-[40px]">
                        <label className="flex items-center gap-2.5 text-[14px] font-semibold min-h-[36px]">
                          <Checkbox checked={!!p} onCheckedChange={(on) => toggle(k, on === true, b.isMain)} aria-label={`${b.name}: ${kindName(k)}`} data-branch-kind={k} />
                          {kindName(k)}
                        </label>
                        {p && (k === 'ours' || isSendHost(k)) && (
                          <Select value={p.publish ? 'yes' : 'no'} onValueChange={(v) => setPublish(k, v === 'yes')}>
                            <SelectTrigger className="st-select-trigger w-[250px] max-w-full" aria-label={`${kindName(k)}: how it goes`} data-branch-publish={k}>
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="yes">Published at once</SelectItem>
                              <SelectItem value="no">{k === 'ours' ? 'Waits for the main church to approve' : 'As a draft to check'}</SelectItem>
                            </SelectContent>
                          </Select>
                        )}
                      </div>
                    );
                  })}
                  <span className="flex flex-wrap gap-2 pt-1">
                    <button type="button" className="st-btn primary" onClick={() => void save([{ ...b, places: draft }])} disabled={busy} data-branch-save>
                      <Check /> Save
                    </button>
                    <button type="button" className="st-btn ghost" onClick={() => setEditing(null)}>
                      Cancel
                    </button>
                  </span>
                </div>
              ) : (
                <button type="button" className="st-btn ghost" style={{ justifySelf: 'start' }} onClick={() => (setEditing(b.id), setDraft(b.places))} data-branch-change={b.name}>
                  Change where it goes
                </button>
              )}
            </div>
          );
        })}
      </div>
      <Note>
        A branch can send to as many places as it likes, or to none. Each booth still chooses its own welcome and closing, and connects its own hosts in the list below, so their keys stay on that
        computer.
      </Note>
    </Section>
  );
}
