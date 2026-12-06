import { dayOf, shortDay, timeOf, type OnlineEvent, type Place, type TeamPerson } from './schedule';

/**
 * Messages to a team and swaps, in words (approved mock-up docs/design/serving-teams.html screens
 * 3 and 4; D55). Pure: who a message goes to, who read it, threads, swaps someone can take, and
 * what was emailed. Who may see and send what is the database's (CHECK 26); these are CHECK 29.
 */

export type SentTo = 'team' | 'serving' | 'position' | 'leaders' | 'person';

export interface Message {
  id: string;
  /** A team's message, or (D58) a group's: exactly one is set */
  teamId: string | null;
  groupId: string | null;
  authorId: string | null;
  sentTo: SentTo;
  eventId: string | null;
  positionId: string | null;
  personId: string | null;
  replyTo: string | null;
  body: string;
  pinned: boolean;
  runSheet: boolean;
  askComing: boolean;
  createdAt: string;
  remindedAt: string | null;
}

export interface Recipient {
  messageId: string;
  memberId: string;
  readAt: string | null;
  coming: boolean | null;
  emailedAt: string | null;
}

export interface Swap {
  id: string;
  placeId: string;
  teamId: string;
  askedBy: string;
  offeredTo: string | null;
  note: string | null;
  state: 'open' | 'taken' | 'withdrawn';
  takenBy: string | null;
  createdAt: string;
  decidedAt: string | null;
  /** A swap asked by the person in the place, or a stand-in a leader asks for on the day (D57) */
  kind?: 'swap' | 'stand_in';
  /** For a stand-in: who wasn't here */
  forMember?: string | null;
}

export interface RunSheetPart {
  name: string;
  section?: string;
  about?: string;
  start: number;
  minutes: number;
}

/** Who a message goes to, for the compose buttons and the message's line */
export function toWords(
  m: Pick<Message, 'sentTo' | 'eventId' | 'positionId' | 'personId' | 'replyTo'> & { groupId?: string | null },
  ctx: { events: OnlineEvent[]; positions: { id: string; name: string }[]; names: Record<string, string>; authorOfParent?: string | null; groupName?: string | null },
): string {
  if (m.replyTo) return ctx.authorOfParent ? `reply to ${ctx.authorOfParent}` : 'reply';
  if (m.groupId) return `to ${ctx.groupName ?? 'a group'}`;
  if (m.sentTo === 'team') return 'to the whole team';
  if (m.sentTo === 'leaders') return 'to the leaders';
  if (m.sentTo === 'person') return `to ${(m.personId && ctx.names[m.personId]) || 'one person'}`;
  if (m.sentTo === 'position') return `to ${ctx.positions.find((p) => p.id === m.positionId)?.name ?? 'one position'} only`;
  const e = ctx.events.find((x) => x.id === m.eventId);
  return e ? `to everyone serving ${shortDay(dayOf(e.startsAt))}` : 'to everyone serving';
}

/**
 * Who would get it, before it is sent ("Send to 5 people"): the same rule as send_message() in the
 * database, which decides. Never the writer; only people who have joined.
 */
export function recipientsFor(
  to: { sentTo: SentTo; eventId?: string | null; positionId?: string | null; personId?: string | null },
  people: TeamPerson[],
  places: Place[],
  me: string,
): TeamPerson[] {
  return people.filter((p) => {
    if (p.memberId === me || (p.status && p.status !== 'joined')) return false;
    switch (to.sentTo) {
      case 'team':
        return true;
      case 'leaders':
        return p.isLeader;
      case 'person':
        return p.memberId === to.personId;
      case 'position':
        return !!to.positionId && p.positions.includes(to.positionId);
      case 'serving':
        return places.some((x) => x.eventId === to.eventId && x.memberId === p.memberId && (x.status === 'asked' || x.status === 'yes'));
    }
  });
}

export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** "4 of 5 read", "3 going", and who hasn't read it yet */
export function readWords(rec: Recipient[], names: Record<string, string>, askComing: boolean) {
  const read = rec.filter((r) => r.readAt).length;
  const unread = rec.filter((r) => !r.readAt).map((r) => names[r.memberId] ?? 'Someone');
  const going = rec.filter((r) => r.coming === true).length;
  const notGoing = rec.filter((r) => r.coming === false).length;
  return {
    read: rec.length ? `${read} of ${rec.length} read` : '',
    allRead: rec.length > 0 && read === rec.length,
    going: askComing ? `${going} going${notGoing ? ` · ${notGoing} not` : ''}` : '',
    unread,
    remind: unread.length === 0 ? '' : unread.length === 1 ? `Remind ${unread[0]}` : `Remind ${plural(unread.length, 'person', 'people')}`,
  };
}

/** Messages as threads: pinned first, then the newest; each with its replies, oldest first */
export function threads(list: Message[]): { message: Message; replies: Message[] }[] {
  const top = list.filter((m) => !m.replyTo || !list.some((x) => x.id === m.replyTo));
  return top
    .map((message) => ({ message, replies: list.filter((r) => r.replyTo === message.id).sort((a, b) => a.createdAt.localeCompare(b.createdAt)) }))
    .sort((a, b) => Number(b.message.pinned) - Number(a.message.pinned) || latest(b).localeCompare(latest(a)));
}
const latest = (t: { message: Message; replies: Message[] }) => t.replies.length ? t.replies[t.replies.length - 1].createdAt : t.message.createdAt;

/** Not yet read by this person (a message or a reply to it) */
export function unreadFor(list: Message[], rec: Recipient[], me: string): number {
  return list.filter((m) => rec.some((r) => r.messageId === m.id && r.memberId === me && !r.readAt)).length;
}

/** "Tue 15 Dec · 18:40", or "Today · 18:40" */
export function sentWhen(iso: string, now = new Date()): string {
  const day = dayOf(iso);
  return `${day === dayOf(now) ? 'Today' : shortDay(day)} · ${timeOf(iso)}`;
}

/** The run sheet in a message: each part with its clock time ("9:05 O Come, All Ye Faithful") */
export function runSheetLines(parts: RunSheetPart[] | null, startsAt: string): { at: string; name: string; minutes: number }[] {
  if (!parts?.length) return [];
  const start = new Date(startsAt);
  return parts.map((p) => {
    const d = new Date(start.getTime() + p.start * 60_000);
    return { at: `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`, name: p.name, minutes: p.minutes };
  });
}

// ---- Swaps

/** A swap nobody takes opens the place for the leader a week before the service */
export function swapOpensBy(event: Pick<OnlineEvent, 'startsAt'>): string {
  const d = new Date(event.startsAt);
  d.setDate(d.getDate() - 7);
  return dayOf(d);
}

/** The open swaps this person could take: their position, not their own, not already serving then */
export function swapsICanTake(swaps: Swap[], places: Place[], myPositions: { teamId: string; positionId: string }[], me: string): Swap[] {
  return swaps.filter((s) => {
    if (s.state !== 'open' || s.askedBy === me || (s.offeredTo && s.offeredTo !== me)) return false;
    const place = places.find((p) => p.id === s.placeId);
    if (!place) return false;
    if (!myPositions.some((x) => x.teamId === s.teamId && x.positionId === place.positionId)) return false;
    return !places.some((p) => p.eventId === place.eventId && p.memberId === me && (p.status === 'asked' || p.status === 'yes'));
  });
}

/** Who could take a swap, for "Ask anyone on Camera 1" or one of them */
export function whoCanSwap(place: Place, people: TeamPerson[], places: Place[]): TeamPerson[] {
  return people.filter(
    (p) =>
      p.memberId !== place.memberId &&
      (!p.status || p.status === 'joined') &&
      p.positions.includes(place.positionId) &&
      !places.some((x) => x.eventId === place.eventId && x.memberId === p.memberId && (x.status === 'asked' || x.status === 'yes')),
  );
}

/** A swap in words, for the leader and the team */
export function swapWords(s: Swap, names: Record<string, string>, place?: Place, event?: OnlineEvent, positions?: { id: string; name: string }[]): string {
  const who = names[s.askedBy] ?? 'Someone';
  const pos = (place && positions?.find((p) => p.id === place.positionId)?.name) || 'their place';
  const when = event ? ` on ${shortDay(dayOf(event.startsAt))}` : '';
  if (s.kind === 'stand_in') {
    const missing = (s.forMember && names[s.forMember]) || 'someone';
    if (s.state === 'taken') return `${s.takenBy ? names[s.takenBy] ?? 'Someone' : 'Someone'} stood in for ${missing} on ${pos}${when}`;
    if (s.state === 'withdrawn') return `No stand-in needed for ${missing}’s ${pos}${when}`;
    return `Asking for a stand-in for ${missing}’s ${pos}${when}`;
  }
  if (s.state === 'taken') return `${s.takenBy ? names[s.takenBy] ?? 'Someone' : 'Someone'} took ${who}’s ${pos}${when}`;
  if (s.state === 'withdrawn') return `${who} no longer needs a swap for ${pos}${when}`;
  return `${who} is looking for a swap for ${pos}${when}`;
}

// ---- Email

export type EmailResult = { member_id: string; sent: 'email' | 'not-sent'; why?: string };

/** What happened to the emails, in one line: "Emailed 3 people. In the app only: Kofi (chose the app only)." */
export function emailWords(results: EmailResult[] | null, names: Record<string, string>): string {
  if (!results) return 'In the app. Email couldn’t be sent just now.';
  if (!results.length) return 'In the app.';
  if (results.every((r) => r.why === 'Email isn’t set up yet')) return 'In the app. Email isn’t set up for your church yet.';
  const emailed = results.filter((r) => r.sent === 'email').length;
  const others = results.filter((r) => r.sent !== 'email' && r.why !== 'Email isn’t set up yet');
  const why = (w?: string) => (w === 'Chose the app only' ? 'chose the app only' : w === 'No email' ? 'no email' : 'couldn’t be emailed');
  const head = emailed ? `In the app, and emailed to ${plural(emailed, 'person', 'people')}.` : 'In the app.';
  if (!others.length) return head;
  return `${head} In the app only: ${others.map((r) => `${names[r.member_id] ?? 'Someone'} (${why(r.why)})`).join(', ')}.`;
}
