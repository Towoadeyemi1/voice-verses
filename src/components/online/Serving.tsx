import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { toast } from 'sonner';
import { Loading, Problem } from '@/components/states';
import { canInvite, type MyChurch } from '@/lib/online/api';
import { askForSwap, swaps as loadSwaps, takeSwap, unreadCount, withdrawSwap } from '@/lib/online/messages';
import { emailWords, plural, swapOpensBy, swapsICanTake, whoCanSwap, type Swap } from '@/lib/online/messageWords';
import { checkMonth, monthAsks, monthChecks, restUntil } from '@/lib/online/planning';
import { onTheDay } from '@/lib/online/todayWords';
import { MyChecklists } from './Checklists';
import { addMonths, dayMonth, monthHeading, monthsToCheck, ordinal, restingWords } from '@/lib/online/planWords';
import {
  addAwayDay,
  answerPlace,
  awayDays,
  checkIn,
  events as loadEvents,
  myMost,
  names as loadNames,
  places as loadPlaces,
  removeAwayDay,
  runsTeam,
  setMyMost,
  teams as loadTeams,
  type Team,
} from '@/lib/online/teams';
import {
  awayClashes,
  awayDaysInMonth,
  awayWords,
  dayOf,
  longDay,
  monthName,
  monthOf,
  shortDay,
  timeOf,
  type AwayDay,
  type DayPart,
  type OnlineEvent,
  type Place,
  type Repeat,
} from '@/lib/online/schedule';

const say = (e: unknown) => toast.error((e as Error).message);
const firstName = (name: string) => name.replace(/^(pastor|brother|sister|bro\.?|sis\.?|mama|papa|deacon|elder|dr\.?|mr\.?|mrs\.?|ms\.?)\s+/i, '').split(/\s+/)[0] || name;

interface Mine {
  events: OnlineEvent[];
  places: Place[];
  /** Every place of their teams they may see (sent ones; a leader's plans too), for swaps */
  teamPlaces: Place[];
  swaps: Swap[];
  unread: number;
  teams: Team[];
  names: Record<string, string>;
  away: AwayDay[];
  /** Months this person has checked their away days for (YYYY-MM), and months their teams asked about */
  checked: string[];
  asks: { teamId: string; month: string }[];
}

async function loadMine(church: MyChurch, memberId: string): Promise<Mine> {
  const now = new Date();
  const [t, ev, nm, aw, sw, unread] = await Promise.all([
    loadTeams(church.churchId),
    loadEvents(church.churchId, new Date(now.getTime() - 35 * 86_400_000), new Date(now.getTime() + 120 * 86_400_000)),
    loadNames(church.churchId),
    awayDays([memberId]),
    loadSwaps(church.churchId).catch(() => [] as Swap[]),
    unreadCount(memberId).catch(() => 0),
  ]);
  const months = [0, 1, 2, 3].map((n) => addMonths(monthOf(now), n));
  const theirs = t.filter((x) => x.people.some((p) => p.memberId === memberId));
  const [all, ch, asks] = await Promise.all([
    loadPlaces({ eventIds: ev.map((e) => e.id) }),
    monthChecks([memberId], months).catch(() => new Map<string, string[]>()),
    monthAsks(theirs.map((x) => x.id), months).catch(() => []),
  ]);
  return { teams: t, events: ev, names: nm, away: aw, places: all.filter((p) => p.memberId === memberId), teamPlaces: all, swaps: sw, unread, checked: ch.get(memberId) ?? [], asks };
}

const addDays = (day: string, n: number) => {
  const d = new Date(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1, Number(day.slice(8, 10)) + n);
  return dayOf(d);
};

/** The months this person should check now, each with the team that asks first */
function checksDue(mine: Mine, memberId: string): { month: string; team: Team }[] {
  const theirs = mine.teams.filter((t) => t.people.some((p) => p.memberId === memberId));
  const months = monthsToCheck(
    theirs.map((t) => ({ planDay: t.planDay, askedMonths: mine.asks.filter((a) => a.teamId === t.id).map((a) => a.month) })),
    mine.checked,
  );
  return months.map((month) => ({
    month,
    team: theirs.find((t) => mine.asks.some((a) => a.teamId === t.id && a.month === month)) ?? theirs.find((t) => t.planDay != null) ?? theirs[0],
  })).filter((x) => !!x.team);
}

/**
 * Serving (approved mock-up docs/design/serving-teams.html, screen 3): what someone is asked to
 * serve, with I'll be there and I can't, their next places, and their away days. The first page
 * on the phone.
 */
export function ServingPage({ church }: { church: MyChurch }) {
  const [mine, setMine] = useState<Mine | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [params, setParams] = useSearchParams();
  const [cantFirst, setCantFirst] = useState<string | null>(null);
  const [swapping, setSwapping] = useState<string | null>(null);
  const load = useCallback(async () => {
    try {
      setMine(await loadMine(church, church.memberId));
      setProblem(null);
    } catch (e) {
      setProblem((e as Error).message);
    }
  }, [church]);
  useEffect(() => {
    void load();
  }, [load]);

  const now = Date.now();
  const ev = (id: string) => mine?.events.find((e) => e.id === id);
  const pos = (p: Place) => mine?.teams.find((t) => t.id === p.teamId)?.positions.find((x) => x.id === p.positionId)?.name ?? 'Serving';
  const team = (p: Place) => mine?.teams.find((t) => t.id === p.teamId);
  const upcoming = (mine?.places ?? [])
    .filter((p) => {
      const e = ev(p.eventId);
      return e && new Date(e.startsAt).getTime() > now - 3 * 3_600_000;
    })
    .sort((a, b) => ev(a.eventId)!.startsAt.localeCompare(ev(b.eventId)!.startsAt));
  const asked = upcoming.filter((p) => p.status === 'asked');
  // On the day: I'm here (D57)
  const arriving = upcoming.filter((p) => p.status === 'yes' && !p.checkedInAt && onTheDay(ev(p.eventId)!, now));
  const rest = upcoming.filter((p) => p.status !== 'asked' && !arriving.includes(p));
  const awaySoon = (mine?.away ?? []).filter((a) => (a.repeat !== 'none' ? !a.repeatUntil || a.repeatUntil >= dayOf(new Date()) : a.endsOn >= dayOf(new Date())));
  const runsAny = !!mine?.teams.some((t) => runsTeam(church, t));
  const myPositions = (mine?.teams ?? []).flatMap((t) => (t.people.find((p) => p.memberId === church.memberId)?.positions ?? []).map((positionId) => ({ teamId: t.id, positionId })));
  const canTake = mine ? swapsICanTake(mine.swaps, mine.teamPlaces, myPositions, church.memberId).filter((x) => {
    const p = mine.teamPlaces.find((y) => y.id === x.placeId);
    const e = p && ev(p.eventId);
    // A stand-in is wanted on the day, even once the service has started
    return e && (x.kind === 'stand_in' ? onTheDay(e, now) : new Date(e.startsAt).getTime() > now);
  }) : [];
  const myOpenSwap = (p: Place) => mine?.swaps.find((x) => x.placeId === p.id && x.state === 'open' && x.askedBy === church.memberId);
  const toCheck = mine ? checksDue(mine, church.memberId) : [];

  // The buttons in an email: "I'll be there" answers at once; "I can't" opens the card to say why
  const answerParam = params.get('answer');
  const comingParam = params.get('coming');
  const looked = useRef<string | null>(null);
  useEffect(() => {
    if (!mine || !answerParam) return;
    const p = mine.places.find((x) => x.id === answerParam);
    // Asked since this page loaded: look again once before saying it isn't theirs
    if (!p && looked.current !== answerParam) {
      looked.current = answerParam;
      return void load();
    }
    setParams({}, { replace: true });
    if (!p) return void toast.error('That place isn’t yours any more. Your leader may have asked someone else.');
    if (p.status !== 'asked') return void toast.message(p.status === 'yes' ? 'You already said you’ll be there.' : 'You already said you can’t. You can change it below.');
    if (comingParam === 'yes') void answerPlace(p.id, true).then(() => (toast.success('Thank you. Your leader sees you’re coming.'), load()), say);
    else setCantFirst(p.id);
  }, [mine, answerParam, comingParam, setParams, load]);
  // "Check January" in an email opens the away days at that month
  const navigate = useNavigate();
  const checkParam = params.get('check');
  useEffect(() => {
    if (checkParam && /^\d{4}-\d{2}$/.test(checkParam)) navigate(`/online/away?check=${checkParam}`, { replace: true });
  }, [checkParam, navigate]);
  const swapParam = params.get('swap');
  useEffect(() => {
    if (!mine || !swapParam) return;
    if (!mine.swaps.some((x) => x.id === swapParam) && looked.current !== swapParam) {
      looked.current = swapParam;
      return void load();
    }
    document.querySelector(`[data-online-swap-card="${swapParam}"]`)?.scrollIntoView({ block: 'center' });
  }, [mine, swapParam, load]);

  return (
    <div className="on-narrow" data-online-home>
      <span>
        <h1 className="on-big">Serving</h1>
        <p className="on-sub">You’re in {church.name}.</p>
      </span>
      {problem ? (
        <Problem title="Your serving didn’t load" text={problem} action={{ label: 'Try again', onClick: () => void load() }} />
      ) : !mine ? (
        <Loading label="Opening when you serve" rows={3} />
      ) : (
        <>
          {canTake.map((x) => {
            const p = mine.teamPlaces.find((y) => y.id === x.placeId)!;
            const e = ev(p.eventId)!;
            const asker = mine.names[x.askedBy] ?? 'Someone';
            if (x.kind === 'stand_in') {
              const missing = x.forMember ? mine.names[x.forMember] ?? 'Someone' : 'Someone';
              return (
                <div key={x.id} className="on-ask" data-online-swap-card={x.id} data-online-stand-in-card aria-current={swapParam === x.id ? 'true' : undefined}>
                  <span className="who">{firstName(asker)} asks for a stand-in</span>
                  <span className="on-big">Can you stand in on {pos(p)} now?</span>
                  <span className="d" style={{ fontSize: 14, color: 'var(--s-ink-2)' }}>
                    {firstName(missing)} isn’t here yet · {e.title} · {timeOf(e.startsAt)}
                  </span>
                  <span className="row">
                    <button
                      type="button"
                      className="st-btn primary"
                      onClick={() => void takeSwap(x.id).then(() => (toast.success(`Thank you. You’re on ${pos(p)}, and checked in. ${firstName(asker)} is told.`), load()), say)}
                      data-online-take-swap
                    >
                      I’ll stand in
                    </button>
                  </span>
                </div>
              );
            }
            return (
              <div key={x.id} className="on-ask" data-online-swap-card={x.id} aria-current={swapParam === x.id ? 'true' : undefined}>
                <span className="who">{firstName(asker)} asks for a swap</span>
                <span className="on-big">
                  Can you take {pos(p)} on {longDay(dayOf(e.startsAt))}?
                </span>
                <span className="d" style={{ fontSize: 14, color: 'var(--s-ink-2)' }}>
                  {e.title} · {timeOf(e.startsAt)} · {team(p)?.name ?? 'Your team'}
                  {x.note ? ` · “${x.note}”` : ''}
                </span>
                <span className="row">
                  <button
                    type="button"
                    className="st-btn primary"
                    onClick={() => void takeSwap(x.id).then(() => (toast.success(`Thank you. You’re on ${pos(p)} on ${shortDay(dayOf(e.startsAt))}, and ${firstName(asker)} and the leader are told.`), load()), say)}
                    data-online-take-swap
                  >
                    I’ll take it
                  </button>
                </span>
              </div>
            );
          })}
          {arriving.map((p) => {
            const e = ev(p.eventId)!;
            return (
              <div key={p.id} className="on-ask" data-online-here-card={pos(p)}>
                <span className="who">
                  Today · {e.title} · {timeOf(e.startsAt)}
                </span>
                <span className="on-big">Here for {pos(p)}?</span>
                <span className="d" style={{ fontSize: 14, color: 'var(--s-ink-2)' }}>
                  Tell {team(p)?.name ?? 'your team'}’s leaders you’ve arrived, so nobody looks for a stand-in.
                </span>
                <span className="row">
                  <button type="button" className="st-btn primary" onClick={() => void checkIn(p.id).then(() => (toast.success('Thank you. Your leaders see you’re here.'), load()), say)} data-online-check-in>
                    I’m here
                  </button>
                </span>
              </div>
            );
          })}
          <MyChecklists church={church} events={mine.events} places={mine.places} teams={mine.teams} names={mine.names} />
          {asked.map((p) => (
            <Ask key={p.id} place={p} event={ev(p.eventId)!} position={pos(p)} team={team(p)} asker={p.askedBy ? mine.names[p.askedBy] : undefined} startCant={cantFirst === p.id} onDone={() => void load()} />
          ))}
          {toCheck.map(({ month, team: t }) => (
            <div key={month} className="on-ask" data-online-check-card={month}>
              <span className="who">
                {t.name}
                {t.planDay ? ` plans ${monthHeading(month)} on the ${ordinal(t.planDay)}` : ` is planning ${monthHeading(month)}`}
              </span>
              <span className="on-big">Are you away any day in {monthHeading(month)}?</span>
              <span className="d" style={{ fontSize: 14, color: 'var(--s-ink-2)' }}>
                Add the days you’re away, so you’re not asked then. Nobody sees why, unless you share it.
              </span>
              <span className="row">
                <Link to={`/online/away?check=${month}`} className="st-btn primary" style={{ textDecoration: 'none' }} data-online-check-add>
                  Add away days
                </Link>
                <button
                  type="button"
                  className="st-btn"
                  onClick={() => void checkMonth(church.memberId, month).then(() => (toast.success(`Thank you. Your leaders see you’ve checked ${monthHeading(month)}.`), load()), say)}
                  data-online-check-none
                >
                  I’m not away in {monthHeading(month)}
                </button>
              </span>
            </div>
          ))}
          {asked.length === 0 && canTake.length === 0 && toCheck.length === 0 && arriving.length === 0 && (
            <div className="on-card">
              <span className="t">Nothing to answer</span>
              <span className="d">When a leader asks you to serve, it shows here with I’ll be there and I can’t.</span>
            </div>
          )}
          {rest.length > 0 && (
            <div className="on-lines" data-online-my-places>
              {rest.map((p) => {
                const e = ev(p.eventId)!;
                return (
                  <div key={p.id} className="on-line">
                    <span>
                      <span className="t">
                        {shortDay(dayOf(e.startsAt))} · {pos(p)}
                      </span>
                      <span className="d">
                        {p.status === 'yes' && p.checkedInAt
                          ? `${e.title} · ${timeOf(e.startsAt)} · here since ${timeOf(p.checkedInAt)}`
                          : p.status === 'yes'
                          ? `${e.title} · ${timeOf(e.startsAt)} · you said you’ll be there`
                          : `You said you can’t${p.note ? `: ${p.note}` : ''}. ${team(p)?.name ?? 'Your team'}’s leaders see the place is open.`}
                      </span>
                    </span>
                    {p.status === 'yes' && p.checkedInAt ? (
                      <span style={{ display: 'flex', gap: 6, flexWrap: 'wrap', justifyContent: 'flex-end', alignItems: 'center' }}>
                        <span className="st-pill accent" data-online-checked-in>
                          ✓ Here
                        </span>
                        <button type="button" className="st-btn ghost" onClick={() => void checkIn(p.id, false).then(load, say)} aria-label="I’m not here yet: take it back" data-online-check-out>
                          Take it back
                        </button>
                      </span>
                    ) : p.status === 'yes' ? (
                      myOpenSwap(p) ? (
                        <span style={{ display: 'flex', gap: 6, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                          <span className="st-pill">Looking for a swap</span>
                          <button type="button" className="st-btn ghost" onClick={() => void withdrawSwap(myOpenSwap(p)!.id).then(() => (toast.success('You’re keeping the place'), load()), say)} data-online-withdraw-swap>
                            I’ll keep it
                          </button>
                        </span>
                      ) : (
                        <span style={{ display: 'flex', gap: 6, flexWrap: 'wrap', justifyContent: 'flex-end', alignItems: 'center' }}>
                          <span className="st-pill accent">✓ Coming</span>
                          {new Date(e.startsAt).getTime() > now && (
                            <button type="button" className="st-btn ghost" aria-expanded={swapping === p.id} onClick={() => setSwapping(swapping === p.id ? null : p.id)} data-online-find-swap>
                              Find a swap
                            </button>
                          )}
                        </span>
                      )
                    ) : (
                      <ChangeAnswer place={p} onDone={() => void load()} />
                    )}
                    {swapping === p.id && (
                      <SwapAsk
                        place={p}
                        event={e}
                        position={pos(p)}
                        team={team(p)}
                        teamPlaces={mine.teamPlaces}
                        names={mine.names}
                        onDone={(asked) => (setSwapping(null), asked ? void load() : undefined)}
                      />
                    )}
                  </div>
                );
              })}
            </div>
          )}
          {mine.unread > 0 && (
            <div className="on-card" data-online-new-messages>
              <span className="t">{plural(mine.unread, 'new message')}</span>
              <span className="d">From your teams’ leaders, and replies.</span>
              <Link className="st-btn soft" to="/online/messages" style={{ justifySelf: 'start', textDecoration: 'none' }}>
                Read {mine.unread === 1 ? 'it' : 'them'}
              </Link>
            </div>
          )}
          <div className="on-lines">
            <div className="on-line">
              <span>
                <span className="t">Away</span>
                <span className="d" data-online-away-summary>
                  {awaySoon.length ? awaySoon.map((a) => awayWords(a).when).join(', ') : 'No away days. Add the days you can’t serve, so you’re not asked.'}
                </span>
              </span>
              <Link to="/online/away" className="st-btn" style={{ textDecoration: 'none' }} data-online-open-away>
                Add
              </Link>
            </div>
          </div>
          {(runsAny || church.role !== 'member') && (
            <div className="on-card">
              <span className="t">Your teams</span>
              <span className="d">Plan who serves when, add people and positions, and send requests.</span>
              <Link className="st-btn soft" to="/online/teams" style={{ justifySelf: 'start', textDecoration: 'none' }} data-online-open-teams>
                Open Teams
              </Link>
            </div>
          )}
          {canInvite(church) && (
            <div className="on-card">
              <span className="t">People</span>
              <span className="d">Invite the people who serve, let in those who asked, and share the church’s join link.</span>
              <Link className="st-btn soft" to="/online/people" style={{ justifySelf: 'start', textDecoration: 'none' }}>
                Open People
              </Link>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function Ask({ place, event, position, team, asker, startCant, onDone }: { place: Place; event: OnlineEvent; position: string; team?: Team; asker?: string; startCant?: boolean; onDone: () => void }) {
  const [cant, setCant] = useState(!!startCant);
  useEffect(() => {
    if (startCant) setCant(true);
  }, [startCant]);
  const [why, setWhy] = useState('');
  const who = asker ? firstName(asker) : `${team?.name ?? 'Your team'}’s leader`;
  const answer = (coming: boolean) =>
    void answerPlace(place.id, coming, coming ? undefined : why).then(
      () => (toast.success(coming ? `Thank you. ${who} sees you’re coming.` : `${who} sees you can’t, and asks someone else.`), onDone()),
      say,
    );
  return (
    <div className="on-ask" data-online-ask-card={`${position}|${dayOf(event.startsAt)}`}>
      <span className="who">{asker ? `${asker} asks` : `${team?.name ?? 'Your team'} asks`}</span>
      <span className="on-big">
        {position} on {longDay(dayOf(event.startsAt))}
      </span>
      <span className="d" style={{ fontSize: 14, color: 'var(--s-ink-2)' }}>
        {event.title} · {timeOf(event.startsAt)}
        {team ? ` · ${team.name}` : ''}
      </span>
      {cant ? (
        <>
          <label className="on-field">
            Why (optional)
            <input className="st-input" value={why} maxLength={200} onChange={(e) => setWhy(e.target.value)} placeholder="Family visit" data-online-cant-why />
          </label>
          <span className="row">
            <button type="button" className="st-btn primary" onClick={() => answer(false)} data-online-cant-send>
              Tell {who} I can’t
            </button>
            <button type="button" className="st-btn ghost" onClick={() => setCant(false)}>
              Back
            </button>
          </span>
        </>
      ) : (
        <span className="row">
          <button type="button" className="st-btn primary" onClick={() => answer(true)} data-online-coming>
            I’ll be there
          </button>
          <button type="button" className="st-btn" onClick={() => setCant(true)} data-online-cant>
            I can’t
          </button>
        </span>
      )}
    </div>
  );
}

/** Ask for a swap: anyone who serves in that position, or one of them (screen 3) */
function SwapAsk({ place, event, position, team, teamPlaces, names, onDone }: { place: Place; event: OnlineEvent; position: string; team?: Team; teamPlaces: Place[]; names: Record<string, string>; onDone: (asked: boolean) => void }) {
  const can = team ? whoCanSwap(place, team.people, teamPlaces) : [];
  const [to, setTo] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const ask = async () => {
    setBusy(true);
    try {
      const r = await askForSwap(place.id, to || null, note);
      toast.success(`Asked ${to ? names[to] ?? 'them' : `everyone on ${position}`}. ${emailWords(r.emailed, names)} You stay on it until someone takes it.`);
      onDone(true);
    } catch (e) {
      say(e);
      setBusy(false);
    }
  };
  return (
    <div className="on-swap" style={{ gridColumn: '1 / -1' }} data-online-swap-form>
      <b>
        Find a swap for {position} on {shortDay(dayOf(event.startsAt))}
      </b>
      {can.length === 0 ? (
        <span className="on-hint">Nobody else serves on {position} and is free then. Tell your leader you can’t instead.</span>
      ) : (
        <>
          <label className="on-field">
            Ask
            <select className="st-input" value={to} onChange={(e) => setTo(e.target.value)} data-online-swap-to>
              <option value="">Anyone on {position} ({can.length})</option>
              {can.map((p) => (
                <option key={p.memberId} value={p.memberId}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
          <label className="on-field">
            Why (optional, they see it)
            <input className="st-input" value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} placeholder="Family visit" data-online-swap-note />
          </label>
          <span className="on-hint">
            You stay on it until someone takes it. If nobody does by {shortDay(swapOpensBy(event))}, your leader finds someone.
          </span>
        </>
      )}
      <span className="row">
        {can.length > 0 && (
          <button type="button" className="st-btn primary" disabled={busy} onClick={() => void ask()} data-online-swap-ask>
            Ask for a swap
          </button>
        )}
        <button type="button" className="st-btn ghost" onClick={() => onDone(false)}>
          Cancel
        </button>
      </span>
    </div>
  );
}

/** Changed your mind after "I can't": the place may still be open */
function ChangeAnswer({ place, onDone }: { place: Place; onDone: () => void }) {
  return (
    <button type="button" className="st-btn ghost" onClick={() => void answerPlace(place.id, true).then(() => (toast.success('You’re back in that place.'), onDone()), say)}>
      I can now
    </button>
  );
}

// ---- When I can serve (screen 6)

type Kind = 'days' | 'part' | 'repeats' | 'while';
const PARTS: { id: Exclude<DayPart, 'all_day'>; label: string }[] = [
  { id: 'morning', label: 'Morning' },
  { id: 'afternoon', label: 'Afternoon' },
  { id: 'evening', label: 'Evening' },
];
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const NTH = ['first', 'second', 'third', 'fourth', 'fifth'];
const toDay = (s: string) => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d, 12);
};

export function AwayPage({ church }: { church: MyChurch }) {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const forId = params.get('for') ?? church.memberId;
  const forSelf = forId === church.memberId;
  const checkParam = params.get('check');
  const [mine, setMine] = useState<Mine | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [month, setMonth] = useState(checkParam && /^\d{4}-\d{2}$/.test(checkParam) ? checkParam : monthOf(new Date()));
  const [restDay, setRestDay] = useState('');
  const [adding, setAdding] = useState(false);
  const [most, setMost] = useState<number | null | undefined>(undefined);
  const [sure, setSure] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setMine(await loadMine(church, forId));
      setMost(await myMost(forId));
      setProblem(null);
    } catch (e) {
      setProblem((e as Error).message);
    }
  }, [church, forId]);
  useEffect(() => {
    void load();
  }, [load]);

  const who = forSelf ? null : (mine?.names[forId] ?? 'them');
  const myTeams = (mine?.teams ?? []).filter((t) => t.people.some((p) => p.memberId === forId));
  const resting = myTeams.flatMap((t) => t.people).find((p) => p.memberId === forId)?.restingUntil ?? null;
  // The month being checked: from the email or the Serving card, or any month a team is asking about now
  const due = mine ? checksDue(mine, forId).map((x) => x.month) : [];
  const checking = checkParam && /^\d{4}-\d{2}$/.test(checkParam) ? checkParam : due[0] ?? null;
  const checkedIt = !!checking && !!mine?.checked.includes(checking);
  const check = (m: string, done: boolean) =>
    void checkMonth(forId, m, done).then(
      () => (toast.success(done ? (forSelf ? `Thank you. Your leaders see you’ve checked ${monthHeading(m)}.` : `${who}’s away days for ${monthHeading(m)} are checked.`) : 'Taken back: it shows as not checked yet.'), load()),
      say,
    );
  const marks = useMemo(() => (mine ? awayDaysInMonth(mine.away, month) : new Map<string, DayPart>()), [mine, month]);
  const serving = useMemo(() => {
    const m = new Map<string, string>();
    for (const p of mine?.places ?? []) {
      if (p.status !== 'yes' && p.status !== 'asked') continue;
      const e = mine?.events.find((x) => x.id === p.eventId);
      if (!e || monthOf(e.startsAt) !== month) continue;
      const pos = mine?.teams.find((t) => t.id === p.teamId)?.positions.find((x) => x.id === p.positionId)?.name ?? 'Serving';
      m.set(dayOf(e.startsAt), pos.replace(/^Camera (\d)$/, 'Cam $1'));
    }
    return m;
  }, [mine, month]);
  const step = (n: number) => {
    const [y, m] = month.split('-').map(Number);
    setMonth(monthOf(new Date(y, m - 1 + n, 1)));
  };

  if (problem) return <Problem title="Away days didn’t load" text={problem} action={{ label: 'Try again', onClick: () => void load() }} />;
  if (!mine) return <Loading label="Opening your away days" rows={3} />;

  const [y, m] = month.split('-').map(Number);
  const first = new Date(y, m - 1, 1);
  const lead = (first.getDay() + 6) % 7; // Monday first
  const days = new Date(y, m, 0).getDate();
  const cells: (string | null)[] = [...Array(lead).fill(null), ...Array.from({ length: days }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`)];

  return (
    <div className="on-narrow" data-online-away>
      <span>
        {!forSelf && (
          <button type="button" className="st-btn link" onClick={() => navigate(-1)}>
            ‹ Back
          </button>
        )}
        <h1 className="on-big">{forSelf ? 'When I can serve' : `When ${who} can serve`}</h1>
        <p className="on-sub">{forSelf ? 'For every team you’re on. You’re never asked on a day you’re away.' : `${who} has no phone: you add their away days for them.`}</p>
      </span>
      {checking && (
        <div className={checkedIt ? 'on-card' : 'on-ask'} data-online-checking={checking}>
          {checkedIt ? (
            <>
              <span className="t">✓ {monthHeading(checking)} is checked</span>
              <span className="d">{forSelf ? 'Your leaders see it. Add more away days any time; you won’t be asked on them.' : `${who}’s leaders see it.`}</span>
              <button type="button" className="st-btn ghost" style={{ justifySelf: 'start' }} onClick={() => check(checking, false)} data-online-uncheck-month>
                Take it back
              </button>
            </>
          ) : (
            <>
              <span className="who">Checking {monthHeading(checking)}</span>
              <span className="on-big">{forSelf ? `Add any day you’re away in ${monthHeading(checking)}, then say you’ve checked.` : `Add ${who}’s away days in ${monthHeading(checking)}, then say they’re checked.`}</span>
              <span className="row">
                <button type="button" className="st-btn primary" onClick={() => check(checking, true)} data-online-check-month>
                  {forSelf ? `I’ve checked ${monthHeading(checking)}` : `${monthHeading(checking)} is checked`}
                </button>
              </span>
            </>
          )}
        </div>
      )}
      <div className="on-card">
        <span className="on-head" style={{ alignItems: 'center' }}>
          <b>{monthName(month)}</b>
          <span className="on-month">
            <button type="button" className="st-btn on-iconbtn" onClick={() => step(-1)} aria-label="The month before">
              <ChevronLeft />
            </button>
            <button type="button" className="st-btn on-iconbtn" onClick={() => step(1)} aria-label="The month after">
              <ChevronRight />
            </button>
          </span>
        </span>
        <div className="on-cal" role="grid" aria-label={`${monthName(month)}: days away and serving`} data-online-calendar>
          {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => (
            <span key={i} className="h" aria-hidden="true">
              {d}
            </span>
          ))}
          {cells.map((day, i) => {
            if (!day) return <span key={i} />;
            const mark = marks.get(day);
            const serve = serving.get(day);
            const sunday = toDay(day).getDay() === 0;
            const cls = serve ? 'serve' : mark === 'all_day' ? 'away' : mark ? 'part' : sunday ? 'sun' : 'x';
            const label = `${longDay(day)}${serve ? `: serving, ${serve}` : mark === 'all_day' ? ': away' : mark ? `: away in the ${mark}` : ''}`;
            return (
              <span key={day} className={`d ${cls}`} aria-label={label} data-online-day={day} data-online-day-mark={serve ? 'serve' : mark ?? ''}>
                {Number(day.slice(8))}
                {(serve || mark) && <small>{serve ?? (mark === 'all_day' ? 'away' : mark === 'evening' ? 'eve' : mark === 'morning' ? 'am' : 'pm')}</small>}
              </span>
            );
          })}
        </div>
        <span className="on-key">
          <span>
            <i style={{ background: 'var(--s-sunken)', boxShadow: 'inset 0 0 0 1.5px var(--s-ink-3)' }} />
            Away
          </span>
          <span>
            <i style={{ background: 'var(--s-accent-soft)', boxShadow: 'inset 0 0 0 2px var(--s-accent)' }} />
            Serving
          </span>
          <span>
            <i style={{ background: 'linear-gradient(180deg, var(--s-fill) 50%, var(--s-fill-2) 50%)' }} />
            Part of the day
          </span>
        </span>
      </div>

      {mine.away.length > 0 && (
        <div className="on-lines" data-online-away-list>
          {mine.away.map((a) => {
            const w = awayWords(a);
            const team = a.teamId ? mine.teams.find((t) => t.id === a.teamId)?.name : null;
            return (
              <div key={a.id} className="on-line" data-online-away-row={w.when}>
                <span>
                  <span className="t">
                    {w.when} · {w.how}
                  </span>
                  <span className="d">
                    {[team ? `${team} only` : 'All teams', a.reason ? `${a.reason} · ${a.shareReason ? 'your leaders see why' : 'only you see why'}` : null].filter(Boolean).join(' · ')}
                  </span>
                </span>
                {sure === a.id ? (
                  <span className="acts" style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    <button type="button" className="st-btn" onClick={() => void removeAwayDay(a.id).then(() => (setSure(null), load()), say)} data-online-away-remove-yes>
                      Remove
                    </button>
                    <button type="button" className="st-btn ghost" onClick={() => setSure(null)}>
                      Keep
                    </button>
                  </span>
                ) : (
                  <button type="button" className="st-btn ghost" onClick={() => setSure(a.id)} aria-label={`Remove ${w.when}`}>
                    Remove
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      {adding ? (
        <AddAway memberId={forId} forSelf={forSelf} teams={myTeams} mine={mine} start={checking && !checkedIt ? `${checking}-01` : undefined} onDone={(saved) => (setAdding(false), saved ? void load() : undefined)} />
      ) : (
        <button type="button" className="st-btn primary on-wide-btn" onClick={() => setAdding(true)} data-online-add-away>
          Add away days
        </button>
      )}

      {forSelf && most !== undefined && (
        <div className="on-lines">
          <div className="on-line">
            <span>
              <label className="t" htmlFor="on-most">
                The most I’ll serve
              </label>
              <span className="d">Leaders never ask you more often than this, on any team.</span>
            </span>
            <select
              id="on-most"
              className="st-input"
              value={most ?? ''}
              onChange={(e) => {
                const v = e.target.value ? Number(e.target.value) : null;
                setMost(v);
                void setMyMost(forId, v).then(() => toast.success('Saved. Your leaders see it when they plan.'), say);
              }}
              data-online-my-most
            >
              <option value="">As my teams need</option>
              <option value="1">Once a month</option>
              <option value="2">Twice a month</option>
              <option value="3">3 times a month</option>
              <option value="4">4 times a month</option>
            </select>
          </div>
        </div>
      )}

      <div className="on-card" data-online-resting>
        {resting ? (
          <>
            <span className="t" data-online-resting-words>
              {restingWords(resting)}
            </span>
            <span className="d">{forSelf ? 'No leader asks you to serve until then. Your places already planned stay as they are.' : `No leader asks ${who} to serve until then.`}</span>
            <button type="button" className="st-btn" style={{ justifySelf: 'start' }} onClick={() => void restUntil(forId, null).then(() => (toast.success(forSelf ? 'Welcome back. Leaders can ask you again.' : `Leaders can ask ${who} again.`), load()), say)} data-online-serve-again>
              {forSelf ? 'Serve again now' : `${who} serves again now`}
            </button>
          </>
        ) : (
          <>
            <span className="t">Rest from serving</span>
            <span className="d">{forSelf ? 'For a while, on every team: a new baby, exams, or simply rest. Leaders see you’re resting and until when, not why.' : `For a while, on every team. Leaders see ${who} is resting and until when.`}</span>
            <span style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'end' }}>
              <label className="on-field" style={{ flex: '1 1 160px' }}>
                Until
                <input className="st-input" type="date" value={restDay} min={addDays(dayOf(new Date()), 1)} max={addDays(dayOf(new Date()), 366)} onChange={(e) => setRestDay(e.target.value)} data-online-rest-until />
              </label>
              <button
                type="button"
                className="st-btn"
                disabled={!restDay}
                onClick={() => void restUntil(forId, restDay).then(() => (toast.success(`${forSelf ? 'You’re resting' : `${who} is resting`} until ${dayMonth(restDay)}. Nobody is asked to serve before then.`), setRestDay(''), load()), say)}
                data-online-rest
              >
                Rest until then
              </button>
            </span>
          </>
        )}
      </div>
    </div>
  );
}

function AddAway({ memberId, forSelf, teams, mine, start, onDone }: { memberId: string; forSelf: boolean; teams: Team[]; mine: Mine; start?: string; onDone: (saved: boolean) => void }) {
  const today = dayOf(new Date());
  const [kind, setKind] = useState<Kind>('days');
  const [from, setFrom] = useState(start && start > today ? start : today);
  const [to, setTo] = useState(start && start > today ? start : today);
  const [part, setPart] = useState<Exclude<DayPart, 'all_day'>>('evening');
  const [repeat, setRepeat] = useState<Exclude<Repeat, 'none'>>('monthly_same_weekday');
  const [repeatPart, setRepeatPart] = useState<DayPart>('all_day');
  const [until, setUntil] = useState('');
  const [teamId, setTeamId] = useState<string | null>(null);
  const [why, setWhy] = useState('');
  const [share, setShare] = useState(false);
  const [busy, setBusy] = useState(false);

  const d = toDay(from);
  const nth = NTH[Math.ceil(d.getDate() / 7) - 1];
  const weekday = WEEKDAYS[d.getDay()];
  const away: AwayDay = {
    id: 'new',
    memberId,
    teamId,
    startsOn: from,
    endsOn: kind === 'days' || kind === 'while' ? (to < from ? from : to) : from,
    part: kind === 'part' ? part : kind === 'repeats' ? repeatPart : 'all_day',
    repeat: kind === 'repeats' ? repeat : 'none',
    repeatUntil: kind === 'repeats' && until ? until : null,
    checkBackOn: kind === 'while' ? (to < from ? from : to) : null,
    shareReason: share,
    reason: why,
  };
  const tooLong = (toDay(away.endsOn).getTime() - toDay(away.startsOn).getTime()) / 86_400_000 > 366;
  const clashes = awayClashes(away, mine.places, mine.events);
  const posName = (p: Place) => mine.teams.find((t) => t.id === p.teamId)?.positions.find((x) => x.id === p.positionId)?.name ?? 'serving';

  const swappable = clashes.filter((c) => c.place.status === 'yes' && new Date(c.event.startsAt).getTime() > Date.now());
  const save = async (swap: boolean) => {
    setBusy(true);
    try {
      await addAwayDay(away);
      let swaps = 0;
      for (const c of clashes) {
        if (swap && swappable.includes(c)) {
          await askForSwap(c.place.id, null, 'Away');
          swaps++;
        } else await answerPlace(c.place.id, false, why.trim() && share ? `Away: ${why.trim()}` : 'Away');
      }
      const days = clashes.map((c) => shortDay(dayOf(c.event.startsAt))).join(' and ');
      toast.success(!clashes.length ? 'Saved. You won’t be asked on those days.' : swaps ? `Saved. Everyone who serves in that position is asked to swap ${days}; you stay on it until someone does.` : `Saved. Your leaders see you can’t serve on ${days}.`);
      onDone(true);
    } catch (e) {
      say(e);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="on-card" data-online-away-form>
      <b>Add away days</b>
      <span className="st-seg on-seg" role="group" aria-label="What kind">
        {(
          [
            ['days', 'Days'],
            ['part', 'Part of a day'],
            ['repeats', 'Repeats'],
            ['while', 'For a while'],
          ] as [Kind, string][]
        ).map(([k, label]) => (
          <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)} data-online-away-kind={k}>
            {label}
          </button>
        ))}
      </span>
      <div className="on-two">
        <label className="on-field">
          {kind === 'repeats' ? 'Starting' : kind === 'part' ? 'Day' : 'From'}
          <input className="st-input" type="date" value={from} min={today} onChange={(e) => (setFrom(e.target.value), to < e.target.value && setTo(e.target.value))} data-online-away-from />
        </label>
        {(kind === 'days' || kind === 'while') && (
          <label className="on-field">
            {kind === 'while' ? 'Until (we check with you then)' : 'To'}
            <input className="st-input" type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} data-online-away-to />
          </label>
        )}
        {kind === 'repeats' && (
          <label className="on-field">
            Until (optional)
            <input className="st-input" type="date" value={until} min={from} onChange={(e) => setUntil(e.target.value)} data-online-away-until />
          </label>
        )}
      </div>
      {kind === 'part' && (
        <span className="st-seg on-seg" role="group" aria-label="Which part of the day">
          {PARTS.map((p) => (
            <button key={p.id} type="button" aria-pressed={part === p.id} onClick={() => setPart(p.id)} data-online-away-part={p.id}>
              {p.label}
            </button>
          ))}
        </span>
      )}
      {kind === 'repeats' && (
        <>
          <div role="radiogroup" aria-label="How it repeats">
            {(
              [
                ['monthly_same_weekday', `The ${nth} ${weekday} of every month`],
                ['every_other_week', `Every other ${weekday}, from ${shortDay(from)}`],
                ['weekly', `Every ${weekday}`],
              ] as [Exclude<Repeat, 'none'>, string][]
            ).map(([r, label]) => (
              <label key={r} className="on-opt">
                <input type="radio" name="on-repeat" checked={repeat === r} onChange={() => setRepeat(r)} data-online-away-repeat={r} />
                <span>
                  <b>{label}</b>
                </span>
              </label>
            ))}
          </div>
          <span className="st-seg on-seg" role="group" aria-label="All day or part">
            {([['all_day', 'All day'], ...PARTS.map((p) => [p.id, `${p.label}s only`])] as [DayPart, string][]).map(([p, label]) => (
              <button key={p} type="button" aria-pressed={repeatPart === p} onClick={() => setRepeatPart(p)} data-online-away-repeat-part={p}>
                {label}
              </button>
            ))}
          </span>
        </>
      )}
      {teams.length > 1 && (
        <label className="on-field">
          For
          <select className="st-input" value={teamId ?? ''} onChange={(e) => setTeamId(e.target.value || null)} data-online-away-team>
            <option value="">All {forSelf ? 'my' : 'their'} teams</option>
            {teams.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name} only
              </option>
            ))}
          </select>
        </label>
      )}
      <label className="on-field">
        Why (optional)
        <input className="st-input" value={why} maxLength={300} onChange={(e) => setWhy(e.target.value)} placeholder="Work rota" data-online-away-why />
      </label>
      {why.trim() && (
        <label className="on-check">
          <button type="button" role="switch" className="st-switch" aria-checked={share} onClick={() => setShare(!share)} aria-label="Let my leaders see why" data-online-away-share />
          Let {forSelf ? 'my' : 'their'} leaders see why
        </label>
      )}
      <span className="on-hint">{share || !why.trim() ? 'Leaders see “Away” on those days.' : 'Leaders see “Away”, not why.'}</span>
      {tooLong && <p className="on-problem">At most a year at a time. Add another after.</p>}
      {clashes.length > 0 && (
        <div className="on-warn" role="status" data-online-away-clash>
          {forSelf ? 'You’re' : 'They’re'} on {clashes.map((c) => `${posName(c.place)} on ${shortDay(dayOf(c.event.startsAt))}`).join(' and ')}. {swappable.length ? `Find a swap, and ${forSelf ? 'you stay' : 'they stay'} on it until someone in the same position takes it; or say ${forSelf ? 'you' : 'they'} can’t, and the leader asks someone else.` : `Saving tells the leader ${forSelf ? 'you' : 'they'} can’t, so they ask someone else.`}
        </div>
      )}
      <span style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        {swappable.length > 0 && (
          <button type="button" className="st-btn primary" disabled={busy || tooLong || !from} onClick={() => void save(true)} data-online-away-save-swap>
            Save, and find a swap for {swappable.map((c) => shortDay(dayOf(c.event.startsAt)).replace(/^\w+ /, '')).join(' and ')}
          </button>
        )}
        <button type="button" className={`st-btn ${swappable.length ? '' : 'primary'}`} disabled={busy || tooLong || !from} onClick={() => void save(false)} data-online-away-save>
          {clashes.length ? `Save, and say ${forSelf ? 'I' : 'they'} can’t on ${clashes.map((c) => shortDay(dayOf(c.event.startsAt)).replace(/^\w+ /, '')).join(' and ')}` : 'Save'}
        </button>
        <button type="button" className="st-btn ghost" onClick={() => onDone(false)}>
          Cancel
        </button>
      </span>
    </div>
  );
}
