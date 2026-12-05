import { useEffect, useMemo, useState } from 'react';
import { ChevronRight, History, Info, UserPlus } from 'lucide-react';
import { toast } from 'sonner';
import {
  addPerson,
  ALWAYS,
  canRemove,
  changeableParts,
  clearCode,
  describe,
  isCode,
  LOG_CHANGED,
  loadLog,
  MAX_SUPER_ADMINS,
  PARTS,
  partLabel,
  PRESETS,
  removePerson,
  sentence,
  setPart,
  setPreset,
  setSuperAdmin,
  tooEasy,
  turnOff,
  turnOn,
  type Change,
  type Person,
  type PresetId,
} from '@/lib/people';
import { putBack } from '@/lib/putBack';
import { usePeople } from '@/components/people/usePeople';
import { Avatar } from '@/components/people/CodePad';
import { List, Note, Row, Section, Seg, Toggle } from './kit';
import '@/components/people/people.css';

/**
 * Settings → People and roles (1.19.38, approved mock-up docs/design/roles.html, screens 2, 3 and 5):
 * who can use this booth and what each person can change; what one person can change; and who
 * changed what in the last 30 days, with Put it back.
 */
export const PeoplePage = () => {
  const { people, me } = usePeople();
  const [view, setView] = useState<'list' | 'log' | string>('list');
  const person = people.people.find((p) => p.id === view);

  if (!people.enabled) return <TurnOn />;
  if (view === 'log') return <WhoChangedWhat onBack={() => setView('list')} />;
  if (person) return <PersonPage person={person} me={me} onBack={() => setView('list')} />;

  const supers = people.people.filter((p) => p.superAdmin);
  const others = people.people.filter((p) => !p.superAdmin);
  return (
    <div className="st-page" data-people-page>
      <AddSomeone onAdded={(p) => setView(p.id)} />
      <Section title={`Super admins · ${supers.length} of ${MAX_SUPER_ADMINS}`} data-super-admins>
        <List>
          {supers.map((p) => (
            <PersonRow key={p.id} person={p} you={p.id === me?.id} onOpen={() => setView(p.id)} />
          ))}
        </List>
        <p className="st-hint">At most two: if one is away, the other can still add people and set new codes. To make someone else a super admin, one of you steps down first.</p>
      </Section>
      <Section title="Everyone else" data-everyone-else>
        {others.length ? (
          <List>
            {others.map((p) => (
              <PersonRow key={p.id} person={p} you={p.id === me?.id} onOpen={() => setView(p.id)} />
            ))}
          </List>
        ) : (
          <p className="st-hint">Nobody yet. Add the people who use this booth, each with the role they have.</p>
        )}
      </Section>
      <Section>
        <List>
          <Row lead={<History className="pp-row-icon" aria-hidden="true" />} title="Who changed what" desc="The last 30 days on this computer, with Put it back." onClick={() => setView('log')} data-open-log>
            <ChevronRight className="pp-chev" aria-hidden="true" />
          </Row>
          <Row title="Ask who is at the booth" desc="On: the app opens on Who is at the booth?. Off: anyone can change anything, as before.">
            <Toggle
              checked
              label="Ask who is at the booth"
              onChange={() => {
                turnOff();
                toast('Ask who is at the booth is off', { description: 'Anyone can change anything. People and their codes are kept for when you turn it on again.' });
              }}
              id="people-enabled"
            />
          </Row>
        </List>
      </Section>
      <Note icon={Info}>
        <b>What it protects against:</b> mistakes and curious hands on a shared booth computer. Someone determined who owns the computer could still get round it. Live, Clear, Logo, alerts and Show me the fix are never locked.
      </Note>
    </div>
  );
};

const PersonRow = ({ person, you, onOpen }: { person: Person; you: boolean; onOpen: () => void }) => {
  const parts = changeableParts(person).filter((p) => !ALWAYS.includes(p));
  return (
    <Row
      lead={<Avatar person={person} />}
      title={`${person.name}${you ? ' (you)' : ''}`}
      desc={
        <>
          {person.superAdmin ? 'Everything, and adds people and roles' : describe(person)}
          {!person.codeHash && <span className="pp-tag"> · Chooses a code the next time they tap their name</span>}
          {!person.superAdmin && (
            <span className="pp-parts">
              <span className="pp-part">Live</span>
              <span className="pp-part">Alerts and countdowns</span>
              {parts.map((p) => (
                <span key={p} className="pp-part">
                  {partLabel(p)}
                </span>
              ))}
            </span>
          )}
        </>
      }
      data-person-row={person.name}
    >
      <button type="button" className="st-btn ghost" onClick={onOpen} data-change-person={person.name}>
        Change
      </button>
    </Row>
  );
};

const AddSomeone = ({ onAdded }: { onAdded: (p: Person) => void }) => {
  const [name, setName] = useState('');
  const [preset, setPresetId] = useState<PresetId>('present');
  const add = () => {
    if (!name.trim()) return;
    onAdded(addPerson(name, preset));
    setName('');
  };
  return (
    <Section title="Add someone" data-add-person>
      <div className="pp-add">
        <input className="st-input" value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} placeholder="Their name, as the booth knows them" aria-label="Their name" data-new-name />
        <select className="st-input" value={preset} onChange={(e) => setPresetId(e.target.value as PresetId)} aria-label="Their role" data-new-role>
          {PRESETS.map((p) => (
            <option key={p.id} value={p.id}>
              {p.label}
            </option>
          ))}
        </select>
        <button type="button" className="st-btn primary" onClick={add} disabled={!name.trim()} data-add>
          <UserPlus aria-hidden="true" /> Add
        </button>
      </div>
      <p className="st-hint">They choose their own 4-digit code the first time they tap their name at the booth.</p>
    </Section>
  );
};

/** Screen 3: start from a role, then See or Change for each part */
const PersonPage = ({ person, me, onBack }: { person: Person; me: Person | null; onBack: () => void }) => {
  const { people } = usePeople();
  const supers = people.people.filter((p) => p.superAdmin).length;
  const removal = canRemove(person.id);
  const you = person.id === me?.id;
  return (
    <div className="st-page" data-person-page={person.name}>
      <div className="pp-row" style={{ justifyContent: 'space-between' }}>
        <button type="button" className="st-btn ghost" onClick={onBack} data-back-to-people>
          ‹ People and roles
        </button>
        <span className="pp-row">
          <button
            type="button"
            className="st-btn ghost"
            onClick={() => {
              clearCode(person.id);
              toast(`${person.name} chooses a new code`, { description: 'The next time they tap their name at the booth.' });
            }}
            data-new-code
          >
            New code
          </button>
          {person.superAdmin ? (
            <button
              type="button"
              className="st-btn ghost"
              disabled={supers <= 1}
              title={supers <= 1 ? 'Make someone else a super admin first: there is always at least one' : undefined}
              onClick={() => setSuperAdmin(person.id, false)}
              data-step-down
            >
              {you ? 'Step down as super admin' : `Step ${person.name} down`}
            </button>
          ) : (
            <button
              type="button"
              className="st-btn ghost"
              disabled={supers >= MAX_SUPER_ADMINS}
              title={supers >= MAX_SUPER_ADMINS ? 'There are two super admins already: one steps down first' : undefined}
              onClick={() => setSuperAdmin(person.id, true)}
              data-make-super
            >
              Make a super admin
            </button>
          )}
          <button
            type="button"
            className="st-btn ghost"
            disabled={!!removal}
            title={removal === 'last-super-admin' ? 'The last super admin stays' : removal === 'at-booth' ? 'They are at the booth now: Switch first' : undefined}
            onClick={() => {
              removePerson(person.id);
              onBack();
            }}
            data-remove-person
          >
            Remove {person.name}
          </button>
        </span>
      </div>
      <div>
        <h3 className="pp-h" style={{ fontSize: 22 }}>
          What {person.name} can change
        </h3>
        <p className="pp-sub">{person.superAdmin ? 'A super admin changes everything, and adds people and roles.' : 'Start from a role, then change any part. Everyone can see every page; this decides what they can change.'}</p>
      </div>
      {!person.superAdmin && (
        <div className="pp-grid">
          <div className="pp-presets" role="radiogroup" aria-label="Start from a role">
            <b>Start from a role</b>
            {PRESETS.map((p) => (
              <button key={p.id} type="button" role="radio" aria-checked={person.preset === p.id} className="pp-preset" onClick={() => setPreset(person.id, p.id)} data-preset={p.id}>
                <b>{p.label}</b>
                <span>{p.desc}</span>
              </button>
            ))}
          </div>
          <List label={`What ${person.name} can change`}>
            {PARTS.map((part) => (
              <Row key={part.id} title={part.label} desc={part.desc} data-part-row={part.id}>
                {ALWAYS.includes(part.id) ? (
                  <span className="pp-always">Always</span>
                ) : (
                  <Seg
                    label={part.label}
                    options={[
                      { id: 'see', label: 'See' },
                      { id: 'change', label: 'Change' },
                    ]}
                    value={person.parts[part.id] ?? 'see'}
                    onChange={(level) => setPart(person.id, part.id, level)}
                  />
                )}
              </Row>
            ))}
          </List>
        </div>
      )}
      <Note icon={Info}>
        <b>{person.name}’s code: 4 digits.</b> {person.codeHash ? 'Only they know it. If they forget it, press New code and they choose another at the booth.' : 'They choose it the next time they tap their name at the booth.'}
      </Note>
    </div>
  );
};

/** Screen 5: every change for 30 days, with Put it back */
const WhoChangedWhat = ({ onBack }: { onBack: () => void }) => {
  const { people } = usePeople();
  const [log, setLog] = useState<Change[] | null>(null);
  const [filter, setFilter] = useState<'all' | 'settings' | 'content'>('all');
  useEffect(() => {
    const read = () => void loadLog().then((l) => setLog([...l]));
    read();
    window.addEventListener(LOG_CHANGED, read);
    return () => window.removeEventListener(LOG_CHANGED, read);
  }, []);
  const shown = useMemo(
    () =>
      (log ?? [])
        .filter((c) => (filter === 'all' ? true : filter === 'content' ? c.part === 'services' || c.part === 'songs' || c.part === 'media' : !['services', 'songs', 'media'].includes(c.part)))
        .slice()
        .reverse(),
    [log, filter],
  );
  const when = (iso: string) => {
    const d = new Date(iso);
    return `${d.toLocaleDateString(undefined, { weekday: 'short' })} ${d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`;
  };
  return (
    <div className="st-page" data-who-changed-what>
      <div className="pp-row" style={{ justifyContent: 'space-between' }}>
        <button type="button" className="st-btn ghost" onClick={onBack} data-back-to-people>
          ‹ People and roles
        </button>
        <Seg
          label="Show"
          options={[
            { id: 'all', label: 'Everyone' },
            { id: 'settings', label: 'Settings' },
            { id: 'content', label: 'Songs and services' },
          ]}
          value={filter}
          onChange={(id) => setFilter(id as typeof filter)}
        />
      </div>
      <div>
        <h3 className="pp-h" style={{ fontSize: 22 }}>Who changed what</h3>
        <p className="pp-sub">The last 30 days on this computer. What was shown on the screens isn’t listed here; changes are.</p>
      </div>
      {log === null ? (
        <p className="st-hint">Reading the list…</p>
      ) : !shown.length ? (
        <p className="st-hint">Nothing changed yet{filter === 'all' ? '' : ' of this kind'}.</p>
      ) : (
        <List>
          {shown.map((c) => {
            const who = people.people.find((p) => p.id === c.personId);
            return (
              <div key={c.id} className="pp-log" data-change={c.what}>
                <time dateTime={c.at}>{when(c.at)}</time>
                {who ? <Avatar person={who} size={36} /> : <span className="pp-av pp-app" style={{ width: 36, height: 36, fontSize: 12 }} aria-hidden="true">{c.by.slice(0, 2).toUpperCase()}</span>}
                <span>
                  <span className="t">{sentence(c)}</span>
                  <span className="d">{c.putBack ? `${c.detail ? `${c.detail} · ` : ''}Put back by ${c.putBack}` : c.detail}</span>
                </span>
                {c.undo && !c.putBack ? (
                  <button
                    type="button"
                    className="st-btn ghost"
                    onClick={async () => {
                      const result = await putBack(c);
                      if (result === 'done') toast('Put back', { description: sentence(c) });
                      else if (result === 'changed-since') toast.warning('It has changed since', { description: 'Putting this back would undo a later change. Change it by hand instead.' });
                      else toast.warning('This one can’t be put back here');
                    }}
                    data-put-back
                  >
                    Put it back
                  </button>
                ) : (
                  <span />
                )}
              </div>
            );
          })}
        </List>
      )}
      <p className="st-hint">Put it back undoes that one change, if nothing has changed it since.</p>
    </div>
  );
};

/** Off: what it is, and turning it on makes this person the first super admin */
const TurnOn = () => {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [again, setAgain] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const go = async () => {
    if (!name.trim()) return setProblem('Type your name.');
    if (!isCode(code)) return setProblem('Your code is 4 digits.');
    if (tooEasy(code)) return setProblem('Choose one that is harder to guess (not 1234 or 1111).');
    if (code !== again) return setProblem('The two codes aren’t the same.');
    setProblem(null);
    await turnOn(name, code);
    toast('Ask who is at the booth is on', { description: `${name.trim()} is the first super admin. Add the people who use this booth.` });
  };
  return (
    <div className="st-page" data-people-off>
      <Section>
        <List>
          <Row title="Ask who is at the booth" desc="Off: anyone can change anything, as now. On: each person taps their name and types a 4-digit code, and changes only what their role looks after.">
            <Toggle checked={open} label="Ask who is at the booth" onChange={setOpen} id="people-enabled" />
          </Row>
        </List>
      </Section>
      {open && (
        <Section title="You become the first super admin" data-turn-on>
          <div className="st-field">
            <span className="lbl">Your name</span>
            <input className="st-input" style={{ flex: 1 }} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Pastor Daniel" data-your-name autoFocus />
          </div>
          <div className="st-field">
            <span className="lbl">Your code</span>
            <input className="st-input" type="password" inputMode="numeric" autoComplete="off" maxLength={4} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} placeholder="4 digits" data-your-code />
            <input className="st-input" type="password" inputMode="numeric" autoComplete="off" maxLength={4} value={again} onChange={(e) => setAgain(e.target.value.replace(/\D/g, ''))} placeholder="The same again" onKeyDown={(e) => e.key === 'Enter' && void go()} data-your-code-again />
          </div>
          {problem && <p className="st-field-problem" role="alert">{problem}</p>}
          <div className="pp-row" style={{ marginTop: 10 }}>
            <button type="button" className="st-btn primary" onClick={() => void go()} data-turn-on-go>
              Turn on and add people
            </button>
            <button type="button" className="st-btn ghost" onClick={() => setOpen(false)}>
              Not now
            </button>
          </div>
        </Section>
      )}
      <Note icon={Info}>
        <b>How it works.</b> Everyone sees every page; each person changes only the parts their role looks after. Live, Clear, Logo and alerts are never locked, so the service never waits. At most two super admins add people and set new codes. It all stays on this computer and works with no internet.
      </Note>
    </div>
  );
};
