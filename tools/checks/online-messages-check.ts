/**
 * Checks messages to a team, swaps and their emails without the database (D55,
 * src/lib/online/messageWords.ts, supabase/functions/_shared/handlers.ts notify): who a message
 * goes to before it is sent, "4 of 5 read", threads, the run sheet's times, the swaps someone can
 * take, and what was emailed, in words. Who may see and send what is checked in the database
 * (CHECK 26). CI CHECK 29:
 *   npx esbuild tools/checks/online-messages-check.ts --bundle --platform=node --alias:@=./src --outfile=/tmp/online-messages-check.cjs && node /tmp/online-messages-check.cjs
 */
import { readFileSync } from 'fs';
import {
  emailWords,
  readWords,
  recipientsFor,
  runSheetLines,
  swapOpensBy,
  swapsICanTake,
  swapWords,
  threads,
  toWords,
  unreadFor,
  whoCanSwap,
  type Message,
  type Recipient,
  type Swap,
} from '@/lib/online/messageWords';
import type { OnlineEvent, Place, TeamPerson } from '@/lib/online/schedule';
import { emailBody } from '../../supabase/functions/_shared/handlers';

let failed = 0;
const check = (name: string, ok: boolean, detail = '') => {
  console.log(`${ok ? '✓' : '✗'} ${name}${!ok && detail ? `  (${detail})` : ''}`);
  if (!ok) failed++;
};

const people: TeamPerson[] = [
  { memberId: 'samuel', name: 'Samuel', isLeader: true, positions: ['sound'], mostAMonth: null, status: 'joined' },
  { memberId: 'james', name: 'Brother James', isLeader: true, positions: ['sound', 'stream'], mostAMonth: null, status: 'joined' },
  { memberId: 'ruth', name: 'Sister Ruth', isLeader: false, positions: ['pres'], mostAMonth: null, status: 'joined' },
  { memberId: 'kofi', name: 'Kofi', isLeader: false, positions: ['cam'], mostAMonth: null, status: 'joined' },
  { memberId: 'lara', name: 'Lara', isLeader: false, positions: ['cam'], mostAMonth: null, status: 'joined' },
  { memberId: 'comfort', name: 'Mama Comfort', isLeader: false, positions: ['cam'], mostAMonth: null, status: 'added' },
];
const names = Object.fromEntries(people.map((p) => [p.memberId, p.name]));
const place = (over: Partial<Place>): Place => ({ id: 'p', eventId: 'sun13', teamId: 'media', positionId: 'cam', memberId: 'kofi', status: 'asked', notNeeded: false, note: null, askedBy: 'samuel', askedAt: null, answeredAt: null, ...over });
const places = [
  place({ id: 'a', memberId: 'kofi', status: 'yes' }),
  place({ id: 'b', positionId: 'pres', memberId: 'ruth', status: 'asked' }),
  place({ id: 'c', positionId: 'sound', memberId: 'james', status: 'draft' }),
  place({ id: 'd', eventId: 'sun20', positionId: 'cam', memberId: 'lara', status: 'yes' }),
];
const events: OnlineEvent[] = [
  { id: 'sun13', title: 'Sunday Celebration', kind: 'Sunday service', startsAt: new Date(2026, 11, 13, 9, 0).toISOString() },
  { id: 'sun20', title: 'Sunday Celebration', kind: 'Sunday service', startsAt: new Date(2026, 11, 20, 9, 0).toISOString() },
];

// ---- Who it goes to
const ids = (l: TeamPerson[]) => l.map((p) => p.memberId).join(',');
check('the whole team: everyone who has joined but the writer', ids(recipientsFor({ sentTo: 'team' }, people, places, 'samuel')) === 'james,ruth,kofi,lara');
check('…not someone without a phone (their leader tells them)', !recipientsFor({ sentTo: 'team' }, people, places, 'samuel').some((p) => p.memberId === 'comfort'));
check('serving on Sun 13: asked or coming, never a place still being planned', ids(recipientsFor({ sentTo: 'serving', eventId: 'sun13' }, people, places, 'samuel')) === 'ruth,kofi');
check('one position: Camera 1', ids(recipientsFor({ sentTo: 'position', positionId: 'cam' }, people, places, 'samuel')) === 'kofi,lara');
check('the leaders, not the writer', ids(recipientsFor({ sentTo: 'leaders' }, people, places, 'samuel')) === 'james');
check('one person', ids(recipientsFor({ sentTo: 'person', personId: 'lara' }, people, places, 'samuel')) === 'lara');
const ctx = { events, positions: [{ id: 'cam', name: 'Camera 1' }], names };
const msg = (over: Partial<Message>): Message => ({ id: 'm', teamId: 'media', authorId: 'samuel', sentTo: 'team', eventId: null, positionId: null, personId: null, replyTo: null, body: 'Hello', pinned: false, runSheet: false, askComing: false, createdAt: '2026-12-08T18:40:00Z', remindedAt: null, ...over });
check('"to everyone serving Sun 13 Dec"', toWords(msg({ sentTo: 'serving', eventId: 'sun13' }), ctx) === 'to everyone serving Sun 13 Dec', toWords(msg({ sentTo: 'serving', eventId: 'sun13' }), ctx));
check('"to Camera 1 only", "to the whole team", "to Lara"', toWords(msg({ sentTo: 'position', positionId: 'cam' }), ctx) === 'to Camera 1 only' && toWords(msg({}), ctx) === 'to the whole team' && toWords(msg({ sentTo: 'person', personId: 'lara' }), ctx) === 'to Lara');
check('"reply to Samuel"', toWords(msg({ replyTo: 'x' }), { ...ctx, authorOfParent: 'Samuel' }) === 'reply to Samuel');

// ---- Who read it
const rec = (memberId: string, readAt: string | null, coming: boolean | null = null): Recipient => ({ messageId: 'm', memberId, readAt, coming, emailedAt: null });
const five = [rec('james', 'x'), rec('ruth', 'x', true), rec('kofi', 'x', true), rec('lara', 'x', false), rec('comfort', null)];
const w = readWords(five, { ...names, comfort: 'David' }, true);
check('"4 of 5 read"', w.read === '4 of 5 read');
check('"Remind David"', w.remind === 'Remind David');
check('"2 going · 1 not" when it asks who is coming', w.going === '2 going · 1 not');
check('nobody to remind once all have read it', readWords([rec('a', 'x')], names, false).remind === '' && readWords([rec('a', 'x')], names, false).allRead);
check('"Remind 2 people"', readWords([rec('a', null), rec('b', null)], names, false).remind === 'Remind 2 people');

// ---- Threads
const list = [
  msg({ id: 'old', createdAt: '2026-12-01T10:00:00Z' }),
  msg({ id: 'pin', pinned: true, createdAt: '2026-11-20T10:00:00Z' }),
  msg({ id: 'new', createdAt: '2026-12-08T10:00:00Z' }),
  msg({ id: 'r1', replyTo: 'old', authorId: 'ruth', createdAt: '2026-12-09T10:00:00Z' }),
  msg({ id: 'r0', replyTo: 'old', authorId: 'kofi', createdAt: '2026-12-02T10:00:00Z' }),
];
const t = threads(list);
check('pinned first, then the latest talked about', t.map((x) => x.message.id).join(',') === 'pin,old,new', t.map((x) => x.message.id).join(','));
check('replies under their message, oldest first', t[1].replies.map((r) => r.id).join(',') === 'r0,r1');
check('a reply whose message was taken back shows on its own', threads([msg({ id: 'lonely', replyTo: 'gone' })]).length === 1);
check('unread counts only what came to me', unreadFor(list, [{ messageId: 'new', memberId: 'kofi', readAt: null, coming: null, emailedAt: null }, { messageId: 'old', memberId: 'kofi', readAt: 'x', coming: null, emailedAt: null }], 'kofi') === 1);

// ---- The run sheet
const sheet = runSheetLines([{ name: 'Welcome', start: 0, minutes: 5 }, { name: 'O Come, All Ye Faithful', start: 5, minutes: 6 }, { name: 'Sermon', start: 65, minutes: 40 }], new Date(2026, 11, 13, 9, 0).toISOString());
check('each part at its clock time', sheet.map((p) => `${p.at} ${p.name}`).join(' | ') === '9:00 Welcome | 9:05 O Come, All Ye Faithful | 10:05 Sermon', sheet.map((p) => p.at).join());
check('no run sheet yet: nothing', runSheetLines(null, events[0].startsAt).length === 0);

// ---- Swaps
const swap = (over: Partial<Swap>): Swap => ({ id: 's', placeId: 'a', teamId: 'media', askedBy: 'kofi', offeredTo: null, note: null, state: 'open', takenBy: null, createdAt: '', decidedAt: null, ...over });
const mine = [{ teamId: 'media', positionId: 'cam' }];
check('Lara (Camera 1) can take Kofi’s Camera 1', swapsICanTake([swap({})], places, mine, 'lara').length === 1);
check('…not her own', swapsICanTake([swap({ askedBy: 'lara' })], places, mine, 'lara').length === 0);
check('…not someone else’s position', swapsICanTake([swap({})], places, [{ teamId: 'media', positionId: 'pres' }], 'lara').length === 0);
check('…not when it was offered to someone else', swapsICanTake([swap({ offeredTo: 'comfort' })], places, mine, 'lara').length === 0);
check('…not when she already serves at that service', swapsICanTake([swap({})], [...places, place({ id: 'e', positionId: 'stream', memberId: 'lara', status: 'yes' })], mine, 'lara').length === 0);
check('…not once it is taken', swapsICanTake([swap({ state: 'taken' })], places, mine, 'lara').length === 0);
check('who Kofi can ask: Camera 1 people who are free, never someone without a phone', whoCanSwap(places[0], people, places).map((p) => p.memberId).join() === 'lara');
check('a swap nobody takes opens the place a week before', swapOpensBy(events[0]) === '2026-12-06');
check('the leader reads "Kofi is looking for a swap for Camera 1 on Sun 13 Dec"', swapWords(swap({}), names, places[0], events[0], ctx.positions) === 'Kofi is looking for a swap for Camera 1 on Sun 13 Dec');
check('…and "Lara took Kofi’s Camera 1 on Sun 13 Dec"', swapWords(swap({ state: 'taken', takenBy: 'lara' }), names, places[0], events[0], ctx.positions) === 'Lara took Kofi’s Camera 1 on Sun 13 Dec');

// ---- What was emailed, in words
check('"In the app, and emailed to 2 people."', emailWords([{ member_id: 'kofi', sent: 'email' }, { member_id: 'lara', sent: 'email' }], names) === 'In the app, and emailed to 2 people.');
check('who chose the app only, or has no email, is named', emailWords([{ member_id: 'kofi', sent: 'email' }, { member_id: 'lara', sent: 'not-sent', why: 'Chose the app only' }], names) === 'In the app, and emailed to 1 person. In the app only: Lara (chose the app only).');
check('no email service yet: said once, plainly', emailWords([{ member_id: 'kofi', sent: 'not-sent', why: 'Email isn’t set up yet' }], names) === 'In the app. Email isn’t set up for your church yet.');
check('email unreachable: still in the app', /^In the app\. Email couldn’t be sent/.test(emailWords(null, names)));

// ---- The email itself
const mail = emailBody('Grace Chapel', ['Samuel asks: Camera 1 on Sunday 13 December, 9:00', 'Sunday Celebration · Camera 1'], [{ label: 'I’ll be there', href: 'https://x/#/online?answer=1&coming=yes' }, { label: 'I can’t', href: 'https://x/#/online?answer=1&coming=no' }], 'https://x/#/online/me');
check('the email has both buttons and the answer links', mail.html.includes('I’ll be there') && mail.html.includes('I can’t') && mail.html.includes('answer=1&amp;coming=yes') && mail.text.includes('coming=no'));
check('…and says how to choose how you hear', mail.text.includes('Choose how you hear from Grace Chapel: https://x/#/online/me'));
check('what people write can’t become part of the email’s page', !emailBody('<b>Church</b>', ['<script>x</script>'], [], 's').html.includes('<script>'));

// ---- notify checks who asks with their own token before it uses the service key
const fn = readFileSync('supabase/functions/_shared/handlers.ts', 'utf8');
const notify = fn.slice(fn.indexOf('export async function notify'));
check('notify asks Auth who is asking before anything else', notify.indexOf('/auth/v1/user') > 0 && notify.indexOf('/auth/v1/user') < notify.indexOf("kind === 'requests'"));
check('each kind checks with the person’s own token first (only the leader who asked; the writer or leaders; the person who asked or took the swap)',
  /asked_by === mine\?\.id/.test(notify) && /msg\.author_id === mine\.id \|\| leads/.test(notify) && /swap\.asked_by !== mine\.id/.test(notify) && /swap\.taken_by !== mine\.id/.test(notify));
check('nobody is emailed who chose the app only', /if \(!person\.hear_by_email\)/.test(notify));
check('the email key is the church’s, never the app’s', !/VV_EMAIL_KEY|emailKey/.test(readFileSync('src/lib/online/messages.ts', 'utf8')));

console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
