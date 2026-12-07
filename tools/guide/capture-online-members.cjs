/**
 * The user guide's pictures for Voice Verses Online, part 4c (1.19.48, D60): the week checked and
 * published from After the service, the church's page for admins, and the page on a member's phone.
 * Uses the local copy of Supabase with Storage (tools/e2e/online-stack.cjs), so it needs Docker and
 * no account; the booth keeps the seeded sermon (tools/e2e/members-seed.cjs), as in the approved
 * mock-ups (docs/design/sunday-week.html, docs/design/members-app.html).
 * Writes docs/user-guide/img/online-25-week.jpg, online-26-page.jpg, online-27-phone.jpg and online-28-sermon.jpg.
 *   ELECTRON_BUILD=true npx vite build && xvfb-run -a -s "-screen 0 3840x1600x24" node tools/guide/capture-online-members.cjs
 * then python3 tools/guide/build.py
 */
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { chromium } = require('playwright');
const { ROOT, OUT, launch, setBounds } = require('../e2e/lib.cjs');
const onlineStack = require('../e2e/online-stack.cjs');
const { seedWeek } = require('../e2e/members-seed.cjs');
const { m, makeShot } = require('./marks.cjs');

const IMG = path.resolve(__dirname, '../../docs/user-guide/img');
const only = process.env.SHOTS ? new Set(process.env.SHOTS.split(',')) : null;
const missing = [];
const shot = makeShot(IMG, only, missing);

(async () => {
  const web = path.join(OUT, 'online-web');
  if (!fs.existsSync(path.join(web, 'index.html'))) {
    execFileSync('npx', ['vite', 'build', '--outDir', web, '--emptyOutDir', '--logLevel', 'error'], {
      cwd: ROOT,
      env: { ...process.env, VITE_BASE_PATH: '/app/', ELECTRON_BUILD: '' },
      stdio: 'inherit',
    });
  }
  const stack = await onlineStack.start({ staticDir: web });
  const config = { url: stack.url, anonKey: stack.anonKey };
  const sql = (q) => stack.psql(q).trim();
  const browser = await chromium.launch();
  const open = async (size) => {
    const ctx = await browser.newContext({ viewport: size, deviceScaleFactor: 1, isMobile: size.width < 500, hasTouch: size.width < 500, serviceWorkers: 'block' });
    await ctx.addInitScript((c) => localStorage.setItem('voice-verses-online-config', JSON.stringify(c)), config);
    return ctx.newPage();
  };
  const quiet = async (page) => {
    for (let i = 0; i < 40 && (await page.locator('[data-sonner-toast]').count()); i++) await page.waitForTimeout(250);
  };
  const profile = path.join(OUT, 'profile-guide-online-members');
  fs.rmSync(profile, { recursive: true, force: true });
  seedWeek(profile);
  let app;
  try {
    const launched = await launch('guide-online-members', { keep: true });
    app = launched.app;
    const win = launched.win;
    await setBounds(app, 1440, 1000);

    // The booth puts Grace Chapel online
    await win.evaluate((c) => localStorage.setItem('voice-verses-online-config', JSON.stringify(c)), config);
    await win.evaluate(() => (location.hash = '#/settings?pane=online'));
    await win.waitForSelector('[data-online-email]', { timeout: 15000 });
    let t = Date.now();
    await win.locator('[data-online-email]').fill('daniel@gracechapel.example');
    await win.locator('[data-online-send]').click();
    await win.waitForSelector('[data-online-code]', { timeout: 15000 });
    await win.locator('[data-online-code]').fill(await stack.codeFor('daniel@gracechapel.example', t));
    await win.waitForSelector('[data-online-signed-in]', { timeout: 15000 });
    await win.locator('[data-online-church-name]').fill('Grace Chapel');
    await win.locator('[data-online-your-name]').fill('Pastor Daniel');
    await win.locator('[data-online-put-online]').click();
    await win.waitForSelector('[data-online-page="connected"]', { timeout: 20000 });

    // After the service: the sermon checked, Wednesday chosen
    await win.evaluate(() => (location.hash = '#/after-the-service'));
    await win.waitForSelector('[data-week-strip]', { timeout: 20000 });
    await win.waitForTimeout(800);
    sql('update public.church_pages set open = true');
    await win.locator('[data-week-looks-good="0"]').click();
    await win.locator('[data-week-day="3"]').click();
    await win.setViewportSize({ width: 1440, height: 1200 }).catch(() => {});
    await win.locator('[data-week-strip]').evaluate((e) => {
      const sec = e.closest('section') ?? e;
      sec.scrollIntoView({ block: 'start' });
      let p = sec.parentElement;
      while (p && p.scrollHeight <= p.clientHeight) p = p.parentElement;
      (p ?? document.scrollingElement).scrollTop -= 90;
    });
    await win.waitForTimeout(400);
    await quiet(win);
    await shot(win, 'online-25-week', [
      m(win.locator('[data-week-checked]'), 1, 'tl'),
      m(win.locator('[data-publish-week]'), 2, 'tr'),
      m(win.locator('[data-week-day="0"]'), 3, 'tl'),
      m(win.locator('[data-week-day="3"]'), 4, 'tl'),
      m(win.locator('[data-week-edit="3"] button', { hasText: 'from' }), 5, 'tr'),
      m(win.locator('[data-week-looks-good="3"]'), 6, 'bl'),
      m(win.locator('[data-week-edit-button]'), 7, 'br'),
      m(win.locator('[data-week-phone]'), 8, 'tr'),
    ]);
    await win.locator('[data-publish-week]').click();
    for (let i = 0; i < 240 && !/Publish again/.test(await win.locator('[data-publish-week]').innerText()); i++) await win.waitForTimeout(250);

    // Pastor Daniel: Voice Verses Online → Members
    const daniel = await open({ width: 1440, height: 1000 });
    await daniel.goto(`${stack.site}/#/online`);
    await daniel.waitForSelector('[data-online-email]', { timeout: 20000 });
    t = Date.now();
    await daniel.locator('[data-online-email]').fill('daniel@gracechapel.example');
    await daniel.locator('[data-online-send]').click();
    await daniel.waitForSelector('[data-online-code]', { timeout: 15000 });
    await daniel.locator('[data-online-code]').fill(await stack.codeFor('daniel@gracechapel.example', t));
    await daniel.waitForSelector('[data-online-home]', { timeout: 20000 });
    await daniel.locator('.on-tabs a', { hasText: 'Members' }).click();
    await daniel.waitForSelector('[data-members-published-sermon]', { timeout: 15000 });
    await daniel.waitForSelector('.on-qr img', { timeout: 10000 });
    await quiet(daniel);
    await shot(daniel, 'online-26-page', [
      m(daniel.locator('.on-tabs a', { hasText: 'Members' }), 1, 'bl'),
      m(daniel.locator('[data-members-open]'), 2, 'ol'),
      m(daniel.locator('.on-qr'), 3, 'tl'),
      m(daniel.locator('[data-members-copy]'), 4, 'bl'),
      m(daniel.locator('[data-members-new-link]'), 5, 'tr'),
      m(daniel.locator('[data-members-morning]'), 6, 'tr'),
      m(daniel.locator('[data-members-remove]'), 7, 'ol'),
    ]);
    const code = (await daniel.locator('[data-members-link]').innerText()).trim().split('/c/')[1];

    // A member's phone: Wednesday's day, Monday and Tuesday done
    // The church's time zone chosen so it is midday there now: Wednesday's day has come, the next comes tomorrow
    const ahead = 12 - new Date().getUTCHours();
    const zone = ahead === 0 ? 'UTC' : `Etc/GMT${ahead > 0 ? '-' : '+'}${Math.abs(ahead)}`;
    sql(`update public.churches set time_zone = '${zone}'; update public.church_pages set morning = '06:00'`);
    sql(`update public.devotionals set shows_on = (now() at time zone '${zone}')::date + (day - 3)`);
    const phone = await open({ width: 390, height: 844 });
    await phone.goto(`${stack.site}/#/c/${code}`);
    await phone.waitForSelector('[data-members-day="3"]', { timeout: 20000 });
    const sermonId = sql('select id from public.sermons');
    await phone.evaluate(({ code, sermonId }) => localStorage.setItem(`voice-verses-members-done-${code}`, JSON.stringify([`${sermonId}:1`, `${sermonId}:2`])), { code, sermonId });
    await phone.reload();
    await phone.waitForSelector('[data-members-day="3"]', { timeout: 20000 });
    await phone.setViewportSize({ width: 390, height: 1500 });
    await phone.waitForTimeout(400);
    await shot(phone, 'online-27-phone', [
      m(phone.locator('[data-members-add-home]'), 1, 'tr'),
      m(phone.locator('.mb-hero small'), 2, 'tr'),
      m(phone.locator('.mb-dots'), 3, 'tr'),
      m(phone.locator('[data-members-hear]'), 4, 'tl'),
      m(phone.locator('[data-members-done]'), 5, 'tr'),
      m(phone.locator('[data-members-earlier] .mb-row').first(), 6, 'tr'),
      m(phone.locator('[data-members-tab="sermons"]'), 7, 'tr'),
    ]);

    // A sermon by its points
    await phone.locator('[data-members-home] button', { hasText: 'Not now' }).click();
    await phone.locator('[data-members-tab="sermons"]').click();
    await phone.locator('[data-members-sermon="An anchor for the soul"]').click();
    await phone.waitForSelector('[data-members-chapters]', { timeout: 15000 });
    await phone.locator('[data-members-show="notes"]').click();
    await phone.waitForTimeout(600);
    await shot(phone, 'online-28-sermon', [
      m(phone.locator('[data-members-play]'), 1, 'tl'),
      m(phone.locator('[data-members-chapter]').nth(1), 2, 'tr'),
      m(phone.locator('[data-members-show="notes"]'), 3, 'tl'),
      m(phone.locator('[data-members-show="transcript"]'), 4, 'tr'),
      m(phone.locator('[data-members-show="share"]'), 5, 'tr'),
      m(phone.locator('[data-members-sermon-days]'), 6, 'tr'),
    ]);
  } finally {
    if (app) await app.close().catch(() => {});
    await browser.close().catch(() => {});
    await stack.stop();
  }
  if (missing.length) {
    console.log('Marks not found:', missing.join(', '));
    process.exit(1);
  }
  console.log('Voice Verses Online part 4c pictures taken');
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
