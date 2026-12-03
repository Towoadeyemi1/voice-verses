// Write with AI on After the service (1.19.36), with a stand-in Ollama (mock-ollama.cjs) and a seeded
// sermon. Checks: without an AI it offers to set one up; with one it says where the sermon goes;
// it writes the summary, quotes, questions and seven days; a quote never said and a scripture never
// read are refused; the scripture's words are the sermon's; nothing is used or saved until marked
// as checked; the drafts are kept with the recording; Settings → Listening → AI shows the AI choice
// with the verse assistant off; every word readable. ~40 s.
//   xvfb-run -a -s "-screen 0 3840x1600x24" node tools/e2e/write-with-ai.cjs
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const { OUT, launch, setBounds, check, done } = require('./lib.cjs');
const { auditContrast } = require('../checks/check-contrast.cjs');
const { ID, seed } = require('./recording-seed.cjs');

(async () => {
  const mock = spawn(process.execPath, [path.join(__dirname, 'mock-ollama.cjs')], { stdio: 'ignore' });
  const profile = path.join(OUT, 'profile-write-with-ai');
  fs.rmSync(profile, { recursive: true, force: true });
  const dir = seed(profile);
  const { app, win, errors } = await launch('write-with-ai', { keep: true });
  await setBounds(app, 1440, 900);
  const saves = path.join(OUT, 'wwa-saves');
  fs.rmSync(saves, { recursive: true, force: true });
  fs.mkdirSync(saves, { recursive: true });
  await app.evaluate(({ dialog }, folder) => {
    dialog.showSaveDialog = async (_w, o) => ({ canceled: false, filePath: `${folder}/${String((o ?? _w).defaultPath).split(/[\\/]/).pop()}` });
  }, saves);
  const open = async () => {
    await win.evaluate(() => (location.hash = '#/after-the-service'));
    await win.waitForSelector('[data-ai-section]', { timeout: 15000 });
    await win.waitForTimeout(800);
  };

  // 1. No AI chosen (Claude without a key): it offers to set one up
  await win.evaluate(() => localStorage.removeItem('ai-assistant-settings'));
  await open();
  check('without an AI, it offers to set one up', await win.locator('[data-ai-setup]').isVisible());

  // 2. A model on this computer
  await win.evaluate(() => localStorage.setItem('ai-assistant-settings', JSON.stringify({ enabled: false, provider: 'ollama', model: 'mock', baseUrl: 'http://127.0.0.1:11555' })));
  await win.reload();
  await win.waitForTimeout(1500);
  await open();
  check('with an AI on this computer, it says the sermon stays here', /Written on this computer by mock; the sermon stays here/.test(await win.locator('[data-ai-where]').innerText()));
  await win.locator('[data-write-ai]').click();
  await win.waitForSelector('[data-ai-devotional]', { timeout: 20000 });
  await win.waitForTimeout(600);

  const sent = JSON.parse(fs.readFileSync(path.join(os.tmpdir(), 'mock-ollama-request.json'), 'utf8'));
  check('the whole sermon goes, with room to read it', sent.options?.num_ctx === 16384 && /An anchor does not stop the wind/.test(sent.messages[1].content) && /Hebrews 6:19/.test(sent.messages[1].content));
  check('…and only the sermon between the handles', !/Lift your hands/.test(sent.messages[1].content) && !/Come forward/.test(sent.messages[1].content));
  check('the summary is written', /Hope is an anchor for the soul/.test(await win.locator('[data-ai-summary] textarea').inputValue()));
  const quotes = await win.locator('[data-ai-quotes]').innerText();
  check('a quote the preacher said is kept', /“An anchor does not stop the wind, it holds the boat”/.test(quotes));
  check('…and one never said is refused', !/Faith is the substance/.test(quotes), quotes);
  check('five questions for small groups', (await win.locator('[data-ai-questions] textarea').inputValue()).split('\n').length === 5);
  check('seven days', (await win.locator('[data-day]').count()) === 7);
  const day1 = await win.locator('[data-day="1"]').innerText();
  check('a day’s scripture has the words the booth showed', /Which hope we have as an anchor of the soul, both sure and stedfast[\s\S]*Hebrews 6:19/.test(day1), day1);
  check('a scripture the sermon never read is left out', !/John 3:16/.test(await win.locator('[data-ai-devotional]').innerText()));
  check('nothing is used until it is checked', (await win.locator('[data-use-summary]').isDisabled()) && (await win.locator('[data-save-devotional]').isDisabled()) && (await win.locator('[data-save-questions]').isDisabled()));
  check('…and it says how many days are checked', /0 of 7 days checked/.test(await win.locator('[data-days-checked]').innerText()));

  const res = await auditContrast(win);
  const fails = res.filter((r) => !r.pass);
  check('every word readable, drafts included', fails.length === 0, fails.map((f) => `${f.ratio.toFixed(2)} "${f.text}"`).join(' | '));
  await win.locator('[data-ai-section]').scrollIntoViewIfNeeded();
  await win.screenshot({ path: `${OUT}/write-with-ai.png` });

  // Checked, then used and saved
  await win.locator('[data-ai-summary] [data-checked]').click();
  await win.locator('[data-use-summary]').click();
  await win.waitForTimeout(300);
  check('the checked summary becomes the episode’s description, chapters kept', /^Hope is an anchor for the soul[\s\S]*Chapters\n0:00 Opening/.test(await win.locator('[data-episode-description]').inputValue()));
  for (let i = 1; i <= 7; i++) await win.locator(`[data-day="${i}"] [data-checked]`).click();
  check('all seven checked, the devotional can be saved', /7 of 7 days checked/.test(await win.locator('[data-days-checked]').innerText()) && (await win.locator('[data-save-devotional]').isEnabled()));
  await win.locator('[data-save-devotional]').click();
  await win.locator('[data-ai-questions] [data-checked]').click();
  await win.locator('[data-save-questions]').click();
  await win.waitForTimeout(1500);
  const file = (end) => fs.readdirSync(saves).find((f) => f.endsWith(end));
  const dev = file('devotional.txt') ? fs.readFileSync(path.join(saves, file('devotional.txt')), 'utf8') : '';
  check('the devotional saves as text, a day at a time', /Monday: An anchor in the storm\nWhich hope we have[\s\S]*\(Hebrews 6:19\)[\s\S]*Sunday: Rest in hope/.test(dev), dev.slice(0, 200));
  check('the questions save as text', !!file('small groups.txt') && /1\. What storm are you in this week\?/.test(fs.readFileSync(path.join(saves, file('small groups.txt')), 'utf8')));

  // Kept with the recording, and still there when the page opens again
  await win.waitForTimeout(800);
  const kept = JSON.parse(fs.readFileSync(path.join(dir, 'session.json'), 'utf8')).review?.writing;
  check('the drafts and what was checked are kept with the recording', kept?.days?.length === 7 && kept.days.every((d) => d.checked) && kept.checked?.summary === true && kept.by === 'mock');
  await win.evaluate(() => (location.hash = '#/training'));
  await win.waitForTimeout(800);
  await open();
  check('…and are there when the page opens again', (await win.locator('[data-day]').count()) === 7 && /Write them again/.test(await win.locator('[data-write-ai]').innerText()));

  // Settings: the AI choice is there with the verse assistant off
  await win.evaluate(() => (location.hash = '#/settings?pane=listening'));
  await win.waitForTimeout(1500);
  const settings = await win.locator('body').innerText();
  check('Settings → Listening → AI shows the AI choice with the verse assistant off', /AI \(optional\)/.test(settings) && /AI provider/.test(settings) && /Recognise verses that are described, not named/.test(settings) && /Server address/.test(settings));

  check('no page errors', errors.length === 0, errors.join(' | '));
  await app.close();
  mock.kill();
  void ID;
  done();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
