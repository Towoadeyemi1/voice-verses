import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { Empty, Loading, Problem } from '@/components/states';
import type { MyChurch } from '@/lib/online/api';
import { askStandIn, swaps as loadSwaps, withdrawSwap } from '@/lib/online/messages';
import type { Swap } from '@/lib/online/messageWords';
import { boothState } from '@/lib/online/boothSync';
import { loadToday, placeLabel } from '@/lib/online/today';
import { checkIn, runsTeam, type Team } from '@/lib/online/teams';
import { WhoIsReady } from './Checklists';
import { timeOf, type Place } from '@/lib/online/schedule';
import {
  asOfWords,
  hereWords,
  loadToday as keptToday,
  noInternet,
  notHereWords,
  queuedTicks,
  saveToday,
  sendQueued,
  servicesNow,
  tickOffline,
  todayCache,
  TODAY_CHANGED,
  type HereState,
} from '@/lib/online/todayWords';

const say = (e: unknown) => toast.error((e as Error).message);
const firstName = (name: string) => name.replace(/^(pastor|brother|sister|bro\.?|sis\.?|mama|papa|deacon|elder|dr\.?|mr\.?|mrs\.?|ms\.?)\s+/i, '').split(/\s+/)[0] || name;
const initials = (name: string) =>
  name
    .replace(/^(pastor|brother|sister|bro\.?|sis\.?|deacon|elder|dr\.?|mr\.?|mrs\.?|ms\.?)\s+/i, '')
    .split(/\s+/)
    .map((w) => w[0] ?? '')
    .join('')
    .slice(0, 2)
    .toUpperCase();

interface Row {
  place: Place;
  name: string;
  team: string;
  teamId: string;
  position: string;
  /** Has a phone: can be messaged */
  joined: boolean;
  standIn: Swap | null;
  standInBy: string | null;
}
interface Service {
  id: string;
  title: string;
  startsAt: string;
  kind: string | null;
  rows: Row[];
}
interface View {
  services: Service[];
  teams: Team[];
  names: Record<string, string>;
  /** Shown from the booth's kept copy: no internet */
  offline: string | null;
}

/** The booth or a leader's view, live; or the booth's kept copy when there is no internet */
async function loadView(church: MyChurch): Promise<View> {
  const now = Date.now();
  try {
    if (queuedTicks().length) await sendQueued((placeId, here) => checkIn(placeId, here));
    const [t, sw] = await Promise.all([loadToday(church.churchId, now), loadSwaps(church.churchId).catch(() => [] as Swap[])]);
    // Keep it for the booth (the sign-in, the run sheet, and this page without internet)
    if (boothState()?.churchId === church.churchId) saveToday(todayCache(church.churchId, t.events, t.places, t.names, placeLabel(t.teams), now));
    const label = placeLabel(t.teams);
    const mine = t.teams.filter((x) => runsTeam(church, x));
    return {
      names: t.names,
      teams: t.teams,
      offline: null,
      services: t.events.map((e) => ({
        id: e.id,
        title: e.title,
        startsAt: e.startsAt,
        kind: e.kind,
        rows: t.places
          .filter((p) => p.eventId === e.id && p.status !== 'draft' && mine.some((x) => x.id === p.teamId))
          .map((p) => {
            const team = mine.find((x) => x.id === p.teamId)!;
            const person = team.people.find((x) => x.memberId === p.memberId);
            const standIn = sw.find((s) => s.placeId === p.id && s.kind === 'stand_in' && (s.state === 'open' || s.state === 'taken')) ?? null;
            return {
              place: p,
              name: p.memberId ? (t.names[p.memberId] ?? person?.name ?? 'Someone') : 'Nobody yet',
              team: team.name,
              teamId: team.id,
              position: label(p).position,
              joined: !person?.status || person.status === 'joined',
              standIn,
              standInBy: standIn?.state === 'taken' && standIn.forMember ? (t.names[standIn.forMember] ?? null) : null,
            };
          })
          .sort((a, b) => a.team.localeCompare(b.team) || a.position.localeCompare(b.position)),
      })),
    };
  } catch (e) {
    const kept = keptToday();
    if (!kept || kept.churchId !== church.churchId) throw e;
    return {
      names: {},
      teams: [],
      offline: asOfWords(kept),
      services: servicesNow(kept, now).map((s) => ({
        id: s.id,
        title: s.title,
        startsAt: s.startsAt,
        kind: null,
        rows: s.people.map((p) => ({
          place: {
            id: p.placeId,
            eventId: s.id,
            teamId: '',
            positionId: '',
            memberId: p.memberId,
            status: p.status,
            notNeeded: false,
            note: null,
            askedBy: null,
            askedAt: null,
            answeredAt: null,
            checkedInAt: p.checkedInAt,
          },
          name: p.name,
          team: p.team,
          teamId: '',
          position: p.position,
          joined: false,
          standIn: null,
          standInBy: null,
        })),
      })),
    };
  }
}

/**
 * Serving today (approved mock-up docs/design/serving-teams.html, screen 5; D57): who is here, by
 * team. People check in on their phone, or a leader ticks them here; whoever isn't here yet has
 * Message and Ask a stand-in. At the booth it shows the kept copy when the internet is down, and
 * ticks made then go when it is back.
 */
export function TodayPage({ church }: { church: MyChurch }) {
  const [view, setView] = useState<View | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [chosen, setChosen] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setView(await loadView(church));
      setProblem(null);
    } catch (e) {
      setProblem((e as Error).message);
    }
  }, [church]);
  useEffect(() => {
    void load();
    // Every minute, and the moment the internet is back
    const again = setInterval(() => void load(), 60_000);
    const back = () => void load();
    window.addEventListener('online', back);
    return () => (clearInterval(again), window.removeEventListener('online', back));
  }, [load]);
  useEffect(() => {
    if (!view?.offline) return;
    const kept = () => void load();
    window.addEventListener(TODAY_CHANGED, kept);
    return () => window.removeEventListener(TODAY_CHANGED, kept);
  }, [view?.offline, load]);

  const service = view?.services.find((s) => s.id === chosen) ?? view?.services[0] ?? null;

  const tick = async (r: Row, here: boolean) => {
    setBusy(r.place.id);
    try {
      if (view?.offline) {
        tickOffline(r.place.id, here);
        toast.success(here ? `${firstName(r.name)} is here. It goes online when the internet is back.` : `${firstName(r.name)} isn’t ticked.`);
      } else {
        await checkIn(r.place.id, here);
        if (here) toast.success(`${firstName(r.name)} is here`);
      }
      await load();
    } catch (e) {
      if (noInternet(e)) {
        tickOffline(r.place.id, here);
        toast.success(`No internet: ${firstName(r.name)}’s tick goes online when it is back.`);
        await load();
      } else say(e);
    } finally {
      setBusy(null);
    }
  };
  const standIn = async (r: Row) => {
    setBusy(r.place.id);
    try {
      await askStandIn(r.place.id);
      toast.success(`Asked everyone on ${r.position} who is free now. You’ll see who takes it.`);
      await load();
    } catch (e) {
      say(e);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="on-narrow on-today" data-online-today>
      <div className="on-head">
        <span>
          <h1 className="on-big">Serving today</h1>
          <p className="on-sub">Who is here, by team. People check in on their phone when they arrive, or a leader ticks them here.</p>
        </span>
        {service && (
          <span
            className={`st-pill ${service.rows.some((r) => hereWords(r.place, view!.names).state === 'missing') ? 'warn' : 'accent'}`}
            data-online-not-here={notHereWords(service.rows.map((r) => r.place))}
          >
            {notHereWords(service.rows.map((r) => r.place))}
          </span>
        )}
      </div>
      {view?.offline && (
        <div className="on-warn" role="status" data-online-today-offline>
          <span>
            <b>{view.offline}</b> Ticks you make now are kept, and go online when the internet is back.
          </span>
        </div>
      )}
      {problem ? (
        <Problem title="Serving today didn’t load" text={problem} action={{ label: 'Try again', onClick: () => void load() }} />
      ) : !view ? (
        <Loading label="Opening who is serving today" rows={4} />
      ) : !service ? (
        <Empty title="No service today" text="On the day of a service, everyone serving shows here, and you can see who has arrived." />
      ) : (
        <>
          {view.services.length > 1 && (
            <span className="st-seg on-seg" role="group" aria-label="Which service">
              {view.services.map((s) => (
                <button key={s.id} type="button" aria-pressed={s.id === service.id} onClick={() => setChosen(s.id)} data-online-today-service={s.title}>
                  {s.title} · {timeOf(s.startsAt)}
                </button>
              ))}
            </span>
          )}
          <p className="on-sub" style={{ margin: 0 }}>
            <b>{service.title}</b> · {timeOf(service.startsAt)}
          </p>
          {service.rows.length === 0 ? (
            <Empty title="Nobody is serving in your teams" text="When your team’s leaders send requests for this service, the people show here." />
          ) : (
            [...new Set(service.rows.map((r) => r.team))].map((team) => (
              <section key={team} className="on-lines" aria-label={team} data-online-today-team={team}>
                <div className="on-line on-today-team">
                  <span className="t">{team}</span>
                </div>
                {service.rows
                  .filter((r) => r.team === team)
                  .map((r) => (
                    <Here
                      key={r.place.id}
                      row={r}
                      names={view.names}
                      offline={!!view.offline}
                      busy={busy === r.place.id}
                      onTick={(here) => void tick(r, here)}
                      onStandIn={() => void standIn(r)}
                      onStop={() => r.standIn && void withdrawSwap(r.standIn.id).then(load, say)}
                    />
                  ))}
              </section>
            ))
          )}
          {!view.offline && (
            <WhoIsReady key={service.id} church={church} event={{ id: service.id, title: service.title, startsAt: service.startsAt, kind: service.kind }} rows={service.rows} teams={view.teams} />
          )}
          {boothState()?.churchId === church.churchId && (
            <div className="on-card">
              <span className="t">At the booth</span>
              <span className="d">
                Today’s serving people come first on Who is at the booth?, and the run sheet shows who is serving. This computer keeps today’s list, so both work without internet.
              </span>
            </div>
          )}
        </>
      )}
    </div>
  );
}

const TONE: Record<HereState, string> = { here: 'accent', missing: 'warn', open: '' };

function Here({
  row,
  names,
  offline,
  busy,
  onTick,
  onStandIn,
  onStop,
}: {
  row: Row;
  names: Record<string, string>;
  offline: boolean;
  busy: boolean;
  onTick: (here: boolean) => void;
  onStandIn: () => void;
  onStop: () => void;
}) {
  const w = hereWords(row.place, names);
  const asking = row.standIn?.state === 'open';
  const her = firstName(row.name);
  return (
    <div className="on-line on-here" data-online-here={row.name} data-online-here-state={w.state}>
      <span className="on-here-who">
        <i className="on-av" aria-hidden="true">
          {initials(row.name)}
        </i>
        <span>
          <span className="t">
            {row.name} · {row.position}
          </span>
          <span className="d" data-online-here-words>
            {row.standInBy ? `Standing in for ${row.standInBy} · ` : ''}
            {asking ? `Asking for a stand-in · ${w.words}` : w.words}
          </span>
        </span>
      </span>
      <span className="on-here-do">
        <span className={`st-pill ${TONE[w.state]}`}>{w.pill}</span>
        {w.state === 'missing' && (
          <>
            <button type="button" className="st-btn" disabled={busy} onClick={() => onTick(true)} data-online-tick>
              {her} is here
            </button>
            {!offline && row.joined && (
              <Link className="st-btn soft" style={{ textDecoration: 'none' }} to={`/online/messages?team=${row.place.teamId}&to=${row.place.memberId}`} data-online-message-them>
                Message {her}
              </Link>
            )}
            {!offline &&
              (asking ? (
                <button type="button" className="st-btn ghost" disabled={busy} onClick={onStop} data-online-stop-stand-in>
                  Stop asking
                </button>
              ) : (
                <button type="button" className="st-btn ghost" disabled={busy} onClick={onStandIn} data-online-stand-in>
                  Ask a stand-in
                </button>
              ))}
          </>
        )}
        {w.state === 'here' && (
          <button type="button" className="st-btn ghost" disabled={busy} onClick={() => onTick(false)} aria-label={`${row.name} isn’t here: take the tick back`} data-online-untick>
            Not here
          </button>
        )}
      </span>
    </div>
  );
}
