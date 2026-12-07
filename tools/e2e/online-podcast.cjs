// Our podcast (where sermons go, part C3a; approved mock-up docs/design/where-sermons-go.html
// screens 3 and 4; D61), against a local copy of Supabase with Storage (tools/e2e/online-stack.cjs).
// The booth (Electron) puts Grace Chapel online and keeps a sermon (members-seed.cjs). Settings →
// Podcast adds Our podcast, makes it ("Grace Chapel Sermons"), gives it a cover (any picture made
// square, 1400 pixels and up) and the church office's email; Add it for Spotify shows each step with
// that email and marks it listed. After the service sends the episode there with its welcome: it is
// in Storage and in the feed podcast apps read (RSS with Apple's tags, its file the right size).
// Waiting for approval keeps it out of the feed until Approve; Take it off takes it and its sound
// off. Every word readable. ~2 minutes.
//   ELECTRON_BUILD=true npx vite build && xvfb-run -a -s "-screen 0 3840x1600x24" node tools/e2e/online-podcast.cjs
const fs = require('fs');
const path = require('path');
const { OUT, launch, setBounds, check, done } = require('./lib.cjs');
const { auditContrast } = require('../checks/check-contrast.cjs');
const onlineStack = require('./online-stack.cjs');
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
  const feedOf = async (code) => {
    const r = await fetch(`${stack.url}/functions/v1/feed?p=${code}`);
    return { status: r.status, type: r.headers.get('content-type') || '', text: await r.text() };
  };

  const profile = path.join(OUT, 'profile-online-podcast');
  fs.rmSync(profile, { recursive: true, force: true });
  seedWeek(profile);
  const sermons = path.join(OUT, 'online-podcast-sermons');
  fs.rmSync(sermons, { recursive: true, force: true });
  fs.mkdirSync(sermons, { recursive: true });

  let app;
  try {
    const launched = await launch('online-podcast', { keep: true });
    app = launched.app;
    const { win, errors } = launched;
    await setBounds(app, 1440, 1000);
    await app.evaluate(({ shell }) => {
      globalThis.opened = [];
      shell.openExternal = async (url) => void globalThis.opened.push(url);
    });
    await win.evaluate(
      (folder) =>
        localStorage.setItem(
          'podcast-settings',
          JSON.stringify({ author: 'Grace Chapel', places: [{ id: 'computer', kind: 'computer', name: 'This computer', folder, start: '', end: '', on: true }] }),
        ),
      sermons,
    );

    // Not connected yet: Our podcast says where to connect
    await win.evaluate(() => (location.hash = '#/settings?pane=podcast'));
    await win.waitForSelector('[data-podcast-page]', { timeout: 15000 });
    check('Our podcast is offered first among the places', (await win.locator('[data-add-places] button').first().innerText()).trim() === 'Our podcast');
    await win.locator('[data-add-place="ours"]').click();
    await win.waitForSelector('[data-our-connect]', { timeout: 10000 });
    check('not connected: it says to connect in Settings → Online', /Connect this computer to Voice Verses Online/.test(await win.locator('[data-our-podcast]').innerText()));
    check('the place says how it goes', /Kept for you by Voice Verses Online, published at once/.test(await win.locator('[data-podcast-place="ours"]').innerText()));

    // The booth puts Grace Chapel online (as in online-start)
    await win.evaluate((c) => localStorage.setItem('voice-verses-online-config', JSON.stringify(c)), config);
    await win.evaluate(() => (location.hash = '#/settings?pane=online'));
    await win.waitForSelector('[data-online-email]', { timeout: 15000 });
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

    // Make our podcast
    await win.evaluate(() => (location.hash = '#/settings?pane=podcast'));
    await win.waitForSelector('[data-make-podcast]', { timeout: 15000 });
    const hero = await win.locator('[data-our-podcast]').innerText();
    check('no podcast yet: what it is, and where it is listed', /No podcast yet\? We keep it for you[\s\S]*Apple Podcasts, Spotify, YouTube Music and Amazon Music/.test(hero), hero);
    await win.locator('[data-make-podcast]').click();
    await win.waitForSelector('[data-podcast-words]', { timeout: 15000 });
    check('made as “Grace Chapel Sermons”, from Grace Chapel', sql(`select title || '|' || author from public.podcasts`) === 'Grace Chapel Sermons|Grace Chapel');
    const code = sql('select code from public.podcasts');
    check('…with the link podcast apps read', (await win.locator('[data-feed-link]').innerText()).trim() === `${stack.url}/functions/v1/feed?p=${code}`);

    // The cover (a wide picture, made square) and words
    const png = await win.evaluate(() => {
      const c = document.createElement('canvas');
      c.width = 1800;
      c.height = 1200;
      const g = c.getContext('2d');
      const grad = g.createLinearGradient(0, 0, 1800, 1200);
      grad.addColorStop(0, '#7c2d12');
      grad.addColorStop(1, '#f59e0b');
      g.fillStyle = grad;
      g.fillRect(0, 0, 1800, 1200);
      g.fillStyle = '#fff';
      g.font = 'bold 220px sans-serif';
      g.fillText('Grace', 560, 640);
      return c.toDataURL('image/png').split(',')[1];
    });
    const coverFile = path.join(OUT, 'online-podcast-cover.png');
    fs.writeFileSync(coverFile, Buffer.from(png, 'base64'));
    await win.locator('[data-cover-file]').setInputFiles(coverFile);
    await until(async () => sql('select cover_path is not null from public.podcasts') === 't');
    const coverPath = sql('select cover_path from public.podcasts');
    const cover = await fetch(`${stack.url}/storage/v1/object/public/sermons/${coverPath}`);
    const coverBytes = Buffer.from(await cover.arrayBuffer());
    const sof = coverBytes.indexOf(Buffer.from([0xff, 0xc0]));
    const [h, w] = sof > 0 ? [coverBytes.readUInt16BE(sof + 5), coverBytes.readUInt16BE(sof + 7)] : [0, 0];
    check(
      'the cover: a JPEG in the church’s folder',
      cover.ok && coverBytes[0] === 0xff && coverBytes[1] === 0xd8 && coverPath.startsWith(`${sql('select id from public.churches')}/podcast/cover-`),
      coverPath,
    );
    check('…made square, 1400 pixels across as podcast apps ask', w === 1400 && h === 1400, `${w}x${h}`);
    await win.locator('[data-podcast-email]').fill('office@gracechapel');
    check(
      'an email that isn’t one is said under the field, and Save waits',
      /doesn’t look like an email/.test(await win.locator('[data-podcast-words]').innerText()) && (await win.locator('[data-save-podcast]').isDisabled()),
    );
    await win.locator('[data-podcast-email]').fill('office@gracechapel.example');
    await win.locator('[data-podcast-description]').fill('Sunday sermons from Grace Chapel: the Bible preached plainly, for every day of the week.');
    await win.locator('[data-save-podcast]').click();
    await until(async () => sql('select owner_email from public.podcasts') === 'office@gracechapel.example');
    check('the words saved', sql('select owner_email from public.podcasts') === 'office@gracechapel.example' && /preached plainly/.test(sql('select description from public.podcasts')));
    await win.waitForSelector('[data-our-cover]', { timeout: 10000 });
    const head = await win.locator('[data-our-head]').innerText();
    check('the head: the name, kept for you, no sermons yet', /Grace Chapel Sermons[\s\S]*Kept for you by Voice Verses Online · no sermons yet/.test(head), head);

    // Where people listen: Spotify, step by step
    const listen = await win.locator('[data-listen]').allInnerTexts();
    check(
      'where people listen: the four, each to add once',
      listen.length === 4 && /Apple Podcasts[\s\S]*About 2 minutes, once\. We show you each step\.[\s\S]*Add it/.test(listen[0]) && /Amazon Music[\s\S]*About 2 minutes, once\./.test(listen[3]),
      listen.join(' | '),
    );
    await win.locator('[data-add-listen="spotify"]').click();
    const steps = await win.locator('[data-listen-steps="spotify"]').innerText();
    check('Spotify’s steps, with the email the code goes to', /Spotify for Creators[\s\S]*paste the podcast’s link[\s\S]*Spotify emails a code to office@gracechapel\.example/.test(steps), steps);
    check('…and that it needs one episode first', /needs one episode in it first/.test(steps));
    await win.locator('[data-listen-open]').click();
    check('Open Spotify opens Spotify for Creators', (await app.evaluate(() => globalThis.opened)).includes('https://creators.spotify.com/'));
    await win.locator('[data-listen-copy]').click();
    check('the podcast’s link is copied', (await win.evaluate(() => navigator.clipboard.readText())) === `${stack.url}/functions/v1/feed?p=${code}`);
    await win.locator('[data-listen-done="spotify"]').click();
    await until(async () => sql(`select listed ? 'spotify' from public.podcasts`) === 't');
    await until(async () => /Listed since/.test(await win.locator('[data-listen="spotify"]').innerText()));
    check('It’s listed: Spotify marked listed since today', /Spotify[\s\S]*Listed since \d+ [A-Z][a-z]+[\s\S]*✓ Listed/.test(await win.locator('[data-listen="spotify"]').innerText()));
    await readable(win, 'Our podcast');
    await win.locator('[data-our-podcast]').scrollIntoViewIfNeeded();
    await win.screenshot({ path: `${OUT}/online-podcast-1-settings.png` });

    // The feed before any episode
    let feed = await feedOf(code);
    check('the feed answers podcast apps without signing in', feed.status === 200 && /application\/rss\+xml/.test(feed.type), `${feed.status} ${feed.type}`);
    check(
      '…with the podcast, its email and cover, and no episodes yet',
      /<title>Grace Chapel Sermons<\/title>/.test(feed.text) &&
        /<itunes:email>office@gracechapel\.example<\/itunes:email>/.test(feed.text) &&
        /<itunes:image href="[^"]+cover-/.test(feed.text) &&
        !/<item>/.test(feed.text),
    );
    check('a made-up link finds nothing', (await feedOf('nothing1nothing1')).status === 404);

    // After the service: send the episode there
    await win.evaluate(() => (location.hash = '#/after-the-service'));
    await win.waitForSelector('[data-send-episode]', { timeout: 20000 });
    await until(async () => /kept for you by Voice Verses Online/.test(await win.locator('[data-place="ours"]').innerText()));
    const ours = await win.locator('[data-place="ours"]').innerText();
    check('Send the episode: Our podcast, published at once', /Our podcast[\s\S]*kept for you by Voice Verses Online, published at once/.test(ours), ours);
    await win.locator('[data-send-episode]').scrollIntoViewIfNeeded();
    await win.locator('[data-send]').click();
    await win.waitForFunction(() => /Send to/.test(document.querySelector('[data-send]')?.textContent ?? ''), null, { timeout: 90000 });
    const sent = await win.locator('[data-place="ours"]').innerText();
    check('it says where it went and where people hear it', /In “Grace Chapel Sermons”, published: people hear it on Spotify[\s\S]*✓ Published/.test(sent), sent);
    check(
      '…and a copy is kept in the church’s folder too',
      fs.readdirSync(sermons).some((f) => /for Our podcast\)\.mp3$/.test(f)),
      fs.readdirSync(sermons).join(' | '),
    );
    const ep = sql(`select state || '|' || bytes || '|' || seconds || '|' || audio_path from public.episodes`).split('|');
    check('the episode: published, its size and length', ep[0] === 'published' && Number(ep[1]) > 100000 && Number(ep[2]) >= 370 && /\/podcast\/.+\.mp3$/.test(ep[3]), ep.join(' | '));
    feed = await feedOf(code);
    const enclosure = feed.text.match(/<enclosure url="([^"]+)" length="(\d+)" type="audio\/mpeg"\/>/);
    check('it is in the feed', (feed.text.match(/<item>/g) ?? []).length === 1 && /<itunes:duration>\d+:\d{2}<\/itunes:duration>/.test(feed.text) && !!enclosure);
    const audio = enclosure ? await fetch(enclosure[1].replace(/&amp;/g, '&')) : null;
    const audioBytes = audio ? Buffer.from(await audio.arrayBuffer()) : Buffer.alloc(0);
    check(
      '…its sound plays from the link, the size the feed says',
      !!audio?.ok && audioBytes.length === Number(enclosure?.[2]) && Number(enclosure?.[2]) === Number(ep[1]),
      `${audio?.status} ${audioBytes.length} vs ${enclosure?.[2]}`,
    );
    check('…an MP3', audioBytes.slice(0, 3).toString() === 'ID3' || (audioBytes[0] === 0xff && (audioBytes[1] & 0xe0) === 0xe0));
    check('the description carries the chapters', /Chapters/.test(feed.text));
    await readable(win, 'Send the episode');
    await win.screenshot({ path: `${OUT}/online-podcast-2-sent.png` });

    // Take it off, then send again to wait for approval
    await win.evaluate(() => (location.hash = '#/settings?pane=podcast'));
    await win.waitForSelector('[data-episode]', { timeout: 15000 });
    check('Latest: the episode, published', /✓ Published/.test(await win.locator('[data-episode]').first().innerText()));
    check('the head counts it', /Kept for you by Voice Verses Online · 1 sermon/.test(await win.locator('[data-our-head]').innerText()));
    await win.locator('[data-episode] [data-take-off]').first().click();
    await win.locator('[data-take-off-yes]').click();
    await until(async () => sql('select count(*) from public.episodes') === '0');
    check('Take it off: out of the podcast', sql('select count(*) from public.episodes') === '0');
    const gone = await fetch(`${stack.url}/storage/v1/object/public/sermons/${ep[3]}`);
    check('…and its sound', !gone.ok, String(gone.status));
    check('…and out of the feed', !/<item>/.test((await feedOf(code)).text));

    await win.locator('[data-podcast-place="ours"] [role="switch"]').first().click();
    check('the place now waits for an admin to approve each one', /waiting for an admin to approve it/.test(await win.locator('[data-podcast-place="ours"]').innerText()));
    await win.evaluate(() => (location.hash = '#/after-the-service'));
    await win.waitForSelector('[data-send-episode]', { timeout: 20000 });
    await until(async () => /waiting for an admin to approve it/.test(await win.locator('[data-place="ours"]').innerText()));
    await win.locator('[data-place="computer"] button[role="checkbox"]').click();
    await win.locator('[data-send]').click();
    await win.waitForFunction(() => /Send to/.test(document.querySelector('[data-send]')?.textContent ?? ''), null, { timeout: 90000 });
    const waiting = await win.locator('[data-place="ours"]').innerText();
    check('sent to be approved', /waiting for an admin to approve it in Settings → Podcast[\s\S]*✓ Sent to be approved/.test(waiting), waiting);
    check('…not in the feed yet', sql(`select state from public.episodes`) === 'waiting' && !/<item>/.test((await feedOf(code)).text));
    await win.evaluate(() => (location.hash = '#/settings?pane=podcast'));
    await win.waitForSelector('[data-approve]', { timeout: 15000 });
    await win.screenshot({ path: `${OUT}/online-podcast-3-approve.png` });
    await win.locator('[data-approve]').click();
    await until(async () => sql(`select state from public.episodes`) === 'published');
    check('Approve: published, and in the feed', sql(`select state from public.episodes`) === 'published' && ((await feedOf(code)).text.match(/<item>/g) ?? []).length === 1);
    await until(async () => (await win.locator('[data-approve]').count()) === 0);
    check('…Latest shows it published', /✓ Published/.test(await win.locator('[data-episode]').first().innerText()));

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
