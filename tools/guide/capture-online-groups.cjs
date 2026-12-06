/**
 * The user guide's pictures for Voice Verses Online, part 4a (1.19.46, D58): Groups and people for
 * an admin, and moving someone to another team. Uses the local copy of Supabase
 * (tools/e2e/online-stack.cjs), so it needs Docker and no account; the church is set up in the
 * database, as in the approved mock-up (docs/design/serving-teams.html screen 8).
 * Writes docs/user-guide/img/online-20-groups.jpg and online-21-move.jpg.
 *   xvfb-run -a -s "-screen 0 3840x1600x24" node tools/guide/capture-online-groups.cjs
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
    const people = [
      ['Brother James', 'Media', 'Sound', false],
      ['Samuel', 'Media', 'Sound', true],
      ['Sister Ruth', 'Media', 'Presentation', false],
      ['Kofi', 'Media', 'Camera 1', false],
      ['Miriam', 'Choir', 'Alto', true],
      ['Nina', 'Choir', 'Soprano', false],
      ['Ben', 'Protocol', 'Car park', true],
      ['Grace', 'Protocol', 'Usher at the front', false],
      ['Pastor Ade', null, null, false],
    ];
    sql(`insert into public.members (church_id, name, status) select c.id, x.name, 'added' from public.churches c, (values ${people.map(([n]) => `('${n}')`).join(', ')}) x(name)`);
    for (const [team, positions] of [
      ['Media', ['Sound', 'Presentation', 'Camera 1']],
      ['Choir', ['Tenor', 'Alto', 'Soprano']],
      ['Protocol', ['Usher at the front', 'Car park']],
    ]) {
      sql(`insert into public.teams (church_id, name) select id, '${team}' from public.churches`);
      positions.forEach((p, i) => sql(`insert into public.positions (team_id, name, sort) select id, '${p}', ${i} from public.teams where name = '${team}'`));
    }
    const join = (who, team, holds, leader) => {
      sql(`insert into public.team_members (team_id, member_id, is_leader) select t.id, m.id, ${leader} from public.teams t, public.members m where t.name = '${team}' and m.name = '${who}'`);
      sql(
        `insert into public.member_positions (team_id, member_id, position_id) select t.id, m.id, p.id from public.teams t join public.positions p on p.team_id = t.id, public.members m where t.name = '${team}' and p.name = '${holds}' and m.name = '${who}'`,
      );
    };
    for (const [who, team, holds, leader] of people) if (team) join(who, team, holds, leader);
    join('Brother James', 'Choir', 'Tenor', false);
    const at = (days, hour) => {
      const d = new Date(Date.now() + days * 86_400_000);
      d.setHours(hour, 0, 0, 0);
      return d.toISOString();
    };
    for (const [title, days, hour] of [
      ['Sunday Celebration', 7, 9],
      ['Carols', 18, 18],
    ]) {
      const ev = sql(`insert into public.events (church_id, title, kind, starts_at) select id, '${title}', 'Sunday service', '${at(days, hour)}' from public.churches returning id`).split('\n')[0];
      sql(
        `insert into public.assignments (event_id, team_id, position_id, member_id, status) select '${ev}', t.id, p.id, m.id, 'yes' from public.teams t join public.positions p on p.team_id = t.id, public.members m where t.name = 'Choir' and p.name = 'Tenor' and m.name = 'Brother James'`,
      );
    }
    const g = sql(`insert into public.groups (church_id, name) select id, 'Ministers and pastors' from public.churches returning id`).split('\n')[0];
    sql(`insert into public.group_people (group_id, member_id) select '${g}', id from public.members where name in ('Pastor Daniel', 'Pastor Ade', 'Brother James')`);
    await daniel.reload();
    await go(daniel, '#/online/groups');
    await daniel.waitForSelector('[data-online-group="Ministers and pastors"]', { timeout: 20000 });
    await quiet(daniel);
    await shot(daniel, 'online-20-groups', [
      m(daniel.locator('.on-tabs a', { hasText: 'Groups' }), 1, 'bl'),
      m(daniel.locator('[data-online-group="All workers"] .st-sq'), 2, 'tl'),
      m(daniel.locator('[data-online-group="Heads of department"] .st-sq'), 3, 'tl'),
      m(daniel.locator('[data-online-group-change="Ministers and pastors"]'), 4, 'bl'),
      m(daniel.locator('[data-online-group-message="All workers"]'), 5, 'tr'),
      m(daniel.locator('[data-online-make-group]'), 6, 'tl'),
    ]);

    await daniel.setViewportSize({ width: 1440, height: 1060 });
    const james = sql("select id from public.members where name = 'Brother James'");
    await daniel.locator('[data-online-person-pick]').selectOption(james);
    await daniel.locator('[data-online-move="Choir"]').click();
    await daniel.waitForSelector('[data-online-move-hand-back]', { timeout: 15000 });
    await daniel.locator('[data-online-move-to]').selectOption({ label: 'Protocol' });
    await daniel.locator('[data-online-move-position]').selectOption({ label: 'Usher at the front' });
    await quiet(daniel);
    const card = daniel.locator('[data-online-move-card]');
    await shot(daniel, 'online-21-move', [
      m(daniel.locator('[data-online-person-pick]'), 1, 'tl'),
      m(daniel.locator('[data-online-move="Choir"]'), 2, 'tr'),
      m(daniel.locator('[data-online-add-other-team]'), 3, 'bl'),
      m(card.locator('[data-online-move-to]'), 4, 'tr'),
      m(card.locator('[data-online-move-hand-back]'), 5, 'bl'),
      m(card.locator('[data-online-move-keep]'), 6, 'bl'),
      m(card.locator('[data-online-move-go]'), 7, 'br'),
    ]);
  } finally {
    await browser.close().catch(() => {});
    await stack.stop();
  }
  if (missing.length) {
    console.log('Marks not found:', missing.join(', '));
    process.exit(1);
  }
  console.log('Voice Verses Online part 4a pictures taken');
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
