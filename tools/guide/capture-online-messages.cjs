/**
 * The user guide's pictures for Voice Verses Online, part 3a (1.19.43, D55): messages to a team,
 * a message on a phone, a swap to take, and swaps on who serves when. Uses the local copy of
 * Supabase (tools/e2e/online-stack.cjs) with its stand-in email service, so it needs Docker and no
 * account; the church is set up in the database, and only what each picture shows is done by hand.
 * Writes docs/user-guide/img/online-9-messages.jpg … online-12-swaps.jpg.
 *   xvfb-run -a -s "-screen 0 3840x1600x24" node tools/guide/capture-online-messages.cjs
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
    const kofi = await open({ width: 390, height: 844 });
    const lara = await open({ width: 390, height: 844 });
    for (const [page, email] of [[samuel, 'samuel@example.org'], [kofi, 'kofi@example.org'], [lara, 'lara@example.org']]) await signIn(page, email);

    // The church: Media with Samuel (leader), Brother James (leader), Sister Ruth, David, Kofi, Lara
    sql(`insert into public.members (church_id, name, status, user_id) select c.id, x.name, 'joined', u.id from public.churches c, (values ('Samuel', 'samuel@example.org'), ('Kofi', 'kofi@example.org'), ('Lara', 'lara@example.org')) x(name, email) join auth.users u on u.email = x.email`);
    sql(`insert into public.member_contacts (member_id, email) select m.id, u.email from public.members m join auth.users u on u.id = m.user_id where m.name in ('Samuel', 'Kofi', 'Lara')`);
    // Others who have joined, signed in elsewhere (made directly in Auth's table for the pictures)
    for (const [name, email] of [['Brother James', 'james@example.org'], ['Sister Ruth', 'ruth@example.org'], ['David', 'david@example.org']]) {
      sql(`insert into auth.users (id, email, aud, role) values (gen_random_uuid(), '${email}', 'authenticated', 'authenticated')`);
      sql(`insert into public.members (church_id, name, status, user_id) select c.id, '${name}', 'joined', u.id from public.churches c, auth.users u where u.email = '${email}'`);
    }
    sql(`insert into public.teams (church_id, name) select id, 'Media' from public.churches`);
    ['Presentation', 'Camera 1', 'Stream', 'Sound'].forEach((p, i) => sql(`insert into public.positions (team_id, name, sort) select id, '${p}', ${i} from public.teams`));
    for (const [who, leader, holds] of [['Samuel', true, 'Sound'], ['Brother James', true, 'Stream'], ['Sister Ruth', false, 'Presentation'], ['David', false, 'Stream'], ['Kofi', false, 'Camera 1'], ['Lara', false, 'Camera 1']]) {
      sql(`insert into public.team_members (team_id, member_id, is_leader) select t.id, m.id, ${leader} from public.teams t, public.members m where m.name = '${who}'`);
      sql(`insert into public.member_positions (team_id, member_id, position_id) select t.id, m.id, p.id from public.teams t join public.positions p on p.team_id = t.id, public.members m where p.name = '${holds}' and m.name = '${who}'`);
    }
    const now = new Date();
    const sun = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 9);
    while (sun.getDay() !== 0) sun.setDate(sun.getDate() + 1);
    sun.setHours(9, 0, 0, 0);
    const parts = JSON.stringify([
      { name: 'Welcome', section: 'Opening', about: '', start: 0, minutes: 5 },
      { name: 'Praise and worship', section: 'Worship', about: 'Holy, Holy, Holy', start: 5, minutes: 25 },
      { name: 'Offering', section: 'Response', about: '', start: 30, minutes: 10 },
      { name: 'Sermon', section: 'Word', about: '', start: 40, minutes: 40 },
    ]);
    sql(`insert into public.events (church_id, title, kind, starts_at, parts) select id, 'Sunday Celebration', 'Sunday service', '${sun.toISOString()}', '${parts}' from public.churches`);
    const media = sql("select id from public.teams where name = 'Media'");
    const event = sql('select id from public.events');
    for (const [who, pos] of [['Sister Ruth', 'Presentation'], ['Kofi', 'Camera 1'], ['David', 'Stream'], ['Samuel', 'Sound']]) {
      sql(`insert into public.assignments (event_id, team_id, position_id, member_id, status, answered_at) select e.id, t.id, p.id, m.id, 'yes', now() from public.events e, public.teams t join public.positions p on p.team_id = t.id, public.members m where p.name = '${pos}' and m.name = '${who}'`);
    }
    for (const page of [samuel, kofi, lara]) {
      await page.reload();
      await page.waitForSelector('[data-online-home]', { timeout: 20000 });
    }

    // Brother James's pinned message, read by most, and Samuel's to everyone serving
    const asLeader = (name, q) => sql(`select set_config('request.jwt.claims', json_build_object('sub', (select user_id from public.members where name = '${name}'), 'role', 'authenticated')::text, false); set role authenticated; ${q}; reset role;`);
    asLeader('Brother James', `select public.send_message('${media}', 'team', 'Training for new camera volunteers: Thursday at 19:00 in the booth. Bring your phone for the Training lessons.', pinned => true, ask_coming => true)`);
    sql(`update public.messages set created_at = now() - interval '2 days'`);
    sql(`update public.message_recipients set read_at = now(), coming = (member_id in (select id from public.members where name in ('Kofi', 'Lara', 'Sister Ruth'))) where member_id in (select id from public.members where name <> 'David')`);

    await go(samuel, `#/online/teams/${media}?show=messages`);
    await samuel.waitForSelector('[data-online-compose]', { timeout: 15000 });
    await samuel.locator('[data-online-to="serving"]').click();
    await samuel.locator('[data-online-to-event]').selectOption(event);
    await samuel.locator('[data-online-compose-text]').fill('Sound check moves to 8:00 on Sunday: the choir starts at 8:30. The run sheet is attached.');
    await samuel.locator('[data-online-attach-run-sheet]').click();
    await samuel.locator('[data-online-compose-send]').click();
    await samuel.waitForSelector('[data-online-message]:has-text("Sound check")', { timeout: 15000 });
    sql(`update public.message_recipients r set read_at = now() from public.members m where m.id = r.member_id and m.name in ('Sister Ruth', 'Samuel') and r.message_id = (select id from public.messages where body like 'Sound check%')`);
    asLeader('Sister Ruth', `select public.reply((select id from public.messages where body like 'Sound check%'), 'I’ll bring the new clicker. Can someone check the lower-third look before 8:30?')`);

    // Next, the composer as Samuel writes again
    await samuel.reload();
    await samuel.waitForSelector('[data-online-compose]', { timeout: 15000 });
    await samuel.locator('[data-online-to="position"]').click();
    await samuel.locator('[data-online-to-position]').selectOption({ label: 'Camera 1' });
    await samuel.locator('[data-online-compose-text]').fill('Cameras: new batteries are in the drawer under the desk.');
    await quiet(samuel);
    const sc = samuel.locator('[data-online-message]:has-text("Sound check")');
    await shot(samuel, 'online-9-messages', [
      m(sc.locator('.who'), 1, 'tr'),
      m(sc.locator('[data-online-read]'), 2, 'bl'),
      m(sc.locator('[data-online-remind]'), 3, 'tr'),
      m(sc.locator('[data-online-reply]'), 4, 'tr'),
      m(samuel.locator('[data-online-to="position"]'), 5, 'tl'),
      m(samuel.locator('[data-online-attach-run-sheet]'), 6, 'tl'),
      m(samuel.locator('[data-online-compose-send]'), 7, 'tr'),
    ]);

    // A message on Kofi's phone: the run sheet open
    await go(kofi, '#/online/messages');
    await kofi.waitForSelector('[data-online-message]:has-text("Sound check")', { timeout: 15000 });
    const kc = kofi.locator('[data-online-message]:has-text("Sound check")');
    await kc.locator('[data-online-run-sheet]').click();
    await kofi.waitForSelector('[data-online-run-sheet-parts]');
    await kc.scrollIntoViewIfNeeded();
    await shot(kofi, 'online-10-message-phone', [
      m(kc.locator('.who'), 1, 'tr'),
      m(kc.locator('[data-online-run-sheet]'), 2, 'tr'),
      m(kc.locator('[data-online-run-sheet-parts]'), 3, 'tr'),
      m(kc.locator('[data-online-reply-open]'), 4, 'tr'),
    ]);

    // Kofi asks for a swap; Lara sees it
    await go(kofi, '#/online');
    await kofi.waitForSelector('[data-online-find-swap]', { timeout: 15000 });
    await kofi.locator('[data-online-find-swap]').click();
    await kofi.locator('[data-online-swap-note]').fill('Family visit');
    await kofi.locator('[data-online-swap-ask]').click();
    await kofi.waitForSelector('text=Looking for a swap', { timeout: 15000 });
    await go(lara, '#/online');
    await lara.waitForSelector('[data-online-swap-card]', { timeout: 15000 });
    await quiet(lara);
    await shot(lara, 'online-11-swap', [
      m(lara.locator('[data-online-swap-card] .who'), 1, 'tr'),
      m(lara.locator('[data-online-swap-card] .on-big'), 2, 'tr'),
      m(lara.locator('[data-online-take-swap]'), 3, 'tr'),
    ]);

    // Samuel's schedule with the swap open
    await go(samuel, `#/online/teams/${media}?month=${dayOf(sun).slice(0, 7)}`);
    await samuel.waitForSelector('[data-online-swap-open]', { timeout: 15000 });
    await quiet(samuel);
    await shot(samuel, 'online-12-swaps', [
      m(samuel.locator('[data-online-swap-open] .t'), 1, 'tl'),
      m(samuel.locator('[data-online-find-now]'), 2, 'tl'),
      m(samuel.locator(`[data-online-cell="Camera 1|${dayOf(sun)}"]`), 3, 'tr'),
      m(samuel.locator('[data-online-send-requests]'), 4, 'tr'),
    ]);
  } finally {
    await browser.close().catch(() => {});
    await stack.stop();
  }
  if (missing.length) {
    console.log('Marks not found:', missing.join(', '));
    process.exit(1);
  }
  console.log('Voice Verses Online part 3a pictures taken');
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
