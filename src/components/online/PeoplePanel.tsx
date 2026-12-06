import { useCallback, useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import { toast } from 'sonner';
import { Loading, Problem } from '@/components/states';
import { Avatar } from '@/components/people/CodePad';
import {
  addWithoutPhone,
  invite,
  joinCode,
  letIn,
  newJoinCode,
  people as loadPeople,
  removeMember,
  sendInvitations,
  setRole,
  turnAway,
  withdrawInvitation,
  type Member,
  type MyChurch,
  type Role,
  type Sent,
} from '@/lib/online/api';
import { siteLink } from '@/lib/online/client';
import { colourFor, readInvites } from '@/lib/online/invites';

const day = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) : '');
const firstName = (name: string) => name.replace(/^(pastor|brother|sister|bro\.?|sis\.?|mama|papa|deacon|elder|dr\.?|mr\.?|mrs\.?|ms\.?)\s+/i, '').split(/\s+/)[0] || name;
const ROLE_WORDS: Record<Role, string> = { super_admin: 'super admin', admin: 'admin', member: '' };
const shortEmail = (e: string) => (e.length > 24 ? `${e.slice(0, 22)}…` : e);

/**
 * People (docs/design/online-start.html, screen 3): everyone who serves, with who has joined, who
 * hasn't yet, who was added by a leader, and who asked with the church's link; inviting by email
 * (a list pasted in, or the people at the booth), and the church's join link.
 */
export function PeoplePanel({ church, boothNames = [] }: { church: MyChurch; boothNames?: string[] }) {
  const [list, setList] = useState<Member[] | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [inviteText, setInviteText] = useState('');

  const reload = useCallback(async () => {
    try {
      setList(await loadPeople(church.churchId));
      setFailed(null);
    } catch (e) {
      setFailed((e as Error).message);
    }
  }, [church.churchId]);
  useEffect(() => {
    void reload();
  }, [reload]);

  const act = async (what: () => Promise<unknown>, done?: string) => {
    try {
      await what();
      if (done) toast.success(done);
    } catch (e) {
      toast.error((e as Error).message);
    }
    await reload();
  };

  const nameOf = (id: string | null) => list?.find((m) => m.id === id)?.name ?? 'a leader';
  const order: Record<string, number> = { asked: 0, joined: 1, invited: 2, added: 3 };
  const sorted = [...(list ?? [])].sort((a, b) => order[a.status] - order[b.status] || a.name.localeCompare(b.name));
  const notOnline = boothNames.filter((n) => !(list ?? []).some((m) => m.name.toLowerCase() === n.toLowerCase()));

  return (
    <div className="on-pair">
      <div className="on-list" data-online-people aria-live="polite">
        {failed ? (
          <Problem title="The people didn’t load" text={failed} action={{ label: 'Try again', onClick: () => void reload() }} />
        ) : !list ? (
          <div style={{ padding: 16 }}>
            <Loading label="Loading the people" rows={4} />
          </div>
        ) : (
          sorted.map((m) => (
            <PersonRow
              key={m.id}
              m={m}
              me={m.id === church.memberId}
              church={church}
              answeredBy={nameOf(m.answeredBy)}
              open={open === m.id}
              onOpen={() => setOpen(open === m.id ? null : m.id)}
              act={act}
            />
          ))
        )}
      </div>
      <div className="on-side">
        <InvitePeople church={church} text={inviteText} setText={setInviteText} known={(list ?? []).map((m) => m.email ?? '').filter(Boolean)} onSent={() => void reload()} />
        {notOnline.length > 0 && (
          <div className="on-card" data-online-from-booth>
            <span className="t">The people at the booth</span>
            <span className="d">
              {notOnline.length === 1 ? '1 person signs in' : `${notOnline.length} people sign in`} at the booth (People and roles) and {notOnline.length === 1 ? 'isn’t' : 'aren’t'} here yet. Invite them with their names already in; add each one’s email.
            </span>
            <button type="button" className="st-btn soft" onClick={() => setInviteText((t) => `${t.trim() ? `${t.trim()}\n` : ''}${notOnline.map((n) => `${n}, `).join('\n')}`)} data-online-invite-booth>
              Invite the {notOnline.length === 1 ? 'one' : notOnline.length} from the booth
            </button>
          </div>
        )}
        <AddWithoutPhone church={church} onAdded={() => void reload()} />
        <JoinLink church={church} />
      </div>
    </div>
  );
}

function PersonRow({
  m,
  me,
  church,
  answeredBy,
  open,
  onOpen,
  act,
}: {
  m: Member;
  me: boolean;
  church: MyChurch;
  answeredBy: string;
  open: boolean;
  onOpen: () => void;
  act: (what: () => Promise<unknown>, done?: string) => Promise<void>;
}) {
  const [sure, setSure] = useState(false);
  const isSuper = church.role === 'super_admin';
  const isAdmin = church.role !== 'member';
  const canChange = !me && m.status === 'joined' && (isSuper || (isAdmin && m.role === 'member'));
  const desc =
    m.status === 'joined'
      ? [ROLE_WORDS[m.role], me ? 'you' : '', `joined ${day(m.joinedAt)}`].filter(Boolean).join(' · ')
      : m.status === 'invited'
        ? `invited ${day(m.createdAt)}${m.email ? ` to ${shortEmail(m.email)}` : ''}`
        : m.status === 'added'
          ? `no phone: ${answeredBy} answers for them`
          : `Asked to join with the church’s link · ${day(m.createdAt)}`;

  return (
    <>
      <div className="on-person" data-online-person={m.name} data-status={m.status}>
        <Avatar person={{ name: m.name, colour: colourFor(m.name) }} size={40} />
        <span>
          <span className="t">{m.name}</span>
          <span className="d">{desc}</span>
        </span>
        {m.status === 'joined' && <span className="st-pill">Joined</span>}
        {m.status === 'invited' && <span className="st-pill warn">Not joined yet</span>}
        {m.status === 'added' && <span className="st-pill">Added by a leader</span>}
        {m.status === 'asked' ? (
          <span className="acts">
            <button type="button" className="st-btn primary" onClick={() => void act(() => letIn(m.id), `${m.name} is in`)} data-online-let-in>
              Let {firstName(m.name)} in
            </button>
            <button type="button" className="st-btn ghost" onClick={() => void act(() => turnAway(m.id))} data-online-turn-away>
              No
            </button>
          </span>
        ) : m.status === 'invited' ? (
          <span className="acts">
            <button
              type="button"
              className="st-btn ghost"
              onClick={() =>
                void act(async () => {
                  const [r] = await sendInvitations(church.churchId, [m.id]);
                  if (r?.sent === 'not-sent') throw new Error(r.why ?? 'The invitation couldn’t be sent.');
                }, `Invitation sent again to ${m.email ?? m.name}`)
              }
              data-online-send-again
            >
              Send again
            </button>
            <button type="button" className="st-btn ghost" onClick={() => void act(() => withdrawInvitation(m.id), `${m.name}’s invitation is taken back`)} data-online-withdraw>
              Take back
            </button>
          </span>
        ) : canChange ? (
          <span className="acts">
            <button type="button" className="st-btn ghost" aria-expanded={open} onClick={onOpen} data-online-change>
              Change
            </button>
          </span>
        ) : (
          <span />
        )}
      </div>
      {open && canChange && (
        <div className="on-more" data-online-more>
          {isSuper && (
            <div className="row" role="group" aria-label={`${m.name}’s role`}>
              {(['member', 'admin', 'super_admin'] as Role[]).map((r) => (
                <button key={r} type="button" className={`st-btn ${m.role === r ? 'soft' : 'ghost'}`} aria-pressed={m.role === r} onClick={() => void act(() => setRole(m.id, r), `${m.name} is ${r === 'member' ? 'not an admin' : `a${r === 'admin' ? 'n admin' : ' super admin'}`}`)} data-online-role={r}>
                  {r === 'member' ? 'Not an admin' : r === 'admin' ? 'Admin' : 'Super admin'}
                </button>
              ))}
            </div>
          )}
          <p className="on-hint">Super admins (at most two) and admins run the church online: teams, leaders and people. Leaders run their own team.</p>
          <div className="row">
            {sure ? (
              <>
                <span className="on-hint" style={{ color: 'var(--s-ink)' }}>Take {m.name} off {church.name}? Their name stays on what they served.</span>
                <button type="button" className="st-btn" onClick={() => void act(() => removeMember(m.id), `${m.name} is off ${church.name}`)} data-online-remove-yes>
                  Take off
                </button>
                <button type="button" className="st-btn ghost" onClick={() => setSure(false)}>
                  Keep
                </button>
              </>
            ) : (
              <button type="button" className="st-btn ghost" onClick={() => setSure(true)} data-online-remove>
                Take {firstName(m.name)} off {church.name}
              </button>
            )}
          </div>
        </div>
      )}
    </>
  );
}

function InvitePeople({ church, text, setText, known, onSent }: { church: MyChurch; text: string; setText: (t: string) => void; known: string[]; onSent: () => void }) {
  const read = useMemo(() => readInvites(text, known), [text, known]);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState<Sent[] | null>(null);
  const n = read.people.length;

  const send = async () => {
    setBusy(true);
    try {
      const out = await invite(church, read.people);
      setSent(out);
      const failed = out.filter((o) => o.sent === 'not-sent');
      setText(failed.map((f) => `${f.name}, ${f.email}`).join('\n'));
      onSent();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="on-card" data-online-invite>
      <span className="t">Invite people</span>
      <span className="d">Names and emails, one per line, or pasted from a spreadsheet. They join with one tap from the email, with no password.</span>
      <label className="on-field">
        Names and emails
        <textarea className="st-input" value={text} onChange={(e) => (setText(e.target.value), setSent(null))} placeholder={'For example:\nTobi, tobi@example.org\nBrother Peter, peter@example.org'} data-online-invite-text />
      </label>
      {read.problems.length > 0 && (
        <ul className="on-sent" data-online-invite-problems>
          {read.problems.slice(0, 5).map((p, i) => (
            <li key={i}>
              <b>{p.line}</b>: {p.why}
            </li>
          ))}
        </ul>
      )}
      {sent && (
        <ul className="on-sent" role="status" data-online-sent>
          {sent.map((s) => (
            <li key={s.email}>
              <b>{s.name}</b>: {s.sent === 'invitation' ? `invitation sent to ${s.email}` : s.sent === 'code' ? `already has Voice Verses Online; a sign-in code was sent to ${s.email}` : s.why}
            </li>
          ))}
        </ul>
      )}
      <button type="button" className="st-btn primary" disabled={!n || busy} onClick={() => void send()} data-online-send-invites>
        {busy ? 'Sending…' : n ? `Send ${n === 1 ? '1 invitation' : `${n} invitations`}` : 'Send invitations'}
      </button>
    </div>
  );
}

function AddWithoutPhone({ church, onAdded }: { church: MyChurch; onAdded: () => void }) {
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const add = async () => {
    if (!name.trim()) return;
    setBusy(true);
    try {
      await addWithoutPhone(church, name);
      toast.success(`${name.trim()} is added. You answer for them.`);
      setName('');
      onAdded();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="on-card" data-online-add-without>
      <span className="t">Add someone without a phone</span>
      <span className="d">You answer for them: when they serve, and the days they’re away.</span>
      <label className="on-field">
        Their name
        <input className="st-input" value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && void add()} maxLength={80} data-online-add-name />
      </label>
      <button type="button" className="st-btn" disabled={!name.trim() || busy} onClick={() => void add()} data-online-add>
        Add {name.trim() ? firstName(name.trim()) : 'them'}
      </button>
    </div>
  );
}

function JoinLink({ church }: { church: MyChurch }) {
  const [code, setCode] = useState<string | null>(null);
  const [qr, setQr] = useState<string | null>(null);
  const [sure, setSure] = useState(false);
  const link = code ? siteLink(`/online/join/${code}`) : null;

  useEffect(() => {
    let live = true;
    joinCode(church.churchId).then((c) => live && setCode(c), () => {});
    return () => {
      live = false;
    };
  }, [church.churchId]);
  useEffect(() => {
    if (!link) return;
    let live = true;
    void QRCode.toDataURL(link, { errorCorrectionLevel: 'M', margin: 2, width: 264, color: { dark: '#111111', light: '#ffffff' } }).then((u) => live && setQr(u));
    return () => {
      live = false;
    };
  }, [link]);

  if (!link) return null;
  return (
    <div className="on-card" data-online-join-link={link}>
      <div className="on-share">
        <span className="on-qr">{qr && <img src={qr} alt={`QR code for ${church.name}’s join link`} />}</span>
        <span>
          <span className="t" style={{ display: 'block' }}>The church’s join link</span>
          <span className="d">On the screen or in the bulletin. Anyone can ask to join; a super admin, admin or leader lets them in.</span>
        </span>
      </div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <button
          type="button"
          className="st-btn ghost"
          onClick={() => void navigator.clipboard?.writeText(link).then(() => toast.success('The join link is copied'), () => toast.error('Couldn’t copy. Select the link and copy it.'))}
          data-online-copy-link
        >
          Copy the link
        </button>
        {church.role === 'super_admin' &&
          (sure ? (
            <>
              <button type="button" className="st-btn" onClick={() => void newJoinCode(church.churchId).then((c) => (setCode(c), setSure(false), toast.success('A new join link. The old one no longer works.')), (e) => toast.error((e as Error).message))} data-online-new-link-yes>
                Make a new link
              </button>
              <button type="button" className="st-btn ghost" onClick={() => setSure(false)}>
                Keep this one
              </button>
            </>
          ) : (
            <button type="button" className="st-btn ghost" onClick={() => setSure(true)} data-online-new-link>
              New link
            </button>
          ))}
      </div>
      {sure && <p className="on-hint">The old link stops working. People who already joined stay in.</p>}
    </div>
  );
}
