import { ReactNode, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Info, Lock } from 'lucide-react';
import {
  canChange,
  canManagePeople,
  checkCode,
  closeOpenedOnce,
  describe,
  logChange,
  namesList,
  openOnce,
  partLabel,
  switchPerson,
  waitLeft,
  whoLooksAfter,
  type PartId,
  type Person,
} from '@/lib/people';
import { useHoldKeys, usePeople } from './usePeople';
import { Avatar, CodePad } from './CodePad';
import './people.css';

/** How each part is named in "… looks after …" */
const WHAT: Record<PartId | 'people', string> = {
  live: 'Live',
  alerts: 'alerts',
  screens: 'the screens',
  services: 'the services',
  songs: 'the songs',
  media: 'media, slides and looks',
  listening: 'listening, Bibles, spirit and cues',
  connections: 'the connections to other apps',
  after: 'the recordings and the podcast',
  computer: 'how this computer is set up',
  people: 'people and roles',
};

/**
 * A part someone else looks after (approved mock-up docs/design/roles.html, screen 4): who looks
 * after it, A super admin will type their code (opens it once, written down), and Back to Live;
 * the page underneath to see, not to change (inert, never faded). Live is never locked.
 */
export const PartGate = ({ part, children, onBack, extra, inset }: { part?: PartId | 'people'; children: ReactNode; onBack?: () => void; extra?: ReactNode; inset?: boolean }) => {
  if (!part) return <>{children}</>;
  return (
    <Gate part={part} onBack={onBack} extra={extra} inset={inset}>
      {children}
    </Gate>
  );
};

const Gate = ({ part, children, onBack, extra, inset }: { part: PartId | 'people'; children: ReactNode; onBack?: () => void; extra?: ReactNode; inset?: boolean }) => {
  const { people, me } = usePeople();
  const navigate = useNavigate();
  const [asking, setAsking] = useState(false);
  const open = part === 'people' ? canManagePeople(people) : canChange(part, people);

  // Opened once: until they leave this page
  useEffect(() => () => void (part !== 'people' && closeOpenedOnce(part)), [part]);

  const inert = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!inert.current) return;
    if (open) inert.current.removeAttribute('inert');
    else inert.current.setAttribute('inert', '');
  }, [open, people.enabled]);

  if (!people.enabled) return <>{children}</>;
  const keepers = part === 'people' ? people.people.filter((p) => p.superAdmin) : whoLooksAfter(part, people);
  const names = namesList(keepers.map((p) => p.name));
  const supers = people.people.filter((p) => p.superAdmin);

  return (
    <>
      {!open && (
        <div className={`vvs pp-locked ${inset ? 'inset' : ''}`} data-part-locked={part}>
          <span className="pp-lockicon" aria-hidden="true">
            <Lock />
          </span>
          <div>
            <h2 className="pp-h" style={{ fontSize: 21 }}>
              {names || 'A super admin'} {keepers.length > 1 ? 'look' : 'looks'} after {WHAT[part]}
            </h2>
            <p className="pp-sub">
              {part === 'people'
                ? `You can see who uses this booth. Only ${names || 'a super admin'} can change people and roles.`
                : `You can see everything here. To change it, ask ${names}, or a super admin can open this for you once.`}
            </p>
          </div>
          <div className="pp-row">
            {part === 'people' ? (
              <button type="button" className="st-btn soft" onClick={() => switchPerson()} data-switch-to-super>
                Switch to a super admin
              </button>
            ) : (
              supers.length > 0 && (
                <button type="button" className="st-btn soft" onClick={() => setAsking(true)} data-open-once>
                  A super admin will type their code
                </button>
              )
            )}
            {extra}
            <button type="button" className="st-btn ghost" onClick={() => (onBack ? onBack() : navigate('/'))} data-back-to-live>
              Back to Live
            </button>
          </div>
        </div>
      )}
      <div ref={inert} aria-label={open ? undefined : 'To see only'} data-part-content>
        {children}
      </div>
      {asking && part !== 'people' && <OpenOnce part={part} supers={supers} forWhom={me} onClose={() => setAsking(false)} />}
    </>
  );
};

/** Anything that changes a locked part, outside the gated content (a page's own buttons) */
export const Inert = ({ when, children }: { when: boolean; children: ReactNode }) => {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!ref.current) return;
    if (when) ref.current.setAttribute('inert', '');
    else ref.current.removeAttribute('inert');
  }, [when]);
  return (
    <span ref={ref} className="contents">
      {children}
    </span>
  );
};

/** A super admin types their code to open this part once for whoever is at the booth */
const OpenOnce = ({ part, supers, forWhom, onClose }: { part: PartId; supers: Person[]; forWhom: Person | null; onClose: () => void }) => {
  useHoldKeys();
  const [chosenId, setChosenId] = useState<string | null>(supers.length === 1 ? supers[0].id : null);
  const chosen = supers.find((p) => p.id === chosenId) ?? null;
  return (
    <div className="vvs pp-modal-back" role="dialog" aria-modal="true" aria-label={`Open ${partLabel(part)} once`} data-open-once-dialog>
      <div className="pp-modal">
        <div>
          <h2 className="pp-h" style={{ fontSize: 20 }}>Open {partLabel(part).toLowerCase()} once</h2>
          <p className="pp-sub">For {forWhom?.name ?? 'whoever is at the booth'}, until they leave this page. It is written down in Who changed what.</p>
        </div>
        {supers.length > 1 && (
          <div className="pp-row">
            {supers.map((p) => (
              <button key={p.id} type="button" className="pp-person small" aria-pressed={p.id === chosenId} onClick={() => setChosenId(p.id)} data-super={p.name}>
                <Avatar person={p} size={36} />
                <span>
                  <b>{p.name}</b>
                  <span>{describe(p)}</span>
                </span>
              </button>
            ))}
          </div>
        )}
        {chosen ? (
          <CodePad
            key={chosen.id}
            head={<b className="pp-name">{chosen.name}</b>}
            label="Your 4-digit code"
            wait={waitLeft(chosen)}
            onCancel={onClose}
            onCode={async (code) => {
              // Checked without signing in: the person at the booth stays
              const result = await checkOnly(chosen.id, code);
              if (result === true) {
                openOnce(part);
                logChange({ part, what: `opened ${partLabel(part).toLowerCase()} for ${forWhom?.name ?? 'the booth'}, once`, detail: 'People and roles', byPerson: chosen.id });
                onClose();
                return null;
              }
              return result;
            }}
          />
        ) : (
          <p className="pp-sub">Which super admin is here?</p>
        )}
        <div className="st-note">
          <Info aria-hidden="true" />
          <span>Live, Clear, Logo and alerts are never locked, and Show me the fix always opens what it needs.</span>
        </div>
      </div>
    </div>
  );
};

/** A super admin's code, checked without changing who is at the booth */
async function checkOnly(personId: string, code: string): Promise<true | string> {
  const result = await checkCode(personId, code);
  if (result.ok) return true;
  if (result.wait) return `Wait ${result.wait} seconds, then try again.`;
  return `That isn’t the code.${result.triesLeft ? ` ${result.triesLeft} ${result.triesLeft === 1 ? 'try' : 'tries'} left.` : ''}`;
}
