import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { toast } from 'sonner';
import { Loading, Problem } from '@/components/states';
import { canInvite, type MyChurch } from '@/lib/online/api';
import {
  addAwayDay,
  answerPlace,
  awayDays,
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
  teams: Team[];
  names: Record<string, string>;
  away: AwayDay[];
}

async function loadMine(church: MyChurch, memberId: string): Promise<Mine> {
  const now = new Date();
  const [t, ev, nm, aw] = await Promise.all([
    loadTeams(church.churchId),
    loadEvents(church.churchId, new Date(now.getTime() - 35 * 86_400_000), new Date(now.getTime() + 120 * 86_400_000)),
    loadNames(church.churchId),
    awayDays([memberId]),
  ]);
  const pl = await loadPlaces({ memberId, eventIds: ev.map((e) => e.id) });
  return { teams: t, events: ev, names: nm, away: aw, places: pl };
}

/**
 * Serving (approved mock-up docs/design/serving-teams.html, screen 3): what someone is asked to
 * serve, with I'll be there and I can't, their next places, and their away days. The first page
 * on the phone.
 */
export function ServingPage({ church }: { church: MyChurch }) {
  const [mine, setMine] = useState<Mine | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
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
  const rest = upcoming.filter((p) => p.status !== 'asked');
  const awaySoon = (mine?.away ?? []).filter((a) => (a.repeat !== 'none' ? !a.repeatUntil || a.repeatUntil >= dayOf(new Date()) : a.endsOn >= dayOf(new Date())));
  const runsAny = !!mine?.teams.some((t) => runsTeam(church, t));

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
          {asked.map((p) => (
            <Ask key={p.id} place={p} event={ev(p.eventId)!} position={pos(p)} team={team(p)} asker={p.askedBy ? mine.names[p.askedBy] : undefined} onDone={() => void load()} />
          ))}
          {asked.length === 0 && (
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
                        {p.status === 'yes'
                          ? `${e.title} · ${timeOf(e.startsAt)} · you said you’ll be there`
                          : `You said you can’t${p.note ? `: ${p.note}` : ''}. ${team(p)?.name ?? 'Your team'}’s leaders see the place is open.`}
                      </span>
                    </span>
                    {p.status === 'yes' ? <span className="st-pill accent">✓ Coming</span> : <ChangeAnswer place={p} onDone={() => void load()} />}
                  </div>
                );
              })}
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

function Ask({ place, event, position, team, asker, onDone }: { place: Place; event: OnlineEvent; position: string; team?: Team; asker?: string; onDone: () => void }) {
  const [cant, setCant] = useState(false);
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
  const [mine, setMine] = useState<Mine | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [month, setMonth] = useState(monthOf(new Date()));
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
        <AddAway memberId={forId} forSelf={forSelf} teams={myTeams} mine={mine} onDone={(saved) => (setAdding(false), saved ? void load() : undefined)} />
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
    </div>
  );
}

function AddAway({ memberId, forSelf, teams, mine, onDone }: { memberId: string; forSelf: boolean; teams: Team[]; mine: Mine; onDone: (saved: boolean) => void }) {
  const today = dayOf(new Date());
  const [kind, setKind] = useState<Kind>('days');
  const [from, setFrom] = useState(today);
  const [to, setTo] = useState(today);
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

  const save = async () => {
    setBusy(true);
    try {
      await addAwayDay(away);
      for (const c of clashes) await answerPlace(c.place.id, false, why.trim() && share ? `Away: ${why.trim()}` : 'Away');
      toast.success(clashes.length ? `Saved. Your leaders see you can’t serve on ${clashes.map((c) => shortDay(dayOf(c.event.startsAt))).join(' and ')}.` : 'Saved. You won’t be asked on those days.');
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
          {forSelf ? 'You’re' : 'They’re'} on {clashes.map((c) => `${posName(c.place)} on ${shortDay(dayOf(c.event.startsAt))}`).join(' and ')}. Saving tells the leader {forSelf ? 'you' : 'they'} can’t, so they ask someone else.
        </div>
      )}
      <span style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <button type="button" className="st-btn primary" disabled={busy || tooLong || !from} onClick={() => void save()} data-online-away-save>
          {clashes.length ? `Save, and say ${forSelf ? 'I' : 'they'} can’t on ${clashes.map((c) => shortDay(dayOf(c.event.startsAt)).replace(/^\w+ /, '')).join(' and ')}` : 'Save'}
        </button>
        <button type="button" className="st-btn ghost" onClick={() => onDone(false)}>
          Cancel
        </button>
      </span>
    </div>
  );
}
