/**
 * The user guide's pictures for Where sermons go (1.19.37): Settings → Podcast with a welcome and a
 * closing and two places, Send the episode on After the service (sent), and Get it ready for Spotify
 * for Creators. A sermon is seeded as tools/e2e/after-the-service-review.cjs does.
 * Writes docs/user-guide/img/after-5-send.jpg, after-6-ready.jpg and after-7-podcast.jpg.
 *   ELECTRON_BUILD=true npx vite build && xvfb-run -a -s "-screen 0 3840x1600x24" node tools/guide/capture-where-sermons-go.cjs
 * then python3 tools/guide/build.py
 */
const fs = require('fs');
const path = require('path');
const { OUT, launch, setBounds } = require('../e2e/lib.cjs');
const { seed } = require('../e2e/recording-seed.cjs');
const { m, makeShot } = require('./marks.cjs');

const IMG = path.resolve(__dirname, '../../docs/user-guide/img');
const only = process.env.SHOTS ? new Set(process.env.SHOTS.split(',')) : null;
const missing = [];
const shot = makeShot(IMG, only, missing);

const tone = (file, seconds, rate, freq) => {
  const n = Math.round(seconds * rate);
  const b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(Math.sin((2 * Math.PI * freq * i) / rate) * 9000), 44 + i * 2);
  fs.writeFileSync(file, b);
};


/** Scrolls whatever scrolls so the element's top sits just under the page bar */
const reveal = (win, selector, own = false) =>
  win.evaluate(([sel, own]) => {
    const el = document.querySelector(sel);
    const box = own ? el : (el.closest('section') ?? el);
    let p = box.parentElement;
    while (p && !(p.scrollHeight > p.clientHeight && /auto|scroll/.test(getComputedStyle(p).overflowY))) p = p.parentElement;
    (p ?? document.scrollingElement).scrollBy(0, box.getBoundingClientRect().top - (own ? 140 : 96));
  }, [selector, own]);

(async () => {
  const profile = path.join(OUT, 'profile-guide-podcast');
  fs.rmSync(profile, { recursive: true, force: true });
  seed(profile);
  const work = path.join(OUT, 'guide-podcast');
  fs.rmSync(work, { recursive: true, force: true });
  fs.mkdirSync(work, { recursive: true });
  const sermons = path.join(work, 'Sermons');
  tone(path.join(work, 'Welcome to Grace Chapel.wav'), 12, 32000, 440);
  tone(path.join(work, 'Closing - find us online.wav'), 18, 32000, 330);

  const { app, win } = await launch('guide-podcast', { keep: true });
  await setBounds(app, 1440, 900);
  await app.evaluate(({ shell }) => {
    shell.openExternal = async () => {};
  });
  await win.evaluate(
    (folder) =>
      localStorage.setItem(
        'podcast-settings',
        JSON.stringify({ author: 'Grace Chapel', places: [{ id: 'computer', kind: 'computer', name: 'This computer', folder, start: '', end: '', on: true }] }),
      ),
    sermons,
  );

  // Settings → Podcast
  await win.evaluate(() => (location.hash = '#/settings?pane=podcast'));
  await win.waitForSelector('[data-podcast-page]', { timeout: 15000 });
  for (const name of ['Welcome to Grace Chapel', 'Closing - find us online']) {
    await win.locator('[data-sound-file]').setInputFiles(path.join(work, `${name}.wav`));
    await win.waitForSelector(`[data-sound="${name}"]`, { timeout: 10000 });
  }
  await win.locator('[data-add-place="spotify"]').click();
  const spotify = await win.evaluate(() => JSON.parse(localStorage.getItem('podcast-settings')).places[1].id);
  await win.locator(`[data-place-sound="${spotify}-start"]`).click();
  await win.getByRole('option', { name: 'Welcome to Grace Chapel' }).click();
  await win.waitForTimeout(4500); // the messages go
  await reveal(win, '[data-podcast-author]');
  await win.waitForTimeout(400);
  await shot(win, 'after-7-podcast', [
    m(win.locator('[data-pane="podcast"]'), 1, 'l'),
    m(win.locator('[data-podcast-author]'), 2, 'tr'),
    m(win.locator('[data-sound="Welcome to Grace Chapel"]'), 3, 'tl'),
    m(win.locator('[data-add-sound]'), 4, 'bl'),
    m(win.locator('[data-record-sound]'), 5, 'br'),
  ]);
  await reveal(win, '[data-podcast-place="computer"]', true);
  await win.waitForTimeout(300);
  await shot(win, 'after-8-places', [
    m(win.locator('[data-podcast-place="computer"]'), 1, 'tl'),
    m(win.locator('[data-place-sound="computer-start"]'), 2, 'tr'),
    m(win.locator(`[data-podcast-place="${spotify}"]`), 3, 'tl'),
    m(win.locator('[data-add-places]'), 4, 'bl'),
  ]);

  // After the service → Send the episode
  await win.evaluate(() => (location.hash = '#/after-the-service'));
  await win.waitForSelector('[data-send-episode]', { timeout: 15000 });
  await win.waitForTimeout(800);
  await win.locator('[data-send]').click();
  await win.waitForSelector('[data-get-ready]', { timeout: 60000 });
  await win.waitForFunction(() => /Send to/.test(document.querySelector('[data-send]')?.textContent ?? ''), null, { timeout: 60000 });
  await win.waitForTimeout(4500); // the message goes
  await reveal(win, '[data-send-episode]');
  await win.waitForTimeout(400);
  await shot(win, 'after-5-send', [
    m(win.locator('[data-podcast-settings]'), 1, 'tr'),
    m(win.locator('[data-episode-parts]'), 2, 'tl'),
    m(win.locator('[data-with-around]'), 3, 'tr'),
    m(win.locator('[data-places]'), 4, 'tl'),
    m(win.locator('[data-send]'), 5, 'bl'),
    m(win.locator(`[data-get-ready="${spotify}"]`), 6, 'tr'),
  ]);

  await win.locator(`[data-get-ready="${spotify}"]`).click();
  await win.waitForSelector('[data-get-ready-dialog]');
  await win.locator('[data-copy-title]').click();
  await win.waitForTimeout(600);
  await shot(win, 'after-6-ready', [
    m(win.locator('[data-get-ready-dialog] [data-step="1"]'), 1, 'tl'),
    m(win.locator('[data-copy-title]'), 2, 'tr'),
    m(win.locator('[data-copy-description]'), 3, 'tr'),
    m(win.locator('[data-open-host]'), 4, 'tr'),
    m(win.locator('[data-put-up]'), 5, 'br'),
  ]);

  await app.close();
  if (missing.length) {
    console.log('Marks not found:', missing.join(', '));
    process.exit(1);
  }
  console.log('Where sermons go pictures taken');
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
