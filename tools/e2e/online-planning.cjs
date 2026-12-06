// Voice Verses Online, part 3b: planning a month (approved mock-up docs/design/serving-teams.html
// screen 7; D56), in browsers against a local copy of Supabase (tools/e2e/online-stack.cjs) with a
// stand-in for the church's email service. Samuel leads Media and sets the plan day (the 20th).
// Planning a month shows "0 of 6 have checked"; he asks everyone, and those with email get "Check
// <month>". Kofi opens the email's button, adds an away day and says he's checked; Lara isn't away;
// Sister Ruth sets her household (apart from Kofi); David rests from serving; Samuel adds for Mama
// Comfort (no phone), reminds the rest, sees households and resting, and Fill the open places
// keeps them. Kofi adds his serving days to his calendar: the link gives a calendar file, and a new
// link stops the old one. Every word readable; no sideways scrolling on a phone.
//   xvfb-run -a -s "-screen 0 3840x1600x24" node tools/e2e/online-planning.cjs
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
  check(`${label}: every word readable`, fails.length === 0, fails.map((f) => `${f.ratio.toFixed(2)} "${f.text}"`).slice(0, 5).join(' | '));
};
const noSideways = async (page, label) => check(`${label}: no sideways scrolling`, await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
const pad = (n) => String(n).padStart(2, '0');
const dayOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

(async () => {
  const web = path.join(OUT, 'online-web');
  if (!process.env.KEEP_WEB || !fs.existsSync(path.join(web, 'index.html'))) {
    fs.rmSync(web, { recursive: true, force: true });
    execFileSync('npx', ['vite', 'build', '--outDir', web, '--emptyOutDir', '--logLevel', 'error'], { cwd: ROOT, env: { ...process.env, VITE_BASE_PATH: '/app/', ELECTRON_BUILD: '' }, stdio: 'inherit' });
  }
  const stack = await onlineStack.start({ staticDir: web });
  const config = { url: stack.url, anonKey: stack.anonKey };
  const browser = await chromium.launch();
  const errors = [];
  const open = async (name, size) => {
    const ctx = await browser.newContext({ viewport: size, deviceScaleFactor: 1, isMobile: size.width < 500, hasTouch: size.width < 500, serviceWorkers: 'block' });
    await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: stack.site.replace(/\/app\/?$/, '') });
    await ctx.addInitScript((c) => localStorage.setItem('voice-verses-online-config', JSON.stringify(c)), config);
    const page = await ctx.newPage();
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
      const m = stack.mailsTo(email).filter((x) => x.service && x.at >= after && subjectRe.test(x.subject)).pop();
      if (m) return m;
      await new Promise((r) => setTimeout(r, 150));
    }
    return null;
  };
  const until = async (fn, tries = 40) => {
    for (let i = 0; i < tries; i++) {
      if (fn()) return true;
      await new Promise((r) => setTimeout(r, 150));
    }
    return fn();
  };

  try {
    // ---- The church, set up in the database: Pastor Daniel, Samuel (leads Media), Kofi, Lara and
    // David on Camera 1, Sister Ruth on Presentation, Mama Comfort (no phone) on Camera 1.
    const daniel = await open('Daniel', { width: 1440, height: 900 });
    await signIn(daniel, 'daniel@gracechapel.example');
    await daniel.waitForSelector('[data-online-church-name]', { timeout: 20000 });
    await daniel.locator('[data-online-church-name]').fill('Grace Chapel');
    await daniel.locator('[data-online-your-name]').fill('Pastor Daniel');
    await daniel.locator('[data-online-put-online]').click();
    await daniel.waitForSelector('[data-online-home]', { timeout: 20000 });
    const samuel = await open('Samuel', { width: 1440, height: 1000 });
    const kofi = await open('Kofi', { width: 390, height: 844 });
    const lara = await open('Lara', { width: 390, height: 844 });
    const ruth = await open('Ruth', { width: 390, height: 844 });
    const david = await open('David', { width: 390, height: 844 });
    const accounts = [
      [samuel, 'samuel@example.org'],
      [kofi, 'kofi@example.org'],
      [lara, 'lara@example.org'],
      [ruth, 'ruth@example.org'],
      [david, 'david@example.org'],
    ];
    for (const [page, email] of accounts) {
      await signIn(page, email);
      await page.waitForSelector('[data-online-church-name], [data-online-home]', { timeout: 20000 });
    }
    sql(`insert into public.members (church_id, name, status, user_id)
         select c.id, x.name, 'joined', u.id from public.churches c, (values ('Samuel', 'samuel@example.org'), ('Kofi', 'kofi@example.org'), ('Lara', 'lara@example.org'), ('Sister Ruth', 'ruth@example.org'), ('David', 'david@example.org')) x(name, email) join auth.users u on u.email = x.email`);
    sql(`insert into public.member_contacts (member_id, email) select m.id, u.email from public.members m join auth.users u on u.id = m.user_id where m.name in ('Samuel', 'Kofi', 'Lara', 'Sister Ruth', 'David')`);
    sql(`insert into public.members (church_id, name, status, invited_by, answered_by) select c.id, 'Mama Comfort', 'added', m.id, m.id from public.churches c join public.members m on m.name = 'Pastor Daniel'`);
    sql(`insert into public.teams (church_id, name, plan_day) select id, 'Media', null from public.churches`);
    ['Presentation', 'Camera 1', 'Sound'].forEach((p, i) => sql(`insert into public.positions (team_id, name, sort) select id, '${p}', ${i} from public.teams`));
    for (const [who, leader, holds] of [['Samuel', true, 'Sound'], ['Kofi', false, 'Camera 1'], ['Lara', false, 'Camera 1'], ['David', false, 'Camera 1'], ['Sister Ruth', false, 'Presentation'], ['Mama Comfort', false, 'Camera 1']]) {
      sql(`insert into public.team_members (team_id, member_id, is_leader) select t.id, m.id, ${leader} from public.teams t, public.members m where m.name = '${who}'`);
      sql(`insert into public.member_positions (team_id, member_id, position_id) select t.id, m.id, p.id from public.teams t join public.positions p on p.team_id = t.id, public.members m where p.name = '${holds}' and m.name = '${who}'`);
    }
    // The month being planned with a plan day of the 20th, and two Sundays in it
    const now = new Date();
    const plan = new Date(now.getFullYear(), now.getMonth() + (now.getDate() <= 20 ? 1 : 2), 1);
    const month = dayOf(plan).slice(0, 7);
    const name = MONTHS[plan.getMonth()];
    const heading = plan.getFullYear() === now.getFullYear() ? name : `${name} ${plan.getFullYear()}`;
    const sun1 = new Date(plan.getFullYear(), plan.getMonth(), 8, 9, 0, 0);
    while (sun1.getDay() !== 0) sun1.setDate(sun1.getDate() + 1);
    const sun2 = new Date(sun1);
    sun2.setDate(sun2.getDate() + 7);
    for (const d of [sun1, sun2]) sql(`insert into public.events (church_id, title, kind, starts_at) select id, 'Sunday Celebration', 'Sunday service', '${d.toISOString()}' from public.churches`);
    const media = sql("select id from public.teams where name = 'Media'");
    const place = (who, pos, d, status) =>
      sql(`insert into public.assignments (event_id, team_id, position_id, member_id, status) select e.id, t.id, p.id, m.id, '${status}' from public.events e, public.teams t join public.positions p on p.team_id = t.id, public.members m where e.starts_at = '${d.toISOString()}' and p.name = '${pos}' and m.name = '${who}' returning id`);
    place('Kofi', 'Camera 1', sun1, 'yes');
    place('Sister Ruth', 'Presentation', sun2, 'yes');
    for (const [page] of accounts) {
      await page.reload();
      await page.waitForSelector('[data-online-home]', { timeout: 20000 });
    }

    // ---- Samuel sets the plan day: the 20th
    await go(samuel, `#/online/teams/${media}?show=people`);
    await samuel.waitForSelector('[data-online-rule-plan-day]', { timeout: 15000 });
    await samuel.locator('[data-online-rule-plan-day]').selectOption('20');
    await samuel.locator('[data-online-rules-save]').click();
    await toast(samuel, /rules are saved/);
    check('the plan day is kept: the 20th', sql(`select plan_day from public.teams where id = '${media}'`) === '20');
    check('nobody’s phone asks before the asking day or the leader asks', (await (async () => {
      await go(lara, '#/online');
      await lara.waitForSelector('[data-online-home] .on-big, [data-online-home] .on-card', { timeout: 15000 });
      return now.getDate() >= 13 && now.getDate() <= 20 ? true : (await lara.locator('[data-online-check-card]').count()) === 0;
    })()));

    // ---- Planning a month: 0 of 6 have checked; Samuel asks everyone
    await samuel.reload();
    await samuel.waitForSelector('[data-online-show="planning"]', { timeout: 15000 });
    await samuel.locator('[data-online-show="planning"]').click();
    await samuel.waitForSelector('[data-online-checked-title]', { timeout: 15000 });
    check(`"Planning ${heading}"`, (await samuel.locator('[data-online-plan-month]').innerText()) === `Planning ${heading}`);
    check('"You plan each month on the 20th."', /^You plan each month on the 20th\./.test(await samuel.locator('[data-online-plan-header]').innerText()));
    check(`"0 of 6 have checked ${name}"`, (await samuel.locator('[data-online-checked-title]').innerText()) === `0 of 6 have checked ${name}`);
    check('Mama Comfort has no phone: "you add their away days"', /Mama Comfort has no phone: you add their away days/.test(await samuel.locator('[data-online-checked-detail]').innerText()));
    await readable(samuel, 'Planning a month');
    let t = Date.now();
    await samuel.locator('[data-online-ask-check]').click();
    const asked = await toast(samuel, /asked to check/);
    check('asked: in the app, and emailed to 4 people', /Everyone is asked to check/.test(asked) && /emailed to 4 people/.test(asked), asked);
    const mail = await mailTo('kofi@example.org', new RegExp(`Media: check your away days for ${name}`), t);
    check(`Kofi’s email: "Are you away any day in ${name}?", Samuel plans it on the 20th`, !!mail && new RegExp(`Are you away any day in ${name}\\?`).test(mail.text) && new RegExp(`Samuel plans ${name} on the 20th`).test(mail.text), mail && mail.text.slice(0, 300));
    check('nobody without email, and not Samuel himself', !stack.mailsTo('samuel@example.org').some((m) => m.service && m.at >= t));
    check('the header says when everyone was asked', /Everyone was asked on/.test(await samuel.locator('[data-online-plan-header]').innerText()));

    // ---- Kofi opens the email's button, adds an away day, and says he's checked
    const button = mail.text.match(new RegExp(`Check ${name}: (\\S+)`))[1];
    await kofi.goto(button);
    await kofi.waitForSelector(`[data-online-checking="${month}"]`, { timeout: 15000 });
    check('the button opens his away days at that month', /#\/online\/away\?check=/.test(await kofi.evaluate(() => location.hash)));
    await kofi.locator('[data-online-add-away]').click();
    check('a new away day starts in that month', (await kofi.locator('[data-online-away-from]').inputValue()) === `${month}-01`);
    await kofi.locator('[data-online-away-save]').click();
    await toast(kofi, /Saved/);
    await kofi.locator('[data-online-check-month]').click();
    await kofi.waitForSelector('[data-online-uncheck-month]', { timeout: 10000 });
    check(`Kofi has checked ${name}`, sql(`select count(*) from public.month_checks c join public.members m on m.id = c.member_id where m.name = 'Kofi' and c.month = '${month}-01'`) === '1');
    await readable(kofi, 'Away days, checking a month');
    await noSideways(kofi, 'Away days, checking a month');

    // ---- Lara: her phone asks; she isn't away
    await go(lara, '#/online');
    await lara.waitForSelector(`[data-online-check-card="${month}"]`, { timeout: 15000 });
    check(`Lara’s phone: "Are you away any day in ${heading}?"`, (await lara.locator(`[data-online-check-card="${month}"] .on-big`).innerText()) === `Are you away any day in ${heading}?`);
    await readable(lara, 'Serving, asked to check');
    await noSideways(lara, 'Serving, asked to check');
    await lara.locator('[data-online-check-none]').click();
    await toast(lara, /checked/);
    await lara.waitForSelector(`[data-online-check-card="${month}"]`, { state: 'detached', timeout: 10000 });
    check('Lara isn’t away: checked, and the card goes', sql(`select count(*) from public.month_checks c join public.members m on m.id = c.member_id where m.name = 'Lara'`) === '1');

    // ---- Sister Ruth: her household, apart from Kofi
    await go(ruth, '#/online/me');
    await ruth.waitForSelector('[data-online-household-add]:not([disabled])', { timeout: 15000 });
    await ruth.locator('[data-online-household-add]').click();
    const kofiId = sql("select id from public.members where name = 'Kofi'");
    await ruth.locator('[data-online-household-who]').selectOption(kofiId);
    await ruth.locator('[data-online-household-save]').click();
    await ruth.waitForSelector('[data-online-household-row="Kofi"]', { timeout: 10000 });
    check('Ruth and Kofi: a household, not at the same service', sql('select together from public.households') === 'f' && /Not at the same service/.test(await ruth.locator('[data-online-household-row="Kofi"]').innerText()));
    await readable(ruth, 'Me, household');
    await noSideways(ruth, 'Me, household');

    // ---- David rests from serving until the month after
    const rest = dayOf(new Date(plan.getFullYear(), plan.getMonth() + 1, 1));
    await go(david, '#/online/away');
    await david.waitForSelector('[data-online-rest-until]', { timeout: 15000 });
    await david.locator('[data-online-rest-until]').fill(rest);
    await david.locator('[data-online-rest]').click();
    await david.waitForSelector('[data-online-resting-words]', { timeout: 10000 });
    check(`David: "Resting from serving until 1 ${MONTHS[(plan.getMonth() + 1) % 12]}"`, (await david.locator('[data-online-resting-words]').innerText()) === `Resting from serving until 1 ${MONTHS[(plan.getMonth() + 1) % 12]}`);
    check('…kept', sql("select resting_until from public.members where name = 'David'") === rest);
    await readable(david, 'Away days, resting');

    // ---- Samuel: 2 of 6; adds for Mama Comfort; reminds the rest; sees households and resting
    await samuel.reload();
    await samuel.waitForSelector('[data-online-checked-title]', { timeout: 15000 });
    check(`"2 of 6 have checked ${name}"`, (await samuel.locator('[data-online-checked-title]').innerText()) === `2 of 6 have checked ${name}`);
    check('"Remind David and Sister Ruth"', (await samuel.locator('[data-online-remind-check]').innerText()) === 'Remind David and Sister Ruth');
    const notes = await samuel.locator('[data-online-plan-notes]').innerText();
    check('the household is noted: "Sister Ruth and Kofi … Household"', /Sister Ruth and Kofi/.test(notes) && /Not at the same service/.test(notes) && /Household/.test(notes), notes);
    check('David resting is noted, his choice', /David\s*Resting from serving until/.test(notes) && /their choice/.test(notes), notes);
    await samuel.locator('[data-online-add-for="Mama Comfort"]').click();
    await samuel.waitForSelector(`[data-online-checking="${month}"]`, { timeout: 15000 });
    check('Add for Mama Comfort opens her away days, at that month', /When Mama Comfort can serve/.test(await samuel.locator('[data-online-away] h1').innerText()));
    await samuel.locator('[data-online-check-month]').click();
    await samuel.waitForSelector('[data-online-uncheck-month]', { timeout: 10000 });
    check('Samuel checks for Mama Comfort', sql(`select m2.name from public.month_checks c join public.members m on m.id = c.member_id join public.members m2 on m2.id = c.checked_by where m.name = 'Mama Comfort'`) === 'Samuel');
    await go(samuel, `#/online/teams/${media}?show=planning`);
    await samuel.waitForSelector('[data-online-remind-check]', { timeout: 15000 });
    check(`"3 of 6 have checked ${name}"`, (await samuel.locator('[data-online-checked-title]').innerText()) === `3 of 6 have checked ${name}`);
    t = Date.now();
    await samuel.locator('[data-online-remind-check]').click();
    const reminded = await toast(samuel, /reminded/);
    check('the reminder: David and Sister Ruth', /David and Sister Ruth are reminded/.test(reminded) && /emailed to 2 people/.test(reminded), reminded);
    check('…by email, as a reminder', !!(await mailTo('david@example.org', new RegExp(`Reminder: Media: check your away days for ${name}`), t)) && !stack.mailsTo('kofi@example.org').some((m) => m.service && m.at >= t));
    check('the header says when they were reminded', /and reminded on/.test(await samuel.locator('[data-online-plan-header]').innerText()));
    await readable(samuel, 'Planning a month, with notes');

    // ---- Fill the open places keeps them: David resting never; Kofi apart from Ruth at Sunday 2
    await samuel.locator('[data-online-plan-open]').click();
    await samuel.waitForSelector(`[data-online-cell="Camera 1|${dayOf(sun2)}"]`, { timeout: 15000 });
    await samuel.locator(`[data-online-cell="Camera 1|${dayOf(sun2)}"]`).click();
    await samuel.waitForSelector('[data-online-picker]');
    const davidRow = await samuel.locator('[data-online-pick="David"]').innerText();
    check('David: "Resting until 1 …", can’t be asked', /Resting until 1 /.test(davidRow) && /Can’t be asked/.test(davidRow), davidRow);
    check('Kofi: "Apart from their household: Sister Ruth serves then"', /Apart from their household: Sister Ruth serves then/.test(await samuel.locator('[data-online-pick="Kofi"]').innerText()));
    await samuel.locator('[data-online-picker] button:has-text("Done")').click();
    await samuel.locator('[data-online-fill]').click();
    await toast(samuel, /filled|Nobody more/);
    const filled = sql(`select string_agg(m.name || '@' || to_char(e.starts_at at time zone 'UTC', 'YYYY-MM-DD'), ',' order by e.starts_at) from public.assignments a join public.members m on m.id = a.member_id join public.events e on e.id = a.event_id join public.positions p on p.id = a.position_id where p.name = 'Camera 1' and a.status = 'draft'`);
    check('Fill the open places: never David, never Kofi beside Ruth', !/David/.test(filled) && !filled.includes(`Kofi@${dayOf(sun2)}`), filled);

    // ---- Kofi's calendar link
    await go(kofi, '#/online/me');
    await kofi.waitForSelector('[data-online-calendar-copy]', { timeout: 15000 });
    await kofi.locator('[data-online-calendar-copy]').click();
    await kofi.waitForSelector('[data-online-calendar-url]', { timeout: 10000 });
    const link = await kofi.locator('[data-online-calendar-url]').innerText();
    check('a private link to his calendar', /\/functions\/v1\/calendar\?t=[0-9a-f]{64}$/.test(link), link);
    const ics = await (await fetch(link)).text();
    check('the link gives a calendar with Camera 1 on Sunday, confirmed', /BEGIN:VCALENDAR/.test(ics) && /SUMMARY:Camera 1 · Sunday Celebration/.test(ics) && /STATUS:CONFIRMED/.test(ics), ics.slice(0, 300));
    check('…in the church’s name, with nobody else’s places', /X-WR-CALNAME:Serving at Grace Chapel/.test(ics) && !/Presentation/.test(ics));
    await readable(kofi, 'Me, calendar');
    await noSideways(kofi, 'Me, calendar');
    await kofi.locator('[data-online-calendar-new]').click();
    await kofi.locator('[data-online-calendar-new-yes]').click();
    await toast(kofi, /new link/);
    const fresh = await kofi.locator('[data-online-calendar-url]').innerText();
    check('a new link works, and the old one stops', fresh !== link && (await fetch(fresh)).status === 200 && (await fetch(link)).status === 404);
    check('a made-up link is refused', (await fetch(link.replace(/t=.*/, `t=${'0'.repeat(64)}`))).status === 404);

    // ---- What volunteers can't do
    await go(kofi, `#/online/teams/${media}`);
    await kofi.waitForSelector('[data-online-team-title]', { timeout: 15000 });
    check('a volunteer has no Planning a month', (await kofi.locator('[data-online-show="planning"]').count()) === 0);
    check('the emails were all sent through the church’s email service', await until(() => stack.mails().filter((m) => m.service).length >= 6));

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
