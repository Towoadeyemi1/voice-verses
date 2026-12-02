/**
 * The user guide's pictures for sermons and the pulpit (1.19.30): two copies of Voice Verses, the
 * booth and a preaching laptop, as in tools/e2e/pulpit.cjs. Writes docs/user-guide/img/sermons-*.jpg.
 *   ELECTRON_BUILD=true npx vite build && xvfb-run -a -s "-screen 0 3840x1600x24" node tools/guide/capture-pulpit.cjs
 * then python3 tools/guide/build.py
 */
process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
process.removeAllListeners('warning');
const path = require('path');
const { launch } = require('../e2e/lib.cjs');
const { m, makeShot } = require('./marks.cjs');

const IMG = path.resolve(__dirname, '../../docs/user-guide/img');
const only = process.env.SHOTS ? new Set(process.env.SHOTS.split(',')) : null;
const missing = [];
const shot = makeShot(IMG, only, missing);
const PORT = 47195;
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const until = async (fn, ms = 10000) => {
  const end = Date.now() + ms;
  for (;;) {
    if (await fn().catch(() => false)) return true;
    if (Date.now() > end) return false;
    await new Promise((r) => setTimeout(r, 200));
  }
};

(async () => {
  // The booth, with today's service and the API on
  const booth = await launch('guide-booth');
  const bw = booth.win;
  await booth.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setBounds({ x: 0, y: 0, width: 1440, height: 900 }));
  await bw.evaluate((port) => {
    localStorage.setItem('voice-verses-guide-voice', 'off');
    localStorage.setItem('voice-verses-network', JSON.stringify({ enabled: false, port }));
  }, PORT);
  await bw.waitForTimeout(1500);
  await bw.locator('[data-guide="settings"]').click();
  await bw.waitForTimeout(800);
  await bw.locator('[data-pane="devices"]').click();
  await bw.waitForTimeout(800);
  await bw.locator('#api-switch').click();
  await bw.waitForTimeout(1200);
  const call = async (p, { method = 'GET', key, body } = {}) => {
    const res = await fetch(`https://127.0.0.1:${PORT + 1}/api/v1${p}`, { method, headers: { ...(key ? { authorization: `Bearer ${key}` } : {}), ...(body ? { 'content-type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
    return { status: res.status, json: await res.json().catch(() => null) };
  };
  const planCode = await bw.evaluate(async () => (await window.voiceVerses.api.startPairing(['read', 'write'])).pairing.code);
  const planner = (await call('/pair', { method: 'POST', body: { code: planCode, name: 'Planner' } })).json.key;
  await call('/packages', { method: 'POST', key: planner, body: { package: '1.0', id: 'guide-celebration', service: { name: 'Sunday Celebration', date: today(), time: '09:00' }, order: [{ part: 'Welcome' }, { part: 'Worship' }, { part: 'The Word', minutes: 40 }, { part: 'Closing' }] } });
  await bw.evaluate(() => window.voiceVerses.api.removeDevice && window.voiceVerses.api.status().then((s) => Promise.all(s.devices.filter((d) => d.name === 'Planner').map((d) => window.voiceVerses.api.removeDevice(d.id)))));
  await bw.waitForTimeout(600);
  // The booth: let a preaching laptop control and send in
  const pane = bw.locator('[data-settings] .st-main');
  const send = pane.getByRole('switch', { name: 'Allow it to send in services' });
  if ((await send.getAttribute('aria-checked')) !== 'true') await send.click();
  await pane.locator('[data-api-pair]').scrollIntoViewIfNeeded();
  await bw.waitForTimeout(400);
  await shot(bw, 'sermons-1-booth-pair', [m(pane.getByRole('switch', { name: 'Allow it to control the screens' }), 1, 'tr'), m(send, 2, 'tr'), m(pane.locator('[data-api-pair-start]'), 3, 'tr')]);
  await pane.locator('[data-api-pair-start]').click();
  await bw.waitForTimeout(900);
  await pane.locator('[data-api-code]').scrollIntoViewIfNeeded();
  await shot(bw, 'sermons-1b-booth-qr', [m(pane.locator('[data-api-qr]'), 1, 'tl'), m(pane.locator('[data-api-code] .code'), 2, 'tr')]);
  const code = (await pane.locator('[data-api-code] .code').innerText()).replace(/\D/g, '');

  // The laptop: a new computer, for preparing and preaching
  const lap = await launch('guide-laptop', { firstRun: true });
  const win = lap.win;
  await lap.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setBounds({ x: 0, y: 0, width: 1440, height: 900 }));
  await win.evaluate(() => localStorage.setItem('voice-verses-guide-voice', 'off'));
  await until(async () => (await win.locator('[data-setup-pulpit]').count()) > 0, 15000);
  await win.waitForTimeout(1500);
  await shot(win, 'sermons-2-role', [m(win.locator('[data-setup-pulpit]'), 1, 'tl')]);
  await win.locator('[data-setup-pulpit]').click();
  await win.waitForTimeout(1200);
  await win.locator('[data-connect-open]').click();
  await until(async () => (await win.locator('[data-found-booth]').count()) > 0, 10000);
  await win.locator('[data-connect-code]').fill(code);
  await win.waitForTimeout(300);
  await shot(win, 'sermons-3-connect', [
    m(win.locator('[data-found-booth]'), 1, 'tl'),
    m(win.locator('[data-found-fingerprint]'), 2, 'tr'),
    m(win.locator('[data-connect-type]'), 3, 'after'),
    m(win.locator('[data-connect-code]'), 4, 'tr'),
    m(win.locator('[data-connect-name]'), 5, 'tr'),
    m(win.locator('[data-connect-go]'), 6, 'tl'),
  ]);
  await win.locator('[data-connect-go]').click();
  await until(async () => (await win.locator('[data-booth-chip]').innerText()).includes('Connected'));
  await win.waitForTimeout(4500); // the message goes

  // Write a sermon
  await win.locator('[data-new-sermon]').first().click();
  await until(async () => (await win.locator('[data-sermon-title]').count()) > 0);
  await win.locator('[data-sermon-title]').fill('Hope that holds');
  await win.locator('[data-sermon-date]').fill(today());
  await until(async () => (await win.locator('[data-service-choice="Sunday Celebration"]').count()) > 0);
  await win.locator('[data-service-choice="Sunday Celebration"]').click();
  await win.locator('[data-point-text]').first().fill('Hope holds us');
  const add = async (kind) => (await win.locator(`[data-add-block="${kind}"]`).click(), await win.waitForTimeout(150));
  await add('words');
  await win.locator('[data-words-text]').last().fill('When the storm comes, an anchor does not stop the wind. It holds the boat.');
  await add('scripture');
  await win.locator('[data-scripture-ref]').last().fill('Hebrews 6:19');
  await add('point');
  await win.locator('[data-point-text]').last().fill('Hope does not put us to shame');
  await add('scripture');
  await win.locator('[data-scripture-ref]').last().fill('Romans 5:3-5');
  await win.locator('[data-block="scripture"]').first().click();
  await until(async () => (await win.locator('[data-add-verse]').count()) > 0);
  await until(async () => (await win.locator('[data-sermon-foot] [data-sent]').innerText()).includes('✓ Sent'), 15000);
  await win.evaluate(() => window.scrollTo(0, 0));
  await win.waitForTimeout(500);
  await shot(win, 'sermons-4-write', [
    m(win.locator('[data-sermon-title]'), 1, 'tl'),
    m(win.locator('[data-sermon-date]'), 2, 'tr'),
    m(win.locator('[data-service-choice="Sunday Celebration"]'), 3, 'tr'),
    m(win.locator('[data-outline]'), 4, 'tl'),
    m(win.locator('[data-block="scripture"]').first(), 5, 'tl'),
    m(win.locator('[data-sermon-help]'), 6, 'tr'),
  ]);
  await win.locator('[data-add-blocks]').scrollIntoViewIfNeeded();
  await win.waitForTimeout(300);
  await shot(win, 'sermons-5-add', [m(win.locator('[data-add-blocks]'), 1, 'tl'), m(win.locator('[data-sermon-foot]'), 2, 'bl')]);

  // My sermons
  await win.locator('nav[aria-label="Pages"] button', { hasText: 'My sermons' }).click();
  await until(async () => (await win.locator('[data-sermon]').count()) > 0);
  await win.waitForTimeout(500);
  await shot(win, 'sermons-6-list', [m(win.locator('[data-new-sermon]'), 1, 'tr'), m(win.locator('[data-sermon]').first(), 2, 'tl'), m(win.locator('[data-sermon] [data-sent]').first(), 3, 'after'), m(win.locator('[data-open-pulpit]').first(), 4, 'br'), m(win.locator('[data-booth-chip]'), 5, 'bl')]);

  // In the pulpit
  await win.locator('[data-open-pulpit]').first().click();
  await until(async () => (await win.locator('[data-show="Hebrews 6:19"]').count()) > 0);
  await win.locator('[data-show="Hebrews 6:19"]').click();
  await until(async () => (await win.locator('[data-live-now]').innerText()).includes('anchor'));
  await win.waitForTimeout(500);
  await shot(win, 'sermons-7-pulpit', [
    m(win.locator('[data-part-title]'), 1, 'after'),
    m(win.locator('[data-pulpit-words]').first(), 2, 'tl'),
    m(win.locator('[data-show="Hebrews 6:19"]'), 3, 'tr'),
    m(win.locator('[data-live-now]'), 4, 'tr'),
    m(win.locator('[data-take-off]'), 5, 'bl'),
    m(win.locator('[data-part-on]'), 6, 'tr'),
  ]);
  await bw.keyboard.press('Escape');
  await until(async () => (await bw.locator('[data-remote-by]').count()) > 0);
  await bw.waitForTimeout(800);
  await bw.evaluate(() => document.querySelectorAll('[data-sonner-toast]').forEach((t) => (t.style.display = 'none')));
  await shot(bw, 'sermons-8-booth', [m(bw.locator('[data-remote-by]'), 1, 'tl'), m(bw.locator('[data-devices-control]'), 2, 'bl')]);

  // The booth pauses devices
  await bw.evaluate(() => window.voiceVerses.api.setPaused(true));
  await win.locator('[data-part-on]').click();
  await until(async () => (await win.locator('[data-show="Romans 5:3"]').count()) > 0);
  await win.locator('[data-show="Romans 5:3"]').click();
  await until(async () => (await win.locator('[data-paused-banner]').count()) > 0);
  await win.waitForTimeout(400);
  await shot(win, 'sermons-9-paused', [m(win.locator('[data-paused-banner]'), 1, 'tl'), m(win.locator('[data-show="Romans 5:4"]'), 2, 'tr'), m(win.locator('[data-last-tap]'), 3, 'bl')]);
  await bw.evaluate(() => window.voiceVerses.api.setPaused(false));


  // Listen with this computer: the same laptop again, with a microphone playing a sermon
  await lap.app.close();
  const lap2 = await launch('guide-laptop', { keep: true, audio: process.env.SERMON_WAV || '/tmp/vv-e2e/sermon.wav' });
  const w2 = lap2.win;
  await lap2.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setBounds({ x: 0, y: 0, width: 1440, height: 900 }));
  await w2.waitForTimeout(2500);
  await until(async () => (await w2.locator('[data-booth-chip]').innerText()).includes('Connected'), 20000);
  await w2.locator('[data-listen-chip]').click();
  await until(async () => (await w2.locator('[data-listen-mic]').count()) > 0);
  await w2.locator('[data-listen-switch]').click();
  await until(async () => (await w2.locator('[data-listen-dialog]').innerText()).includes('The booth is receiving your voice'), 15000);
  await until(async () => Number(await w2.locator('[data-listen-level]').getAttribute('aria-valuenow')) > 12, 20000);
  const dlg = w2.locator('[data-listen-dialog]');
  await shot(w2, 'sermons-10-listen', [m(dlg.locator('[data-listen-switch]'), 1, 'tl'), m(dlg.locator('[data-listen-mics]'), 2, 'tl'), m(dlg.locator('[data-listen-level]'), 3, 'bl'), m(w2.locator('[data-listen-chip]'), 4, 'bl')]);
  // The booth hears it
  await bw.locator('[data-guide="settings"]').click();
  await bw.waitForTimeout(800);
  await bw.locator('[data-pane="listening"]').click();
  await bw.waitForTimeout(600);
  await bw.locator('[data-listen-from-option="device"]').click();
  await until(async () => (await bw.locator('[data-device-sound]').count()) > 0, 10000);
  await bw.waitForTimeout(400);
  await shot(bw, 'sermons-11-booth-source', [m(bw.locator('[data-listen-from-option="desk"]'), 1, 'tl'), m(bw.locator('[data-listen-from-option="device"]'), 2, 'tl'), m(bw.locator('[data-listen-from-option="desk-then-device"]'), 3, 'tl')]);
  await bw.locator('[data-listen-from-option="desk"]').click();
  await lap2.app.close();

  if (missing.length) console.log('missing marks:', missing.join(', '));
  await booth.app.close();
  process.exit(missing.length ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
