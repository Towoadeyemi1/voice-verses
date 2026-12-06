// Voice Verses Online, part 1 (approved mock-up docs/design/online-start.html, D53), against a local copy
// of Supabase (tools/e2e/online-stack.cjs: its own Postgres, Auth and REST images, the migrations, an
// email catcher). The booth (Electron) puts Grace Chapel online by email code and connects; its services
// go online by themselves (never samples, never past 8 weeks); People invites by a pasted list; Tobi joins
// on a phone from the invitation's button (the web build, at phone size); Kemi asks with the church's
// link and is let in; someone without a phone is added; Tobi is made an admin; Peter's invitation is sent
// again and taken back; Tobi leaves; the booth signs out. Wrong codes said in words; every word readable;
// no sideways scrolling on a phone. ~3 minutes (the Docker images start first).
//   ELECTRON_BUILD=true npx vite build && xvfb-run -a -s "-screen 0 3840x1600x24" node tools/e2e/online-start.cjs
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { chromium } = require('playwright');
const { ROOT, OUT, launch, setBounds, check, done } = require('./lib.cjs');
const { auditContrast } = require('../checks/check-contrast.cjs');
const onlineStack = require('./online-stack.cjs');

const readable = async (page, label) => {
  const res = await auditContrast(page);
  const fails = res.filter((r) => !r.pass);
  check(`${label}: every word readable`, fails.length === 0, fails.map((f) => `${f.ratio.toFixed(2)} "${f.text}"`).slice(0, 5).join(' | '));
};
const noSideways = async (page, label) => check(`${label}: no sideways scrolling`, await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));

(async () => {
  // The web build the phones open, at /app/ like the church's address
  const web = path.join(OUT, 'online-web');
  fs.rmSync(web, { recursive: true, force: true });
  execFileSync('npx', ['vite', 'build', '--outDir', web, '--emptyOutDir', '--logLevel', 'error'], { cwd: ROOT, env: { ...process.env, VITE_BASE_PATH: '/app/', ELECTRON_BUILD: '' }, stdio: 'inherit' });

  const stack = await onlineStack.start({ staticDir: web });
  const config = { url: stack.url, anonKey: stack.anonKey };
  const browser = await chromium.launch();
  const phone = async (name) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
    await ctx.addInitScript((c) => localStorage.setItem('voice-verses-online-config', JSON.stringify(c)), config);
    const page = await ctx.newPage();
    page.on('pageerror', (e) => console.log(`  [${name} page error] ${e.message}`));
    return page;
  };
  let app;
  try {
    const launched = await launch('online-start');
    app = launched.app;
    const { win, errors } = launched;
    await setBounds(app, 1440, 1000);

    // Not set up: said in words, and the booth works as before
    await win.evaluate(() => (location.hash = '#/settings?pane=online'));
    await win.waitForSelector('[data-online-page]', { timeout: 15000 });
    check('without Voice Verses Online set up, Settings says it isn’t open yet', /isn’t open yet[\s\S]*works as it does now without it/.test(await win.locator('[data-online-page="not-open"]').innerText()));

    // A service in 3 days, one in 20 weeks (too far), and the samples (never sent)
    const inDays = (n) => new Date(Date.now() + n * 86_400_000).toISOString();
    await win.evaluate(
      ({ near, far }) =>
        new Promise((res) => {
          const r = indexedDB.open('cornerstone-bible-db');
          r.onsuccess = () => {
            const t = r.result.transaction('services', 'readwrite');
            const store = t.objectStore('services');
            const q = store.getAll();
            q.onsuccess = () => {
              const sample = q.result.find((x) => x.sample) ?? q.result[0];
              const make = (id, name, date) => Object.assign(JSON.parse(JSON.stringify(sample)), { id, name, date: new Date(date), startTime: '10:00', sample: false, isTemplate: false, type: 'Sunday service' });
              store.put(make('svc-near', 'Sunday Celebration', near));
              store.put(make('svc-far', 'Harvest Thanksgiving', far));
            };
            t.oncomplete = () => res(true);
          };
        }),
      { near: inDays(3), far: inDays(140) },
    );

    await win.evaluate((c) => localStorage.setItem('voice-verses-online-config', JSON.stringify(c)), config);
    await win.evaluate(() => (location.hash = '#/settings'));
    await win.waitForTimeout(300);
    await win.evaluate(() => (location.hash = '#/settings?pane=online'));
    await win.waitForSelector('[data-online-page="put-online"]', { timeout: 15000 });
    const page = win.locator('[data-online-page]');
    check('Settings → Voice Verses Online: Put your church online, in three steps', /Put your church online[\s\S]*1 · Your email[\s\S]*2 · The code[\s\S]*3 · Your church/.test(await page.innerText()));
    check('…optional, and off until turned on', /Optional, and off until you turn it on/.test(await page.innerText()));
    check('step 3 waits for signing in', await win.locator('[data-online-put-online]').isDisabled());
    await readable(win, 'Put your church online');
    await win.screenshot({ path: `${OUT}/online-1-put-online.png` });

    // Step 1: a wrong email, then the right one
    await win.locator('[data-online-email]').fill('daniel@');
    await win.locator('[data-online-send]').click();
    await win.waitForTimeout(300);
    check('an email that isn’t one is said in words', /Type your email/.test(await win.locator('[data-online-step="email"]').innerText()));
    let t = Date.now();
    await win.locator('[data-online-email]').fill('daniel@gracechapel.example');
    await win.locator('[data-online-send]').click();
    await win.waitForSelector('[data-online-code]', { timeout: 15000 });
    const code = await stack.codeFor('daniel@gracechapel.example', t);
    const mail = await stack.mailFor('daniel@gracechapel.example', t);
    check('the code is emailed, with a button that signs in on that device', mail.subject === 'Your code for Voice Verses Online' && /#\/online\/welcome\?token_hash=/.test(mail.link ?? ''));
    check('step 2 names the email it was sent to', /Type the 6 digits sent to daniel@gracechapel\.example/.test(await win.locator('[data-online-step="code"]').innerText()));
    const wrong = code === '000000' ? '111111' : '000000';
    await win.locator('[data-online-code]').fill(wrong);
    await win.waitForSelector('[data-online-step="code"] .on-problem', { timeout: 10000 });
    check('a wrong code is said in words', /That code isn’t right, or it’s more than an hour old/.test(await win.locator('[data-online-step="code"]').innerText()));
    await win.locator('[data-online-code]').fill(code);
    await win.waitForSelector('[data-online-signed-in]', { timeout: 15000 });
    check('the right code signs in; step 3 opens', !(await win.locator('[data-online-put-online]').isDisabled()));

    await win.locator('[data-online-church-name]').fill('Grace Chapel');
    await win.locator('[data-online-your-name]').fill('Pastor Daniel');
    check('the button names the church', (await win.locator('[data-online-put-online]').innerText()) === 'Put Grace Chapel online');
    await win.locator('[data-online-put-online]').click();
    await win.waitForSelector('[data-online-page="connected"]', { timeout: 20000 });
    await win.waitForSelector('[data-online-in-touch="yes"]', { timeout: 20000 });
    const connected = await win.locator('[data-online-page="connected"]').innerText();
    check('Grace Chapel is online, the booth connected (screen 2)', /Grace Chapel is online[\s\S]*Signed in as Pastor Daniel · super admin/.test(connected));
    check('…in touch, with the time', /✓ In touch · \d/.test(connected));
    check('…services go online by themselves; the words stay here', /Services go online by themselves[\s\S]*The words of songs and scriptures stay here/.test(connected));
    await readable(win, 'The booth, connected');
    await win.screenshot({ path: `${OUT}/online-2-connected.png` });

    // What went online: the service in 3 days, not the far one, not the samples, and no words
    let events = [];
    for (let i = 0; i < 30; i++) {
      events = JSON.parse(stack.psql("select coalesce(json_agg(json_build_object('t', title, 'k', kind, 'b', booth_service_id, 'booth', booth_id is not null)), '[]') from public.events").trim());
      if (events.length) break;
      await win.waitForTimeout(500);
    }
    check('the booth’s service went online with its type, from this booth', events.length === 1 && events[0].t === 'Sunday Celebration' && events[0].k === 'Sunday service' && events[0].b === 'svc-near' && events[0].booth, JSON.stringify(events));
    check('…only names, times, types and the run sheet: no columns for songs or scriptures', stack.psql("select string_agg(column_name, ',' order by column_name) from information_schema.columns where table_schema = 'public' and table_name = 'events'").trim() === 'booth_id,booth_service_id,church_id,ends_at,id,kind,parts,starts_at,title,updated_at');
    const keys = stack.psql("select coalesce(string_agg(distinct k, ',' order by k), '') from public.events, jsonb_array_elements(coalesce(parts, '[]')) p, jsonb_object_keys(p) k").trim();
    check('…the run sheet holds each part’s name, what it holds by title and its times (D55)', keys === '' || keys === 'about,minutes,name,section,start', keys);
    check('the booth is one of the church’s booths, by this computer’s name', stack.psql('select count(*) from public.booths').trim() === '1');

    // People: invite by a pasted list
    await win.locator('[data-online-open]').click();
    await win.waitForSelector('[data-online-home]', { timeout: 15000 });
    await win.locator('.on-tabs a', { hasText: 'People' }).click();
    await win.waitForSelector('[data-online-people] [data-online-person]', { timeout: 15000 });
    check('People lists Pastor Daniel, joined, super admin, you', /Pastor Daniel[\s\S]*super admin · you · joined/.test(await win.locator('[data-online-person="Pastor Daniel"]').innerText()));
    await win.locator('[data-online-invite-text]').fill('Tobi, tobi@example.org\nBrother Peter <peter@example.org>\nSister Agnes\ntobi@example.org');
    await win.waitForTimeout(200);
    const problems = await win.locator('[data-online-invite-problems]').innerText();
    check('a line with no email, and an email twice, are said in words', /Sister Agnes: No email on this line/.test(problems) && /tobi@example\.org: This email is in the list twice/.test(problems));
    check('the button counts the invitations', (await win.locator('[data-online-send-invites]').innerText()) === 'Send 2 invitations');
    t = Date.now();
    await win.locator('[data-online-send-invites]').click();
    await win.waitForSelector('[data-online-sent]', { timeout: 20000 });
    check('each invitation is said as sent', /Tobi: invitation sent to tobi@example\.org[\s\S]*Brother Peter: invitation sent to peter@example\.org/.test(await win.locator('[data-online-sent]').innerText()));
    const invite = await stack.mailFor('tobi@example.org', t);
    check('Tobi’s email: Pastor Daniel invites you to serve at Grace Chapel, with Join and a code', /Pastor Daniel invites you to serve at Grace Chapel/.test(invite.body) && /Join Grace Chapel/.test(invite.body) && /\b\d{6}\b/.test(invite.body) && /type=invite/.test(invite.link ?? ''));
    await win.waitForSelector('[data-online-person="Tobi"][data-status="invited"]', { timeout: 10000 });
    check('Tobi: not joined yet, with Send again', /Not joined yet[\s\S]*Send again/.test(await win.locator('[data-online-person="Tobi"]').innerText()));
    await win.locator('[data-online-add-name]').fill('Mama Comfort');
    await win.locator('[data-online-add]').click();
    await win.waitForSelector('[data-online-person="Mama Comfort"]', { timeout: 10000 });
    check('someone without a phone is added; Pastor Daniel answers for them', /Mama Comfort[\s\S]*no phone: Pastor Daniel answers for them[\s\S]*Added by a leader/.test(await win.locator('[data-online-person="Mama Comfort"]').innerText()));
    const joinLink = await win.locator('[data-online-join-link]').getAttribute('data-online-join-link');
    check('the church’s join link, with its QR code', /#\/online\/join\/[0-9a-f]{32}$/.test(joinLink ?? '') && (await win.locator('.on-qr img').count()) === 1);
    await readable(win, 'People');
    await win.screenshot({ path: `${OUT}/online-3-people.png` });

    // Tobi joins on a phone, from the invitation's button
    const tobi = await phone('Tobi');
    await tobi.goto(invite.link);
    await tobi.waitForSelector('[data-online-tips]', { timeout: 20000 });
    check('Tobi’s phone: signed in by the button, then Keep it on your home screen', /Keep it on your home screen[\s\S]*iPhone[\s\S]*Add to Home Screen[\s\S]*Android/.test(await tobi.locator('[data-online-tips]').innerText()));
    await readable(tobi, 'Phone: Keep it on your home screen');
    await noSideways(tobi, 'Phone: Keep it on your home screen');
    await tobi.screenshot({ path: `${OUT}/online-4-phone-tips.png` });
    await tobi.locator('[data-online-tips-done]').click();
    await tobi.waitForSelector('[data-online-home]');
    check('…then You’re in Grace Chapel', /You’re in Grace Chapel/.test(await tobi.locator('[data-online-home]').innerText()));
    check('a volunteer has no People tab', (await tobi.locator('.on-tabs a', { hasText: 'People' }).count()) === 0);
    await readable(tobi, 'Phone: home');
    await noSideways(tobi, 'Phone: home');

    // The booth sees Tobi joined; Peter's invitation sent again, then taken back
    await win.evaluate(() => (location.hash = '#/online'));
    await win.waitForTimeout(300);
    await win.evaluate(() => (location.hash = '#/online/people'));
    await win.waitForSelector('[data-online-person="Tobi"][data-status="joined"]', { timeout: 15000 });
    check('People shows Tobi joined', true);
    const before = stack.mailsTo('peter@example.org').length;
    await win.locator('[data-online-person="Brother Peter"] [data-online-send-again]').click();
    for (let i = 0; i < 40 && stack.mailsTo('peter@example.org').length === before; i++) await win.waitForTimeout(150);
    check('Send again emails Peter again', stack.mailsTo('peter@example.org').length === before + 1);
    await win.locator('[data-online-person="Brother Peter"] [data-online-withdraw]').click();
    await win.waitForSelector('[data-online-person="Brother Peter"]', { state: 'detached', timeout: 10000 });
    check('Take back removes Peter’s invitation', true);

    // Kemi asks with the church's link, on her phone; she is let in
    const kemi = await phone('Kemi');
    await kemi.goto(joinLink.replace(/^https?:\/\/[^#]*/, `${stack.site}/`));
    await kemi.waitForSelector('[data-online-join]', { timeout: 20000 });
    check('the join link names the church before signing in', /Join Grace Chapel/.test(await kemi.locator('[data-online-join]').innerText()));
    t = Date.now();
    await kemi.locator('[data-online-email]').fill('kemi@example.org');
    await kemi.locator('[data-online-send]').click();
    await kemi.locator('[data-online-code]').fill(await stack.codeFor('kemi@example.org', t));
    await kemi.waitForSelector('[data-online-join-name]', { timeout: 15000 });
    await kemi.locator('[data-online-join-name]').fill('Kemi');
    await kemi.locator('[data-online-ask]').click();
    await kemi.waitForSelector('[data-online-asked]', { timeout: 15000 });
    check('Kemi asked to join; a leader lets her in', /You asked to join Grace Chapel[\s\S]*A leader lets you in/.test(await kemi.locator('[data-online-asked]').innerText()));
    await readable(kemi, 'Phone: asked to join');
    await noSideways(kemi, 'Phone: asked to join');
    await win.evaluate(() => (location.hash = '#/online'));
    await win.waitForTimeout(300);
    await win.evaluate(() => (location.hash = '#/online/people'));
    await win.waitForSelector('[data-online-person="Kemi"][data-status="asked"]', { timeout: 15000 });
    check('People: Kemi asked with the church’s link, with Let Kemi in and No', /Asked to join with the church’s link[\s\S]*Let Kemi in[\s\S]*No/.test(await win.locator('[data-online-person="Kemi"]').innerText()));
    await win.locator('[data-online-person="Kemi"] [data-online-let-in]').click();
    await win.waitForSelector('[data-online-person="Kemi"][data-status="joined"]', { timeout: 15000 });
    await kemi.locator('[data-online-asked] button').click();
    await kemi.waitForSelector('[data-online-home]', { timeout: 15000 });
    check('let in, Kemi’s phone opens Grace Chapel', /You’re in Grace Chapel/.test(await kemi.locator('[data-online-home]').innerText()));

    // Roles: Tobi made an admin, then sees People
    await win.locator('[data-online-person="Tobi"] [data-online-change]').click();
    await win.locator('[data-online-more] [data-online-role="admin"]').click();
    await win.waitForSelector('[data-online-person="Tobi"] >> text=admin ·', { timeout: 10000 });
    check('a super admin makes Tobi an admin', /admin · joined/.test(await win.locator('[data-online-person="Tobi"]').innerText()));
    await tobi.reload();
    await tobi.waitForSelector('.on-tabs', { timeout: 15000 });
    check('…and Tobi’s phone now has People', (await tobi.locator('.on-tabs a', { hasText: 'People' }).count()) === 1);
    await tobi.locator('.on-tabs a', { hasText: 'People' }).click();
    await tobi.waitForSelector('[data-online-people] [data-online-person]', { timeout: 15000 });
    await readable(tobi, 'Phone: People');
    await noSideways(tobi, 'Phone: People');
    await tobi.screenshot({ path: `${OUT}/online-5-phone-people.png`, fullPage: true });

    // Tobi leaves; the booth signs out
    await tobi.getByRole('link', { name: 'Me', exact: true }).click();
    await tobi.locator('[data-online-leave]').click();
    check('Leave asks once', /Leave Grace Chapel[\s\S]*Stay/.test(await tobi.locator('[data-online-me]').innerText()));
    await tobi.locator('[data-online-leave-yes]').click();
    await tobi.waitForSelector('[data-online-email]', { timeout: 15000 });
    check('Tobi left: his phone signs out', true);
    check('…his name stays, as left', stack.psql("select status from public.members where name = 'Tobi'").trim() === 'left');

    await win.evaluate(() => (location.hash = '#/settings?pane=online'));
    await win.waitForSelector('[data-online-page="connected"]', { timeout: 15000 });
    await win.locator('[data-online-sign-out]').click();
    check('signing the booth out asks once', (await win.locator('[data-online-sign-out-yes]').count()) === 1);
    await win.locator('[data-online-sign-out-yes]').click();
    await win.waitForSelector('[data-online-page="put-online"]', { timeout: 15000 });
    check('…and Grace Chapel stays online without this booth', stack.psql('select count(*) from public.booths').trim() === '0' && stack.psql('select count(*) from public.churches').trim() === '1');
    check('the booth’s sign-in was kept locked, not in the window’s storage', !(await win.evaluate(() => Object.keys(localStorage).some((k) => /session/i.test(k) && /voice-verses-online/.test(k)))));
    check('no errors in the booth window', errors.filter((e) => !/Failed to load resource/.test(e)).length === 0, errors.join(' | '));
  } catch (e) {
    console.error(e);
    console.log(stack.logs());
    check('ran to the end', false, String(e && e.message));
  } finally {
    await browser.close().catch(() => {});
    if (app) await app.close().catch(() => {});
    await stack.stop();
  }
  done();
})();
