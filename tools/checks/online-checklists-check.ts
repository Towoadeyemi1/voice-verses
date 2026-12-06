/**
 * Checks checklists on phones without the database (D59, src/lib/online/checklistWords.ts,
 * supabase/functions/_shared/handlers.ts notify 'cant'): which lists are whose at a service (the
 * same rule as the database), how far someone is, Who is ready in words, a step's line on the
 * phone, the editor's steps, and that only the person who said a step can't be done tells the
 * leaders. Who may make and tick what, and when, is checked in the database (CHECK 26). CI CHECK 33:
 *   npx esbuild tools/checks/online-checklists-check.ts --bundle --platform=node --alias:@=./src --outfile=/tmp/online-checklists-check.cjs && node /tmp/online-checklists-check.cjs
 */
import { readFileSync } from 'fs';
import {
  cleanSteps,
  dueAt,
  dueInWords,
  fitsEvent,
  forWords,
  listsForPlace,
  markLine,
  myLists,
  progressOf,
  readinessLine,
  readinessPill,
  type Mark,
  type OnlineChecklist,
} from '@/lib/online/checklistWords';
import type { OnlineEvent, Place } from '@/lib/online/schedule';

let failed = 0;
const check = (name: string, ok: boolean, detail = '') => {
  console.log(`${ok ? '✓' : '✗'} ${name}${!ok && detail ? `  (${detail})` : ''}`);
  if (!ok) failed++;
};

const list = (more: Partial<OnlineChecklist>): OnlineChecklist => ({
  id: 'cam',
  name: 'Camera before the service',
  teamId: 'media',
  groupId: null,
  positionIds: [],
  kinds: [],
  dueBefore: 15,
  steps: [],
  madeBy: 'samuel',
  ...more,
});
const camera = list({
  positionIds: ['cam1', 'cam2'],
  kinds: ['Sunday service'],
  steps: [
    { id: 'battery', text: 'Battery charged, and the spare in the bag', kind: 'tick' },
    { id: 'card', text: 'Card has room', kind: 'tick' },
    { id: 'white', text: 'White balance set', kind: 'tick' },
    { id: 'headset', text: 'Headset: talk to the booth', kind: 'note' },
  ],
});
const media = list({ id: 'media', name: 'Media before the service', steps: [{ id: 's1', text: 'Phones on silent', kind: 'tick' }] });
const ministers = list({ id: 'min', name: 'Ministers before the service', teamId: null, groupId: 'ministers', steps: [{ id: 'robe', text: 'Robes ready', kind: 'tick' }] });
const choir = list({ id: 'choir', name: 'Choir', teamId: 'choir' });
const lists = [camera, media, ministers, choir];

const sunday: OnlineEvent = { id: 'sun', title: 'Sunday Celebration', kind: 'Sunday service', startsAt: '2026-12-06T09:00:00' };
const midweek: OnlineEvent = { id: 'wed', title: 'Midweek', kind: 'Midweek', startsAt: '2026-12-09T19:00:00' };
const place = (more: Partial<Place>): Place => ({
  id: 'p',
  eventId: 'sun',
  teamId: 'media',
  positionId: 'cam1',
  memberId: 'kemi',
  status: 'yes',
  notNeeded: false,
  note: null,
  askedBy: null,
  askedAt: null,
  answeredAt: null,
  ...more,
});
const none = () => false;

// ---- Whose list at a service
check('a list fits every service, or its types', fitsEvent(media, midweek) && fitsEvent(camera, sunday) && !fitsEvent(camera, midweek));
check(
  'Kemi on Camera 1 at Sunday: the camera list and Media’s',
  listsForPlace(lists, place({}), sunday, none)
    .map((l) => l.id)
    .join() === 'cam,media',
);
check(
  '…on Wednesday only Media’s (the camera list is for Sundays)',
  listsForPlace(lists, place({ eventId: 'wed' }), midweek, none)
    .map((l) => l.id)
    .join() === 'media',
);
check(
  'David on Stream: not the camera list',
  listsForPlace(lists, place({ positionId: 'stream', memberId: 'david' }), sunday, none)
    .map((l) => l.id)
    .join() === 'media',
);
check(
  'nobody’s list for an open place, a draft or a no',
  [place({ memberId: null }), place({ status: 'draft' }), place({ status: 'no' })].every((p) => listsForPlace(lists, p, sunday, () => true).length === 0),
);
check(
  'a group’s list when they are in the group',
  listsForPlace(lists, place({}), sunday, (g) => g === 'ministers').some((l) => l.id === 'min'),
);
const two = myLists(lists, [place({ id: 'a' }), place({ id: 'b', positionId: 'cam2' })], [sunday], 'kemi', none);
check('each list once per person and service, however many places it fits', two.length === 2 && two.filter((x) => x.list.id === 'cam').length === 1);
check('…only their own places', myLists(lists, [place({ memberId: 'lara' })], [sunday], 'kemi', none).length === 0);

// ---- In words
check('done by', dueInWords(15) === 'done 15 minutes before the start' && dueInWords(0) === 'done by the start');
check('due 8:45 for a 9:00 service, 15 minutes before', dueAt(sunday, camera).getHours() === 8 && dueAt(sunday, camera).getMinutes() === 45);
const positions = [
  { id: 'cam1', name: 'Camera 1' },
  { id: 'cam2', name: 'Camera 2' },
];
check(
  'For: Camera 1 and Camera 2 · Sunday service · done 15 minutes before the start',
  forWords(camera, positions, 'Media') === 'For: Camera 1 and Camera 2 · Sunday service · done 15 minutes before the start',
  forWords(camera, positions, 'Media'),
);
check('For: everyone serving on Media · every service', forWords(media, positions, 'Media') === 'For: everyone serving on Media · every service · done 15 minutes before the start');
check('For a group: its name', forWords(ministers, [], 'Ministers and pastors').startsWith('For: Ministers and pastors · '));

// ---- How far, and Who is ready
const mark = (stepId: string, state: Mark['state'] = 'done', note: string | null = null, memberId = 'kemi'): Mark => ({
  listId: 'cam',
  eventId: 'sun',
  memberId,
  stepId,
  state,
  note,
  at: '2026-12-06T08:31:00',
  by: memberId,
});
const due = dueAt(sunday, camera);
const nothing = progressOf(camera, [], 'sun', 'kemi');
check('not started', nothing.state === 'not-started' && nothing.done === 0 && nothing.total === 4 && nothing.next?.id === 'battery');
check('…in words: "Not started · due 8:45"', readinessLine(nothing, due) === 'Not started · due 8:45' && readinessPill(nothing) === 'Not started', readinessLine(nothing, due));
const half = progressOf(camera, [mark('battery'), mark('card')], 'sun', 'kemi');
check('2 of 4, next the white balance', half.state === 'started' && readinessLine(half, due) === '2 of 4' && readinessPill(half) === '2 of 4' && half.next?.id === 'white');
const bad = progressOf(camera, [mark('battery'), mark('card'), mark('white', 'cant', 'The pulpit light is off')], 'sun', 'kemi');
check('a problem', bad.state === 'problem' && readinessPill(bad) === 'A problem');
check('…in words: "Can’t: white balance set, the pulpit light is off"', readinessLine(bad, due) === 'Can’t: white balance set, the pulpit light is off', readinessLine(bad, due));
const all = progressOf(camera, [mark('battery'), mark('card'), mark('white'), mark('headset', 'done', 'Samuel answered')], 'sun', 'kemi');
check('ready: every step, the note counts once written', all.state === 'ready' && readinessPill(all) === 'Ready' && all.next === null && readinessLine(all, due) === '4 of 4');
check('someone else’s marks don’t count', progressOf(camera, [mark('battery', 'done', null, 'lara')], 'sun', 'kemi').done === 0);
check('another service’s marks don’t count', progressOf(camera, [{ ...mark('battery'), eventId: 'wed' }], 'sun', 'kemi').done === 0);

// ---- A step on the phone
check('a tick says when', /^\d{1,2}:\d{2}$/.test(markLine(mark('battery'), 'Samuel') ?? ''));
check('a note says what, and when', /^Samuel answered · \d{1,2}:\d{2}$/.test(markLine(mark('headset', 'done', 'Samuel answered'), 'Samuel') ?? ''));
check('can’t says why, and who was told', markLine(mark('white', 'cant', 'the pulpit light is off'), 'Samuel') === 'Can’t: the pulpit light is off · Samuel told');
check('nothing yet', markLine(undefined, 'Samuel') === null);

// ---- The editor's steps
let n = 0;
const made = cleanSteps(
  [
    { id: 'keep', text: '  Battery  ', kind: 'tick' },
    { text: '', kind: 'tick' },
    { id: 'keep', text: 'Same id', kind: 'note' },
    { id: 'bad id!', text: 'New id', kind: 'tick' },
  ],
  () => `n${n++}`,
);
check('steps trimmed, empty ones left out', made.length === 3 && made[0].text === 'Battery');
check('ids kept, and never twice', made[0].id === 'keep' && made[1].id !== 'keep' && new Set(made.map((s) => s.id)).size === 3);
check('a note stays a note', made[1].kind === 'note');
check(
  'at most 40 steps',
  cleanSteps(
    Array.from({ length: 50 }, (_, i) => ({ text: `Step ${i}` })),
    () => `x${n++}`,
  ).length === 40,
);

// ---- Only the person who said it can't be done tells the leaders, and only once it is marked
const fn = readFileSync('supabase/functions/_shared/handlers.ts', 'utf8');
const cant = fn.slice(fn.indexOf("kind === 'cant') {"), fn.indexOf("kind === 'check') {"));
check(
  'the cant email checks the mark is there and is theirs',
  /mark\.state !== 'cant'/.test(cant) && /mark\.marked_by !== mine\.id/.test(cant) && cant.indexOf('marked_by !== mine.id') < cant.indexOf('await send('),
);
check('…tells the team’s leaders, else whoever made the list, else the admins', /is_leader=eq\.true/.test(cant) && /list\.made_by/.test(cant) && /role=in\.\(super_admin,admin\)/.test(cant));
check('…never the person themself or the one who marked it', /x !== mine\.id && x !== memberId/.test(cant));
const migration = readFileSync('supabase/migrations/20261212000000_online_checklists.sql', 'utf8');
check('ticking is only on the day', /private\.on_the_day\(event\)/.test(migration));
check('a checklist never touches what goes on screen', !/assignments\s+set|update public\.assignments/.test(migration));

console.log(failed ? `\n${failed} failed` : '\nall passed');
if (failed) process.exit(1);
