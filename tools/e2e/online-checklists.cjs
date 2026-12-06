// Voice Verses Online, part 4b: checklists on phones (approved mock-up
// docs/design/serving-teams.html screen 9; D59), in browsers against a local copy of Supabase
// (tools/e2e/online-stack.cjs) with a stand-in for the church's email service. A service starts in
// an hour. Samuel (leads Media) makes "Camera before the service" from the ready-made list, for
// Camera 1 and Camera 2 on Sundays. Kemi ticks it on her phone, then can't set the white balance:
// Samuel is emailed at once. David (Stream) isn't given it. Samuel's Serving today shows Who is
// ready, and he ticks for Comfort, who has no phone. Pastor Daniel gives "Ministers" a checklist,
// and David ticks it. Every word readable; no sideways scrolling on a phone.
//   xvfb-run -a -s "-screen 0 3840x1600x24" node tools/e2e/online-checklists.cjs
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { chromium } = require('playwright');
const { ROOT, OUT, check, done } = require('./lib.cjs');
const { auditContrast } = require('../checks/check-contrast.cjs');
const onlineStack = require('./online-stack.cjs');

const readable = async (page, label) => {
  const res = await auditContrast(page);
  const fails = res.filter((r) => !r.pass);
  check(
    `${label}: every word readable`,
    fails.length === 0,
    fails
      .map((f) => `${f.ratio.toFixed(2)} "${f.text}"`)
      .slice(0, 5)
      .join(' | '),
  );
};
const noSideways = async (page, label) => check(`${label}: no sideways scrolling`, await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));

(async () => {
  const web = path.join(OUT, 'online-web');
  if (!process.env.KEEP_WEB || !fs.existsSync(path.join(web, 'index.html'))) {
    fs.rmSync(web, { recursive: true, force: true });
    execFileSync('npx', ['vite', 'build', '--outDir', web, '--emptyOutDir', '--logLevel', 'error'], {
      cwd: ROOT,
      env: { ...process.env, VITE_BASE_PATH: '/app/', ELECTRON_BUILD: '' },
      stdio: 'inherit',
    });
  }
  const stack = await onlineStack.start({ staticDir: web });
  const config = { url: stack.url, anonKey: stack.anonKey };
  const browser = await chromium.launch();
  const errors = [];
  const contexts = {};
  const open = async (name, size) => {
    const ctx = await browser.newContext({ viewport: size, deviceScaleFactor: 1, isMobile: size.width < 500, hasTouch: size.width < 500, serviceWorkers: 'block' });
    await ctx.addInitScript((c) => localStorage.setItem('voice-verses-online-config', JSON.stringify(c)), config);
    const page = await ctx.newPage();
    contexts[name] = ctx;
    page.on('pageerror', (e) => errors.push(`${name}: ${e.message}`));
    return page;
  };
  const signIn = async (page, email) => {
    await page.goto(`${stack.site}/#/online`);
    await page.waitForSelector('[data-online-email]', { timeout: 20000 });
    const t = Date.now();
    await page.locator('[data-online-email]').fill(email);
    await page.locator('[data-online-send]').click();
    await page.waitForSelector('[data-online-code]', { timeout: 15000 });
    await page.locator('[data-online-code]').fill(await stack.codeFor(email, t));
  };
  const go = async (page, route) => {
    await page.evaluate(() => (location.hash = '#/online/me'));
    await page.waitForTimeout(150);
    await page.evaluate((r) => (location.hash = r), route);
  };
  const sql = (q) => stack.psql(q).trim();
  const toast = async (page, re) => {
    for (let i = 0; i < 60; i++) {
      const texts = await page.locator('[data-sonner-toast]').allInnerTexts();
      const hit = texts.find((t) => re.test(t));
      if (hit) return hit;
      await page.waitForTimeout(150);
    }
    return (await page.locator('[data-sonner-toast]').allInnerTexts()).join(' | ');
  };
  const mailTo = async (email, subjectRe, after) => {
    for (let i = 0; i < 60; i++) {
      const m = stack
        .mailsTo(email)
        .filter((x) => x.service && x.at >= after && subjectRe.test(x.subject))
        .pop();
      if (m) return m;
      await new Promise((r) => setTimeout(r, 150));
    }
    return null;
  };
  const until = async (fn, tries = 60) => {
    for (let i = 0; i < tries; i++) {
      if (await fn()) return true;
      await new Promise((r) => setTimeout(r, 200));
    }
    return fn();
  };

  try {
    // ---- The church: Pastor Daniel; Samuel leads Media; Kemi (Camera 1), Comfort (Camera 2, no
    // phone) and David (Stream) serve at the Sunday Celebration, in an hour.
    const daniel = await open('Daniel', { width: 1440, height: 1000 });
    await signIn(daniel, 'daniel@gracechapel.example');
    await daniel.waitForSelector('[data-online-church-name]', { timeout: 20000 });
    await daniel.locator('[data-online-church-name]').fill('Grace Chapel');
    await daniel.locator('[data-online-your-name]').fill('Pastor Daniel');
    await daniel.locator('[data-online-put-online]').click();
    await daniel.waitForSelector('[data-online-home]', { timeout: 20000 });
    const samuel = await open('Samuel', { width: 1440, height: 1000 });
    const kemi = await open('Kemi', { width: 390, height: 844 });
    const david = await open('David', { width: 390, height: 844 });
    const accounts = [
      [samuel, 'samuel@example.org', 'Samuel'],
      [kemi, 'kemi@example.org', 'Kemi'],
      [david, 'david@example.org', 'David'],
    ];
    for (const [page, email] of accounts) {
      await signIn(page, email);
      await page.waitForSelector('[data-online-church-name], [data-online-home]', { timeout: 20000 });
    }
    const values = accounts.map(([, email, name]) => `('${name}', '${email}')`).join(', ');
    sql(
      `insert into public.members (church_id, name, status, user_id) select c.id, x.name, 'joined', u.id from public.churches c, (values ${values}) x(name, email) join auth.users u on u.email = x.email`,
    );
    sql(`insert into public.members (church_id, name, status) select id, 'Comfort', 'added' from public.churches`);
    sql(`insert into public.member_contacts (member_id, email) select m.id, u.email from public.members m join auth.users u on u.id = m.user_id where m.name <> 'Pastor Daniel'`);
    sql(`insert into public.teams (church_id, name) select id, 'Media' from public.churches`);
    ['Camera 1', 'Camera 2', 'Stream'].forEach((p, i) => sql(`insert into public.positions (team_id, name, sort) select id, '${p}', ${i} from public.teams`));
    for (const [who, leader, holds] of [
      ['Samuel', true, null],
      ['Kemi', false, 'Camera 1'],
      ['Comfort', false, 'Camera 2'],
      ['David', false, 'Stream'],
    ]) {
      sql(`insert into public.team_members (team_id, member_id, is_leader) select t.id, m.id, ${leader} from public.teams t, public.members m where m.name = '${who}'`);
      if (holds)
        sql(
          `insert into public.member_positions (team_id, member_id, position_id) select t.id, m.id, p.id from public.teams t join public.positions p on p.team_id = t.id, public.members m where p.name = '${holds}' and m.name = '${who}'`,
        );
    }
    const startsAt = new Date(Date.now() + 60 * 60_000);
    startsAt.setSeconds(0, 0);
    const event = sql(
      `insert into public.events (church_id, title, kind, starts_at) select id, 'Sunday Celebration', 'Sunday service', '${startsAt.toISOString()}' from public.churches returning id`,
    ).split('\n')[0];
    for (const [who, pos] of [
      ['Kemi', 'Camera 1'],
      ['Comfort', 'Camera 2'],
      ['David', 'Stream'],
    ]) {
      sql(
        `insert into public.assignments (event_id, team_id, position_id, member_id, status) select '${event}', t.id, p.id, m.id, 'yes' from public.teams t join public.positions p on p.team_id = t.id, public.members m where p.name = '${pos}' and m.name = '${who}'`,
      );
    }
    const due = new Date(startsAt.getTime() - 15 * 60_000);
    const dueWords = `${due.getHours()}:${String(due.getMinutes()).padStart(2, '0')}`;
    for (const page of [daniel, samuel, kemi, david]) await page.reload();

    // ---- Samuel makes the camera list from the ready-made one
    await go(samuel, '#/online/teams');
    await samuel.waitForSelector('[data-online-team="Media"]', { timeout: 20000 });
    await samuel.locator('[data-online-team="Media"]').click();
    await samuel.waitForSelector('[data-online-show="checklists"]', { timeout: 15000 });
    await samuel.locator('[data-online-show="checklists"]').click();
    await samuel.waitForSelector('[data-online-checklist-new]', { timeout: 15000 });
    check('no checklists yet, and a way to make one', /No checklists yet/.test(await samuel.locator('[data-online-checklists]').innerText()));
    await samuel.locator('[data-online-checklist-new]').click();
    await samuel.locator('[data-online-checklist-starter]').selectOption({ label: 'Camera before the service' });
    check(
      'the ready-made list fills in its steps and positions',
      (await samuel.locator('[data-online-checklist-name]').inputValue()) === 'Camera before the service' &&
        (await samuel.locator('[data-online-checklist-for="Camera 2"]').getAttribute('aria-pressed')) === 'true' &&
        (await samuel.locator('[data-online-checklist-step]').count()) === 4,
    );
    await samuel.locator('[data-online-checklist-kind="Sunday service"]').click();
    await readable(samuel, 'Making a checklist');
    await samuel.screenshot({ path: path.join(OUT, 'online-checklists-make.png') });
    await samuel.locator('[data-online-checklist-save]').click();
    check('"The people serving see it on the day"', /people serving see it on the day/.test(await toast(samuel, /made/)));
    await samuel.waitForSelector('[data-online-checklist="Camera before the service"]', { timeout: 15000 });
    check(
      '"For: Camera 1 and Camera 2 · Sunday service · done 15 minutes before the start"',
      /For: Camera 1 and Camera 2 · Sunday service · done 15 minutes before the start/.test(await samuel.locator('[data-online-checklist="Camera before the service"]').innerText()),
    );

    // ---- Kemi ticks it on her phone
    await go(kemi, '#/online');
    await kemi.waitForSelector('[data-online-my-checklist="Camera before the service"]', { timeout: 20000 });
    const card = kemi.locator('[data-online-my-checklist="Camera before the service"]');
    check(`"Kemi · Camera 1 · due ${dueWords}"`, (await card.locator('.who').innerText()).trim() === `Kemi · Camera 1 · due ${dueWords}`, await card.locator('.who').innerText());
    check(
      'David on Stream isn’t given the camera list',
      (await (async () => (
        await go(david, '#/online'),
        await david.waitForSelector('[data-online-home]', { timeout: 15000 }),
        await david.waitForTimeout(1500),
        david.locator('[data-online-my-checklist]').count()
      ))()) === 0,
    );
    await card.locator('[data-online-checklist-done]').click();
    await until(async () => (await card.locator('.ck-box.on').count()) === 1);
    await card.locator('[data-online-step-box="Card has room: at least an hour"]').click();
    await until(async () => (await card.locator('.ck-box.on').count()) === 2);
    check('Done ticks the next step; a step ticks by itself too', (await card.locator('.ck-box.on').count()) === 2);
    const before = Date.now();
    await card.locator('[data-online-checklist-cant]').click();
    await card.locator('[data-online-cant-why]').fill('The pulpit light is off');
    await card.locator('[data-online-cant-send]').click();
    check('"Samuel is told"', /Samuel is told/.test(await toast(kemi, /told/)));
    await until(async () => (await card.locator('.ck-box.bad').count()) === 1);
    check('the step says why, and who was told', /Can’t: The pulpit light is off · Samuel told/.test(await card.innerText()));
    const mail = await mailTo('samuel@example.org', /Kemi can’t: White balance set on the pulpit/, before);
    check('Samuel is emailed at once: "Kemi can’t: White balance set on the pulpit"', !!mail && /Why: The pulpit light is off/.test(mail.text ?? ''), mail ? mail.text : 'no email');
    await card.locator('[data-online-step-note="Headset: talk to the booth"]').fill('Samuel answered');
    await card.locator('[data-online-checklist-done]').click();
    await card.locator('[data-online-checklist-all-done]').waitFor({ timeout: 15000 });
    check('a note step counts once written', /Samuel answered · \d{1,2}:\d{2}/.test(await card.innerText()) && /All marked/.test(await card.innerText()));
    check('four marks in the database, one can’t', sql(`select count(*) || '/' || count(*) filter (where state = 'cant') from public.checklist_marks`) === '4/1');
    await readable(kemi, 'A checklist on a phone');
    await noSideways(kemi, 'A checklist on a phone');
    await kemi.screenshot({ path: path.join(OUT, 'online-checklists-phone.png') });

    // ---- Who is ready, on Samuel's Serving today
    await go(samuel, '#/online/today');
    await samuel.waitForSelector('[data-online-who-is-ready]', { timeout: 20000 });
    const ready = (who) => samuel.locator(`[data-online-ready="${who}"]`);
    check(
      'Kemi: "A problem", with why',
      (await ready('Camera 1 · Kemi').locator('[data-online-ready-pill]').innerText()) === 'A problem' &&
        /Can’t: white balance set on the pulpit, the pulpit light is off/.test(await ready('Camera 1 · Kemi').innerText()),
    );
    check(`Comfort: "Not started · due ${dueWords}"`, (await ready('Camera 2 · Comfort').locator('[data-online-ready-line]').innerText()) === `Not started · due ${dueWords}`);
    check('David isn’t listed: no checklist is his', (await samuel.locator('[data-online-ready^="Stream"]').count()) === 0);
    await ready('Camera 2 · Comfort').locator('[data-online-tick-for="Comfort"]').click();
    const forComfort = samuel.locator('[data-online-who-is-ready] [data-online-my-checklist="Camera before the service"]');
    await forComfort.locator('[data-online-checklist-done]').click();
    await until(() => sql(`select count(*) from public.checklist_marks m join public.members x on x.id = m.member_id where x.name = 'Comfort'`) === '1');
    check(
      'Samuel ticks for Comfort, who has no phone',
      sql(`select (b.name = 'Samuel')::text from public.checklist_marks m join public.members x on x.id = m.member_id join public.members b on b.id = m.marked_by where x.name = 'Comfort'`) === 'true',
    );
    await until(async () => /1 of 4/.test(await ready('Camera 2 · Comfort').innerText()));
    check('…and Who is ready says 1 of 4', /1 of 4/.test(await ready('Camera 2 · Comfort').innerText()));
    await readable(samuel, 'Who is ready');
    await samuel.screenshot({ path: path.join(OUT, 'online-checklists-ready.png') });

    // ---- A group's checklist
    await go(daniel, '#/online/groups');
    await daniel.waitForSelector('[data-online-make-group]', { timeout: 20000 });
    await daniel.locator('[data-online-make-group]').click();
    await daniel.locator('[data-online-group-name]').fill('Ministers');
    await daniel.locator('[data-online-group-make]').click();
    await daniel.waitForSelector('[data-online-group-person="David"]', { timeout: 15000 });
    await daniel.locator('[data-online-group-person="David"]').click();
    await daniel.waitForSelector('[data-online-group-edit] [data-online-checklist-new]', { timeout: 15000 });
    await daniel.locator('[data-online-group-edit] [data-online-checklist-new]').click();
    await daniel.locator('[data-online-checklist-name]').fill('Ministers before the service');
    await daniel.locator('[data-online-checklist-step="0"] input').fill('Robes ready');
    await daniel.locator('[data-online-checklist-save]').click();
    await daniel.waitForSelector('[data-online-checklist="Ministers before the service"]', { timeout: 15000 });
    check('Pastor Daniel gives the group a checklist', /For: Ministers · every service/.test(await daniel.locator('[data-online-checklist="Ministers before the service"]').innerText()));
    await david.reload();
    await david.waitForSelector('[data-online-my-checklist="Ministers before the service"]', { timeout: 20000 });
    await david.locator('[data-online-my-checklist="Ministers before the service"] [data-online-checklist-done]').click();
    await david.waitForSelector('[data-online-my-checklist="Ministers before the service"] [data-online-checklist-all-done]', { timeout: 15000 });
    check('David, serving and in the group, ticks it', /All done/.test(await david.locator('[data-online-my-checklist="Ministers before the service"]').innerText()));
    check(
      'Kemi isn’t in the group: not hers',
      (await (async () => (
        await kemi.reload(),
        await kemi.waitForSelector('[data-online-my-checklist]', { timeout: 15000 }),
        kemi.locator('[data-online-my-checklist="Ministers before the service"]').count()
      ))()) === 0,
    );

    check('no errors on any page', errors.length === 0, errors.join(' | '));
  } finally {
    await browser.close().catch(() => {});
    await stack.stop();
  }
  done();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
