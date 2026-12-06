import { useEffect, useRef, useState } from 'react';
import { Info } from 'lucide-react';
import { chooseCodeAndSignIn, describe, loadPeople, namesList, signIn, SWITCH_REQUESTED, tooEasy, waitLeft, type Person } from '@/lib/people';
import { useHoldKeys, usePeople } from './usePeople';
import { boothOrder, loadToday, servicesNow, TODAY_CHANGED } from '@/lib/online/todayWords';
import { Avatar, CodePad } from './CodePad';
import './people.css';

/**
 * Who is at the booth? (1.19.38, approved mock-up docs/design/roles.html, screen 1). Over the
 * operator window when Ask who is at the booth is on and nobody has signed in, or after Switch.
 * The output windows carry on underneath: switching person never stops or clears the screens.
 */
export const BoothPeople = () => {
  const { people, me } = usePeople();
  const [switching, setSwitching] = useState(false);

  useEffect(() => {
    const ask = () => setSwitching(true);
    window.addEventListener(SWITCH_REQUESTED, ask);
    return () => window.removeEventListener(SWITCH_REQUESTED, ask);
  }, []);
  useEffect(() => {
    if (!people.enabled) setSwitching(false);
  }, [people.enabled]);

  if (!people.enabled || !people.people.length) return null;
  if (me && !switching) return null;
  return <WhoIsHere stayAs={switching ? me : null} onDone={() => setSwitching(false)} />;
};

const WhoIsHere = ({ stayAs, onDone }: { stayAs: Person | null; onDone: () => void }) => {
  const { people } = usePeople();
  useHoldKeys();
  const first = useRef<HTMLButtonElement>(null);
  useEffect(() => first.current?.focus(), []);
  const [chosenId, setChosenId] = useState<string | null>(null);
  const chosen = people.people.find((p) => p.id === chosenId) ?? null;
  const supers = people.people.filter((p) => p.superAdmin).map((p) => p.name);
  // Who serves today (kept from Voice Verses Online, D57) first, then a super admin, then everyone else
  const [today, setToday] = useState(() => servicesNow(loadToday()).flatMap((s) => s.people));
  useEffect(() => {
    const kept = () => setToday(servicesNow(loadToday()).flatMap((s) => s.people));
    window.addEventListener(TODAY_CHANGED, kept);
    return () => window.removeEventListener(TODAY_CHANGED, kept);
  }, []);
  const list = boothOrder([...people.people.filter((p) => p.superAdmin), ...people.people.filter((p) => !p.superAdmin)], today);

  return (
    <div className="vvs pp-overlay" role="dialog" aria-modal="true" aria-labelledby="pp-who-title" data-who-is-here>
      <div className="pp-top">
        <span className="pp-top-title">Voice Verses · the booth</span>
        <span className="pp-pill">No internet needed</span>
        {stayAs && (
          <button type="button" className="st-btn ghost" onClick={onDone} data-stay>
            Stay as {stayAs.name}
          </button>
        )}
      </div>
      <div className="pp-main">
        <div>
          <h2 id="pp-who-title" className="pp-h">Who is at the booth?</h2>
          <p className="pp-sub">Tap your name and type your code. You’ll see everything, and change only what your role looks after. What is on the screens stays on.</p>
        </div>
        <div className="pp-signin">
          <div className="pp-col">
            <div className="pp-people" role="list">
              {list.map(({ person: p, serving }, i) => (
                <button key={p.id} ref={i === 0 ? first : undefined} type="button" role="listitem" className="pp-person" aria-pressed={p.id === chosenId} onClick={() => setChosenId(p.id)} data-person={p.name} data-serving-today={serving || undefined}>
                  <Avatar person={p} />
                  <span>
                    <b>{p.name}</b>
                    <span>{serving ? `${serving} · ${describe(p)}` : describe(p)}</span>
                  </span>
                </button>
              ))}
            </div>
            <div className="st-note">
              <Info aria-hidden="true" />
              <span>
                <b>Not on the list, or forgot your code?</b> Ask {namesList(supers)}. They add people and set new codes.
              </span>
            </div>
          </div>
          {chosen ? <PadFor key={chosen.id} person={chosen} onCancel={() => setChosenId(null)} onSignedIn={onDone} /> : <div className="pp-pad pp-pad-empty">Tap your name to type your code.</div>}
        </div>
      </div>
    </div>
  );
};

/** The pad for one person: their code, or choosing one the first time */
const PadFor = ({ person, onCancel, onSignedIn }: { person: Person; onCancel: () => void; onSignedIn: () => void }) => {
  const [first, setFirst] = useState<string | null>(null);
  const choosing = !person.codeHash;
  const head = (
    <>
      <Avatar person={person} size={64} />
      <b className="pp-name">{person.name}</b>
    </>
  );

  if (choosing) {
    return (
      <CodePad
        key={first ? 'again' : 'choose'}
        head={head}
        label={first ? 'Type the same code again' : 'Choose your 4-digit code. Only you will know it.'}
        onCancel={onCancel}
        onCode={async (code) => {
          if (!first) {
            if (tooEasy(code)) return 'Choose one that is harder to guess (not 1234 or 1111).';
            setFirst(code);
            return null;
          }
          if (code !== first) {
            setFirst(null);
            return 'Those weren’t the same. Choose your code again.';
          }
          await chooseCodeAndSignIn(person.id, code);
          onSignedIn();
          return null;
        }}
      />
    );
  }
  const fresh = loadPeople().people.find((p) => p.id === person.id) ?? person;
  return (
    <CodePad
      head={head}
      label="Your 4-digit code"
      wait={waitLeft(fresh)}
      onCancel={onCancel}
      onCode={async (code) => {
        const result = await signIn(person.id, code);
        if (result.ok) {
          onSignedIn();
          return null;
        }
        if (result.wait) return `Wait ${result.wait} seconds, then try again.`;
        return `That isn’t ${person.name}’s code.${result.triesLeft ? ` ${result.triesLeft} ${result.triesLeft === 1 ? 'try' : 'tries'} left before a minute’s wait.` : ''}`;
      }}
    />
  );
};
