/**
 * The user guide's pictures for Voice Verses Online, part 3c (1.19.45, D57): Serving today for a
 * leader, "I'm here" on a phone, and a stand-in asked for on the day. Uses the local copy of
 * Supabase (tools/e2e/online-stack.cjs), so it needs Docker and no account; the church is set up in
 * the database, as in the approved mock-up.
 * Writes docs/user-guide/img/online-17-today.jpg … online-19-stand-in.jpg.
 *   xvfb-run -a -s "-screen 0 3840x1600x24" node tools/guide/capture-online-today.cjs
 * then python3 tools/guide/build.py
 */
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { chromium } = require('playwright');
const { ROOT, OUT } = require('../e2e/lib.cjs');
const onlineStack = require('../e2e/online-stack.cjs');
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
  const browser = await chromium.launch();
  const sql = (q) => stack.psql(q).trim();
  const open = async (size) => {
    const ctx = await browser.newContext({ viewport: size, deviceScaleFactor: 1, isMobile: size.width < 500, hasTouch: size.width < 500, serviceWorkers: 'block' });
    await ctx.addInitScript((c) => localStorage.setItem('voice-verses-online-config', JSON.stringify(c)), config);
    return ctx.newPage();
  };
  const signIn = async (page, email) => {
    await page.goto(`${stack.site}/#/online`);
    await page.waitForSelector('[data-online-email]', { timeout: 20000 });
    const t = Date.now();
    await page.locator('[data-online-email]').fill(email);
    await page.locator('[data-online-send]').click();
    await page.waitForSelector('[data-online-code]', { timeout: 15000 });
    await page.locator('[data-online-code]').fill(await stack.codeFor(email, t));
    await page.waitForSelector('[data-online-church-name], [data-online-home]', { timeout: 20000 });
  };
  const go = async (page, route) => {
    await page.evaluate(() => (location.hash = '#/online/me'));
    await page.waitForTimeout(150);
    await page.evaluate((r) => (location.hash = r), route);
  };
  const quiet = async (page) => {
    for (let i = 0; i < 40 && (await page.locator('[data-sonner-toast]').count()); i++) await page.waitForTimeout(250);
  };
  try {
    const daniel = await open({ width: 1440, height: 900 });
    await signIn(daniel, 'daniel@gracechapel.example');
    await daniel.locator('[data-online-church-name]').fill('Grace Chapel');
    await daniel.locator('[data-online-your-name]').fill('Pastor Daniel');
    await daniel.locator('[data-online-put-online]').click();
    await daniel.waitForSelector('[data-online-home]', { timeout: 20000 });
    const samuel = await open({ width: 1440, height: 1000 });
    const ruth = await open({ width: 390, height: 844 });
    const lara = await open({ width: 390, height: 844 });
    for (const [page, email] of [
      [samuel, 'samuel@example.org'],
      [ruth, 'ruth@example.org'],
      [lara, 'lara@example.org'],
    ])
      await signIn(page, email);

    // Media: Samuel and Brother James lead; Sister Ruth, David, Kemi, Lara, Kofi
    sql(
      `insert into public.members (church_id, name, status, user_id) select c.id, x.name, 'joined', u.id from public.churches c, (values ('Samuel', 'samuel@example.org'), ('Sister Ruth', 'ruth@example.org'), ('Lara', 'lara@example.org')) x(name, email) join auth.users u on u.email = x.email`,
    );
    for (const [name, email] of [
      ['Brother James', 'james@example.org'],
      ['David', 'david@example.org'],
      ['Kemi', 'kemi@example.org'],
      ['Kofi', 'kofi@example.org'],
    ]) {
      sql(`insert into auth.users (id, email, aud, role) values (gen_random_uuid(), '${email}', 'authenticated', 'authenticated')`);
      sql(`insert into public.members (church_id, name, status, user_id) select c.id, '${name}', 'joined', u.id from public.churches c, auth.users u where u.email = '${email}'`);
    }
    sql(`insert into public.teams (church_id, name) select id, 'Media' from public.churches`);
    ['Presentation', 'Camera 1', 'Stream', 'Sound'].forEach((p, i) => sql(`insert into public.positions (team_id, name, sort) select id, '${p}', ${i} from public.teams`));
    for (const [who, leader, holds] of [
      ['Samuel', true, 'Sound'],
      ['Brother James', true, 'Sound'],
      ['Sister Ruth', false, 'Presentation'],
      ['David', false, 'Stream'],
      ['Kemi', false, 'Camera 1'],
      ['Lara', false, 'Camera 1'],
      ['Kofi', false, 'Camera 1'],
    ]) {
      sql(`insert into public.team_members (team_id, member_id, is_leader) select t.id, m.id, ${leader} from public.teams t, public.members m where m.name = '${who}'`);
      sql(
        `insert into public.member_positions (team_id, member_id, position_id) select t.id, m.id, p.id from public.teams t join public.positions p on p.team_id = t.id, public.members m where p.name = '${holds}' and m.name = '${who}'`,
      );
    }
    // The service starts in 40 minutes; everyone said yes on Thursday
    const starts = new Date(Date.now() + 40 * 60_000);
    starts.setSeconds(0, 0);
    const event = sql(
      `insert into public.events (church_id, title, kind, starts_at) select id, 'Sunday Celebration', 'Sunday service', '${starts.toISOString()}' from public.churches returning id`,
    ).split('\n')[0];
    const thursday = new Date(Date.now() - 3 * 86_400_000).toISOString();
    for (const [who, pos] of [
      ['Sister Ruth', 'Presentation'],
      ['Kemi', 'Camera 1'],
      ['David', 'Stream'],
      ['Brother James', 'Sound'],
    ]) {
      sql(
        `insert into public.assignments (event_id, team_id, position_id, member_id, status, asked_at, answered_at) select '${event}', t.id, p.id, m.id, 'yes', '${thursday}', '${thursday}' from public.teams t join public.positions p on p.team_id = t.id, public.members m where p.name = '${pos}' and m.name = '${who}'`,
      );
    }
    // Brother James and David are here (David ticked by Samuel)
    sql(`update public.assignments a set checked_in_at = now() - interval '26 minutes', checked_in_by = a.member_id from public.members m where m.id = a.member_id and m.name = 'Brother James'`);
    sql(
      `update public.assignments a set checked_in_at = now() - interval '11 minutes', checked_in_by = (select id from public.members where name = 'Samuel') from public.members m where m.id = a.member_id and m.name = 'David'`,
    );
    for (const page of [samuel, ruth, lara]) {
      await page.reload();
      await page.waitForSelector('[data-online-home]', { timeout: 20000 });
    }

    // "I'm here" on Sister Ruth's phone
    await ruth.waitForSelector('[data-online-here-card]', { timeout: 15000 });
    await quiet(ruth);
    await shot(ruth, 'online-18-here', [m(ruth.locator('[data-online-here-card] .who'), 1, 'tr'), m(ruth.locator('[data-online-check-in]'), 2, 'tr')]);
    await ruth.locator('[data-online-check-in]').click();
    await ruth.waitForSelector('[data-online-checked-in]', { timeout: 15000 });

    // Serving today, for Samuel
    await samuel.locator('.on-tabs a', { hasText: 'Today' }).click();
    await samuel.waitForSelector('[data-online-here="Kemi"] [data-online-stand-in]', { timeout: 20000 });
    await quiet(samuel);
    const kemi = samuel.locator('[data-online-here="Kemi"]');
    await shot(samuel, 'online-17-today', [
      m(samuel.locator('.on-tabs a', { hasText: 'Today' }), 1, 'bl'),
      m(samuel.locator('[data-online-not-here]'), 2, 'tl'),
      m(samuel.locator('[data-online-here="Sister Ruth"] [data-online-here-words]'), 3, 'tr'),
      m(samuel.locator('[data-online-here="David"] [data-online-here-words]'), 4, 'tr'),
      m(kemi.locator('[data-online-here-words]'), 5, 'tr'),
      m(kemi.locator('[data-online-tick]'), 6, 'bl'),
      m(kemi.locator('[data-online-message-them]'), 7, 'bl'),
      m(kemi.locator('[data-online-stand-in]'), 8, 'tr'),
    ]);

    // A stand-in, on Lara's phone
    await kemi.locator('[data-online-stand-in]').click();
    await samuel.waitForSelector('[data-online-here="Kemi"] [data-online-stop-stand-in]', { timeout: 15000 });
    await lara.reload();
    await lara.waitForSelector('[data-online-stand-in-card]', { timeout: 20000 });
    await quiet(lara);
    const card = lara.locator('[data-online-stand-in-card]');
    await shot(lara, 'online-19-stand-in', [m(card.locator('.who'), 1, 'tr'), m(card.locator('.d'), 2, 'tr'), m(card.locator('[data-online-take-swap]'), 3, 'br')]);
  } finally {
    await browser.close().catch(() => {});
    await stack.stop();
  }
  if (missing.length) {
    console.log('Marks not found:', missing.join(', '));
    process.exit(1);
  }
  console.log('Voice Verses Online part 3c pictures taken');
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
