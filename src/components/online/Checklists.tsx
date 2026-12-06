import { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Empty, Loading, Problem } from '@/components/states';
import type { MyChurch } from '@/lib/online/api';
import { events as loadEvents, type Team } from '@/lib/online/teams';
import { STARTERS } from '@/lib/checklists';
import { checklists as loadLists, marks as loadMarks, markStep, removeChecklist, saveChecklist, type ChecklistDraft } from '@/lib/online/checklists';
import {
  cleanSteps,
  DUE_CHOICES,
  dueAt,
  dueInWords,
  forWords,
  markLine,
  myLists,
  progressOf,
  readinessLine,
  readinessPill,
  type Mark,
  type OnlineChecklist,
  type Step,
} from '@/lib/online/checklistWords';
import { groupPeople, leadersWords, type Group } from '@/lib/online/groupWords';
import { groups as loadGroups } from '@/lib/online/groups';
import { onTheDay } from '@/lib/online/todayWords';
import { timeOf, type OnlineEvent, type Place } from '@/lib/online/schedule';
import '@/components/checklists/checklists.css';

const say = (e: unknown) => toast.error((e as Error).message);
const newId = () => Math.random().toString(36).slice(2, 10);

type Owner = { kind: 'team'; team: Team } | { kind: 'group'; group: Group };

/**
 * A team's or group's checklists (approved mock-up docs/design/serving-teams.html, screen 9; D59):
 * made once by the team's leaders (or an admin, for a group), for some or all positions and the
 * types of service they fit, due a set time before the start. The people serving tick them on
 * their phone.
 */
export function ChecklistsPanel({ church, owner, runs }: { church: MyChurch; owner: Owner; runs: boolean }) {
  const [lists, setLists] = useState<OnlineChecklist[] | null>(null);
  const [kinds, setKinds] = useState<string[]>([]);
  const [problem, setProblem] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const ownerId = owner.kind === 'team' ? owner.team.id : owner.group.id;
  const load = useCallback(async () => {
    try {
      const now = Date.now();
      const [l, ev] = await Promise.all([loadLists(church.churchId), loadEvents(church.churchId, new Date(now - 60 * 86_400_000), new Date(now + 180 * 86_400_000)).catch(() => [] as OnlineEvent[])]);
      setLists(l.filter((x) => (owner.kind === 'team' ? x.teamId === ownerId : x.groupId === ownerId)));
      setKinds([...new Set(ev.map((e) => e.kind).filter((k): k is string => !!k))].sort());
      setProblem(null);
    } catch (e) {
      setProblem((e as Error).message);
    }
  }, [church.churchId, owner.kind, ownerId]);
  useEffect(() => {
    void load();
  }, [load]);

  const name = owner.kind === 'team' ? owner.team.name : owner.group.name;
  const positions = owner.kind === 'team' ? owner.team.positions : [];
  if (problem) return <Problem title="Checklists didn’t load" text={problem} action={{ label: 'Try again', onClick: () => void load() }} />;
  if (!lists) return <Loading label="Opening checklists" rows={2} />;

  return (
    <div className="ck-col" data-online-checklists={name}>
      <div>
        <h2 className="ck-h">Ready before the service</h2>
        <p className="ck-sub">
          {runs
            ? 'Make the list once; the people serving tick it each time, on their phone or at the booth. If a step can’t be done, the leaders are told at once.'
            : `${name}’s lists. You tick yours on the day of a service, on Serving.`}
        </p>
      </div>
      {lists.length === 0 && editing !== 'new' && (
        <Empty title="No checklists yet" text={runs ? `Make one for ${name}: the steps to do before each service.` : `When ${name}’s leaders make a checklist, it shows here.`} />
      )}
      <div className="ck-lists">
        {lists.map((l) =>
          editing === l.id ? (
            <Editor key={l.id} church={church} owner={owner} kinds={kinds} list={l} onDone={() => (setEditing(null), void load())} />
          ) : (
            <div key={l.id} className="ck-card" data-online-checklist={l.name}>
              <span className="t" style={{ fontSize: 16, fontWeight: 650 }}>
                {l.name}
              </span>
              <span className="d" style={{ fontSize: 13.5, color: 'var(--s-ink-2)' }}>
                {forWords(l, positions, name)}
              </span>
              <ul className="ck-preview">
                {l.steps.map((s) => (
                  <li key={s.id}>
                    <span aria-hidden="true">{s.kind === 'note' ? '✎' : '☐'}</span>
                    <span>{s.text}</span>
                    {s.kind === 'note' && <span className="k">a note</span>}
                  </li>
                ))}
              </ul>
              {runs && (
                <span className="ck-row">
                  <button type="button" className="st-btn ghost" onClick={() => setEditing(l.id)} data-online-checklist-change={l.name}>
                    Change
                  </button>
                </span>
              )}
            </div>
          ),
        )}
        {editing === 'new' && <Editor church={church} owner={owner} kinds={kinds} onDone={() => (setEditing(null), void load())} />}
      </div>
      {runs && editing !== 'new' && (
        <span className="ck-row">
          <button type="button" className="st-btn primary" onClick={() => setEditing('new')} data-online-checklist-new>
            Make a checklist
          </button>
        </span>
      )}
    </div>
  );
}

function Editor({ church, owner, kinds, list, onDone }: { church: MyChurch; owner: Owner; kinds: string[]; list?: OnlineChecklist; onDone: () => void }) {
  const team = owner.kind === 'team' ? owner.team : null;
  const positions = useMemo(() => team?.positions ?? [], [team]);
  const starters = useMemo(() => {
    const names = positions.map((p) => p.name.toLowerCase());
    const fit = STARTERS.filter((s) => s.positions.some((p) => names.includes(p.toLowerCase())));
    return fit.length ? fit : STARTERS;
  }, [positions]);
  const [name, setName] = useState(list?.name ?? '');
  const [positionIds, setPositionIds] = useState<string[]>(list?.positionIds ?? []);
  const [chosenKinds, setKinds] = useState<string[]>(list?.kinds ?? []);
  const [dueBefore, setDue] = useState(list?.dueBefore ?? 15);
  const [steps, setSteps] = useState<{ id?: string; text: string; kind: Step['kind'] }[]>(list?.steps ?? [{ text: '', kind: 'tick' }]);
  const [sure, setSure] = useState(false);
  const [busy, setBusy] = useState(false);
  const allKinds = [...new Set([...kinds, ...chosenKinds])];
  const clean = cleanSteps(steps, newId);

  const start = (i: number) => {
    const s = starters[i];
    if (!s) return;
    setName(s.name);
    setDue(s.dueBefore);
    setSteps(s.steps.map((x) => ({ text: x.text, kind: x.kind })));
    setPositionIds(positions.filter((p) => s.positions.some((n) => n.toLowerCase() === p.name.toLowerCase())).map((p) => p.id));
  };
  const save = async () => {
    setBusy(true);
    try {
      const draft: ChecklistDraft = {
        id: list?.id,
        name,
        teamId: owner.kind === 'team' ? owner.team.id : null,
        groupId: owner.kind === 'group' ? owner.group.id : null,
        positionIds,
        kinds: chosenKinds,
        dueBefore,
        steps: clean,
      };
      await saveChecklist(church.churchId, draft);
      toast.success(list ? `${name.trim()} is changed.` : `${name.trim()} is made. The people serving see it on the day.`);
      onDone();
    } catch (e) {
      say(e);
    } finally {
      setBusy(false);
    }
  };
  const toggle = (xs: string[], x: string) => (xs.includes(x) ? xs.filter((y) => y !== x) : [...xs, x]);

  return (
    <div className="ck-card" style={{ gridColumn: '1 / -1', maxWidth: 720 }} data-online-checklist-editor>
      <b style={{ fontSize: 16 }}>{list ? `Change ${list.name}` : 'A new checklist'}</b>
      {!list && (
        <label className="ck-field">
          <span className="lbl">Start from a ready-made list</span>
          <select className="st-input" defaultValue="" onChange={(e) => start(Number(e.target.value))} data-online-checklist-starter>
            <option value="" disabled>
              Choose one, or write your own below
            </option>
            {starters.map((s, i) => (
              <option key={s.name} value={i}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
      )}
      <label className="ck-field">
        <span className="lbl">Name</span>
        <input className="st-input" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} placeholder="Camera before the service" data-online-checklist-name />
      </label>
      {owner.kind === 'team' && positions.length > 0 && (
        <div className="ck-field">
          <span className="lbl">For</span>
          <span className="ck-chips" role="group" aria-label="Which positions">
            <button type="button" className="ck-chip" aria-pressed={positionIds.length === 0} onClick={() => setPositionIds([])} data-online-checklist-for="">
              Everyone serving on {owner.team.name}
            </button>
            {positions.map((p) => (
              <button
                key={p.id}
                type="button"
                className="ck-chip"
                aria-pressed={positionIds.includes(p.id)}
                onClick={() => setPositionIds(toggle(positionIds, p.id))}
                data-online-checklist-for={p.name}
              >
                {p.name}
              </button>
            ))}
          </span>
        </div>
      )}
      <div className="ck-field">
        <span className="lbl">Services</span>
        <span className="ck-chips" role="group" aria-label="Which services">
          <button type="button" className="ck-chip" aria-pressed={chosenKinds.length === 0} onClick={() => setKinds([])} data-online-checklist-kind="">
            Every service
          </button>
          {allKinds.map((k) => (
            <button key={k} type="button" className="ck-chip" aria-pressed={chosenKinds.includes(k)} onClick={() => setKinds(toggle(chosenKinds, k))} data-online-checklist-kind={k}>
              {k}
            </button>
          ))}
        </span>
      </div>
      <label className="ck-field">
        <span className="lbl">Done by</span>
        <select className="st-input" value={dueBefore} onChange={(e) => setDue(Number(e.target.value))} data-online-checklist-due>
          {DUE_CHOICES.map((m) => (
            <option key={m} value={m}>
              {dueInWords(m).replace(/^done /, '')}
            </option>
          ))}
        </select>
      </label>
      <div className="ck-field">
        <span className="lbl">Steps</span>
        <div className="ck-steps">
          {steps.map((s, i) => (
            <div key={i} className="ck-edit-step" data-online-checklist-step={i}>
              <input
                className="st-input"
                value={s.text}
                maxLength={200}
                onChange={(e) => setSteps(steps.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)))}
                placeholder={i === 0 ? 'Battery charged, and the spare in the bag' : 'The next step'}
                aria-label={`Step ${i + 1}`}
              />
              <select
                className="ck-select"
                value={s.kind}
                onChange={(e) => setSteps(steps.map((x, j) => (j === i ? { ...x, kind: e.target.value === 'note' ? 'note' : 'tick' } : x)))}
                aria-label={`Step ${i + 1}: a tick or a note`}
              >
                <option value="tick">A tick</option>
                <option value="note">A note</option>
              </select>
              <button type="button" className="st-btn ghost" aria-label={`Take out step ${i + 1}`} onClick={() => setSteps(steps.filter((_, j) => j !== i))}>
                ×
              </button>
            </div>
          ))}
        </div>
        <span className="ck-row">
          <button type="button" className="st-btn soft" disabled={steps.length >= 40} onClick={() => setSteps([...steps, { text: '', kind: 'tick' }])} data-online-checklist-add-step>
            Add a step
          </button>
        </span>
      </div>
      <span className="ck-row">
        <button type="button" className="st-btn primary" disabled={busy || !name.trim() || !clean.length} onClick={() => void save()} data-online-checklist-save>
          {list ? 'Save the changes' : 'Make it'}
        </button>
        <button type="button" className="st-btn ghost" onClick={onDone}>
          Cancel
        </button>
        {list &&
          (sure ? (
            <button
              type="button"
              className="st-btn"
              onClick={() => void removeChecklist(list.id).then(() => (toast.success(`${list.name} is removed.`), onDone()), say)}
              data-online-checklist-remove-yes
            >
              Remove {list.name} and its ticks
            </button>
          ) : (
            <button type="button" className="st-btn link" onClick={() => setSure(true)} data-online-checklist-remove>
              Remove
            </button>
          ))}
      </span>
    </div>
  );
}

/**
 * On the phone (Serving), on the day of a service: each of this person's checklists, ticked step
 * by step. Done ticks the next step; Can't do this one asks why and tells the leaders at once.
 */
export function MyChecklists({
  church,
  events,
  places,
  teams,
  names,
  onChanged,
}: {
  church: MyChurch;
  events: OnlineEvent[];
  places: Place[];
  teams: Team[];
  names: Record<string, string>;
  onChanged?: () => void;
}) {
  const now = Date.now();
  const today = events.filter((e) => onTheDay(e, now));
  const todayIds = today.map((e) => e.id).join(',');
  const [data, setData] = useState<{ lists: OnlineChecklist[]; marks: Mark[]; groups: Group[] } | null>(null);
  const load = useCallback(async () => {
    if (!todayIds) return setData({ lists: [], marks: [], groups: [] });
    try {
      const [l, m, g] = await Promise.all([loadLists(church.churchId), loadMarks(todayIds.split(',')), loadGroups(church.churchId).catch(() => [] as Group[])]);
      setData({ lists: l, marks: m, groups: g });
    } catch {
      setData({ lists: [], marks: [], groups: [] });
    }
  }, [church.churchId, todayIds]);
  useEffect(() => {
    void load();
  }, [load]);
  if (!data) return null;
  const isAdmin = church.role !== 'member';
  const inGroup = (gid: string) => {
    const g = data.groups.find((x) => x.id === gid);
    return !!g && (!isAdmin || groupPeople(g, teams).has(church.memberId));
  };
  const mine = myLists(data.lists, places, today, church.memberId, inGroup);
  if (!mine.length) return null;
  return (
    <>
      {mine.map(({ list, event, place }) => {
        const team = teams.find((t) => t.id === place.teamId);
        const position = team?.positions.find((p) => p.id === place.positionId)?.name ?? 'Serving';
        const leaders = list.teamId
          ? leadersWords(teams.find((t) => t.id === list.teamId) ?? { name: 'the team', people: [] }, church.memberId)
          : list.madeBy
            ? (names[list.madeBy] ?? 'the leaders')
            : 'the leaders';
        return (
          <MyList
            key={`${list.id}|${event.id}`}
            list={list}
            event={event}
            position={position}
            me={names[church.memberId] ?? 'You'}
            memberId={church.memberId}
            marks={data.marks}
            leaders={leaders}
            onChanged={() => (void load(), onChanged?.())}
          />
        );
      })}
    </>
  );
}

function MyList({
  list,
  event,
  position,
  me,
  memberId,
  marks,
  leaders,
  forThem,
  onChanged,
}: {
  list: OnlineChecklist;
  event: OnlineEvent;
  position: string;
  me: string;
  memberId: string;
  marks: Mark[];
  leaders: string;
  /** A leader ticking for someone without a phone */
  forThem?: boolean;
  onChanged: () => void;
}) {
  const p = progressOf(list, marks, event.id, memberId);
  const due = dueAt(event, list);
  const [why, setWhy] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const markOf = (s: Step) => marks.find((m) => m.listId === list.id && m.eventId === event.id && m.memberId === memberId && m.stepId === s.id);
  const mark = async (s: Step, state: 'done' | 'cant' | null, note?: string) => {
    setBusy(true);
    try {
      const r = await markStep({ listId: list.id, eventId: event.id, stepId: s.id, state, note, forMember: forThem ? memberId : null });
      if (state === 'cant' && !forThem)
        toast.success(
          r.told === false
            ? `Thank you. ${leaders} see it in Voice Verses Online; they couldn’t be emailed.`
            : `Thank you. ${leaders} ${leaders.includes(' and ') || leaders.startsWith('the ') ? 'are' : 'is'} told.`,
        );
      setWhy(null);
      setReason('');
      onChanged();
    } catch (e) {
      say(e);
    } finally {
      setBusy(false);
    }
  };
  const doNext = () => {
    if (!p.next) return;
    if (p.next.kind === 'note') {
      const n = notes[p.next.id]?.trim();
      if (!n) return toast.error('Write the note first.');
      return void mark(p.next, 'done', n);
    }
    void mark(p.next, 'done');
  };

  return (
    <div className={forThem ? 'ck-card' : 'on-ask'} data-online-my-checklist={list.name}>
      <span className="who">
        {me} · {position} · due {timeOf(due.toISOString())}
      </span>
      <span className="on-big" style={{ fontSize: 19 }}>
        {list.name}
      </span>
      <div className="ck-steps">
        {list.steps.map((s) => {
          const m = markOf(s);
          const line = markLine(m, leaders);
          return (
            <div key={s.id} className="ck-item" data-online-step={s.text}>
              <button
                type="button"
                className={`ck-box ${m?.state === 'done' ? 'on' : m?.state === 'cant' ? 'bad' : ''}`}
                aria-label={m?.state === 'done' ? `Done: ${s.text}. Take it back` : m?.state === 'cant' ? `Can’t be done: ${s.text}. Take it back` : `Not done: ${s.text}`}
                aria-pressed={m?.state === 'done'}
                disabled={busy || (!m && s.kind === 'note' && !notes[s.id]?.trim())}
                onClick={() => void mark(s, m ? null : 'done', m ? undefined : notes[s.id])}
                data-online-step-box={s.text}
              >
                {m?.state === 'done' ? '✓' : m?.state === 'cant' ? '!' : ''}
              </button>
              <span>
                <span className="t">{s.text}</span>
                {line && <span className="d">{line}</span>}
                {!m && s.kind === 'note' && (
                  <input
                    className="st-input"
                    style={{ marginTop: 6, minHeight: 40, width: '100%' }}
                    value={notes[s.id] ?? ''}
                    maxLength={300}
                    placeholder="Write it here"
                    aria-label={`Note: ${s.text}`}
                    onChange={(e) => setNotes({ ...notes, [s.id]: e.target.value })}
                    data-online-step-note={s.text}
                  />
                )}
              </span>
              <span />
              {why === s.id && (
                <span className="ck-why">
                  <input
                    className="st-input"
                    value={reason}
                    maxLength={300}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="Why? The pulpit light is off"
                    aria-label="Why it can’t be done"
                    autoFocus
                    data-online-cant-why
                  />
                  <button type="button" className="st-btn primary" disabled={busy || !reason.trim()} onClick={() => void mark(s, 'cant', reason)} data-online-cant-send>
                    Tell {leaders}
                  </button>
                  <button type="button" className="st-btn ghost" onClick={() => setWhy(null)}>
                    Cancel
                  </button>
                </span>
              )}
            </div>
          );
        })}
      </div>
      {p.next ? (
        <span className="row">
          <button type="button" className="st-btn primary" disabled={busy} onClick={doNext} data-online-checklist-done>
            Done
          </button>
          <button type="button" className="st-btn ghost" disabled={busy} onClick={() => setWhy(p.next!.id)} data-online-checklist-cant>
            Can’t do this one
          </button>
        </span>
      ) : (
        <span className="d" style={{ fontSize: 14, color: 'var(--s-ink)' }} data-online-checklist-all-done>
          {p.problem ? `All marked. ${leaders} know what can’t be done.` : 'All done. Thank you.'}
        </span>
      )}
    </div>
  );
}

/**
 * Who is ready (Serving today, for leaders and admins): each person's checklists at this service,
 * "5 of 7", "Ready", "A problem" with why, or "Not started · due 8:45". A checklist never holds a
 * service up.
 */
export function WhoIsReady({ church, event, rows, teams }: { church: MyChurch; event: OnlineEvent; rows: { place: Place; name: string; position: string; joined?: boolean }[]; teams: Team[] }) {
  const [open, setOpen] = useState<string | null>(null);
  const [data, setData] = useState<{ lists: OnlineChecklist[]; marks: Mark[]; groups: Group[] } | null>(null);
  const load = useCallback(async () => {
    try {
      const [l, m, g] = await Promise.all([
        loadLists(church.churchId),
        loadMarks([event.id]),
        church.role !== 'member' ? loadGroups(church.churchId).catch(() => [] as Group[]) : Promise.resolve([] as Group[]),
      ]);
      setData({ lists: l, marks: m, groups: g });
    } catch {
      setData({ lists: [], marks: [], groups: [] });
    }
  }, [church.churchId, church.role, event.id]);
  useEffect(() => {
    void load();
    const again = setInterval(() => void load(), 60_000);
    return () => clearInterval(again);
  }, [load]);
  if (!data || !data.lists.length) return null;
  const entries = rows.flatMap((r) => {
    if (!r.place.memberId) return [];
    const inGroup = (gid: string) => {
      const g = data.groups.find((x) => x.id === gid);
      return !!g && groupPeople(g, teams).has(r.place.memberId!);
    };
    return myLists(data.lists, [r.place], [event], r.place.memberId, inGroup).map(({ list }) => ({ row: r, list, p: progressOf(list, data.marks, event.id, r.place.memberId!) }));
  });
  if (!entries.length) return null;
  return (
    <section className="ck-col" data-online-who-is-ready>
      <b style={{ fontSize: 16 }}>Who is ready</b>
      <div className="ck-list">
        {entries.map(({ row, list, p }) => (
          <div key={`${row.place.id}|${list.id}`}>
            <div className={`ck-ready ${p.state === 'problem' ? 'problem' : ''}`} style={{ cursor: 'default' }} data-online-ready={`${row.position} · ${row.name}`}>
              <span>
                <span className="t">
                  {row.position} · {row.name}
                </span>
                <span className="d">
                  {list.name} · <span data-online-ready-line>{readinessLine(p, dueAt(event, list))}</span>
                </span>
                <span className="ck-meter" aria-hidden="true">
                  <i style={{ width: `${p.total ? Math.round((p.done / p.total) * 100) : 0}%` }} />
                </span>
              </span>
              <span className="ck-row" style={{ justifyContent: 'flex-end' }}>
                <span className={`ck-pill ${p.state === 'ready' ? 'accent' : p.state === 'problem' ? 'warn' : ''}`} data-online-ready-pill>
                  {readinessPill(p)}
                </span>
                {row.joined === false && (
                  <button
                    type="button"
                    className="st-btn ghost"
                    aria-expanded={open === `${row.place.id}|${list.id}`}
                    onClick={() => setOpen(open === `${row.place.id}|${list.id}` ? null : `${row.place.id}|${list.id}`)}
                    data-online-tick-for={row.name}
                  >
                    {open === `${row.place.id}|${list.id}` ? 'Done' : 'Tick for them'}
                  </button>
                )}
              </span>
            </div>
            {open === `${row.place.id}|${list.id}` && (
              <div style={{ padding: '0 12px 12px' }}>
                <MyList list={list} event={event} position={row.position} me={row.name} memberId={row.place.memberId!} marks={data.marks} leaders="The leaders" forThem onChanged={() => void load()} />
              </div>
            )}
          </div>
        ))}
      </div>
      <span className="on-hint">A checklist never holds the service up.</span>
    </section>
  );
}
