/**
 * Checks the run sheet (1.19.33, approved mock-up docs/design/church-online.html): what each part
 * says it holds, which part is ON AIR, done, NEXT, the time left, how far behind or ahead, when the
 * service ends, and that saving only tells the screens when something they show changed. The window
 * and the network are in tools/e2e/run-sheet.cjs. CI CHECK 18:
 *   npx esbuild tools/checks/run-sheet-check.ts --bundle --platform=node --alias:@=./src --outfile=/tmp/run-sheet-check.cjs && node /tmp/run-sheet-check.cjs
 */
const store = new Map<string, string>();
(globalThis as unknown as Record<string, unknown>).localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v), removeItem: (k: string) => store.delete(k) };
(globalThis as unknown as Record<string, unknown>).window = Object.assign(globalThis, { addEventListener() {}, removeEventListener() {}, dispatchEvent: () => { told++; return true; } });
let told = 0;
import { aboutPart, buildRunSheet, loadRunSheet, runSheetView, saveRunSheet } from '@/lib/runSheet';
import type { Service, Slide } from '@/types/service';

let failed = 0;
const check = (name: string, ok: boolean, detail = '') => {
  console.log(`${ok ? '✓' : '✗'} ${name}${!ok && detail ? `  (${detail})` : ''}`);
  if (!ok) failed++;
};

const lyric = (id: string, songTitle: string) => ({ id, type: 'lyrics', title: songTitle, songTitle, slideNumber: 1, totalSlides: 1, content: '' }) as Slide;
const slide = (id: string, type: string) => ({ id, type, title: id, content: '', imageUrl: '', mediaId: '', loop: false, sound: false }) as unknown as Slide;
const day = new Date(2026, 11, 6);
const service: Service = {
  id: 'svc', name: 'Sunday Celebration', date: day, startTime: '10:00', isTemplate: false,
  sections: [
    { id: 's1', name: 'Before the service', subsections: [{ id: 'cd', name: 'Countdown', slides: [slide('c1', 'blank')], countdown: { enabled: true, durationMinutes: 5, displayTargets: ['main'], alertEnabled: false } }] },
    { id: 's2', name: 'Worship', subsections: [{ id: 'w', name: 'Worship', slides: [lyric('l1', 'Holy, Holy, Holy'), lyric('l2', 'Holy, Holy, Holy'), lyric('l3', 'Amazing Grace')], countdown: { enabled: true, durationMinutes: 20, displayTargets: ['main'], alertEnabled: false } }] },
    { id: 's3', name: 'Notices', subsections: [{ id: 'n', name: 'Announcements', slides: [slide('a1', 'announcement'), slide('a2', 'announcement'), slide('v1', 'video')] }] },
    { id: 's4', name: 'The Word', subsections: [{ id: 'm', name: 'Sermon', slides: [] }] },
  ],
};

// What each part holds
check('songs in order, said once each', aboutPart(service.sections[1].subsections[0]) === 'Holy, Holy, Holy, then Amazing Grace', aboutPart(service.sections[1].subsections[0]));
check('slides and a video counted', aboutPart(service.sections[2].subsections[0]) === '2 slides, 1 video', aboutPart(service.sections[2].subsections[0]));

// Before the service: nothing on air, the first part next
const at = (h: number, m: number, s = 0) => new Date(2026, 11, 6, h, m, s).getTime();
const before = buildRunSheet(service, null)!;
let v = runSheetView(before, at(9, 55));
check('before: nothing on air', v.now === null && v.left === null);
check('before: the first part is next', v.next?.id === 'cd' && v.rows[0].state === 'next');
check('planned start times', v.rows.map((r) => r.at).join(' ') === '10:00 10:05 10:25 10:30', v.rows.map((r) => r.at).join(' '));
check('planned end', v.ends === '11:05', v.ends);

// Worship went on air two minutes late
const worship = buildRunSheet(service, { id: 'w', at: at(10, 7) })!;
v = runSheetView(worship, at(10, 13, 48));
check('ON AIR is worship', v.now?.id === 'w' && v.rows[1].state === 'on');
check('done before, next after', v.rows[0].state === 'done' && v.rows[2].state === 'next' && v.rows[3].state === 'later');
check('time left', v.left === 20 * 60_000 - (6 * 60_000 + 48_000), String(v.left));
check('2 min behind', v.drift === 2, String(v.drift));
check('ends 2 min later', v.ends === '11:07', v.ends);

// Worship runs 3 minutes over
v = runSheetView(worship, at(10, 30));
check('over: time left negative', v.left === -3 * 60_000, String(v.left));
check('over: 5 min behind (2 late + 3 over)', v.drift === 5, String(v.drift));

// Started early
v = runSheetView(buildRunSheet(service, { id: 'n', at: at(10, 22) })!, at(10, 23));
check('3 min ahead', v.drift === -3, String(v.drift));

// A part no longer in the service isn't on air
check('unknown part: nothing on air', buildRunSheet(service, { id: 'gone', at: at(10, 0) })!.liveId === null);

// A rehearsal on another day, or hours off the plan, has no ahead or behind
const rehearsal = { ...worship, liveAt: new Date(2026, 11, 3, 10, 7).getTime() };
check('another day: no ahead or behind', runSheetView(rehearsal, new Date(2026, 11, 3, 10, 13).getTime()).drift === null);
check('hours early: no ahead or behind', runSheetView({ ...worship, liveAt: at(3, 30) }, at(3, 31)).drift === null);

// Saving tells the screens only when something they show changed
told = 0;
saveRunSheet(worship);
saveRunSheet({ ...worship, updatedAt: worship.updatedAt + 5000 });
check('saved once for the same sheet', told === 1, String(told));
check('read back', loadRunSheet()?.liveId === 'w');
saveRunSheet(null);
check('cleared', loadRunSheet() === null && told === 2);

if (failed) {
  console.log(`\n${failed} run sheet check(s) failed`);
  process.exit(1);
}
console.log('\nAll run sheet checks passed');
