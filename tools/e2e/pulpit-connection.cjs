// The pulpit, steady and listening (1.19.32, approved mock-up docs/design/pulpit-connection.html):
//  1. The booth shows its pairing code as a QR code; the preacher's laptop scans it with its camera
//     (a fake camera showing the booth's QR code) and is connected, with nothing typed.
//  2. The connection in words: the chip opens how recently the booth was heard and how fast a tap goes.
//  3. Listen with this computer: the laptop's microphone (a fake one playing a spoken sermon) goes to
//     the booth; with Settings → Listening set to the preacher's device, the booth hears it, says
//     "Listening to Pastor's laptop", and its detection finds the verses read; when the laptop stops,
//     the booth check says the device stopped sending sound.
// Needs `npm run models` and /tmp/vv-e2e/sermon.wav (tools/e2e/make-sermon-audio.py).
//   ELECTRON_BUILD=true npx vite build && xvfb-run -a -s "-screen 0 3840x1600x24" node tools/e2e/pulpit-connection.cjs
process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
process.removeAllListeners('warning');
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { OUT, launch, check, done } = require('./lib.cjs');
const { auditContrast } = require('../checks/check-contrast.cjs');

const PORT = 47197;
const SERMON = process.argv[2] || '/tmp/vv-e2e/sermon.wav';
const wait = async (fn, ms = 10000) => {
  const end = Date.now() + ms;
  for (;;) {
    const v = await fn().catch(() => null);
    if (v || Date.now() > end) return v;
    await new Promise((r) => setTimeout(r, 250));
  }
};

(async () => {
  // The booth, its API on, Send in services allowed, a pairing code showing
  const booth = await launch('pc-booth');
  const bw = booth.win;
  await booth.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setBounds({ x: 0, y: 0, width: 1500, height: 1000 }));
  await bw.evaluate((port) => {
    localStorage.setItem('voice-verses-guide-voice', 'off');
    localStorage.setItem('voice-verses-network', JSON.stringify({ enabled: false, port }));
    localStorage.setItem('voice-verses-send-mode', 'auto');
  }, PORT);
  await bw.waitForTimeout(1500);
  await bw.locator('[data-guide="settings"]').click();
  await bw.waitForTimeout(800);
  await bw.locator('[data-pane="devices"]').click();
  await bw.waitForTimeout(800);
  await bw.locator('#api-switch').click();
  await bw.waitForTimeout(1200);
  const pane = bw.locator('[data-settings] .st-main');
  await pane.getByRole('switch', { name: 'Allow it to send in services' }).click();
  await pane.locator('[data-api-pair-start]').click();
  const qr = await wait(async () => (await bw.locator('[data-api-qr]').count()) > 0);
  check('the booth shows its pairing code as a QR code too', !!qr);
  await bw.screenshot({ path: `${OUT}/pc-1-booth-qr.png` });

  // The fake camera shows that QR code
  const png = path.join(OUT, 'pc-qr.png');
  const y4m = path.join(OUT, 'pc-qr.y4m');
  await bw.locator('[data-api-qr]').screenshot({ path: png });
  fs.rmSync(y4m, { force: true });
  execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-loop', '1', '-i', png, '-t', '2', '-vf', 'scale=380:380,pad=640:480:130:50:white,format=yuv420p', '-r', '10', y4m]);

  // The preacher's laptop: its camera shows the QR code, its microphone plays a spoken sermon
  const lap = await launch('pc-laptop', { video: y4m, audio: SERMON });
  const win = lap.win;
  await lap.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setBounds({ x: 0, y: 0, width: 1440, height: 960 }));
  await win.evaluate(() => {
    localStorage.setItem('voice-verses-guide-voice', 'off');
    localStorage.setItem('voice-verses-role', 'pulpit');
    location.hash = '#/sermons';
    location.reload();
  });
  await win.waitForTimeout(2500);
  await win.locator('[data-connect-open]').click();
  const scanning = await wait(async () => (await win.locator('[data-qr-scanner], [data-scan-found]').count()) > 0);
  check('with a camera, Connect starts by scanning the booth’s code', !!scanning);
  const connected = await wait(async () => (await win.locator('[data-booth-chip]').innerText()).includes('Connected to the booth'), 20000);
  const closed = await wait(async () => (await win.locator('[data-connect-booth]').count()) === 0, 5000);
  check('…the QR code is read and the laptop is connected, nothing typed', !!connected && !!closed);
  const device = await wait(async () => (await bw.evaluate(() => window.voiceVerses.api.status())).devices.find((d) => d.name === 'Pastor’s laptop'));
  check('…the booth lists it, allowed to control and send in', device?.scopes.join() === 'read,control,write', JSON.stringify(device));

  // The connection in words
  await win.locator('[data-booth-chip]').click();
  const details = await wait(async () => (await win.locator('[data-booth-details]').innerText()).includes('A tap reaches the screens in'));
  check('the chip opens the connection’s details', !!details);
  const text = await win.locator('[data-booth-details]').innerText();
  check('…the booth by its computer’s name, when it was last heard and how fast a tap goes, in words', !/Connected to the booth\n/.test(text) && /Last heard from the booth\s+(just now|\d+ seconds ago)/.test(text) && /about [\d.]+ s/.test(text), text.replace(/\n/g, ' | '));
  await win.screenshot({ path: `${OUT}/pc-2-details.png` });
  await win.keyboard.press('Escape');

  // The booth listens to the preacher's device
  await bw.locator('[data-pane="listening"]').click();
  await bw.waitForTimeout(600);
  await bw.locator('[data-listen-from-option="device"]').click();
  check('the booth chooses to hear the preacher’s device (Settings → Listening)', (await bw.evaluate(() => localStorage.getItem('voice-verses-listen-from'))) === 'device');
  await bw.keyboard.press('Escape');
  await bw.waitForTimeout(500);
  await bw.getByRole('button', { name: 'Start listening' }).first().click();
  await wait(async () => (await bw.locator('[role="status"]').first().innerText()).includes('Listening'), 120000);

  // Listen with this computer
  await win.locator('[data-listen-chip]').click();
  await wait(async () => (await win.locator('[data-listen-mic]').count()) > 0);
  check('Listen with this computer lists the microphones', (await win.locator('[data-listen-mic]').count()) > 0);
  await win.locator('[data-listen-switch]').click();
  const sending = await wait(async () => (await win.locator('[data-listen-dialog]').innerText()).includes('The booth is receiving your voice'), 15000);
  check('…switched on, the booth receives the voice', !!sending);
  const moving = await wait(async () => Number(await win.locator('[data-listen-level]').getAttribute('aria-valuenow')) > 3, 15000);
  check('…and the level moves with the voice', !!moving);
  await win.screenshot({ path: `${OUT}/pc-3-listen.png` });
  const fails = (await auditContrast(win)).filter((r) => !r.pass);
  check('Listen with this computer: every word readable', fails.length === 0, fails.slice(0, 3).map((f) => `"${f.text}" ${f.ratio}`).join('; '));
  await win.keyboard.press('Escape');
  check('the chip says it is listening', /Listening: /.test(await win.locator('[data-listen-chip]').innerText()) && (await win.locator('[data-listen-chip]').getAttribute('data-listen-chip')) === 'ok');

  const says = await wait(async () => (await bw.locator('[data-listening-to]').count()) > 0, 20000);
  check('the booth’s live screen says “Listening to Pastor’s laptop”', !!says && (await bw.locator('[data-listening-to]').getAttribute('data-listening-to')) === 'Pastor’s laptop');
  await bw.screenshot({ path: `${OUT}/pc-4-booth-listening.png` });
  const heard = await wait(async () => (await bw.evaluate(() => window.__voiceVersesBus.recent().filter((e) => e.name === 'speech.heard').length)) > 0, 90000);
  check('the booth hears the preacher through the laptop', !!heard);
  const verse = await wait(async () => (await bw.evaluate(() => window.__voiceVersesBus.recent().filter((e) => e.name === 'verse.found').map((e) => e.data.reference)))[0], 120000);
  check('…and finds the verses read', !!verse, String(verse));
  const sentences = await bw.evaluate(() => window.__voiceVersesBus.recent().filter((e) => e.name === 'speech.heard').map((e) => e.data.text).slice(0, 3));
  console.log('   heard:', sentences.join(' / ').slice(0, 300), '| found:', verse);

  // The laptop stops: the booth check says so
  await win.locator('[data-listen-chip]').click();
  await win.locator('[data-listen-switch]').click();
  check('switched off on the laptop', !!(await wait(async () => (await win.locator('[data-listen-chip]').innerText()).includes('Off'))));
  await win.keyboard.press('Escape');
  const warned = await wait(async () => (await bw.locator('[data-guardian-warning="device-sound"]').count()) > 0, 60000);
  if (warned) await bw.screenshot({ path: `${OUT}/pc-5-booth-warned.png` });
  check('the booth warns during the service: the device stopped sending sound', !!warned && /stopped sending sound/.test(await bw.locator('[data-guardian-warning="device-sound"]').innerText()));

  check('no errors on the laptop', lap.errors.length === 0, lap.errors.join(' | '));
  check('no errors in the booth', booth.errors.length === 0, booth.errors.join(' | '));
  await lap.app.close();
  await booth.app.close();
  done();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
