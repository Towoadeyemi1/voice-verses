import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { Empty, Loading, Problem } from '@/components/states';
import { Avatar } from '@/components/people/CodePad';
import type { MyChurch } from '@/lib/online/api';
import { colourFor } from '@/lib/online/invites';
import { events as loadEvents, names as loadNames, places as loadPlaces, runsTeam, teams as loadTeams, type Team } from '@/lib/online/teams';
import { dayOf, shortDay, type OnlineEvent, type Place } from '@/lib/online/schedule';
import { groups as loadGroups, sendGroupMessage } from '@/lib/online/groups';
import type { Group } from '@/lib/online/groupWords';
import { answerMessage, messages as loadMessages, readMessage, remind, removeMessage, reply as sendReply, runSheetOf, sendMessage, setPinned } from '@/lib/online/messages';
import {
  emailWords,
  plural,
  readWords,
  recipientsFor,
  runSheetLines,
  sentWhen,
  threads,
  toWords,
  type Message,
  type Recipient,
  type SentTo,
} from '@/lib/online/messageWords';

const say = (e: unknown) => toast.error((e as Error).message);

interface Board {
  teams: Team[];
  /** The groups this person sees (D58): every one for an admin, the ones they are in otherwise */
  groups: Group[];
  messages: Message[];
  recipients: Recipient[];
  names: Record<string, string>;
  events: OnlineEvent[];
  /** The places of teams this person runs, for "Send to 5 people" */
  places: Place[];
}

/**
 * Messages to a team (approved mock-up docs/design/serving-teams.html, screen 4; D55): write once,
 * each person reads it in the app and by email if they chose; the writer and the team's leaders
 * see who read it, who is coming, and remind those who haven't read it. Replies go to everyone the
 * message went to.
 */
export function MessageBoard({ church, teamId }: { church: MyChurch; teamId?: string }) {
  const [params, setParams] = useSearchParams();
  const chosenTeam = teamId ?? params.get('team') ?? '';
  const chosenGroup = teamId ? '' : params.get('group') ?? '';
  const isAdmin = church.role !== 'member';
  const [board, setBoard] = useState<Board | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const fresh = useRef<Set<string>>(new Set());

  const load = useCallback(async () => {
    try {
      const now = Date.now();
      const [t, g, m, nm, ev] = await Promise.all([
        loadTeams(church.churchId),
        loadGroups(church.churchId).catch(() => [] as Group[]),
        loadMessages({ churchId: church.churchId, teamId: chosenTeam || undefined, groupId: chosenGroup || undefined }),
        loadNames(church.churchId),
        loadEvents(church.churchId, new Date(now - 35 * 86_400_000), new Date(now + 120 * 86_400_000)),
      ]);
      const running = chosenGroup ? [] : t.filter((x) => runsTeam(church, x) && (!chosenTeam || x.id === chosenTeam));
      const pl = running.length ? (await Promise.all(running.map((x) => loadPlaces({ teamId: x.id, eventIds: ev.filter((e) => new Date(e.startsAt).getTime() > now).map((e) => e.id) })))).flat() : [];
      // Shown now: read now (what was new keeps its "New" until the page is left)
      const mineUnread = m.recipients.filter((r) => r.memberId === church.memberId && !r.readAt).map((r) => r.messageId);
      for (const id of mineUnread) fresh.current.add(id);
      const tops = new Set(mineUnread.map((id) => m.messages.find((x) => x.id === id)).filter(Boolean).map((x) => x!.replyTo ?? x!.id));
      await Promise.all([...tops].map((id) => readMessage(id).catch(() => undefined)));
      setBoard({ teams: t, groups: g, messages: m.messages, recipients: m.recipients, names: nm, events: ev, places: pl });
      setProblem(null);
    } catch (e) {
      setProblem((e as Error).message);
    }
  }, [church, chosenTeam, chosenGroup]);
  useEffect(() => {
    void load();
  }, [load]);

  const team = board?.teams.find((t) => t.id === chosenTeam) ?? null;
  const group = board?.groups.find((g) => g.id === chosenGroup) ?? null;
  const runs = (!!team && runsTeam(church, team)) || (!!group && isAdmin);
  const myTeams = board ? board.teams.filter((t) => runsTeam(church, t) || t.people.some((p) => p.memberId === church.memberId)) : [];
  const myGroups = board?.groups ?? [];
  const shown = board ? threads(board.messages.filter((m) => (!chosenTeam || m.teamId === chosenTeam) && (!chosenGroup || m.groupId === chosenGroup))) : [];

  // From an email: open on that message
  const focus = params.get('m');
  useEffect(() => {
    if (!focus || !board) return;
    document.querySelector(`[data-online-message="${focus}"]`)?.scrollIntoView({ block: 'center' });
  }, [focus, board]);

  if (problem) return <Problem title="Messages didn’t load" text={problem} action={{ label: 'Try again', onClick: () => void load() }} />;
  if (!board) return <Loading label="Opening messages" rows={3} />;

  return (
    <>
      {!teamId && (
        <div className="on-head">
          <span>
            <h1 className="on-h">{team ? `Messages to the ${team.name} team` : group ? `Messages to ${group.name}` : 'Messages'}</h1>
            <p className="on-sub">
              {runs ? 'Write once; each person gets it the way they chose. You see who has read it.' : group ? `To everyone in ${group.name}, and the replies.` : 'From your teams’ leaders, and the replies. Each team sees only its own.'}
            </p>
          </span>
          {myTeams.length + myGroups.length > 1 && (
            <span className="st-seg on-seg" role="group" aria-label="Which team or group">
              <button type="button" aria-pressed={!chosenTeam && !chosenGroup} onClick={() => setParams({})} data-online-msg-team="">
                {myGroups.length ? 'All' : 'All my teams'}
              </button>
              {myTeams.map((t) => (
                <button key={t.id} type="button" aria-pressed={chosenTeam === t.id} onClick={() => setParams({ team: t.id })} data-online-msg-team={t.name}>
                  {t.name}
                </button>
              ))}
              {myGroups.map((g) => (
                <button key={g.id} type="button" aria-pressed={chosenGroup === g.id} onClick={() => setParams({ group: g.id })} data-online-msg-group={g.name}>
                  {g.name}
                </button>
              ))}
            </span>
          )}
        </div>
      )}
      <div className={runs ? 'on-pair' : 'on-narrow'} style={runs ? undefined : { width: '100%', maxWidth: 720, margin: 0 }}>
        <div className="on-msgs" data-online-messages>
          {shown.length === 0 ? (
            <Empty
              title="No messages yet"
              text={
                group
                  ? runs
                    ? `Write once to everyone in ${group.name}.`
                    : `When someone writes to ${group.name}, it shows here.`
                  : runs
                    ? 'Write to the whole team, everyone serving at one service, one position or the leaders.'
                    : 'When a leader writes to your team, it shows here and, if you chose, comes by email.'
              }
            />
          ) : (
            shown.map((t) => (
              <Thread
                key={t.message.id}
                church={church}
                board={board}
                message={t.message}
                replies={t.replies}
                isNew={fresh.current.has(t.message.id) || t.replies.some((r) => fresh.current.has(r.id))}
                showTeam={!chosenTeam && !chosenGroup && myTeams.length + myGroups.length > 1}
                onChanged={() => void load()}
              />
            ))
          )}
        </div>
        {runs && team && <Compose church={church} team={team} board={board} to={params.get('to')} onSent={() => void load()} />}
        {runs && group && <GroupCompose group={group} board={board} onSent={() => void load()} />}
      </div>
      {!teamId && !chosenTeam && !chosenGroup && (myTeams.some((t) => runsTeam(church, t)) || (isAdmin && myGroups.length > 0)) && (
        <p className="on-hint">{isAdmin && myGroups.length ? 'To write to a team or a group, choose it above.' : 'To write to a team, choose it above.'}</p>
      )}
    </>
  );
}

function Thread({ church, board, message, replies, isNew, showTeam, onChanged }: { church: MyChurch; board: Board; message: Message; replies: Message[]; isNew: boolean; showTeam: boolean; onChanged: () => void }) {
  const team = board.teams.find((t) => t.id === message.teamId);
  const group = message.groupId ? board.groups.find((g) => g.id === message.groupId) : undefined;
  const runs = (!!team && runsTeam(church, team)) || (!!message.groupId && church.role !== 'member');
  const wrote = message.authorId === church.memberId;
  const seesWho = runs || wrote;
  const rec = board.recipients.filter((r) => r.messageId === message.id);
  const mine = rec.find((r) => r.memberId === church.memberId);
  const words = readWords(rec, board.names, message.askComing);
  const author = (m: Message) => (m.authorId ? board.names[m.authorId] ?? 'Someone' : 'Someone who left');
  const [replying, setReplying] = useState(false);
  const [text, setText] = useState('');
  const [sheet, setSheet] = useState<ReturnType<typeof runSheetLines> | null>(null);
  const [sure, setSure] = useState(false);
  const event = message.eventId ? board.events.find((e) => e.id === message.eventId) : undefined;
  const ctx = { events: board.events, positions: team?.positions ?? [], names: board.names, groupName: group?.name };

  const openSheet = async () => {
    if (sheet) return setSheet(null);
    if (!message.eventId) return;
    try {
      const s = await runSheetOf(message.eventId);
      setSheet(s ? runSheetLines(s.parts, s.startsAt) : []);
    } catch (e) {
      say(e);
    }
  };
  const send = async () => {
    try {
      const r = await sendReply(message.id, text);
      setText('');
      setReplying(false);
      toast.success(`Replied. ${emailWords(r.emailed, board.names)}`);
      onChanged();
    } catch (e) {
      say(e);
    }
  };

  return (
    <div className="on-msg" data-online-message={message.id}>
      <Avatar person={{ name: author(message), colour: colourFor(author(message)) }} size={36} />
      <span className="body">
        <span className="who">
          <b>{author(message)}</b> · {toWords(message, ctx)}
          {showTeam && team ? ` · ${team.name}` : ''} · {sentWhen(message.createdAt)}
          {message.pinned && <span className="st-pill">Pinned</span>}
          {isNew && <span className="st-pill accent">New</span>}
        </span>
        <p>{message.body}</p>
        <span className="meta">
          {seesWho && words.read && <span className="st-pill" data-online-read>{words.read}</span>}
          {seesWho && words.going && <span className="st-pill" data-online-going>{words.going}</span>}
          {message.runSheet && (
            <button type="button" className="st-pill accent on-pillbtn" aria-expanded={!!sheet} onClick={() => void openSheet()} data-online-run-sheet>
              Run sheet · {event?.title ?? 'the service'}
            </button>
          )}
          {seesWho && words.remind && (
            <button
              type="button"
              className="st-btn link"
              onClick={() =>
                void remind(message.id).then((r) => {
                  const n = r?.filter((x) => x.sent === 'email').length ?? 0;
                  toast.success(n ? `Reminder emailed to ${plural(n, 'person', 'people')}.` : 'They see it in the app when they open Voice Verses Online; nobody could be emailed.');
                })
              }
              data-online-remind
            >
              {words.remind}
            </button>
          )}
        </span>
        {sheet && (
          <ol className="on-sheet" data-online-run-sheet-parts>
            {sheet.length === 0 ? (
              <li>The booth hasn’t sent this service’s run sheet yet.</li>
            ) : (
              sheet.map((p, i) => (
                <li key={i}>
                  <b>{p.at}</b> {p.name} <span>· {p.minutes} min</span>
                </li>
              ))
            )}
          </ol>
        )}
        {message.askComing && mine && (
          <span className="row" role="group" aria-label="Are you coming?">
            <button type="button" className={`st-btn ${mine.coming === true ? 'primary' : ''}`} aria-pressed={mine.coming === true} onClick={() => void answerMessage(message.id, true).then(onChanged, say)} data-online-msg-coming>
              {mine.coming === true ? '✓ I’m coming' : 'I’m coming'}
            </button>
            <button type="button" className="st-btn ghost" aria-pressed={mine.coming === false} onClick={() => void answerMessage(message.id, false).then(onChanged, say)} data-online-msg-not-coming>
              {mine.coming === false ? 'You said you can’t' : 'I can’t'}
            </button>
          </span>
        )}
        {replies.map((r) => (
          <span key={r.id} className="on-reply" data-online-reply>
            <span>
              <b>{author(r)}</b> · reply to {author(message)} · {sentWhen(r.createdAt)}
              {isNewFor(r.id, board, church) && <span className="st-pill accent">New</span>}
            </span>
            <span className="t">{r.body}</span>
          </span>
        ))}
        {replying ? (
          <span className="on-replybox">
            <label className="on-field">
              Your reply, to everyone this went to
              <textarea className="st-input" value={text} maxLength={2000} onChange={(e) => setText(e.target.value)} data-online-reply-text autoFocus />
            </label>
            <span className="row">
              <button type="button" className="st-btn primary" disabled={!text.trim()} onClick={() => void send()} data-online-reply-send>
                Send reply
              </button>
              <button type="button" className="st-btn ghost" onClick={() => setReplying(false)}>
                Cancel
              </button>
            </span>
          </span>
        ) : (
          <span className="row">
            <button type="button" className="st-btn link" onClick={() => setReplying(true)} data-online-reply-open>
              Reply
            </button>
            {runs && (
              <button type="button" className="st-btn link" onClick={() => void setPinned(message.id, !message.pinned).then(onChanged, say)} data-online-pin>
                {message.pinned ? 'Unpin' : 'Pin to the top'}
              </button>
            )}
            {(runs || wrote) &&
              (sure ? (
                <>
                  <button type="button" className="st-btn link" onClick={() => void removeMessage(message.id).then(() => (toast.success('Taken back: nobody sees it now'), onChanged()), say)} data-online-take-back-yes>
                    Take it back from everyone
                  </button>
                  <button type="button" className="st-btn link" onClick={() => setSure(false)}>
                    Keep it
                  </button>
                </>
              ) : (
                <button type="button" className="st-btn link" onClick={() => setSure(true)} data-online-take-back>
                  Take back
                </button>
              ))}
          </span>
        )}
      </span>
    </div>
  );
}

/** Write once to a group (admins, D58): everyone in it who has joined, the way each chose */
function GroupCompose({ group, board, onSent }: { group: Group; board: Board; onSent: () => void }) {
  const [body, setBody] = useState('');
  const [pinned, setPin] = useState(false);
  const [busy, setBusy] = useState(false);
  const send = async () => {
    setBusy(true);
    try {
      const r = await sendGroupMessage(group.id, body, pinned);
      toast.success(`Sent to ${group.name}. ${emailWords(r.emailed, board.names)}`);
      setBody('');
      setPin(false);
      onSent();
    } catch (e) {
      say(e);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="on-card" data-online-group-compose>
      <b>New message to {group.name}</b>
      <span className="on-hint">Everyone in it who has joined gets it, in the app and by email if they chose. Replies go to all of them.</span>
      <label className="on-field">
        Message
        <textarea className="st-input" value={body} maxLength={2000} onChange={(e) => setBody(e.target.value)} placeholder="Workers’ meeting on Saturday at 10, in the main hall." data-online-compose-text />
      </label>
      <span className="row" style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <button type="button" className="st-btn ghost" aria-pressed={pinned} onClick={() => setPin(!pinned)} data-online-compose-pin>
          {pinned ? '✓ Pinned to the top' : 'Pin to the top'}
        </button>
      </span>
      <button type="button" className="st-btn primary" disabled={busy || !body.trim()} onClick={() => void send()} data-online-compose-send>
        Send to {group.name}
      </button>
      <Link to="/online/groups" className="st-btn link" style={{ textDecoration: 'none' }}>
        Who is in {group.name}
      </Link>
    </div>
  );
}

const isNewFor = (id: string, board: Board, church: MyChurch) => board.recipients.some((r) => r.messageId === id && r.memberId === church.memberId && !r.readAt);

const TO: { id: SentTo; label: string }[] = [
  { id: 'team', label: 'The whole team' },
  { id: 'serving', label: 'Serving on' },
  { id: 'position', label: 'One position' },
  { id: 'leaders', label: 'Leaders' },
  { id: 'person', label: 'One person' },
];

/** `to`: a person to write to at once (from Serving today's "Message her") */
function Compose({ church, team, board, to, onSent }: { church: MyChurch; team: Team; board: Board; to?: string | null; onSent: () => void }) {
  const now = Date.now();
  const coming = useMemo(() => board.events.filter((e) => new Date(e.startsAt).getTime() > now - 3 * 3_600_000).slice(0, 12), [board.events, now]);
  const others = team.people.filter((p) => p.memberId !== church.memberId && (!p.status || p.status === 'joined'));
  const toThem = !!to && others.some((p) => p.memberId === to);
  const [sentTo, setSentTo] = useState<SentTo>(toThem ? 'person' : 'team');
  const [eventId, setEventId] = useState(coming[0]?.id ?? '');
  const [positionId, setPositionId] = useState(team.positions[0]?.id ?? '');
  const [personId, setPersonId] = useState(toThem ? to! : others[0]?.memberId ?? '');
  const [body, setBody] = useState('');
  const [runSheet, setRunSheet] = useState(false);
  const [askComing, setAskComing] = useState(false);
  const [pinned, setPin] = useState(false);
  const [busy, setBusy] = useState(false);
  const who = recipientsFor({ sentTo, eventId, positionId, personId }, team.people, board.places, church.memberId);
  const event = coming.find((e) => e.id === eventId);

  const send = async () => {
    setBusy(true);
    try {
      const r = await sendMessage({ teamId: team.id, sentTo, body, eventId: sentTo === 'serving' || runSheet ? eventId : null, positionId, personId, runSheet, askComing, pinned });
      toast.success(`Sent. ${emailWords(r.emailed, board.names)}`);
      setBody('');
      setRunSheet(false);
      setAskComing(false);
      setPin(false);
      onSent();
    } catch (e) {
      say(e);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="on-card" data-online-compose>
      <b>New message</b>
      <span className="on-field" style={{ margin: 0 }}>
        To
      </span>
      <span className="on-to" role="group" aria-label="Who it goes to">
        {TO.map((t) => (
          <button key={t.id} type="button" aria-pressed={sentTo === t.id} onClick={() => setSentTo(t.id)} data-online-to={t.id} disabled={(t.id === 'serving' && !coming.length) || (t.id === 'position' && !team.positions.length) || (t.id === 'person' && !others.length)}>
            {t.id === 'serving' && event ? `Serving on ${shortDay(dayOf(event.startsAt))}` : t.label}
          </button>
        ))}
      </span>
      {(sentTo === 'serving' || runSheet) && coming.length > 0 && (
        <label className="on-field">
          The service
          <select className="st-input" value={eventId} onChange={(e) => setEventId(e.target.value)} data-online-to-event>
            {coming.map((e) => (
              <option key={e.id} value={e.id}>
                {shortDay(dayOf(e.startsAt))} · {e.title}
              </option>
            ))}
          </select>
        </label>
      )}
      {sentTo === 'position' && (
        <label className="on-field">
          The position
          <select className="st-input" value={positionId} onChange={(e) => setPositionId(e.target.value)} data-online-to-position>
            {team.positions.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
      )}
      {sentTo === 'person' && (
        <label className="on-field">
          Who
          <select className="st-input" value={personId} onChange={(e) => setPersonId(e.target.value)} data-online-to-person>
            {others.map((p) => (
              <option key={p.memberId} value={p.memberId}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
      )}
      <label className="on-field">
        Message
        <textarea className="st-input" value={body} maxLength={2000} onChange={(e) => setBody(e.target.value)} placeholder={toThem ? 'Are you on your way?' : 'Please arrive by 8:00 for the sound check.'} autoFocus={toThem} data-online-compose-text />
      </label>
      <span className="row" style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <button type="button" className="st-btn ghost" aria-pressed={runSheet} onClick={() => setRunSheet(!runSheet)} disabled={!coming.length} data-online-attach-run-sheet>
          {runSheet ? '✓ Run sheet attached' : 'Attach the run sheet'}
        </button>
        <button type="button" className="st-btn ghost" aria-pressed={askComing} onClick={() => setAskComing(!askComing)} data-online-ask-coming>
          {askComing ? '✓ Asks who is coming' : 'Ask who is coming'}
        </button>
        <button type="button" className="st-btn ghost" aria-pressed={pinned} onClick={() => setPin(!pinned)} data-online-compose-pin>
          {pinned ? '✓ Pinned to the top' : 'Pin to the top'}
        </button>
      </span>
      <span className="on-hint">In the app for everyone; by email for those who chose it. Email addresses are seen by leaders only.</span>
      {sentTo === 'serving' && !who.length && <span className="on-problem">Nobody has been asked to serve then yet. Send requests first, or write to the whole team.</span>}
      <button type="button" className="st-btn primary" disabled={busy || !body.trim() || !who.length} onClick={() => void send()} data-online-compose-send>
        {who.length ? `Send to ${plural(who.length, 'person', 'people')}` : 'Send'}
      </button>
      <Link to={`/online/teams/${team.id}`} className="st-btn link" style={{ textDecoration: 'none' }}>
        Open who serves when
      </Link>
    </div>
  );
}
