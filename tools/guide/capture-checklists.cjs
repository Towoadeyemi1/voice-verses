/**
 * The user guide's pictures for Checklists before the service (1.19.39): who is ready and ticking a
 * list, making a list, and a step that can't be done on the live screen and in the booth check.
 * Writes docs/user-guide/img/checklists-1-ready.jpg … checklists-4-check.jpg.
 *   ELECTRON_BUILD=true npx vite build && xvfb-run -a -s "-screen 0 3840x1600x24" node tools/guide/capture-checklists.cjs
 * then python3 tools/guide/build.py
 */
const path = require('path');
const { launch, setBounds, plugInSecondDisplay } = require('../e2e/lib.cjs');
const { m, makeShot } = require('./marks.cjs');

const IMG = path.resolve(__dirname, '../../docs/user-guide/img');
const only = process.env.SHOTS ? new Set(process.env.SHOTS.split(',')) : null;
const missing = [];
const shot = makeShot(IMG, only, missing);
const go = async (win, hash, wait = 1800) => {
  await win.evaluate((h) => (location.hash = h), hash);
  await win.waitForTimeout(wait);
};
const row = (win, position) => win.locator(`[data-ready-entry="${position}"]`);
const make = async (win, starter) => {
  await win.locator(`[data-starter="${starter}"]`).click();
  await win.waitForTimeout(400);
  await win.locator('[data-ck-save]').click();
  await win.waitForTimeout(600);
};

(async () => {
  const { app, win } = await launch('guide-checklists');
  await setBounds(app, 1440, 900);
  await win.waitForTimeout(3000);

  // Today's service, starting in 25 minutes (a copy of the sample: public-domain hymns)
  const soon = new Date(Date.now() + 25 * 60_000);
  const start = `${String(soon.getHours()).padStart(2, '0')}:${String(soon.getMinutes()).padStart(2, '0')}`;
  await win.evaluate(
    (start) =>
      new Promise((res) => {
        const r = indexedDB.open('cornerstone-bible-db');
        r.onsuccess = () => {
          const t = r.result.transaction('services', 'readwrite');
          const store = t.objectStore('services');
          const q = store.getAll();
          q.onsuccess = () => {
            const s = JSON.parse(JSON.stringify(q.result.find((x) => x.name === 'Sample: Sunday Celebration')));
            Object.assign(s, { id: 'svc-today', name: 'Sunday Celebration', startTime: start, sample: false, type: 'Sunday service', date: new Date() });
            store.put(s);
          };
          t.oncomplete = () => res(true);
        };
      }),
    start,
  );
  await plugInSecondDisplay(app);
  await win.evaluate(() => window.voiceVerses.screens.set({ projection: 4242, lowerThird: null, confidence: null, runSheet: null }));
  await win.waitForTimeout(2000);

  // The lists, from the ready-made ones
  await go(win, '#/checklists');
  await make(win, 'Presentation before the service');
  await make(win, 'Sound before the service');
  await make(win, 'Camera before the service');

  // Making a list: the Stream list, opened to change
  await win.locator('[data-starter="Stream before the service"]').click();
  await win.waitForTimeout(500);
  await win.locator('[data-ck-type="Sunday service"]').click();
  await win.locator('[data-checklist-editor]').scrollIntoViewIfNeeded();
  await win.evaluate(() => window.scrollBy(0, -80));
  await win.waitForTimeout(300);
  await shot(win, 'checklists-2-make', [
    m(win.locator('[data-ck-name]'), 1, 'tl'),
    m(win.locator('[data-ck-position="Stream"]'), 2, 'tr'),
    m(win.locator('[data-ck-type="Sunday service"]'), 3, 'tr'),
    m(win.locator('[data-ck-due]'), 4, 'tr'),
    m(win.locator('[data-ck-auto="1"]'), 5, 'tr'),
  ]);
  await win.locator('[data-ck-save]').click();
  await win.waitForTimeout(600);

  // Ticking at the booth
  await win.reload();
  await win.waitForTimeout(4000);
  await row(win, 'Sound').click();
  const sound = win.locator('[data-tick-list="Sound"]');
  await sound.locator('[data-doer]').fill('Brother James');
  await sound.locator('[data-doer]').blur();
  for (const step of ['Every microphone tested from the platform', 'Spare batteries for the radio microphones', 'The band’s line check done']) await sound.locator(`[data-step="${step}"] .ck-box`).click();
  await row(win, 'Presentation').click();
  const pres = win.locator('[data-tick-list="Presentation"]');
  await pres.locator('[data-doer]').fill('Sister Ruth');
  await pres.locator('[data-doer]').blur();
  for (const step of ['The stage monitor is showing', 'Songs gone through with the worship leader', 'Announcements checked for spelling', 'The preacher’s microphone is heard']) await pres.locator(`[data-step="${step}"] .ck-box`).click();
  await row(win, 'Camera 2').click();
  const cam2 = win.locator('[data-tick-list="Camera 2"]');
  await cam2.locator('[data-doer]').fill('Tobi');
  await cam2.locator('[data-doer]').blur();
  await cam2.locator('[data-step="Battery charged, and the spare in the bag"] .ck-box').click();
  await row(win, 'Camera 1').click();
  const cam1 = win.locator('[data-tick-list="Camera 1"]');
  await cam1.locator('[data-doer]').fill('Kemi');
  await cam1.locator('[data-doer]').blur();
  await cam1.locator('[data-step="Battery charged, and the spare in the bag"] .ck-box').click();
  await cam1.locator('[data-step="Card has room: at least an hour"] .ck-box').click();
  await cam1.locator('[data-step="White balance set on the pulpit"] [data-step-cant]').click();
  await cam1.locator('[data-step-why]').fill('the pulpit light is off');
  await cam1.locator('[data-step-report]').click();
  await win.waitForTimeout(400);
  await win.evaluate(() => window.scrollTo(0, 190));
  await win.waitForTimeout(300);
  await shot(win, 'checklists-1-ready', [
    m(row(win, 'Camera 1'), 1, 'tl'),
    m(row(win, 'Presentation').locator('.d'), 2, 'tr'),
    m(cam1.locator('[data-doer]'), 3, 'tr'),
    m(cam1.locator('[data-step="Card has room: at least an hour"] .ck-box'), 4, 'tl'),
    m(cam1.locator('[data-step="Headset: talk to the booth"] [data-step-note]'), 5, 'bl'),
    m(cam1.locator('[data-step="White balance set on the pulpit"] [data-step-fine]'), 6, 'tr'),
  ]);

  // The live screen, then the booth check
  await go(win, '#/', 6500);
  await shot(win, 'checklists-3-live', [
    m(win.locator('[data-guardian-warning^="checklist-"]'), 1, 'bl'),
    m(win.locator('[data-guardian-warning^="checklist-"] [data-show-fix]'), 2, 'br'),
  ]);
  await win.locator('[data-guardian-warning^="checklist-"] button', { hasText: 'Not now' }).click();
  await win.locator('[data-booth-check]').click();
  await win.waitForTimeout(2500);
  await win.locator('[data-check="checklists"]').scrollIntoViewIfNeeded();
  await shot(win, 'checklists-4-check', [
    m(win.locator('[data-booth-check]'), 1, 'tl'),
    m(win.locator('[data-check="checklists"]'), 2, 'bl'),
    m(win.locator('[data-show-fix="checklists"]'), 3, 'tr'),
  ]);

  if (missing.length) console.log(`marks not found: ${missing.join(', ')}`);
  await app.close();
  process.exit(missing.length ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
