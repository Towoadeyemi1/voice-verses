/**
 * Checks who serves when without the database (D54, src/lib/online/schedule.ts): away days that
 * repeat or cover part of a day, Fill the open places (fair, never someone away, on another team
 * then, already serving, or at their most), what Send asks, clashes with a new away day, and the
 * words. Who may see and change what is checked in the database (CHECK 26). CI CHECK 28:
 *   npx esbuild tools/checks/online-teams-check.ts --bundle --platform=node --alias:@=./src --outfile=/tmp/online-teams-check.cjs && node /tmp/online-teams-check.cjs
 */
import {
  awayClashes,
  awayDaysInMonth,
  awayFor,
  awayWords,
  dayRange,
  dueToAsk,
  fillOpenPlaces,
  occurrenceCovering,
  placeWords,
  servingCount,
  toSend,
  whyNot,
  type AwayDay,
  type OnlineEvent,
  type Place,
  type Plan,
} from '@/lib/online/schedule';

let failed = 0;
const check = (name: string, ok: boolean, detail = '') => {
  console.log(`${ok ? '✓' : '✗'} ${name}${!ok && detail ? `  (${detail})` : ''}`);
  if (!ok) failed++;
};
const at = (day: string, time = '09:00') => new Date(`${day}T${time}:00`).toISOString();
const away = (over: Partial<AwayDay>): AwayDay => ({ id: 'a', memberId: 'kofi', teamId: null, startsOn: '2027-01-03', endsOn: '2027-01-03', part: 'all_day', repeat: 'none', repeatUntil: null, checkBackOn: null, shareReason: false, ...over });

// ---- Away days
const visit = away({ startsOn: '2026-12-05', endsOn: '2026-12-07' });
check('days: covered from the first to the last', ['2026-12-05', '2026-12-06', '2026-12-07'].every((d) => occurrenceCovering(visit, d) !== null) && occurrenceCovering(visit, '2026-12-08') === null && occurrenceCovering(visit, '2026-12-04') === null);
const firstSunday = away({ startsOn: '2027-01-03', endsOn: '2027-01-03', repeat: 'monthly_same_weekday', repeatUntil: '2027-06-30' });
check('the first Sunday of every month', ['2027-02-07', '2027-03-07', '2027-04-04'].every((d) => occurrenceCovering(firstSunday, d) !== null), ['2027-02-07', '2027-03-07', '2027-04-04'].map((d) => occurrenceCovering(firstSunday, d)).join());
check('…not the second Sunday, and not after it ends', occurrenceCovering(firstSunday, '2027-02-14') === null && occurrenceCovering(firstSunday, '2027-07-04') === null);
const otherSunday = away({ startsOn: '2026-12-06', endsOn: '2026-12-06', repeat: 'every_other_week' });
check('every other Sunday', occurrenceCovering(otherSunday, '2026-12-20') !== null && occurrenceCovering(otherSunday, '2026-12-13') === null && occurrenceCovering(otherSunday, '2027-01-03') !== null);
const wednesdays = away({ startsOn: '2026-12-09', endsOn: '2026-12-09', repeat: 'weekly', part: 'evening', repeatUntil: '2027-03-31' });
check('every Wednesday evening: away for Bible study at 19:00', awayFor([wednesdays], 'kofi', 'media', at('2026-12-16', '19:00')) !== null);
check('…but not for a Wednesday morning', awayFor([wednesdays], 'kofi', 'media', at('2026-12-16', '10:00')) === null);
check('…nor a Sunday', awayFor([wednesdays], 'kofi', 'media', at('2026-12-13', '09:00')) === null);
check('…nor after 31 March', awayFor([wednesdays], 'kofi', 'media', at('2027-04-07', '19:00')) === null);
const mediaOnly = away({ startsOn: '2026-12-13', endsOn: '2026-12-13', teamId: 'media' });
check('away from one team: still asked by another', awayFor([mediaOnly], 'kofi', 'media', at('2026-12-13')) !== null && awayFor([mediaOnly], 'kofi', 'choir', at('2026-12-13')) === null);
check('someone else’s away days never count', awayFor([visit], 'lara', 'media', at('2026-12-06')) === null);
const longWeekend = away({ startsOn: '2027-01-01', endsOn: '2027-01-03', repeat: 'weekly' });
check('a repeating stretch of days covers its middle', occurrenceCovering(longWeekend, '2027-01-09') !== null && occurrenceCovering(longWeekend, '2027-01-11') === null);
const dec = awayDaysInMonth([visit, wednesdays], '2026-12');
check('the month’s calendar marks away and part days', dec.get('2026-12-06') === 'all_day' && dec.get('2026-12-16') === 'evening' && !dec.has('2026-12-15'));

// ---- The words
check('"5–7 Dec"', awayWords(visit).when === '5–7 Dec' && awayWords(visit).how === 'Away');
check('"The first Sunday of every month"', awayWords(firstSunday).when === 'The first Sunday of every month', awayWords(firstSunday).when);
check('"Wednesday evenings … until 31 Mar"', awayWords(wednesdays).when === 'Wednesday evenings' && /until 31 Mar/.test(awayWords(wednesdays).how), JSON.stringify(awayWords(wednesdays)));
check('across months: "30 Dec – 2 Jan"', dayRange('2026-12-30', '2027-01-02') === '30 Dec – 2 Jan');
const names = { kofi: 'Kofi', lara: 'Lara' };
const place = (over: Partial<Place>): Place => ({ id: 'p', eventId: 'sun13', teamId: 'media', positionId: 'cam', memberId: 'kofi', status: 'draft', notNeeded: false, note: null, askedBy: null, askedAt: null, answeredAt: null, ...over });
check('a place: To ask, Asked · no answer yet, ✓ Coming', placeWords(place({}), names).state === 'To ask' && placeWords(place({ status: 'asked' }), names).state === 'Asked · no answer yet' && placeWords(place({ status: 'yes' }), names).state === '✓ Coming');
check('a no opens the place, with who can’t', placeWords(place({ status: 'no' }), names).state === 'Open · Kofi can’t make it' && placeWords(place({ status: 'no' }), names).tone === 'open');
check('not needed, and open', placeWords(place({ memberId: null, notNeeded: true }), names).state === 'Not needed' && placeWords(null, names).state === 'Open');

// ---- Planning a month
const events: OnlineEvent[] = [
  { id: 'sun6', title: 'Sunday Celebration', kind: 'Sunday service', startsAt: at('2026-12-06') },
  { id: 'wed9', title: 'Bible study', kind: 'Midweek', startsAt: at('2026-12-09', '19:00') },
  { id: 'sun13', title: 'Sunday Celebration', kind: 'Sunday service', startsAt: at('2026-12-13') },
  { id: 'sun20', title: 'Sunday Celebration', kind: 'Sunday service', startsAt: at('2026-12-20') },
  { id: 'thu24', title: 'Carols by candlelight', kind: 'Special', startsAt: at('2026-12-24', '18:00') },
];
const plan: Plan = {
  team: { id: 'media', mostAMonth: 2 },
  positions: [
    { id: 'cam', name: 'Camera 1' },
    { id: 'stream', name: 'Stream' },
  ],
  events,
  people: [
    { memberId: 'kofi', name: 'Kofi', isLeader: false, positions: ['cam'], mostAMonth: 1 },
    { memberId: 'lara', name: 'Lara', isLeader: false, positions: ['cam'], mostAMonth: null },
    { memberId: 'nina', name: 'Nina', isLeader: false, positions: ['cam', 'stream'], mostAMonth: null },
    { memberId: 'james', name: 'James', isLeader: true, positions: ['stream'], mostAMonth: null },
  ],
  places: [
    place({ id: 'x1', eventId: 'sun6', positionId: 'cam', memberId: 'lara', status: 'yes' }),
    place({ id: 'x2', eventId: 'wed9', positionId: 'stream', memberId: null, notNeeded: true }),
    place({ id: 'x3', eventId: 'sun13', positionId: 'cam', memberId: 'kofi', status: 'no', note: 'Family visit' }),
  ],
  away: [away({ memberId: 'lara', startsOn: '2026-12-20', endsOn: '2026-12-23' })],
  elsewhere: [{ memberId: 'nina', eventId: 'sun13', teamName: 'Choir' }],
};
const picks = fillOpenPlaces(plan);
const pick = (e: string, p: string) => picks.find((x) => x.eventId === e && x.positionId === p)?.memberId;
check('a place already filled is left alone', pick('sun6', 'cam') === undefined);
check('a place that isn’t needed is left alone', pick('wed9', 'stream') === undefined);
check('someone who said no isn’t offered the same place again', pick('sun13', 'cam') !== 'kofi');
check('someone on another team then isn’t offered (Nina on Choir on the 13th)', pick('sun13', 'cam') !== 'nina' && pick('sun13', 'stream') !== 'nina');
check('…so Lara (once this month) takes Camera 1 on the 13th', pick('sun13', 'cam') === 'lara', String(pick('sun13', 'cam')));
check('someone away isn’t offered (Lara away 20–23 Dec)', pick('sun20', 'cam') !== 'lara');
check('nobody beyond their most: Lara at twice is not offered on the 24th', pick('thu24', 'cam') !== 'lara');
check('their own most counts: Kofi (once a month) is offered once', picks.filter((p) => p.memberId === 'kofi').length <= 1);
check('whoever has served least comes first', pick('sun6', 'stream') === 'james' || pick('sun6', 'stream') === 'nina');
check('nobody twice in one service', !events.some((e) => new Set(picks.filter((p) => p.eventId === e.id).map((p) => p.memberId)).size !== picks.filter((p) => p.eventId === e.id).length));
check('a filled place that someone said no to reuses that place', picks.find((x) => x.eventId === 'sun13' && x.positionId === 'cam')?.placeId === 'x3');
check('every suggestion holds that position', picks.every((p) => plan.people.find((x) => x.memberId === p.memberId)!.positions.includes(p.positionId)));
const why = whyNot(plan, plan.people[2], events[2], 'cam');
check('why not, in words: "On Choir then"', why.never.includes('On Choir then'), why.never.join());
const lara = whyNot(plan, plan.people[1], events[3], 'cam');
check('why not: "Away"', lara.never.includes('Away'));
check('counting a month never counts a no', servingCount(plan.places, events, 'kofi', '2026-12') === 0 && servingCount(plan.places, events, 'lara', '2026-12') === 1);

// ---- Send
const drafts = [place({ id: 'd1' }), place({ id: 'd2', memberId: null }), place({ id: 'd3', status: 'asked' }), place({ id: 'd4', memberId: null, notNeeded: true })];
check('Send asks the planned places with someone in them, once', toSend(drafts).map((p) => p.id).join() === 'd1');
const soon = dueToAsk([place({ id: 'soon', eventId: 'sun13' }), place({ id: 'later', eventId: 'thu24' })], events, 1, new Date('2026-12-08T08:00:00'));
check('should be asked by now: within the team’s weeks ahead', soon.map((p) => p.id).join() === 'soon');

// ---- A new away day over a place someone said yes to
const now = Date.now();
const future = new Date(now + 10 * 86_400_000);
const fday = `${future.getFullYear()}-${String(future.getMonth() + 1).padStart(2, '0')}-${String(future.getDate()).padStart(2, '0')}`;
const fevents: OnlineEvent[] = [{ id: 'f', title: 'Sunday Celebration', kind: null, startsAt: at(fday) }];
const mine = [place({ id: 'y', eventId: 'f', status: 'yes' }), place({ id: 'n', eventId: 'f', positionId: 'stream', status: 'no' })];
check('saying yes, then adding that day away, is found', awayClashes(away({ startsOn: fday, endsOn: fday }), mine, fevents).map((c) => c.place.id).join() === 'y');
check('…but not when away only in the evening', awayClashes(away({ startsOn: fday, endsOn: fday, part: 'evening' }), mine, fevents).length === 0);
check('…nor away from another team only', awayClashes(away({ startsOn: fday, endsOn: fday, teamId: 'choir' }), mine, fevents).length === 0);

console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
