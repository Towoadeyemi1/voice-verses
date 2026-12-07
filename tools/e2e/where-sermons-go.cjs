// Where sermons go (1.19.37, approved mock-up docs/design/where-sermons-go.html) with a seeded sermon:
// Settings → Podcast keeps the church's name and a welcome and closing (a WAV file, and an M4A when
// ffmpeg is here to make one), each place with its own; After the service shows what the episode is
// made of, sends it to three places at once (this computer with the welcome and closing, Spotify for
// Creators made ready with the welcome only, another folder with the sermon alone), the MP3s are the
// right length with their chapters, title and church inside, Get it ready copies the title and the
// description with the chapters moved on by the welcome and opens Spotify's page, I've put it up is
// kept with the recording, the welcome and closing can be left off one sermon, every word readable. ~60 s.
//   xvfb-run -a -s "-screen 0 3840x1600x24" node tools/e2e/where-sermons-go.cjs
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { OUT, launch, setBounds, check, done } = require('./lib.cjs');
const { auditContrast } = require('../checks/check-contrast.cjs');
const { seed } = require('./recording-seed.cjs');

const tone = (file, seconds, rate, freq) => {
  const n = Math.round(seconds * rate);
  const b = Buffer.alloc(44 + n * 4);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 4, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(2, 22);
  b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 4, 28); b.writeUInt16LE(4, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i++) {
    const v = Math.round(Math.sin((2 * Math.PI * freq * i) / rate) * 9000);
    b.writeInt16LE(v, 44 + i * 4);
    b.writeInt16LE(v, 46 + i * 4);
  }
  fs.writeFileSync(file, b);
};
const probe = (file) => {
  try {
    return JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_chapters', '-show_format', '-of', 'json', file]).toString());
  } catch {
    return null;
  }
};
const hasFfmpeg = (() => {
  try {
    execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
})();

(async () => {
  const profile = path.join(OUT, 'profile-where-sermons-go');
  fs.rmSync(profile, { recursive: true, force: true });
  const dir = seed(profile);
  const work = path.join(OUT, 'wsg');
  fs.rmSync(work, { recursive: true, force: true });
  fs.mkdirSync(work, { recursive: true });
  const sermons = path.join(work, 'Sermons');
  const plainFolder = path.join(work, 'Plain');
  tone(path.join(work, 'Welcome to Grace Chapel.wav'), 3, 44100, 440);
  tone(path.join(work, 'Closing - find us online.wav'), 2, 48000, 330);
  if (hasFfmpeg) execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'sine=frequency=500:duration=4', '-c:a', 'aac', path.join(work, 'Youth welcome.m4a')]);

  const { app, win, errors } = await launch('where-sermons-go', { keep: true });
  await setBounds(app, 1440, 1000);
  await app.evaluate(({ shell }) => {
    globalThis.opened = [];
    shell.openExternal = async (url) => void globalThis.opened.push(url);
  });
  await win.evaluate(
    ([a, b]) =>
      localStorage.setItem(
        'podcast-settings',
        JSON.stringify({ author: '', places: [{ id: 'computer', kind: 'computer', name: 'This computer', folder: a, start: '', end: '', on: true }] }),
      ) || localStorage.setItem('wsg-plain', b),
    [sermons, plainFolder],
  );

  // Settings → Podcast
  await win.evaluate(() => (location.hash = '#/settings?pane=podcast'));
  await win.waitForSelector('[data-podcast-page]', { timeout: 15000 });
  check('Settings → Podcast is there, under After the service', /After the service[\s\S]*Podcast/.test(await win.locator('body').innerText()));
  await win.locator('[data-podcast-author]').fill('Grace Chapel');
  await win.locator('[data-sound-file]').setInputFiles(path.join(work, 'Welcome to Grace Chapel.wav'));
  await win.waitForSelector('[data-sound="Welcome to Grace Chapel"]', { timeout: 10000 });
  await win.locator('[data-sound-file]').setInputFiles(path.join(work, 'Closing - find us online.wav'));
  await win.waitForSelector('[data-sound="Closing - find us online"]', { timeout: 10000 });
  const welcomeRow = await win.locator('[data-sound="Welcome to Grace Chapel"]').innerText();
  check('a welcome file is kept, with its length (silence trimmed)', /0:03/.test(welcomeRow), welcomeRow);
  if (hasFfmpeg) {
    await win.locator('[data-sound-file]').setInputFiles(path.join(work, 'Youth welcome.m4a'));
    await win.waitForSelector('[data-sound="Youth welcome"]', { timeout: 10000 });
    check('an M4A file is read too', /0:04/.test(await win.locator('[data-sound="Youth welcome"]').innerText()));
  }
  const place = () => win.evaluate(() => JSON.parse(localStorage.getItem('podcast-settings')));
  let saved = await place();
  check('a recording named Welcome goes at the start, one named Closing at the end', saved.places[0].start && saved.places[0].end && saved.author === 'Grace Chapel', JSON.stringify(saved));

  const hosts = await win.locator('[data-add-places] button').allInnerTexts();
  check('every host in the approved mock-up can be added, by name', hosts.join(' | ') === 'Our podcast | Buzzsprout | Transistor | Podbean | Captivate | Spreaker | Podigee | Spotify for Creators | Another host | Another folder', hosts.join(' | '));
  await win.locator('[data-add-place="buzzsprout"]').click();
  let added = (await place()).places.at(-1);
  check('Buzzsprout is added by name with its page, made ready until it is sent straight', added.kind === 'buzzsprout' && added.name === 'Buzzsprout' && added.url === 'https://www.buzzsprout.com/' && /Not connected yet/.test(await win.locator(`[data-podcast-place="${added.id}"]`).innerText()));
  await win.evaluate((id) => {
    const s = JSON.parse(localStorage.getItem('podcast-settings'));
    s.places = s.places.filter((p) => p.id !== id);
    localStorage.setItem('podcast-settings', JSON.stringify(s));
    window.dispatchEvent(new CustomEvent('podcast-settings-changed'));
  }, added.id);
  await win.waitForTimeout(300);

  // Spotify for Creators with the welcome only, another folder with the sermon alone
  await win.locator('[data-add-place="spotify"]').click();
  await win.locator('[data-add-place="computer"]').click();
  saved = await place();
  const spotify = saved.places[1].id;
  const other = saved.places[2].id;
  await win.locator(`[data-place-sound="${spotify}-start"]`).click();
  await win.getByRole('option', { name: 'Welcome to Grace Chapel' }).click();
  await win.evaluate(([id, folder]) => {
    const s = JSON.parse(localStorage.getItem('podcast-settings'));
    s.places = s.places.map((p) => (p.id === id ? { ...p, folder, name: 'The plain folder' } : p));
    localStorage.setItem('podcast-settings', JSON.stringify(s));
  }, [other, plainFolder]);
  saved = await place();
  check('each place has its own welcome and closing', saved.places[1].start === saved.places[0].start && !saved.places[1].end && !saved.places[2].start && !saved.places[2].end);
  let res = await auditContrast(win);
  let fails = res.filter((r) => !r.pass);
  check('Settings → Podcast: every word readable', fails.length === 0, fails.map((f) => `${f.ratio.toFixed(2)} "${f.text}"`).join(' | '));
  await win.screenshot({ path: `${OUT}/where-sermons-go-settings.png` });

  // After the service
  await win.evaluate(() => (location.hash = '#/after-the-service'));
  await win.waitForSelector('[data-send-episode]', { timeout: 15000 });
  await win.waitForTimeout(800);
  const parts = await win.locator('[data-episode-parts]').innerText();
  check('the episode shows what it is made of: Welcome 0:03, the sermon 5:52, Closing 0:02', /Welcome\s*0:03[\s\S]*The sermon[\s\S]*5:52[\s\S]*Closing\s*0:02/.test(parts), parts);
  const placesText = await win.locator('[data-places]').innerText();
  check('every place is listed with what goes around the sermon', /This computer[\s\S]*Welcome to Grace Chapel before, Closing - find us online after[\s\S]*Spotify for Creators[\s\S]*Welcome to Grace Chapel before[\s\S]*The plain folder[\s\S]*The sermon alone/.test(placesText), placesText);
  await win.locator('[data-send-episode]').scrollIntoViewIfNeeded();
  await win.locator('[data-send]').click();
  await win.waitForSelector('[data-get-ready]', { timeout: 60000 });
  await win.waitForFunction(() => /Send to/.test(document.querySelector('[data-send]')?.textContent ?? ''), null, { timeout: 60000 });
  await win.waitForTimeout(500);
  const files = fs.readdirSync(sermons);
  const name = files.find((f) => f.endsWith('.mp3') && !/\(for /.test(f));
  check('saved in the church’s folder as “date service, day.mp3” (the title already names the service)', /^\d{4}-\d{2}-\d{2} Sunday Celebration, .+\.mp3$/.test(name || ''), files.join(' | '));
  check('…with Spotify’s copy beside it, named for it', files.some((f) => /\(for Spotify for Creators\)\.mp3$/.test(f)), files.join(' | '));
  const full = probe(path.join(sermons, name));
  const plainName = fs.existsSync(plainFolder) && fs.readdirSync(plainFolder).find((f) => f.endsWith('.mp3'));
  const plain = plainName && probe(path.join(plainFolder, plainName));
  if (full) {
    const seconds = Number(full.format.duration);
    check('the episode is the welcome, the sermon and the closing (3 + 0.5 + 352 + 1 + 2 s)', Math.abs(seconds - 358.5) < 1.5, `${seconds} s`);
    check('…with its chapters inside: Welcome, Opening, Point 1, Point 2, Closing', full.chapters.map((c) => c.tags.title).join(' | ') === 'Welcome | Opening | Point 1: Hope holds us | Point 2: Hope does not put us to shame | Closing', full.chapters.map((c) => `${c.start_time} ${c.tags.title}`).join(' | '));
    check('…the sermon’s chapters moved on by the welcome', Math.abs(Number(full.chapters[1].start_time) - 3.5) < 0.6 && Math.abs(Number(full.chapters[2].start_time) - 29.5) < 0.6, full.chapters.map((c) => c.start_time).join());
    check('…and the title and church inside it', full.format.tags?.artist === 'Grace Chapel' && /Sunday Celebration|Hope/.test(full.format.tags?.title ?? ''), JSON.stringify(full.format.tags));
    check('the plain folder has the sermon alone', plain && Math.abs(Number(plain.format.duration) - 352) < 1.5, plain?.format?.duration);
  } else check('ffprobe is here to measure the episodes', false);
  const statuses = await win.locator('[data-places]').innerText();
  check('each place says it is done', (statuses.match(/✓ Saved/g) ?? []).length === 2 && /Get it ready/.test(statuses), statuses);

  // Get it ready for Spotify for Creators
  await win.locator(`[data-get-ready="${spotify}"]`).click();
  await win.waitForSelector('[data-get-ready-dialog]');
  await win.locator('[data-copy-title]').click();
  await win.waitForTimeout(200);
  const title = await app.evaluate(({ clipboard }) => clipboard.readText());
  check('the title is copied', title === (await win.locator('[data-episode-title]').inputValue()), title);
  await win.locator('[data-copy-description]').click();
  await win.waitForTimeout(200);
  const description = await app.evaluate(({ clipboard }) => clipboard.readText());
  check('the description is copied with the chapters as the episode has them (after the welcome)', /Chapters\n0:00 Welcome\n0:03 Opening\n0:29 Point 1: Hope holds us/.test(description), description);
  check('…and nothing about a closing (Spotify’s has none)', !/Closing/.test(description));
  res = await auditContrast(win);
  fails = res.filter((r) => !r.pass);
  check('Get it ready: every word readable', fails.length === 0, fails.map((f) => `${f.ratio.toFixed(2)} "${f.text}"`).join(' | '));
  await win.waitForTimeout(400);
  await win.screenshot({ path: `${OUT}/where-sermons-go-ready.png` });
  await win.locator('[data-open-host]').click();
  await win.waitForTimeout(300);
  check('Open goes to Spotify for Creators in the browser', (await app.evaluate(() => globalThis.opened)).includes('https://creators.spotify.com/'));
  await win.locator('[data-put-up]').click();
  await win.waitForTimeout(1200);
  check('I’ve put it up shows on the place', /✓ Put up/.test(await win.locator(`[data-place="${spotify}"]`).innerText()));
  const sent = JSON.parse(fs.readFileSync(path.join(dir, 'session.json'), 'utf8')).review?.sent ?? {};
  check('what was done is kept with the recording', !!sent.computer && !!sent[spotify] && !!sent[other], Object.keys(sent).join());

  res = await auditContrast(win);
  fails = res.filter((r) => !r.pass);
  check('After the service with Send the episode: every word readable', fails.length === 0, fails.map((f) => `${f.ratio.toFixed(2)} "${f.text}"`).join(' | '));
  await win.locator('[data-send-episode]').scrollIntoViewIfNeeded();
  await win.screenshot({ path: `${OUT}/where-sermons-go-sent.png` });

  // Left off one sermon
  await win.locator('[data-with-around]').click();
  await win.waitForTimeout(900);
  check('the welcome and closing can be left off this sermon', /Welcome\s*None[\s\S]*Closing\s*None/.test(await win.locator('[data-episode-parts]').innerText()));
  check('…and that is kept with it', JSON.parse(fs.readFileSync(path.join(dir, 'session.json'), 'utf8')).review?.plain === true);

  check('no page errors', errors.length === 0, errors.join(' | '));
  await app.close();
  done();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
