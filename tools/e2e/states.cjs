// Every state in words (1.19.23, approved mock-up docs/design/cards-and-states.html), in the real app:
//  - storage made slow on purpose: Media, Services and the live screen's library show the shape of what
//    is coming (never "empty" while it loads), then the real list;
//  - storage that won't answer: each says what went wrong, and Try again;
//  - empty: the library's Songs says "No songs yet" with Add a song (to Media) and From SongSelect (the steps);
//  - a file that can't be added stays on the page with what to do, until closed;
//  - a field that's wrong: ProPresenter's address says what is wrong under it;
//  - long names get two lines, and the whole name when pointed at.
const path = require('path');
const fs = require('fs');
const { OUT, launch, check, done } = require('./lib.cjs');

(async () => {
  const { app, win, errors } = await launch('states');
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setBounds({ x: 0, y: 0, width: 1440, height: 900 }));
  // Slow or broken storage, on purpose, chosen by a key the test sets (none: as normal)
  await app.context().addInitScript(() => {
    const mode = localStorage.getItem('vv-test-storage');
    if (!mode) return;
    const open = IDBFactory.prototype.open;
    IDBFactory.prototype.open = function (...args) {
      const req = open.apply(this, args);
      let ok = null;
      let bad = null;
      Object.defineProperty(req, 'onsuccess', { set: (fn) => (ok = fn), get: () => ok, configurable: true });
      Object.defineProperty(req, 'onerror', { set: (fn) => (bad = fn), get: () => bad, configurable: true });
      req.addEventListener('success', (e) => {
        if (mode === 'broken') setTimeout(() => bad && bad.call(req, new Event('error')), 30);
        else setTimeout(() => ok && ok.call(req, e), 2500);
      });
      return req;
    };
  });
  const until = async (fn, ms = 8000) => {
    const end = Date.now() + ms;
    while (Date.now() < end) {
      if (await fn().catch(() => false)) return true;
      await win.waitForTimeout(150);
    }
    return false;
  };
  const go = (h) => win.evaluate((x) => (location.hash = x), h);
  const text = (sel) => win.locator(sel).first().innerText().catch(() => '');
  const storage = async (mode) => {
    await win.evaluate((m) => (m ? localStorage.setItem('vv-test-storage', m) : localStorage.removeItem('vv-test-storage')), mode);
    await win.reload();
    await win.waitForTimeout(400);
  };
  await win.waitForTimeout(2500);

  // Slow storage: the shape of what is coming, then the list
  await storage('slow');
  await go('#/media-library');
  check('Media, loading: the shape of the list, never "empty"', await until(async () => (await win.locator('[data-state-loading]').count()) > 0, 3000) && !/Your library is empty/.test(await text('main')));
  check('…then the songs arrive', await until(async () => /Amazing Grace/.test(await text('main')), 9000));
  await go('#/service-planner');
  const loadingDay = await until(async () => (await win.locator('[data-state-loading]').count()) > 0, 3000);
  check('Services, loading: never "Nothing planned" while the services are on their way', loadingDay && !/Nothing planned for this day/.test(await text('main')));
  await win.screenshot({ path: `${OUT}/states-1-loading.png` });

  // Storage that won't answer
  await storage('broken');
  await go('#/media-library');
  check('Media, a problem: says so, with Try again', await until(async () => /Your media didn't load/.test(await text('[data-state-problem]'))) && /Try again/.test(await text('[data-state-problem]')));
  await go('#/service-planner');
  check('Services, a problem: says so, with Try again', await until(async () => /This day's services didn't load/.test(await text('[data-state-problem]'))));
  await win.screenshot({ path: `${OUT}/states-2-problem.png` });
  await go('#/');
  await win.waitForTimeout(1200);
  const lib = win.locator('[data-guide="library"]');
  if (await lib.isVisible()) await lib.click();
  await win.waitForTimeout(400);
  await win.locator('[data-library-tab="songs"]').filter({ visible: true }).first().dispatchEvent('mousedown');
  check('the library’s songs, a problem: says so, with Try again', await until(async () => /Your songs didn't load/.test(await text('[data-state-problem]'))));
  await win.keyboard.press('Escape');

  // Empty: no songs, no services
  await storage(null);
  await win.evaluate(() => new Promise((res) => {
    const r = indexedDB.open('cornerstone-bible-db');
    r.onsuccess = () => { const tx = r.result.transaction(['media', 'services'], 'readwrite'); tx.objectStore('media').clear(); tx.objectStore('services').clear(); tx.oncomplete = res; };
  }));
  await win.reload();
  await win.waitForTimeout(2500);
  if (await lib.isVisible()) await lib.click();
  await win.waitForTimeout(400);
  await win.locator('[data-library-tab="songs"]').filter({ visible: true }).first().dispatchEvent('mousedown');
  check('the library’s songs, empty: "No songs yet", with what will be there', await until(async () => /No songs yet/.test(await text('[data-state-empty]')) && /singing finds them/.test(await text('[data-state-empty]'))));
  await win.screenshot({ path: `${OUT}/states-3-empty.png` });
  await win.locator('[data-state-empty] button').filter({ hasText: 'From SongSelect' }).click();
  check('From SongSelect opens Media with the steps', await until(async () => /media-library/.test(win.url()) && /Add a song from SongSelect/.test(await text('main'))));

  // A file that can't be added stays on the page
  const bad = path.join(OUT, 'Sermon clip.mkv');
  fs.writeFileSync(bad, Buffer.alloc(64));
  await win.locator('input[type="file"]').first().setInputFiles({ name: 'Sermon clip.mkv', mimeType: 'video/x-matroska', buffer: fs.readFileSync(bad) });
  check('a file that can’t be added: what went wrong and what to do', await until(async () => /“Sermon clip.mkv” wasn't added/.test(await text('[data-state-banner]')) && /MP4, MOV and WEBM/.test(await text('[data-state-banner]'))));
  await win.waitForTimeout(7000);
  check('…still there after the messages in the corner would have gone', (await win.locator('[data-state-banner]').count()) === 1);
  await win.screenshot({ path: `${OUT}/states-4-banner.png` });
  await win.locator('[data-state-banner] button').filter({ hasText: 'Close' }).click();
  check('…until closed', (await win.locator('[data-state-banner]').count()) === 0);

  // A field that's wrong
  await go('#/settings');
  await win.waitForTimeout(1000);
  await win.locator('[data-pane="propresenter"]').click();
  await win.waitForTimeout(800);
  await win.locator('summary').filter({ hasText: 'Type the address yourself' }).click();
  await win.locator('#pp-host').fill('192.168.1');
  await win.locator('#pp-port').click();
  check('a wrong address says what is wrong under it', await until(async () => /This address has three numbers. It needs four, like 192\.168\.1\.20/.test(await text('[data-field-problem]'))), await text('[data-field-problem]'));
  check('…and the field is marked', (await win.locator('#pp-host').getAttribute('aria-invalid')) === 'true');
  await win.locator('#pp-host').fill('192.168.1.20');
  await win.locator('#pp-port').click();
  check('…and stops saying so once it is right', await until(async () => (await win.locator('[data-field-problem]').count()) === 0));

  // Long names
  const long = 'Christmas Carols by Candlelight with the Children’s Nativity';
  await win.evaluate((name) => new Promise((res) => {
    const r = indexedDB.open('cornerstone-bible-db');
    r.onsuccess = () => {
      const tx = r.result.transaction('services', 'readwrite');
      const when = new Date(Date.now() + 5 * 86_400_000);
      tx.objectStore('services').put({ id: 'svc-long', name, date: when, startTime: '18:00', isTemplate: false, sections: [] });
      tx.oncomplete = res;
    };
  }), long);
  await go('#/service-planner');
  await win.waitForTimeout(1500);
  const shown = win.locator(`[title="${long}"]`).first();
  const lines = await shown.evaluate((e) => Math.round(e.getBoundingClientRect().height / parseFloat(getComputedStyle(e).lineHeight))).catch(() => 0);
  check('a long name gets two lines, and the whole name when pointed at', lines === 2, `${lines} line(s)`);

  check('no errors in the window', errors.filter((e) => !/indexedDB|IDB|storage|Error getting (services|media)/i.test(e)).length === 0, errors.join(' | '));
  await app.close();
  done();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
