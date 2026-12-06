import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { toast } from 'sonner';
import { Empty, Loading, Problem } from '@/components/states';
import { Avatar } from '@/components/people/CodePad';
import { people as loadMembers, type Member, type MyChurch } from '@/lib/online/api';
import { colourFor } from '@/lib/online/invites';
import { MessageBoard } from './Messages';
import { ChecklistsPanel } from './Checklists';
import { Planning } from './Planning';
import { householdsOfTeam } from '@/lib/online/planning';
import { ordinal } from '@/lib/online/planWords';
import { leavingWords } from '@/lib/online/groupWords';
import { notify, swaps as loadSwaps, withdrawSwap } from '@/lib/online/messages';
import { emailWords, swapOpensBy, swapWords, type Swap } from '@/lib/online/messageWords';
import {
  addEvent,
  addPosition,
  addTeam,
  addToTeam,
  answerPlace,
  awayDays,
  events as loadEvents,
  markNotNeeded,
  places as loadPlaces,
  putInPlace,
  removePlace,
  removePosition,
  removeTeam,
  renameTeam,
  runsTeam,
  sendRequests,
  servingElsewhere,
  setHolds,
  setLeader,
  setTeamRules,
  takeOffTeam,
  teams as loadTeams,
  type Team,
} from '@/lib/online/teams';
import {
  STARTER_TEAMS,
  awayFor,
  awayWords,
  dueToAsk,
  fillOpenPlaces,
  filled,
  monthName,
  monthOf,
  placeWords,
  placesAt,
  shortDay,
  dayOf,
  timeOf,
  toSend,
  whyNot,
  type AwayDay,
  type OnlineEvent,
  type Place,
  type Plan,
} from '@/lib/online/schedule';

const say = (e: unknown) => toast.error((e as Error).message);
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const list = (names: string[]) => (names.length <= 1 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`);

/** Serving teams (approved mock-up docs/design/serving-teams.html, screen 1) */
export function TeamsPage({ church }: { church: MyChurch }) {
  const [all, setAll] = useState<Team[] | null>(null);
  const [open, setOpen] = useState<Record<string, string>>({});
  const [problem, setProblem] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const isAdmin = church.role !== 'member';

  const load = useCallback(async () => {
    try {
      const t = await loadTeams(church.churchId);
      setAll(t);
      setProblem(null);
      // The next service's open places, for the teams this person runs
      const now = new Date();
      const ev = await loadEvents(church.churchId, now, new Date(now.getTime() + 56 * 86_400_000));
      const next = ev[0];
      const mine = t.filter((x) => runsTeam(church, x));
      if (!next || !mine.length) return setOpen({});
      const pl = await loadPlaces({ eventIds: [next.id] });
      const out: Record<string, string> = {};
      for (const team of mine) {
        if (!team.positions.length) continue;
        const gaps = team.positions.filter((p) => !pl.some((x) => x.teamId === team.id && x.positionId === p.id && filled(x))).length;
        out[team.id] = gaps ? `${plural(gaps, 'place')} open ${shortDay(dayOf(next.startsAt))}` : `All filled ${shortDay(dayOf(next.startsAt))}`;
      }
      setOpen(out);
    } catch (e) {
      setProblem((e as Error).message);
    }
  }, [church]);
  useEffect(() => {
    void load();
  }, [load]);

  if (problem) return <Problem title="The teams didn’t load" text={problem} action={{ label: 'Try again', onClick: () => void load() }} />;
  if (!all) return <Loading label="Opening the teams" rows={3} />;
  const mineFirst = [...all].sort((a, b) => Number(b.people.some((p) => p.memberId === church.memberId)) - Number(a.people.some((p) => p.memberId === church.memberId)));
  return (
    <>
      <div className="on-head">
        <span>
          <h1 className="on-h">Serving teams</h1>
          <p className="on-sub">
            {isAdmin
              ? 'Each team has its own leaders. They schedule and look after their team only; you see every team.'
              : 'The teams at your church. Open yours to see who serves when.'}
          </p>
        </span>
        {isAdmin && !adding && (
          <button type="button" className="st-btn primary" onClick={() => setAdding(true)} data-online-add-team>
            Add a team
          </button>
        )}
      </div>
      {adding && <AddTeam church={church} taken={all.map((t) => t.name)} onDone={(id) => (setAdding(false), id ? void load() : undefined)} />}
      {all.length === 0 ? (
        <Empty
          title="No teams yet"
          text={isAdmin ? 'Add your first team: Media, Choir and band, Ushers, or any team your church has.' : 'When your church adds its teams, yours shows here.'}
          actions={isAdmin && !adding ? [{ label: 'Add a team', onClick: () => setAdding(true) }] : []}
        />
      ) : (
        <div className="on-teams" data-online-teams>
          {mineFirst.map((t) => {
            const leaders = t.people.filter((p) => p.isLeader).map((p) => p.name);
            const seen = t.people.length > 0 || runsTeam(church, t);
            return (
              <Link key={t.id} to={`/online/teams/${t.id}`} className="on-team" data-online-team={t.name}>
                <h2>{t.name}</h2>
                <span className="d">
                  {[
                    leaders.length ? `${leaders.length > 1 ? 'Leaders' : 'Leader'}: ${list(leaders)}` : seen ? 'No leader yet' : null,
                    seen ? plural(t.people.length, 'person', 'people') : null,
                    t.positions.map((p) => p.name).join(', ') || 'No positions yet',
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </span>
                <span className="foot">
                  <span className="on-faces" aria-hidden="true">
                    {t.people.slice(0, 5).map((p) => (
                      <Avatar key={p.memberId} person={{ name: p.name, colour: colourFor(p.name) }} size={32} />
                    ))}
                  </span>
                  {open[t.id] && <span className={`st-pill ${open[t.id].startsWith('All filled') ? '' : 'warn'}`}>{open[t.id]}</span>}
                </span>
              </Link>
            );
          })}
        </div>
      )}
      <div className="st-note">
        <span>
          Leaders are the team’s admins: they add people and positions, and plan who serves when. An admin makes someone a leader; a team can have several. Being on a team doesn’t change what someone can do at the booth.
        </span>
      </div>
    </>
  );
}

function AddTeam({ church, taken, onDone }: { church: MyChurch; taken: string[]; onDone: (id?: string) => void }) {
  const [name, setName] = useState('');
  const [positions, setPositions] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const starters = STARTER_TEAMS.filter((s) => !taken.some((t) => t.toLowerCase() === s.name.toLowerCase()));
  const clash = taken.some((t) => t.toLowerCase() === name.trim().toLowerCase());
  const add = async () => {
    setBusy(true);
    try {
      const id = await addTeam(church.churchId, name, positions);
      toast.success(`${name.trim()} is added. Now add its people and leaders.`);
      onDone(id);
    } catch (e) {
      say(e);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="on-card" data-online-new-team>
      <b>Add a team</b>
      <span className="on-hint">Start from one of these, or type any team your church has.</span>
      <div className="on-chips">
        {starters.map((s) => (
          <button
            key={s.name}
            type="button"
            className="on-chip"
            aria-pressed={name === s.name}
            onClick={() => (setName(s.name), setPositions(s.positions))}
            data-online-starter={s.name}
          >
            {s.name}
          </button>
        ))}
      </div>
      <label className="on-field">
        The team’s name
        <input className="st-input" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} data-online-team-name />
      </label>
      {clash && <p className="on-problem">There’s already a team called {name.trim()}.</p>}
      <span className="on-hint">{positions.length ? `Positions: ${positions.join(', ')}. You can change them after.` : 'You add its positions next: Camera 1, Doors, Keys …'}</span>
      <span style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <button type="button" className="st-btn primary" disabled={!name.trim() || clash || busy} onClick={() => void add()} data-online-team-add>
          Add {name.trim() || 'the team'}
        </button>
        <button type="button" className="st-btn ghost" onClick={() => onDone()}>
          Cancel
        </button>
      </span>
    </div>
  );
}

/** One team: who serves when (screen 2), and its people, positions and rules */
export function TeamPage({ church }: { church: MyChurch }) {
  const { id = '' } = useParams();
  const [params, setParams] = useSearchParams();
  const asked = params.get('show');
  const show = asked === 'people' ? 'people' : asked === 'messages' ? 'messages' : asked === 'planning' ? 'planning' : asked === 'checklists' ? 'checklists' : 'schedule';
  const [team, setTeam] = useState<Team | null | undefined>(undefined);
  const [problem, setProblem] = useState<string | null>(null);
  const load = useCallback(async () => {
    try {
      setTeam((await loadTeams(church.churchId)).find((t) => t.id === id) ?? null);
      setProblem(null);
    } catch (e) {
      setProblem((e as Error).message);
    }
  }, [church.churchId, id]);
  useEffect(() => {
    void load();
  }, [load]);

  if (problem) return <Problem title="The team didn’t load" text={problem} action={{ label: 'Try again', onClick: () => void load() }} />;
  if (team === undefined) return <Loading label="Opening the team" rows={3} />;
  if (team === null) return <Problem title="That team isn’t here" text="It may have been removed. Open Teams to see your church’s teams." action={{ label: 'Open Teams', onClick: () => history.back() }} />;
  const runs = runsTeam(church, team);
  const leaders = team.people.filter((p) => p.isLeader).map((p) => p.name);
  return (
    <>
      <div className="on-head">
        <span>
          <Link to="/online/teams" className="st-btn link">
            ‹ Teams
          </Link>
          <h1 className="on-h" data-online-team-title>
            {team.name}
          </h1>
          <p className="on-sub">
            {leaders.length ? `${leaders.length > 1 ? 'Leaders' : 'Leader'}: ${list(leaders)}` : 'No leader yet'} · {plural(team.people.length, 'person', 'people')}
          </p>
        </span>
        <span className="st-seg on-seg" role="group" aria-label="Show">
          <button type="button" aria-pressed={show === 'schedule'} onClick={() => setParams({})} data-online-show="schedule">
            Who serves when
          </button>
          {runs && (
            <button type="button" aria-pressed={show === 'planning'} onClick={() => setParams({ show: 'planning' })} data-online-show="planning">
              Planning a month
            </button>
          )}
          <button type="button" aria-pressed={show === 'messages'} onClick={() => setParams({ show: 'messages' })} data-online-show="messages">
            Messages
          </button>
          <button type="button" aria-pressed={show === 'checklists'} onClick={() => setParams({ show: 'checklists' })} data-online-show="checklists">
            Checklists
          </button>
          <button type="button" aria-pressed={show === 'people'} onClick={() => setParams({ show: 'people' })} data-online-show="people">
            People and positions
          </button>
        </span>
      </div>
      {show === 'schedule' ? (
        <Schedule church={church} team={team} runs={runs} />
      ) : show === 'planning' && runs ? (
        <Planning church={church} team={team} />
      ) : show === 'messages' ? (
        <MessageBoard church={church} teamId={team.id} />
      ) : show === 'checklists' ? (
        <ChecklistsPanel church={church} owner={{ kind: 'team', team }} runs={runs} />
      ) : (
        <TeamPeople church={church} team={team} runs={runs} onChanged={() => void load()} />
      )}
    </>
  );
}

// ---- Who serves when

function Schedule({ church, team, runs }: { church: MyChurch; team: Team; runs: boolean }) {
  const [params, setParams] = useSearchParams();
  const month = params.get('month') ?? monthOf(new Date());
  const [data, setData] = useState<{ events: OnlineEvent[]; places: Place[]; away: AwayDay[]; elsewhere: Plan['elsewhere']; households: NonNullable<Plan['households']>; swaps: Swap[] } | null>(null);
  const [waiting, setWaiting] = useState<Set<string>>(new Set());
  const [problem, setProblem] = useState<string | null>(null);
  const [chosen, setChosen] = useState<{ eventId: string; positionId: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [adding, setAdding] = useState(false);
  const names = useMemo(() => Object.fromEntries(team.people.map((p) => [p.memberId, p.name])), [team.people]);

  const load = useCallback(async () => {
    try {
      const [y, m] = month.split('-').map(Number);
      const from = new Date(y, m - 1, 1);
      const until = new Date(y, m, 1);
      const ev = await loadEvents(church.churchId, from, until);
      const ids = ev.map((e) => e.id);
      const [pl, aw, el, hh, sw] = await Promise.all([
        loadPlaces({ teamId: team.id, eventIds: ids }),
        runs ? awayDays(team.people.map((p) => p.memberId)) : Promise.resolve([] as AwayDay[]),
        runs ? servingElsewhere(team.id, from, until) : Promise.resolve([] as Plan['elsewhere']),
        runs ? householdsOfTeam(team.id, from, until).catch(() => [] as NonNullable<Plan['households']>) : Promise.resolve([] as NonNullable<Plan['households']>),
        loadSwaps(church.churchId, [team.id]),
      ]);
      setData({ events: ev, places: pl, away: aw, elsewhere: el, households: hh, swaps: sw.filter((x) => pl.some((p) => p.id === x.placeId)) });
      setProblem(null);
    } catch (e) {
      setProblem((e as Error).message);
    }
  }, [church.churchId, month, team.id, team.people, runs]);
  useEffect(() => {
    void load();
  }, [load]);

  const plan: Plan | null = data ? { team: { id: team.id, mostAMonth: team.mostAMonth }, positions: team.positions, events: data.events, people: team.people, places: data.places, away: data.away, elsewhere: data.elsewhere, households: data.households } : null;
  const step = (n: number) => {
    const [y, m] = month.split('-').map(Number);
    const d = new Date(y, m - 1 + n, 1);
    setChosen(null);
    setParams({ month: monthOf(d) });
  };
  const sending = data ? toSend(data.places) : [];
  const due = data ? dueToAsk(data.places, data.events, team.askWeeksAhead) : [];

  const fill = async () => {
    if (!plan) return;
    const picks = fillOpenPlaces(plan);
    if (!picks.length) return toast.message('Nobody more to suggest: everyone who could is away, busy, or at their most this month.');
    setBusy(true);
    try {
      for (const p of picks) await putInPlace(team.id, p.eventId, p.positionId, p.memberId, p.placeId);
      toast.success(`${plural(picks.length, 'place')} filled, still to ask. Check them, then Send.`);
      await load();
    } catch (e) {
      say(e);
    } finally {
      setBusy(false);
    }
  };
  const send = async () => {
    setBusy(true);
    try {
      const ids = sending.map((p) => p.id);
      const n = await sendRequests(team.id, ids);
      const emailed = await notify('requests', ids);
      toast.success(`${plural(n, 'person', 'people')} asked. ${emailWords(emailed, names)}`);
      await load();
    } catch (e) {
      say(e);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className="on-head" style={{ alignItems: 'center' }}>
        <span className="on-month">
          <button type="button" className="st-btn on-iconbtn" onClick={() => step(-1)} aria-label="The month before">
            <ChevronLeft />
          </button>
          <b data-online-month>{monthName(month)}</b>
          <button type="button" className="st-btn on-iconbtn" onClick={() => step(1)} aria-label="The month after">
            <ChevronRight />
          </button>
        </span>
        {runs && (
          <span style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" className="st-btn soft" disabled={busy || !plan || !team.positions.length} onClick={() => void fill()} data-online-fill>
              Fill the open places
            </button>
            <button type="button" className="st-btn primary" disabled={busy || !sending.length} onClick={() => void send()} data-online-send-requests>
              {sending.length ? `Send ${plural(sending.length, 'request')}` : 'Nothing to send'}
            </button>
          </span>
        )}
      </div>
      <p className="on-sub" style={{ marginTop: -10 }}>
        {runs
          ? 'Every service and event this month. People are asked when you press Send; nobody is told before.'
          : 'Who serves at each service this month, once the leaders have asked.'}
        {runs && due.length > 0 && ` ${plural(due.length, 'place')} should be asked by now: your team asks ${team.askWeeksAhead} weeks ahead.`}
      </p>
      {runs && data && <Swaps team={team} data={data} names={names} hidden={waiting} onWait={(id) => setWaiting(new Set([...waiting, id]))} onFind={(swap) => {
        const place = data.places.find((p) => p.id === swap.placeId);
        void withdrawSwap(swap.id).then(() => {
          if (place) setChosen({ eventId: place.eventId, positionId: place.positionId });
          void load();
        }, say);
      }} />}
      {problem ? (
        <Problem title="Who serves when didn’t load" text={problem} action={{ label: 'Try again', onClick: () => void load() }} />
      ) : !data || !plan ? (
        <Loading label="Opening who serves when" rows={4} />
      ) : !team.positions.length ? (
        <Empty title="This team has no positions yet" text={runs ? 'Add its positions first: Camera 1, Doors, Keys …' : 'Its leaders add them.'} />
      ) : !data.events.length ? (
        <Empty
          title={`No services in ${monthName(month)}`}
          text={church.role !== 'member' ? 'Services come from the booth by themselves. Add another service or event here.' : 'Services come from the booth by themselves; an admin can add others.'}
          actions={church.role !== 'member' && !adding ? [{ label: 'Add a service or event', onClick: () => setAdding(true) }] : []}
        />
      ) : (
        <div className="on-sched" data-online-schedule>
          <table>
            <thead>
              <tr>
                <th scope="col">Position</th>
                {data.events.map((e) => (
                  <th key={e.id} scope="col">
                    <b>{shortDay(dayOf(e.startsAt))}</b>
                    {e.title} {timeOf(e.startsAt)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {team.positions.map((pos) => (
                <tr key={pos.id}>
                  <th scope="row">{pos.name}</th>
                  {data.events.map((e) => {
                    const here = placesAt(plan, e.id, pos.id);
                    const shown = here.filter((p) => p.memberId && p.status !== 'no');
                    const empty = here.find((p) => p.notNeeded) ?? here.find((p) => p.status === 'no') ?? null;
                    const cells = shown.length ? shown : [empty];
                    const isChosen = chosen?.eventId === e.id && chosen.positionId === pos.id;
                    return (
                      <td key={e.id}>
                        <span className="on-place">
                          {cells.map((p, i) => {
                            const w = placeWords(p, names);
                            const away = p?.memberId && runs ? awayFor(plan.away, p.memberId, team.id, e.startsAt) : null;
                            const inner = (
                              <>
                                {w.name && <Avatar person={{ name: w.name, colour: colourFor(w.name) }} size={28} />}
                                <span>
                                  {w.name ?? w.state}
                                  {w.name && (
                                    <small className={w.tone === 'ok' ? 'on-ok' : undefined}>
                                      {w.state}
                                      {away && ` · away ${awayWords(away).when}`}
                                      {p && data.swaps.some((x) => x.placeId === p.id && x.state === 'open') && ' · looking for a swap'}
                                    </small>
                                  )}
                                </span>
                              </>
                            );
                            const cls = `on-cell ${w.tone === 'open' ? 'open' : w.tone === 'none' ? 'none' : ''}`;
                            return runs ? (
                              <button
                                key={p?.id ?? i}
                                type="button"
                                className={cls}
                                aria-pressed={isChosen}
                                aria-label={`${pos.name}, ${shortDay(dayOf(e.startsAt))}: ${w.name ? `${w.name}, ${w.state}` : w.state}. Change`}
                                onClick={() => setChosen(isChosen ? null : { eventId: e.id, positionId: pos.id })}
                                data-online-cell={`${pos.name}|${dayOf(e.startsAt)}`}
                              >
                                {inner}
                              </button>
                            ) : (
                              <span key={p?.id ?? i} className={cls} data-online-cell={`${pos.name}|${dayOf(e.startsAt)}`}>
                                {inner}
                              </span>
                            );
                          })}
                        </span>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {runs && plan && chosen && <PlacePicker team={team} plan={plan} chosen={chosen} names={names} onChanged={() => void load()} onClose={() => setChosen(null)} />}
      {church.role !== 'member' && data && data.events.length > 0 && !adding && (
        <button type="button" className="st-btn ghost" style={{ justifySelf: 'start' }} onClick={() => setAdding(true)} data-online-add-event>
          Add a service or event
        </button>
      )}
      {adding && <AddEvent church={church} month={month} onDone={(added) => (setAdding(false), added ? void load() : undefined)} />}
      {runs && (
        <div className="on-pair">
          <div className="on-card">
            <span className="t">Fill the open places</span>
            <span className="d">Suggests people who serve in that position, aren’t away or resting, aren’t on another team at that time, haven’t reached their most this month, and aren’t kept apart from their household then. You check before anything is sent.</span>
          </div>
          <div className="on-card">
            <span className="t">Rules for this team</span>
            <span className="d">
              At most {team.mostAMonth === 1 ? 'once' : team.mostAMonth === 2 ? 'twice' : `${team.mostAMonth} times`} a month each · ask {plural(team.askWeeksAhead, 'week')} ahead
              {team.planDay ? ` · plan on the ${ordinal(team.planDay)}` : ''}
            </span>
            <Link to={`/online/teams/${team.id}?show=people`} className="st-btn" style={{ textDecoration: 'none' }}>
              Change
            </Link>
          </div>
        </div>
      )}
    </>
  );
}

/** Who goes in a place: everyone on the team, with why someone may not be right */
/** Swaps on the team (screen 7): asked for, and taken. Nothing is taken off without the leader knowing. */
function Swaps({ team, data, names, hidden, onWait, onFind }: { team: Team; data: { events: OnlineEvent[]; places: Place[]; swaps: Swap[] }; names: Record<string, string>; hidden: Set<string>; onWait: (id: string) => void; onFind: (s: Swap) => void }) {
  const today = dayOf(new Date());
  const open = data.swaps.filter((x) => x.state === 'open' && !hidden.has(x.id));
  const taken = data.swaps.filter((x) => x.state === 'taken' && x.decidedAt && Date.now() - new Date(x.decidedAt).getTime() < 14 * 86_400_000);
  if (!open.length && !taken.length) return null;
  return (
    <div className="on-lines" data-online-swaps>
      {open.map((x) => {
        const place = data.places.find((p) => p.id === x.placeId);
        const event = place && data.events.find((e) => e.id === place.eventId);
        const by = event ? swapOpensBy(event) : today;
        return (
          <div key={x.id} className="on-line" data-online-swap-open={names[x.askedBy] ?? ''}>
            <span>
              <span className="t">{swapWords(x, names, place, event, team.positions)}</span>
              <span className="d">
                {x.offeredTo ? `Asked ${names[x.offeredTo] ?? 'someone'}. ` : 'Asked everyone in that position. '}
                {by <= today ? 'Nobody has taken it yet: the place is yours to fill.' : `If nobody takes it by ${shortDay(by)}, the place opens for you. Nothing is taken off without you knowing.`}
              </span>
            </span>
            <span style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <button type="button" className="st-btn" onClick={() => onFind(x)} data-online-find-now>
                Find someone now
              </button>
              {by > today && (
                <button type="button" className="st-btn ghost" onClick={() => onWait(x.id)}>
                  Wait for the swap
                </button>
              )}
            </span>
          </div>
        );
      })}
      {taken.map((x) => {
        const place = data.places.find((p) => p.id === x.placeId);
        const event = place && data.events.find((e) => e.id === place.eventId);
        return (
          <div key={x.id} className="on-line" data-online-swap-taken>
            <span>
              <span className="t">{swapWords(x, names, place, event, team.positions)}</span>
              <span className="d">Who serves when changed by itself. {x.takenBy ? names[x.takenBy] ?? 'They' : 'They'} said they’ll be there.</span>
            </span>
            <span className="st-pill accent">Swapped</span>
          </div>
        );
      })}
    </div>
  );
}

function PlacePicker({ team, plan, chosen, names, onChanged, onClose }: { team: Team; plan: Plan; chosen: { eventId: string; positionId: string }; names: Record<string, string>; onChanged: () => void; onClose: () => void }) {
  const event = plan.events.find((e) => e.id === chosen.eventId)!;
  const pos = team.positions.find((p) => p.id === chosen.positionId)!;
  const here = placesAt(plan, event.id, pos.id);
  const notNeeded = here.some((p) => p.notNeeded);
  const inPlace = here.filter((p) => p.memberId && p.status !== 'no');
  const open = here.find((p) => !p.memberId && !p.notNeeded) ?? here.find((p) => p.status === 'no');
  const act = (f: () => Promise<unknown>, done?: string) => () =>
    void f().then(
      () => (done && toast.success(done), onChanged()),
      say,
    );
  const people = [...team.people]
    .map((p) => ({ p, why: whyNot(plan, p, event, pos.id) }))
    .sort((a, b) => a.why.never.length - b.why.never.length || a.why.maybe.length - b.why.maybe.length || a.p.name.localeCompare(b.p.name));
  return (
    <div className="on-card" data-online-picker>
      <span className="on-head" style={{ alignItems: 'center' }}>
        <b>
          {pos.name} · {shortDay(dayOf(event.startsAt))} · {event.title} {timeOf(event.startsAt)}
        </b>
        <button type="button" className="st-btn ghost" onClick={onClose}>
          Done
        </button>
      </span>
      {inPlace.map((p) => (
        <div key={p.id} className="on-pick">
          <Avatar person={{ name: names[p.memberId!] ?? '?', colour: colourFor(names[p.memberId!] ?? '?') }} size={36} />
          <span>
            <span className="t">{names[p.memberId!]}</span>
            <span className="d">
              {placeWords(p, names).state}
              {team.people.find((x) => x.memberId === p.memberId)?.status === 'added' ? ' · no phone: you answer for them' : ''}
            </span>
          </span>
          <span className="acts" style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {team.people.find((x) => x.memberId === p.memberId)?.status === 'added' && p.status !== 'draft' && (
              <>
                <button type="button" className="st-btn soft" disabled={p.status === 'yes'} onClick={act(() => answerPlace(p.id, true), `You answered for ${names[p.memberId!]}: coming.`)} data-online-answer-for={names[p.memberId!]}>
                  Coming
                </button>
                <button type="button" className="st-btn ghost" onClick={act(() => answerPlace(p.id, false), `You answered for ${names[p.memberId!]}: can’t. The place is open.`)}>
                  Can’t
                </button>
              </>
            )}
            <button type="button" className="st-btn ghost" onClick={act(() => removePlace(p.id), `${names[p.memberId!]} is taken off. The place is open.`)} data-online-take-off={names[p.memberId!]}>
              Take off
            </button>
          </span>
        </div>
      ))}
      <span className="on-hint">{inPlace.length ? 'Add someone else as well, or choose who instead:' : 'Who serves here? They’re asked when you press Send.'}</span>
      {people
        .filter(({ p }) => !inPlace.some((x) => x.memberId === p.memberId))
        .map(({ p, why }) => {
          const blocked = why.never.length > 0;
          const words = [...why.never, ...why.maybe].join(' · ') || (p.positions.includes(pos.id) ? `Serves on ${pos.name}` : '');
          return (
            <div key={p.memberId} className="on-pick" data-online-pick={p.name}>
              <Avatar person={{ name: p.name, colour: colourFor(p.name) }} size={36} />
              <span>
                <span className="t">{p.name}</span>
                <span className="d">{words}</span>
              </span>
              <button
                type="button"
                className={`st-btn ${blocked || why.maybe.length ? 'ghost' : 'soft'}`}
                disabled={blocked}
                onClick={act(() => putInPlace(team.id, event.id, pos.id, p.memberId, inPlace.length ? undefined : open?.id), `${p.name} is in, still to ask.`)}
              >
                {blocked ? 'Can’t be asked' : inPlace.length ? `Add ${p.name}` : `Choose ${p.name}`}
              </button>
            </div>
          );
        })}
      <span style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        {notNeeded ? (
          <button type="button" className="st-btn" onClick={act(() => markNotNeeded(team.id, event.id, pos.id, false))}>
            It’s needed after all
          </button>
        ) : (
          !inPlace.length && (
            <button type="button" className="st-btn ghost" onClick={act(() => markNotNeeded(team.id, event.id, pos.id, true), `${pos.name} isn’t needed at ${event.title}.`)} data-online-not-needed>
              Not needed this time
            </button>
          )
        )}
      </span>
    </div>
  );
}

function AddEvent({ church, month, onDone }: { church: MyChurch; month: string; onDone: (added: boolean) => void }) {
  const [title, setTitle] = useState('');
  const [day, setDay] = useState(`${month}-${month === monthOf(new Date()) ? dayOf(new Date()).slice(8) : '01'}`);
  const [time, setTime] = useState('19:00');
  const [kind, setKind] = useState('');
  const save = () => {
    const [y, m, d] = day.split('-').map(Number);
    const [h, mi] = time.split(':').map(Number);
    void addEvent(church.churchId, title, kind.trim() || null, new Date(y, m - 1, d, h, mi)).then(() => (toast.success(`${title.trim()} is added.`), onDone(true)), say);
  };
  return (
    <div className="on-card" data-online-new-event>
      <b>Add a service or event</b>
      <span className="on-hint">Services from the booth come by themselves. Add others here: midweek, a conference, carols, a wedding.</span>
      <div className="on-two">
        <label className="on-field">
          What
          <input className="st-input" value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} placeholder="Carols by candlelight" data-online-event-title />
        </label>
        <label className="on-field">
          Type (optional)
          <input className="st-input" value={kind} maxLength={40} onChange={(e) => setKind(e.target.value)} placeholder="Special service" />
        </label>
        <label className="on-field">
          Day
          <input className="st-input" type="date" value={day} onChange={(e) => setDay(e.target.value)} data-online-event-day />
        </label>
        <label className="on-field">
          Starts
          <input className="st-input" type="time" value={time} onChange={(e) => setTime(e.target.value)} data-online-event-time />
        </label>
      </div>
      <span style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <button type="button" className="st-btn primary" disabled={!title.trim() || !day || !time} onClick={save} data-online-event-add>
          Add {title.trim() || 'it'}
        </button>
        <button type="button" className="st-btn ghost" onClick={() => onDone(false)}>
          Cancel
        </button>
      </span>
    </div>
  );
}

// ---- People and positions

function TeamPeople({ church, team, runs, onChanged }: { church: MyChurch; team: Team; runs: boolean; onChanged: () => void }) {
  const navigate = useNavigate();
  const isAdmin = church.role !== 'member';
  const [members, setMembers] = useState<Member[] | null>(null);
  const [adding, setAdding] = useState('');
  const [position, setPosition] = useState('');
  const [sure, setSure] = useState<string | null>(null);
  const [name, setName] = useState(team.name);
  const [most, setMost] = useState(team.mostAMonth);
  const [ahead, setAhead] = useState(team.askWeeksAhead);
  const [planDay, setPlanDay] = useState<number | null>(team.planDay);
  useEffect(() => {
    if (runs) loadMembers(church.churchId).then(setMembers, () => setMembers([]));
  }, [church.churchId, runs]);
  const act = (f: () => Promise<unknown>, done?: string) =>
    void f().then(
      () => (done && toast.success(done), onChanged()),
      say,
    );
  const notOn = (members ?? []).filter((m) => ['joined', 'invited', 'added'].includes(m.status) && !team.people.some((p) => p.memberId === m.id));

  return (
    <>
      <div className="on-list" data-online-team-people>
        {team.people.length === 0 && (
          <div className="on-person">
            <span />
            <span className="d">No one on {team.name} yet.{runs ? ' Add people below.' : ''}</span>
          </div>
        )}
        {team.people.map((p) => (
          <div key={p.memberId} data-online-team-person={p.name}>
            <div className="on-person">
              <Avatar person={{ name: p.name, colour: colourFor(p.name) }} size={40} />
              <span>
                <span className="t">{p.name}</span>
                <span className="d">
                  {[p.isLeader ? 'Leader' : null, p.positions.map((id) => team.positions.find((x) => x.id === id)?.name).filter(Boolean).join(', ') || 'No position yet', p.status === 'added' ? 'no phone' : p.status === 'invited' ? 'not joined yet' : null, leavingWords(p)]
                    .filter(Boolean)
                    .join(' · ')}
                </span>
              </span>
              <span className="acts">
                {p.status === 'added' && runs && (
                  <button type="button" className="st-btn ghost" onClick={() => navigate(`/online/away?for=${p.memberId}`)} data-online-away-for={p.name}>
                    Away days
                  </button>
                )}
                {isAdmin && !p.leavingAfter && (
                  <Link className="st-btn ghost" style={{ textDecoration: 'none' }} to={`/online/groups?person=${p.memberId}&from=${team.id}`} data-online-move-from-team={p.name}>
                    Move
                  </Link>
                )}
                {isAdmin && (
                  <button type="button" className="st-btn ghost" onClick={() => act(() => setLeader(team.id, p.memberId, !p.isLeader), p.isLeader ? `${p.name} isn’t a leader now.` : `${p.name} leads ${team.name}.`)} data-online-leader={p.name}>
                    {p.isLeader ? 'Not a leader' : 'Make leader'}
                  </button>
                )}
                {runs && (isAdmin || !p.isLeader) && p.memberId !== church.memberId && (
                  sure === p.memberId ? (
                    <>
                      <button type="button" className="st-btn" onClick={() => (setSure(null), act(() => takeOffTeam(team.id, p.memberId), `${p.name} is off ${team.name}. Their places still to come are open; what they served stays with them.`))} data-online-take-off-team-yes>
                        Take {p.name} off
                      </button>
                      <button type="button" className="st-btn ghost" onClick={() => setSure(null)}>
                        Keep
                      </button>
                    </>
                  ) : (
                    <button type="button" className="st-btn ghost" onClick={() => setSure(p.memberId)} data-online-take-off-team={p.name}>
                      Take off
                    </button>
                  )
                )}
              </span>
            </div>
            {runs && team.positions.length > 0 && (
              <div className="on-more" style={{ background: 'none', paddingTop: 0 }}>
                <span className="on-chips" role="group" aria-label={`${p.name}’s positions`}>
                  {team.positions.map((pos) => {
                    const holds = p.positions.includes(pos.id);
                    return (
                      <button key={pos.id} type="button" className="on-chip" aria-pressed={holds} onClick={() => act(() => setHolds(team.id, p.memberId, pos.id, !holds))} data-online-holds={`${p.name}|${pos.name}`}>
                        {holds ? '✓ ' : ''}
                        {pos.name}
                      </button>
                    );
                  })}
                </span>
              </div>
            )}
          </div>
        ))}
      </div>
      {runs && (
        <div className="on-pair">
          <div className="on-side">
            <div className="on-card">
              <b>Add people to {team.name}</b>
              {members === null ? (
                <span className="on-hint">Loading the church’s people…</span>
              ) : notOn.length === 0 ? (
                <span className="on-hint">Everyone in the church is on {team.name}. Invite more people in People.</span>
              ) : (
                <>
                  <label className="on-field">
                    Who
                    <select className="st-input" value={adding} onChange={(e) => setAdding(e.target.value)} data-online-add-to-team-who>
                      <option value="">Choose someone</option>
                      {notOn.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.name}
                          {m.status === 'invited' ? ' (not joined yet)' : m.status === 'added' ? ' (no phone)' : ''}
                        </option>
                      ))}
                    </select>
                  </label>
                  <button
                    type="button"
                    className="st-btn primary"
                    disabled={!adding}
                    onClick={() => {
                      const who = notOn.find((m) => m.id === adding);
                      setAdding('');
                      act(() => addToTeam(team.id, adding), `${who?.name} is on ${team.name}. Choose their positions.`);
                    }}
                    data-online-add-to-team
                  >
                    Add to {team.name}
                  </button>
                </>
              )}
            </div>
            <div className="on-card">
              <b>Positions</b>
              <span className="on-chips">
                {team.positions.map((pos) => (
                  <span key={pos.id} className="on-chip" style={{ cursor: 'default' }}>
                    {pos.name}
                    <button type="button" className="st-btn ghost" style={{ minHeight: 28, padding: '0 6px' }} aria-label={`Remove ${pos.name}`} onClick={() => act(() => removePosition(pos.id), `${pos.name} is removed, with its places.`)}>
                      ×
                    </button>
                  </span>
                ))}
              </span>
              <span style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <input className="st-input" value={position} maxLength={60} onChange={(e) => setPosition(e.target.value)} placeholder="Camera 2" aria-label="A new position" style={{ flex: '1 1 160px' }} data-online-position-name />
                <button type="button" className="st-btn" disabled={!position.trim()} onClick={() => (setPosition(''), act(() => addPosition(team.id, position, team.positions.length)))} data-online-position-add>
                  Add position
                </button>
              </span>
            </div>
          </div>
          <div className="on-side">
            <div className="on-card" data-online-rules>
              <b>Rules for {team.name}</b>
              <div className="on-two">
                <label className="on-field">
                  At most, each person serves
                  <select className="st-input" value={most} onChange={(e) => setMost(Number(e.target.value))} data-online-rule-most>
                    {[1, 2, 3, 4, 5, 6, 8].map((n) => (
                      <option key={n} value={n}>
                        {n === 1 ? 'Once a month' : n === 2 ? 'Twice a month' : `${n} times a month`}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="on-field">
                  Ask people
                  <select className="st-input" value={ahead} onChange={(e) => setAhead(Number(e.target.value))} data-online-rule-ahead>
                    {[1, 2, 3, 4, 6, 8].map((n) => (
                      <option key={n} value={n}>
                        {plural(n, 'week')} ahead
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <label className="on-field">
                Plan the next month on
                <select className="st-input" value={planDay ?? ''} onChange={(e) => setPlanDay(e.target.value ? Number(e.target.value) : null)} data-online-rule-plan-day>
                  <option value="">No set day</option>
                  {Array.from({ length: 28 }, (_, i) => i + 1).map((n) => (
                    <option key={n} value={n}>
                      The {ordinal(n)} of each month
                    </option>
                  ))}
                </select>
              </label>
              <span className="on-hint">Someone who chose a lower most is asked only that often. A week before the plan day, everyone’s phone asks them to check their away days for the next month.</span>
              <button type="button" className="st-btn" disabled={most === team.mostAMonth && ahead === team.askWeeksAhead && planDay === team.planDay} onClick={() => act(() => setTeamRules(team.id, most, ahead, planDay), 'The team’s rules are saved.')} data-online-rules-save>
                Save the rules
              </button>
            </div>
            <div className="on-card">
              <b>The team’s name</b>
              <span style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <input className="st-input" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} aria-label="The team’s name" style={{ flex: '1 1 160px' }} />
                <button type="button" className="st-btn" disabled={!name.trim() || name.trim() === team.name} onClick={() => act(() => renameTeam(team.id, name), 'The team’s name is changed.')}>
                  Rename
                </button>
              </span>
              {isAdmin &&
                (sure === 'team' ? (
                  <span style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <button type="button" className="st-btn" onClick={() => void removeTeam(team.id).then(() => (toast.success(`${team.name} is removed.`), navigate('/online/teams')), say)} data-online-remove-team-yes>
                      Remove {team.name} and its schedule
                    </button>
                    <button type="button" className="st-btn ghost" onClick={() => setSure(null)}>
                      Keep it
                    </button>
                  </span>
                ) : (
                  <button type="button" className="st-btn ghost" style={{ justifySelf: 'start' }} onClick={() => setSure('team')} data-online-remove-team>
                    Remove this team
                  </button>
                ))}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
