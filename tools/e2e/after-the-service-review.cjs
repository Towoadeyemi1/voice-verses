// After the service, part B (1.19.35): the review page with a recording seeded on the computer (a
// 10-minute "service" with worship, the sermon and an altar call). Checks: it is listed, trimmed to
// the sermon by itself and says why, the notes, chapters and transcript come from what went up, a
// handle moved with the keyboard is kept with the recording, it plays, the sound, notes and
// transcript save as files, Keep after 30 days, Remove, and every word readable. ~40 s.
//   xvfb-run -a -s "-screen 0 3840x1600x24" node tools/e2e/after-the-service-review.cjs
const fs = require('fs');
const path = require('path');
const { OUT, launch, setBounds, check, done } = require('./lib.cjs');
const { auditContrast } = require('../checks/check-contrast.cjs');

const { RATE, ID, seed } = require('./recording-seed.cjs');

(async () => {
  const profile = path.join(OUT, 'profile-after-the-service-review');
  fs.rmSync(profile, { recursive: true, force: true });
  const dir = seed(profile);
  const { app, win, errors } = await launch('after-the-service-review', { keep: true });
  await setBounds(app, 1440, 900);
  // Saving asks where: answered here with a folder for the test
  const saves = path.join(OUT, 'ats-saves');
  fs.rmSync(saves, { recursive: true, force: true });
  fs.mkdirSync(saves, { recursive: true });
  await app.evaluate(({ dialog }, folder) => {
    dialog.showSaveDialog = async (_w, o) => ({ canceled: false, filePath: `${folder}/${String((o ?? _w).defaultPath).split(/[\\/]/).pop()}` });
  }, saves);

  await win.evaluate(() => (location.hash = '#/after-the-service'));
  await win.waitForSelector('[data-review]', { timeout: 15000 });
  await win.waitForTimeout(800);
  const text = await win.locator('main').innerText();
  check('the page is in the menu', await win.getByRole('button', { name: /After the service/ }).first().isVisible());
  check('the recording is listed with its service and length', /Sunday Celebration/.test(await win.locator('[data-recordings]').innerText()) && /10 minutes/.test(await win.locator('[data-recordings]').innerText()));
  check('…and how long it is kept', /Kept 28 more days/.test(await win.locator('[data-recordings]').innerText()), await win.locator('[data-recordings]').innerText());
  check('it is ready to review', /The sermon from Sunday Celebration is ready to review/.test(text));
  const trimText = await win.locator('[data-trim-text]').innerText();
  check('trimmed to the sermon by itself (2:04 to 7:56)', /From 2:04 to 7:56/.test(trimText), trimText);
  check('…and says why', /Trimmed by itself from “Turn with me to Hebrews chapter 6…” to when “Altar call” began/.test(text));
  check('the notes: both points and both scriptures with their words', /Point 1: Hope holds us/.test(await win.locator('[data-notes]').innerText()) && /Romans 5:5[\s\S]*shed abroad/.test(await win.locator('[data-notes]').innerText()));
  check('chapters by the points', /0:00\s*Opening[\s\S]*0:26\s*Point 1: Hope holds us[\s\S]*3:06\s*Point 2/.test(await win.locator('[data-chapters]').innerText()), await win.locator('[data-chapters]').innerText());
  const tr = await win.locator('[data-transcript]').innerText();
  check('the transcript: the sermon’s words only, timed from its start', /0:01\s*Turn with me/.test(tr) && /Let us pray/.test(tr) && !/Lift your hands/.test(tr) && !/Come forward/.test(tr), tr);
  check('the description says the scriptures and chapters', /Scriptures: Hebrews 6:19, Romans 5:5\./.test(await win.locator('[data-episode-description]').inputValue()));

  // Every word readable on this page
  const res = await auditContrast(win);
  const fails = res.filter((r) => !r.pass);
  check('every word readable', fails.length === 0, fails.map((f) => `${f.ratio.toFixed(2)} "${f.text}"`).join(' | '));
  await win.screenshot({ path: `${OUT}/after-the-service-review.png` });

  // A handle moved with the keyboard: 10 s later, kept with the recording
  await win.locator('[data-trim="from"]').focus();
  await win.keyboard.press('Shift+ArrowRight');
  await win.waitForTimeout(1200);
  check('a handle moves with the keyboard', /From 2:14 to 7:56/.test(await win.locator('[data-trim-text]').innerText()));
  const kept = JSON.parse(fs.readFileSync(path.join(dir, 'session.json'), 'utf8')).review;
  check('…and the trim is kept with the recording', kept && Math.abs(kept.from - 134) < 0.01 && kept.moved === true, JSON.stringify(kept));
  check('…and it says so', /Trimmed by hand/.test(await win.locator('main').innerText()));
  check('the transcript follows the trim', !/Turn with me/.test(await win.locator('[data-transcript]').innerText()));
  await win.locator('[data-trim-auto]').click();
  await win.waitForTimeout(300);
  check('Find the sermon again puts it back', /From 2:04 to 7:56/.test(await win.locator('[data-trim-text]').innerText()));

  // It plays, from the start of the sermon
  await win.locator('[data-play]').click();
  await win.waitForTimeout(1800);
  const at = await win.evaluate(() => document.querySelector('audio')?.currentTime ?? -1);
  check('it plays from the start of the sermon', at > 124 && at < 130, String(at));
  check('…and shows where', await win.locator('[data-playhead]').isVisible());
  await win.locator('[data-play]').click();

  // Saved as files
  await win.locator('[data-save-sound]').click();
  await win.waitForTimeout(1500);
  const wavFile = fs.readdirSync(saves).find((f) => f.endsWith('.wav'));
  const wav = wavFile ? fs.readFileSync(path.join(saves, wavFile)) : Buffer.alloc(0);
  check('the sound saves as a WAV of the sermon only', /Sunday Celebration - sermon\.wav$/.test(wavFile ?? '') && wav.readUInt32LE(40) === (476 - 124) * RATE * 2 && wav.length === 44 + (476 - 124) * RATE * 2, `${wavFile} ${wav.length}`);
  await win.locator('[data-save-notes]').click();
  await win.locator('[data-save-transcript]').click();
  await win.waitForTimeout(1200);
  const notesFile = fs.readdirSync(saves).find((f) => f.endsWith('notes.txt'));
  check('the notes save as text', !!notesFile && /POINTS\nPoint 1: Hope holds us/.test(fs.readFileSync(path.join(saves, notesFile), 'utf8')));
  const trFile = fs.readdirSync(saves).find((f) => f.endsWith('transcript.txt'));
  check('the transcript saves as text', !!trFile && fs.readFileSync(path.join(saves, trFile), 'utf8').startsWith('[0:01] Turn with me'), trFile ? fs.readFileSync(path.join(saves, trFile), 'utf8').slice(0, 80) : 'none');
  check('a message says where each was saved', (await win.locator('text=/ saved$/').count()) > 0 && (await win.locator('text=/couldn’t be saved/').count()) === 0);

  // Keep after 30 days, then Remove
  await win.locator('[data-keep]').click();
  await win.waitForTimeout(800);
  check('Keep after 30 days is kept', JSON.parse(fs.readFileSync(path.join(dir, 'meta.json'), 'utf8')).keep === true && /Kept\b/.test(await win.locator('[data-recordings]').innerText()));
  await win.locator('[data-remove]').click();
  await win.locator('[data-remove-confirm]').click();
  await win.waitForTimeout(1000);
  check('Remove asks once, then it is gone', !fs.existsSync(dir) && (await win.locator('[data-state-empty]').isVisible()));
  check('no page errors', errors.length === 0, errors.join(' | '));
  await app.close();
  done();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
