// After the service, part A (1.19.34): a spoken sermon through the built-in engine is kept on this
// computer: a WAV the length of what was heard, every sentence with its time, and what went on the
// screens (verses) with theirs. With the feature off, nothing is kept. (Practice is refused in
// SermonRecording.begin and .mark; practice mode has no listening of its own to test here.)
// Needs `npm run models` and the audio from make-sermon-audio.py. ~3 min.
//   xvfb-run -a -s "-screen 0 3840x1600x24" node tools/e2e/after-the-service.cjs
const fs = require('fs');
const path = require('path');
const { OUT, launch, check, done } = require('./lib.cjs');
const audio = process.argv[2] || path.join(OUT, 'sermon.wav');

async function listen(win, seconds) {
  await win.getByRole('button', { name: 'Start listening' }).first().click();
  await win.waitForSelector('text=Using', { timeout: 150000 });
  await win.waitForTimeout(seconds * 1000);
  await win.getByRole('button', { name: 'Stop listening' }).first().click();
  await win.waitForTimeout(2000);
}
const recordings = (win) => win.evaluate(() => window.voiceVerses.recordings.list());

(async () => {
  // 1. Feature on (Recommended): the sermon is kept
  {
    const { app, win, errors } = await launch('after-the-service', { audio });
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setBounds({ x: 0, y: 0, width: 1900, height: 1150 }));
    await win.evaluate(() => localStorage.setItem('voice-verses-send-mode', 'auto'));
    await win.reload();
    await win.waitForTimeout(2500);
    await listen(win, 75);
    const list = await recordings(win);
    check('one recording is kept', list.length === 1, JSON.stringify(list));
    const meta = list[0] ?? {};
    check('…closed, at 32 kHz, at least 40 seconds long', meta.open === false && meta.sampleRate === 32000 && meta.seconds >= 40, JSON.stringify(meta));
    const { session } = list[0] ? await win.evaluate((id) => window.voiceVerses.recordings.get(id), meta.id) : {};
    const lines = session?.lines ?? [];
    console.log(`  ${lines.length} sentences, ${session?.marks?.length ?? 0} marks`);
    for (const l of lines.slice(0, 6)) console.log(`  ${l.at.toFixed(1)}–${l.end.toFixed(1)}  ${l.text.slice(0, 80)}`);
    for (const m of (session?.marks ?? []).slice(0, 6)) console.log(`  ${m.at.toFixed(1)}  ${m.kind}: ${m.title}`);
    check('every sentence heard is kept with its time', lines.length >= 3 && lines.every((l) => l.end >= l.at && l.at >= 0 && l.at <= meta.seconds + 1), JSON.stringify(lines.slice(0, 3)));
    check('…in order', lines.every((l, i) => i === 0 || l.at >= lines[i - 1].at - 0.5));
    check('the words of the reading are in it', lines.some((l) => /rise|bed|walk/i.test(l.text)), lines.map((l) => l.text).join(' / '));
    const verses = (session?.marks ?? []).filter((m) => m.kind === 'verse');
    check('the verses that went up are marked with their time', verses.some((m) => /^John 5:/.test(m.title)) && verses.every((m) => m.at > 0 && m.at <= meta.seconds), JSON.stringify(verses));
    // A verse is marked after it was read: its time is close to the sentence that said it
    const v = verses[0];
    check('…near the words that brought it up', !!v && lines.some((l) => Math.abs(l.end - v.at) < 8), JSON.stringify({ v, near: lines.map((l) => l.end) }));
    const file = path.join(OUT, 'profile-after-the-service', 'recordings', meta.id ?? 'x', 'audio.wav');
    const wav = fs.existsSync(file) ? fs.readFileSync(file) : Buffer.alloc(0);
    check('the WAV file says its own length', wav.length > 44 && wav.readUInt32LE(40) === wav.length - 44 && wav.readUInt32LE(24) === 32000);
    // Sound was kept, not silence
    const peaks = meta.id ? await win.evaluate((id) => window.voiceVerses.recordings.peaks(id, 100), meta.id) : [];
    check('the recording has the preacher in it (not silence)', peaks.filter((p) => p > 0.05).length > 30, peaks.join(' '));
    // The app's player can read it
    const playable = meta.id
      ? await win.evaluate(async (id) => {
          const a = new Audio(`vv-recording://audio/${id}`);
          await new Promise((ok, no) => { a.onloadedmetadata = ok; a.onerror = () => no(new Error('cannot play')); setTimeout(() => no(new Error('timeout')), 8000); });
          return a.duration;
        }, meta.id).catch((e) => String(e))
      : 0;
    check('the app can play it back', typeof playable === 'number' && Math.abs(playable - meta.seconds) < 1, String(playable));
    check('no page errors', errors.length === 0, errors.join(' | '));
    await app.close();
  }

  // 2. Feature off: nothing is kept
  {
    const { app, win, errors } = await launch('after-the-service-off', { audio });
    await win.evaluate(() => localStorage.setItem('voice-verses-features', JSON.stringify({ recordSermon: false })));
    await win.reload();
    await win.waitForTimeout(2500);
    await listen(win, 30);
    check('with Keep the sermon off, nothing is kept', (await recordings(win)).length === 0);
    check('no page errors (off)', errors.length === 0, errors.join(' | '));
    await app.close();
  }

  done();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
