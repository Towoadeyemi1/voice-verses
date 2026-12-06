import { useRef, useState } from 'react';
import { createChurch, sendCode, verifyCode } from '@/lib/online/api';

/**
 * Signing in to Voice Verses Online (docs/design/online-start.html, screen 1): an email, then the
 * 6-digit code sent to it. No passwords anywhere. `cards` lays the steps side by side as on the
 * booth's Settings page; `stack` one under the other, for a phone.
 */
export function EmailCode({ layout, onSignedIn, email: given = '' }: { layout: 'cards' | 'stack'; onSignedIn: () => void; email?: string }) {
  const [email, setEmail] = useState(given);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<{ step: 1 | 2; text: string } | null>(null);
  const codeRef = useRef<HTMLInputElement>(null);
  const checking = useRef(false);

  const send = async () => {
    const e = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) {
      setProblem({ step: 1, text: 'Type your email, like name@example.org.' });
      return;
    }
    setBusy(true);
    setProblem(null);
    try {
      await sendCode(e);
      setSentTo(e);
      setCode('');
      setTimeout(() => codeRef.current?.focus(), 0);
    } catch (err) {
      setProblem({ step: 1, text: (err as Error).message });
    } finally {
      setBusy(false);
    }
  };

  const check = async (digits: string) => {
    if (!sentTo || digits.length !== 6 || checking.current) return;
    checking.current = true;
    setBusy(true);
    setProblem(null);
    try {
      await verifyCode(sentTo, digits);
      onSignedIn();
    } catch (err) {
      setProblem({ step: 2, text: (err as Error).message });
    } finally {
      checking.current = false;
      setBusy(false);
    }
  };

  const one = (
    <div className="on-card" data-online-step="email">
      <b>1 · Your email</b>
      <label className="on-field">
        Your email
        <input
          className="st-input"
          type="email"
          autoComplete="email"
          inputMode="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && void send()}
          aria-invalid={problem?.step === 1}
          aria-describedby="on-email-hint"
          data-online-email
        />
      </label>
      {problem?.step === 1 ? <p className="on-problem" role="alert" id="on-email-hint">{problem.text}</p> : <p className="on-hint" id="on-email-hint">No password. We email you a 6-digit code.</p>}
      <button type="button" className={`st-btn ${sentTo ? '' : 'primary'}`} onClick={() => void send()} disabled={busy} data-online-send>
        {sentTo ? 'Send a new code' : 'Send me a code'}
      </button>
    </div>
  );

  const two = (
    <div className="on-card" data-online-step="code">
      <b>2 · The code</b>
      {sentTo ? (
        <>
          <p className="on-hint">Type the 6 digits sent to {sentTo}. The email also has a button that signs you in on that device.</p>
          <input
            ref={codeRef}
            className="on-code"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9]*"
            maxLength={6}
            placeholder="······"
            aria-label="The 6-digit code"
            value={code}
            onChange={(e) => {
              const digits = e.target.value.replace(/\D/g, '').slice(0, 6);
              setCode(digits);
              if (digits.length === 6) void check(digits);
            }}
            aria-invalid={problem?.step === 2}
            data-online-code
          />
          {problem?.step === 2 && <p className="on-problem" role="alert">{problem.text}</p>}
          {busy && code.length === 6 && <p className="on-hint" role="status">Checking…</p>}
        </>
      ) : (
        <p className="on-hint">After you send it, the code comes to your email within a minute. Check the spam folder if it doesn’t.</p>
      )}
    </div>
  );

  if (layout === 'stack') return <div className="on-narrow">{sentTo ? two : one}{sentTo && <button type="button" className="st-btn ghost" onClick={() => setSentTo(null)}>Use another email</button>}</div>;
  return (
    <>
      {one}
      {two}
    </>
  );
}

/** Step 3: the church's name and yours; the first person is its first super admin */
export function YourChurch({ ready, onMade }: { ready: boolean; onMade: (churchId: string) => void }) {
  const [church, setChurch] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const label = church.trim() ? `Put ${church.trim()} online` : 'Put your church online';

  const make = async () => {
    if (!church.trim() || !name.trim()) {
      setProblem('Type your church’s name and yours.');
      return;
    }
    setBusy(true);
    setProblem(null);
    try {
      onMade(await createChurch(church, name));
    } catch (e) {
      setProblem((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="on-card" data-online-step="church">
      <b>3 · Your church</b>
      <label className="on-field">
        Your church’s name
        <input className="st-input" value={church} onChange={(e) => setChurch(e.target.value)} maxLength={120} disabled={!ready} data-online-church-name />
      </label>
      <label className="on-field">
        Your name, as your church knows you
        <input className="st-input" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} disabled={!ready} autoComplete="name" data-online-your-name />
      </label>
      {problem ? (
        <p className="on-problem" role="alert">{problem}</p>
      ) : (
        <p className="on-hint">{ready ? 'You are its first super admin. Already invited by your church? Open the link in your invitation instead.' : 'Sign in first (steps 1 and 2).'}</p>
      )}
      <button type="button" className="st-btn primary" onClick={() => void make()} disabled={!ready || busy} data-online-put-online>
        {label}
      </button>
    </div>
  );
}
