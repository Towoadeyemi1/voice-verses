/**
 * Checks People and roles at the booth (1.19.38, D50) in Node: off changes nothing; turning it on
 * makes the first super admin; codes are kept only as a salted hash, 5 wrong codes wait a minute;
 * roles decide what each person changes and Live and alerts are never locked; at most two super
 * admins and never none; open once, and Show me the fix, open a part; who changed what is written
 * down, a few minutes of the same change kept as one, and changes to services and songs in plain words.
 * The screens are in tools/e2e/people-and-roles.cjs. CI CHECK 23:
 *   npx esbuild tools/checks/people-check.ts --bundle --platform=node --alias:@=./src --outfile=/tmp/people-check.cjs && node /tmp/people-check.cjs
 */
const store = new Map<string, string>();
const g = globalThis as unknown as Record<string, unknown>;
g.localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v), removeItem: (k: string) => store.delete(k) };
g.window = globalThis;
g.dispatchEvent = () => true;
import * as people from '@/lib/people';
import { describeMediaChange, describeServiceChange } from '@/lib/changeWords';
import type { MediaItem, Service } from '@/types/service';

let failed = 0;
const check = (name: string, ok: boolean, detail = '') => {
  console.log(`${ok ? '✓' : '✗'} ${name}${!ok && detail ? `  (${detail})` : ''}`);
  if (!ok) failed++;
};

const files = new Map<string, Blob>();
people.setLogStore({ getFile: async (id) => files.get(id), saveFile: async (id, b) => void files.set(id, b) });
const settle = () => new Promise((r) => setTimeout(r, 20));

(async () => {
  // Off: a church that hasn't turned it on changes nothing
  check('off: every part can be changed', people.PARTS.every((p) => people.canChange(p.id)));
  check('off: People and roles can be changed', people.canManagePeople());
  people.logChange({ part: 'screens', what: 'changed something' });
  await settle();
  check('off: nothing is written down', (await people.loadLog()).length === 0);

  // Turning it on
  const daniel = await people.turnOn('Pastor Daniel', '2580');
  const raw = store.get('voice-verses-people') ?? '';
  check('turning it on makes the first super admin', daniel.superAdmin && people.loadPeople().enabled);
  check('…at the booth', people.currentPerson()?.id === daniel.id);
  check('codes are kept only as a salted hash', !raw.includes('2580') && /"salt":"[0-9a-f]{32}"/.test(raw) && /"codeHash":"[0-9a-f]{64}"/.test(raw));
  check('a super admin changes every part', people.PARTS.every((p) => people.canChange(p.id)) && people.canManagePeople());

  // Codes
  check('codes are 4 digits', people.isCode('0412') && !people.isCode('412') && !people.isCode('04a2'));
  check('easy codes are refused', people.tooEasy('1111') && people.tooEasy('1234') && people.tooEasy('6543') && !people.tooEasy('2580'));
  check('the right code', (await people.checkCode(daniel.id, '2580')).ok);
  const wrong = await people.checkCode(daniel.id, '0000');
  check('a wrong code says how many tries are left', !wrong.ok && wrong.triesLeft === 4, JSON.stringify(wrong));
  for (let i = 0; i < 3; i++) await people.checkCode(daniel.id, '0000');
  const fifth = await people.checkCode(daniel.id, '0000');
  check('5 wrong codes wait a minute', !fifth.ok && fifth.wait === 60, JSON.stringify(fifth));
  check('…even the right one waits', !!(await people.checkCode(daniel.id, '2580')).wait);
  const later = Date.now() + people.WAIT_MS + 1000;
  check('…then it is accepted again', (await people.checkCode(daniel.id, '2580', later)).ok);

  // Roles
  const samuel = people.addPerson('Samuel');
  const miriam = people.addPerson('Miriam', 'songs');
  check('a new person has no code until they choose it at the booth', !samuel.codeHash);
  check('initials and a colour of their own', people.initials('Sister Ruth') === 'SR' && people.initials('Samuel') === 'SA' && samuel.colour !== daniel.colour);
  await people.chooseCodeAndSignIn(samuel.id, '4826');
  check('Runs the presentation changes Live and alerts', people.canChange('live') && people.canChange('alerts'));
  check('…and nothing else', !people.canChange('screens') && !people.canChange('services') && !people.canChange('songs'));
  check('…and not People and roles', !people.canManagePeople());
  check('someone else’s part says who looks after it: the super admins when nobody else does', people.whoLooksAfter('screens').map((p) => p.name).join() === 'Pastor Daniel');
  check('…or whoever has it', people.whoLooksAfter('songs').map((p) => p.name).join() === 'Miriam');
  people.setPart(samuel.id, 'screens', 'change');
  check('a part changed by hand', people.canChange('screens'));
  check('…makes their own role', people.loadPeople().people.find((p) => p.id === samuel.id)?.preset === 'own');
  check('…said in a few words', people.describe(people.loadPeople().people.find((p) => p.id === samuel.id)!) === 'Changes screens and outputs');
  people.setPart(samuel.id, 'live', 'see');
  check('Live can never be locked', people.canChange('live'));
  people.setPart(samuel.id, 'screens', 'see');
  check('back to a role’s parts is that role again', people.loadPeople().people.find((p) => p.id === samuel.id)?.preset === 'present');

  // Open once, and Show me the fix
  people.openOnce('after');
  check('a super admin opens a part once', people.canChange('after'));
  people.closeOpenedOnce('after');
  check('…until they leave that page', !people.canChange('after'));
  people.beginFix();
  check('Show me the fix opens what it needs', people.canChange('listening'));
  people.endFix();
  check('…and only while it runs', !people.canChange('listening'));

  // Super admins: at most two, never none
  check('a second super admin', people.setSuperAdmin(miriam.id, true) === null && people.loadPeople().people.filter((p) => p.superAdmin).length === 2);
  check('…a third waits for one to step down', people.setSuperAdmin(samuel.id, true) === 'full');
  check('the last super admin can’t step down', people.setSuperAdmin(miriam.id, false) === null && people.setSuperAdmin(daniel.id, false) === 'last');
  check('…or be removed', people.canRemove(daniel.id) === 'last-super-admin');
  check('the person at the booth isn’t removed', people.canRemove(samuel.id) === 'at-booth');
  people.clearCode(miriam.id);
  check('New code: they choose another', !people.loadPeople().people.find((p) => p.id === miriam.id)?.codeHash);

  // Who changed what
  await people.loadLog();
  const before = (await people.loadLog()).length;
  people.logChange({ part: 'screens', what: 'changed the shape of a screen', undo: { type: 'key', key: 'voice-verses-screen-shapes', before: null, after: '{"projection":"4:3"}' }, coalesce: 'voice-verses-screen-shapes' });
  await settle();
  people.logChange({ part: 'screens', what: 'changed the shape of a screen', undo: { type: 'key', key: 'voice-verses-screen-shapes', before: '{"projection":"4:3"}', after: '{"projection":"16:10"}' }, coalesce: 'voice-verses-screen-shapes' });
  await settle();
  const log = await people.loadLog();
  const last = log[log.length - 1];
  check('changes are written down with who made them', last.by === 'Samuel' && people.sentence(last) === 'Samuel changed the shape of a screen');
  check('…the same change a few minutes apart is one', log.length === before + 1 && last.undo?.type === 'key' && last.undo.before === null && last.undo.after === '{"projection":"16:10"}', JSON.stringify(last.undo));
  people.logChange({ part: 'services', what: 'changed “Sunday”', by: 'Planning Center' });
  await settle();
  check('…another app is named as itself', (await people.loadLog()).slice(-1)[0].by === 'Planning Center');
  people.logChange({ part: 'media', what: 'changed the church logo', undo: { type: 'key', key: 'global-service-logo', before: null, after: 'x'.repeat(300 * 1024) } });
  await settle();
  check('…a change too big to keep is listed, without Put it back', !(await people.loadLog()).slice(-1)[0].undo);
  check('…kept with the services, not in the settings', files.has('people-changes'));

  // Plain words for services and songs
  const svc = (sections: Service['sections'], name = 'Sunday Celebration'): Service => ({ id: 's', name, date: new Date('2026-12-06'), startTime: '09:00', sections, isTemplate: false, updatedAt: 'a' }) as Service;
  const part = (id: string, name: string) => ({ id, name, slides: [] });
  const a = svc([{ id: 'w', name: 'Worship', subsections: [part('1', 'Welcome')] }, { id: 'm', name: 'Word', subsections: [part('2', 'Sermon')] }]);
  const b = svc([{ id: 'w', name: 'Worship', subsections: [part('1', 'Welcome')] }, { id: 'm', name: 'Word', subsections: [part('2', 'Sermon'), part('3', 'Communion')] }]);
  check('a part added', describeServiceChange(a, b)?.what === 'added Communion to “Sunday Celebration”');
  check('a part removed', describeServiceChange(b, a)?.what === 'removed Communion from “Sunday Celebration”');
  check('a service added', describeServiceChange(null, a)?.what === 'added the service “Sunday Celebration”');
  check('renamed', describeServiceChange(a, svc(a.sections, 'Easter Sunday'))?.what === 'renamed “Sunday Celebration” to “Easter Sunday”');
  check('saved with no change: nothing to write down', describeServiceChange(a, { ...a, updatedAt: 'b' }) === null);
  const song: MediaItem = { id: 'h', type: 'song', name: 'Amazing Grace', lyrics: 'Amazing grace! how sweet the sound', createdAt: new Date(0) };
  check('a song’s words changed', describeMediaChange(song, { ...song, lyrics: 'Amazing grace! How sweet the sound' })?.what === 'changed the words of “Amazing Grace”');
  check('a song added', describeMediaChange(null, song)?.what === 'added the song “Amazing Grace”');

  // Switching and turning off
  people.turnOff();
  check('turned off: anyone changes anything again', people.PARTS.every((p) => people.canChange(p.id)) && people.currentPerson() === null);
  check('…people and their codes are kept for next time', people.loadPeople().people.length === 3);
  await settle();
  check('…and turning it off is written down', /turned off Ask who is at the booth/.test((await people.loadLog()).slice(-1)[0].what));

  console.log(failed ? `\n${failed} failed` : '\nall passed');
  process.exit(failed ? 1 : 0);
})();
