// Voice Verses Online, part 3a (approved mock-up docs/design/serving-teams.html screens 2, 3 and 4;
// D55), in browsers against a local copy of Supabase (tools/e2e/online-stack.cjs) with a stand-in
// for the church's email service. Samuel leads Media. Sister Ruth chooses the app only. Samuel
// sends requests: Kofi is emailed and answers from the email's button; Ruth isn't emailed and is
// named. Samuel writes to everyone serving on Sunday with the run sheet and "Ask who is coming";
// Kofi reads it on his phone, says he's coming and replies; Samuel sees "1 of 2 read", "1 going",
// and reminds Ruth. Kofi asks for a swap; Lara is emailed, takes it on her phone; the schedule
// changes, Samuel and Kofi are told. Lara adds an away day over that Sunday and finds a swap;
// Samuel chooses Find someone now. Every word readable; no sideways scrolling on a phone.
//   xvfb-run -a -s "-screen 0 3840x1600x24" node tools/e2e/online-messages.cjs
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
const monthOf = (d) => dayOf(d).slice(0, 7);
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const short = (d) => `${DAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}`;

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

  try {
    // The church, set up in the database: Pastor Daniel, Samuel (leads Media), Kofi and Lara on
    // Camera 1, Sister Ruth on Presentation, Mama Comfort (no phone) on Camera 1. Two Sundays ahead.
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
    const accounts = [
      [samuel, 'samuel@example.org'],
      [kofi, 'kofi@example.org'],
      [lara, 'lara@example.org'],
      [ruth, 'ruth@example.org'],
    ];
    for (const [page, email] of accounts) {
      await signIn(page, email);
      await page.waitForSelector('[data-online-church-name], [data-online-home]', { timeout: 20000 });
    }
    sql(`insert into public.members (church_id, name, status, user_id)
         select c.id, x.name, 'joined', u.id from public.churches c, (values ('Samuel', 'samuel@example.org'), ('Kofi', 'kofi@example.org'), ('Lara', 'lara@example.org'), ('Sister Ruth', 'ruth@example.org')) x(name, email) join auth.users u on u.email = x.email`);
    sql(`insert into public.member_contacts (member_id, email) select m.id, u.email from public.members m join auth.users u on u.id = m.user_id where m.name in ('Samuel', 'Kofi', 'Lara', 'Sister Ruth')`);
    sql(`insert into public.members (church_id, name, status, invited_by, answered_by) select c.id, 'Mama Comfort', 'added', m.id, m.id from public.churches c join public.members m on m.name = 'Pastor Daniel'`);
    sql(`insert into public.teams (church_id, name) select id, 'Media' from public.churches`);
    ['Presentation', 'Camera 1', 'Sound'].forEach((p, i) => sql(`insert into public.positions (team_id, name, sort) select id, '${p}', ${i} from public.teams`));
    for (const [who, leader, holds] of [['Samuel', true, 'Sound'], ['Kofi', false, 'Camera 1'], ['Lara', false, 'Camera 1'], ['Sister Ruth', false, 'Presentation'], ['Mama Comfort', false, 'Camera 1']]) {
      sql(`insert into public.team_members (team_id, member_id, is_leader) select t.id, m.id, ${leader} from public.teams t, public.members m where m.name = '${who}'`);
      sql(`insert into public.member_positions (team_id, member_id, position_id) select t.id, m.id, p.id from public.teams t join public.positions p on p.team_id = t.id, public.members m where p.name = '${holds}' and m.name = '${who}'`);
    }
    const now = new Date();
    const sunA = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 9);
    while (sunA.getDay() !== 0) sunA.setDate(sunA.getDate() + 1);
    sunA.setHours(9, 0, 0, 0);
    const sunB = new Date(sunA);
    sunB.setDate(sunB.getDate() + 7);
    const parts = JSON.stringify([
      { name: 'Welcome', section: 'Opening', about: '', start: 0, minutes: 5 },
      { name: 'Praise and worship', section: 'Worship', about: 'Holy, Holy, Holy', start: 5, minutes: 25 },
      { name: 'Sermon', section: 'Word', about: '', start: 30, minutes: 40 },
    ]);
    sql(`insert into public.events (church_id, title, kind, starts_at, parts) select id, 'Sunday Celebration', 'Sunday service', '${sunA.toISOString()}', '${parts}' from public.churches`);
    sql(`insert into public.events (church_id, title, kind, starts_at) select id, 'Sunday Celebration', 'Sunday service', '${sunB.toISOString()}' from public.churches`);
    const media = sql("select id from public.teams where name = 'Media'");
    const place = (who, pos, d, status = 'draft') =>
      sql(`insert into public.assignments (event_id, team_id, position_id, member_id, status) select e.id, t.id, p.id, m.id, '${status}' from public.events e, public.teams t join public.positions p on p.team_id = t.id, public.members m where e.starts_at = '${d.toISOString()}' and p.name = '${pos}' and m.name = '${who}' returning id`);
    const kofiPlace = place('Kofi', 'Camera 1', sunA);
    place('Sister Ruth', 'Presentation', sunA);
    place('Lara', 'Camera 1', sunB, 'yes');
    for (const [page] of accounts) {
      await page.reload();
      await page.waitForSelector('[data-online-home]', { timeout: 20000 });
    }

    // ---- Sister Ruth chooses the app only
    await ruth.reload();
    await go(ruth, '#/online/me');
    await ruth.waitForSelector('[data-online-hear-email][aria-checked="true"]', { timeout: 15000 });
    check('Me: email is on until someone turns it off', true);
    await ruth.locator('[data-online-hear-email]').click();
    await ruth.waitForSelector('[data-online-hear-email][aria-checked="false"]');
    await ruth.waitForTimeout(500);
    check('Ruth turns email off: her own choice, kept', sql("select hear_by_email from public.members where name = 'Sister Ruth'") === 'f');
    await readable(ruth, 'Me on a phone');

    // ---- Samuel sends the requests: emailed to Kofi, not Ruth
    await samuel.reload();
    await samuel.waitForSelector('[data-online-home]', { timeout: 20000 });
    await go(samuel, `#/online/teams/${media}?month=${monthOf(sunA)}`);
    await samuel.waitForSelector('[data-online-send-requests]:not([disabled])', { timeout: 15000 });
    let t = Date.now();
    await samuel.locator('[data-online-send-requests]').click();
    const sent = await toast(samuel, /asked/);
    check('Send: "In the app, and emailed to 1 person. In the app only: Sister Ruth (chose the app only)."', /emailed to 1 person/.test(sent) && /Sister Ruth \(chose the app only\)/.test(sent), sent);
    const ask = await mailTo('kofi@example.org', /Media: can you serve\?/, t);
    check('Kofi’s email asks for Camera 1 on that Sunday, with I’ll be there and I can’t', !!ask && /Samuel asks: Camera 1 on Sunday/.test(ask.text) && /I’ll be there: .*answer=.*coming=yes/.test(ask.text) && /I can’t: .*coming=no/.test(ask.text), ask && ask.text.slice(0, 200));
    check('Ruth isn’t emailed', !stack.mailsTo('ruth@example.org').some((m) => m.service));

    // ---- Kofi answers from the email's button
    const yes = ask.text.match(/I’ll be there: (\S+)/)[1];
    await kofi.goto(yes);
    const thanks = await toast(kofi, /Thank you/);
    check('the email’s I’ll be there answers at once', /Your leader sees you’re coming/.test(thanks), thanks);
    check('…and Kofi is coming', sql(`select status from public.assignments where id = '${kofiPlace}'`) === 'yes');
    check('the address is tidied after answering', !(await kofi.evaluate(() => location.hash)).includes('answer='));
    sql("update public.assignments a set status = 'yes', answered_at = now() from public.members m where m.id = a.member_id and m.name = 'Sister Ruth'");

    // ---- Samuel writes to everyone serving on Sunday, with the run sheet, asking who is coming
    await go(samuel, `#/online/teams/${media}?show=messages`);
    await samuel.waitForSelector('[data-online-compose]', { timeout: 15000 });
    await samuel.locator('[data-online-to="serving"]').click();
    const eventId = sql(`select id from public.events where starts_at = '${sunA.toISOString()}'`);
    await samuel.locator('[data-online-to-event]').selectOption(eventId);
    await samuel.locator('[data-online-compose-text]').fill('Sound check moves to 8:00 on Sunday: the choir starts at 8:30.');
    await samuel.locator('[data-online-attach-run-sheet]').click();
    await samuel.locator('[data-online-ask-coming]').click();
    check('"Send to 2 people": Kofi and Ruth serve that Sunday', (await samuel.locator('[data-online-compose-send]').innerText()) === 'Send to 2 people');
    await readable(samuel, 'Messages, writing');
    t = Date.now();
    await samuel.locator('[data-online-compose-send]').click();
    const out = await toast(samuel, /^Sent/);
    check('sent: emailed to Kofi, Ruth in the app only', /emailed to 1 person/.test(out) && /Sister Ruth \(chose the app only\)/.test(out), out);
    await samuel.waitForSelector('[data-online-message]');
    check('the message reads "Samuel · to everyone serving <Sunday>"', new RegExp(`Samuel · to everyone serving ${short(sunA)}`).test(await samuel.locator('[data-online-message] .who').first().innerText()));
    check('"0 of 2 read" for Samuel', (await samuel.locator('[data-online-read]').first().innerText()) === '0 of 2 read');
    const note = await mailTo('kofi@example.org', /Samuel · Media/, t);
    check('Kofi is emailed the message, with a link to it', !!note && /Sound check moves to 8:00/.test(note.text) && /#\/online\/messages\?team=/.test(note.text));

    // ---- Kofi reads it on his phone, says he's coming, opens the run sheet, replies
    await go(kofi, '#/online');
    await kofi.waitForSelector('[data-online-new-messages]', { timeout: 15000 });
    check('Serving shows "1 new message"', /1 new message/.test(await kofi.locator('[data-online-new-messages]').innerText()));
    await kofi.locator('[data-online-new-messages] a').click();
    await kofi.waitForSelector('[data-online-message]', { timeout: 15000 });
    check('the message is marked New for Kofi', /New/.test(await kofi.locator('[data-online-message] .who').first().innerText()));
    check('Kofi doesn’t see who read it, or a way to write to the team', (await kofi.locator('[data-online-read]').count()) === 0 && (await kofi.locator('[data-online-compose]').count()) === 0);
    await kofi.locator('[data-online-run-sheet]').click();
    await kofi.waitForSelector('[data-online-run-sheet-parts]');
    const sheet = await kofi.locator('[data-online-run-sheet-parts]').innerText();
    check('the run sheet: each part at its time', /9:00\s*Welcome/.test(sheet) && /9:05\s*Praise and worship/.test(sheet) && /9:30\s*Sermon/.test(sheet), sheet);
    await kofi.locator('[data-online-msg-coming]').click();
    await kofi.waitForSelector('[data-online-msg-coming][aria-pressed="true"]', { timeout: 10000 });
    await kofi.locator('[data-online-reply-open]').click();
    await kofi.locator('[data-online-reply-text]').fill('I’ll bring the new clicker.');
    t = Date.now();
    await kofi.locator('[data-online-reply-send]').click();
    await kofi.waitForSelector('[data-online-reply]', { timeout: 10000 });
    check('Kofi’s reply shows under the message', /I’ll bring the new clicker/.test(await kofi.locator('[data-online-reply]').innerText()));
    check('Samuel is emailed Kofi’s reply', !!(await mailTo('samuel@example.org', /Kofi · Media/, t)));
    await readable(kofi, 'Messages on a phone');
    await noSideways(kofi, 'Messages on a phone');

    // ---- Samuel sees who read it, who is coming, the reply; reminds Ruth
    await samuel.reload();
    await samuel.waitForSelector('[data-online-read]', { timeout: 15000 });
    check('"1 of 2 read" and "1 going"', (await samuel.locator('[data-online-read]').first().innerText()) === '1 of 2 read' && (await samuel.locator('[data-online-going]').first().innerText()) === '1 going');
    check('Samuel sees Kofi’s reply', /Kofi · reply to Samuel/.test(await samuel.locator('[data-online-reply]').first().innerText()));
    check('"Remind Sister Ruth"', (await samuel.locator('[data-online-remind]').first().innerText()) === 'Remind Sister Ruth');
    await samuel.locator('[data-online-remind]').first().click();
    const rem = await toast(samuel, /app|Reminder/);
    check('Ruth chose the app only: the reminder says nobody could be emailed', /nobody could be emailed/.test(rem), rem);
    await samuel.locator('[data-online-pin]').first().click();
    await samuel.waitForSelector('[data-online-message] .who:has-text("Pinned")', { timeout: 10000 });
    check('Samuel pins it to the top', true);
    await readable(samuel, 'Messages, read');

    // ---- Ruth, the app only: sees it in the app
    await go(ruth, '#/online/messages');
    await ruth.waitForSelector('[data-online-message]', { timeout: 15000 });
    check('Ruth reads it in the app', /Sound check moves to 8:00/.test(await ruth.locator('[data-online-message]').first().innerText()));

    // ---- Kofi asks for a swap; Lara is emailed and takes it
    await go(kofi, '#/online');
    await kofi.waitForSelector('[data-online-find-swap]', { timeout: 15000 });
    await kofi.locator('[data-online-find-swap]').click();
    await kofi.waitForSelector('[data-online-swap-form]');
    const options = await kofi.locator('[data-online-swap-to] option').allInnerTexts();
    check('Kofi can ask anyone on Camera 1 (Lara), never someone without a phone', options.join('|') === 'Anyone on Camera 1 (1)|Lara', options.join('|'));
    await kofi.locator('[data-online-swap-note]').fill('Family visit');
    await readable(kofi, 'Find a swap');
    t = Date.now();
    await kofi.locator('[data-online-swap-ask]').click();
    const asked = await toast(kofi, /Asked/);
    check('"Asked everyone on Camera 1 … You stay on it until someone takes it."', /Asked everyone on Camera 1/.test(asked) && /emailed to 1 person/.test(asked) && /stay on it/.test(asked), asked);
    await kofi.waitForSelector('text=Looking for a swap', { timeout: 10000 });
    const swapMail = await mailTo('lara@example.org', /Can you take Camera 1 for Kofi\?/, t);
    check('Lara is emailed "Can you take Camera 1 … for Kofi?" with I’ll take it', !!swapMail && /I’ll take it: .*swap=/.test(swapMail.text) && /Family visit/.test(swapMail.text));

    await lara.goto(swapMail.text.match(/I’ll take it: (\S+)/)[1]);
    await lara.waitForSelector('[data-online-swap-card]', { timeout: 15000 });
    check('Lara’s phone asks "Can you take Camera 1 on Sunday …?"', /Can you take Camera 1 on Sunday/.test(await lara.locator('[data-online-swap-card]').innerText()));
    await readable(lara, 'A swap to take');
    await noSideways(lara, 'A swap to take');
    t = Date.now();
    await lara.locator('[data-online-take-swap]').click();
    const took = await toast(lara, /Thank you/);
    check('Lara takes it: "You’re on Camera 1 … Kofi and the leader are told"', /You’re on Camera 1/.test(took), took);
    check('the place is Lara’s now, and she’s coming', sql(`select m.name || '|' || a.status from public.assignments a join public.members m on m.id = a.member_id where a.id = '${kofiPlace}'`) === 'Lara|yes');
    check('Kofi and Samuel are emailed that Lara swapped', !!(await mailTo('kofi@example.org', /Lara swapped Camera 1/, t)) && !!(await mailTo('samuel@example.org', /Lara swapped Camera 1/, t)));

    await go(samuel, `#/online/teams/${media}?month=${monthOf(sunA)}`);
    await samuel.waitForSelector('[data-online-swap-taken]', { timeout: 15000 });
    check('Samuel’s schedule: "Lara took Kofi’s Camera 1 on <Sunday>", Swapped', new RegExp(`Lara took Kofi’s Camera 1 on ${short(sunA)}`).test(await samuel.locator('[data-online-swap-taken]').innerText()));
    check('…and the place shows Lara, coming', /Lara\s*✓ Coming/.test(await samuel.locator(`[data-online-cell="Camera 1|${dayOf(sunA)}"]`).innerText()));

    // ---- Lara is then away that Sunday: she finds a swap; Samuel finds someone himself
    await go(lara, '#/online/away');
    await lara.waitForSelector('[data-online-add-away]', { timeout: 15000 });
    await lara.locator('[data-online-add-away]').click();
    await lara.locator('[data-online-away-from]').fill(dayOf(sunA));
    await lara.locator('[data-online-away-to]').fill(dayOf(sunA));
    await lara.waitForSelector('[data-online-away-save-swap]', { timeout: 10000 });
    check('away over a yes: "Save, and find a swap for …"', /Save, and find a swap for/.test(await lara.locator('[data-online-away-save-swap]').innerText()));
    await lara.locator('[data-online-away-save-swap]').click();
    const awaySaved = await toast(lara, /Saved/);
    check('…asks everyone in that position; she stays on it until someone takes it', /asked to swap/.test(awaySaved), awaySaved);
    check('a swap is open for that place, asked by Lara', sql(`select count(*) from public.swaps s join public.members m on m.id = s.asked_by where s.assignment_id = '${kofiPlace}' and s.state = 'open' and m.name = 'Lara'`) === '1');
    await samuel.reload();
    await samuel.waitForSelector('[data-online-swap-open="Lara"]', { timeout: 15000 });
    const openLine = await samuel.locator('[data-online-swap-open="Lara"]').innerText();
    check('Samuel: "Lara is looking for a swap … the place opens for you", nothing taken off', /Lara is looking for a swap for Camera 1/.test(openLine) && /Nothing is taken off without you knowing/.test(openLine), openLine);
    check('…and the place says "looking for a swap"', /looking for a swap/.test(await samuel.locator(`[data-online-cell="Camera 1|${dayOf(sunA)}"]`).innerText()));
    await readable(samuel, 'Who serves when, with swaps');
    await samuel.locator('[data-online-find-now]').click();
    await samuel.waitForSelector('[data-online-picker]', { timeout: 10000 });
    check('Find someone now: the swap ends and that place opens to choose', sql(`select state from public.swaps where assignment_id = '${kofiPlace}' order by created_at desc limit 1`) === 'withdrawn');

    // ---- What volunteers can't do
    await go(kofi, `#/online/teams/${media}?show=messages`);
    await kofi.waitForSelector('[data-online-message]', { timeout: 15000 });
    check('a volunteer’s team page shows messages, with no way to write to the team', (await kofi.locator('[data-online-compose]').count()) === 0);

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
