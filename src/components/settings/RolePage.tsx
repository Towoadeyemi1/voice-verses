import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CONNECT_BOOTH, useBooth } from '@/hooks/use-booth';
import { desktop } from '@/lib/desktop';
import { loadRole, setRole, type Role } from '@/lib/role';
import { Hint, List, Row, Section, Seg } from './kit';

/**
 * What this computer is for (1.19.30): the booth, or preparing and preaching; and, for preaching,
 * the booth it is connected to.
 */
export function RolePage() {
  const navigate = useNavigate();
  const [role, set] = useState<Role>(loadRole);
  const { status } = useBooth();
  const [forgetting, setForgetting] = useState(false);
  const choose = (r: Role) => {
    if (r === role) return;
    setRole(r);
    set(r);
    navigate(r === 'pulpit' ? '/sermons' : '/');
  };
  return (
    <div className="st-page">
      <Section title="This computer is for">
        <List>
          <Row title="Its role" desc={role === 'pulpit' ? 'Writing sermons and preaching them: My sermons and In the pulpit.' : 'Running the service: the live screen, listening and every output.'}>
            <Seg
              label="This computer is for"
              value={role}
              onChange={choose}
              options={[
                { id: 'booth', label: 'In the booth' },
                { id: 'pulpit', label: 'Preparing and preaching' },
              ]}
            />
          </Row>
        </List>
        <Hint>The same Voice Verses does both. Switching keeps everything on this computer; switch back at any time.</Hint>
      </Section>
      {role === 'pulpit' && desktop?.booth && (
        <Section title="The booth" data-booth-connection>
          <List>
            {status?.paired ? (
              <>
                <Row title={status.name ?? 'The booth'} desc={status.connected ? 'Connected. Sermons go to their services, and Show works if the booth allows it.' : status.problem ?? 'Not connected right now. It is found again by itself on the church Wi-Fi.'}>
                  <span className="st-aside">{status.connected ? 'Connected' : 'Not connected'}</span>
                </Row>
                <Row title="Its fingerprint" desc="The same as in the booth, under Settings → Other apps and devices.">
                  <span className="st-aside" style={{ fontFamily: 'ui-monospace, monospace' }}>
                    {status.short}
                  </span>
                </Row>
                <Row title="This computer, in the booth" desc="The name the booth sees beside what you put on the screens.">
                  <span className="st-aside">{status.device}</span>
                </Row>
                <Row title="Forget this booth" desc="This computer stops sending to it. Your sermons stay here.">
                  {forgetting ? (
                    <span style={{ display: 'flex', gap: 8 }}>
                      <button type="button" className="st-btn primary" onClick={() => void desktop?.booth?.forget().then(() => setForgetting(false))} data-forget-booth>
                        Forget
                      </button>
                      <button type="button" className="st-btn" onClick={() => setForgetting(false)}>
                        Keep it
                      </button>
                    </span>
                  ) : (
                    <button type="button" className="st-btn" onClick={() => setForgetting(true)}>
                      Forget…
                    </button>
                  )}
                </Row>
              </>
            ) : (
              <Row title="Not connected to a booth yet" desc="Connect once, with the code shown in the booth (Settings → Other apps and devices).">
                <button type="button" className="st-btn primary" onClick={() => window.dispatchEvent(new Event(CONNECT_BOOTH))}>
                  Connect
                </button>
              </Row>
            )}
          </List>
        </Section>
      )}
    </div>
  );
}
