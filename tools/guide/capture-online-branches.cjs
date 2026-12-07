/**
 * The user guide's pictures for branches (part C3b, 1.19.50, D62): the church's branches in
 * Settings → Online, and where each branch's sermons go in Settings → Podcast. Uses the local copy of
 * Supabase (tools/e2e/online-stack.cjs), so it needs Docker and no account, as in the approved
 * mock-up (docs/design/where-sermons-go.html, screen 2).
 * Writes docs/user-guide/img/online-32-branches.jpg and online-33-each-branch.jpg.
 *   ELECTRON_BUILD=true npx vite build && xvfb-run -a -s "-screen 0 3840x1600x24" node tools/guide/capture-online-branches.cjs
 * then python3 tools/guide/build.py
 */
const fs = require('fs');
const path = require('path');
const { OUT, launch, setBounds } = require('../e2e/lib.cjs');
const onlineStack = require('../e2e/online-stack.cjs');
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
  const top = (loc) =>
    loc.evaluate((e) => {
      e.scrollIntoView({ block: 'start' });
      let p = e.parentElement;
      while (p && p.scrollHeight <= p.clientHeight) p = p.parentElement;
      (p ?? document.scrollingElement).scrollTop -= 90;
    });
  const profile = path.join(OUT, 'profile-guide-online-branches');
  fs.rmSync(profile, { recursive: true, force: true });
  let app;
  try {
    const launched = await launch('guide-online-branches', { keep: true });
    app = launched.app;
    const win = launched.win;
    await setBounds(app, 1440, 1000);
    await win.evaluate(() =>
      localStorage.setItem(
        'podcast-settings',
        JSON.stringify({ author: 'Grace Chapel', places: [{ id: 'computer', kind: 'computer', name: 'This computer', folder: '', start: '', end: '', on: true }, { id: 'ours', kind: 'ours', name: '', start: '', end: '', on: true, publish: true }] }),
      ),
    );
    const go = async (hash, selector) => {
      await win.evaluate((h) => (location.hash = h), hash);
      await win.waitForSelector(selector, { timeout: 20000 });
    };

    // The booth puts Grace Chapel online, with Our podcast
    await win.evaluate((c) => localStorage.setItem('voice-verses-online-config', JSON.stringify(c)), config);
    await go('#/settings?pane=online', '[data-online-email]');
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
    await go('#/settings?pane=podcast', '[data-make-podcast]');
    await win.locator('[data-make-podcast]').click();
    await win.waitForSelector('[data-podcast-words]', { timeout: 15000 });

    // The mock-up's branches: North campus waits for the main church, Youth church on Podbean and
    // Spotify, Village outreach on its own computer
    await go('#/settings?pane=online', '[data-booth-branches]');
    for (const name of ['North campus', 'Youth church', 'Village outreach']) {
      await win.locator('[data-branch-name]').fill(name);
      await win.locator('[data-add-branch]').click();
      await win.waitForSelector(`[data-branch="${name}"]`, { timeout: 15000 });
    }
    sql(`update public.branches set places = '[{"kind": "ours", "publish": true}, {"kind": "buzzsprout", "publish": false}, {"kind": "computer"}]' where name = 'Main church'`);
    sql(`update public.branches set places = '[{"kind": "podbean", "name": "Youth Nights", "publish": true}, {"kind": "spotify"}]' where name = 'Youth church'`);
    sql(`update public.branches set places = '[{"kind": "computer"}]' where name = 'Village outreach'`);
    await quiet(win);
    await top(win.locator('[data-booth-branches]'));
    await win.waitForTimeout(300);
    await shot(win, 'online-32-branches', [
      m(win.locator('[data-booth-branch]'), 1, 'tr'),
      m(win.locator('[data-branch="Main church"] .st-pill').last(), 2, 'tr'),
      m(win.locator('[data-remove-branch="North campus"]'), 3, 'tr'),
      m(win.locator('[data-branch-name]'), 4, 'bl'),
      m(win.locator('[data-add-branch]'), 5, 'br'),
    ]);

    // Settings → Podcast: where each branch's sermons go
    await go('#/settings?pane=podcast', '[data-branches]');
    for (let i = 0; i < 40 && (await win.locator('[data-branch-card]').count()) < 4; i++) await win.waitForTimeout(250);
    await quiet(win);
    await top(win.locator('[data-branches]'));
    await win.waitForTimeout(300);
    await shot(win, 'online-33-each-branch', [
      m(win.locator('[data-branches] .st-seg'), 1, 'tr'),
      m(win.locator('[data-branch-card="Main church"]'), 2, 'tl'),
      m(win.locator('[data-branch-card="North campus"] [data-branch-chips]'), 3, 'tr'),
      m(win.locator('[data-branch-card="Youth church"] [data-branch-chips]'), 4, 'tr'),
      m(win.locator('[data-branch-card="Village outreach"] [data-branch-chips]'), 5, 'tr'),
      m(win.locator('[data-branch-change="North campus"]'), 6, 'bl'),
    ]);
  } finally {
    if (app) await app.close().catch(() => {});
    await stack.stop();
  }
  if (missing.length) {
    console.log('Marks not found:', missing.join(', '));
    process.exit(1);
  }
  console.log('Branches pictures taken');
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
