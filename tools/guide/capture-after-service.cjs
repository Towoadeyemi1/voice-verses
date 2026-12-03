/**
 * The user guide's pictures for After the service (1.19.35): a sermon kept on the computer (seeded,
 * as tools/e2e/after-the-service-review.cjs does), the review page and its cards.
 * Writes docs/user-guide/img/after-*.jpg.
 *   ELECTRON_BUILD=true npx vite build && xvfb-run -a -s "-screen 0 3840x1600x24" node tools/guide/capture-after-service.cjs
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

(async () => {
  const profile = path.join(OUT, 'profile-guide-after');
  fs.rmSync(profile, { recursive: true, force: true });
  seed(profile);
  const { app, win } = await launch('guide-after', { keep: true });
  await setBounds(app, 1440, 900);
  await win.evaluate(() => (location.hash = '#/after-the-service'));
  await win.waitForSelector('[data-review]', { timeout: 15000 });
  await win.waitForTimeout(1200);
  // Playing a little way in, so the picture shows where the player is
  await win.evaluate(() => {
    const a = document.querySelector('audio');
    a.muted = true;
    a.currentTime = 200;
    return a.play();
  });
  await win.waitForTimeout(600);
  await win.evaluate(() => document.querySelector('audio').pause());
  await win.waitForTimeout(300);

  await shot(win, 'after-1-recording', [
    m(win.locator('nav[aria-label="Pages"] button[aria-label="After the service"]'), 1, 'bl'),
    m(win.locator('[data-recordings] [data-recording]').first(), 2, 'tl'),
    m(win.locator('[data-trim="from"]'), 3, 'tl', false),
    m(win.locator('[data-trim-auto]'), 4, 'tr'),
    m(win.locator('[data-play]'), 5, 'bl'),
    m(win.locator('[data-keep]'), 6, 'tl'),
  ]);

  await win.evaluate(() => {
    document.querySelector('[data-episode-title]').closest('section').scrollIntoView({ block: 'start' });
    window.scrollBy(0, -84);
  });
  await win.waitForTimeout(400);
  await shot(win, 'after-2-episode', [
    m(win.locator('[data-episode-title]'), 1, 'tl'),
    m(win.locator('[data-chapters]'), 2, 'tl'),
    m(win.locator('[data-save-sound]'), 3, 'bl'),
    m(win.locator('[data-save-notes]'), 4, 'tr'),
  ]);

  await win.evaluate(() => document.querySelector('[data-transcript]').closest('section').scrollIntoView({ block: 'start' }));
  await win.waitForTimeout(400);
  await shot(win, 'after-3-transcript', [m(win.locator('[data-transcript] button').first(), 1, 'tl'), m(win.locator('[data-save-transcript]'), 2, 'tr')]);

  await app.close();
  if (missing.length) {
    console.log('Marks not found:', missing.join(', '));
    process.exit(1);
  }
  console.log('After the service pictures taken');
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
