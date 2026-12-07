/**
 * The user guide's pictures for our podcast (part C3a, 1.19.49, D61): Settings → Podcast → Our
 * podcast, adding it to an app step by step, and Send the episode with Our podcast. Uses the local
 * copy of Supabase with Storage (tools/e2e/online-stack.cjs), so it needs Docker and no account; the
 * booth keeps the seeded sermon (tools/e2e/members-seed.cjs), as in the approved mock-up
 * (docs/design/where-sermons-go.html, screen 4).
 * Writes docs/user-guide/img/online-29-podcast.jpg, online-30-listen.jpg and online-31-send.jpg.
 *   ELECTRON_BUILD=true npx vite build && xvfb-run -a -s "-screen 0 3840x1600x24" node tools/guide/capture-online-podcast.cjs
 * then python3 tools/guide/build.py
 */
const fs = require('fs');
const path = require('path');
const { OUT, launch, setBounds } = require('../e2e/lib.cjs');
const onlineStack = require('../e2e/online-stack.cjs');
const { seedWeek } = require('../e2e/members-seed.cjs');
const { m, makeShot } = require('./marks.cjs');

const IMG = path.resolve(__dirname, '../../docs/user-guide/img');
const only = process.env.SHOTS ? new Set(process.env.SHOTS.split(',')) : null;
const missing = [];
const shot = makeShot(IMG, only, missing);

(async () => {
  const stack = await onlineStack.start({});
  const config = { url: stack.url, anonKey: stack.anonKey };
  const sql = (q) => stack.psql(q).trim();
  const quiet = async (page) => {
    for (let i = 0; i < 40 && (await page.locator('[data-sonner-toast]').count()); i++) await page.waitForTimeout(250);
  };
  const profile = path.join(OUT, 'profile-guide-online-podcast');
  fs.rmSync(profile, { recursive: true, force: true });
  seedWeek(profile);
  const sermons = path.join(OUT, 'guide-podcast-sermons');
  fs.rmSync(sermons, { recursive: true, force: true });
  fs.mkdirSync(sermons, { recursive: true });
  let app;
  try {
    const launched = await launch('guide-online-podcast', { keep: true });
    app = launched.app;
    const win = launched.win;
    await setBounds(app, 1440, 1000);
    await win.evaluate(
      (folder) =>
        localStorage.setItem(
          'podcast-settings',
          JSON.stringify({
            author: 'Grace Chapel',
            places: [
              { id: 'computer', kind: 'computer', name: 'This computer', folder, start: '', end: '', on: true },
              { id: 'ours', kind: 'ours', name: '', start: '', end: '', on: true, publish: true },
            ],
          }),
        ),
      sermons,
    );

    // The booth puts Grace Chapel online
    await win.evaluate((c) => localStorage.setItem('voice-verses-online-config', JSON.stringify(c)), config);
    await win.evaluate(() => (location.hash = '#/settings?pane=online'));
    await win.waitForSelector('[data-online-email]', { timeout: 15000 });
    const t = Date.now();
    await win.locator('[data-online-email]').fill('daniel@gracechapel.example');
    await win.locator('[data-online-send]').click();
    await win.waitForSelector('[data-online-code]', { timeout: 15000 });
    await win.locator('[data-online-code]').fill(await stack.codeFor('daniel@gracechapel.example', t));
    await win.waitForSelector('[data-online-signed-in]', { timeout: 15000 });
    await win.locator('[data-online-church-name]').fill('Grace Chapel');
    await win.locator('[data-online-your-name]').fill('Pastor Daniel');
    await win.locator('[data-online-put-online]').click();
    await win.waitForSelector('[data-online-page="connected"]', { timeout: 20000 });

    // Our podcast made, with a cover and the church office's email
    await win.evaluate(() => (location.hash = '#/settings?pane=podcast'));
    await win.waitForSelector('[data-make-podcast]', { timeout: 15000 });
    await win.locator('[data-make-podcast]').click();
    await win.waitForSelector('[data-podcast-words]', { timeout: 15000 });
    const png = await win.evaluate(() => {
      const c = document.createElement('canvas');
      c.width = 1600;
      c.height = 1600;
      const g = c.getContext('2d');
      const grad = g.createLinearGradient(0, 0, 1600, 1600);
      grad.addColorStop(0, '#7c2d12');
      grad.addColorStop(1, '#d97706');
      g.fillStyle = grad;
      g.fillRect(0, 0, 1600, 1600);
      g.fillStyle = '#fff';
      g.textAlign = 'center';
      g.font = 'bold 190px sans-serif';
      g.fillText('Grace', 800, 760);
      g.font = '600 120px sans-serif';
      g.fillText('Sermons', 800, 920);
      return c.toDataURL('image/png').split(',')[1];
    });
    const coverFile = path.join(OUT, 'guide-podcast-cover.png');
    fs.writeFileSync(coverFile, Buffer.from(png, 'base64'));
    await win.locator('[data-cover-file]').setInputFiles(coverFile);
    for (let i = 0; i < 60 && sql('select cover_path is not null from public.podcasts') !== 't'; i++) await win.waitForTimeout(250);
    await win.locator('[data-podcast-email]').fill('office@gracechapel.example');
    await win.locator('[data-podcast-description]').fill('Sunday sermons from Grace Chapel: the Bible preached plainly, for every day of the week.');
    await win.locator('[data-save-podcast]').click();
    await win.waitForSelector('[data-our-cover]', { timeout: 10000 });
    sql(`update public.podcasts set listed = '{"apple": {"at": "2026-11-02"}, "spotify": {"at": "2026-11-02"}}'`);

    // After the service: sent to Our podcast
    await win.evaluate(() => (location.hash = '#/after-the-service'));
    await win.waitForSelector('[data-send-episode]', { timeout: 20000 });
    await win.locator('[data-send-episode]').scrollIntoViewIfNeeded();
    await win.locator('[data-send]').click();
    await win.waitForFunction(() => /Send to/.test(document.querySelector('[data-send]')?.textContent ?? ''), null, { timeout: 90000 });
    await quiet(win);
    await win.locator('[data-send-episode]').evaluate((e) => {
      const sec = e.closest('section') ?? e;
      sec.scrollIntoView({ block: 'start' });
      let p = sec.parentElement;
      while (p && p.scrollHeight <= p.clientHeight) p = p.parentElement;
      (p ?? document.scrollingElement).scrollTop -= 90;
    });
    await win.waitForTimeout(300);
    await shot(win, 'online-31-send', [
      m(win.locator('[data-place="ours"] button[role="checkbox"]'), 1, 'tl'),
      m(win.locator('[data-place="ours"] b'), 2, 'after'),
      m(win.locator('[data-place="ours"]').getByText('✓ Published'), 3, 'tr'),
      m(win.locator('[data-podcast-settings]'), 4, 'bl'),
    ]);

    // An earlier sermon from the booth set to wait for approval
    sql(
      `insert into public.episodes (podcast_id, church_id, source_id, title, preached_at, audio_path, bytes, seconds, state) select id, church_id, 'rec-guide', 'Faith for the next step', now() - interval '7 days', church_id || '/podcast/rec-guide.mp3', 17000000, 2160, 'waiting' from public.podcasts`,
    );

    // Settings → Podcast → Our podcast
    await win.evaluate(() => (location.hash = '#/settings?pane=podcast'));
    await win.waitForSelector('[data-approve]', { timeout: 15000 });
    await win.locator('[data-our-podcast]').evaluate((e) => {
      e.scrollIntoView({ block: 'start' });
      let p = e.parentElement;
      while (p && p.scrollHeight <= p.clientHeight) p = p.parentElement;
      (p ?? document.scrollingElement).scrollTop -= 90;
    });
    await win.waitForTimeout(400);
    await quiet(win);
    await shot(win, 'online-29-podcast', [
      m(win.locator('[data-our-cover]'), 1, 'tl'),
      m(win.locator('[data-change-podcast]'), 2, 'tr'),
      m(win.locator('[data-listen="spotify"] .st-pill'), 3, 'tr'),
      m(win.locator('[data-add-listen="youtube"]'), 4, 'tr'),
      m(win.locator('[data-copy-feed]'), 5, 'tr'),
      m(win.locator('[data-feed-link]'), 6, 'bl'),
      m(win.locator('[data-episode]').first().getByText('✓ Published'), 7, 'tl'),
      m(win.locator('[data-approve]'), 8, 'tr'),
      m(win.locator('[data-take-off]').first(), 9, 'br'),
    ]);

    // Adding it to YouTube Music, step by step
    await win.locator('[data-add-listen="youtube"]').click();
    await win.waitForTimeout(300);
    await win.locator('[data-listen-steps="youtube"]').evaluate((e) => e.scrollIntoView({ block: 'center' }));
    await win.waitForTimeout(300);
    await shot(win, 'online-30-listen', [
      m(win.locator('[data-listen-steps="youtube"] ol'), 1, 'tl'),
      m(win.locator('[data-listen-copy]'), 2, 'bl'),
      m(win.locator('[data-listen-open]'), 3, 'bl'),
      m(win.locator('[data-listen-done="youtube"]'), 4, 'br'),
    ]);
  } finally {
    if (app) await app.close().catch(() => {});
    await stack.stop();
  }
  if (missing.length) {
    console.log('Marks not found:', missing.join(', '));
    process.exit(1);
  }
  console.log('Our podcast pictures taken');
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
