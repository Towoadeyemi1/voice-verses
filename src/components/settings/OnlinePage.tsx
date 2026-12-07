import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Globe } from 'lucide-react';
import { toast } from 'sonner';
import { Loading } from '@/components/states';
import { EmailCode, YourChurch } from '@/components/online/SignIn';
import { onlineConfig, siteLink } from '@/lib/online/client';
import { chooseChurch, chosenChurch, myChurches, session, signOut, type MyChurch } from '@/lib/online/api';
import { BoothBranchSection } from './Branches';
import { BOOTH_CHANGED, boothState, connectBooth, disconnectBooth, syncNow, updateBooth, type BoothState } from '@/lib/online/boothSync';
import { desktop } from '@/lib/desktop';
import { List, Note, Row, Toggle } from './kit';
import '@/components/online/online.css';

const time = (iso?: string) => (iso ? new Date(iso).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }) : '');
const ROLE: Record<MyChurch['role'], string> = { super_admin: 'super admin', admin: 'admin', member: 'member' };

/**
 * Settings → Voice Verses Online (approved mock-up docs/design/online-start.html, screens 1 and 2; D53):
 * put the church online from the booth, or connect the booth to it, and see that it keeps in touch.
 * Optional, and off until someone turns it on; nothing at the booth ever waits for it.
 */
export function OnlinePage() {
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [churches, setChurches] = useState<MyChurch[] | null>(null);
  const [booth, setBooth] = useState<BoothState | null>(boothState());
  const [problem, setProblem] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const s = await session();
      setSignedIn(!!s);
      setChurches(s ? await myChurches() : []);
      setProblem(null);
    } catch (e) {
      setProblem((e as Error).message);
      setChurches([]);
    }
  }, []);
  useEffect(() => {
    if (onlineConfig()) void load();
    const changed = () => setBooth(boothState());
    window.addEventListener(BOOTH_CHANGED, changed);
    return () => window.removeEventListener(BOOTH_CHANGED, changed);
  }, [load]);

  if (!onlineConfig()) {
    return (
      <div className="st-page vvs" data-online-page="not-open">
        <Note icon={Globe}>
          <b>Voice Verses Online isn’t open yet.</b> It will let volunteers see when they serve, answer and add their away days on their phones. Everything at the booth works as it does now without it.
        </Note>
      </div>
    );
  }

  const church = churches ? chosenChurch(churches) : null;

  if (booth && signedIn) return <BoothConnected booth={booth} church={church} onSignedOut={() => void load()} />;
  if (signedIn === null || (signedIn && churches === null)) {
    return (
      <div className="st-page">
        <Loading label="Checking Voice Verses Online" rows={3} />
      </div>
    );
  }

  const connect = async (c: MyChurch) => {
    try {
      await connectBooth(c, (await desktop?.computerName?.().catch(() => null)) || 'Booth computer');
      toast.success(`This booth keeps in touch with ${c.name}`);
    } catch (e) {
      toast.error((e as Error).message);
    }
    await load();
  };

  // Signed in and in a church, but this booth isn't connected yet
  if (signedIn && church) {
    const asAdmin = church.role !== 'member';
    return (
      <div className="st-page" data-online-page="connect">
        <div className="on-head">
          <span>
            <h2 className="on-h">{church.name} is online</h2>
            <p className="on-sub">Signed in as {church.myName} · {ROLE[church.role]}.</p>
          </span>
        </div>
        <List>
          <Row title={`Connect this booth to ${church.name}`} desc={asAdmin ? 'Services go online by themselves, and who serves comes back to this booth. It keeps working without the internet.' : 'Only an admin can connect the booth. Ask a super admin to make you an admin, or to sign in here.'}>
            <button type="button" className="st-btn primary" disabled={!asAdmin} onClick={() => void connect(church)} data-online-connect>
              Connect
            </button>
          </Row>
          {churches && churches.filter((c) => c.status === 'joined').length > 1 && (
            <Row title="Another church" desc="You are in more than one church online.">
              <select className="st-input" value={church.churchId} onChange={(e) => (chooseChurch(e.target.value), void load())} aria-label="Which church">
                {churches.filter((c) => c.status === 'joined').map((c) => (
                  <option key={c.churchId} value={c.churchId}>{c.name}</option>
                ))}
              </select>
            </Row>
          )}
          <Row title="Sign this computer out" desc="Nothing changes online.">
            <button type="button" className="st-btn ghost" onClick={() => void signOut().then(load)} data-online-sign-out>
              Sign out
            </button>
          </Row>
        </List>
      </div>
    );
  }

  const waiting = churches?.find((c) => c.status === 'asked');
  return (
    <div className="st-page" data-online-page="put-online">
      <div>
        <h2 className="on-h">Put your church online</h2>
        <p className="on-sub">So volunteers see when they serve, answer, and add their away days on their phones. The booth keeps working without the internet; it catches up when it’s back.</p>
      </div>
      {problem && <p className="on-problem" role="alert">{problem}</p>}
      {waiting && <p className="on-waiting" role="status">You asked to join {waiting.name}. A leader lets you in; then this booth can be connected by an admin.</p>}
      <div className="on-steps">
        {signedIn ? (
          <div className="on-card" data-online-signed-in>
            <b>1 · Signed in</b>
            <p className="on-hint">You’re signed in. Put your church online, or sign out to use another email.</p>
            <button type="button" className="st-btn ghost" onClick={() => void signOut().then(load)}>Sign out</button>
          </div>
        ) : (
          <EmailCode layout="cards" onSignedIn={() => void load()} />
        )}
        <YourChurch
          ready={!!signedIn}
          onMade={(id) =>
            void myChurches().then((list) => {
              setChurches(list);
              const c = list.find((x) => x.churchId === id);
              if (c) return connect(c);
            })
          }
        />
      </div>
      <Note icon={Globe}>
        <b>Optional, and off until you turn it on.</b> Everything at the booth works as it does now without it. The same pages are at {siteLink('/online').replace(/^https?:\/\//, '')} on any computer or phone, for leaders who plan from home.
      </Note>
    </div>
  );
}

/** Screen 2: the booth connected */
function BoothConnected({ booth, church, onSignedOut }: { booth: BoothState; church: MyChurch | null; onSignedOut: () => void }) {
  const navigate = useNavigate();
  const [sure, setSure] = useState(false);
  const inTouch = !booth.problem && booth.lastInTouch && Date.now() - new Date(booth.lastInTouch).getTime() < 15 * 60_000;
  return (
    <div className="st-page" data-online-page="connected">
      <div className="on-head">
        <span>
          <h2 className="on-h">{booth.churchName} is online</h2>
          <p className="on-sub">{church ? `Signed in as ${church.myName} · ${ROLE[church.role]}.` : 'Signed in.'}</p>
        </span>
        <span className={`st-pill ${inTouch ? 'accent' : 'warn'}`} role="status" data-online-in-touch={inTouch ? 'yes' : 'no'}>
          {inTouch ? `✓ In touch · ${time(booth.lastInTouch)}` : booth.lastInTouch ? `${booth.problem ?? 'Not in touch'} · last ${time(booth.lastInTouch)}` : 'Getting in touch…'}
        </span>
      </div>
      <List>
        <Row title="Services go online by themselves" desc="The next 8 weeks, with their times and types, so leaders can plan who serves. The words of songs and scriptures stay here.">
          <Toggle checked={booth.sendServices} onChange={(on) => (updateBooth({ sendServices: on }), on && void syncNow())} label="Services go online by themselves" />
        </Row>
        <Row
          title="Without the internet"
          desc={`${booth.lastInTouch ? `Last in touch at ${time(booth.lastInTouch)}. ` : ''}Changes made here wait, and go when it’s back. Nothing at the booth ever waits for it.`}
        >
          <button type="button" className="st-btn ghost" onClick={() => void syncNow()} data-online-sync>
            Check now
          </button>
        </Row>
        <Row title="Open Voice Verses Online" desc="Teams, schedules and people. Leaders can open the same pages from home, in a browser.">
          <button type="button" className="st-btn soft" onClick={() => navigate('/online')} data-online-open>
            Open
          </button>
        </Row>
        <Row title="Sign this computer out" desc={`${booth.churchName} stays online; this booth stops keeping in touch until someone signs in again.`}>
          {sure ? (
            <span style={{ display: 'flex', gap: 6 }}>
              <button type="button" className="st-btn" onClick={() => void disconnectBooth().then(signOut).then(onSignedOut)} data-online-sign-out-yes>
                Sign out
              </button>
              <button type="button" className="st-btn ghost" onClick={() => setSure(false)}>
                Keep
              </button>
            </span>
          ) : (
            <button type="button" className="st-btn ghost" onClick={() => setSure(true)} data-online-sign-out>
              Sign out
            </button>
          )}
        </Row>
      </List>
      <BoothBranchSection />
    </div>
  );
}
