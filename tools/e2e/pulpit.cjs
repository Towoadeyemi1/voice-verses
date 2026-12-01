// Sermon preparation (1.19.30, approved mock-up docs/design/sermon-preparation.html, D44): two copies of
// Voice Verses, the booth and a laptop "Preparing and preaching". The laptop connects to the booth once
// (its address typed in, its fingerprint checked, the pairing code), writes a sermon for the booth's
// service, and it arrives in that service's sermon part; changed, it is sent again and replaces itself.
// In the pulpit, Show puts a scripture or a point on the booth's screens and the booth says who did;
// while the booth has paused devices, a tap waits in Next for the booth; Take it off clears. Settings on
// the laptop has only what it uses. Every screen on the laptop is checked for readability.
//   ELECTRON_BUILD=true npx vite build && xvfb-run -a -s "-screen 0 3840x1600x24" node tools/e2e/pulpit.cjs
process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
process.removeAllListeners('warning');
const tls = require('tls');
const { OUT, launch, check, done } = require('./lib.cjs');
const { auditContrast } = require('../checks/check-contrast.cjs');

const PORT = 47193;
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const wait = async (fn, ms = 8000) => {
  const end = Date.now() + ms;
  for (;;) {
    const v = await fn().catch(() => null);
    if (v || Date.now() > end) return v;
    await new Promise((r) => setTimeout(r, 200));
  }
};

(async () => {
  // The booth: the API on, and a service today with a part for the Word
  const booth = await launch('pulpit-booth');
  await booth.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setBounds({ x: 0, y: 0, width: 1500, height: 1000 }));
  await booth.win.evaluate((port) => {
    localStorage.setItem('voice-verses-guide-voice', 'off');
    localStorage.setItem('voice-verses-network', JSON.stringify({ enabled: false, port }));
  }, PORT);
  await booth.win.waitForTimeout(1500);
  await booth.win.locator('[data-guide="settings"]').click();
  await booth.win.waitForTimeout(800);
  await booth.win.locator('[data-pane="devices"]').click();
  await booth.win.waitForTimeout(800);
  await booth.win.locator('#api-switch').click();
  await booth.win.waitForTimeout(1200);
  const boothPrint = (await booth.win.locator('[data-api-fingerprint]').innerText()).trim();
  const base = `https://127.0.0.1:${PORT + 1}/api/v1`;
  const call = async (path, { method = 'GET', key, body } = {}) => {
    const res = await fetch(base + path, { method, headers: { ...(key ? { authorization: `Bearer ${key}` } : {}), ...(body ? { 'content-type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
    return { status: res.status, json: await res.json().catch(() => null) };
  };
  const plannerCode = await booth.win.evaluate(async () => (await window.voiceVerses.api.startPairing(['read', 'write'])).pairing.code);
  const planner = (await call('/pair', { method: 'POST', body: { code: plannerCode, name: 'Planner' } })).json?.key;
  const made = await call('/packages', { method: 'POST', key: planner, body: { package: '1.0', id: 'e2e-celebration', service: { name: 'Sunday Celebration', date: today(), time: '09:00' }, order: [{ part: 'Welcome' }, { part: 'Worship' }, { part: 'The Word', minutes: 40 }, { part: 'Closing' }] } });
  check('the booth has a service today with a part for the Word', made.status === 201, JSON.stringify(made.json));
  await booth.win.keyboard.press('Escape');
  const boothLive = () => booth.win.evaluate(() => window.__voiceVersesBus.recent().filter((e) => e.name === 'live.changed').at(-1)?.data);
  const boothNext = () => booth.win.evaluate(() => window.__voiceVersesBus.recent().filter((e) => e.name === 'next.changed').at(-1)?.data);

  // The laptop, for preparing and preaching
  const pulpit = await launch('pulpit-laptop', { firstRun: true });
  const win = pulpit.win;
  await pulpit.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setBounds({ x: 0, y: 0, width: 1440, height: 960 }));
  const audit = async (name) => {
    await win.evaluate(() => document.querySelectorAll('[data-sonner-toast]').forEach((t) => (t.style.display = 'none')));
    const fails = (await auditContrast(win)).filter((r) => !r.pass);
    check(`${name}: every word readable`, fails.length === 0, fails.slice(0, 3).map((f) => `"${f.text}" ${f.ratio}`).join('; '));
    await win.evaluate(() => document.querySelectorAll('[data-sonner-toast]').forEach((t) => (t.style.display = '')));
  };
  // A new computer opens as the booth; Set up your booth offers the other role
  const offer = await wait(async () => (await win.locator('[data-setup-pulpit]').count()) > 0, 10000);
  check('a new computer’s Set up your booth offers “Preparing and preaching instead?”', !!offer);
  await win.locator('[data-setup-pulpit]').click();
  await win.waitForTimeout(1200);
  check('…which opens My sermons', (await win.evaluate(() => location.hash)) === '#/sermons' && (await win.evaluate(() => localStorage.getItem('voice-verses-role'))) === 'pulpit');
  const nav = await win.locator('nav[aria-label="Pages"] button').allInnerTexts();
  check('the pages are My sermons, In the pulpit, Training and Settings', nav.join('|') === 'My sermons|In the pulpit|Training|Settings', nav.join('|'));
  check('it says it isn’t connected to a booth yet', (await win.locator('[data-booth-chip]').innerText()).includes('Not connected to a booth yet'));
  check('no sample services on a preaching computer, and an empty My sermons that says what to do', (await win.locator('[data-state-empty]').count()) === 1);
  await win.screenshot({ path: `${OUT}/pulpit-1-sermons.png` });
  await audit('My sermons');

  // Connect once: the address typed in, the fingerprint checked, the code
  await win.locator('[data-connect-open]').click();
  await wait(async () => (await win.locator('[data-connect-none], [data-found-booth]').count()) > 0, 8000);
  check('the booth is found on the network by itself (Bonjour)', (await win.locator('[data-found-booth]').count()) > 0);
  if ((await win.locator('[data-connect-type]').count()) > 0) await win.locator('[data-connect-type]').click();
  await win.locator('[data-connect-address-input]').fill('127.0.0.1:47999');
  await win.locator('[data-connect-address-go]').click();
  const nothing = await wait(async () => (await win.locator('[data-connect-address] [data-field-problem]').innerText()).includes('Nothing answered'));
  check('an address where nothing answers says so, under the field', !!nothing, (await win.locator('[data-connect-booth]').innerText()).slice(0, 400));
  await win.locator('[data-connect-address-input]').fill(`127.0.0.1:${PORT + 1}`);
  await win.locator('[data-connect-address-go]').click();
  await wait(async () => (await win.locator('[data-found-booth^="Voice Verses at 127.0.0.1"]').count()) > 0);
  check('…or by its address, typed in', (await win.locator('[data-found-booth^="Voice Verses at 127.0.0.1"] input').isChecked()));
  const shown = (await win.locator('[data-found-fingerprint]').first().innerText()).trim();
  check('the booth’s fingerprint shows, the same as on the booth’s screen', shown === boothPrint, `${shown} vs ${boothPrint}`);
  const seen = await new Promise((resolve) => {
    const s = tls.connect({ host: '127.0.0.1', port: PORT + 1, rejectUnauthorized: false }, () => (resolve(s.getPeerCertificate().fingerprint256), s.end()));
    s.on('error', () => resolve(''));
  });
  check('…and it is the booth’s certificate', seen.replace(/:/g, '').startsWith(shown.replace(/ /g, '')));
  const code = await booth.win.evaluate(async () => (await window.voiceVerses.api.startPairing(['read', 'control', 'write'])).pairing.code);
  await win.locator('[data-connect-code]').fill(code === '000000' ? '111111' : '000000');
  await win.locator('[data-connect-go]').click();
  const wrong = await wait(async () => (await win.locator('[data-connect-booth] [data-field-problem]').count()) > 0);
  check('a wrong code says so, and nothing is saved', !!wrong && !(await win.evaluate(() => window.voiceVerses.booth.status())).paired);
  await win.screenshot({ path: `${OUT}/pulpit-2-connect.png` });
  await audit('Connect to the booth');
  await win.locator('[data-connect-code]').fill(code);
  await win.locator('[data-connect-go]').click();
  const connected = await wait(async () => (await win.locator('[data-booth-chip]').innerText()).includes('Connected to the booth'));
  check('the right code connects', !!connected && (await win.locator('[data-connect-booth]').count()) === 0);
  const device = await wait(async () => (await booth.win.evaluate(() => window.voiceVerses.api.status())).devices.find((d) => d.name === 'Pastor’s laptop'));
  check('the booth lists “Pastor’s laptop”, which may control and send in', !!device && device.scopes.join() === 'read,control,write', JSON.stringify(device));

  // Write a sermon for the booth's service
  await win.locator('[data-new-sermon]').first().click();
  await wait(async () => (await win.locator('[data-sermon-title]').count()) > 0);
  await win.locator('[data-sermon-title]').fill('Hope that holds');
  await win.locator('[data-sermon-date]').fill(today());
  const choice = await wait(async () => (await win.locator('[data-service-choice="Sunday Celebration"]').count()) > 0);
  check('the booth’s services that day are offered', !!choice);
  await win.locator('[data-service-choice="Sunday Celebration"]').click();
  await win.locator('[data-point-text]').first().fill('Hope holds us');
  const add = async (kind) => {
    await win.locator(`[data-add-block="${kind}"]`).click();
    await win.waitForTimeout(150);
  };
  await add('words');
  await win.locator('[data-words-text]').last().fill('An anchor does not stop the wind. It holds the boat.');
  await add('scripture');
  await win.locator('[data-scripture-ref]').last().fill('Hebrews 6:19');
  const preview = await wait(async () => (await win.locator('[data-block="scripture"] [data-verse-preview]').last().innerText()).includes('anchor of the soul'));
  check('a scripture shows its words as it is typed', !!preview);
  const goes = await wait(async () => (await win.locator('[data-add-verse]').count()) > 0);
  check('verses that go with it are offered (cross references, offline)', !!goes);
  await win.screenshot({ path: `${OUT}/pulpit-3-writing.png` });
  await audit('Writing a sermon');
  const offered = await win.locator('[data-add-verse]').first().getAttribute('data-add-verse');
  await win.locator('[data-add-verse]').first().click();
  await win.waitForTimeout(300);
  check('Add puts it in the sermon after the scripture', (await win.locator('[data-scripture-ref]').evaluateAll((els) => els.map((e) => e.value))).join('|') === `Hebrews 6:19|${offered}`);
  // Take it out again, then the second point
  await win.locator('[data-block="scripture"]').last().getByRole('button', { name: 'Remove this scripture' }).click();
  await add('point');
  await win.locator('[data-point-text]').last().fill('Hope does not shame us');
  await add('scripture');
  await win.locator('[data-scripture-ref]').last().fill('Romans 5:3-5');
  await win.locator('[data-sermon-help] [role="tab"]', { hasText: 'Slides' }).click();
  const gets = await win.locator('[data-booth-gets]').innerText();
  check('Slides says what the booth gets', gets.includes('Hope holds us') && gets.includes('Hebrews 6:19') && gets.includes('your words on the stage monitor'), gets.slice(0, 200));
  const sent = await wait(async () => (await win.locator('[data-sermon-foot] [data-sent]').innerText()).includes('✓ Sent to the booth'), 15000);
  check('it is saved, and sent to the booth by itself', !!sent && (await win.locator('[data-sermon-foot]').innerText()).includes('Saved on this computer'));

  // In the booth: in the service's part for the Word
  const services = (await call(`/services?date=${today()}`, { key: planner })).json?.services ?? [];
  const celebration = services.find((s) => s.name === 'Sunday Celebration');
  const inBooth = async () => {
    const r = await booth.win.evaluate(
      (id) =>
        new Promise((res) => {
          const o = indexedDB.open('cornerstone-bible-db');
          o.onsuccess = () => {
            const q = o.result.transaction('services').objectStore('services').get(id);
            q.onsuccess = () => res(q.result);
          };
        }),
      celebration?.id,
    );
    return r?.sections?.map((s) => ({ name: s.name, items: s.subsections.map((i) => ({ name: i.name, slides: i.slides.length, notes: i.presenterNotes, from: i.origin?.app })) }));
  };
  const fromSermon = (part) => part && { ...part, items: part.items.filter((i) => i.from === 'Sermon') };
  const word = fromSermon((await inBooth())?.find((s) => s.name === 'The Word'));
  check('the sermon is in the service’s part for the Word, in order', word?.items.map((i) => i.name).join('|') === 'Hope holds us|Hebrews 6:19|Hope does not shame us|Romans 5:3-5', JSON.stringify(word));
  check('…a slide per verse, the words for the stage monitor, marked as from the sermon', word?.items[3].slides === 3 && word.items[0].notes?.includes('anchor does not stop') && word.items.every((i) => i.from === 'Sermon'));
  check('…and the booth was told', (await booth.win.getByText('Hope that holds').count()) > 0);

  // Changed, it is sent again and replaces itself
  await win.locator('[data-point-text]').last().fill('Hope does not put us to shame');
  await wait(async () => (await win.locator('[data-sermon-foot] [data-sent]').innerText()).includes('Sending'), 4000);
  await wait(async () => (await win.locator('[data-sermon-foot] [data-sent]').innerText()).includes('✓ Sent to the booth'), 15000);
  const again = fromSermon((await inBooth())?.find((s) => s.name === 'The Word'));
  check('changed, it is sent again and replaces itself (nothing twice)', again?.items.map((i) => i.name).join('|') === 'Hope holds us|Hebrews 6:19|Hope does not put us to shame|Romans 5:3-5', JSON.stringify(again?.items.map((i) => i.name)));

  // In the pulpit
  await win.locator('[data-open-pulpit]').click();
  await wait(async () => (await win.locator('[data-part-title]').count()) > 0);
  check('In the pulpit: the first point, large', (await win.locator('[data-part-title]').innerText()) === 'Hope holds us');
  check('…with the words to say', (await win.locator('[data-pulpit-words]').first().innerText()).includes('anchor does not stop'));
  await wait(async () => (await win.locator('[data-show="Hebrews 6:19"]').count()) > 0);
  await win.locator('[data-show="Hebrews 6:19"]').click();
  const up = await wait(async () => (await boothLive())?.reference === 'Hebrews 6:19');
  check('Show puts the verse on the booth’s screens', !!up);
  const told = await wait(async () => (await win.locator('[data-live-now]').innerText()).includes('anchor of the soul'));
  check('…and the pulpit sees it live', !!told && (await win.locator('[data-last-tap]').innerText()).includes('put on from this computer'));
  const by = await wait(async () => (await booth.win.locator('[data-remote-by="Pastor’s laptop"]').count()) > 0);
  check('the booth says “Put on by Pastor’s laptop”', !!by);
  await booth.win.screenshot({ path: `${OUT}/pulpit-5-booth.png` });
  await win.locator('[data-show="Hope holds us"]').click();
  const point = await wait(async () => (await boothLive())?.slide?.content === 'Hope holds us');
  check('Show puts the point’s own slide up', !!point);
  await win.screenshot({ path: `${OUT}/pulpit-4-pulpit.png` });
  await audit('In the pulpit');
  await win.locator('[data-part-on]').click();
  await wait(async () => (await win.locator('[data-show="Romans 5:4"]').count()) > 0);
  check('the next part, with a Show for each verse', (await win.locator('[data-part-title]').innerText()) === 'Hope does not put us to shame' && (await win.locator('[data-show^="Romans 5:"]').count()) === 3);

  // Practise: Show changes only this computer; the booth's screens stay as they are (1.19.31)
  await win.locator('[data-practise]').click();
  await win.locator('[data-show="Romans 5:3"]').click();
  await wait(async () => (await win.locator('[data-live-now]').innerText()).includes('tribulations'));
  check('Practise: Show changes only this computer’s preview', (await win.locator('[data-live-now]').innerText()).includes('tribulations') && (await boothLive())?.slide?.content === 'Hope holds us');
  check('…and says so', (await win.locator('[data-practice-band]').innerText()).includes('nothing goes to the booth'));
  await win.locator('[data-practice-band] button').click();
  await win.waitForTimeout(500);

  // The booth pauses devices: a tap waits in Next
  await booth.win.evaluate(() => window.voiceVerses.api.setPaused(true));
  await win.locator('[data-show="Romans 5:4"]').click();
  const waits = await wait(async () => (await boothNext())?.reference === 'Romans 5:4');
  check('paused by the booth: Show waits in Next for the booth', !!waits && (await boothLive())?.slide?.content === 'Hope holds us');
  check('…and the pulpit says so, plainly', (await win.locator('[data-paused-banner]').count()) === 1 && (await win.locator('[data-show="Romans 5:5"]').innerText()) === 'Ask the booth' && (await win.locator('[data-last-tap]').innerText()).includes('waiting in Next'));
  await win.screenshot({ path: `${OUT}/pulpit-6-paused.png` });
  await audit('In the pulpit, paused');
  await booth.win.evaluate(() => window.voiceVerses.api.setPaused(false));
  await win.locator('[data-show="Romans 5:5"]').click();
  await wait(async () => (await boothLive())?.reference === 'Romans 5:5');
  check('allowed again: Show changes the screens', (await boothLive())?.reference === 'Romans 5:5' && (await win.locator('[data-paused-banner]').count()) === 0);
  await wait(async () => (await win.locator('[data-take-off]').count()) > 0);
  await win.locator('[data-take-off]').click();
  check('Take it off the screens clears them', !!(await wait(async () => (await boothLive())?.kind === 'clear')));

  // Settings on the laptop: only what it uses
  await win.locator('nav[aria-label="Pages"] button', { hasText: 'Settings' }).click();
  await win.waitForTimeout(800);
  const panes = await win.locator('[data-pane]').evaluateAll((els) => els.map((e) => e.getAttribute('data-pane')));
  check('Settings has only what a preaching computer uses', panes.join() === 'bible,role,app', panes.join());
  check('…what it is for, and the booth it is connected to with its fingerprint', (await win.locator('[data-booth-connection]').innerText()).includes(boothPrint));
  await win.screenshot({ path: `${OUT}/pulpit-7-settings.png` });
  await audit('Settings on a preaching computer');

  // Not connected: it says so, and Show doesn't pretend
  await booth.app.close();
  await win.locator('nav[aria-label="Pages"] button', { hasText: 'In the pulpit' }).click();
  const lost = await wait(async () => (await win.locator('[data-not-connected]').count()) > 0, 20000);
  check('the booth gone: the pulpit says it isn’t connected, and Show is off', !!lost && (await win.locator('[data-show="Hebrews 6:19"]').isDisabled()));

  // The booth's Voice Verses opens again: the pulpit reconnects by itself (1.19.31)
  const again2 = await launch('pulpit-booth', { keep: true });
  const back = await wait(async () => (await win.locator('[data-booth-chip]').innerText()).includes('Connected to the booth'), 40000);
  check('the booth back: the pulpit reconnects by itself, nothing to do', !!back);
  await win.locator('[data-show="Hebrews 6:19"]').click();
  const upAgain = await wait(async () => (await again2.win.evaluate(() => window.__voiceVersesBus.recent().filter((e) => e.name === 'live.changed').at(-1)?.data))?.reference === 'Hebrews 6:19', 10000);
  check('…and Show works again', !!upAgain);
  await again2.app.close();

  check('no errors on the laptop', pulpit.errors.length === 0, pulpit.errors.join(' | '));
  check('no errors in the booth', booth.errors.length === 0, booth.errors.join(' | '));
  await pulpit.app.close();
  done();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
