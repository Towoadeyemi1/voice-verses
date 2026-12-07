// Branches (where sermons go, part C3b; approved mock-up docs/design/where-sermons-go.html screen 2;
// D62), against a local copy of Supabase with Storage (tools/e2e/online-stack.cjs). The booth
// (Electron) puts Grace Chapel online, makes Our podcast and keeps a sermon (members-seed.cjs).
// Settings → Online: one place needs no branch; adding North campus makes this booth the main
// church's. Settings → Podcast shows where each branch's sermons go: one podcast for the whole
// church (North waits for the main church to approve), a branch set by itself (Youth church to
// Podbean and Spotify: some of each), each branch its own. The booth moved to North campus follows
// its part (set by the church's admin, not removable here), sends its sermon to wait for the main
// church with its branch named, and can't approve it; back at the main church it approves. The
// licence's limit stops more branches; a branch is removed. Every word readable. ~2 minutes.
//   ELECTRON_BUILD=true npx vite build && xvfb-run -a -s "-screen 0 3840x1600x24" node tools/e2e/online-branches.cjs
const fs = require('fs');
const path = require('path');
const { OUT, launch, setBounds, check, done } = require('./lib.cjs');
const { auditContrast } = require('../checks/check-contrast.cjs');
const onlineStack = require('./online-stack.cjs');
const { seedWeek } = require('./members-seed.cjs');

const readable = async (page, label) => {
  // A toast fading in or out is caught mid-fade: wait for it to go first
  for (let i = 0; i < 40 && (await page.locator('[data-sonner-toast]').count()); i++) await page.waitForTimeout(250);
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

(async () => {
  const stack = await onlineStack.start({});
  const config = { url: stack.url, anonKey: stack.anonKey };
  const sql = (q) => stack.psql(q).trim();
  const until = async (fn, tries = 80) => {
    for (let i = 0; i < tries; i++) {
      if (await fn()) return true;
      await new Promise((r) => setTimeout(r, 250));
    }
    return fn();
  };
  const placesOf = (name) => sql(`select places::text from public.branches where name = '${name}'`);

  const profile = path.join(OUT, 'profile-online-branches');
  fs.rmSync(profile, { recursive: true, force: true });
  seedWeek(profile);
  const sermons = path.join(OUT, 'online-branches-sermons');
  fs.rmSync(sermons, { recursive: true, force: true });
  fs.mkdirSync(sermons, { recursive: true });

  let app;
  try {
    const launched = await launch('online-branches', { keep: true });
    app = launched.app;
    const { win, errors } = launched;
    await setBounds(app, 1440, 1000);
    await win.evaluate(
      (folder) =>
        localStorage.setItem(
          'podcast-settings',
          JSON.stringify({
            author: 'Grace Chapel',
            places: [
              { id: 'computer', kind: 'computer', name: 'This computer', folder, start: '', end: '', on: true },
              { id: 'ours', kind: 'ours', name: '', start: '', end: '', on: true, publish: true },
            ],
          }),
        ),
      sermons,
    );
    const go = async (hash, selector) => {
      await win.evaluate((h) => (location.hash = h), hash);
      await win.waitForSelector(selector, { timeout: 20000 });
    };
    const pick = async (trigger, option) => {
      await win.locator(trigger).click();
      await win.getByRole('option', { name: option, exact: true }).click();
    };

    // The booth puts Grace Chapel online and makes Our podcast
    await win.evaluate((c) => localStorage.setItem('voice-verses-online-config', JSON.stringify(c)), config);
    await go('#/settings?pane=online', '[data-online-email]');
    const t = Date.now();
    await win.locator('[data-online-email]').fill('daniel@gracechapel.example');
    await win.locator('[data-online-send]').click();
    await win.waitForSelector('[data-online-code]', { timeout: 15000 });
    await win.locator('[data-online-code]').fill(await stack.codeFor('daniel@gracechapel.example', t));
    await win.waitForSelector('[data-online-signed-in]', { timeout: 15000 });
    await win.locator('[data-online-church-name]').fill('Grace Chapel');
    await win.locator('[data-online-your-name]').fill('Pastor Daniel');
    await win.locator('[data-online-put-online]').click();
    await win.waitForSelector('[data-online-page="connected"]', { timeout: 20000 });
    await go('#/settings?pane=podcast', '[data-make-podcast]');
    await win.locator('[data-make-podcast]').click();
    await win.waitForSelector('[data-podcast-words]', { timeout: 15000 });
    check('no branches: Settings → Podcast shows none', (await win.locator('[data-branches]').count()) === 0);

    // Settings → Online: one place needs no branch; North campus added
    await go('#/settings?pane=online', '[data-booth-branches]');
    check(
      'one place: no branch needed, and how to add one',
      /One place\?[\s\S]*You don’t need branches[\s\S]*this booth becomes the main church’s/.test(await win.locator('[data-booth-branches]').innerText()),
    );
    await win.locator('[data-branch-name]').fill('North campus');
    await win.locator('[data-add-branch]').click();
    await win.waitForSelector('[data-branch="North campus"]', { timeout: 15000 });
    check('the main church is made, and this booth is at it', sql(`select b.name || '|' || b.is_main from public.booths x join public.branches b on b.id = x.branch_id`) === 'Main church|true');
    check('…sending where it sends now: Our podcast published, and this computer', placesOf('Main church') === '[{"kind": "ours", "publish": true}, {"kind": "computer"}]', placesOf('Main church'));
    check('North campus sends to Our podcast, waiting for the main church', placesOf('North campus') === '[{"kind": "ours", "publish": false}]', placesOf('North campus'));
    const list = await win.locator('[data-booth-branches]').innerText();
    check('the branches listed, the main church and this booth marked', /This booth is at[\s\S]*Main church[\s\S]*Main church[\s\S]*This booth[\s\S]*North campus/.test(list), list);
    await win.locator('[data-branch-name]').fill('Youth church');
    await win.locator('[data-add-branch]').click();
    await win.waitForSelector('[data-branch="Youth church"]', { timeout: 15000 });
    await readable(win, 'Branches in Settings → Online');

    // Settings → Podcast: where each branch's sermons go
    await go('#/settings?pane=podcast', '[data-branches]');
    await until(async () => (await win.locator('[data-branch-card]').count()) === 3);
    check('a card for each branch', (await win.locator('[data-branch-card]').count()) === 3);
    check('one podcast for the whole church, as set', (await win.locator('[data-branches] [role="radio"][aria-checked="true"]').innerText()) === 'One podcast for the whole church');
    check(
      'the main church: this computer, published',
      /Main church[\s\S]*This computer[\s\S]*Our podcast[\s\S]*Grace Chapel Sermons · published/.test(await win.locator('[data-branch-card="Main church"]').innerText()),
    );
    check(
      'North campus waits for the main church to approve',
      /Our podcast[\s\S]*Grace Chapel Sermons · waits for the main church to approve/.test(await win.locator('[data-branch-card="North campus"]').innerText()),
    );

    // Youth church set by itself: Podbean published and Spotify made ready
    await win.locator('[data-branch-change="Youth church"]').click();
    const youth = win.locator('[data-branch-card="Youth church"]');
    await youth.locator('[data-branch-kind="ours"]').click();
    await youth.locator('[data-branch-kind="podbean"]').click();
    await pick('[data-branch-card="Youth church"] [data-branch-publish="podbean"]', 'Published at once');
    await youth.locator('[data-branch-kind="spotify"]').click();
    await youth.locator('[data-branch-save]').click();
    await until(async () => /podbean/.test(placesOf('Youth church')));
    check('Youth church: Podbean published, Spotify for Creators', placesOf('Youth church') === '[{"kind": "podbean", "publish": true}, {"kind": "spotify"}]', placesOf('Youth church'));
    await until(async () => (await win.locator('[data-branches] [role="radio"][aria-checked="true"]').innerText()) === 'Some of each');
    check('…now some of each', (await win.locator('[data-branches] [role="radio"][aria-checked="true"]').innerText()) === 'Some of each');
    check('…and its card says how each goes', /Podbean[\s\S]*published[\s\S]*Spotify for Creators[\s\S]*made ready/.test(await youth.innerText()));
    await readable(win, 'Where each branch’s sermons go');
    await win.locator('[data-branches]').scrollIntoViewIfNeeded();
    await win.screenshot({ path: `${OUT}/online-branches-1-podcast.png` });

    // Each branch its own: North keeps its sermons on its computer
    await win.locator('[data-branches] [role="radio"]', { hasText: 'Each branch its own' }).click();
    await until(async () => placesOf('North campus') === '[{"kind": "computer"}]');
    check('each its own: North campus keeps its sermons on its computer', placesOf('North campus') === '[{"kind": "computer"}]');
    await until(async () => /This computer only/.test(await win.locator('[data-branch-card="North campus"]').innerText()));
    check('…“This computer only · saved, no internet needed”', /This computer only[\s\S]*saved, no internet needed/.test(await win.locator('[data-branch-card="North campus"]').innerText()));
    check('…Youth church keeps its own', placesOf('Youth church') === '[{"kind": "podbean", "publish": true}, {"kind": "spotify"}]');
    await win.locator('[data-branches] [role="radio"]', { hasText: 'One podcast for the whole church' }).click();
    await until(async () => placesOf('Youth church') === '[{"kind": "ours", "publish": false}]');
    check('one podcast again: every branch to Our podcast, this computer kept where it was', placesOf('North campus') === '[{"kind": "ours", "publish": false}, {"kind": "computer"}]' && placesOf('Youth church') === '[{"kind": "ours", "publish": false}]');

    // The booth at North campus follows its part
    await go('#/settings?pane=online', '[data-booth-branch]');
    await pick('[data-booth-branch]', 'North campus');
    await until(async () => sql(`select b.name from public.booths x join public.branches b on b.id = x.branch_id`) === 'North campus');
    await go('#/settings?pane=podcast', '[data-podcast-place="ours"]');
    await until(async () => /Set for North campus/.test(await win.locator('[data-podcast-place="ours"]').innerText()));
    const place = await win.locator('[data-podcast-place="ours"]').innerText();
    check('its Our podcast is set by the church: waiting for an admin, for North campus', /waiting for an admin to approve it[\s\S]*Set for North campus by the church’s admin/.test(place), place);
    check('…and isn’t removed or changed here', !/Remove|Published at once/.test(place));
    check('the card for North campus says “This computer”', /North campus[\s\S]*This computer/.test(await win.locator('[data-branch-card="North campus"]').innerText()));

    await go('#/after-the-service', '[data-send-episode]');
    await until(async () => /waiting for an admin to approve it/.test(await win.locator('[data-place="ours"]').innerText()));
    await win.locator('[data-send-episode]').scrollIntoViewIfNeeded();
    await win.locator('[data-send]').click();
    await win.waitForFunction(() => /Send to/.test(document.querySelector('[data-send]')?.textContent ?? ''), null, { timeout: 90000 });
    check('North’s sermon sent to wait for the main church', /✓ Sent to be approved/.test(await win.locator('[data-place="ours"]').innerText()));
    check('…marked with its branch', sql(`select e.state || '|' || b.name from public.episodes e join public.branches b on b.id = e.branch_id`) === 'waiting|North campus');
    await go('#/settings?pane=podcast', '[data-episode]');
    const latest = await win.locator('[data-episode]').first().innerText();
    check(
      'Latest at North: the branch named, waiting for the main church, no Approve here',
      /North campus ·[\s\S]*Waits for the main church/.test(latest) && (await win.locator('[data-approve]').count()) === 0,
      latest,
    );

    // Back at the main church: Approve
    await go('#/settings?pane=online', '[data-booth-branch]');
    await pick('[data-booth-branch]', 'Main church');
    await until(async () => sql(`select b.name from public.booths x join public.branches b on b.id = x.branch_id`) === 'Main church');
    await go('#/settings?pane=podcast', '[data-episode]');
    await until(async () => (await win.locator('[data-approve]').count()) === 1);
    await win.locator('[data-approve]').click();
    await until(async () => sql('select state from public.episodes') === 'published');
    check('the main church approves it: published', sql('select state from public.episodes') === 'published');
    check('the main church’s booth publishes its own again', /published at once/.test(await win.locator('[data-podcast-place="ours"]').innerText()));
    await win.screenshot({ path: `${OUT}/online-branches-2-approved.png` });

    // The licence's limit, and removing a branch
    sql(`update public.churches set branch_limit = 3`);
    await go('#/settings?pane=podcast', '[data-podcast-page]');
    await go('#/settings?pane=online', '[data-booth-branches]');
    await until(async () => /your licence allows/.test(await win.locator('[data-booth-branches]').innerText()));
    check(
      'at the limit: said, and Add a branch waits',
      /3 of 3 branches your licence allows[\s\S]*Your church’s licence allows 3 branches\. Ask Voice Verses about more\./.test(await win.locator('[data-booth-branches]').innerText()) &&
        (await win.locator('[data-add-branch]').isDisabled()),
    );
    await win.locator('[data-remove-branch="Youth church"]').click();
    await win.locator('[data-remove-branch-yes]').click();
    await until(async () => sql('select count(*) from public.branches') === '2' && (await win.locator('[data-branch="Youth church"]').count()) === 0);
    check('a branch removed', sql('select count(*) from public.branches') === '2' && (await win.locator('[data-branch="Youth church"]').count()) === 0);
    check('the main church can’t be removed here', (await win.locator('[data-remove-branch="Main church"]').count()) === 0);
    await win.locator('[data-booth-branches]').scrollIntoViewIfNeeded();
    await win.screenshot({ path: `${OUT}/online-branches-3-online.png` });

    check('no errors in the booth window', errors.filter((e) => !/Failed to load resource/.test(e)).length === 0, errors.join(' | '));
  } finally {
    if (app) await app.close().catch(() => {});
    await stack.stop();
  }
  done();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
