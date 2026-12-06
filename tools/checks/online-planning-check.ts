/**
 * Checks planning a month without the database (D56, src/lib/online/planWords.ts and the rules in
 * schedule.ts): the plan day and the day everyone is asked, which month is being planned, who has
 * checked and who to remind, resting (never asked), households (apart asked only if needed,
 * together kept where possible), what the leader is told, and the calendar file each person's
 * link gives. Who may see and change what is checked in the database (CHECK 26). CI CHECK 30:
 *   npx esbuild tools/checks/online-planning-check.ts --bundle --platform=node --alias:@=./src --outfile=/tmp/online-planning-check.cjs && node /tmp/online-planning-check.cjs
 */
import { addMonths, askOn, checkedWords, monthsToCheck, ordinal, planHeader, planNotes, planOn, planningMonth, restingWords } from '@/lib/online/planWords';
import { fillOpenPlaces, partnerAt, restingOn, whyNot, type HouseholdLink, type OnlineEvent, type Place, type Plan, type TeamPerson } from '@/lib/online/schedule';
import { icsFor } from '../../supabase/functions/_shared/handlers';

let failed = 0;
const check = (name: string, ok: boolean, detail = '') => {
  console.log(`${ok ? '✓' : '✗'} ${name}${!ok && detail ? `  (${detail})` : ''}`);
  if (!ok) failed++;
};
const at = (day: string, time = '09:00') => new Date(`${day}T${time}:00`).toISOString();
const local = (day: string) => new Date(`${day}T12:00:00`);

// ---- The plan day
check('ordinals', ['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '20th', '21st', '22nd', '23rd'].join() === [1, 2, 3, 4, 11, 12, 13, 20, 21, 22, 23].map(ordinal).join());
check('months carry over the year', addMonths('2026-12', 1) === '2027-01' && addMonths('2027-01', -1) === '2026-12');
check('January is planned on 20 December, and everyone is asked on the 13th', planOn('2027-01', 20) === '2026-12-20' && askOn('2027-01', 20) === '2026-12-13');
check('…a plan day of the 3rd asks on the 1st', askOn('2027-03', 3) === '2027-02-01');
check('on 6 December a team planning on the 20th is planning January', planningMonth(20, local('2026-12-06')) === '2027-01');
check('…still January on the 20th itself', planningMonth(20, local('2026-12-20')) === '2027-01');
check('…and February from the 21st', planningMonth(20, local('2026-12-21')) === '2027-02');
check('no set day: the next month', planningMonth(null, local('2026-12-25')) === '2027-01');

// ---- What someone is asked to check
check('before the 13th, nothing to check yet', monthsToCheck([{ planDay: 20 }], [], local('2026-12-06')).length === 0);
check('from the 13th, January', monthsToCheck([{ planDay: 20 }], [], local('2026-12-13')).join() === '2027-01');
check('…not once checked', monthsToCheck([{ planDay: 20 }], ['2027-01'], local('2026-12-14')).length === 0);
check('a leader asking early shows it at once', monthsToCheck([{ planDay: 20, askedMonths: ['2027-01'] }], [], local('2026-12-06')).join() === '2027-01');
check('…and a month already gone never shows', monthsToCheck([{ planDay: null, askedMonths: ['2026-11'] }], [], local('2026-12-06')).length === 0);
check('two teams asking about the same month ask once', monthsToCheck([{ planDay: 20 }, { planDay: 18 }], [], local('2026-12-14')).join() === '2027-01');

// ---- The leader's header
check('header before anyone is asked', planHeader('2027-01', 20, null, local('2026-12-06')) === 'You plan each month on the 20th. Everyone is asked to check January from 13 December; their phones show it by themselves.');
check('header once asked', planHeader('2027-01', 20, { askedAt: at('2026-12-13'), remindedAt: null }) === 'You plan each month on the 20th. Everyone was asked on 13 December to add their away days for January.');
check('…and reminded', planHeader('2027-01', 20, { askedAt: at('2026-12-13'), remindedAt: at('2026-12-16') }).endsWith('for January, and reminded on 16 December.'));

// ---- Who has checked
const team: TeamPerson[] = [
  { memberId: 'sam', name: 'Samuel', isLeader: true, positions: ['sound'], mostAMonth: null, status: 'joined' },
  { memberId: 'kemi', name: 'Kemi', isLeader: false, positions: ['cam'], mostAMonth: null, status: 'joined' },
  { memberId: 'david', name: 'David', isLeader: false, positions: ['cam'], mostAMonth: null, status: 'joined', restingUntil: '2027-02-01' },
  { memberId: 'ruth', name: 'Ruth', isLeader: false, positions: ['cam'], mostAMonth: null, status: 'joined' },
  { memberId: 'comfort', name: 'Mama Comfort', isLeader: false, positions: ['cam'], mostAMonth: null, status: 'added' },
  { memberId: 'new', name: 'Grace', isLeader: false, positions: [], mostAMonth: null, status: 'invited' },
];
const w = checkedWords(team, new Set(['sam', 'ruth']), '2027-01', 'sam');
check('2 of 5 have checked (not counting someone only invited)', w.title === '2 of 5 have checked January', w.title);
check('who hasn’t, and who has no phone', w.detail === 'Not yet: Kemi, David and Mama Comfort. Mama Comfort has no phone: you add their away days.', w.detail);
check('remind those with a phone, never the leader asking', w.toRemind.map((p) => p.name).join() === 'Kemi,David' && w.noPhone.map((p) => p.name).join() === 'Mama Comfort');
check('everyone checked', checkedWords(team, new Set(['sam', 'kemi', 'david', 'ruth', 'comfort']), '2027-01').title === 'Everyone has checked January');

// ---- Resting and households in the fill rules
const events: OnlineEvent[] = [
  { id: 'e1', title: 'Sunday Celebration', kind: null, startsAt: at('2027-01-10') },
  { id: 'e2', title: 'Sunday Celebration', kind: null, startsAt: at('2027-01-17') },
];
const place = (over: Partial<Place>): Place => ({ id: 'p', eventId: 'e1', teamId: 'media', positionId: 'cam', memberId: null, status: 'draft', notNeeded: false, note: null, askedBy: null, askedAt: null, answeredAt: null, ...over });
const links: HouseholdLink[] = [
  { memberId: 'kemi', partnerId: 'ruth', partnerName: 'Ruth', together: false, eventId: null },
  { memberId: 'ruth', partnerId: 'kemi', partnerName: 'Kemi', together: false, eventId: null },
  { memberId: 'comfort', partnerId: 'pa', partnerName: 'Papa John', together: true, eventId: null },
  { memberId: 'comfort', partnerId: 'pa', partnerName: 'Papa John', together: true, eventId: 'e2' },
];
const plan: Plan = {
  team: { id: 'media', mostAMonth: 4 },
  positions: [{ id: 'cam', name: 'Camera 1' }],
  events,
  people: team.filter((p) => p.positions.includes('cam')),
  places: [],
  away: [],
  elsewhere: [],
  households: links,
};
check('resting: never asked before the day', restingOn('2027-02-01', at('2027-01-31')) && !restingOn('2027-02-01', at('2027-02-01')) && !restingOn(null, at('2027-01-10')));
check('David, resting, is never offered', whyNot(plan, team[2], events[0], 'cam').never.join() === 'Resting until 1 February');
check('the words for resting', restingWords('2027-02-01') === 'Resting from serving until 1 February');
const ruthIn = { ...plan, places: [place({ id: 'r', memberId: 'ruth', status: 'yes' })] };
check('Kemi, apart from Ruth who serves then, is asked only if needed', whyNot(ruthIn, team[1], events[0], 'cam').maybe.join() === 'Apart from their household: Ruth serves then', whyNot(ruthIn, team[1], events[0], 'cam').maybe.join());
check('…but not at another service', whyNot(ruthIn, team[1], events[1], 'cam').maybe.length === 0);
check('a partner on another team counts too', partnerAt(links, 'comfort', 'e2', [])?.partnerName === 'Papa John' && partnerAt(links, 'comfort', 'e1', []) === null);
const picks = fillOpenPlaces({ ...plan, people: plan.people.filter((p) => p.memberId !== 'david') });
const ruthStreams = { ...plan, positions: [...plan.positions, { id: 'stream', name: 'Stream' }], people: plan.people.filter((p) => p.memberId !== 'david' && p.memberId !== 'comfort'), places: [place({ id: 'rs', positionId: 'stream', memberId: 'ruth', status: 'yes' })] };
const apart = fillOpenPlaces(ruthStreams).filter((p) => p.positionId === 'cam');
check('Fill the open places keeps Kemi from Ruth’s service (nobody else, so the place waits for the leader)', !apart.some((p) => p.eventId === 'e1') && apart.find((p) => p.eventId === 'e2')?.memberId === 'kemi', JSON.stringify(apart));
check('…and puts Mama Comfort at the service Papa John serves (together)', picks.find((p) => p.eventId === 'e2')?.memberId === 'comfort', JSON.stringify(picks));
check('…and never David', !picks.some((p) => p.memberId === 'david'));

// ---- What the leader is told
const notes = planNotes(
  team,
  events,
  [{ memberId: 'kemi', eventId: 'e1', teamName: 'Choir and band' }],
  links,
  '2027-01',
);
check('another team, households once each, and resting', notes.map((n) => n.tag).join() === 'Another team,Household,Household,Resting', notes.map((n) => n.tag).join());
check('…in words', notes[0].text === 'Already on Choir and band at 9:00, so not offered then' && notes[1].who === 'Kemi and Ruth' && notes[2].who === 'Mama Comfort and Papa John' && notes[3].text === 'Resting from serving until 1 February, their choice', JSON.stringify(notes));
check('resting that ends before the month isn’t mentioned', !planNotes(team, events, [], [], '2027-02').some((n) => n.tag === 'Resting'));

// ---- The calendar file
const ics = icsFor(
  'Grace Chapel; Lagos, Nigeria',
  'Kemi',
  [
    { id: 'a1', status: 'yes', title: 'Sunday Celebration', startsAt: '2027-01-10T09:00:00.000Z', endsAt: null, position: 'Camera 1', team: 'Media' },
    { id: 'a2', status: 'asked', title: 'Carols by candlelight, with a very long title that goes on and on past the line length', startsAt: '2027-01-17T18:00:00.000Z', endsAt: '2027-01-17T20:30:00.000Z', position: 'Stream', team: 'Media' },
  ],
  new Date('2026-12-06T10:00:00Z'),
);
const lines = ics.split('\r\n');
check('a calendar with each place', ics.startsWith('BEGIN:VCALENDAR\r\n') && ics.endsWith('END:VCALENDAR\r\n') && (ics.match(/BEGIN:VEVENT/g) ?? []).length === 2);
check('the church’s name escaped', ics.includes('X-WR-CALNAME:Serving at Grace Chapel\\; Lagos\\, Nigeria'));
check('times in UTC, 90 minutes when no end is known', ics.includes('DTSTART:20270110T090000Z') && ics.includes('DTEND:20270110T103000Z') && ics.includes('DTEND:20270117T203000Z'));
check('yes is confirmed; asked is tentative and says so', ics.includes('SUMMARY:Camera 1 · Sunday Celebration') && ics.includes('STATUS:CONFIRMED') && ics.includes('SUMMARY:Asked: Stream') && ics.includes('STATUS:TENTATIVE'));
check('each place keeps its own id, so a calendar updates it in place', ics.includes('UID:a1@voiceverses.online') && ics.includes('UID:a2@voiceverses.online'));
check('no line longer than 75 bytes', lines.every((l) => new TextEncoder().encode(l).length <= 75), String(Math.max(...lines.map((l) => new TextEncoder().encode(l).length))));
check('long lines carry on with a space', lines.some((l) => l.startsWith(' ')));
check('nothing but the person’s own places (no lyrics, no other people)', !/Lara|Samuel/.test(ics));

console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
