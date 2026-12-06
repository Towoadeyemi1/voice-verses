/**
 * Checks the checklists before the service (1.19.39, D51) in Node: a list is for its positions and
 * the types of service it fits, due a set time before the start; ticks are kept per service and day
 * and forgotten after two weeks; a note counts once written; a step that can't be done is a problem
 * with its reason; what Voice Verses can see ticks itself and never over a person's mark; who is
 * ready in words for the booth check. The screens are in tools/e2e/checklists.cjs. CI CHECK 24:
 *   npx esbuild tools/checks/checklist-check.ts --bundle --platform=node --alias:@=./src --outfile=/tmp/checklist-check.cjs && node /tmp/checklist-check.cjs
 */
const store = new Map<string, string>();
const g = globalThis as unknown as Record<string, unknown>;
g.localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v), removeItem: (k: string) => store.delete(k) };
g.window = globalThis;
g.dispatchEvent = () => true;
import * as ck from '@/lib/checklists';
import type { Service } from '@/types/service';

let failed = 0;
const check = (name: string, ok: boolean, detail = '') => {
  console.log(`${ok ? '✓' : '✗'} ${name}${!ok && detail ? `  (${detail})` : ''}`);
  if (!ok) failed++;
};

const sunday = new Date(2026, 11, 6);
const service = (over: Partial<Service> = {}): Service => ({ id: 'svc-1', name: 'Sunday Celebration', date: sunday, startTime: '09:00', sections: [], isTemplate: false, type: 'Sunday service', ...over });
const at = (h: number, m: number) => new Date(2026, 11, 6, h, m).getTime();
const svc = service();

// Making lists
check('nothing until a list is made', ck.loadChecklists().length === 0 && ck.entriesFor(svc, at(8, 0)).length === 0);
const camera = ck.saveChecklist(ck.fromStarter(ck.STARTERS.find((s) => s.name.startsWith('Camera'))!, 'Samuel'));
check('a ready-made list keeps its steps, positions and maker', camera.steps.length === 4 && camera.positions.join() === 'Camera 1,Camera 2' && camera.madeBy === 'Samuel');
check('it is for every service unless types are chosen', camera.types.length === 0 && ck.typesInWords(camera.types) === 'Every service');
const blank = ck.cleanChecklist({ name: '  ', positions: [' Sound ', 'Sound', ''], steps: [{ id: 'a', text: '  ', kind: 'tick' }, { id: 'b', text: 'Spare batteries', kind: 'tick' }], dueBefore: 999 });
check('a list is tidied: no empty steps, no repeated positions, a name, at most 4 hours ahead', blank.steps.length === 1 && blank.positions.join() === 'Sound' && blank.name === 'Before the service' && blank.dueBefore === 240);
const unknownAuto = ck.cleanChecklist({ positions: ['Sound'], steps: [{ id: 's', text: 'x', kind: 'tick', auto: 'telepathy' as ck.AutoCheck }] });
check('only checks Voice Verses can make are kept as ticked by the app', !unknownAuto.steps[0].auto);
const carols = ck.saveChecklist({ name: 'Carols: candles', positions: ['Stage'], types: ['Christmas'], dueBefore: 30, steps: [{ id: 'c1', text: 'Candles out', kind: 'tick' }] });

// For a service
check('each position of a list ticks its own', ck.entriesFor(svc, at(8, 0)).map((e) => e.position).join() === 'Camera 1,Camera 2');
check('a list for another type of service is left out', !ck.entriesFor(svc, at(8, 0)).some((e) => e.list.id === carols.id));
check('…and is there for that type', ck.entriesFor(service({ name: 'Carols by candlelight', type: 'Christmas' }), at(8, 0)).some((e) => e.list.id === carols.id));
check('due 15 minutes before a 9:00 start is 8:45', ck.clock(ck.dueAt(svc, camera)) === '8:45');
const first = ck.entriesFor(svc, at(8, 30))[0];
check('not started, in words', first.state === 'not-started' && ck.entryDetail(first) === 'Not started · due 8:45' && ck.entryPill(first) === 'Not started');
check('…and late after the time it was due', ck.entriesFor(svc, at(8, 50))[0].late && !first.late);

// Ticking
const [battery, card, white, headset] = camera.steps;
ck.setDoer(svc, camera.id, 'Camera 1', 'Kemi');
ck.markStep(svc, camera.id, 'Camera 1', battery.id, { state: 'done', by: 'Kemi' });
ck.markStep(svc, camera.id, 'Camera 1', card.id, { state: 'done', by: 'Kemi' });
let kemi = ck.entriesFor(svc, at(8, 33))[0];
check('ticks count, and the person is named', kemi.done === 2 && kemi.state === 'started' && ck.entryName(kemi) === 'Camera 1 · Kemi' && ck.entryPill(kemi) === '2 of 4');
check('Camera 2 is not touched by Camera 1’s ticks', ck.entriesFor(svc, at(8, 33))[1].done === 0);
ck.markStep(svc, camera.id, 'Camera 1', headset.id, { state: 'done' });
check('a note step counts only once its words are written', ck.entriesFor(svc, at(8, 33))[0].done === 2);
ck.markStep(svc, camera.id, 'Camera 1', headset.id, { state: 'done', note: 'David answered' });
check('…and then it counts', ck.entriesFor(svc, at(8, 33))[0].done === 3);
ck.markStep(svc, camera.id, 'Camera 1', white.id, { state: 'cant', why: 'the pulpit light is off', by: 'Kemi' });
kemi = ck.entriesFor(svc, at(8, 38))[0];
check('a step that can’t be done is a problem, with why', kemi.state === 'problem' && kemi.problems[0].why === 'the pulpit light is off');
check('…said in words', ck.entryDetail(kemi) === 'Can’t: white balance set on the pulpit, the pulpit light is off' && ck.entryPill(kemi) === 'A problem');
ck.markStep(svc, camera.id, 'Camera 1', white.id, null);
ck.markStep(svc, camera.id, 'Camera 1', white.id, { state: 'done' });
check('It’s fine now, then ticked: ready', ck.entriesFor(svc, at(8, 40))[0].state === 'ready');
check('the ticks are for this service and day only', ck.entriesFor(service({ date: new Date(2026, 11, 13) }), at(8, 0))[0].done === 0 && ck.entriesFor(service({ id: 'svc-2' }), at(8, 0))[0].done === 0);

// Ticked by Voice Verses
const presentation = ck.saveChecklist(ck.fromStarter(ck.STARTERS[0], 'Sister Ruth'));
const results = ck.autoResults(
  [
    { id: 'screen-projection', state: 'ok' },
    { id: 'screen-confidence', state: 'problem' },
    { id: 'service', state: 'ok' },
  ],
  true,
);
check('what the booth check sees: projector yes, stage monitor no, microphone heard', results.projector === true && results.stage === false && results.microphone === true && results.propresenter === undefined);
check('an output going out by DeckLink or NDI counts too', ck.autoResults([{ id: 'sdi-projection', state: 'ok' }, { id: 'ndi-projection', state: 'ok' }]).projector === true);
check('nothing heard is not a tick', ck.autoResults([], false).microphone === undefined);
const stageStep = presentation.steps.find((s) => s.auto === 'stage')!;
ck.markStep(svc, presentation.id, 'Presentation', stageStep.id, { state: 'cant', why: 'the TV is off' });
const ticked = ck.applyAuto(svc, results);
const pres = ck.entriesFor(svc, at(8, 40)).find((e) => e.list.id === presentation.id)!;
check('the app ticks the projector, the service and the microphone', ticked === 3 && pres.byApp.length === 3, String(ticked));
check('…never over what a person marked', pres.run.marks[stageStep.id].state === 'cant');
check('…and ticks once', ck.applyAuto(svc, results) === 0);
const stream = ck.saveChecklist(ck.fromStarter(ck.STARTERS[2]));
ck.applyAuto(svc, { lowerThird: true });
const streamEntry = ck.entriesFor(svc, at(8, 40)).find((e) => e.list.id === stream.id)!;
check('a list the app has ticked shows how far it has got', streamEntry.state === 'started' && streamEntry.done === 1 && ck.entryPill(streamEntry) === '1 of 4');
ck.removeChecklist(stream.id);
for (const s of presentation.steps) if (!pres.run.marks[s.id] || pres.run.marks[s.id].state === 'cant') ck.markStep(svc, presentation.id, 'Presentation', s.id, { state: 'done' });
const ready = ck.entriesFor(svc, at(8, 41)).find((e) => e.list.id === presentation.id)!;
check('ready, with what the app ticked in words', ready.state === 'ready' && ck.entryDetail(ready) === '6 of 6 · 3 ticked by the app: the projector is showing, today’s service is loaded, the microphone is heard', ck.entryDetail(ready));

// The booth check's one line
const all = ck.entriesFor(svc, at(8, 50));
const line = ck.summary(all);
check('who is ready, for the booth check', line.state === 'warn' && line.detail === '2 of 3 ready; Camera 2 not done by 8:45.', line.detail);
check('all ready reads as ready', ck.summary(all.filter((e) => e.state === 'ready')).state === 'ok');

// Two weeks
const runs = ck.loadRuns();
runs['old|2026-11-01|x|Sound'] = { marks: {}, day: '2026-11-01' };
store.set(ck.RUNS_KEY, JSON.stringify(runs));
ck.markStep(service({ date: new Date() }), camera.id, 'Camera 1', battery.id, { state: 'done' });
check('ticks are forgotten after two weeks', !Object.keys(ck.loadRuns()).some((k) => k.startsWith('old|')));

// Removing a list
ck.removeChecklist(carols.id);
check('a list removed is gone', !ck.loadChecklists().some((l) => l.id === carols.id) && ck.loadChecklists().length === 2);
store.set(ck.CHECKLISTS_KEY, '{not json');
check('a broken store reads as no lists, never a crash', ck.loadChecklists().length === 0);

console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
