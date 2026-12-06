/**
 * Checks on the day without the database (D57, src/lib/online/todayWords.ts): when checking in is
 * open, who is here and who isn't yet in words, a stand-in in words and who may take it, the
 * booth's kept copy and the ticks it keeps without internet, today's serving people first at the
 * booth's sign-in (matched by name), and the run sheet's serving line. Who may check in whom is
 * checked in the database (CHECK 26). CI CHECK 31:
 *   npx esbuild tools/checks/online-today-check.ts --bundle --platform=node --alias:@=./src --outfile=/tmp/online-today-check.cjs && node /tmp/online-today-check.cjs
 */
const store = new Map<string, string>();
(globalThis as { localStorage?: unknown }).localStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
  removeItem: (k: string) => void store.delete(k),
};

import {
  applyTicks,
  asOfWords,
  boothOrder,
  hereWords,
  loadToday,
  notHere,
  notHereWords,
  noInternet,
  onTheDay,
  queuedTicks,
  saveToday,
  sendQueued,
  servicesNow,
  servingLine,
  servingMatch,
  tickOffline,
  todayCache,
  todayFor,
  todaysEvents,
  type TodayPerson,
} from '@/lib/online/todayWords';
import { swapsICanTake, swapWords, type Swap } from '@/lib/online/messageWords';
import { timeOf, type OnlineEvent, type Place } from '@/lib/online/schedule';

let failed = 0;
const check = (name: string, ok: boolean, detail = '') => {
  console.log(`${ok ? '✓' : '✗'} ${name}${!ok && detail ? `  (${detail})` : ''}`);
  if (!ok) failed++;
};
const t = (day: string, time: string) => new Date(`${day}T${time}:00`).getTime();
const iso = (day: string, time: string) => new Date(`${day}T${time}:00`).toISOString();

const sunday: OnlineEvent & { boothServiceId: string } = { id: 'e1', title: 'Sunday Celebration', kind: 'Sunday service', startsAt: iso('2026-12-06', '09:00'), boothServiceId: 'svc-1' };
const evening: OnlineEvent = { id: 'e2', title: 'Evening prayer', kind: null, startsAt: iso('2026-12-06', '18:00') };
const nextWeek: OnlineEvent = { id: 'e3', title: 'Sunday Celebration', kind: null, startsAt: iso('2026-12-13', '09:00') };

// ---- When checking in is open
check('opens 4 hours before', !onTheDay(sunday, t('2026-12-06', '04:59')) && onTheDay(sunday, t('2026-12-06', '05:00')));
check('…and closes 6 hours after it starts', onTheDay(sunday, t('2026-12-06', '15:00')) && !onTheDay(sunday, t('2026-12-06', '15:01')));
check(
  'today’s services: this morning’s and this evening’s, soonest first',
  todaysEvents([evening, nextWeek, sunday], t('2026-12-06', '07:00'))
    .map((e) => e.id)
    .join() === 'e1,e2',
);
check(
  '…a service already over is gone',
  todaysEvents([evening, sunday], t('2026-12-06', '16:00'))
    .map((e) => e.id)
    .join() === 'e2',
);
check('…next week isn’t today', todaysEvents([nextWeek], t('2026-12-06', '08:00')).length === 0);

// ---- Who is here
const names = { ruth: 'Sister Ruth', kemi: 'Kemi', james: 'Brother James', david: 'David', tobi: 'Tobi' };
const place = (id: string, memberId: string | null, status: Place['status'], extra: Partial<Place> = {}): Place => ({
  id,
  eventId: 'e1',
  teamId: 'media',
  positionId: id,
  memberId,
  status,
  notNeeded: false,
  note: null,
  askedBy: 'james',
  askedAt: iso('2026-11-29', '12:00'),
  answeredAt: null,
  ...extra,
});
const now = t('2026-12-06', '08:21');
const ruth = place('presentation', 'ruth', 'yes', { checkedInAt: iso('2026-12-06', '08:02'), checkedInBy: 'ruth', answeredAt: iso('2026-12-01', '10:00') });
const kemi = place('camera', 'kemi', 'yes', { answeredAt: iso('2026-12-03', '19:00') });
const david = place('stream', 'david', 'yes', { checkedInAt: iso('2026-12-06', '08:10'), checkedInBy: 'james' });
const tobi = place('lights', 'tobi', 'asked');
const open = place('sound', 'james', 'no', { note: 'Unwell' });
const hw = (p: Place) => hereWords(p, names, now);
check('Sister Ruth: here since 8:02', hw(ruth).state === 'here' && hw(ruth).words === `Here since ${timeOf(ruth.checkedInAt!)}` && hw(ruth).pill === 'Here', hw(ruth).words);
check('David, ticked by a leader, says who', hw(david).words === `Here since ${timeOf(david.checkedInAt!)} · ticked by Brother James`, hw(david).words);
check('Kemi said yes on Thursday and isn’t checked in', hw(kemi).state === 'missing' && hw(kemi).words === 'Said yes on Thursday · not checked in' && hw(kemi).pill === 'Not here yet', hw(kemi).words);
check('…said yes today', hereWords({ ...kemi, answeredAt: iso('2026-12-06', '07:00') }, names, now).words === 'Said yes today · not checked in');
check('…a long time ago: the date', hereWords({ ...kemi, answeredAt: iso('2026-11-20', '07:00') }, names, now).words === 'Said yes on 20 November · not checked in');
check('Tobi never answered', hw(tobi).words === 'Hasn’t answered · not checked in' && hw(tobi).state === 'missing');
check('a place someone can’t take is open, with why', hw(open).state === 'open' && hw(open).words === 'Brother James can’t come: Unwell');
check(
  'not here yet: Kemi and Tobi',
  notHere([ruth, kemi, david, tobi, open])
    .map((p) => p.memberId)
    .join() === 'kemi,tobi',
);
check('…in words', notHereWords([ruth, kemi, david, tobi, open]) === '2 not here yet' && notHereWords([ruth, david]) === 'Everyone is here');

// ---- A stand-in
const standIn: Swap = {
  id: 's1',
  placeId: 'camera',
  teamId: 'media',
  askedBy: 'james',
  offeredTo: null,
  note: 'Kemi isn’t here yet',
  state: 'open',
  takenBy: null,
  createdAt: iso('2026-12-06', '08:45'),
  decidedAt: null,
  kind: 'stand_in',
  forMember: 'kemi',
};
const lara = place('camera2', 'lara', 'yes');
const positions = [{ id: 'camera', name: 'Camera 1' }];
check('the leader sees who it is for', swapWords(standIn, names, kemi, sunday, positions).startsWith('Asking for a stand-in for Kemi’s Camera 1'), swapWords(standIn, names, kemi, sunday, positions));
check(
  '…once taken',
  swapWords({ ...standIn, state: 'taken', takenBy: 'tobi' }, names, kemi, sunday, positions).startsWith('Tobi stood in for Kemi on Camera 1'),
  swapWords({ ...standIn, state: 'taken', takenBy: 'tobi' }, names, kemi, sunday, positions),
);
check('…or not needed after all', swapWords({ ...standIn, state: 'withdrawn' }, names, kemi, sunday, positions).startsWith('No stand-in needed for Kemi’s Camera 1'));
const can = (me: string, places: Place[]) => swapsICanTake([standIn], places, [{ teamId: 'media', positionId: 'camera' }], me).length === 1;
check('someone on Camera 1 who is free can take it', can('ade', [kemi]));
check('…not someone already serving then', !can('lara', [kemi, { ...lara, positionId: 'other' }]));
check('…not Kemi herself (she is still in the place)', !can('kemi', [kemi]));
check('…not the leader who asked', !can('james', [kemi]));

// ---- The booth's kept copy
const label = (p: Place) => ({
  team: p.teamId === 'media' ? 'Media' : 'Choir',
  position: { presentation: 'Presentation', camera: 'Camera 1', stream: 'Stream', lights: 'Lights', sound: 'Sound', tenor: 'Tenor' }[p.positionId] ?? 'Serving',
});
const tenor: Place = { ...place('tenor', 'tobi', 'yes'), teamId: 'choir', eventId: 'e2' };
const draft = place('draft', 'david', 'draft');
const cache = todayCache('church', [sunday, evening, nextWeek], [ruth, kemi, david, tobi, open, draft, tenor, { ...place('x', 'ruth', 'yes'), eventId: 'e3' }], names, label, now);
const people = cache.services[0].people;
check('kept: today’s two services', cache.services.map((s) => s.id).join() === 'e1,e2');
check(
  '…with only people asked or coming (not the open place, not one never sent)',
  people
    .map((p) => p.name)
    .sort()
    .join() === 'David,Kemi,Sister Ruth,Tobi',
  people.map((p) => p.name).join(),
);
check('…by team and position', people.map((p) => p.position).join() === 'Camera 1,Lights,Presentation,Stream');
check('…who is here kept', people.find((p) => p.name === 'Kemi')!.checkedInAt === null && !!people.find((p) => p.name === 'Sister Ruth')!.checkedInAt);
saveToday(cache);
check('kept and read back', loadToday()?.services.length === 2 && asOfWords(loadToday()!) === `As of ${timeOf(cache.fetchedAt)} (no internet)`);
check(
  '…this morning’s service is over by 4 in the afternoon',
  servicesNow(loadToday(), t('2026-12-06', '16:00'))
    .map((s) => s.id)
    .join() === 'e2',
);
check('the run sheet finds its own service by the booth’s id', todayFor(cache, 'svc-1', now)?.id === 'e1' && todayFor(cache, 'other', now) === null);
check(
  '…and says who serves, by team',
  servingLine(todayFor(cache, 'svc-1', now))[0]?.people === 'Kemi (Camera 1), Tobi (Lights), Sister Ruth (Presentation), David (Stream)' &&
    servingLine(todayFor(cache, 'svc-1', now))[0]?.team === 'Media',
);

// ---- Without internet: ticks are kept, shown at once, sent when it is back
tickOffline('camera', true, t('2026-12-06', '08:30'));
check('a tick without internet is kept to send', queuedTicks().length === 1 && queuedTicks()[0].placeId === 'camera');
check('…and shows at once in the kept copy', !!loadToday()!.services[0].people.find((p) => p.name === 'Kemi')!.checkedInAt);
tickOffline('lights', true, t('2026-12-06', '08:31'));
tickOffline('lights', false, t('2026-12-06', '08:32'));
check('…a tick taken back replaces it (one each)', queuedTicks().length === 2 && queuedTicks().find((q) => q.placeId === 'lights')!.here === false);
check('…and Tobi is not ticked', loadToday()!.services[0].people.find((p) => p.name === 'Tobi')!.checkedInAt === null);
check(
  'applying a tick to someone already here keeps when they came',
  applyTicks(cache, [{ placeId: 'presentation', here: true, at: iso('2026-12-06', '09:00') }]).services[0].people.find((p) => p.name === 'Sister Ruth')!.checkedInAt === ruth.checkedInAt,
);

(async () => {
  const offline = async () => {
    throw new Error('Failed to fetch');
  };
  await sendQueued(offline);
  check('still no internet: nothing is lost', queuedTicks().length === 2);
  check(
    '“Can’t reach Voice Verses Online” is no internet, a refusal isn’t',
    noInternet(new Error('Can’t reach Voice Verses Online. Check the internet, then try again.')) && !noInternet(new Error('Checking in opens 4 hours before the service.')),
  );
  const sent: string[] = [];
  await sendQueued(async (id, here) => {
    if (id === 'lights') throw new Error('Checking in opens 4 hours before the service.');
    sent.push(`${id}:${here}`);
  });
  check('back online: sent, and a tick the database refuses is dropped', sent.join() === 'camera:true' && queuedTicks().length === 0, `${sent.join()} / ${queuedTicks().length}`);

  // ---- The booth's sign-in: today's serving people first
  const today: TodayPerson[] = people;
  const booth = [{ name: 'Pastor Joy' }, { name: 'Brother James' }, { name: 'Ruth' }, { name: 'David Okafor' }, { name: 'Kemi' }, { name: 'Ade' }];
  check('Ruth at the booth is Sister Ruth online (without the title)', servingMatch('Ruth', today).length === 1);
  check('…David Okafor isn’t matched to a David by first name alone (two words)', servingMatch('David Okafor', today).length === 0);
  check('…Brother James isn’t serving today (he can’t come)', servingMatch('Brother James', today).length === 0);
  const order = boothOrder(booth, today);
  check(
    'Ruth and Kemi come first, in the list’s own order',
    order
      .slice(0, 2)
      .map((x) => x.person.name)
      .join() === 'Ruth,Kemi',
    order.map((x) => x.person.name).join(),
  );
  check('…saying what they do today', order[0].serving === 'Serving today · Presentation' && order[1].serving === 'Serving today · Camera 1');
  check(
    '…then everyone else as before',
    order
      .slice(2)
      .map((x) => x.person.name)
      .join() === 'Pastor Joy,Brother James,David Okafor,Ade' && order[2].serving === '',
  );
  check(
    'no kept copy: the list as it was',
    boothOrder(booth, [])
      .map((x) => x.person.name)
      .join() === booth.map((b) => b.name).join(),
  );
  const two: TodayPerson[] = [...today, { ...today[0], placeId: 'p9', position: 'Sound' }];
  check('serving in two places says both', boothOrder([{ name: 'Kemi' }], two)[0].serving === 'Serving today · Camera 1 and Sound');

  console.log(failed ? `\n${failed} failed` : '\nall passed');
  process.exit(failed ? 1 : 0);
})();
