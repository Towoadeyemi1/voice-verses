/**
 * Checks groups and moving between teams without the database (D58, src/lib/online/groupWords.ts,
 * supabase/functions/_shared/handlers.ts notify 'moved'): who is in a group (the same rule as the
 * database), each group's line, the move card's words, the dates still to come, "Moving to
 * Protocol after …" on a team's list, and that nobody moving on is offered a new place. Who may
 * make groups, write to them and move people is checked in the database (CHECK 26). CI CHECK 32:
 *   npx esbuild tools/checks/online-groups-check.ts --bundle --platform=node --alias:@=./src --outfile=/tmp/online-groups-check.cjs && node /tmp/online-groups-check.cjs
 */
import { readFileSync } from 'fs';
import { andList, datesToCome, datesWords, groupLine, groupPeople, leadersWords, leavingWords, movedWords, moveWords, type Group } from '@/lib/online/groupWords';
import { toWords } from '@/lib/online/messageWords';
import { fillOpenPlaces, whyNot, type OnlineEvent, type Place, type Plan, type TeamPerson } from '@/lib/online/schedule';

let failed = 0;
const check = (name: string, ok: boolean, detail = '') => {
  console.log(`${ok ? '✓' : '✗'} ${name}${!ok && detail ? `  (${detail})` : ''}`);
  if (!ok) failed++;
};
const person = (memberId: string, name: string, isLeader = false, more: Partial<TeamPerson> = {}): TeamPerson => ({
  memberId,
  name,
  isLeader,
  positions: [],
  mostAMonth: null,
  status: 'joined',
  ...more,
});

const media = { id: 'media', name: 'Media', people: [person('james', 'Brother James', true), person('kofi', 'Kofi'), person('lara', 'Lara')] };
const choir = { id: 'choir', name: 'Choir', people: [person('miriam', 'Miriam', true), person('james', 'Brother James'), person('nina', 'Nina')] };
const protocol = { id: 'protocol', name: 'Protocol', people: [person('ben', 'Ben', true)] };
const empty = { id: 'kids', name: 'Children', people: [] as TeamPerson[] };
const teams = [media, choir, protocol, empty];
const g = (kind: Group['kind'], more: Partial<Group> = {}): Group => ({ id: kind, name: kind, kind, people: [], teams: [], ...more });

// ---- Who is in a group
check('All workers: everyone on any team, once each', [...groupPeople(g('all_workers'), teams)].sort().join() === 'ben,james,kofi,lara,miriam,nina');
check('Heads of department: every team’s leaders', [...groupPeople(g('heads'), teams)].sort().join() === 'ben,james,miriam');
check('a chosen group: by name and whole teams', [...groupPeople(g('chosen', { people: ['pastor'], teams: ['choir'] }), teams)].sort().join() === 'james,miriam,nina,pastor');
check('a standard group never takes chosen people', !groupPeople(g('heads', { people: ['kofi'] }), teams).has('kofi'));

// ---- Each group's line
check('All workers in words', groupLine(g('all_workers'), teams) === 'Everyone on any team · 6 people from 3 teams · kept up by itself', groupLine(g('all_workers'), teams));
check('Heads of department in words', groupLine(g('heads'), teams) === 'Every team’s leaders · 3 people · kept up by itself', groupLine(g('heads'), teams));
check(
  'chosen by name, from several teams',
  groupLine(g('chosen', { people: ['kofi', 'nina'] }), teams) === 'Chosen by name, from 2 teams · 2 people',
  groupLine(g('chosen', { people: ['kofi', 'nina'] }), teams),
);
check(
  'chosen by name and a whole team',
  groupLine(g('chosen', { people: ['pastor'], teams: ['choir'] }), teams) === 'Chosen by name, and the whole Choir team · 4 people',
  groupLine(g('chosen', { people: ['pastor'], teams: ['choir'] }), teams),
);
check('nobody yet says what to do', groupLine(g('chosen'), teams) === 'Nobody in it yet: choose people or whole teams');
check('one person, not "1 people"', groupLine(g('chosen', { people: ['pastor'] }), teams).endsWith('· 1 person'));

// ---- Dates in words
check('lists join with "and"', andList(['Media']) === 'Media' && andList(['Media', 'Choir']) === 'Media and Choir' && andList(['A', 'B', 'C']) === 'A, B and C');
check('two dates in one month', datesWords(['2026-12-24', '2026-12-13']) === 'Sun 13 and Thu 24 Dec', datesWords(['2026-12-24', '2026-12-13']));
check('dates across months', datesWords(['2026-12-31', '2027-01-03']) === 'Thu 31 Dec and Sun 3 Jan', datesWords(['2026-12-31', '2027-01-03']));

const ev = (id: string, startsAt: string): OnlineEvent => ({ id, title: id, startsAt, endsAt: null, kind: 'service' }) as OnlineEvent;
const events = [ev('last', '2026-11-29T09:00:00Z'), ev('sun13', '2026-12-13T09:00:00Z'), ev('thu24', '2026-12-24T18:00:00Z'), ev('sun27', '2026-12-27T09:00:00Z')];
const place = (id: string, eventId: string, teamId: string, memberId: string | null, status: Place['status'] = 'yes'): Place =>
  ({ id, eventId, teamId, positionId: 'tenor', memberId, status, notNeeded: false }) as Place;
const places = [
  place('p0', 'last', 'choir', 'james'),
  place('p1', 'sun13', 'choir', 'james', 'asked'),
  place('p2', 'thu24', 'choir', 'james', 'draft'),
  place('p3', 'sun27', 'choir', 'james', 'no'),
  place('p4', 'sun13', 'media', 'james'),
];
const now = new Date('2026-12-06T12:00:00Z');
const coming = datesToCome(places, events, 'james', 'choir', now);
check('dates still to come: this team, not past, not said no', coming.map((x) => x.place.id).join() === 'p1,p2', coming.map((x) => x.place.id).join());

// ---- The move card (screen 8)
const w = moveWords({ name: 'Brother James', from: choir, to: protocol, dates: ['2026-12-13', '2026-12-24'], staysOn: ['Media'] });
check('the title', w.title === 'Move Brother James to another team');
check('hand back, to the old team’s leader by name', w.handBack.t === 'Hand back Brother James’s 2 Choir dates to Miriam', w.handBack.t);
check('…which dates, open for her now', w.handBack.d === 'Sun 13 and Thu 24 Dec: the places open for Miriam now', w.handBack.d);
check(
  'keep them, then move',
  w.keep?.t === 'Keep them, then move' && w.keep.d === 'Brother James still serves Sun 13 and Thu 24 Dec, then leaves Choir after Thu 24 Dec. On Protocol from today.',
  w.keep?.d,
);
check(
  'what was served stays; both leaders told; the other team stays',
  w.told === 'What Brother James served stays with them. Miriam and Protocol’s leaders are told. Brother James stays on Media.',
  w.told,
);
check('the button names the team', w.button === 'Move to Protocol');
const one = moveWords({ name: 'Nina', from: choir, to: protocol, dates: ['2026-12-13'], staysOn: [] });
check('one date', one.handBack.t === 'Hand back Nina’s Choir date to Miriam' && one.handBack.d.endsWith('the place opens for Miriam now'), one.handBack.t);
const none = moveWords({ name: 'Nina', from: choir, to: protocol, dates: [], staysOn: [] });
check('nothing to come: no choice to make', none.keep === null && none.handBack.t === 'Move now' && none.handBack.d === 'Nina has no Choir dates still to come');
const noLeader = moveWords({ name: 'Kofi', from: empty, to: choir, dates: ['2026-12-13'], staysOn: [] });
check('a team with no leader', noLeader.handBack.t.endsWith('to the Children team') && noLeader.told.includes('The Children team and Choir’s leaders are told.'), noLeader.told);
const myself = moveWords({ name: 'Kofi', from: media, to: protocol, dates: [], staysOn: [], me: 'james' });
check('the leader moving someone isn’t told about it', !myself.told.includes('Brother James'), myself.told);
check(
  'several leaders by name, more by team',
  leadersWords({ name: 'Media', people: [person('a', 'Ann', true), person('b', 'Bo', true)] }) === 'Ann and Bo' &&
    leadersWords({ name: 'Media', people: [person('a', 'A', true), person('b', 'B', true), person('c', 'C', true)] }) === 'the Media leaders',
);

// ---- After the move, and on the team's list
check('moved, handed back', movedWords({ name: 'Nina', from: 'Choir', to: 'Protocol', handedBack: 2, keepsUntil: null }) === 'Nina is on Protocol now. Their 2 dates in Choir are open.');
check('moved, kept', movedWords({ name: 'Lara', from: 'Media', to: 'Protocol', handedBack: 0, keepsUntil: '2026-12-24' }) === 'Lara is on Protocol now, and leaves Media after Thu 24 Dec.');
check('moved with nothing planned', movedWords({ name: 'Kofi', from: 'Media', to: 'Choir', handedBack: 0, keepsUntil: null }) === 'Kofi is on Choir now, and off Media.');
check(
  'on the team’s list',
  leavingWords({ leavingAfter: '2026-12-24', movingTo: 'Protocol' }) === 'Moving to Protocol after Thu 24 Dec' && leavingWords({ leavingAfter: null, movingTo: null }) === null,
);

// ---- Nobody moving on is offered a new place (the database refuses it too)
const lara = person('lara', 'Lara', false, { positions: ['cam'], leavingAfter: '2026-12-24', movingTo: 'Protocol' });
const kofi = person('kofi', 'Kofi', false, { positions: ['cam'] });
const plan: Plan = {
  team: { id: 'media', mostAMonth: 4 },
  positions: [{ id: 'cam', name: 'Camera 1' }],
  events: [events[1]],
  people: [lara, kofi],
  places: [],
  away: [],
  elsewhere: [],
  households: [],
};
check('why not: moving to another team, never asked', whyNot(plan, lara, events[1], 'cam').never.includes('Moving to Protocol'));
check('Fill the open places leaves her out', fillOpenPlaces(plan).every((x) => x.memberId !== 'lara') && fillOpenPlaces(plan).some((x) => x.memberId === 'kofi'));

// ---- A group's message in words
check(
  'a group message says which group',
  toWords({ sentTo: 'team', eventId: null, positionId: null, personId: null, replyTo: null, groupId: 'x' }, { events: [], positions: [], names: {}, groupName: 'All workers' }) === 'to All workers',
);

// ---- Only an admin or someone who leads both teams tells the leaders; never the person moving themself
const fn = readFileSync('supabase/functions/_shared/handlers.ts', 'utf8');
const moved = fn.slice(fn.indexOf("kind === 'moved') {"), fn.indexOf("kind === 'check') {"));
check('the moved email checks the caller first', moved.indexOf('leadsBoth') > 0 && moved.indexOf('leadsBoth') < moved.indexOf('await send('));
check('…an admin, or someone who leads both teams', /mine\.role !== 'member' \|\| leadsBoth/.test(moved));
check('…and never tells the one who moved them', /l\.member_id !== mine\.id/.test(moved));
check('only places handed back and now open are named', /!p\.member_id/.test(moved) && /p\.team_id === fromTeam/.test(moved));
const migration = readFileSync('supabase/migrations/20261211000000_online_groups.sql', 'utf8');
check('the database refuses a new place for someone moving on', /tm\.leaving_after is null/.test(migration));

console.log(failed ? `\n${failed} failed` : '\nall passed');
if (failed) process.exit(1);
