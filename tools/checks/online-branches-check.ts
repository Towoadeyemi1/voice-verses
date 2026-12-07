/**
 * Checks branches without the database (D62, src/lib/online/branchWords.ts): only well-made places
 * kept, which of the three ways the branches are set, what choosing one does, how each place reads
 * on a branch's card, how a branch's booth follows its part while keeping what was set only on it,
 * the licence's limit in words, and that the migration keeps the limit for the owner alone. Who may
 * read and write what is checked in the database (CHECK 26). CI CHECK 36:
 *   npx esbuild tools/checks/online-branches-check.ts --bundle --platform=node --alias:@=./src --outfile=/tmp/online-branches-check.cjs && node /tmp/online-branches-check.cjs
 */
import { readFileSync } from 'fs';
import { applyMode, canAdd, chip, followBranch, limitLine, modeOf, oursPublishes, placesFrom, samePlaces, type Branch } from '@/lib/online/branchWords';
import { episodeLine } from '@/lib/online/podcastWords';
import type { PodcastSettings } from '@/lib/podcastPlaces';

let failed = 0;
const check = (name: string, ok: boolean, detail = '') => {
  console.log(`${ok ? '✓' : '✗'} ${name}${!ok && detail ? `  (${detail})` : ''}`);
  if (!ok) failed++;
};

// ---- What was saved
check(
  'only places Voice Verses knows, each once, with only their name and how they go',
  JSON.stringify(placesFrom([{ kind: 'ours', publish: false }, { kind: 'ours' }, { kind: 'myspace' }, { kind: 'podbean', name: ' Youth Nights ', publish: true, key: 'x' }, null, 'x'])) ===
    '[{"kind":"ours","publish":false},{"kind":"podbean","name":"Youth Nights","publish":true}]',
  JSON.stringify(
    placesFrom([
      { kind: 'ours', publish: false },
      { kind: 'podbean', name: ' Youth Nights ', publish: true, key: 'x' },
    ]),
  ),
);
check('nothing saved: no places', placesFrom(null).length === 0 && placesFrom({}).length === 0);

// ---- The three ways
const main: Branch = { id: 'm', name: 'Main church', isMain: true, places: [{ kind: 'ours', publish: true }, { kind: 'buzzsprout', publish: false }, { kind: 'computer' }] };
const north: Branch = { id: 'n', name: 'North campus', isMain: false, places: [{ kind: 'ours', publish: false }] };
const youth: Branch = { id: 'y', name: 'Youth church', isMain: false, places: [{ kind: 'podbean', name: 'Youth Nights', publish: true }, { kind: 'spotify' }] };
const village: Branch = { id: 'v', name: 'Village outreach', isMain: false, places: [{ kind: 'computer' }] };
const all = [main, north, youth, village];
check('the mock-up’s four branches: some of each', modeOf(all) === 'some');
const one = applyMode('one', all);
check('one podcast: every branch to Our podcast', one.every((b) => b.places.some((p) => p.kind === 'ours')) && modeOf(one) === 'one');
check('…the main church published, the others waiting for it', one[0].places[0].publish === true && one.slice(1).every((b) => b.places[0].publish === false));
check(
  '…this computer kept where it was, hosts gone',
  JSON.stringify(one[0].places) === '[{"kind":"ours","publish":true},{"kind":"computer"}]' && JSON.stringify(one[3].places) === '[{"kind":"ours","publish":false},{"kind":"computer"}]',
);
const each = applyMode('each', all);
check('each its own: Our podcast stays with the main church only', each.filter((b) => b.places.some((p) => p.kind === 'ours')).length === 1 && each[0].places.some((p) => p.kind === 'ours'));
check('…a branch left with nowhere keeps its sermons on its computer', JSON.stringify(each[1].places) === '[{"kind":"computer"}]');
check('…its own host stays', JSON.stringify(each[2].places) === JSON.stringify(youth.places));
check('…and reads as each its own', modeOf(each) === 'each', modeOf(each));
check('some of each changes nothing', applyMode('some', all) === all);
check(
  'two branches on the same host is some of each',
  modeOf([
    { ...main, places: [{ kind: 'podbean' }] },
    { ...north, places: [{ kind: 'podbean' }] },
  ]) === 'some',
);
check('no branches yet: one', modeOf([]) === 'one');

// ---- On a branch's card
check(
  'Our podcast at the main church: published',
  JSON.stringify(chip({ kind: 'ours', publish: true }, true, 'Grace Chapel Sermons', false)) === '{"name":"Our podcast","how":"Grace Chapel Sermons · published"}',
);
check('…at a branch: waits for the main church', chip({ kind: 'ours', publish: false }, false, 'Grace Chapel Sermons', false).how === 'Grace Chapel Sermons · waits for the main church to approve');
check(
  '…not said either way: the main church publishes, a branch waits',
  chip({ kind: 'ours' }, true, null, false).how === 'published' && chip({ kind: 'ours' }, false, null, false).how === 'waits for the main church to approve',
);
check(
  'a host sent straight to: a draft, or published',
  chip({ kind: 'buzzsprout' }, true, null, false).how === 'a draft' && chip({ kind: 'podbean', name: 'Youth Nights', publish: true }, false, null, false).how === 'Youth Nights · published',
);
check('a host made ready by hand', JSON.stringify(chip({ kind: 'spotify' }, false, null, false)) === '{"name":"Spotify for Creators","how":"made ready"}');
check('this computer only: saved, no internet needed', JSON.stringify(chip({ kind: 'computer' }, false, null, true)) === '{"name":"This computer only","how":"saved, no internet needed"}');
check(
  'Our podcast published by the branch’s own setting',
  oursPublishes(north) === false && oursPublishes(main) === true && oursPublishes({ isMain: false, places: [{ kind: 'ours', publish: true }] }),
);

// ---- A branch's booth follows its part
const local: PodcastSettings = {
  author: 'Grace Chapel',
  places: [
    { id: 'computer', kind: 'computer', name: 'This computer', folder: '/sermons', start: 'w1', end: '', on: true },
    { id: 'p1', kind: 'podigee', name: 'Our own', start: '', end: '', on: true },
  ],
};
const followed = followBranch(local, north);
const ours = followed.places.find((p) => p.kind === 'ours');
check('the church’s place is added, marked as the church’s', !!ours && ours.church === true && ours.publish === false && ours.id === 'ours' && ours.start === '' && ours.on);
check(
  'places set only here stay, with their welcome and folder',
  followed.places[0].folder === '/sermons' && followed.places[0].start === 'w1' && !followed.places[0].church && followed.places.some((p) => p.kind === 'podigee' && !p.church),
);
const welcomed = { ...followed, places: followed.places.map((p) => (p.kind === 'ours' ? { ...p, start: 'w1' } : p)) };
const again = followBranch(welcomed, north);
check('following again changes nothing, and keeps the welcome chosen here', samePlaces(welcomed, again) && again.places.find((p) => p.kind === 'ours')?.start === 'w1');
const approved = followBranch(welcomed, { isMain: false, places: [{ kind: 'ours', publish: true }] });
check('the admin lets it publish at once: it follows', approved.places.find((p) => p.kind === 'ours')?.publish === true);
const moved = followBranch(welcomed, youth);
check(
  'a place the church took away goes; the new ones come',
  !moved.places.some((p) => p.kind === 'ours') &&
    moved.places.some((p) => p.kind === 'podbean' && p.church && p.name === 'Youth Nights' && p.publish === true) &&
    moved.places.some((p) => p.kind === 'spotify' && p.church),
);
check('…still keeping what was set only here', moved.places.some((p) => p.kind === 'podigee') && moved.places.some((p) => p.kind === 'computer'));
const named = followBranch({ ...local, places: [...local.places, { id: 'pb', kind: 'podbean', name: 'Our name', start: '', end: '', on: true }] }, youth);
check('a place already here keeps the name given here', named.places.find((p) => p.kind === 'podbean')?.name === 'Our name' && named.places.filter((p) => p.kind === 'podbean').length === 1);
check('a host made ready keeps its upload page', moved.places.find((p) => p.kind === 'spotify')?.url === 'https://creators.spotify.com/');

// ---- The licence
check('no limit: nothing said, always room', limitLine(3, null) === '' && canAdd(50, null));
check('with a limit', limitLine(2, 3) === '2 of 3 branches your licence allows' && canAdd(2, 3) && !canAdd(3, 3));

// ---- Latest, with the branch
check('an episode’s line names its branch', episodeLine({ preachedAt: new Date(2026, 11, 6, 11).toISOString(), seconds: 2160, branch: 'North campus' }) === 'Sun 6 Dec · North campus · 36 min');

// ---- The migration
const sql = readFileSync('supabase/migrations/20261215000000_online_branches.sql', 'utf8');
check('the limit can be read, never changed, by the church', /grant select \(branch_limit\) on public\.churches to authenticated;/.test(sql) && !/grant update[^;]*branch_limit/.test(sql));
check('the branches are closed to anyone signed out', /revoke all on public\.branches from anon, authenticated;/.test(sql) && !/to anon/.test(sql));
check('which one is main is never set directly', /grant insert \(church_id, name, places\)/.test(sql) && /grant update \(name, places\)/.test(sql));
check('places carry no keys: only kind, name and publish', /k not in \('kind', 'name', 'publish'\)/.test(sql));
check('booths and episodes keep to their own church’s branches', /foreign key \(branch_id, church_id\) references public\.branches \(id, church_id\)/.test(sql));

console.log(failed ? `\n${failed} failed` : '\nAll the branches checks pass');
process.exit(failed ? 1 : 0);
