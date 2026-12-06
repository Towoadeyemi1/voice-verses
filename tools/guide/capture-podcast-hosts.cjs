/**
 * The user guide's pictures for sending straight to the podcast host (1.19.40): Settings → Podcast with
 * Buzzsprout connected and Podbean being connected, and Send the episode once sent. Uses the stand-in
 * for the hosts (tools/e2e/podcast-hosts-standin.cjs), so it needs no account.
 * Writes docs/user-guide/img/after-9-connect.jpg and after-10-sent.jpg.
 *   ELECTRON_BUILD=true npx vite build && xvfb-run -a -s "-screen 0 3840x1600x24" node tools/guide/capture-podcast-hosts.cjs
 * then python3 tools/guide/build.py
 */
const fs = require('fs');
const path = require('path');
const { OUT, launch, setBounds } = require('../e2e/lib.cjs');
const { seed } = require('../e2e/recording-seed.cjs');
const standin = require('../e2e/podcast-hosts-standin.cjs');
const { m, makeShot } = require('./marks.cjs');

const IMG = path.resolve(__dirname, '../../docs/user-guide/img');
const only = process.env.SHOTS ? new Set(process.env.SHOTS.split(',')) : null;
const missing = [];
const shot = makeShot(IMG, only, missing);

/** Scrolls whatever scrolls so the element's top sits just under the page bar */
const reveal = (win, selector, gap = 140) =>
  win.evaluate(([sel, gap]) => {
    const el = document.querySelector(sel);
    let p = el.parentElement;
    while (p && !(p.scrollHeight > p.clientHeight && /auto|scroll/.test(getComputedStyle(p).overflowY))) p = p.parentElement;
    (p ?? document.scrollingElement).scrollBy(0, el.getBoundingClientRect().top - gap);
  }, [selector, gap]);

(async () => {
  const hosts = await standin.start();
  process.env.VV_TEST_PODCAST_BASE = hosts.base;
  const profile = path.join(OUT, 'profile-guide-hosts');
  fs.rmSync(profile, { recursive: true, force: true });
  seed(profile);
  const sermons = path.join(OUT, 'guide-hosts', 'Sermons');
  fs.rmSync(path.dirname(sermons), { recursive: true, force: true });

  const { app, win } = await launch('guide-hosts', { keep: true });
  await setBounds(app, 1440, 900);
  await app.evaluate(({ shell }) => {
    shell.openExternal = async () => {};
  });
  await win.evaluate((folder) => {
    localStorage.setItem(
      'podcast-settings',
      JSON.stringify({
        author: 'Grace Chapel',
        places: [
          { id: 'computer', kind: 'computer', name: 'This computer', folder, start: '', end: '', on: true },
          { id: 'bz', kind: 'buzzsprout', name: 'Grace Chapel Sermons on Buzzsprout', url: 'https://www.buzzsprout.com/', start: '', end: '', on: true },
          { id: 'pb', kind: 'podbean', name: 'Youth Nights on Podbean', url: 'https://www.podbean.com/', start: '', end: '', on: true },
        ],
      }),
    );
  }, sermons);
  const place = (id) => win.locator(`[data-podcast-place="${id}"]`);

  // Settings → Podcast: Buzzsprout connected, Podbean about to be
  await win.evaluate(() => (location.hash = '#/settings?pane=podcast'));
  await win.waitForSelector('[data-podcast-page]', { timeout: 15000 });
  await win.waitForTimeout(800);
  await place('bz').locator('[data-host-field="0"]').fill(standin.KEYS.buzzsprout);
  await place('bz').locator('[data-connect-host]').click();
  await win.waitForSelector('[data-podcast-place="bz"] [data-host-connected]', { timeout: 10000 });
  await place('pb').locator('[data-host-field="0"]').fill(standin.KEYS.podbean[0]);
  await place('pb').locator('[data-host-field="1"]').fill(standin.KEYS.podbean[1]);
  await win.waitForTimeout(4500); // the message goes
  await reveal(win, '[data-podcast-place="bz"]');
  await win.waitForTimeout(400);
  await shot(win, 'after-9-connect', [
    m(place('bz').locator('.text .d').first(), 1, 'tr'),
    m(place('bz').locator('[data-host-podcast]'), 2, 'tl'),
    m(place('bz').getByRole('radiogroup'), 3, 'tr'),
    m(place('bz').locator('[data-forget-host-ask]'), 4, 'bl'),
    m(place('pb').locator('[data-host-field="1"]'), 5, 'tr'),
    m(place('pb').locator('[data-connect-host]'), 6, 'bl'),
  ]);
  await place('pb').locator('[data-connect-host]').click();
  await win.waitForSelector('[data-podcast-place="pb"] [data-host-connected]', { timeout: 10000 });
  await place('pb').getByRole('radio', { name: 'Published' }).click();
  await win.waitForTimeout(300);

  // After the service → Send the episode, sent
  await win.evaluate(() => (location.hash = '#/after-the-service'));
  await win.waitForSelector('[data-send-episode]', { timeout: 15000 });
  await win.waitForTimeout(800);
  await win.locator('[data-send]').click();
  await win.waitForFunction(() => /Published/.test(document.querySelector('[data-place="pb"]')?.textContent ?? '') && /Send to/.test(document.querySelector('[data-send]')?.textContent ?? ''), null, { timeout: 60000 });
  await win.waitForTimeout(4500); // the message goes
  await reveal(win, '[data-send-episode]', 96);
  await win.waitForTimeout(400);
  await shot(win, 'after-10-sent', [
    m(win.locator('[data-place="bz"]'), 1, 'tl'),
    m(win.locator('[data-place="pb"]'), 2, 'bl'),
    m(win.locator('[data-place="pb"] button[aria-label^="Open it on"]'), 3, 'tr'),
  ]);

  await app.close();
  await hosts.close();
  if (missing.length) {
    console.log('Marks not found:', missing.join(', '));
    process.exit(1);
  }
  console.log('Podcast host pictures taken');
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
