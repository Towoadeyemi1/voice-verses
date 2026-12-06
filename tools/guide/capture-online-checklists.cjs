/**
 * The user guide's pictures for Voice Verses Online, part 4b (1.19.47, D59): making a checklist,
 * ticking it on a phone, and Who is ready on Serving today. Uses the local copy of Supabase
 * (tools/e2e/online-stack.cjs), so it needs Docker and no account; the church is set up in the
 * database, as in the approved mock-up (docs/design/serving-teams.html screen 9).
 * Writes docs/user-guide/img/online-22-checklist.jpg, online-23-tick.jpg and online-24-ready.jpg.
 *   xvfb-run -a -s "-screen 0 3840x1600x24" node tools/guide/capture-online-checklists.cjs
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
    const kemi = await open({ width: 390, height: 844 });
    await signIn(samuel, 'samuel@example.org');
    await signIn(kemi, 'kemi@example.org');
    sql(
      `insert into public.members (church_id, name, status, user_id) select c.id, x.name, 'joined', u.id from public.churches c, (values ('Samuel', 'samuel@example.org'), ('Kemi', 'kemi@example.org')) x(name, email) join auth.users u on u.email = x.email`,
    );
    sql(`insert into public.members (church_id, name, status) select c.id, x.name, 'added' from public.churches c, (values ('Comfort'), ('Brother James'), ('David')) x(name)`);
    sql(`insert into public.teams (church_id, name) select id, 'Media' from public.churches`);
    ['Sound', 'Camera 1', 'Camera 2', 'Stream'].forEach((p, i) => sql(`insert into public.positions (team_id, name, sort) select id, '${p}', ${i} from public.teams`));
    const startsAt = new Date(Date.now() + 40 * 60_000);
    startsAt.setSeconds(0, 0);
    const event = sql(
      `insert into public.events (church_id, title, kind, starts_at) select id, 'Sunday Celebration', 'Sunday service', '${startsAt.toISOString()}' from public.churches returning id`,
    ).split('\n')[0];
    for (const [who, leader, pos] of [
      ['Samuel', true, null],
      ['Kemi', false, 'Camera 1'],
      ['Comfort', false, 'Camera 2'],
      ['Brother James', false, 'Sound'],
      ['David', false, 'Stream'],
    ]) {
      sql(`insert into public.team_members (team_id, member_id, is_leader) select t.id, m.id, ${leader} from public.teams t, public.members m where m.name = '${who}'`);
      if (pos) {
        sql(
          `insert into public.member_positions (team_id, member_id, position_id) select t.id, m.id, p.id from public.teams t join public.positions p on p.team_id = t.id, public.members m where p.name = '${pos}' and m.name = '${who}'`,
        );
        sql(
          `insert into public.assignments (event_id, team_id, position_id, member_id, status) select '${event}', t.id, p.id, m.id, 'yes' from public.teams t join public.positions p on p.team_id = t.id, public.members m where p.name = '${pos}' and m.name = '${who}'`,
        );
      }
    }
    sql(
      `insert into public.checklists (church_id, name, team_id, position_ids, kinds, due_before, steps) select t.church_id, 'Sound before the service', t.id, array(select id from public.positions where name = 'Sound'), '{}', 30, '[{"id":"a","text":"Every microphone tested from the platform","kind":"tick"},{"id":"b","text":"Spare batteries for the radio microphones","kind":"tick"},{"id":"c","text":"The band’s line check done","kind":"tick"}]' from public.teams t`,
    );
    const mark = (who, step, state, note) =>
      sql(
        `insert into public.checklist_marks (checklist_id, event_id, member_id, church_id, step_id, state, note) select c.id, '${event}', m.id, c.church_id, '${step}', '${state}', ${note ? `'${note}'` : 'null'} from public.checklists c, public.members m where c.name = 'Sound before the service' and m.name = '${who}'`,
      );
    mark('Brother James', 'a', 'done');
    mark('Brother James', 'b', 'done');

    // Samuel makes the camera list
    await samuel.reload();
    await go(samuel, '#/online/teams');
    await samuel.waitForSelector('[data-online-team="Media"]', { timeout: 20000 });
    await samuel.locator('[data-online-team="Media"]').click();
    await samuel.locator('[data-online-show="checklists"]').click();
    await samuel.waitForSelector('[data-online-checklist-new]', { timeout: 15000 });
    await samuel.locator('[data-online-checklist-new]').click();
    await samuel.locator('[data-online-checklist-starter]').selectOption({ label: 'Camera before the service' });
    await samuel.locator('[data-online-checklist-kind="Sunday service"]').click();
    await samuel.setViewportSize({ width: 1440, height: 1400 });
    const ed = samuel.locator('[data-online-checklist-editor]');
    await quiet(samuel);
    await shot(samuel, 'online-22-checklist', [
      m(samuel.locator('[data-online-show="checklists"]'), 1, 'bl'),
      m(ed.locator('[data-online-checklist-starter]'), 2, 'tr'),
      m(ed.locator('[data-online-checklist-for="Camera 1"]'), 3, 'bl'),
      m(ed.locator('[data-online-checklist-kind="Sunday service"]'), 4, 'tr'),
      m(ed.locator('[data-online-checklist-due]'), 5, 'tr'),
      m(ed.locator('[data-online-checklist-step="3"] select'), 6, 'tr'),
      m(ed.locator('[data-online-checklist-save]'), 7, 'br'),
    ]);
    await ed.locator('[data-online-checklist-save]').click();
    await samuel.waitForSelector('[data-online-checklist="Camera before the service"]', { timeout: 15000 });

    // Kemi ticks it on her phone
    await kemi.reload();
    await kemi.waitForSelector('[data-online-my-checklist="Camera before the service"]', { timeout: 20000 });
    const card = kemi.locator('[data-online-my-checklist="Camera before the service"]');
    await card.locator('[data-online-checklist-done]').click();
    await card.locator('.ck-box.on').first().waitFor();
    await card.locator('[data-online-step-box="Card has room: at least an hour"]').click();
    await kemi.waitForFunction(() => document.querySelectorAll('[data-online-my-checklist] .ck-box.on').length === 2);
    await card.locator('[data-online-checklist-cant]').click();
    await card.locator('[data-online-cant-why]').fill('The pulpit light is off');
    await card.locator('[data-online-cant-send]').click();
    await card.locator('.ck-box.bad').waitFor();
    await quiet(kemi);
    await card.scrollIntoViewIfNeeded();
    await kemi.evaluate(() => document.querySelector('[data-online-my-checklist]').scrollIntoView({ block: 'start' }));
    await shot(kemi, 'online-23-tick', [
      m(card.locator('.who'), 1, 'tr'),
      m(card.locator('[data-online-step-box="Battery charged, and the spare in the bag"]'), 2, 'tl'),
      m(card.locator('[data-online-step-box="White balance set on the pulpit"]'), 3, 'tl'),
      m(card.locator('[data-online-step-note="Headset: talk to the booth"]'), 4, 'tr'),
      m(card.locator('[data-online-checklist-done]'), 5, 'tl'),
      m(card.locator('[data-online-checklist-cant]'), 6, 'tr'),
    ]);

    // Who is ready, on Samuel's Serving today
    await samuel.setViewportSize({ width: 1440, height: 1000 });
    await go(samuel, '#/online/today');
    await samuel.waitForSelector('[data-online-who-is-ready]', { timeout: 20000 });
    await samuel.evaluate(() => document.querySelector('[data-online-who-is-ready]').scrollIntoView({ block: 'center' }));
    await quiet(samuel);
    const ready = (who) => samuel.locator(`[data-online-ready="${who}"]`);
    await shot(samuel, 'online-24-ready', [
      m(ready('Camera 1 · Kemi').locator('[data-online-ready-pill]'), 1, 'ol'),
      m(ready('Sound · Brother James').locator('[data-online-ready-pill]'), 2, 'ol'),
      m(ready('Camera 2 · Comfort').locator('[data-online-ready-line]'), 3, 'after'),
      m(ready('Camera 2 · Comfort').locator('[data-online-tick-for]'), 4, 'tr'),
    ]);
  } finally {
    await browser.close().catch(() => {});
    await stack.stop();
  }
  if (missing.length) {
    console.log('Marks not found:', missing.join(', '));
    process.exit(1);
  }
  console.log('Voice Verses Online part 4b pictures taken');
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
