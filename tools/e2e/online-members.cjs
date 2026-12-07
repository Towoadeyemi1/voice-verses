// Voice Verses Online, part 4c: the members' app (approved mock-ups docs/design/members-app.html and
// docs/design/sunday-week.html; D60), against a local copy of Supabase with Storage
// (tools/e2e/online-stack.cjs). The booth (Electron) puts Grace Chapel online and keeps a sermon
// (recording-seed.cjs) with a week of devotional Write with AI drafted. On After the service the
// week waits until the sermon is checked; an edited day is checked again; Publish the week sends
// the sermon's sound to Storage, the sermon and only the checked days. Pastor Daniel opens the
// church's page in Voice Verses Online → Members (closed until opened), sets its morning and opens
// it. A member's phone opens the link with no account: This week (today's day, Hear Pastor say it,
// Done for today kept), the days so far and when the next comes, never a day before its morning;
// Sermons by points, chapters that move the sound, notes and transcript. Closing the page or a new
// link shows nothing; Remove takes the sermon and its sound off. Every word readable; no sideways
// scrolling on a phone. ~3 minutes.
//   ELECTRON_BUILD=true npx vite build && xvfb-run -a -s "-screen 0 3840x1600x24" node tools/e2e/online-members.cjs
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { chromium } = require('playwright');
const { ROOT, OUT, launch, setBounds, check, done } = require('./lib.cjs');
const { auditContrast } = require('../checks/check-contrast.cjs');
const onlineStack = require('./online-stack.cjs');
const { ID } = require('./recording-seed.cjs');
const { seedWeek } = require('./members-seed.cjs');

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
  const sql = (q) => stack.psql(q).trim();
  const browser = await chromium.launch();
  const pageErrors = [];
  const open = async (name, size) => {
    const ctx = await browser.newContext({ viewport: size, deviceScaleFactor: 1, isMobile: size.width < 500, hasTouch: size.width < 500, serviceWorkers: 'block' });
    await ctx.addInitScript((c) => localStorage.setItem('voice-verses-online-config', JSON.stringify(c)), config);
    const page = await ctx.newPage();
    page.on('pageerror', (e) => pageErrors.push(`${name}: ${e.message}`));
    return page;
  };
  const until = async (fn, tries = 60) => {
    for (let i = 0; i < tries; i++) {
      if (await fn()) return true;
      await new Promise((r) => setTimeout(r, 250));
    }
    return fn();
  };

  // The booth's recording: the sermon trimmed to 1:58–8:10, with the week drafted
  const profile = path.join(OUT, 'profile-online-members');
  fs.rmSync(profile, { recursive: true, force: true });
  const dir = seedWeek(profile);
  const preachedAt = JSON.parse(fs.readFileSync(path.join(dir, 'meta.json'), 'utf8')).startedAt;

  let app;
  try {
    const launched = await launch('online-members', { keep: true });
    app = launched.app;
    const { win, errors } = launched;
    await setBounds(app, 1440, 1000);

    // Not connected: After the service says how
    await win.evaluate(() => (location.hash = '#/after-the-service'));
    await win.waitForSelector('[data-publish-connect]', { timeout: 20000 });
    check('without Voice Verses Online, the week says to connect in Settings', /isn’t connected to Voice Verses Online/.test(await win.locator('[data-publish-connect]').locator('..').innerText()));

    // The booth puts Grace Chapel online (as in online-start)
    await win.evaluate((c) => localStorage.setItem('voice-verses-online-config', JSON.stringify(c)), config);
    await win.evaluate(() => (location.hash = '#/settings'));
    await win.waitForTimeout(300);
    await win.evaluate(() => (location.hash = '#/settings?pane=online'));
    await win.waitForSelector('[data-online-email]', { timeout: 15000 });
    let t = Date.now();
    await win.locator('[data-online-email]').fill('daniel@gracechapel.example');
    await win.locator('[data-online-send]').click();
    await win.waitForSelector('[data-online-code]', { timeout: 15000 });
    await win.locator('[data-online-code]').fill(await stack.codeFor('daniel@gracechapel.example', t));
    await win.waitForSelector('[data-online-signed-in]', { timeout: 15000 });
    await win.locator('[data-online-church-name]').fill('Grace Chapel');
    await win.locator('[data-online-your-name]').fill('Pastor Daniel');
    await win.locator('[data-online-put-online]').click();
    await win.waitForSelector('[data-online-page="connected"]', { timeout: 20000 });

    // After the service: the week it becomes
    await win.evaluate(() => (location.hash = '#/after-the-service'));
    await win.waitForSelector('[data-week-strip]', { timeout: 20000 });
    await win.waitForTimeout(800);
    check('the week: the sermon now, then a card for each day', (await win.locator('[data-week-day]').count()) === 8);
    check('“6 of 8 checked”: the sermon isn’t yet', /6 of 8 checked/.test(await win.locator('[data-week-checked]').innerText()), await win.locator('[data-week-checked]').innerText());
    check('Publish the week waits until the sermon is checked', await win.locator('[data-publish-week]').isDisabled());
    const words = await win.locator('[data-publish-words]').innerText();
    check(
      'it says what publishing does, and that the page is closed',
      /Members get the sermon now, and each checked day at 6:00 on its morning\. 1 day isn’t checked, so it stays here\. Your church’s page is closed/.test(words),
      words,
    );
    const sermonCard = await win.locator('[data-week-sermon]').innerText();
    check('the sermon by its points, with the verses in each', /6 min[\s\S]*Point 1: Hope holds us[\s\S]*1 verse[\s\S]*Point 2: Hope does not put us to shame/.test(sermonCard), sermonCard);
    await win.locator('[data-week-looks-good="0"]').click();
    await win.waitForTimeout(300);
    check(
      'the sermon checked: 7 of 8, and Publish the week is ready',
      /7 of 8 checked/.test(await win.locator('[data-week-checked]').innerText()) && (await win.locator('[data-publish-week]').isEnabled()),
    );

    // A day: its moment in the sermon, edited, checked again
    await win.locator('[data-week-day="3"]').click();
    const day3 = await win.locator('[data-week-edit="3"]').innerText();
    check('a day shows where Pastor said its scripture', /Wednesday · Day 3 of 7[\s\S]*from 3:03[\s\S]*Romans 5:5 as the booth showed it/i.test(day3), day3);
    check(
      '…and the phone shows what members see that morning',
      /Wednesday · Day 3[\s\S]*Not ashamed[\s\S]*Hear Pastor say it · 0:45[\s\S]*on Wednesday at 6:00/i.test(await win.locator('[data-week-phone]').innerText()),
    );
    await win.locator('[data-week-edit-button]').click();
    await win.locator('[data-week-title]').fill('Never put to shame');
    check('editing a day unchecks it', /6 of 8 checked/.test(await win.locator('[data-week-checked]').innerText()));
    await win.locator('[data-week-looks-good="3"]').click();
    check('…and it is checked again', /7 of 8 checked/.test(await win.locator('[data-week-checked]').innerText()));
    await readable(win, 'The week it becomes');
    await win.locator('[data-week-strip]').scrollIntoViewIfNeeded();
    await win.screenshot({ path: `${OUT}/online-members-1-week.png` });

    // Publish the week
    await win.locator('[data-publish-week]').click();
    await until(async () => /Publish again/.test(await win.locator('[data-publish-week]').innerText()), 240);
    check('Publish the week publishes, then offers to publish again', /Publish again/.test(await win.locator('[data-publish-week]').innerText()));
    const sermon = JSON.parse(
      sql('select row_to_json(s) from (select id, title, seconds, audio_path, jsonb_array_length(chapters) chapters, jsonb_array_length(transcript) lines, notes from public.sermons) s') || 'null',
    );
    check(
      'the sermon is in Voice Verses Online, with its chapters, notes and the words between the handles',
      sermon?.title === 'An anchor for the soul' && sermon.seconds === 372 && sermon.chapters === 3 && sermon.lines === 5 && sermon.notes?.points?.length === 2,
      JSON.stringify(sermon),
    );
    const days = JSON.parse(sql("select coalesce(json_agg(json_build_object('day', day, 'on', shows_on, 'title', title, 'clip', clip_at) order by day), '[]') from public.devotionals"));
    check('only the checked days went, the edit with them', days.map((d) => d.day).join(',') === '1,2,3,4,5,6' && days[2].title === 'Never put to shame', JSON.stringify(days.map((d) => d.day)));
    const monday = new Date(preachedAt);
    monday.setHours(0, 0, 0, 0);
    monday.setDate(monday.getDate() + ((8 - monday.getDay()) % 7 || 7));
    const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    check('day 1 shows the Monday after the sermon', days[0]?.on === iso(monday), `${days[0]?.on} vs ${iso(monday)}`);
    check('each day knows where in the sermon its scripture was said', days[0].clip === 23 && days[2].clip === 183 && days[4].clip === null, JSON.stringify(days.map((d) => d.clip)));
    const audio = await fetch(`${stack.url}/storage/v1/object/public/sermons/${sermon.audio_path.split('/').map(encodeURIComponent).join('/')}`);
    const bytes = Buffer.from(await audio.arrayBuffer());
    check(
      'the sermon’s sound is an MP3 in the church’s own folder',
      audio.ok && sermon.audio_path.startsWith(sql('select id from public.churches') + '/') && (bytes.slice(0, 3).toString() === 'ID3' || bytes[0] === 0xff) && bytes.length > 20000,
      `${audio.status} ${bytes.length}`,
    );
    check('…the plain sermon, without a welcome or closing (6 min 12 s, not the whole recording)', bytes.length > 372 * 3500 && bytes.length < 372 * 9500, String(bytes.length));
    const keptReview = () => JSON.parse(fs.readFileSync(path.join(dir, 'session.json'), 'utf8')).review;
    await until(() => !!keptReview().published, 40);
    const kept = keptReview();
    check('the booth remembers it was published', kept.published?.days === 6 && kept.published.sermonId === sermon.id && kept.episodeChecked === true);

    // Pastor Daniel: Voice Verses Online → Members
    const daniel = await open('Daniel', { width: 1440, height: 1000 });
    await daniel.goto(`${stack.site}/#/online`);
    await daniel.waitForSelector('[data-online-email]', { timeout: 20000 });
    t = Date.now();
    await daniel.locator('[data-online-email]').fill('daniel@gracechapel.example');
    await daniel.locator('[data-online-send]').click();
    await daniel.waitForSelector('[data-online-code]', { timeout: 15000 });
    await daniel.locator('[data-online-code]').fill(await stack.codeFor('daniel@gracechapel.example', t));
    await daniel.waitForSelector('[data-online-home]', { timeout: 20000 });
    await daniel.locator('.on-tabs a', { hasText: 'Members' }).click();
    await daniel.waitForSelector('[data-members-page]', { timeout: 15000 });
    check('the church’s page starts closed', (await daniel.locator('[data-members-page]').getAttribute('data-members-page')) === 'closed');
    const link = (await daniel.locator('[data-members-link]').innerText()).trim();
    const code = link.split('/c/')[1];
    check('its link is the church’s address with a code of its own', link.startsWith(`${stack.site}/#/c/`) && /^[a-z0-9]{6,32}$/.test(code), link);
    check('the published sermon is listed with its days', /An anchor for the soul[\s\S]*6 days of devotional/.test(await daniel.locator('[data-members-published]').innerText()));

    // A member's phone, before the page is open: nothing
    const phone = await open('Member', { width: 390, height: 844 });
    await phone.goto(`${stack.site}/#/c/${code}`);
    await phone.waitForSelector('.vvs', { timeout: 20000 });
    await phone.waitForTimeout(1200);
    check(
      'a closed page shows nothing of the church',
      /This link doesn’t open a church’s page/.test(await phone.locator('body').innerText()) && !/An anchor/.test(await phone.locator('body').innerText()),
    );

    // Opened, at 7:00 in the morning
    await daniel.locator('[data-members-morning]').selectOption('07:00');
    await daniel.locator('[data-members-open]').click();
    await until(async () => (await daniel.locator('[data-members-page]').getAttribute('data-members-page')) === 'open');
    check('Open to members, with the morning kept', sql('select open::text || morning::text from public.church_pages') === 'true07:00:00');
    await readable(daniel, 'Your church’s page');
    await daniel.screenshot({ path: `${OUT}/online-members-2-admin.png` });

    // The week so far: days 1–3 have come, 4 is tomorrow (dates moved so the test runs any day)
    sql("update public.churches set time_zone = 'UTC'; update public.church_pages set morning = '00:00'");
    sql("update public.devotionals set shows_on = (now() at time zone 'UTC')::date + (day - 3)");
    await phone.reload();
    await phone.waitForSelector('[data-members-app]', { timeout: 20000 });
    await phone.waitForSelector('[data-members-day], [data-members-week-empty]', { timeout: 15000 });
    check(
      'the page opens with no account, offering to go on the home screen',
      (await phone.locator('[data-members-add-home]').count()) === 1 && /Grace Chapel/.test(await phone.locator('[data-members-home]').innerText()),
    );
    check(
      'today’s day: Day 3 of 6, with its scripture',
      (await phone.locator('[data-members-day="3"]').count()) === 1 &&
        /Day 3 of 6[\s\S]*Never put to shame[\s\S]*And hope maketh not ashamed[\s\S]*Romans 5:5/i.test(await phone.locator('[data-members-day="3"]').innerText()),
    );
    check('Hear Pastor say it is there', (await phone.locator('[data-members-hear]').count()) === 1);
    const earlier = await phone.locator('[data-members-earlier]').innerText();
    check(
      'the days so far, never one before its morning',
      /An anchor in the storm[\s\S]*Sure and stedfast[\s\S]*Never put to shame/.test(earlier) && !/Love poured out/.test(await phone.locator('body').innerText()),
      earlier,
    );
    check('when the next one comes, in words', /Tomorrow’s comes at 0:00\./.test(await phone.locator('.mb-next').innerText()));
    const served = JSON.parse(sql(`select public.members_page('${code}')::text`));
    check('…and the page’s data holds no later day either', served.week.days.length === 3 && served.week.total === 6 && !JSON.stringify(served).includes('Love poured out'));
    await phone.locator('[data-members-done]').click();
    check('Done for today', (await phone.locator('[data-members-done]').getAttribute('aria-pressed')) === 'true');
    await phone.reload();
    await phone.waitForSelector('[data-members-day="3"]', { timeout: 15000 });
    check('…kept on the phone', (await phone.locator('[data-members-done]').getAttribute('aria-pressed')) === 'true');
    await phone.locator('[data-members-home] button', { hasText: 'Not now' }).click();
    check('Not now puts the home-screen card away', (await phone.locator('[data-members-home]').count()) === 0);
    await readable(phone, 'This week on a phone');
    await noSideways(phone, 'This week');
    await phone.screenshot({ path: `${OUT}/online-members-3-week.png` });

    // An earlier day
    await phone.locator('[data-members-earlier] .mb-row').first().click();
    await phone.waitForSelector('[data-members-day="1"]', { timeout: 10000 });
    check('an earlier day opens', /An anchor in the storm[\s\S]*Which hope we have/.test(await phone.locator('[data-members-day="1"]').innerText()));

    // Sermons by points
    await phone.locator('[data-members-tab="sermons"]').click();
    await phone.waitForSelector('[data-members-sermon="An anchor for the soul"]', { timeout: 10000 });
    await phone.locator('[data-members-sermon="An anchor for the soul"]').click();
    await phone.waitForSelector('[data-members-chapters]', { timeout: 15000 });
    const chapters = await phone.locator('[data-members-chapters]').innerText();
    check(
      'the sermon by its points, with the verses in each',
      /Opening[\s\S]*1 verse[\s\S]*Point 1: Hope holds us[\s\S]*1 verse[\s\S]*Point 2: Hope does not put us to shame/.test(chapters),
      chapters,
    );
    const ready = await until(() => phone.evaluate(() => (document.querySelector('audio')?.readyState ?? 0) >= 1), 60);
    check('its sound loads from Storage', ready);
    await phone.locator('[data-members-chapter="Point 2: Hope does not put us to shame"]').click();
    await phone.waitForTimeout(500);
    const at = await phone.evaluate(() => document.querySelector('audio')?.currentTime ?? 0);
    check('a chapter moves the sound to its point', at >= 190 && at < 200, String(at));
    await phone.evaluate(() => document.querySelector('audio')?.pause());
    await phone.locator('[data-members-show="notes"]').click();
    check('the notes: points and scriptures', /Hope holds us[\s\S]*Hebrews 6:19/.test(await phone.locator('[data-members-notes]').innerText()));
    await phone.locator('[data-members-show="transcript"]').click();
    const transcript = await phone.locator('[data-members-transcript]').innerText();
    check('the transcript, only the words between the handles', /An anchor does not stop the wind/.test(transcript) && !/Lift your hands/.test(transcript));
    check('the week from this sermon is with it', (await phone.locator('[data-members-sermon-days]').count()) === 1);
    await readable(phone, 'A sermon on a phone');
    await noSideways(phone, 'A sermon');
    await phone.screenshot({ path: `${OUT}/online-members-4-sermon.png` });

    // Closed, then a new link
    await daniel.locator('[data-members-open]').click();
    await until(async () => (await daniel.locator('[data-members-page]').getAttribute('data-members-page')) === 'closed');
    await phone.goto(`${stack.site}/#/c/${code}`);
    await phone.reload();
    await phone.waitForTimeout(1500);
    check('closing the page shows members nothing', /This link doesn’t open a church’s page/.test(await phone.locator('body').innerText()));
    await daniel.locator('[data-members-open]').click();
    await daniel.locator('[data-members-new-link]').click();
    await daniel.locator('[data-members-new-link-yes]').click();
    await until(async () => !(await daniel.locator('[data-members-link]').innerText()).includes(code));
    const code2 = (await daniel.locator('[data-members-link]').innerText()).trim().split('/c/')[1];
    check('a new link is made once asked', code2 && code2 !== code);
    check('…the old one shows nothing, the new one opens', sql(`select public.members_page('${code}') is null`) === 't' && sql(`select public.members_page('${code2}') is not null`) === 't');

    // Remove: the sermon and its sound come off
    await daniel.locator('[data-members-remove]').click();
    await daniel.locator('[data-members-remove-yes]').click();
    await until(async () => sql('select count(*) from public.sermons') === '0');
    check('Remove takes the sermon and its days off', sql('select count(*) from public.sermons') === '0' && sql('select count(*) from public.devotionals') === '0');
    const gone = await fetch(`${stack.url}/storage/v1/object/public/sermons/${sermon.audio_path}`);
    check('…and its sound', !gone.ok, String(gone.status));

    check('no errors in the booth window', errors.filter((e) => !/Failed to load resource/.test(e)).length === 0, errors.join(' | '));
    check('no errors on the pages', pageErrors.length === 0, pageErrors.join(' | '));
  } finally {
    if (app) await app.close().catch(() => {});
    await browser.close().catch(() => {});
    await stack.stop();
  }
  void ID;
  done();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
