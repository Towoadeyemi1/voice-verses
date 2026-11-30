import { useState } from 'react';
import { ago, usePlanningCenter } from '@/hooks/use-planning-center';
import { CalendarDays, Check, ExternalLink, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { desktop } from '@/lib/desktop';
import { DOWNLOAD_PAGE_URL } from '@/lib/releases';
import { SERVICE_TYPES } from '@/lib/serviceTypes';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Loading } from '@/components/states';
import { checkNow, connect, disconnect, setMode, setType } from '@/lib/planningCenter/sync';
import { Hint, List, Mark, Row, Section, Toggle } from './kit';

/** Planning Center's page where a person makes a Personal Access Token */
const PCO_APPS_PAGE = 'https://api.planningcenteronline.com/oauth/applications';

const WHAT_COMES_IN: [string, string][] = [
  ['Headers', 'The parts of the order: Worship, The Word, Response.'],
  ['Songs', 'Their words, in the order the band sings them, with the credits (writers, copyright, CCLI number and your licence number). Each is also kept in your song library.'],
  ['Items', 'Parts with how long each lasts, for the timeline and Move on by time.'],
  ['Readings', 'A reference written in an item, such as “Scripture Reading: John 3:16-21”, becomes scripture slides, and listening expects it.'],
  ['Pictures and videos', 'Downloaded and kept on this computer, so they show without the internet. (Planning Center removes a plan’s files 15 days after it.)'],
  ['Notes', 'The item’s notes and description, shown on the stage monitor with it.'],
  ['Service times', 'Each time (9:00, 11:00) becomes its own service that day.'],
];

/**
 * Settings → Planning Center (1.19.27, approved mock-up docs/design/planning-center.html, D42):
 * connect once with a Personal Access Token, choose which services come in and when; what comes in.
 * Desktop app only (the key is kept locked on this computer and sent only to Planning Center).
 */
export function PlanningCenterPage() {
  const [state, checking] = usePlanningCenter();
  const [id, setId] = useState('');
  const [secret, setSecret] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  if (!desktop) {
    return (
      <div className="st-page">
        <div className="st-hero plain">
          <span className="st-glyph off">
            <CalendarDays />
          </span>
          <div>
            <h4>Planning Center needs the desktop app</h4>
            <p className="sub">The desktop app for Mac and Windows keeps Planning Center’s key locked on the computer, and brings your plans in by themselves.</p>
          </div>
          <a className="st-btn primary" href={DOWNLOAD_PAGE_URL} target="_blank" rel="noopener noreferrer">
            Download
          </a>
        </div>
      </div>
    );
  }

  const doConnect = async () => {
    setBusy(true);
    setProblem(null);
    try {
      await connect(id, secret);
      setId('');
      setSecret('');
      toast.success('Connected to Planning Center');
    } catch (e) {
      setProblem((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  if (!state.connected) {
    return (
      <div className="st-page" data-pco="connect">
        <Section title="Connect to Planning Center" aside="About 2 minutes, once.">
          <List>
            <Row lead={<span className="pc-num">1</span>} title="Open Planning Center’s page for apps" desc="Sign in with your Planning Center account. You need to be able to see your church’s plans in Services.">
              <a className="st-btn soft" href={PCO_APPS_PAGE} target="_blank" rel="noopener noreferrer" data-pco-open>
                <ExternalLink aria-hidden="true" /> Open the page
              </a>
            </Row>
            <Row lead={<span className="pc-num">2</span>} title="Under Personal Access Tokens, choose New" desc="Call it “Voice Verses”." />
            <Row
              lead={<span className="pc-num">3</span>}
              title="Copy the Application ID and the Secret here"
              desc={
                <span className="pc-fields">
                  <label>
                    Application ID
                    <input className={`st-input ${problem ? 'bad' : ''}`} value={id} onChange={(e) => setId(e.target.value)} placeholder="Paste the Application ID" autoComplete="off" spellCheck={false} aria-invalid={!!problem} aria-describedby={problem ? 'pco-problem' : undefined} data-pco-id />
                  </label>
                  <label>
                    Secret
                    <input className={`st-input ${problem ? 'bad' : ''}`} type="password" value={secret} onChange={(e) => setSecret(e.target.value)} placeholder="Paste the Secret" autoComplete="off" aria-invalid={!!problem} aria-describedby={problem ? 'pco-problem' : undefined} data-pco-secret />
                  </label>
                </span>
              }
            />
          </List>
          {problem && (
            <p className="st-field-problem" id="pco-problem" role="alert" data-field-problem>
              {problem}
            </p>
          )}
          <div className="pc-actions">
            <button type="button" className="st-btn primary" onClick={doConnect} disabled={busy || !id.trim() || !secret.trim()} data-pco-connect>
              {busy ? 'Connecting…' : 'Connect'}
            </button>
            <Hint>Voice Verses only reads from Planning Center. It never changes your plans.</Hint>
          </div>
          <Hint>The secret is kept locked on this computer and sent only to Planning Center. Disconnect here at any time, or remove the token in Planning Center.</Hint>
        </Section>
      </div>
    );
  }

  const c = state.connected;
  return (
    <div className="st-page" data-pco="connected">
      <Section>
        <List>
          {state.problem ? (
            <Row lead={<Mark state="warn" />} attention title="Planning Center didn’t answer the last check" desc={state.problem.text} data-pco-problem>
              <button type="button" className="st-btn soft" onClick={() => void checkNow()} disabled={checking}>
                {checking ? 'Checking…' : 'Try again'}
              </button>
            </Row>
          ) : null}
          <Row
            lead={
              <span className="pc-ok" aria-hidden="true">
                <Check strokeWidth={3} />
              </span>
            }
            title={`Connected to ${c.org}`}
            desc={`${c.person ? `As ${c.person} · ` : ''}last checked ${checking ? 'now…' : ago(state.lastChecked)}`}
            data-pco-connected
          >
            <button type="button" className="st-btn soft" onClick={() => void checkNow()} disabled={checking} data-pco-check>
              <RefreshCw aria-hidden="true" className={checking ? 'motion-safe:animate-spin' : ''} /> {checking ? 'Checking…' : 'Check now'}
            </button>
            <button type="button" className="st-btn ghost" onClick={() => void disconnect().then(() => toast('Disconnected from Planning Center', { description: 'The services that came in stay.' }))} data-pco-disconnect>
              Disconnect
            </button>
          </Row>
        </List>
      </Section>

      <Section title="Which services come in" aside="Each as one of your types of service.">
        {state.types.length === 0 ? (
          checking ? <Loading rows={2} icon={false} label="Finding your services in Planning Center" /> : <Hint>Planning Center has no services in Services yet.</Hint>
        ) : (
          <List>
            {state.types.map((t) => (
              <Row key={t.id} title={t.name} desc={t.next ? `Next: ${t.next}` : 'No plans in the next 2 weeks'} dim={!t.on} data-pco-type={t.name}>
                <Select value={t.as} onValueChange={(as) => setType(t.id, { as })}>
                  <SelectTrigger className="st-select-trigger max-w-[220px]" aria-label={`${t.name} comes in as`}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="max-h-72">
                    {[...new Set([t.as, ...SERVICE_TYPES])].map((type) => (
                      <SelectItem key={type} value={type}>
                        As {/^[AEIOU]/.test(type) ? 'an' : 'a'} {type}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Toggle checked={t.on} onChange={(on) => setType(t.id, { on })} label={`${t.name} comes in`} />
              </Row>
            ))}
          </List>
        )}
      </Section>

      <Section title="When they come in">
        <div className="st-choices" role="radiogroup" aria-label="When plans come in">
          <button type="button" className="st-choice" role="radio" aria-checked={state.mode === 'auto'} onClick={() => setMode('auto')} data-pco-mode="auto">
            <b>By themselves</b>
            <span>The next 2 weeks come in, and are checked every 30 minutes while Voice Verses is open. Recommended.</span>
          </button>
          <button type="button" className="st-choice" role="radio" aria-checked={state.mode === 'choose'} onClick={() => setMode('choose')} data-pco-mode="choose">
            <b>When I choose</b>
            <span>Plans are listed on the Services page, each with Bring in.</span>
          </button>
        </div>
        <Hint>Changes come in by themselves until an hour before the service. From then until the end of that day they wait for you, so nothing moves under the operator. What you change in Voice Verses stays.</Hint>
      </Section>

      <Section title="What comes in">
        <dl className="pc-map">
          {WHAT_COMES_IN.map(([from, to]) => (
            <div key={from}>
              <dt>{from}</dt>
              <dd>{to}</dd>
            </div>
          ))}
        </dl>
      </Section>
    </div>
  );
}
