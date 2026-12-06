// Sent straight to the podcast host (1.19.40, part C2; approved mock-up docs/design/where-sermons-go.html,
// screens 1 and 3), against a stand-in for the hosts (tools/e2e/podcast-hosts-standin.cjs), with a
// seeded sermon: Settings → Podcast connects Buzzsprout (a wrong token said in words, then the right one,
// its podcast chosen, Published) and Podbean (client ID and secret, as a draft); Transistor left
// unconnected is made ready as before; After the service sends to all at once, with how far it has got;
// the hosts get the same MP3 that is saved, with the title, description and chapters; a refusal is said
// in words with the file still ready to put up by hand; Disconnect asks once and removes the key; the
// key never reaches the window. Every word readable. ~60 s.
//   xvfb-run -a -s "-screen 0 3840x1600x24" node tools/e2e/podcast-hosts.cjs
const fs = require('fs');
const path = require('path');
const { OUT, launch, setBounds, check, done } = require('./lib.cjs');
const { auditContrast } = require('../checks/check-contrast.cjs');
const { seed } = require('./recording-seed.cjs');
const standin = require('./podcast-hosts-standin.cjs');

(async () => {
  const hosts = await standin.start({ storeDelay: 1500 });
  process.env.VV_TEST_PODCAST_BASE = hosts.base;
  const profile = path.join(OUT, 'profile-podcast-hosts');
  fs.rmSync(profile, { recursive: true, force: true });
  seed(profile);
  const work = path.join(OUT, 'hosts');
  fs.rmSync(work, { recursive: true, force: true });
  const sermons = path.join(work, 'Sermons');

  const { app, win, errors } = await launch('podcast-hosts', { keep: true });
  await setBounds(app, 1440, 1000);
  await app.evaluate(({ shell }) => {
    globalThis.opened = [];
    shell.openExternal = async (url) => void globalThis.opened.push(url);
  });
  await win.evaluate((folder) => {
    localStorage.setItem(
      'podcast-settings',
      JSON.stringify({
        author: 'Grace Chapel',
        places: [
          { id: 'computer', kind: 'computer', name: 'This computer', folder, start: '', end: '', on: true },
          { id: 'bz', kind: 'buzzsprout', name: 'Buzzsprout', url: 'https://www.buzzsprout.com/', start: '', end: '', on: true },
          { id: 'pb', kind: 'podbean', name: 'Podbean', url: 'https://www.podbean.com/', start: '', end: '', on: true },
          { id: 'tr', kind: 'transistor', name: 'Transistor', url: 'https://dashboard.transistor.fm/', start: '', end: '', on: true },
        ],
      }),
    );
  }, sermons);
  const place = (id) => win.locator(`[data-podcast-place="${id}"]`);
  const settings = () => win.evaluate(() => JSON.parse(localStorage.getItem('podcast-settings')));

  // Settings → Podcast
  await win.evaluate(() => (location.hash = '#/settings?pane=podcast'));
  await win.waitForSelector('[data-podcast-page]', { timeout: 15000 });
  await win.waitForTimeout(800);
  check('a host not connected says so, and that it is made ready meanwhile', /Not connected yet: saved, and made ready/.test(await place('bz').innerText()));
  check('…with the approved Connect form: the token, where to find it, kept here and only sent there', /Connect Buzzsprout[\s\S]*Buzzsprout’s API token[\s\S]*your profile, then API[\s\S]*only ever sent to Buzzsprout/.test(await place('bz').locator('[data-host-connect]').innerText()));
  check('Podbean asks for its client ID and secret', (await place('pb').locator('[data-host-field]').count()) === 2);

  // A wrong token, then the right one
  await place('bz').locator('[data-host-field="0"]').fill('not-the-token');
  await place('bz').locator('[data-connect-host]').click();
  await win.waitForSelector('[data-podcast-place="bz"] [data-field-problem]', { timeout: 10000 });
  check('a wrong token is said in words, under the field', /Buzzsprout didn’t accept the key\. Check it in Settings → Podcast/.test(await place('bz').locator('[data-field-problem]').innerText()));
  check('…and not kept', (await win.evaluate(() => window.voiceVerses.podcast.hostsConnected())).buzzsprout === false);
  await place('bz').locator('[data-host-field="0"]').fill(standin.KEYS.buzzsprout);
  await place('bz').locator('[data-connect-host]').click();
  await win.waitForSelector('[data-podcast-place="bz"] [data-host-connected]', { timeout: 10000 });
  await win.waitForTimeout(600);
  check('the right token connects, and lists the podcasts there', (await place('bz').locator('[data-host-podcast] option').allInnerTexts()).join(' | ') === 'Grace Chapel Sermons | Youth Nights');
  check('…the first chosen, as a draft to check', /Sent straight to “Grace Chapel Sermons” on Buzzsprout, as a draft to check\./.test(await place('bz').innerText()));
  await place('bz').locator('[data-host-podcast]').selectOption({ label: 'Youth Nights' });
  await place('bz').getByRole('radio', { name: 'Published' }).click();
  await win.waitForTimeout(300);
  let s = await settings();
  check('the podcast chosen and Published are kept', s.places[1].podcastId === '112' && s.places[1].podcastTitle === 'Youth Nights' && s.places[1].publish === true);
  check('…and the token is not kept with them', !JSON.stringify(s).includes(standin.KEYS.buzzsprout));

  await place('pb').locator('[data-host-field="0"]').fill(standin.KEYS.podbean[0]);
  await place('pb').locator('[data-host-field="1"]').fill(standin.KEYS.podbean[1]);
  await place('pb').locator('[data-connect-host]').click();
  await win.waitForSelector('[data-podcast-place="pb"] [data-host-connected]', { timeout: 10000 });
  await win.waitForTimeout(400);
  check('Podbean connects with its client ID and secret', /Sent straight to “Grace Chapel Podcast” on Podbean, as a draft to check\./.test(await place('pb').innerText()));
  let res = await auditContrast(win);
  let fails = res.filter((r) => !r.pass);
  check('Settings → Podcast with hosts connected: every word readable', fails.length === 0, fails.map((f) => `${f.ratio.toFixed(2)} "${f.text}"`).join(' | '));
  await place('tr').scrollIntoViewIfNeeded();
  await win.screenshot({ path: `${OUT}/podcast-hosts-settings.png` });

  // The window can't send requests with a host's key
  const refused = await win.evaluate(() => window.voiceVerses.secrets.fetch('buzzsprout', { url: '/api/podcasts.json', method: 'GET', headers: [] }).then(() => '', (e) => String(e)));
  check('the window can’t send requests with a host’s key', /only used to send episodes/.test(refused), refused);

  // After the service: sent straight to two hosts, made ready for the third
  await win.evaluate(() => (location.hash = '#/after-the-service'));
  await win.waitForSelector('[data-send-episode]', { timeout: 15000 });
  await win.waitForTimeout(1000);
  const listed = await win.locator('[data-places]').innerText();
  check('each host says how it is sent', /Buzzsprout[\s\S]*straight to “Youth Nights”, published[\s\S]*Podbean[\s\S]*straight to “Grace Chapel Podcast”, as a draft to check[\s\S]*Transistor[\s\S]*you put it up there in 3 steps/.test(listed), listed);
  await win.locator('[data-send-episode]').scrollIntoViewIfNeeded();
  await win.locator('[data-send]').click();
  let sawSending = false;
  for (let i = 0; i < 240; i++) {
    if (!sawSending) sawSending = (await win.locator('[data-sending]').count()) > 0;
    if (/Send to/.test((await win.locator('[data-send]').innerText()) || '') && (await win.locator('[data-get-ready="tr"]').count())) break;
    await win.waitForTimeout(150);
  }
  await win.waitForTimeout(500);
  const after = await win.locator('[data-places]').innerText();
  check('Buzzsprout: ✓ Published; Podbean: ✓ Sent as a draft; Transistor: Get it ready', /Buzzsprout[\s\S]*✓ Published[\s\S]*Podbean[\s\S]*✓ Sent as a draft[\s\S]*Transistor[\s\S]*Get it ready/.test(after), after);
  check('…saying how far it had got while sending', sawSending);
  check('a host it went to says where, in words', /In “Youth Nights” on Buzzsprout · a copy kept on this computer/.test(after) && /In “Grace Chapel Podcast” on Podbean, as a draft until someone publishes it there/.test(after), after);
  const files = fs.existsSync(sermons) ? fs.readdirSync(sermons) : [];
  const bzFile = files.find((f) => /\(for Buzzsprout\)\.mp3$/.test(f));
  const bzEp = hosts.episodes.find((e) => e.kind === 'buzzsprout');
  const pbEp = hosts.episodes.find((e) => e.kind === 'podbean');
  check('Buzzsprout got the very MP3 that was saved, to the podcast chosen, published', !!bzFile && !!bzEp && bzEp.podcast === '112' && bzEp.published && Buffer.compare(bzEp.audio, fs.readFileSync(path.join(sermons, bzFile))) === 0, files.join(' | '));
  check('…with the title, the church and the chapters', bzEp && bzEp.title === (await win.locator('[data-episode-title]').inputValue()) && bzEp.artist === 'Grace Chapel' && bzEp.chapters.length >= 3 && /Chapters<br>0:00 Opening/.test(bzEp.description), JSON.stringify(bzEp?.chapters));
  check('Podbean got it as a draft, with its chapters', pbEp && !pbEp.published && pbEp.audio?.length > 100_000 && pbEp.chapters.length >= 3);
  check('nothing went to Transistor, which isn’t connected', !hosts.episodes.some((e) => e.kind === 'transistor'));
  check('the keys went only to their own hosts', hosts.requests.filter((r) => r.kind === 'store').every((r) => !r.headers.authorization && !r.headers['x-api-key']));
  await win.locator('[data-place="pb"] button[aria-label^="Open it on"]').click();
  await win.waitForTimeout(300);
  check('Open goes to the episode’s page on Podbean', (await app.evaluate(() => globalThis.opened)).some((u) => /grace\.podbean\.example\/e\//.test(u)));
  res = await auditContrast(win);
  fails = res.filter((r) => !r.pass);
  check('After the service, sent: every word readable', fails.length === 0, fails.map((f) => `${f.ratio.toFixed(2)} "${f.text}"`).join(' | '));
  await win.screenshot({ path: `${OUT}/podcast-hosts-sent.png` });

  // A refusal: said in words, and still ready to put up by hand
  await win.evaluate(() => {
    const st = JSON.parse(localStorage.getItem('podcast-settings'));
    st.places = st.places.map((p) => (p.id === 'bz' ? { ...p, podcastId: '999', on: true } : { ...p, on: false }));
    localStorage.setItem('podcast-settings', JSON.stringify(st));
    window.dispatchEvent(new CustomEvent('podcast-settings-changed'));
  });
  await win.waitForTimeout(800);
  await win.locator('[data-send]').click();
  await win.waitForFunction(() => /couldn’t find that podcast/.test(document.querySelector('[data-place="bz"]')?.textContent ?? ''), null, { timeout: 60000 });
  await win.waitForTimeout(400);
  check('a refusal says why, in words, with Not done', /Not done/.test(await win.locator('[data-place="bz"]').innerText()) && /Buzzsprout couldn’t find that podcast\. Choose it again in Settings → Podcast\./.test(await win.locator('[data-place="bz"]').innerText()));
  check('…and the saved file can still be put up by hand', (await win.locator('[data-get-ready="bz"]').count()) === 1);
  await win.locator('[data-get-ready="bz"]').click();
  await win.waitForSelector('[data-get-ready-dialog]');
  check('…Get it ready says it couldn’t be sent straight there', /couldn’t be sent straight there/.test(await win.locator('[data-get-ready-dialog]').innerText()));
  await win.keyboard.press('Escape');

  // Disconnect asks once and removes the key
  await win.evaluate(() => (location.hash = '#/settings?pane=podcast'));
  await win.waitForSelector('[data-podcast-page]', { timeout: 15000 });
  await win.waitForTimeout(800);
  await place('bz').locator('[data-forget-host-ask]').click();
  check('Disconnect asks once, saying nothing changes at the host', /Disconnect Buzzsprout from this computer\? Its key is removed here; nothing changes at Buzzsprout\./.test(await place('bz').locator('[data-forget-host]').innerText()));
  await place('bz').locator('[data-forget-yes]').click();
  await win.waitForTimeout(600);
  check('…then the key is gone and it is made ready again', (await win.evaluate(() => window.voiceVerses.podcast.hostsConnected())).buzzsprout === false && /Not connected yet/.test(await place('bz').innerText()));
  check('…and Podbean stays connected', (await win.evaluate(() => window.voiceVerses.podcast.hostsConnected())).podbean === true);

  check('no page errors', errors.length === 0, errors.join(' | '));
  await app.close();
  await hosts.close();
  done();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
