// Voice Verses Online, part 4a: groups and moving between teams (approved mock-up
// docs/design/serving-teams.html screen 8; D58), in browsers against a local copy of Supabase
// (tools/e2e/online-stack.cjs) with a stand-in for the church's email service. Pastor Daniel
// (super admin) sees All workers and Heads of department keep up by themselves, makes "Ministers
// and pastors" by name and with the whole Choir, and writes once to All workers: Kofi reads it on
// his phone and is emailed. Brother James is on Media and the Choir; Daniel moves him to Protocol
// and hands back his 2 Choir dates: they open for Miriam, what he served stays, Miriam and Ben are
// emailed. Kofi moves to Protocol keeping his Media date: Media's list says "Moving to Protocol
// after …" and he isn't offered a new Media place. Every word readable; no sideways scrolling.
//   xvfb-run -a -s "-screen 0 3840x1600x24" node tools/e2e/online-groups.cjs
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
    // ---- The church: Pastor Daniel; Samuel leads Media (Kofi, Brother James); Miriam leads the
    // Choir (Brother James, Tenor); Ben leads Protocol (Usher at the front).
    const daniel = await open('Daniel', { width: 1440, height: 1000 });
    await signIn(daniel, 'daniel@gracechapel.example');
    await daniel.waitForSelector('[data-online-church-name]', { timeout: 20000 });
    await daniel.locator('[data-online-church-name]').fill('Grace Chapel');
    await daniel.locator('[data-online-your-name]').fill('Pastor Daniel');
    await daniel.locator('[data-online-put-online]').click();
    await daniel.waitForSelector('[data-online-home]', { timeout: 20000 });
    const samuel = await open('Samuel', { width: 1440, height: 1000 });
    const kofi = await open('Kofi', { width: 390, height: 844 });
    const accounts = [
      [kofi, 'kofi@example.org', 'Kofi'],
      [samuel, 'samuel@example.org', 'Samuel'],
      [null, 'james@example.org', 'Brother James'],
      [null, 'miriam@example.org', 'Miriam'],
      [null, 'ben@example.org', 'Ben'],
    ];
    for (const [page, email] of accounts) {
      const p = page ?? (await open(email, { width: 390, height: 844 }));
      await signIn(p, email);
      await p.waitForSelector('[data-online-church-name], [data-online-home]', { timeout: 20000 });
    }
    const values = accounts.map(([, email, name]) => `('${name}', '${email}')`).join(', ');
    sql(
      `insert into public.members (church_id, name, status, user_id) select c.id, x.name, 'joined', u.id from public.churches c, (values ${values}) x(name, email) join auth.users u on u.email = x.email`,
    );
    sql(`insert into public.member_contacts (member_id, email) select m.id, u.email from public.members m join auth.users u on u.id = m.user_id where m.name <> 'Pastor Daniel'`);
    for (const [team, positions] of [
      ['Media', ['Camera 1', 'Sound']],
      ['Choir', ['Tenor', 'Alto']],
      ['Protocol', ['Usher at the front', 'Car park']],
    ]) {
      sql(`insert into public.teams (church_id, name) select id, '${team}' from public.churches`);
      positions.forEach((p, i) => sql(`insert into public.positions (team_id, name, sort) select id, '${p}', ${i} from public.teams where name = '${team}'`));
    }
    for (const [who, team, leader, holds] of [
      ['Samuel', 'Media', true, 'Sound'],
      ['Kofi', 'Media', false, 'Camera 1'],
      ['Brother James', 'Media', false, 'Sound'],
      ['Miriam', 'Choir', true, 'Alto'],
      ['Brother James', 'Choir', false, 'Tenor'],
      ['Ben', 'Protocol', true, 'Car park'],
    ]) {
      sql(`insert into public.team_members (team_id, member_id, is_leader) select t.id, m.id, ${leader} from public.teams t, public.members m where t.name = '${team}' and m.name = '${who}'`);
      sql(
        `insert into public.member_positions (team_id, member_id, position_id) select t.id, m.id, p.id from public.teams t join public.positions p on p.team_id = t.id, public.members m where t.name = '${team}' and p.name = '${holds}' and m.name = '${who}'`,
      );
    }
    const at = (days, hour) => {
      const d = new Date(Date.now() + days * 86_400_000);
      d.setHours(hour, 0, 0, 0);
      return d.toISOString();
    };
    const event = (title, startsAt) =>
      sql(`insert into public.events (church_id, title, kind, starts_at) select id, '${title}', 'Sunday service', '${startsAt}' from public.churches returning id`).split('\n')[0];
    const past = event('Last month', at(-20, 9));
    const soon = event('Sunday Celebration', at(7, 9));
    const carols = event('Carols', at(18, 18));
    const place = (ev, team, pos, who, status) =>
      sql(
        `insert into public.assignments (event_id, team_id, position_id, member_id, status) select '${ev}', t.id, p.id, m.id, '${status}' from public.teams t join public.positions p on p.team_id = t.id, public.members m where t.name = '${team}' and p.name = '${pos}' and m.name = '${who}' returning id`,
      ).split('\n')[0];
    const jamesPast = place(past, 'Choir', 'Tenor', 'Brother James', 'yes');
    const jamesSoon = place(soon, 'Choir', 'Tenor', 'Brother James', 'yes');
    const jamesCarols = place(carols, 'Choir', 'Tenor', 'Brother James', 'asked');
    const kofiCarols = place(carols, 'Media', 'Camera 1', 'Kofi', 'yes');
    for (const page of [daniel, samuel, kofi]) await page.reload();

    // ---- The groups that keep up by themselves
    await go(daniel, '#/online/groups');
    await daniel.waitForSelector('[data-online-group="All workers"]', { timeout: 20000 });
    check('a Groups tab for the admin', (await daniel.locator('.on-tabs a', { hasText: 'Groups' }).count()) === 1);
    check('…not for a volunteer', (await kofi.locator('.on-tabs a', { hasText: 'Groups' }).count()) === 0);
    const line = async (page, name) => (await page.locator(`[data-online-group="${name}"] [data-online-group-line]`).innerText()).trim();
    check(
      'All workers: "Everyone on any team · 5 people from 3 teams · kept up by itself"',
      (await line(daniel, 'All workers')) === 'Everyone on any team · 5 people from 3 teams · kept up by itself',
      await line(daniel, 'All workers'),
    );
    check(
      'Heads of department: "Every team’s leaders · 3 people · kept up by itself"',
      (await line(daniel, 'Heads of department')) === 'Every team’s leaders · 3 people · kept up by itself',
      await line(daniel, 'Heads of department'),
    );
    check('…neither can be changed', (await daniel.locator('[data-online-group-change]').count()) === 0);

    // ---- Make a group, by name and a whole team
    await daniel.locator('[data-online-make-group]').click();
    await daniel.locator('[data-online-group-name]').fill('Ministers and pastors');
    await daniel.locator('[data-online-group-make]').click();
    check('"Choose who is in it"', /Choose who is in it/.test(await toast(daniel, /Choose who/)));
    await daniel.waitForSelector('[data-online-group-edit]', { timeout: 15000 });
    check('a new group says what to do', (await line(daniel, 'Ministers and pastors')) === 'Nobody in it yet: choose people or whole teams');
    await daniel.locator('[data-online-group-person="Pastor Daniel"]').click();
    await until(async () => /1 person/.test(await line(daniel, 'Ministers and pastors')));
    await daniel.locator('[data-online-group-team="Choir"]').click();
    await until(async () => /3 people/.test(await line(daniel, 'Ministers and pastors')));
    check(
      '"Chosen by name, and the whole Choir team · 3 people"',
      (await line(daniel, 'Ministers and pastors')) === 'Chosen by name, and the whole Choir team · 3 people',
      await line(daniel, 'Ministers and pastors'),
    );
    check(
      '…Miriam is in it with the Choir',
      (await daniel.locator('[data-online-group-person="Miriam"]').getAttribute('aria-pressed')) === 'true' && (await daniel.locator('[data-online-group-person="Miriam"]').isDisabled()),
    );
    await readable(daniel, 'Groups, making one');
    await daniel.screenshot({ path: path.join(OUT, 'online-groups-make.png') });
    await daniel.locator('[data-online-group-change="Ministers and pastors"]').click();

    // ---- Write once to All workers
    const before = Date.now();
    await daniel.locator('[data-online-group-message="All workers"]').click();
    await daniel.waitForSelector('[data-online-group-compose]', { timeout: 15000 });
    check('Messages to All workers', (await daniel.locator('h1.on-h').innerText()) === 'Messages to All workers');
    await daniel.locator('[data-online-group-compose] [data-online-compose-text]').fill('Workers’ meeting on Saturday at 10, in the main hall.');
    await daniel.locator('[data-online-group-compose] [data-online-compose-send]').click();
    check('"Sent to All workers"', /Sent to All workers/.test(await toast(daniel, /Sent to/)));
    check('it went to the 5 workers, not to Daniel', sql('select count(*) from public.message_recipients r join public.messages x on x.id = r.message_id where x.group_id is not null') === '5');
    const mail = await mailTo('kofi@example.org', /All workers/, before);
    check('Kofi is emailed', !!mail && /Workers’ meeting on Saturday/.test(mail.text ?? mail.html ?? ''), mail ? mail.subject : 'no email');
    await go(kofi, '#/online/messages');
    await kofi.waitForSelector('[data-online-message]', { timeout: 15000 });
    check('Kofi reads it on his phone: "to All workers"', /to All workers/.test(await kofi.locator('[data-online-message]').first().innerText()));
    await kofi.locator('[data-online-reply-open]').first().click();
    await kofi.locator('[data-online-reply-text]').fill('I’ll be there');
    await kofi.locator('[data-online-reply-send]').click();
    check('…and replies to everyone it went to', /Replied/.test(await toast(kofi, /Replied/)));
    check('his reply stays with the group', sql('select count(*) from public.messages where group_id is not null and reply_to is not null') === '1');
    await readable(kofi, 'A group’s message on a phone');
    await noSideways(kofi, 'A group’s message on a phone');
    await daniel.reload();
    await daniel.waitForSelector('[data-online-read]', { timeout: 15000 });
    check('Daniel sees who read it', /1 of 5 read/.test(await daniel.locator('[data-online-read]').first().innerText()), await daniel.locator('[data-online-read]').first().innerText());

    // ---- Move Brother James from the Choir to Protocol, handing back his dates
    await go(daniel, '#/online/groups');
    await daniel.waitForSelector('[data-online-person-pick]', { timeout: 15000 });
    const jamesId = sql("select id from public.members where name = 'Brother James'");
    await daniel.locator('[data-online-person-pick]').selectOption(jamesId);
    await daniel.waitForSelector('[data-online-person-team="Choir"]', { timeout: 15000 });
    check('Brother James: Media and Choir', (await daniel.locator('[data-online-person-team]').count()) === 2);
    await daniel.locator('[data-online-move="Choir"]').click();
    await daniel.waitForSelector('[data-online-move-hand-back]', { timeout: 15000 });
    await daniel.locator('[data-online-move-to]').selectOption({ label: 'Protocol' });
    await daniel.locator('[data-online-move-position]').selectOption({ label: 'Usher at the front' });
    const card = () => daniel.locator('[data-online-move-card]').innerText();
    check('"Hand back Brother James’s 2 Choir dates to Miriam"', /Hand back Brother James’s 2 Choir dates to Miriam/.test(await card()), await card());
    check('"Keep them, then move"', /Keep them, then move/.test(await card()));
    check(
      '"What Brother James served stays with them. Miriam and Protocol’s leaders are told. Brother James stays on Media."',
      /What Brother James served stays with them\. Miriam and Protocol’s leaders are told\. Brother James stays on Media\./.test(await card()),
    );
    await readable(daniel, 'Moving someone');
    await daniel.screenshot({ path: path.join(OUT, 'online-groups-move.png') });
    const moved = Date.now();
    await daniel.locator('[data-online-move-go]').click();
    check('"Brother James is on Protocol now. Their 2 dates in Choir are open."', /Brother James is on Protocol now\. Their 2 dates in Choir are open\./.test(await toast(daniel, /Protocol now/)));
    check('both dates are open for Miriam', sql(`select count(*) from public.assignments where id in ('${jamesSoon}', '${jamesCarols}') and member_id is null`) === '2');
    check('what he served last month stays his', sql(`select (member_id = '${jamesId}')::text from public.assignments where id = '${jamesPast}'`) === 'true');
    check(
      'off the Choir, on Protocol as Usher at the front, still on Media',
      sql(`select string_agg(t.name, ',' order by t.name) from public.team_members tm join public.teams t on t.id = tm.team_id where tm.member_id = '${jamesId}'`) === 'Media,Protocol' &&
        sql(`select count(*) from public.member_positions mp join public.positions p on p.id = mp.position_id where mp.member_id = '${jamesId}' and p.name = 'Usher at the front'`) === '1',
    );
    const toMiriam = await mailTo('miriam@example.org', /Brother James moves to Protocol/, moved);
    check(
      'Miriam is emailed: "Brother James moves to Protocol", with the dates open for her',
      !!toMiriam && /2 dates in Choir are open for you now/.test(toMiriam.text ?? ''),
      toMiriam ? toMiriam.text : 'no email',
    );
    const toBen = await mailTo('ben@example.org', /Brother James joins Protocol/, moved);
    check('Ben is emailed: "Brother James joins Protocol" (Usher at the front)', !!toBen && /Usher at the front/.test(toBen.text ?? ''), toBen ? toBen.text : 'no email');
    check('Samuel (Media) isn’t emailed', !(await mailTo('samuel@example.org', /Brother James/, moved)));
    await until(async () => (await daniel.locator('[data-online-person-team]').count()) === 2 && (await daniel.locator('[data-online-person-team="Protocol"]').count()) === 1);
    check(
      'his teams now: Media and Protocol',
      (await daniel.locator('[data-online-person-team="Protocol"]').count()) === 1 && (await daniel.locator('[data-online-person-team="Choir"]').count()) === 0,
    );

    // ---- Move Kofi to Protocol, keeping his Carols date on Media
    const kofiId = sql("select id from public.members where name = 'Kofi'");
    await daniel.locator('[data-online-person-pick]').selectOption(kofiId);
    await daniel.waitForSelector('[data-online-move="Media"]', { timeout: 15000 });
    await daniel.locator('[data-online-move="Media"]').click();
    await daniel.waitForSelector('[data-online-move-keep]', { timeout: 15000 });
    await daniel.locator('[data-online-move-to]').selectOption({ label: 'Protocol' });
    await daniel.locator('[data-online-move-keep]').check();
    await daniel.locator('[data-online-move-go]').click();
    check('"Kofi is on Protocol now, and leaves Media after …"', /Kofi is on Protocol now, and leaves Media after \w{3} \d{1,2} \w{3}\./.test(await toast(daniel, /Kofi is on Protocol/)));
    check('his Carols place is still his', sql(`select (member_id = '${kofiId}')::text from public.assignments where id = '${kofiCarols}'`) === 'true');
    await go(samuel, '#/online/teams');
    await samuel.waitForSelector('[data-online-team="Media"]', { timeout: 15000 });
    await samuel.locator('[data-online-team="Media"]').click();
    await samuel.waitForSelector('[data-online-show="people"]', { timeout: 15000 });
    await samuel.locator('[data-online-show="people"]').click();
    await samuel.waitForSelector('[data-online-team-person="Kofi"]', { timeout: 15000 });
    check('Media’s list: "Moving to Protocol after …"', /Moving to Protocol after \w{3} \d{1,2} \w{3}/.test(await samuel.locator('[data-online-team-person="Kofi"]').innerText()));
    await readable(samuel, 'A team with someone moving on');
    check(
      'the database won’t put him in a new Media place',
      (() => {
        try {
          sql(
            `insert into public.assignments (event_id, team_id, position_id, member_id) select '${soon}', t.id, p.id, '${kofiId}' from public.teams t join public.positions p on p.team_id = t.id where t.name = 'Media' and p.name = 'Camera 1'`,
          );
          return false;
        } catch {
          return true;
        }
      })(),
    );

    // ---- On a phone
    await daniel.setViewportSize({ width: 390, height: 844 });
    await go(daniel, '#/online/groups');
    await daniel.waitForSelector('[data-online-group="All workers"]', { timeout: 15000 });
    await readable(daniel, 'Groups on a phone');
    await noSideways(daniel, 'Groups on a phone');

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
