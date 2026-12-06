/**
 * The user guide's pictures for Voice Verses Online (1.19.41, D53): Settings → Voice Verses Online
 * putting the church online, the booth connected, People, and joining on a phone. Uses the local copy
 * of Supabase (tools/e2e/online-stack.cjs), so it needs Docker and no account.
 * Writes docs/user-guide/img/online-1-put.jpg … online-4-phone.jpg.
 *   ELECTRON_BUILD=true npx vite build && xvfb-run -a -s "-screen 0 3840x1600x24" node tools/guide/capture-online.cjs
 * then python3 tools/guide/build.py
 */
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { chromium } = require('playwright');
const { ROOT, OUT, launch, setBounds } = require('../e2e/lib.cjs');
const onlineStack = require('../e2e/online-stack.cjs');
const { m, makeShot } = require('./marks.cjs');

const IMG = path.resolve(__dirname, '../../docs/user-guide/img');
const only = process.env.SHOTS ? new Set(process.env.SHOTS.split(',')) : null;
const missing = [];
const shot = makeShot(IMG, only, missing);

(async () => {
  const web = path.join(OUT, 'online-web');
  if (!fs.existsSync(path.join(web, 'index.html'))) {
    execFileSync('npx', ['vite', 'build', '--outDir', web, '--emptyOutDir', '--logLevel', 'error'], { cwd: ROOT, env: { ...process.env, VITE_BASE_PATH: '/app/', ELECTRON_BUILD: '' }, stdio: 'inherit' });
  }
  const stack = await onlineStack.start({ staticDir: web });
  const config = { url: stack.url, anonKey: stack.anonKey };
  const { app, win } = await launch('guide-online');
  await setBounds(app, 1440, 900);
  try {
    const inDays = (n) => new Date(Date.now() + n * 86_400_000).toISOString();
    await win.evaluate(
      ({ near, c }) => {
        localStorage.setItem('voice-verses-online-config', JSON.stringify(c));
        return new Promise((res) => {
          const r = indexedDB.open('cornerstone-bible-db');
          r.onsuccess = () => {
            const t = r.result.transaction('services', 'readwrite');
            const store = t.objectStore('services');
            const q = store.getAll();
            q.onsuccess = () => {
              const s = JSON.parse(JSON.stringify(q.result.find((x) => x.sample) ?? q.result[0]));
              store.put(Object.assign(s, { id: 'svc-near', name: 'Sunday Celebration', date: new Date(near), startTime: '10:00', sample: false, isTemplate: false, type: 'Sunday service' }));
            };
            t.oncomplete = () => res(true);
          };
        });
      },
      { near: inDays(3), c: config },
    );
    await win.evaluate(() => (location.hash = '#/settings?pane=online'));
    await win.waitForSelector('[data-online-page="put-online"]', { timeout: 15000 });

    // 1: the code typed, the church's name filled in
    let t = Date.now();
    await win.locator('[data-online-email]').fill('daniel@gracechapel.example');
    await win.locator('[data-online-send]').click();
    await win.waitForSelector('[data-online-code]');
    const code = await stack.codeFor('daniel@gracechapel.example', t);
    await win.locator('[data-online-code]').fill(code.slice(0, 4));
    await win.waitForTimeout(400);
    await shot(win, 'online-1-put', [
      m(win.locator('[data-online-send]'), 1, 'tr'),
      m(win.locator('[data-online-code]'), 2, 'tr'),
      m(win.locator('[data-online-church-name]'), 3, 'tr'),
      m(win.locator('[data-online-put-online]'), 4, 'tr'),
    ]);
    await win.locator('[data-online-code]').fill(code);
    await win.waitForSelector('[data-online-signed-in]', { timeout: 15000 });
    await win.locator('[data-online-church-name]').fill('Grace Chapel');
    await win.locator('[data-online-your-name]').fill('Pastor Daniel');
    await win.locator('[data-online-put-online]').click();
    await win.waitForSelector('[data-online-in-touch="yes"]', { timeout: 20000 });
    await win.waitForTimeout(4500); // the message goes
    await shot(win, 'online-2-connected', [
      m(win.locator('[data-online-in-touch]'), 1, 'tl'),
      m(win.getByRole('switch', { name: 'Services go online by themselves' }), 2, 'tl'),
      m(win.locator('[data-online-open]'), 3, 'tl'),
      m(win.locator('[data-online-sign-out]'), 4, 'tl'),
    ]);

    // 3: People, with everyone in each state
    await win.locator('[data-online-open]').click();
    await win.waitForSelector('[data-online-home]');
    await win.evaluate(() => (location.hash = '#/online/people'));
    await win.waitForSelector('[data-online-invite-text]');
    t = Date.now();
    await win.locator('[data-online-invite-text]').fill('Samuel, samuel@example.org\nSister Ruth, ruth@example.org\nDavid, david@example.org');
    await win.locator('[data-online-send-invites]').click();
    await win.waitForSelector('[data-online-sent]', { timeout: 20000 });
    const browser = await chromium.launch();
    const join = async (email, link) => {
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
      await ctx.addInitScript((c) => localStorage.setItem('voice-verses-online-config', JSON.stringify(c)), config);
      const p = await ctx.newPage();
      await p.goto(link);
      return p;
    };
    const samuel = await join('samuel@example.org', (await stack.mailFor('samuel@example.org', t)).link);
    await samuel.waitForSelector('[data-online-tips]', { timeout: 20000 });
    const ruth = await join('ruth@example.org', (await stack.mailFor('ruth@example.org', t)).link);
    await ruth.waitForSelector('[data-online-tips]', { timeout: 20000 });
    await win.locator('[data-online-add-name]').fill('Mama Comfort');
    await win.locator('[data-online-add]').click();
    await win.waitForSelector('[data-online-person="Mama Comfort"]');
    const joinLink = await win.locator('[data-online-join-link]').getAttribute('data-online-join-link');
    const kemi = await join('kemi@example.org', joinLink.replace(/^https?:\/\/[^#]*/, `${stack.site}/`));
    await kemi.waitForSelector('[data-online-email]', { timeout: 20000 });
    t = Date.now();
    await kemi.locator('[data-online-email]').fill('kemi@example.org');
    await kemi.locator('[data-online-send]').click();
    await kemi.locator('[data-online-code]').fill(await stack.codeFor('kemi@example.org', t));
    await kemi.waitForSelector('[data-online-join-name]', { timeout: 15000 });
    await kemi.locator('[data-online-join-name]').fill('Kemi');
    await kemi.locator('[data-online-ask]').click();
    await kemi.waitForSelector('[data-online-asked]');
    await win.evaluate(() => (location.hash = '#/online'));
    await win.waitForTimeout(300);
    await win.evaluate(() => (location.hash = '#/online/people'));
    await win.waitForSelector('[data-online-person="Kemi"]', { timeout: 15000 });
    await win.locator('[data-online-invite-text]').fill('Tobi, tobi@example.org\nBrother Peter, peter@example.org');
    await win.locator('[data-online-person="Samuel"] [data-online-change]').click();
    await setBounds(app, 1440, 1180);
    await win.waitForTimeout(4500); // the message about Mama Comfort goes
    await shot(win, 'online-3-people', [
      m(win.locator('[data-online-person="David"] .st-pill'), 1, 'tl'),
      m(win.locator('[data-online-more]'), 2, 'tl'),
      m(win.locator('[data-online-send-invites]'), 3, 'tr'),
      m(win.locator('[data-online-add-name]'), 4, 'tr'),
      m(win.locator('.on-qr'), 5, 'tl'),
    ]);

    // 4: joining on a phone, the email's button, then home-screen tips (one phone, its page)
    t = Date.now();
    await win.locator('[data-online-send-invites]').click();
    await win.waitForSelector('[data-online-sent]', { timeout: 20000 });
    const tobi = await join('tobi@example.org', (await stack.mailFor('tobi@example.org', t)).link);
    await tobi.waitForSelector('[data-online-tips]', { timeout: 20000 });
    await shot(tobi, 'online-4-phone', [
      m(tobi.locator('.on-brand'), 1, 'tr'),
      m(tobi.locator('[data-online-tips] .on-tips'), 2, 'tr'),
    ]);
    await browser.close();
  } finally {
    await app.close().catch(() => {});
    await stack.stop();
  }
  if (missing.length) {
    console.log('Marks not found:', missing.join(', '));
    process.exit(1);
  }
  console.log('Voice Verses Online pictures taken');
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
