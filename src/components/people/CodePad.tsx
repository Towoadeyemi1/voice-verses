import { ReactNode, useEffect, useRef, useState } from 'react';
import { CODE_LENGTH } from '@/lib/people';
import type { Person } from '@/lib/people';

export const Avatar = ({ person, size = 44 }: { person: Pick<Person, 'name' | 'colour'>; size?: number }) => (
  <span className="pp-av" style={{ background: person.colour, width: size, height: size, fontSize: Math.round(size * 0.34) }} aria-hidden="true">
    {initialsOf(person.name)}
  </span>
);

const initialsOf = (name: string) => {
  const words = name.replace(/[^\p{L}\p{N} ]/gu, ' ').split(/\s+/).filter(Boolean);
  if (!words.length) return '?';
  return words.length === 1 ? words[0].slice(0, 2).toUpperCase() : (words[0][0] + words[words.length - 1][0]).toUpperCase();
};

/**
 * The 4-digit pad (approved mock-up docs/design/roles.html, screen 1): dots for what is typed, big
 * keys, and the keyboard too. Keys typed here never reach the live screen (Space would take).
 * `onCode` answers with a problem to show, or null when the code was right.
 */
export const CodePad = ({
  head,
  label,
  onCode,
  onCancel,
  wait = 0,
}: {
  head: ReactNode;
  /** What to type, under the name: "Your 4-digit code", "Choose a 4-digit code"… */
  label: string;
  onCode: (code: string) => Promise<string | null>;
  onCancel?: () => void;
  /** Seconds to wait before typing again (after 5 wrong codes) */
  wait?: number;
}) => {
  const [code, setCode] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [left, setLeft] = useState(wait);
  const busyRef = useRef(false);

  useEffect(() => setLeft(wait), [wait]);
  useEffect(() => {
    if (left <= 0) return;
    const t = window.setTimeout(() => setLeft((n) => n - 1), 1000);
    return () => window.clearTimeout(t);
  }, [left]);

  const codeRef = useRef('');
  const type = (next: string) => {
    codeRef.current = next;
    setCode(next);
  };
  const press = (key: string) => {
    if (busyRef.current || left > 0) return;
    if (key === 'back') return type(codeRef.current.slice(0, -1));
    if (!/^\d$/.test(key)) return;
    setProblem(null);
    const next = (codeRef.current + key).slice(0, CODE_LENGTH);
    type(next);
    if (next.length < CODE_LENGTH) return;
    busyRef.current = true;
    setBusy(true);
    void onCode(next).then((p) => {
      busyRef.current = false;
      setBusy(false);
      type('');
      setProblem(p);
    });
  };

  // Typing on the keyboard works too; nothing typed here reaches the live screen behind
  const pressRef = useRef(press);
  pressRef.current = press;
  const cancelRef = useRef(onCancel);
  cancelRef.current = onCancel;
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) return;
      if (/^\d$/.test(e.key)) pressRef.current(e.key);
      else if (e.key === 'Backspace') pressRef.current('back');
      else if (e.key === 'Escape' && cancelRef.current) cancelRef.current();
      else if (e.key === 'Tab' || e.key === 'Enter') return;
      else return;
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener('keydown', key, true);
    return () => window.removeEventListener('keydown', key, true);
  }, []);

  return (
    <div className="pp-pad" data-code-pad>
      {head}
      <span className="pp-label">{label}</span>
      <span className="pp-dots" role="img" aria-label={`${code.length} of ${CODE_LENGTH} digits typed`}>
        {Array.from({ length: CODE_LENGTH }, (_, i) => (
          <i key={i} className={i < code.length ? 'on' : ''} />
        ))}
      </span>
      <p className={`pp-problem ${problem || left > 0 ? '' : 'quiet'}`} role="status" aria-live="polite" data-code-problem>
        {left > 0 ? `Wait ${left} second${left === 1 ? '' : 's'}, then try again.` : busy ? 'Checking…' : problem ?? 'Or type it on the keyboard.'}
      </p>
      <div className="pp-keys" role="group" aria-label="Code keys">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((k) => (
          <button key={k} type="button" onClick={() => press(k)} disabled={left > 0} data-key={k}>
            {k}
          </button>
        ))}
        <button type="button" onClick={() => press('back')} aria-label="Delete the last digit" disabled={left > 0}>
          ⌫
        </button>
        <button type="button" onClick={() => press('0')} disabled={left > 0} data-key="0">
          0
        </button>
        {onCancel ? (
          <button type="button" onClick={onCancel} aria-label="Cancel">
            ✕
          </button>
        ) : (
          <span />
        )}
      </div>
    </div>
  );
};
