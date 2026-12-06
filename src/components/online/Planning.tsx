import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { toast } from 'sonner';
import { Loading, Problem } from '@/components/states';
import type { MyChurch } from '@/lib/online/api';
import { askToCheck, checkMonth, householdsOfTeam, monthAsks, monthChecks } from '@/lib/online/planning';
import { addMonths, checkedWords, listNames, monthHeading, planHeader, planNotes, planningMonth } from '@/lib/online/planWords';
import { emailWords } from '@/lib/online/messageWords';
import { events as loadEvents, servingElsewhere, type Team } from '@/lib/online/teams';
import type { HouseholdLink, OnlineEvent } from '@/lib/online/schedule';

const say = (e: unknown) => toast.error((e as Error).message);

/**
 * Planning a month (approved mock-up docs/design/serving-teams.html screen 7; D56): who has checked
 * their away days for the month being planned, asking and reminding them, adding for someone
 * without a phone, and what Fill the open places keeps (another team, households, resting).
 */
export function Planning({ church, team }: { church: MyChurch; team: Team }) {
  const [params, setParams] = useSearchParams();
  const month = params.get('plan') ?? planningMonth(team.planDay);
  const [data, setData] = useState<{
    events: OnlineEvent[];
    checked: Set<string>;
    asked: { askedAt: string | null; remindedAt: string | null } | null;
    elsewhere: { memberId: string; eventId: string; teamName: string }[];
    households: HouseholdLink[];
  } | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const [y, m] = month.split('-').map(Number);
      const from = new Date(y, m - 1, 1);
      const until = new Date(y, m, 1);
      const [ev, checks, asks, el, hh] = await Promise.all([
        loadEvents(church.churchId, from, until),
        monthChecks(
          team.people.map((p) => p.memberId),
          [month],
        ),
        monthAsks([team.id], [month]),
        servingElsewhere(team.id, from, until),
        householdsOfTeam(team.id, from, until).catch(() => [] as HouseholdLink[]),
      ]);
      setData({
        events: ev,
        checked: new Set([...checks].filter(([, months]) => months.includes(month)).map(([id]) => id)),
        asked: asks[0] ? { askedAt: asks[0].askedAt, remindedAt: asks[0].remindedAt } : null,
        elsewhere: el,
        households: hh,
      });
      setProblem(null);
    } catch (e) {
      setProblem((e as Error).message);
    }
  }, [church.churchId, month, team.id, team.people]);
  useEffect(() => {
    void load();
  }, [load]);

  const words = useMemo(() => (data ? checkedWords(team.people, data.checked, month, church.memberId) : null), [data, team.people, month, church.memberId]);
  const notes = useMemo(() => (data ? planNotes(team.people, data.events, data.elsewhere, data.households, month) : []), [data, team.people, month]);
  const name = monthHeading(month);
  const step = (n: number) => setParams({ show: 'planning', plan: addMonths(month, n) });

  const ask = async () => {
    if (!words) return;
    setBusy(true);
    try {
      const first = !data?.asked;
      const results = await askToCheck(team.id, month);
      const names = Object.fromEntries(team.people.map((p) => [p.memberId, p.name]));
      toast.success(
        `${first ? `Everyone is asked to check ${name}` : `${listNames(words.toRemind.map((p) => p.name))} ${words.toRemind.length === 1 ? 'is' : 'are'} reminded`} in the app.${results ? ` ${emailWords(results, names)}` : ' Email isn’t set up yet, so it’s in the app only.'}`,
      );
      await load();
    } catch (e) {
      say(e);
    } finally {
      setBusy(false);
    }
  };
  const checkFor = async (memberId: string, who: string) => {
    try {
      await checkMonth(memberId, month);
      toast.success(`${who}’s away days for ${name} are checked.`);
      await load();
    } catch (e) {
      say(e);
    }
  };

  if (problem) return <Problem title="Planning didn’t load" text={problem} action={{ label: 'Try again', onClick: () => void load() }} />;
  if (!data || !words) return <Loading label={`Opening ${name}`} rows={3} />;

  return (
    <div data-online-planning>
      <div className="on-head" style={{ alignItems: 'center' }}>
        <span>
          <span className="on-month">
            <button type="button" className="st-btn on-iconbtn" onClick={() => step(-1)} aria-label="The month before">
              <ChevronLeft />
            </button>
            <h2 className="on-h" style={{ fontSize: 22 }} data-online-plan-month>
              Planning {name}
            </h2>
            <button type="button" className="st-btn on-iconbtn" onClick={() => step(1)} aria-label="The month after">
              <ChevronRight />
            </button>
          </span>
          <p className="on-sub" data-online-plan-header>
            {planHeader(month, team.planDay, data.asked)}
          </p>
        </span>
        <Link to={`/online/teams/${team.id}?month=${month}`} className="st-btn primary" style={{ textDecoration: 'none' }} data-online-plan-open>
          Plan {name}
        </Link>
      </div>
      <div className="on-pair">
        <div style={{ display: 'grid', gap: 12, alignContent: 'start' }}>
          <div className="on-card" data-online-checked>
            <span className="t" data-online-checked-title>
              {words.title}
            </span>
            {words.total > 0 && (
              <span className="on-bar" role="img" aria-label={`${words.checked} of ${words.total} checked`}>
                <i
                  style={{
                    width: `${Math.round((words.checked / words.total) * 100)}%`,
                  }}
                />
              </span>
            )}
            {words.detail && (
              <span className="d" data-online-checked-detail>
                {words.detail}
              </span>
            )}
            <span style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {!data.asked ? (
                <button type="button" className="st-btn soft" disabled={busy || !words.total} onClick={() => void ask()} data-online-ask-check>
                  Ask everyone to check {name}
                </button>
              ) : (
                words.toRemind.length > 0 && (
                  <button type="button" className="st-btn soft" disabled={busy} onClick={() => void ask()} data-online-remind-check>
                    Remind {listNames(words.toRemind.map((p) => p.name))}
                  </button>
                )
              )}
              {words.noPhone.map((p) => (
                <span key={p.memberId} style={{ display: 'contents' }}>
                  <Link to={`/online/away?for=${p.memberId}&check=${month}`} className="st-btn ghost" style={{ textDecoration: 'none' }} data-online-add-for={p.name}>
                    Add for {p.name}
                  </Link>
                  <button type="button" className="st-btn ghost" onClick={() => void checkFor(p.memberId, p.name)} data-online-checked-for={p.name}>
                    {p.name} isn’t away
                  </button>
                </span>
              ))}
            </span>
          </div>
          {notes.length > 0 && (
            <div className="on-lines" data-online-plan-notes>
              {notes.map((n) => (
                <div key={n.key} className="on-line" data-online-plan-note={n.tag}>
                  <span>
                    <span className="t">{n.who}</span>
                    <span className="d">{n.text}</span>
                  </span>
                  <span className="st-pill">{n.tag}</span>
                </div>
              ))}
            </div>
          )}
          <span className="on-hint">Someone away after saying yes looks for a swap first; it shows under Who serves when, and the place opens for you a week before.</span>
        </div>
        <div style={{ display: 'grid', gap: 12, alignContent: 'start' }}>
          <div className="on-card">
            <span className="t">Never asked</span>
            <span className="d">On an away day, in another team at the same time, or resting. Fill the open places skips them, and you can’t choose them by mistake.</span>
          </div>
          <div className="on-card">
            <span className="t">Asked only if needed</span>
            <span className="d">Over their most a month, or apart from their household. You can still ask; it says why it may be a lot to ask.</span>
          </div>
          <div className="on-card">
            <span className="t">Private by default</span>
            <span className="d">You see “Away”, not why, unless they choose to share it. Team-mates see only who can swap.</span>
          </div>
          <div className="on-card">
            <span className="t">In their own calendar</span>
            <span className="d">Each person can add a calendar link to their phone under Me: their serving days appear there and keep up when the schedule changes.</span>
          </div>
        </div>
      </div>
    </div>
  );
}
