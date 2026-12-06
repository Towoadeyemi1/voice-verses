// Checklists before the service (1.19.39, approved mock-up docs/design/serving-teams.html, screen 9):
// lists made from ready-made ones for positions at the booth; who is ready for today's service; ticked
// at the booth, with a note and "Can't do this one", which the live screen says at once and the booth
// check counts; what Voice Verses can see (the projector showing, the service loaded) ticks itself;
// someone whose role doesn't look after the services ticks lists but can't change them; Live never waits.
const { OUT, launch, plugInSecondDisplay, check, done } = require('./lib.cjs');

const go = async (win, hash, wait = 1800) => {
  await win.evaluate((h) => (location.hash = h), hash);
  await win.waitForTimeout(wait);
};
const row = (win, position) => win.locator(`[data-ready-entry="${position}"]`);

(async () => {
  const { app, win, errors } = await launch('checklists');
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setBounds({ x: 0, y: 0, width: 1440, height: 900 }));
  await win.waitForTimeout(3000);

  // Today's service, starting in 20 minutes (a copy of the sample: public-domain hymns)
  const soon = new Date(Date.now() + 20 * 60_000);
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
  if (start < '00:30') console.log('(the service starts just after midnight; run again later in the day for the whole check)');

  // Services → Checklists
  await go(win, '#/service-planner');
  await win.locator('[data-open-checklists]').last().click();
  await win.waitForTimeout(1800);
  check('Services opens the checklists', (await win.evaluate(() => location.hash)).startsWith('#/checklists'));
  check('the page names today’s service and when it starts', new RegExp(`Sunday Celebration, today[\\s\\S]*Starts ${Number(start.slice(0, 2))}:${start.slice(3)}`).test(await win.locator('[data-checklists]').innerText()));
  check('no lists yet: said in words, with ready-made ones to start from', (await win.locator('[data-state-empty]').innerText()).includes('No checklists yet') && (await win.locator('[data-starter]').count()) === 4);

  // Making lists from the ready-made ones
  await win.locator('[data-starter="Camera before the service"]').click();
  await win.waitForTimeout(500);
  check('a ready-made list opens to change', (await win.locator('[data-ck-name]').inputValue()) === 'Camera before the service' && (await win.locator('[data-ck-position="Camera 1"]').getAttribute('aria-pressed')) === 'true');
  await win.locator('[data-ck-save]').click();
  await win.waitForTimeout(800);
  await win.locator('[data-starter="Presentation before the service"]').click();
  await win.waitForTimeout(500);
  await win.locator('[data-ck-save]').click();
  await win.waitForTimeout(800);
  check('the lists are kept', (await win.locator('[data-checklist]').count()) === 2);
  check('who is ready lists each position on its own', (await row(win, 'Camera 1').count()) === 1 && (await row(win, 'Camera 2').count()) === 1 && (await row(win, 'Presentation').count()) === 1);
  check('…not started, with when it is due', /Not started · due/.test(await row(win, 'Camera 2').innerText()));

  // A blank list: what it needs before it is kept
  await win.locator('[data-make-checklist]').click();
  await win.waitForTimeout(400);
  await win.locator('[data-ck-save]').click();
  check('a list with no one to do it is not kept, and says why', /at least one position/.test(await win.locator('[data-checklist-editor]').innerText()));
  await win.locator('[data-checklist-editor] button', { hasText: 'Cancel' }).click();

  // What Voice Verses can see ticks itself: the service is loaded, and the projector has its screen
  await plugInSecondDisplay(app);
  await win.evaluate(() => window.voiceVerses.screens.set({ projection: 4242, lowerThird: null, confidence: null, runSheet: null }));
  await win.waitForTimeout(2500);
  await win.reload();
  await win.waitForTimeout(4000);
  await row(win, 'Presentation').click();
  await win.waitForTimeout(500);
  const ticked = (text) => win.locator(`[data-tick-list="Presentation"] [data-step="${text}"]`);
  check('the app ticks “Today’s service is loaded”', (await ticked('Today’s service is loaded').getAttribute('data-step-state')) === 'done' && /Ticked by the app/.test(await ticked('Today’s service is loaded').innerText()));
  check('…and “The projector is showing”', (await ticked('The projector is showing').getAttribute('data-step-state')) === 'done', await ticked('The projector is showing').innerText());
  check('…but not what it can’t see (the stage monitor has no screen)', (await ticked('The stage monitor is showing').getAttribute('data-step-state')) === 'open');

  // Kemi ticks Camera 1 at the booth
  await row(win, 'Camera 1').click();
  await win.waitForTimeout(400);
  const list = win.locator('[data-tick-list="Camera 1"]');
  await list.locator('[data-doer]').fill('Kemi');
  await list.locator('[data-doer]').blur();
  await list.locator('[data-step="Battery charged, and the spare in the bag"] .ck-box').click();
  await list.locator('[data-step="Card has room: at least an hour"] .ck-box').click();
  await list.locator('[data-step="Headset: talk to the booth"] [data-step-note]').fill('David answered');
  await list.locator('[data-step="Headset: talk to the booth"] [data-step-note]').press('Enter');
  await win.waitForTimeout(400);
  check('ticks and a note count', /3 of 4/.test(await row(win, 'Camera 1').innerText()) && /Camera 1 · Kemi/.test(await row(win, 'Camera 1').innerText()), await row(win, 'Camera 1').innerText());
  await list.locator('[data-step="White balance set on the pulpit"] [data-step-cant]').click();
  await list.locator('[data-step-why]').fill('the pulpit light is off');
  await list.locator('[data-step-report]').click();
  await win.waitForTimeout(500);
  check('Can’t do this one: a problem, with why', (await row(win, 'Camera 1').getAttribute('data-ready-state')) === 'problem' && /Can’t: white balance set on the pulpit, the pulpit light is off/.test(await row(win, 'Camera 1').innerText()));
  await win.screenshot({ path: `${OUT}/checklists-1-page.png` });

  // The live screen says so at once, and the booth check counts it
  await go(win, '#/', 6500);
  const warning = win.locator('[data-guardian-warning^="checklist-"]');
  check('the live screen says so at once', (await warning.count()) === 1 && /Kemi \(Camera 1\) can’t:[\s\S]*White balance set on the pulpit\. The pulpit light is off\./.test(await warning.innerText()), (await warning.count()) ? await warning.innerText() : 'none');
  await win.screenshot({ path: `${OUT}/checklists-2-live-warning.png` });
  await win.locator('[data-booth-check]').click();
  await win.waitForTimeout(2500);
  const line = win.locator('[data-check="checklists"]');
  check('the booth check has a line for the checklists', (await line.getAttribute('data-state')) === 'warn' && /0 of 3 ready; Camera 1 has a problem/.test(await line.innerText()), await line.innerText().catch(() => 'none'));
  await win.locator('[data-show-fix="checklists"]').click();
  await win.waitForTimeout(1500);
  check('Open the checklists goes there', (await win.evaluate(() => location.hash)).startsWith('#/checklists'));

  // It's fine now
  await row(win, 'Camera 1').click();
  await win.locator('[data-tick-list="Camera 1"] [data-step-fine]').click();
  await win.locator('[data-tick-list="Camera 1"] [data-step="White balance set on the pulpit"] .ck-box').click();
  await win.waitForTimeout(400);
  check('It’s fine now, then ticked: Camera 1 is ready', (await row(win, 'Camera 1').getAttribute('data-ready-state')) === 'ready');
  await go(win, '#/', 6500);
  check('…and the live screen stops saying so', (await win.locator('[data-guardian-warning^="checklist-"]').count()) === 0);

  // Changing a list: only a type of service it fits
  await go(win, '#/checklists');
  await win.locator('[data-change-checklist="Camera before the service"]').click();
  await win.locator('[data-ck-type="Christmas"]').click();
  await win.locator('[data-ck-save]').click();
  await win.waitForTimeout(800);
  check('a list for Christmas only is not on today’s Sunday service', (await row(win, 'Camera 1').count()) === 0 && (await row(win, 'Presentation').count()) === 1);
  await win.locator('[data-change-checklist="Camera before the service"]').click();
  await win.locator('[data-ck-type="every"]').click();
  await win.locator('[data-ck-save]').click();
  await win.waitForTimeout(800);
  check('…and back for every service, with what was ticked', (await row(win, 'Camera 1').getAttribute('data-ready-state')) === 'ready');

  // Someone whose role doesn't look after the services ticks, but can't change the lists
  await win.evaluate(() => {
    localStorage.setItem(
      'voice-verses-people',
      JSON.stringify({
        enabled: true,
        people: [
          { id: 'p-daniel', name: 'Pastor Daniel', colour: '#7c3aed', preset: 'admin', parts: {}, superAdmin: true, salt: 'x', codeHash: 'x' },
          { id: 'p-kemi', name: 'Kemi', colour: '#156e37', preset: 'present', parts: {}, superAdmin: false, salt: 'x', codeHash: 'x' },
        ],
      }),
    );
    localStorage.setItem('voice-verses-at-booth', JSON.stringify({ personId: 'p-kemi', since: new Date().toISOString() }));
  });
  await win.reload();
  await win.waitForTimeout(3500);
  check('changing the lists is for whoever looks after the services', (await win.locator('[data-make-checklist]').count()) === 0 && (await win.locator('[data-change-checklist]').count()) === 0 && (await win.locator('[data-starter]').count()) === 0 && /Changing them is for whoever looks after the services/.test(await win.locator('[data-checklist-lists]').innerText()));
  await row(win, 'Camera 2').click();
  await win.waitForTimeout(400);
  const kemiBox = win.locator('[data-tick-list="Camera 2"] [data-step="Card has room: at least an hour"] .ck-box');
  check('…but ticking is open to everyone', !(await kemiBox.evaluate((b) => !!b.closest('[inert]'))));
  await kemiBox.click();
  await win.waitForTimeout(400);
  check('…and the person at the booth is named', /Camera 2 · Kemi/.test(await row(win, 'Camera 2').innerText()), await row(win, 'Camera 2').innerText());
  await win.screenshot({ path: `${OUT}/checklists-3-ticking.png` });

  check('no page errors', errors.length === 0, errors.join(' | '));
  await app.close();
  done();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
