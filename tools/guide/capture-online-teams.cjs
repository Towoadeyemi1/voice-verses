/**
 * The user guide's pictures for Voice Verses Online, part 2 (1.19.42, D54): Serving teams, who serves
 * when, asked on a phone, and When I can serve. Uses the local copy of Supabase
 * (tools/e2e/online-stack.cjs), so it needs Docker and no account; the church is set up in the
 * database, and only what each picture shows is done by hand.
 * Writes docs/user-guide/img/online-5-teams.jpg … online-8-away.jpg.
 *   xvfb-run -a -s "-screen 0 3840x1600x24" node tools/guide/capture-online-teams.cjs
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
    await page.waitForSelector('[data-online-church-name]', { timeout: 20000 });
  };
  const go = async (page, route) => {
    await page.evaluate(() => (location.hash = '#/online/me'));
    await page.waitForTimeout(150);
    await page.evaluate((r) => (location.hash = r), route);
  };
  try {
    const now = new Date();
    const first = new Date(now.getFullYear(), now.getMonth() + 1, 1);
    const month = `${first.getFullYear()}-${pad(first.getMonth() + 1)}`;
    const sundays = [];
    for (let d = new Date(first); sundays.length < 3; d.setDate(d.getDate() + 1)) if (d.getDay() === 0) sundays.push(new Date(d.getFullYear(), d.getMonth(), d.getDate(), 9, 0));
    const wed = new Date(sundays[0]);
    wed.setDate(wed.getDate() + 3);
    wed.setHours(19, 0);

    const daniel = await open({ width: 1440, height: 900 });
    const samuel = await open({ width: 1440, height: 1000 });
    const kofi = await open({ width: 390, height: 844 });
    await signIn(daniel, 'daniel@gracechapel.example');
    await daniel.locator('[data-online-church-name]').fill('Grace Chapel');
    await daniel.locator('[data-online-your-name]').fill('Pastor Daniel');
    await daniel.locator('[data-online-put-online]').click();
    await daniel.waitForSelector('[data-online-home]', { timeout: 20000 });
    await signIn(samuel, 'samuel@example.org');
    await signIn(kofi, 'kofi@example.org');

    // The church: people, teams, positions, next month's services, and Kofi's away days
    sql(`insert into public.members (church_id, name, status, user_id)
         select c.id, x.name, 'joined', u.id from public.churches c, (values ('Samuel', 'samuel@example.org'), ('Kofi', 'kofi@example.org')) x(name, email) join auth.users u on u.email = x.email`);
    sql(`insert into public.members (church_id, name, status, invited_by, answered_by)
         select c.id, x.name, 'added', m.id, m.id from public.churches c join public.members m on m.name = 'Pastor Daniel', (values ('Sister Ruth'), ('David'), ('Brother James'), ('Miriam'), ('Brother Peter'), ('Sister Joy'), ('Esther')) x(name)`);
    const team = (name, positions, people) => {
      sql(`insert into public.teams (church_id, name) select id, '${name}' from public.churches`);
      positions.forEach((p, i) => sql(`insert into public.positions (team_id, name, sort) select id, '${p}', ${i} from public.teams where name = '${name}'`));
      for (const [who, leader, holds] of people) {
        sql(`insert into public.team_members (team_id, member_id, is_leader) select t.id, m.id, ${leader} from public.teams t, public.members m where t.name = '${name}' and m.name = '${who}'`);
        for (const h of holds) sql(`insert into public.member_positions (team_id, member_id, position_id) select t.id, m.id, p.id from public.teams t join public.positions p on p.team_id = t.id, public.members m where t.name = '${name}' and p.name = '${h}' and m.name = '${who}'`);
      }
    };
    team('Media', ['Presentation', 'Stream', 'Camera 1', 'Sound'], [
      ['Samuel', true, ['Sound', 'Presentation']],
      ['Brother James', true, ['Sound', 'Stream']],
      ['Sister Ruth', false, ['Presentation']],
      ['David', false, ['Stream', 'Presentation']],
      ['Kofi', false, ['Camera 1']],
    ]);
    team('Choir and band', ['Lead', 'Sopranos', 'Altos', 'Tenors', 'Keys', 'Drums', 'Bass'], [['Miriam', true, ['Lead']], ['Esther', false, ['Altos']]]);
    team('Ushers and welcome', ['Doors', 'Seating', 'Offering'], [['Brother Peter', true, ['Doors']], ['Sister Joy', true, ['Seating']]]);
    team('Hospitality', ['Kitchen', 'Coffee', 'Guests'], [['Esther', true, ['Kitchen']]]);
    const ev = (title, kind, d, id) => sql(`insert into public.events (church_id, title, kind, starts_at, booth_service_id) select id, '${title}', '${kind}', '${d.toISOString()}', '${id}' from public.churches`);
    sundays.forEach((d, i) => ev('Sunday Celebration', 'Sunday service', d, `svc-${i}`));
    ev('Bible study', 'Midweek', wed, 'svc-wed');
    sql(`insert into public.away_days (member_id, starts_on, ends_on) select id, '${dayOf(sundays[1])}', '${dayOf(sundays[1])}' from public.members where name = 'Kofi' returning id`);
    sql(`insert into public.away_reasons (away_day_id, reason) select a.id, 'Family visit' from public.away_days a join public.members m on m.id = a.member_id where m.name = 'Kofi'`);
    sql(`insert into public.away_days (member_id, starts_on, ends_on, part, repeat) select id, '${dayOf(wed)}', '${dayOf(wed)}', 'evening', 'weekly' from public.members where name = 'Kofi'`);
    const media = sql("select id from public.teams where name = 'Media'");

    // Samuel fills the open places and sends
    await samuel.reload();
    await samuel.waitForSelector('[data-online-home]', { timeout: 20000 });
    await go(samuel, `#/online/teams/${media}?month=${month}`);
    await samuel.waitForSelector('[data-online-schedule]', { timeout: 15000 });
    await samuel.locator('[data-online-fill]').click();
    await samuel.waitForSelector('[data-online-send-requests]:not([disabled])', { timeout: 15000 });
    await samuel.locator('[data-online-send-requests]').click();
    await samuel.waitForSelector('[data-online-send-requests]:has-text("Nothing to send")', { timeout: 15000 });

    // 7: Kofi asked on his phone
    await kofi.reload();
    await kofi.waitForSelector('[data-online-ask-card]', { timeout: 20000 });
    const card = kofi.locator('[data-online-ask-card]').first();
    await shot(kofi, 'online-7-asked', [m(card.locator('.who'), 1, 'tr'), m(card.locator('[data-online-coming]'), 2, 'tr'), m(card.locator('[data-online-cant]'), 3, 'tr'), m(kofi.locator('[data-online-open-away]'), 4, 'tl')]);
    await card.locator('[data-online-coming]').click();
    await kofi.waitForSelector('[data-online-my-places]', { timeout: 15000 });

    // Some answers, then 6: who serves when, a place chosen
    sql(`update public.assignments a set status = 'yes', answered_at = now() from public.members m where m.id = a.member_id and m.name in ('Sister Ruth', 'Brother James')`);
    sql(`update public.assignments a set status = 'no', note = 'Travelling', answered_at = now() from public.members m, public.events e where m.id = a.member_id and e.id = a.event_id and m.name = 'David' and e.booth_service_id = 'svc-2'`);
    await samuel.reload();
    await samuel.waitForSelector('[data-online-schedule]', { timeout: 15000 });
    await samuel.setViewportSize({ width: 1440, height: 1240 });
    await samuel.locator(`[data-online-cell="Camera 1|${dayOf(sundays[1])}"]`).click();
    await samuel.waitForSelector('[data-online-picker]');
    await samuel.waitForTimeout(400);
    await shot(samuel, 'online-6-schedule', [
      m(samuel.locator('[data-online-month]'), 1, 'tr'),
      m(samuel.locator('[data-online-schedule] tbody tr').first().locator('td').first(), 2, 'tl'),
      m(samuel.locator('[data-online-fill]'), 3, 'tl'),
      m(samuel.locator('[data-online-send-requests]'), 4, 'tr'),
      m(samuel.locator('[data-online-pick="Kofi"]'), 5, 'tl'),
    ]);

    // 8: When I can serve, next month
    await go(kofi, '#/online/away');
    await kofi.waitForSelector('[data-online-calendar]', { timeout: 15000 });
    await kofi.locator('[aria-label="The month after"]').click();
    await kofi.waitForTimeout(4500); // the thank-you message goes
    await shot(kofi, 'online-8-away', [
      m(kofi.locator(`[data-online-day="${dayOf(sundays[1])}"]`), 1, 'bl'),
      m(kofi.locator(`[data-online-day="${dayOf(sundays[0])}"]`), 2, 'tl'),
      m(kofi.locator('[data-online-away-list] .on-line').first(), 3, 'tr'),
      m(kofi.locator('[data-online-add-away]'), 4, 'tr'),
    ]);

    // 5: Serving teams, for the admin
    await go(daniel, '#/online/teams');
    await daniel.waitForSelector('[data-online-team="Media"]', { timeout: 15000 });
    await daniel.waitForTimeout(800);
    await shot(daniel, 'online-5-teams', [
      m(daniel.locator('[data-online-add-team]'), 1, 'tl'),
      m(daniel.locator('[data-online-team="Media"] .d'), 2, 'tr'),
      m(daniel.locator('[data-online-team="Media"] .st-pill'), 3, 'tr'),
    ]);
  } finally {
    await browser.close().catch(() => {});
    await stack.stop();
  }
  if (missing.length) {
    console.log('Marks not found:', missing.join(', '));
    process.exit(1);
  }
  console.log('Voice Verses Online part 2 pictures taken');
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
