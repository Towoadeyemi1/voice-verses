import { useCallback, useEffect, useState } from 'react';
import { Link, Route, Routes, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { Loading, Problem } from '@/components/states';
import { EmailCode, YourChurch } from '@/components/online/SignIn';
import { PeoplePanel } from '@/components/online/PeoplePanel';
import { TeamPage, TeamsPage } from '@/components/online/Teams';
import { AwayPage, ServingPage } from '@/components/online/Serving';
import { MessageBoard } from '@/components/online/Messages';
import { TodayPage } from '@/components/online/Today';
import { GroupsPage } from '@/components/online/Groups';
import { MembersPanel } from '@/components/online/MembersPanel';
import { hasServiceToday } from '@/lib/online/today';
import { hearByEmail, setHearByEmail } from '@/lib/online/messages';
import { CalendarCard, HouseholdCard } from '@/components/online/MeExtras';
import { onlineConfig } from '@/lib/online/client';
import {
  askToJoin,
  canInvite,
  chooseChurch,
  chosenChurch,
  churchForCode,
  myChurches,
  removeMember,
  renameMember,
  session,
  signOut,
  verifyLink,
  type MyChurch,
} from '@/lib/online/api';
import { desktop } from '@/lib/desktop';
import { loadPeople } from '@/lib/people';
import '@/components/settings/settings.css';
import '@/components/online/online.css';

const TIPS_KEY = 'voice-verses-online-tips-done';

/**
 * Voice Verses Online in a browser or on a phone (approved mock-up docs/design/online-start.html, D53):
 * signing in, putting the church online, People for leaders and admins, joining from an invitation
 * or the church's link, and Me. The same pages open from the booth's Settings.
 */
const Online = () => {
  if (!onlineConfig()) {
    return (
      <Frame>
        <main className="on-main">
          <div className="on-narrow">
            <Problem title="Voice Verses Online isn’t open yet" text="Ask your church for the address of its Voice Verses Online, or try again later." />
          </div>
        </main>
      </Frame>
    );
  }
  return (
    <Routes>
      <Route path="welcome" element={<Welcome />} />
      <Route path="join/:code" element={<Join />} />
      <Route path="*" element={<Signed />} />
    </Routes>
  );
};

export default Online;

function Frame({ church, churches, onChurch, tabs, today, children }: { church?: MyChurch | null; churches?: MyChurch[]; onChurch?: (id: string) => void; tabs?: boolean; today?: boolean; children: React.ReactNode }) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const joined = (churches ?? []).filter((c) => c.status === 'joined');
  const tab = (to: string, label: string) => (
    <Link to={to} aria-current={pathname === to || (to !== '/online' && pathname.startsWith(`${to}/`)) ? 'page' : undefined}>
      {label}
    </Link>
  );
  return (
    <div className="vvs on-app" data-online-app>
      <header className="on-top">
        <span className="on-brand">
          <i aria-hidden="true">{(church?.name ?? 'V')[0].toUpperCase()}</i>
          {joined.length > 1 && onChurch ? (
            <select value={church?.churchId} onChange={(e) => onChurch(e.target.value)} aria-label="Which church">
              {joined.map((c) => (
                <option key={c.churchId} value={c.churchId}>
                  {c.name}
                </option>
              ))}
            </select>
          ) : (
            <span>{church?.name ?? 'Voice Verses Online'}</span>
          )}
        </span>
        {desktop && (
          <button type="button" className="st-btn ghost" onClick={() => navigate('/settings?pane=online')}>
            Back to the booth
          </button>
        )}
      </header>
      {tabs && church ? (
        <nav className="on-tabs" aria-label="Voice Verses Online">
          {tab('/online', 'Serving')}
          {today && tab('/online/today', 'Today')}
          {tab('/online/away', 'Away days')}
          {tab('/online/teams', 'Teams')}
          {tab('/online/messages', 'Messages')}
          {(church.role !== 'member' || church.leads) && tab('/online/groups', 'Groups')}
          {canInvite(church) && tab('/online/people', 'People')}
          {church.role !== 'member' && tab('/online/members', 'Members')}
          {tab('/online/me', 'Me')}
        </nav>
      ) : (
        <span />
      )}
      {children}
    </div>
  );
}

/** Everything behind signing in */
function Signed() {
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [churches, setChurches] = useState<MyChurch[] | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const s = await session();
      setSignedIn(!!s);
      setChurches(s ? await myChurches() : []);
      setProblem(null);
    } catch (e) {
      setProblem((e as Error).message);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  // Serving today, for leaders and admins on the day of a service (D57)
  const [today, setToday] = useState(false);
  const runs = churches ? chosenChurch(churches) : null;
  const runsId = runs && (runs.role !== 'member' || runs.leads) ? runs.churchId : null;
  useEffect(() => {
    if (!runsId) return setToday(false);
    let gone = false;
    const look = () => void hasServiceToday(runsId).then((y) => !gone && setToday(y), () => undefined);
    look();
    const again = setInterval(look, 15 * 60_000);
    return () => ((gone = true), clearInterval(again));
  }, [runsId]);

  if (problem) {
    return (
      <Frame>
        <main className="on-main">
          <div className="on-narrow">
            <Problem title="Voice Verses Online didn’t answer" text={problem} action={{ label: 'Try again', onClick: () => void load() }} />
          </div>
        </main>
      </Frame>
    );
  }
  if (signedIn === null || (signedIn && !churches)) {
    return (
      <Frame>
        <main className="on-main">
          <div className="on-narrow">
            <Loading label="Opening Voice Verses Online" rows={3} />
          </div>
        </main>
      </Frame>
    );
  }
  if (!signedIn) {
    return (
      <Frame>
        <main className="on-main">
          <div className="on-narrow">
            <h1 className="on-big">Sign in to Voice Verses Online</h1>
            <p className="on-sub">See when you serve, answer in one tap, and add the days you’re away. No password: we email you a 6-digit code.</p>
          </div>
          <EmailCode layout="stack" onSignedIn={() => void load()} />
        </main>
      </Frame>
    );
  }

  const church = chosenChurch(churches ?? []);
  if (!church) return <NoChurch churches={churches ?? []} onDone={() => void load()} />;
  const pick = (id: string) => {
    chooseChurch(id);
    void load();
  };
  return (
    <Frame church={church} churches={churches ?? []} onChurch={pick} tabs today={today}>
      <main className="on-main">
        <Routes>
          <Route path="people" element={canInvite(church) ? <PeoplePage church={church} /> : <Home church={church} />} />
          <Route path="me" element={<Me church={church} onChanged={() => void load()} />} />
          <Route path="teams" element={<TeamsPage church={church} />} />
          <Route path="teams/:id" element={<TeamPage church={church} />} />
          <Route path="away" element={<AwayPage church={church} />} />
          <Route path="messages" element={<MessageBoard church={church} />} />
          <Route path="today" element={<TodayPage church={church} />} />
          <Route path="groups" element={church.role !== 'member' || church.leads ? <GroupsPage church={church} /> : <Home church={church} />} />
          <Route path="members" element={church.role !== 'member' ? <MembersPanel church={church} /> : <Home church={church} />} />
          <Route path="*" element={<Home church={church} />} />
        </Routes>
      </main>
    </Frame>
  );
}

function NoChurch({ churches, onDone }: { churches: MyChurch[]; onDone: () => void }) {
  const waiting = churches.filter((c) => c.status === 'asked');
  return (
    <Frame>
      <main className="on-main">
        {waiting.length > 0 && (
          <div className="on-narrow" role="status" data-online-waiting>
            <h1 className="on-big">Waiting to be let in</h1>
            <p className="on-sub">You asked to join {waiting.map((w) => w.name).join(' and ')}. A leader lets you in; then this page shows it.</p>
            <button type="button" className="st-btn" onClick={onDone}>
              Check again
            </button>
          </div>
        )}
        <div>
          <h1 className="on-h">Put your church online</h1>
          <p className="on-sub">Already invited by your church? Open the link in your invitation instead, or ask for the church’s join link.</p>
        </div>
        <div className="on-steps">
          <YourChurch ready onMade={() => onDone()} />
        </div>
        <button type="button" className="st-btn ghost" style={{ justifySelf: 'start' }} onClick={() => void signOut().then(onDone)}>
          Sign out
        </button>
      </main>
    </Frame>
  );
}

function Home({ church }: { church: MyChurch }) {
  const [params] = useSearchParams();
  const [tips, setTips] = useState(() => params.get('joined') === '1' && !localStorage.getItem(TIPS_KEY));
  const done = () => {
    try {
      localStorage.setItem(TIPS_KEY, '1');
    } catch {
      // shown again next time
    }
    setTips(false);
  };
  if (tips) {
    return (
      <div className="on-narrow on-card" data-online-tips>
        <span className="on-big">Keep it on your home screen</span>
        <span className="on-sub" style={{ margin: 0 }}>Then it opens like an app, and tells you when you’re asked to serve.</span>
        <div className="on-tips">
          <div>
            <b>iPhone</b>
            <span>Tap Share, then Add to Home Screen.</span>
          </div>
          <div>
            <b>Android</b>
            <span>Tap Install when your browser offers it, or ⋮ then Add to Home screen.</span>
          </div>
        </div>
        <button type="button" className="st-btn primary on-wide-btn" onClick={done} data-online-tips-done>
          Done: show me when I serve
        </button>
        <button type="button" className="st-btn ghost on-wide-btn" onClick={done}>
          Later
        </button>
      </div>
    );
  }
  return <ServingPage church={church} />;
}

function PeoplePage({ church }: { church: MyChurch }) {
  const boothNames = desktop ? loadPeople().people.map((p) => p.name) : [];
  return (
    <>
      <div className="on-head">
        <span>
          <h1 className="on-h">People</h1>
          <p className="on-sub">Everyone who serves. Invite them by email; they join with no password. Someone with no phone or email is added by a leader, who answers for them.</p>
        </span>
      </div>
      <PeoplePanel church={church} boothNames={boothNames} />
    </>
  );
}

/** How someone hears from their church beyond the app: their own choice (D55) */
function HearBy({ church }: { church: MyChurch }) {
  const [email, setEmail] = useState<boolean | null>(null);
  useEffect(() => {
    void hearByEmail(church.memberId).then(setEmail, () => setEmail(null));
  }, [church.memberId]);
  const change = (on: boolean) => {
    setEmail(on);
    void setHearByEmail(church.memberId, on).then(
      () => toast.success(on ? 'Requests, messages and swaps come by email too' : 'Only in the app now: open Voice Verses Online to see what’s new'),
      (e) => (setEmail(!on), toast.error((e as Error).message)),
    );
  };
  return (
    <div className="on-card" data-online-hear>
      <span className="t">How you hear from {church.name}</span>
      <span className="d">Requests to serve, messages from your teams and swaps are always here in the app.</span>
      <label style={{ display: 'flex', gap: 12, alignItems: 'center', fontSize: 14.5, fontWeight: 600 }}>
        <button type="button" role="switch" className="st-switch" aria-checked={!!email} disabled={email === null} onClick={() => change(!email)} aria-label="By email too" data-online-hear-email />
        By email too
      </label>
    </div>
  );
}

function Me({ church, onChanged }: { church: MyChurch; onChanged: () => void }) {
  const navigate = useNavigate();
  const [name, setName] = useState(church.myName);
  const [sure, setSure] = useState(false);
  const [email, setEmail] = useState('');
  useEffect(() => {
    void session().then((s) => setEmail(s?.user.email ?? ''));
  }, []);
  return (
    <div className="on-narrow" data-online-me>
      <h1 className="on-big">Me</h1>
      <div className="on-card">
        <label className="on-field">
          Your name, as your church knows you
          <input className="st-input" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} data-online-my-name />
        </label>
        <button
          type="button"
          className="st-btn"
          disabled={!name.trim() || name.trim() === church.myName}
          onClick={() => void renameMember(church.memberId, name).then(() => (toast.success('Your name is changed'), onChanged()), (e) => toast.error((e as Error).message))}
        >
          Save my name
        </button>
        <p className="on-hint">Signed in as {email}.</p>
      </div>
      <HearBy church={church} />
      <CalendarCard church={church} />
      <HouseholdCard church={church} />
      <div className="on-card">
        <span className="t">Sign out of this {desktop ? 'computer' : 'phone'}</span>
        <span className="d">You stay in {church.name}. Sign in again with your email.</span>
        <button type="button" className="st-btn ghost" onClick={() => void signOut().then(() => (onChanged(), navigate('/online')))} data-online-me-sign-out>
          Sign out
        </button>
      </div>
      <div className="on-card">
        <span className="t">Leave {church.name}</span>
        <span className="d">Takes your name off every team, and this {desktop ? 'computer' : 'phone'} signs out. Your name stays on what you served.</span>
        {sure ? (
          <span style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="st-btn"
              onClick={() =>
                void removeMember(church.memberId)
                  .then(signOut)
                  .then(() => (toast.success(`You left ${church.name}`), onChanged(), navigate('/online')), (e) => toast.error((e as Error).message))
              }
              data-online-leave-yes
            >
              Leave {church.name}
            </button>
            <button type="button" className="st-btn ghost" onClick={() => setSure(false)}>
              Stay
            </button>
          </span>
        ) : (
          <button type="button" className="st-btn ghost" style={{ justifySelf: 'start' }} onClick={() => setSure(true)} data-online-leave>
            Leave {church.name}
          </button>
        )}
      </div>
    </div>
  );
}

/** The button in a sign-in or invitation email */
function Welcome() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [problem, setProblem] = useState<string | null>(null);
  useEffect(() => {
    const hash = params.get('token_hash');
    const type = (params.get('type') ?? 'email') as 'email' | 'invite';
    if (!hash) {
      setProblem('This link is missing its code. Open the button in the email again, or type the 6-digit code.');
      return;
    }
    verifyLink(hash, type).then(
      () => navigate(type === 'invite' ? '/online?joined=1' : '/online', { replace: true }),
      (e) => setProblem((e as Error).message),
    );
  }, [params, navigate]);
  return (
    <Frame>
      <main className="on-main">
        <div className="on-narrow">
          {problem ? (
            <>
              <Problem title="That link didn’t sign you in" text={`${problem} Links work once, for an hour.`} />
              <EmailCode layout="stack" onSignedIn={() => navigate('/online?joined=1', { replace: true })} />
            </>
          ) : (
            <Loading label="Signing you in" rows={2} />
          )}
        </div>
      </main>
    </Frame>
  );
}

/** The church's join link: ask to join; a leader lets them in */
function Join() {
  const { code = '' } = useParams();
  const navigate = useNavigate();
  const [church, setChurch] = useState<{ id: string; name: string } | null | undefined>(undefined);
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [name, setName] = useState('');
  const [asked, setAsked] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    churchForCode(code).then(setChurch, () => setChurch(null));
    void session().then((s) => setSignedIn(!!s));
  }, [code]);

  const ask = async () => {
    if (!name.trim()) return setProblem('Type your name, as your church knows you.');
    try {
      await askToJoin(code, name);
      const mine = await myChurches();
      if (mine.some((c) => c.churchId === church?.id && c.status === 'joined')) {
        chooseChurch(church!.id);
        navigate('/online', { replace: true });
        return;
      }
      setAsked(true);
    } catch (e) {
      setProblem((e as Error).message);
    }
  };

  return (
    <Frame church={church ? ({ name: church.name } as MyChurch) : null}>
      <main className="on-main">
        <div className="on-narrow" data-online-join>
          {church === undefined || signedIn === null ? (
            <Loading label="Opening the join link" rows={2} />
          ) : church === null ? (
            <Problem title="That join link isn’t right" text="Ask the church for its join link again: it may have made a new one." />
          ) : asked ? (
            <div className="on-card" role="status" data-online-asked>
              <span className="on-big">You asked to join {church.name}</span>
              <span className="d">A leader lets you in. Open this page again, or Voice Verses Online, to see when they have.</span>
              <button type="button" className="st-btn" onClick={() => navigate('/online')}>
                Check now
              </button>
            </div>
          ) : !signedIn ? (
            <>
              <h1 className="on-big">Join {church.name}</h1>
              <p className="on-sub">First, your email. No password: we email you a 6-digit code.</p>
              <EmailCode layout="stack" onSignedIn={() => setSignedIn(true)} />
            </>
          ) : (
            <div className="on-card">
              <span className="on-big">Ask to join {church.name}</span>
              <label className="on-field">
                Your name, as your church knows you
                <input className="st-input" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} autoComplete="name" data-online-join-name />
              </label>
              {problem && <p className="on-problem" role="alert">{problem}</p>}
              <button type="button" className="st-btn primary on-wide-btn" onClick={() => void ask()} data-online-ask>
                Ask to join {church.name}
              </button>
            </div>
          )}
        </div>
      </main>
    </Frame>
  );
}
