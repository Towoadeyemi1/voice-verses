// The run sheet (1.19.33, approved mock-up docs/design/church-online.html, screens 1 and 2): put on
// a screen from Settings → Screens like any output, it follows the part on air (ON AIR, its time
// left, done, NEXT); another computer's browser shows the same through network outputs, and a phone
// gets the phone layout. Sample service only (public-domain hymns).
const { chromium } = require('playwright');
const { OUT, launch, plugInSecondDisplay, check, done } = require('./lib.cjs');

/** Loads a part from the timeline and takes it live, the way a volunteer does */
async function goLive(win, name) {
  await win.locator(`[aria-label="Order of service"] button[title$=": ${name}"]`).first().click();
  await win.waitForTimeout(700);
  await win.locator('[data-guide="take"]').click();
  await win.waitForTimeout(1200);
}

(async () => {
  const { app, win, errors } = await launch('run-sheet');
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setBounds({ x: 0, y: 0, width: 1440, height: 900 }));
  await win.evaluate(() => localStorage.setItem('voice-verses-network', JSON.stringify({ enabled: true, port: 47100 })));
  await win.reload();
  await win.waitForTimeout(3500);

  // On a screen, like any output
  await plugInSecondDisplay(app);
  const config = await win.evaluate(async () => window.voiceVerses.screens.set({ projection: null, lowerThird: null, confidence: null, runSheet: 4242 }));
  check('Settings → Screens can put the run sheet on a screen', config.runSheet === 4242, JSON.stringify(config));
  await win.waitForTimeout(2500);
  const sheetWin = app.windows().find((w) => /run-sheet/.test(w.url()));
  check('…its window opens there by itself', !!sheetWin);
  check('…before the service: the first part is next', (await sheetWin.locator('[data-run-sheet="before"]').count()) === 1 || (await sheetWin.locator('[data-run-sheet]').getAttribute('data-run-sheet')) === 'before');

  // A part goes on air
  await goLive(win, 'Welcome');
  await sheetWin.waitForTimeout(1500);
  check('ON AIR follows the part on air', (await sheetWin.locator('[data-on-air]').getAttribute('data-on-air')) === 'Welcome', await sheetWin.locator('[data-on-air]').getAttribute('data-on-air'));
  check('…the part before is done', (await sheetWin.locator('[data-part="Countdown"]').getAttribute('data-state')) === 'done');
  check('…the next part is NEXT', (await sheetWin.locator('[data-state="next"]').count()) === 1);
  const left1 = await sheetWin.locator('[data-time-left]').innerText();
  await sheetWin.waitForTimeout(2200);
  const left2 = await sheetWin.locator('[data-time-left]').innerText();
  check('…its time left counts down', left1 !== left2 && /^\d+:\d\d$/.test(left2), `${left1} → ${left2}`);
  await sheetWin.screenshot({ path: `${OUT}/run-sheet-1-screen.png` });

  // The next part
  await goLive(win, 'Holy, Holy, Holy');
  await sheetWin.waitForTimeout(1500);
  check('the next part on air moves ON AIR along', (await sheetWin.locator('[data-on-air]').getAttribute('data-on-air')) === 'Holy, Holy, Holy');
  check('…and Welcome is done', (await sheetWin.locator('[data-part="Welcome"]').getAttribute('data-state')) === 'done');

  // Another computer's browser (a TV backstage) and a phone, through network outputs
  const browser = await chromium.launch();
  const tv = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await tv.goto('http://127.0.0.1:47100/');
  await tv.waitForTimeout(1500);
  check('a TV’s browser offers the run sheet', (await tv.getByRole('link', { name: /Run sheet/ }).count()) === 1);
  await tv.getByRole('link', { name: /Run sheet/ }).click();
  await tv.waitForTimeout(2500);
  check('…and shows the same part ON AIR', (await tv.locator('[data-on-air]').getAttribute('data-on-air').catch(() => '')) === 'Holy, Holy, Holy');
  await tv.screenshot({ path: `${OUT}/run-sheet-2-tv-browser.png` });
  const phone = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  await phone.goto('http://127.0.0.1:47100/#/run-sheet');
  await phone.waitForTimeout(2500);
  check('a phone gets the phone layout, ON AIR first', /ON AIR/.test(await phone.locator('.rsp-card.on').innerText().catch(() => '')) && /Holy, Holy, Holy/.test(await phone.locator('.rsp-card.on').innerText()));
  await phone.screenshot({ path: `${OUT}/run-sheet-3-phone.png` });

  // The TV follows the next change
  await goLive(win, 'Welcome');
  await tv.waitForTimeout(2500);
  check('the TV follows the booth', (await tv.locator('[data-on-air]').getAttribute('data-on-air')) === 'Welcome');

  // Who serves today, from the booth's kept copy of Voice Verses Online (D57)
  const sheetName = await win.evaluate(() => JSON.parse(localStorage.getItem('voice-verses-run-sheet') || '{}').service);
  const serviceId = await win.evaluate(
    (name) =>
      new Promise((done) => {
        const r = indexedDB.open('cornerstone-bible-db');
        r.onsuccess = () => {
          const all = r.result.transaction('services').objectStore('services').getAll();
          all.onsuccess = () => done((all.result.find((s) => s.name === name) || {}).id || null);
        };
      }),
    sheetName,
  );
  await win.evaluate((id) => {
    const people = [
      ['Sister Ruth', 'Media', 'Presentation'],
      ['David', 'Media', 'Stream'],
      ['Brother James', 'Choir', 'Keys'],
    ].map(([name, team, position], i) => ({ placeId: `p${i}`, memberId: `m${i}`, name, team, position, status: 'yes', checkedInAt: null }));
    localStorage.setItem('voice-verses-online-today', JSON.stringify({ churchId: 'c', fetchedAt: new Date().toISOString(), services: [{ id: 'e1', title: 'Sunday', startsAt: new Date().toISOString(), boothServiceId: id, people }] }));
    window.dispatchEvent(new CustomEvent('voice-verses-online-today-changed'));
  }, serviceId);
  await tv.waitForTimeout(2500);
  const serving = await sheetWin.locator('[data-run-sheet-serving]').innerText().catch(() => '');
  check('the run sheet shows who serves today, by team', /Media · Sister Ruth \(Presentation\), David \(Stream\)/.test(serving) && /Choir · Brother James \(Keys\)/.test(serving), serving || String(serviceId));
  check('…on the TV too', /Sister Ruth \(Presentation\)/.test(await tv.locator('[data-run-sheet-serving]').innerText().catch(() => '')));
  await sheetWin.screenshot({ path: `${OUT}/run-sheet-4-serving.png` });

  check('no errors in the window', errors.length === 0, errors.join(' | '));
  await browser.close();
  await app.close();
  done();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
