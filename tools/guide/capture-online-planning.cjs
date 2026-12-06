/**
 * The user guide's pictures for Voice Verses Online, part 3b (1.19.44, D56): planning a month for
 * the leader, checking a month on a phone, resting from serving, and the calendar link and
 * household under Me. Uses the local copy of Supabase (tools/e2e/online-stack.cjs), so it needs
 * Docker and no account; the church is set up in the database, as in the approved mock-up.
 * Writes docs/user-guide/img/online-13-planning.jpg … online-16-me-calendar.jpg.
 *   xvfb-run -a -s "-screen 0 3840x1600x24" node tools/guide/capture-online-planning.cjs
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
const pad = (n) => String(n).padStart(2, '0');
const dayOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

(async () => {
  const web = path.join(OUT, 'online-web');
  if (!fs.existsSync(path.join(web, 'index.html'))) {
    execFileSync('npx', ['vite', 'build', '--outDir', web, '--emptyOutDir', '--logLevel', 'error'], { cwd: ROOT, env: { ...process.env, VITE_BASE_PATH: '/app/', ELECTRON_BUILD: '' }, stdio: 'inherit' });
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
    // the "Sent" messages go before the picture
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
    const kemi = await open({ width: 390, height: 844 });
    const david = await open({ width: 390, height: 844 });
    for (const [page, email] of [[samuel, 'samuel@example.org'], [kemi, 'kemi@example.org'], [david, 'david@example.org']]) await signIn(page, email);

    // Media: Samuel and Brother James lead; Sister Ruth, David, Kofi, Lara, Kemi, Mama Comfort (no phone)
    sql(`insert into public.members (church_id, name, status, user_id) select c.id, x.name, 'joined', u.id from public.churches c, (values ('Samuel', 'samuel@example.org'), ('Kemi', 'kemi@example.org'), ('David', 'david@example.org')) x(name, email) join auth.users u on u.email = x.email`);
    for (const [name, email] of [['Brother James', 'james@example.org'], ['Sister Ruth', 'ruth@example.org'], ['Kofi', 'kofi@example.org'], ['Lara', 'lara@example.org']]) {
      sql(`insert into auth.users (id, email, aud, role) values (gen_random_uuid(), '${email}', 'authenticated', 'authenticated')`);
      sql(`insert into public.members (church_id, name, status, user_id) select c.id, '${name}', 'joined', u.id from public.churches c, auth.users u where u.email = '${email}'`);
    }
    sql(`insert into public.members (church_id, name, status, invited_by, answered_by) select c.id, 'Mama Comfort', 'added', m.id, m.id from public.churches c join public.members m on m.name = 'Pastor Daniel'`);
    sql(`insert into public.teams (church_id, name, plan_day) select id, 'Media', 20 from public.churches`);
    sql(`insert into public.teams (church_id, name, plan_day) select id, 'Choir and band', 20 from public.churches`);
    ['Presentation', 'Camera 1', 'Stream', 'Sound'].forEach((p, i) => sql(`insert into public.positions (team_id, name, sort) select id, '${p}', ${i} from public.teams where name = 'Media'`));
    sql(`insert into public.positions (team_id, name, sort) select id, 'Keys', 0 from public.teams where name = 'Choir and band'`);
    for (const [who, leader, holds] of [['Samuel', true, 'Sound'], ['Brother James', true, 'Sound'], ['Sister Ruth', false, 'Presentation'], ['David', false, 'Stream'], ['Kofi', false, 'Camera 1'], ['Lara', false, 'Camera 1'], ['Kemi', false, 'Camera 1'], ['Mama Comfort', false, 'Camera 1']]) {
      sql(`insert into public.team_members (team_id, member_id, is_leader) select t.id, m.id, ${leader} from public.teams t, public.members m where t.name = 'Media' and m.name = '${who}'`);
      sql(`insert into public.member_positions (team_id, member_id, position_id) select t.id, m.id, p.id from public.teams t join public.positions p on p.team_id = t.id, public.members m where t.name = 'Media' and p.name = '${holds}' and m.name = '${who}'`);
    }
    sql(`insert into public.team_members (team_id, member_id) select t.id, m.id from public.teams t, public.members m where t.name = 'Choir and band' and m.name = 'Brother James'`);
    sql(`insert into public.member_positions (team_id, member_id, position_id) select t.id, m.id, p.id from public.teams t join public.positions p on p.team_id = t.id, public.members m where t.name = 'Choir and band' and m.name = 'Brother James'`);

    // The month being planned (the 20th), two Sundays in it; Brother James on Keys the first
    const now = new Date();
    const plan = new Date(now.getFullYear(), now.getMonth() + (now.getDate() <= 20 ? 1 : 2), 1);
    const month = dayOf(plan).slice(0, 7);
    const sun = new Date(plan.getFullYear(), plan.getMonth(), 8, 9, 0, 0);
    while (sun.getDay() !== 0) sun.setDate(sun.getDate() + 1);
    const sun2 = new Date(sun);
    sun2.setDate(sun2.getDate() + 7);
    for (const d of [sun, sun2]) sql(`insert into public.events (church_id, title, kind, starts_at) select id, 'Sunday Celebration', 'Sunday service', '${d.toISOString()}' from public.churches`);
    sql(`insert into public.assignments (event_id, team_id, position_id, member_id, status) select e.id, t.id, p.id, m.id, 'yes' from public.events e, public.teams t join public.positions p on p.team_id = t.id, public.members m where e.starts_at = '${sun.toISOString()}' and t.name = 'Choir and band' and m.name = 'Brother James'`);
    sql(`insert into public.assignments (event_id, team_id, position_id, member_id, status, answered_at) select e.id, t.id, p.id, m.id, 'yes', now() from public.events e, public.teams t join public.positions p on p.team_id = t.id, public.members m where e.starts_at = '${sun2.toISOString()}' and t.name = 'Media' and p.name = 'Camera 1' and m.name = 'Kemi'`);
    const media = sql("select id from public.teams where name = 'Media'");

    // Asked a week ago; most have checked; Sister Ruth and Samuel apart; David resting
    const asLeader = (name, q) => sql(`select set_config('request.jwt.claims', json_build_object('sub', (select user_id from public.members where name = '${name}'), 'role', 'authenticated')::text, false); set role authenticated; ${q}; reset role;`);
    asLeader('Samuel', `select count(*) from public.ask_to_check('${media}', '${month}-01')`);
    sql(`update public.month_asks set asked_at = now() - interval '6 days'`);
    for (const who of ['Samuel', 'Brother James', 'Sister Ruth', 'Kofi', 'Lara']) sql(`insert into public.month_checks (member_id, church_id, month, checked_by) select id, church_id, '${month}-01', id from public.members where name = '${who}'`);
    sql(`insert into public.households (member_a, member_b, together) select least(a.id, b.id), greatest(a.id, b.id), false from public.members a, public.members b where a.name = 'Sister Ruth' and b.name = 'Samuel'`);
    const rest = dayOf(new Date(plan.getFullYear(), plan.getMonth() + 1, 1));
    sql(`update public.members set resting_until = '${rest}' where name = 'David'`);
    for (const page of [samuel, kemi, david]) {
      await page.reload();
      await page.waitForSelector('[data-online-home]', { timeout: 20000 });
    }

    // Planning a month, for Samuel
    await go(samuel, `#/online/teams/${media}?show=planning`);
    await samuel.waitForSelector('[data-online-plan-notes]', { timeout: 15000 });
    await quiet(samuel);
    await shot(samuel, 'online-13-planning', [
      m(samuel.locator('[data-online-show="planning"]'), 1, 'tl'),
      m(samuel.locator('[data-online-plan-header]'), 2, 'tr'),
      m(samuel.locator('[data-online-checked-title]'), 3, 'tr'),
      m(samuel.locator('[data-online-remind-check]'), 4, 'bl'),
      m(samuel.locator('[data-online-add-for="Mama Comfort"]'), 5, 'tr'),
      m(samuel.locator('[data-online-plan-notes]'), 6, 'tr'),
      m(samuel.locator('[data-online-plan-open]'), 7, 'tl'),
    ]);

    // Checking the month on Kemi's phone
    await go(kemi, '#/online');
    await kemi.waitForSelector(`[data-online-check-card="${month}"]`, { timeout: 15000 });
    await quiet(kemi);
    const card = kemi.locator(`[data-online-check-card="${month}"]`);
    await shot(kemi, 'online-14-check', [
      m(card.locator('.who'), 1, 'tr'),
      m(card.locator('.on-big'), 2, 'tr'),
      m(kemi.locator('[data-online-check-add]'), 3, 'tr'),
      m(kemi.locator('[data-online-check-none]'), 4, 'tr'),
    ]);

    // Resting, on David's phone
    await go(david, '#/online/away');
    await david.waitForSelector('[data-online-resting-words]', { timeout: 15000 });
    await david.locator('[data-online-resting]').scrollIntoViewIfNeeded();
    await quiet(david);
    await shot(david, 'online-15-resting', [
      m(david.locator('[data-online-resting-words]'), 1, 'tr'),
      m(david.locator('[data-online-serve-again]'), 2, 'tr'),
    ]);

    // The calendar link and household under Me, on Kemi's phone
    await go(kemi, '#/online/me');
    await kemi.waitForSelector('[data-online-household-add]:not([disabled])', { timeout: 15000 });
    await kemi.locator('[data-online-household-add]').click();
    await kemi.locator('[data-online-household-who]').selectOption({ label: 'Kofi' });
    await kemi.locator('[data-online-household-new-together]').click();
    await kemi.locator('[data-online-household-save]').click();
    await kemi.waitForSelector('[data-online-household-row="Kofi"]', { timeout: 10000 });
    await kemi.locator('[data-online-calendar-link]').scrollIntoViewIfNeeded();
    await quiet(kemi);
    await shot(kemi, 'online-16-me-calendar', [
      m(kemi.locator('[data-online-calendar-add]'), 1, 'tr'),
      m(kemi.locator('[data-online-calendar-copy]'), 2, 'tr'),
      m(kemi.locator('[data-online-calendar-new]'), 3, 'tr'),
      m(kemi.locator('[data-online-household-row="Kofi"] .t'), 4, 'tr'),
      m(kemi.locator('[data-online-household-together]'), 5, 'tl'),
    ]);
  } finally {
    await browser.close().catch(() => {});
    await stack.stop();
  }
  if (missing.length) {
    console.log('Marks not found:', missing.join(', '));
    process.exit(1);
  }
  console.log('Voice Verses Online part 3b pictures taken');
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
