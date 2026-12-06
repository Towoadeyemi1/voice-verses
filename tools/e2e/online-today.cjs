// Voice Verses Online, part 3c: on the day (approved mock-up docs/design/serving-teams.html screen
// 5; D57), in browsers against a local copy of Supabase (tools/e2e/online-stack.cjs) with a
// stand-in for the church's email service. A service starts in an hour. Sister Ruth checks in on
// her phone; Samuel (leads Media) opens Today: "3 not here yet", ticks David, messages Kemi, and
// asks a stand-in for her Camera 1. Lara and Kofi are emailed; Lara stands in from her phone and is
// checked in at once; Kemi and Samuel are told. Then the booth loses its internet: Serving today
// shows the kept copy "As of …", Samuel ticks himself, and the tick goes online when the internet
// is back. Every word readable; no sideways scrolling on a phone.
//   xvfb-run -a -s "-screen 0 3840x1600x24" node tools/e2e/online-today.cjs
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
  const row = (page, name) => page.locator(`[data-online-here="${name}"]`);
  const words = async (page, name) => (await row(page, name).locator('[data-online-here-words]').innerText()).trim();

  try {
    // ---- The church: Pastor Daniel; Samuel leads Media (Sound); Sister Ruth (Presentation), David
    // (Stream), Kemi, Lara and Kofi (Camera 1). The service starts in an hour.
    const daniel = await open('Daniel', { width: 1440, height: 900 });
    await signIn(daniel, 'daniel@gracechapel.example');
    await daniel.waitForSelector('[data-online-church-name]', { timeout: 20000 });
    await daniel.locator('[data-online-church-name]').fill('Grace Chapel');
    await daniel.locator('[data-online-your-name]').fill('Pastor Daniel');
    await daniel.locator('[data-online-put-online]').click();
    await daniel.waitForSelector('[data-online-home]', { timeout: 20000 });
    const samuel = await open('Samuel', { width: 1440, height: 1000 });
    const ruth = await open('Ruth', { width: 390, height: 844 });
    const lara = await open('Lara', { width: 390, height: 844 });
    const kemi = await open('Kemi', { width: 390, height: 844 });
    const kofi = await open('Kofi', { width: 390, height: 844 });
    const david = await open('David', { width: 390, height: 844 });
    const accounts = [
      [kofi, 'kofi@example.org', 'Kofi'],
      [david, 'david@example.org', 'David'],
      [samuel, 'samuel@example.org', 'Samuel'],
      [ruth, 'ruth@example.org', 'Sister Ruth'],
      [lara, 'lara@example.org', 'Lara'],
      [kemi, 'kemi@example.org', 'Kemi'],
    ];
    for (const [page, email] of accounts) {
      await signIn(page, email);
      await page.waitForSelector('[data-online-church-name], [data-online-home]', { timeout: 20000 });
    }
    const values = accounts.map(([, email, name]) => `('${name}', '${email}')`).join(', ');
    sql(
      `insert into public.members (church_id, name, status, user_id) select c.id, x.name, 'joined', u.id from public.churches c, (values ${values}) x(name, email) join auth.users u on u.email = x.email`,
    );
    sql(`insert into public.member_contacts (member_id, email) select m.id, u.email from public.members m join auth.users u on u.id = m.user_id where m.name <> 'Pastor Daniel'`);
    sql(`insert into public.teams (church_id, name) select id, 'Media' from public.churches`);
    ['Presentation', 'Camera 1', 'Stream', 'Sound'].forEach((p, i) => sql(`insert into public.positions (team_id, name, sort) select id, '${p}', ${i} from public.teams`));
    for (const [who, leader, holds] of [
      ['Samuel', true, 'Sound'],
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
    const startsAt = new Date(Date.now() + 60 * 60_000);
    startsAt.setSeconds(0, 0);
    const event = sql(
      `insert into public.events (church_id, title, kind, starts_at, booth_service_id) select id, 'Sunday Celebration', 'Sunday service', '${startsAt.toISOString()}', 'svc-today' from public.churches returning id`,
    ).split('\n')[0];
    const thursday = new Date(Date.now() - 3 * 86_400_000).toISOString();
    const place = (who, pos) =>
      sql(
        `insert into public.assignments (event_id, team_id, position_id, member_id, status, asked_at, answered_at) select '${event}', t.id, p.id, m.id, 'yes', '${thursday}', '${thursday}' from public.teams t join public.positions p on p.team_id = t.id, public.members m where p.name = '${pos}' and m.name = '${who}' returning id`,
      ).split('\n')[0];
    const kemiPlace = place('Kemi', 'Camera 1');
    place('Sister Ruth', 'Presentation');
    place('David', 'Stream');
    place('Samuel', 'Sound');
    for (const [page] of accounts) {
      await page.reload();
      await page.waitForSelector('[data-online-home]', { timeout: 20000 });
    }

    // ---- Sister Ruth arrives and checks in on her phone
    await ruth.reload();
    await ruth.waitForSelector('[data-online-here-card="Presentation"]', { timeout: 20000 });
    check('Sister Ruth’s phone asks "Here for Presentation?"', /Here for Presentation\?/.test(await ruth.locator('[data-online-here-card]').innerText()));
    await readable(ruth, 'Serving, on the day');
    await noSideways(ruth, 'Serving, on the day');
    await ruth.locator('[data-online-check-in]').click();
    check('"Your leaders see you’re here"', /leaders see you’re here/.test(await toast(ruth, /here/)));
    await ruth.waitForSelector('[data-online-checked-in]', { timeout: 15000 });
    check('…and her place says ✓ Here, here since', /here since \d/.test(await ruth.locator('[data-online-my-places]').innerText()));
    check(
      'checked in by herself, in the database',
      sql("select (checked_in_at is not null and checked_in_by = member_id)::text from public.assignments a join public.members m on m.id = a.member_id where m.name = 'Sister Ruth'") === 'true',
    );
    check(
      'Kemi’s phone isn’t asked about anyone else',
      (await (async () => (await kemi.reload(), await kemi.waitForSelector('[data-online-here-card]', { timeout: 15000 }), await kemi.locator('[data-online-here-card]').count()))()) === 1,
    );

    // ---- Samuel opens Today
    await samuel.reload();
    await samuel.waitForSelector('.on-tabs a[href$="/online/today"]', { timeout: 20000 });
    check('a Today tab for the leader on the day', (await samuel.locator('.on-tabs a', { hasText: 'Today' }).count()) === 1);
    check('…not for a volunteer', (await kemi.locator('.on-tabs a', { hasText: 'Today' }).count()) === 0);
    await samuel.locator('.on-tabs a', { hasText: 'Today' }).click();
    await samuel.waitForSelector('[data-online-here="Kemi"]', { timeout: 20000 });
    check('"3 not here yet"', (await samuel.locator('[data-online-not-here]').innerText()) === '3 not here yet');
    check('Sister Ruth: "Here since …"', /^Here since \d{1,2}:\d{2}$/.test(await words(samuel, 'Sister Ruth')), await words(samuel, 'Sister Ruth'));
    const day = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][new Date(thursday).getDay()];
    check(`Kemi: "Said yes on ${day} · not checked in"`, (await words(samuel, 'Kemi')) === `Said yes on ${day} · not checked in`, await words(samuel, 'Kemi'));
    check(
      '…with Not here yet, Message Kemi and Ask a stand-in',
      /Not here yet/.test(await row(samuel, 'Kemi').innerText()) &&
        (await row(samuel, 'Kemi').locator('[data-online-message-them]').innerText()) === 'Message Kemi' &&
        (await row(samuel, 'Kemi').locator('[data-online-stand-in]').count()) === 1,
    );
    await readable(samuel, 'Serving today');

    // He ticks David at the booth
    await row(samuel, 'David').locator('[data-online-tick]').click();
    await toast(samuel, /David is here/);
    await until(async () => (await samuel.locator('[data-online-not-here]').innerText()) === '2 not here yet');
    check(
      'David ticked: "· ticked by Samuel", 2 not here yet',
      /ticked by Samuel$/.test(await words(samuel, 'David')) && (await samuel.locator('[data-online-not-here]').innerText()) === '2 not here yet',
    );

    // Message Kemi
    await row(samuel, 'Kemi').locator('[data-online-message-them]').click();
    await samuel.waitForSelector('[data-online-compose-text]', { timeout: 15000 });
    check(
      'Message Kemi opens a message to Kemi alone',
      (await samuel.locator('[data-online-to="person"]').getAttribute('aria-pressed')) === 'true' &&
        (await samuel.locator('[data-online-compose] select').last().inputValue()) === sql("select id from public.members where name = 'Kemi'"),
    );
    let t = Date.now();
    await samuel.locator('[data-online-compose-text]').fill('Are you on your way? The service starts at the hour.');
    await samuel.locator('[data-online-compose-send]').click();
    await toast(samuel, /Sent/);
    check('Kemi is emailed', !!(await mailTo('kemi@example.org', /.*/, t)));
    check('…and nobody else', !stack.mailsTo('lara@example.org').some((m) => m.service && m.at >= t));

    // Ask a stand-in
    await samuel.locator('.on-tabs a', { hasText: 'Today' }).click();
    await samuel.waitForSelector('[data-online-here="Kemi"] [data-online-stand-in]', { timeout: 15000 });
    t = Date.now();
    await row(samuel, 'Kemi').locator('[data-online-stand-in]').click();
    check('"Asked everyone on Camera 1 who is free now"', /Asked everyone on Camera 1 who is free now/.test(await toast(samuel, /Asked everyone/)));
    await until(async () => /^Asking for a stand-in/.test(await words(samuel, 'Kemi')));
    check(
      'Kemi’s row: "Asking for a stand-in · …", with Stop asking',
      /^Asking for a stand-in · Said yes/.test(await words(samuel, 'Kemi')) && (await row(samuel, 'Kemi').locator('[data-online-stop-stand-in]').count()) === 1,
    );
    const ask = await mailTo('lara@example.org', /Can you stand in on Camera 1 now\?/, t);
    check(
      'Lara is emailed "Can you stand in on Camera 1 now?", Kemi isn’t here yet, with I’ll stand in',
      !!ask && /Samuel asks: can you stand in on Camera 1 now\?/.test(ask.text) && /Kemi isn’t here yet for Sunday Celebration/.test(ask.text) && /I’ll stand in/.test(ask.html || ask.text),
      ask && ask.text.slice(0, 300),
    );
    check('…so is Kofi', !!(await mailTo('kofi@example.org', /Can you stand in on Camera 1 now\?/, t)));
    check(
      '…never Kemi, or someone serving elsewhere then (David)',
      !stack.mailsTo('kemi@example.org').some((m) => m.service && m.at >= t && /stand in/.test(m.subject)) &&
        !stack.mailsTo('david@example.org').some((m) => m.service && m.at >= t && /stand in/.test(m.subject)),
    );
    const swapId = sql(`select id from public.swaps where assignment_id = '${kemiPlace}' and kind = 'stand_in'`);

    // Lara opens the email's button and stands in
    await lara.goto(`${stack.site}/#/online?swap=${swapId}`);
    await lara.waitForSelector('[data-online-stand-in-card]', { timeout: 20000 });
    const card = await lara.locator('[data-online-stand-in-card]').innerText();
    check(
      'Lara’s phone: "Samuel asks for a stand-in · Can you stand in on Camera 1 now? · Kemi isn’t here yet"',
      /Samuel asks for a stand-in/.test(card) && /Can you stand in on Camera 1 now\?/.test(card) && /Kemi isn’t here yet/.test(card),
      card,
    );
    await readable(lara, 'A stand-in on the phone');
    await noSideways(lara, 'A stand-in on the phone');
    t = Date.now();
    await lara.locator('[data-online-stand-in-card] [data-online-take-swap]').click();
    check('"You’re on Camera 1, and checked in"', /You’re on Camera 1, and checked in/.test(await toast(lara, /Thank you/)));
    check(
      'the place is Lara’s, and she is here',
      sql(`select (m.name = 'Lara' and a.checked_in_at is not null and a.status = 'yes')::text from public.assignments a join public.members m on m.id = a.member_id where a.id = '${kemiPlace}'`) ===
        'true',
    );
    const told = await mailTo('kemi@example.org', /Lara is standing in for you/, t);
    check('Kemi is told "Lara is standing in for you"', !!told && /If you’re on your way, tell your leader/.test(told.text));
    check('Samuel is told "Lara is standing in on Camera 1"', !!(await mailTo('samuel@example.org', /Lara is standing in on Camera 1/, t)));
    await lara.waitForSelector('[data-online-checked-in]', { timeout: 15000 });
    check('Lara’s own place: ✓ Here', (await lara.locator('[data-online-checked-in]').count()) === 1);

    await samuel.reload();
    await samuel.waitForSelector('[data-online-here="Lara"]', { timeout: 20000 });
    check('Today: "Lara · Camera 1, Standing in for Kemi · Here since …"', /^Standing in for Kemi · Here since \d/.test(await words(samuel, 'Lara')), await words(samuel, 'Lara'));
    check('…1 not here yet (Samuel himself)', (await samuel.locator('[data-online-not-here]').innerText()) === '1 not here yet');
    await samuel.setViewportSize({ width: 390, height: 844 });
    await readable(samuel, 'Serving today on a phone');
    await noSideways(samuel, 'Serving today on a phone');
    await samuel.setViewportSize({ width: 1440, height: 1000 });

    // ---- The booth keeps today, and works without internet
    const church = sql("select id from public.churches where name = 'Grace Chapel'");
    await samuel.evaluate((id) => localStorage.setItem('voice-verses-online-booth', JSON.stringify({ churchId: id, churchName: 'Grace Chapel', boothId: 'b1', sendServices: false })), church);
    await go(samuel, '#/online/today');
    await samuel.waitForSelector('[data-online-here="Lara"]', { timeout: 20000 });
    const kept = await samuel.evaluate(() => JSON.parse(localStorage.getItem('voice-verses-online-today') || 'null'));
    check('the booth keeps today’s service, with the booth’s own id', kept && kept.services.length === 1 && kept.services[0].boothServiceId === 'svc-today');
    check(
      '…and everyone serving, by team',
      kept && kept.services[0].people.map((p) => `${p.name} (${p.position})`).join(', ') === 'Lara (Camera 1), Sister Ruth (Presentation), Samuel (Sound), David (Stream)',
      kept && kept.services[0].people.map((p) => p.name).join(),
    );
    await contexts.Samuel.setOffline(true);
    await go(samuel, '#/online/today');
    await samuel.waitForSelector('[data-online-today-offline]', { timeout: 30000 });
    check('no internet: "As of … (no internet)"', /^As of \d{1,2}:\d{2} \(no internet\)/.test(await samuel.locator('[data-online-today-offline]').innerText()));
    check('…still everyone, and who is here', /^Here since/.test(await words(samuel, 'Lara')) && (await samuel.locator('[data-online-not-here]').innerText()) === '1 not here yet');
    check('…no Message or stand-in without internet', (await samuel.locator('[data-online-message-them], [data-online-stand-in]').count()) === 0);
    await readable(samuel, 'Serving today without internet');
    await row(samuel, 'Samuel').locator('[data-online-tick]').click();
    check('"It goes online when the internet is back"', /goes online when the internet is back/.test(await toast(samuel, /goes online/)));
    await until(async () => (await samuel.locator('[data-online-not-here]').innerText()) === 'Everyone is here');
    check('…shown at once: Everyone is here', (await samuel.locator('[data-online-not-here]').innerText()) === 'Everyone is here');
    check('…not online yet', sql("select (a.checked_in_at is null)::text from public.assignments a join public.members m on m.id = a.member_id where m.name = 'Samuel'") === 'true');
    await contexts.Samuel.setOffline(false);
    await samuel.evaluate(() => window.dispatchEvent(new Event('online')));
    check(
      'back online: the tick goes',
      await until(() => sql("select (a.checked_in_at is not null)::text from public.assignments a join public.members m on m.id = a.member_id where m.name = 'Samuel'") === 'true'),
    );
    await until(async () => (await samuel.locator('[data-online-today-offline]').count()) === 0);
    check(
      '…and the page is live again',
      (await samuel.locator('[data-online-today-offline]').count()) === 0 && (await samuel.evaluate(() => localStorage.getItem('voice-verses-online-today-queue'))) === null,
    );

    // ---- What volunteers can't do
    await go(kemi, '#/online/today');
    await kemi.waitForSelector('[data-online-today]', { timeout: 15000 });
    check('a volunteer’s Today shows nobody to tick', (await kemi.locator('[data-online-tick]').count()) === 0);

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
