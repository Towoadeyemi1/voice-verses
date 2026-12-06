// Voice Verses Online, part 2 (approved mock-up docs/design/serving-teams.html screens 1, 2, 3 and 6;
// D54), in browsers against a local copy of Supabase (tools/e2e/online-stack.cjs). Pastor Daniel (super
// admin) adds the Media team from a starter, its people and positions, and makes Samuel its leader.
// Kofi adds his away days on his phone (a Sunday, and Wednesday evenings). Samuel fills the open places
// for next month (never Kofi on his away Sunday or his Wednesday evening) and sends; nobody sees
// anything before Send. Kofi answers I'll be there and I can't; Samuel sees both; Kofi adds an away
// day over a place he said yes to and is told. Mama Comfort's away days are added by her leader. Every
// word readable; no sideways scrolling on a phone. ~3 minutes (the Docker images start first).
//   xvfb-run -a -s "-screen 0 3840x1600x24" node tools/e2e/online-teams.cjs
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
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const short = (d) => `${DAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}`;

(async () => {
  const web = path.join(OUT, 'online-web');
  fs.rmSync(web, { recursive: true, force: true });
  execFileSync('npx', ['vite', 'build', '--outDir', web, '--emptyOutDir', '--logLevel', 'error'], { cwd: ROOT, env: { ...process.env, VITE_BASE_PATH: '/app/', ELECTRON_BUILD: '' }, stdio: 'inherit' });

  const stack = await onlineStack.start({ staticDir: web });
  const config = { url: stack.url, anonKey: stack.anonKey };
  const browser = await chromium.launch();
  const errors = [];
  const open = async (name, size) => {
    const ctx = await browser.newContext({ viewport: size, deviceScaleFactor: 1, isMobile: size.width < 500, hasTouch: size.width < 500, serviceWorkers: 'block' });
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
    await page.evaluate((r) => (location.hash = r), '#/online/me');
    await page.waitForTimeout(150);
    await page.evaluate((r) => (location.hash = r), route);
  };
  const sql = (q) => stack.psql(q).trim();

  try {
    // Next month's services: three Sundays at 9:00 and a Wednesday Bible study at 19:00
    const now = new Date();
    const first = new Date(now.getFullYear(), now.getMonth() + 1, 1);
    const month = `${first.getFullYear()}-${pad(first.getMonth() + 1)}`;
    const sundays = [];
    for (let d = new Date(first); sundays.length < 3; d.setDate(d.getDate() + 1)) if (d.getDay() === 0) sundays.push(new Date(d.getFullYear(), d.getMonth(), d.getDate(), 9, 0));
    const wed = new Date(sundays[0]);
    wed.setDate(wed.getDate() + 3);
    wed.setHours(19, 0);

    // Pastor Daniel puts Grace Chapel online
    const daniel = await open('Daniel', { width: 1440, height: 1000 });
    await signIn(daniel, 'daniel@gracechapel.example');
    await daniel.waitForSelector('[data-online-church-name]', { timeout: 20000 });
    await daniel.locator('[data-online-church-name]').fill('Grace Chapel');
    await daniel.locator('[data-online-your-name]').fill('Pastor Daniel');
    await daniel.locator('[data-online-put-online]').click();
    await daniel.waitForSelector('[data-online-home]', { timeout: 20000 });
    check('Home is now Serving, with Away days and Teams beside it', /Serving[\s\S]*Away days[\s\S]*Teams[\s\S]*People[\s\S]*Me/.test(await daniel.locator('.on-tabs').innerText()));

    // Samuel, Kofi and Lara sign in; they are in the church (joining is part 1's test)
    const samuel = await open('Samuel', { width: 1440, height: 1000 });
    const kofi = await open('Kofi', { width: 390, height: 844 });
    const lara = await open('Lara', { width: 390, height: 844 });
    for (const [page, email] of [
      [samuel, 'samuel@example.org'],
      [kofi, 'kofi@example.org'],
      [lara, 'lara@example.org'],
    ]) {
      await signIn(page, email);
      await page.waitForSelector('[data-online-church-name]', { timeout: 20000 });
    }
    sql(`insert into public.members (church_id, name, status, user_id)
         select c.id, x.name, 'joined', u.id from public.churches c, (values ('Samuel', 'samuel@example.org'), ('Kofi', 'kofi@example.org'), ('Lara', 'lara@example.org')) x(name, email)
         join auth.users u on u.email = x.email`);
    sql(`insert into public.members (church_id, name, status, invited_by, answered_by)
         select c.id, 'Mama Comfort', 'added', m.id, m.id from public.churches c join public.members m on m.name = 'Pastor Daniel'`);
    const ev = (title, kind, d, id) =>
      sql(`insert into public.events (church_id, title, kind, starts_at, booth_service_id) select id, '${title}', '${kind}', '${d.toISOString()}', '${id}' from public.churches`);
    sundays.forEach((d, i) => ev('Sunday Celebration', 'Sunday service', d, `svc-${i}`));
    ev('Bible study', 'Midweek', wed, 'svc-wed');

    // Teams: none yet, then Media from a starter
    await go(daniel, '#/online/teams');
    await daniel.waitForSelector('[data-state-empty]', { timeout: 15000 });
    check('no teams yet: said, with Add a team', /No teams yet[\s\S]*Add your first team/.test(await daniel.locator('[data-state-empty]').innerText()));
    await daniel.locator('[data-online-add-team]').click();
    await daniel.locator('[data-online-starter="Media"]').click();
    check('a starter fills the name and its positions', (await daniel.locator('[data-online-team-name]').inputValue()) === 'Media' && /Positions: Presentation, Stream, Camera 1, Sound/.test(await daniel.locator('[data-online-new-team]').innerText()));
    await readable(daniel, 'Add a team');
    await daniel.locator('[data-online-team-add]').click();
    await daniel.waitForSelector('[data-online-team="Media"]', { timeout: 15000 });
    check('Media is a team, with its positions', /Media[\s\S]*Presentation, Stream, Camera 1, Sound/.test(await daniel.locator('[data-online-team="Media"]').innerText()));
    await daniel.locator('[data-online-team="Media"]').click();
    await daniel.waitForSelector('[data-online-team-title]', { timeout: 15000 });
    await daniel.locator('[data-online-show="people"]').click();
    for (const who of ['Samuel', 'Kofi', 'Lara', 'Mama Comfort']) {
      await daniel.waitForSelector('[data-online-add-to-team-who]', { timeout: 15000 });
      const value = await daniel.locator('[data-online-add-to-team-who] option', { hasText: who }).getAttribute('value');
      await daniel.locator('[data-online-add-to-team-who]').selectOption(value);
      await daniel.locator('[data-online-add-to-team]').click();
      await daniel.waitForSelector(`[data-online-team-person="${who}"]`, { timeout: 15000 });
    }
    check('people are added to Media from the church', (await daniel.locator('[data-online-team-person]').count()) === 4);
    const hold = async (page, who, pos) => {
      await page.locator(`[data-online-holds="${who}|${pos}"]`).click();
      await page.waitForSelector(`[data-online-holds="${who}|${pos}"][aria-pressed="true"]`, { timeout: 10000 });
    };
    await hold(daniel, 'Kofi', 'Camera 1');
    await hold(daniel, 'Lara', 'Camera 1');
    await hold(daniel, 'Samuel', 'Stream');
    await hold(daniel, 'Samuel', 'Sound');
    await hold(daniel, 'Mama Comfort', 'Presentation');
    await daniel.locator('[data-online-leader="Samuel"]').click();
    await daniel.waitForSelector('[data-online-leader="Samuel"]:has-text("Not a leader")', { timeout: 10000 });
    check('Samuel leads Media', /Samuel[\s\S]*Leader · Stream, Sound/.test(await daniel.locator('[data-online-team-person="Samuel"]').innerText()));
    check('positions shown per person', /Kofi[\s\S]*Camera 1/.test(await daniel.locator('[data-online-team-person="Kofi"]').innerText()));
    await readable(daniel, 'Media: people and positions');
    await daniel.screenshot({ path: `${OUT}/online-teams-1-people.png`, fullPage: true });

    // Kofi, on his phone: the away Sunday (the 2nd), and Wednesday evenings
    await kofi.reload();
    await kofi.waitForSelector('[data-online-home]', { timeout: 20000 });
    check('Kofi’s phone: nothing to answer yet', /Nothing to answer/.test(await kofi.locator('[data-online-home]').innerText()));
    await kofi.locator('[data-online-open-away]').click();
    await kofi.waitForSelector('[data-online-away]', { timeout: 15000 });
    check('When I can serve: a calendar', (await kofi.locator('[data-online-calendar] [data-online-day]').count()) >= 28);
    await kofi.locator('[data-online-add-away]').click();
    await kofi.locator('[data-online-away-from]').fill(dayOf(sundays[1]));
    await kofi.locator('[data-online-away-to]').fill(dayOf(sundays[1]));
    await kofi.locator('[data-online-away-why]').fill('Family visit');
    check('a reason is the person’s own unless shared', /Leaders see “Away”, not why/.test(await kofi.locator('[data-online-away-form]').innerText()));
    await readable(kofi, 'Phone: add away days');
    await noSideways(kofi, 'Phone: add away days');
    await kofi.screenshot({ path: `${OUT}/online-teams-2-away-form.png`, fullPage: true });
    await kofi.locator('[data-online-away-save]').click();
    await kofi.waitForSelector(`[data-online-away-row="${sundays[1].getDate()} ${MONTHS[sundays[1].getMonth()]}"]`, { timeout: 15000 });
    await kofi.locator('[data-online-add-away]').click();
    await kofi.locator('[data-online-away-kind="repeats"]').click();
    await kofi.locator('[data-online-away-from]').fill(dayOf(wed));
    await kofi.locator('[data-online-away-repeat="weekly"]').check();
    await kofi.locator('[data-online-away-repeat-part="evening"]').click();
    check('repeats offered in words from the day chosen', /The (first|second) Wednesday of every month[\s\S]*Every other Wednesday[\s\S]*Every Wednesday/.test(await kofi.locator('[data-online-away-form]').innerText()));
    await kofi.locator('[data-online-away-save]').click();
    await kofi.waitForSelector('[data-online-away-row="Wednesday evenings"]', { timeout: 15000 });
    check('his away days, in words: only he sees why', /Family visit · only you see why/.test(await kofi.locator('[data-online-away-list]').innerText()));
    // The calendar for next month
    await kofi.locator('[aria-label="The month after"]').click();
    check('the calendar marks the away Sunday and the Wednesday evening', (await kofi.locator(`[data-online-day="${dayOf(sundays[1])}"]`).getAttribute('data-online-day-mark')) === 'all_day' && (await kofi.locator(`[data-online-day="${dayOf(wed)}"]`).getAttribute('data-online-day-mark')) === 'evening');
    await readable(kofi, 'Phone: when I can serve');
    await noSideways(kofi, 'Phone: when I can serve');
    await kofi.screenshot({ path: `${OUT}/online-teams-3-away.png`, fullPage: true });
    await kofi.locator('[data-online-my-most]').selectOption('2');
    await kofi.waitForTimeout(600);
    check('Kofi chooses the most he’ll serve', sql("select most_a_month from public.members where name = 'Kofi'") === '2');

    // Samuel plans next month
    await samuel.reload();
    await samuel.waitForSelector('[data-online-open-teams]', { timeout: 20000 });
    await samuel.locator('[data-online-open-teams]').click();
    await samuel.locator('[data-online-team="Media"]').click();
    await samuel.waitForSelector('[data-online-team-title]', { timeout: 15000 });
    await go(samuel, `#/online/teams/${sql("select id from public.teams where name = 'Media'")}?month=${month}`);
    await samuel.waitForSelector('[data-online-schedule]', { timeout: 15000 });
    check('who serves when: every service of the month as a column', (await samuel.locator('[data-online-schedule] thead th').count()) === 5);
    check('every place open before planning', (await samuel.locator('[data-online-schedule] .on-cell.open').count()) === 16);
    await samuel.locator('[data-online-fill]').click();
    await samuel.waitForSelector('[data-online-send-requests]:not([disabled])', { timeout: 15000 });
    const cell = async (page, pos, d) => (await page.locator(`[data-online-cell="${pos}|${dayOf(d)}"]`).first().innerText()).replace(/\s+/g, ' ');
    check('Fill: Kofi isn’t offered on his away Sunday', !/Kofi/.test(await cell(samuel, 'Camera 1', sundays[1])), await cell(samuel, 'Camera 1', sundays[1]));
    check('…nor on Wednesday evening', !/Kofi/.test(await cell(samuel, 'Camera 1', wed)), await cell(samuel, 'Camera 1', wed));
    check('…so Lara takes Camera 1 that Sunday, still to ask', /Lara To ask/.test(await cell(samuel, 'Camera 1', sundays[1])), await cell(samuel, 'Camera 1', sundays[1]));
    check('…and Kofi the first Sunday', /Kofi To ask/.test(await cell(samuel, 'Camera 1', sundays[0])), await cell(samuel, 'Camera 1', sundays[0]));
    check('…nobody in two positions at once (Samuel on Stream, so not Sound, the first Sunday)', /Samuel To ask/.test(await cell(samuel, 'Stream', sundays[0])) && /Open/.test(await cell(samuel, 'Sound', sundays[0])));
    check('…nobody past the team’s most (Samuel twice, then not on the 2nd Sunday)', /Open/.test(await cell(samuel, 'Stream', sundays[1])), await cell(samuel, 'Stream', sundays[1]));
    const sendLabel = await samuel.locator('[data-online-send-requests]').innerText();
    check('Send counts the requests', /^Send \d+ requests?$/.test(sendLabel), sendLabel);

    // Nobody is told before Send
    await go(kofi, '#/online');
    await kofi.waitForSelector('[data-online-home]', { timeout: 15000 });
    await kofi.waitForTimeout(800);
    check('before Send, Kofi sees nothing', /Nothing to answer/.test(await kofi.locator('[data-online-home]').innerText()) && (await kofi.locator('[data-online-ask-card]').count()) === 0);

    // Why someone can't be asked, in the place itself; not needed
    await samuel.locator(`[data-online-cell="Camera 1|${dayOf(sundays[1])}"]`).click();
    await samuel.waitForSelector('[data-online-picker]');
    check('choosing a place: Kofi is away, said in words, and can’t be asked', /Away[\s\S]*Can’t be asked/.test(await samuel.locator('[data-online-pick="Kofi"]').innerText()) && (await samuel.locator('[data-online-pick="Kofi"] button').isDisabled()));
    await readable(samuel, 'Who serves when, a place chosen');
    await samuel.screenshot({ path: `${OUT}/online-teams-4-schedule.png`, fullPage: true });
    await samuel.locator(`[data-online-cell="Sound|${dayOf(wed)}"]`).click();
    await samuel.locator('[data-online-not-needed]').click();
    await samuel.waitForFunction((sel) => /Not needed/.test(document.querySelector(sel)?.textContent ?? ''), `[data-online-cell="Sound|${dayOf(wed)}"]`, { timeout: 10000 });
    check('Sound isn’t needed at Bible study', true);

    const asked = Number(sendLabel.match(/\d+/)[0]);
    await samuel.locator('[data-online-send-requests]').click();
    await samuel.waitForSelector('[data-online-send-requests]:has-text("Nothing to send")', { timeout: 15000 });
    check('Send asks them all; nothing left to send', Number(sql("select count(*) from public.assignments where status = 'asked'")) === asked && sql("select count(distinct asked_by) from public.assignments where status = 'asked'") === '1');
    check('the places say Asked · no answer yet', /Kofi Asked · no answer yet/.test(await cell(samuel, 'Camera 1', sundays[0])));

    // Mama Comfort has no phone: her leader answers for her
    await samuel.locator(`[data-online-cell="Presentation|${dayOf(sundays[0])}"]`).click();
    await samuel.waitForSelector('[data-online-answer-for="Mama Comfort"]', { timeout: 10000 });
    check('a place for someone with no phone: the leader answers for them', /no phone: you answer for them/.test(await samuel.locator('[data-online-picker]').innerText()));
    await samuel.locator('[data-online-answer-for="Mama Comfort"]').click();
    await samuel.waitForFunction((sel) => /Mama Comfort ✓ Coming/.test((document.querySelector(sel)?.textContent ?? '').replace(/\s+/g, ' ')), `[data-online-cell="Presentation|${dayOf(sundays[0])}"]`, { timeout: 10000 }).catch(() => {});
    check('…Mama Comfort ✓ Coming', /Mama Comfort ✓ Coming/.test(await cell(samuel, 'Presentation', sundays[0])), await cell(samuel, 'Presentation', sundays[0]));

    // Kofi answers on his phone
    await kofi.reload();
    await kofi.waitForSelector('[data-online-ask-card]', { timeout: 20000 });
    const card = kofi.locator(`[data-online-ask-card="Camera 1|${dayOf(sundays[0])}"]`);
    check('Kofi’s phone: Samuel asks, Camera 1 on Sunday …', new RegExp(`Samuel asks[\\s\\S]*Camera 1 on Sunday ${sundays[0].getDate()}[\\s\\S]*Sunday Celebration · 9:00 · Media[\\s\\S]*I’ll be there[\\s\\S]*I can’t`).test(await card.innerText()));
    await readable(kofi, 'Phone: asked to serve');
    await noSideways(kofi, 'Phone: asked to serve');
    await kofi.screenshot({ path: `${OUT}/online-teams-5-asked.png`, fullPage: true });
    const kofiCards = await kofi.locator('[data-online-ask-card]').count();
    await card.locator('[data-online-coming]').click();
    await kofi.waitForSelector('[data-online-my-places]', { timeout: 15000 });
    check('I’ll be there: ✓ Coming', /✓ Coming/.test(await kofi.locator('[data-online-my-places]').innerText()));
    if (kofiCards > 1) {
      const other = kofi.locator('[data-online-ask-card]').first();
      await other.locator('[data-online-cant]').click();
      await other.locator('[data-online-cant-why]').fill('Working');
      await other.locator('[data-online-cant-send]').click();
      await kofi.waitForFunction(() => /You said you can’t: Working/.test(document.querySelector('[data-online-my-places]')?.textContent ?? ''), null, { timeout: 15000 });
      check('I can’t, with why', true);
    }

    // Samuel sees the answers
    await samuel.reload();
    await samuel.waitForSelector('[data-online-schedule]', { timeout: 15000 });
    check('Samuel sees ✓ Coming', /Kofi ✓ Coming/.test(await cell(samuel, 'Camera 1', sundays[0])), await cell(samuel, 'Camera 1', sundays[0]));
    if (kofiCards > 1) check('…and the place Kofi can’t make, open, with his name', (await samuel.locator('[data-online-schedule]').innerText()).includes('Open · Kofi can’t make it'));
    await readable(samuel, 'Who serves when, answered');

    // Kofi adds an away day over the Sunday he said yes to
    await go(kofi, '#/online/away');
    await kofi.waitForSelector('[data-online-add-away]', { timeout: 15000 });
    await kofi.locator('[data-online-add-away]').click();
    await kofi.locator('[data-online-away-from]').fill(dayOf(sundays[0]));
    await kofi.locator('[data-online-away-to]').fill(dayOf(sundays[0]));
    await kofi.waitForSelector('[data-online-away-clash]');
    check('away over a yes: he is told, and Save says he can’t that day', new RegExp(`You’re on Camera 1 on ${short(sundays[0])}`).test(await kofi.locator('[data-online-away-clash]').innerText()) && /Save, and say I can’t on/.test(await kofi.locator('[data-online-away-save]').innerText()));
    await kofi.evaluate(() => document.activeElement?.blur()); // the browser’s own highlight on a focused date part isn’t the page’s colours
    await readable(kofi, 'Phone: away over a place');
    await kofi.locator('[data-online-away-save]').click();
    await kofi.waitForTimeout(1200);
    check('…and the place opens for Samuel', sql(`select a.status from public.assignments a join public.events e on e.id = a.event_id join public.members m on m.id = a.member_id where m.name = 'Kofi' and e.booth_service_id = 'svc-0'`) === 'no');

    // Lara sees her team's sent schedule, read-only
    await lara.reload();
    await lara.waitForSelector('[data-online-home]', { timeout: 20000 });
    await lara.getByRole('link', { name: 'Teams', exact: true }).click();
    await lara.locator('[data-online-team="Media"]').click();
    await go(lara, `#/online/teams/${sql("select id from public.teams where name = 'Media'")}?month=${month}`);
    await lara.waitForSelector('[data-online-schedule]', { timeout: 15000 });
    check('a volunteer sees who serves, with nothing to change', (await lara.locator('[data-online-schedule] button').count()) === 0 && (await lara.locator('[data-online-fill]').count()) === 0);
    await readable(lara, 'Phone: the team’s schedule');
    await noSideways(lara, 'Phone: the team’s schedule');

    // Mama Comfort has no phone: Samuel adds her away days
    await go(samuel, `#/online/teams/${sql("select id from public.teams where name = 'Media'")}?show=people`);
    await samuel.waitForSelector('[data-online-away-for="Mama Comfort"]', { timeout: 15000 });
    await samuel.locator('[data-online-away-for="Mama Comfort"]').click();
    await samuel.waitForSelector('[data-online-away]', { timeout: 15000 });
    check('When Mama Comfort can serve: her leader adds them', /When Mama Comfort can serve[\s\S]*has no phone/.test(await samuel.locator('[data-online-away]').innerText()));
    await samuel.locator('[data-online-add-away]').click();
    await samuel.locator('[data-online-away-from]').fill(dayOf(sundays[2]));
    await samuel.locator('[data-online-away-to]').fill(dayOf(sundays[2]));
    await samuel.locator('[data-online-away-save]').click();
    await samuel.waitForSelector('[data-online-away-list]', { timeout: 15000 });
    check('her away day is saved', sql("select count(*) from public.away_days a join public.members m on m.id = a.member_id where m.name = 'Mama Comfort'") === '1');

    // The team's rules
    await go(samuel, `#/online/teams/${sql("select id from public.teams where name = 'Media'")}?show=people`);
    await samuel.waitForSelector('[data-online-rules]', { timeout: 15000 });
    await samuel.locator('[data-online-rule-most]').selectOption('1');
    await samuel.locator('[data-online-rules-save]').click();
    await samuel.waitForTimeout(800);
    check('the leader sets the team’s rules', sql("select most_a_month from public.teams where name = 'Media'") === '1');
    check('a leader can’t make leaders', (await samuel.locator('[data-online-leader]').count()) === 0);
    await readable(samuel, 'Media: rules');

    // The teams list, for the admin
    await go(daniel, '#/online/teams');
    await daniel.waitForSelector('[data-online-team="Media"]', { timeout: 15000 });
    check('Teams shows Media’s leader and people', /Leader: Samuel · 4 people/.test(await daniel.locator('[data-online-team="Media"]').innerText()));
    await readable(daniel, 'Serving teams');
    await daniel.screenshot({ path: `${OUT}/online-teams-6-teams.png` });

    check('no errors in the pages', errors.length === 0, errors.join(' | '));
  } catch (e) {
    console.error(e);
    console.log(stack.logs());
    check('ran to the end', false, String(e && e.message));
  } finally {
    await browser.close().catch(() => {});
    await stack.stop();
  }
  done();
})();
