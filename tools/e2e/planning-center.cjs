// Planning Center (1.19.27, approved mock-up docs/design/planning-center.html, D42), against a
// stand-in that answers like Planning Center's API (VV_TEST_PCO_BASE), so it needs no account:
//  - Settings → Planning Center: the steps; a wrong key says so under the fields; the right one connects
//    (the church, the person, its services, each as a type of service, on or off);
//  - by themselves: tomorrow's plan comes in as two services (9:00 and 11:00): parts, songs with words
//    and credits (also in the song library), the reading as verse slides, notes, times, pictures and a
//    video downloaded; a song with no words needs a look, with Add its words;
//  - a change in Planning Center comes in by itself, with what changed, keeping what was added here;
//  - Add its words: once typed, the song's words come in;
//  - in the last hour the changes wait (a message, then Bring them in);
//  - When I choose: plans are listed with Bring in; Disconnect keeps the services.
const http = require('http');
const { OUT, launch, seedMedia, check, done } = require('./lib.cjs');
const { auditContrast } = require('../checks/check-contrast.cjs');
const { planItems } = require('../checks/fixtures/planning-center-plan.cjs');

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const day = (offset, h, m = 0) => {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  d.setHours(h, m, 0, 0);
  return d;
};

(async () => {
  // ---- The stand-in for Planning Center
  const pco = { changed: false, firstTime: day(1, 9), extraPlan: false, requests: [] };
  const KEY = 'Basic ' + Buffer.from('app-id-123:the-secret').toString('base64');
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://x');
    pco.requests.push(`${req.method} ${url.pathname}`);
    const json = (body, status = 200) => res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(body));
    if (url.pathname.startsWith('/files/')) {
      const video = url.pathname.endsWith('.mp4');
      return res.writeHead(200, { 'content-type': video ? 'video/mp4' : 'image/png', 'content-length': video ? 64 : PNG.length }).end(video ? Buffer.alloc(64) : PNG);
    }
    if (req.headers.authorization !== KEY) return json({ errors: [{ status: '401', title: 'Unauthorized' }] }, 401);
    const base = `http://127.0.0.1:${server.address().port}`;
    const p = url.pathname;
    if (p === '/services/v2') return json({ data: { type: 'Organization', id: '1', attributes: { name: 'Grace Community Church' } } });
    if (p === '/services/v2/me') return json({ data: { type: 'Person', id: '9', attributes: { full_name: 'Sam Taylor' } } });
    if (p === '/services/v2/service_types') return json({ data: [['st1', 'Sunday Celebration'], ['st2', 'Wednesday Bible Study'], ['st3', 'Youth Night']].map(([id, name]) => ({ type: 'ServiceType', id, attributes: { name, archived_at: null } })), links: {} });
    const plans = p.match(/^\/services\/v2\/service_types\/(\w+)\/plans$/);
    if (plans) {
      const time = (id, at) => ({ type: 'PlanTime', id, attributes: { time_type: 'service', starts_at: at.toISOString(), name: '' } });
      if (plans[1] === 'st1') {
        const second = new Date(pco.firstTime.getTime() + 2 * 3600_000);
        const list = [{ type: 'Plan', id: 'p1', attributes: { title: 'Hope that holds', series_title: 'Advent', sort_date: pco.firstTime.toISOString(), items_count: 12, updated_at: pco.changed ? '2026-12-01T10:00:00Z' : '2026-11-30T10:00:00Z' }, relationships: { plan_times: { data: [{ type: 'PlanTime', id: 't1' }, { type: 'PlanTime', id: 't2' }] } } }];
        const included = [time('t1', pco.firstTime), time('t2', second)];
        if (pco.extraPlan) {
          list.push({ type: 'Plan', id: 'p3', attributes: { title: 'Carols', series_title: '', sort_date: day(8, 18).toISOString(), items_count: 1, updated_at: '2026-11-30T10:00:00Z' }, relationships: { plan_times: { data: [{ type: 'PlanTime', id: 't3' }] } } });
          included.push(time('t3', day(8, 18)));
        }
        return json({ data: list, included, links: {} });
      }
      if (plans[1] === 'st2') return json({ data: [{ type: 'Plan', id: 'p2', attributes: { title: 'Romans', sort_date: day(2, 19).toISOString(), items_count: 1, updated_at: '2026-11-30T10:00:00Z' }, relationships: { plan_times: { data: [{ type: 'PlanTime', id: 't4' }] } } }], included: [time('t4', day(2, 19))], links: {} });
      return json({ data: [], included: [], links: {} });
    }
    const items = p.match(/^\/services\/v2\/service_types\/\w+\/plans\/(\w+)\/items$/);
    if (items) {
      if (items[1] === 'p1') return json(planItems({ changed: pco.changed }));
      return json({ data: [{ type: 'Item', id: `${items[1]}-1`, attributes: { item_type: 'item', title: 'Reading: Romans 8:28', sequence: 1, length: 600, service_position: 'during' }, relationships: {} }], included: [], links: {} });
    }
    const open = p.match(/^\/services\/v2\/media\/\w+\/attachments\/(\w+)\/open$/);
    if (open && req.method === 'POST') return json({ data: { type: 'AttachmentActivity', id: 'a', attributes: { attachment_url: `${base}/files/${open[1]}${open[1] === 'f3' ? '.mp4' : '.png'}` } } }, 201);
    json({ errors: [{ status: '404' }] }, 404);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  process.env.VV_TEST_PCO_BASE = `http://127.0.0.1:${server.address().port}`;

  const { app, win, errors } = await launch('planning-center');
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setBounds({ x: 0, y: 0, width: 1440, height: 1000 }));
  const until = async (fn, ms = 20000) => {
    const end = Date.now() + ms;
    while (Date.now() < end) {
      if (await fn().catch(() => false)) return true;
      await win.waitForTimeout(200);
    }
    return false;
  };
  const text = (sel) => win.locator(sel).first().innerText().catch(() => '');
  const go = async (hash, wait = 1500) => {
    await win.evaluate((h) => (location.hash = h), hash);
    await win.waitForTimeout(wait);
  };
  const services = () => win.evaluate(() => new Promise((res) => {
    const r = indexedDB.open('cornerstone-bible-db');
    r.onsuccess = () => { const g = r.result.transaction('services').objectStore('services').getAll(); g.onsuccess = () => res(g.result); };
  }));
  const media = () => win.evaluate(() => new Promise((res) => {
    const r = indexedDB.open('cornerstone-bible-db');
    r.onsuccess = () => { const g = r.result.transaction('media').objectStore('media').getAll(); g.onsuccess = () => res(g.result); };
  }));
  const fromPco = async () => (await services()).filter((s) => s.from?.app === 'Planning Center');
  const readable = async (name) => {
    // The page itself: messages in the corner may be fading in or out (contrast.cjs measures them shown)
    const hide = await win.addStyleTag({ content: '[data-sonner-toaster]{display:none!important}' });
    const res = await auditContrast(win);
    await hide.evaluate((el) => el.remove());
    const fails = res.filter((r) => !r.pass);
    check(`${name}: every word readable`, fails.length === 0, fails.map((f) => `${f.ratio} "${f.text}"`).join(', '));
  };
  await win.waitForTimeout(2500);
  // A song the church brought in from SongSelect, under a slightly different title (words written for this test)
  await seedMedia(win, [{ id: 'ss-morning', type: 'song', name: 'Morning Has Broken (Choir)', category: 'SongSelect', author: 'A Test Writer', ccliNumber: '99999', lyrics: 'Verse 1\nWords written for this test\nAnd a second line\n\nVerse 2\nA second verse for the test' }]);

  // ---- Connect
  await go('#/settings?pane=planningcenter');
  check('Settings → Planning Center: the three steps to connect', /Open Planning Center’s page for apps[\s\S]*Personal Access Tokens[\s\S]*Application ID and the Secret/.test(await text('[data-pco="connect"]')));
  await win.screenshot({ path: `${OUT}/planning-center-1-connect.png` });
  await readable('Connect');
  await win.locator('[data-pco-id]').fill('app-id-123');
  await win.locator('[data-pco-secret]').fill('wrong-secret');
  await win.locator('[data-pco-connect]').click();
  check('a wrong key: says so under the fields, in words', await until(async () => /didn’t accept the Application ID and Secret/.test(await text('[data-field-problem]'))), await text('[data-field-problem]'));
  check('…and keeps nothing', (await win.evaluate(() => localStorage.getItem('voice-verses-planning-center'))) === null);
  await win.locator('[data-pco-secret]').fill('the-secret');
  await win.locator('[data-pco-connect]').click();
  check('the right key: connected to the church, as the person', await until(async () => /Connected to Grace Community Church[\s\S]*As Sam Taylor/.test(await text('[data-pco-connected]'))), await text('[data-pco="connected"]'));
  check('its services are listed, each on, as a type of service', await until(async () => (await win.locator('[data-pco-type]').count()) === 3) && /As a sunday service/i.test(await text('[data-pco-type="Sunday Celebration"]')), await text('[data-pco-type="Sunday Celebration"]'));
  await win.locator('[data-pco-type="Youth Night"] [role="switch"]').click();
  check('a service can be left out', (await win.locator('[data-pco-type="Youth Night"] [role="switch"]').getAttribute('aria-checked')) === 'false');

  // ---- By themselves: tomorrow's plan as two services
  check('the plans come in by themselves', await until(async () => (await fromPco()).length === 3, 30000), JSON.stringify((await fromPco()).map((s) => `${s.name} ${s.startTime}`)));
  check('…and the next plan is shown with each service', /Next: .*9:00 and 11:00/.test(await text('[data-pco-type="Sunday Celebration"]')), await text('[data-pco-type="Sunday Celebration"]'));
  await win.screenshot({ path: `${OUT}/planning-center-2-connected.png` });
  await readable('Connected');
  const all = await fromPco();
  const nine = all.find((s) => s.name === 'Sunday Celebration' && s.startTime === '09:00');
  check('each service time is its own service (9:00 and 11:00)', !!nine && all.some((s) => s.name === 'Sunday Celebration' && s.startTime === '11:00'));
  check('…the parts from the headers', nine?.sections.map((s) => s.name).join(', ') === 'Before the service, Worship, The Word, Notices, After the service', nine?.sections.map((s) => s.name).join(', '));
  const holy = nine?.sections[1].subsections[0];
  check('…a song with its words in order and its credits', holy?.slides.length === 4 && /Reginald Heber/.test(holy.slides[0].credits ?? ''), JSON.stringify(holy?.slides.map((s) => s.sectionLabel)));
  check('…the reading as verse slides from the Bible here', nine?.sections[2].subsections[0].slides.length === 3 && nine.sections[2].subsections[0].slides[0].verse?.book === 'John', JSON.stringify(nine?.sections[2].subsections[0].slides.map((s) => s.title)));
  check('…notes for the stage monitor and the sermon’s time', /Preacher: Three points/.test(nine?.sections[2].subsections[1].presenterNotes ?? '') && nine?.sections[2].subsections[1].countdown?.durationMinutes === 35);
  const notices = nine?.sections[3].subsections[0];
  check('…the pictures downloaded and kept here', notices?.slides.filter((s) => s.type === 'image').every((s) => s.imageUrl.startsWith('data:image/png')) && notices.slides.length === 3, JSON.stringify(notices?.slides.map((s) => (s.imageUrl ?? s.mediaId ?? '').slice(0, 30))));
  const lib = await media();
  check('…the video kept in the media library', notices?.slides[2]?.mediaId === 'pco-video-f3' && lib.some((m) => m.id === 'pco-video-f3' && m.type === 'video'));
  // (Holy, Holy, Holy is one of the sample songs, so it isn't added twice)
  check('…the songs with words kept in the song library, once', lib.filter((m) => m.type === 'song' && m.name === 'Be Thou My Vision').length === 1 && lib.filter((m) => m.type === 'song' && m.name === 'Holy, Holy, Holy').length === 1, JSON.stringify(lib.filter((m) => m.type === 'song').map((m) => `${m.name} (${m.category ?? ''})`)));
  check('the midweek plan came in as its type of service', all.some((s) => s.name === 'Wednesday Bible Study' && s.type === 'Bible study'));

  await go(`#/service-planner?service=${encodeURIComponent(nine.id)}`, 2000);
  check('Services: where it came from, what came, and what needs a look', /Came in from Planning Center just now: 8 items, 3 songs, 1 reading, 3 pictures and videos/.test(await text('[data-pco-came]')) && /“Morning Has Broken” has no words in Planning Center/.test(await text('[data-pco-came]')), await text('[data-pco-came]'));
  await win.screenshot({ path: `${OUT}/planning-center-3-came-in.png` });
  await readable('A service that came in');

  // ---- Songs that may be it (1.19.28): Use these words, then Change
  const choice = win.locator('[data-pco-choice="Morning Has Broken (Choir)"]').first();
  check('a song with no words: the songs Voice Verses has that may be it', await until(async () => /Morning Has Broken \(Choir\)\s*From SongSelect[\s\S]*A Test Writer · CCLI Song # 99999 · 2 sections[\s\S]*Words written for this test/.test(await choice.innerText())), await choice.innerText().catch(() => ''));
  await win.screenshot({ path: `${OUT}/planning-center-3b-choices.png` });
  await readable('Songs that may be it');
  await choice.locator('[data-pco-use-words]').click();
  const morningSlides = async (id) => (await fromPco()).find((s) => s.id === id)?.sections[1].subsections.find((x) => x.name === 'Morning Has Broken')?.slides ?? [];
  const elevenId = all.find((s) => s.name === 'Sunday Celebration' && s.startTime === '11:00').id;
  check('Use these words: its words go into this service and every service that sings it', await until(async () => (await morningSlides(nine.id)).length === 2 && (await morningSlides(elevenId)).length === 2), JSON.stringify((await morningSlides(nine.id)).map((s) => s.content)));
  check('…with credits on the first slide', /A Test Writer · CCLI Song # 99999/.test((await morningSlides(nine.id))[0]?.credits ?? ''), (await morningSlides(nine.id))[0]?.credits);
  check('…and the Services page says which words it uses, with Change', await until(async () => /Morning Has Broken: the words from SongSelect \(“Morning Has Broken \(Choir\)”\)/.test(await text('[data-pco-chosen]'))), await text('[data-pco-chosen]'));
  await win.screenshot({ path: `${OUT}/planning-center-3c-chosen.png` });
  await readable('Words chosen');
  await win.locator('[data-pco-change-words]').first().click();
  check('Change: the words come out again, and the songs that may be it are offered again', await until(async () => (await morningSlides(nine.id)).length === 0 && (await win.locator('[data-pco-choice]').count()) > 0));

  // ---- Changed here: an item added after the first song
  await win.evaluate((id) => new Promise((res) => {
    const r = indexedDB.open('cornerstone-bible-db');
    r.onsuccess = () => {
      const store = r.result.transaction('services', 'readwrite').objectStore('services');
      const g = store.get(id);
      g.onsuccess = () => {
        const s = g.result;
        s.sections[1].subsections.splice(1, 0, { id: 'welcome-here', name: 'Welcome slide', slides: [{ id: 'w', type: 'announcement', title: 'Welcome', content: 'Welcome' }] });
        store.put(s).onsuccess = res;
      };
    };
  }), nine.id);

  // ---- A change in Planning Center, more than an hour before: it comes in by itself
  pco.changed = true;
  await go('#/settings?pane=planningcenter');
  await win.locator('[data-pco-check]').click();
  check('a change there comes in by itself (more than an hour before)', await until(async () => (await fromPco()).find((s) => s.id === nine.id)?.sections[1].subsections.some((x) => x.name === 'It Is Well with My Soul')));
  const after = (await fromPco()).find((s) => s.id === nine.id);
  check('…keeping what was added here, after the item it followed', after.sections[1].subsections.map((x) => x.name).join(', ') === 'Holy, Holy, Holy, Welcome slide, Be Thou My Vision, It Is Well with My Soul, Morning Has Broken', after.sections[1].subsections.map((x) => x.name).join(', '));
  await go(`#/service-planner?service=${encodeURIComponent(nine.id)}`, 2000);
  const note = await text('[data-pco-changed]');
  check('Services: what changed, in words', /changes came in from Planning Center/.test(note) && /Added\s*“It Is Well with My Soul”, after “Be Thou My Vision”/i.test(note) && /Hope that holds: 35 → 40 minutes/.test(note) && /Kept\s*“Welcome slide”/i.test(note), note);
  await readable('Changes that came in');

  // ---- Add its words
  await win.locator('[data-pco-add-words]').first().click();
  check('Type its words opens the song, ready for its words', await until(async () => /Lyrics · Morning Has Broken/.test(await text('[role="dialog"]'))));
  await win.locator('[role="dialog"] textarea').fill('Verse 1\nMorning has broken like the first morning\nBlackbird has spoken like the first bird');
  await win.locator('[role="dialog"] button').filter({ hasText: /^Save/ }).click();
  check('…and once saved, the services get them', await until(async () => ((await fromPco()).find((s) => s.id === nine.id)?.sections[1].subsections.find((x) => x.name === 'Morning Has Broken')?.slides.length ?? 0) > 0, 20000));

  // ---- In the last hour: the changes wait
  pco.firstTime = new Date(Date.now() + 45 * 60_000);
  await go('#/settings?pane=planningcenter');
  await win.locator('[data-pco-check]').click();
  check('in the last hour, a change waits: a message says so', await until(async () => /Planning Center changed Sunday Celebration · 09:00/.test(await text('[data-sonner-toast]'))), await text('[data-sonner-toast]'));
  const stillNine = (await fromPco()).find((s) => s.id === nine.id);
  check('…and nothing moved', stillNine.startTime === '09:00');
  await go('#/service-planner', 2000);
  const waiting = await text('[data-pco-waiting]');
  check('Services: the waiting changes, why they wait, and Bring them in', /Planning Center changed Sunday Celebration · 09:00[\s\S]*minutes before the service, so the changes wait for you[\s\S]*(Starts at|Now on)/.test(waiting), waiting);
  await win.screenshot({ path: `${OUT}/planning-center-4-waiting.png` });
  await readable('Changes waiting');
  await win.locator('[data-pco-bring-changes]').click();
  const hhmm = `${String(pco.firstTime.getHours()).padStart(2, '0')}:${String(pco.firstTime.getMinutes()).padStart(2, '0')}`;
  check('Bring them in: the changes come in', await until(async () => (await fromPco()).find((s) => s.id === nine.id)?.startTime === hhmm) && (await win.locator('[data-pco-waiting]').count()) === 0);

  // ---- A service deleted here doesn't come back by itself
  const eleven = (await fromPco()).find((s) => s.from.id === 'p1:t2');
  await go(`#/service-planner?service=${encodeURIComponent(eleven.id)}`, 2000);
  await win.locator('[data-day-service]').filter({ hasText: eleven.startTime }).filter({ hasText: 'Sunday Celebration' }).locator('button[title="Delete this service"]').click();
  await until(async () => !(await fromPco()).some((s) => s.id === eleven.id));
  await go('#/settings?pane=planningcenter');
  await win.locator('[data-pco-check]').click();
  await win.waitForTimeout(800);
  await until(async () => !/Checking/.test(await text('[data-pco-check]')));
  check('a service deleted here doesn’t come back by itself', !(await fromPco()).some((s) => s.from.id === 'p1:t2'), JSON.stringify((await fromPco()).map((s) => s.from.id)));

  // ---- When I choose
  pco.extraPlan = true;
  await go('#/settings?pane=planningcenter');
  await win.locator('[data-pco-mode="choose"]').click();
  await win.locator('[data-pco-check]').click();
  await until(async () => !/Checking/.test(await text('[data-pco-check]')));
  await go('#/service-planner', 2000);
  check('When I choose: a new plan is listed with Bring in', await until(async () => /Sunday Celebration ·[\s\S]*Carols/.test(await text('[data-pco-available]'))), await text('[data-pco-available]'));
  check('…and doesn’t come in by itself', !(await fromPco()).some((s) => s.from.id === 'p3:t3'));
  await win.locator('[data-pco-plan="Sunday Celebration"]').filter({ hasText: 'Carols' }).locator('button').click();
  check('Bring in brings it in', await until(async () => (await fromPco()).some((s) => s.from.id === 'p3:t3')));

  // ---- Disconnect
  await go('#/settings?pane=planningcenter');
  await win.locator('[data-pco-disconnect]').click();
  check('Disconnect: back to the steps, and the services stay', await until(async () => (await win.locator('[data-pco="connect"]').count()) === 1) && (await fromPco()).length === 3);
  check('only Planning Center’s own addresses were asked for', pco.requests.every((r) => /^(GET|POST) \/(services\/v2|files)/.test(r)), pco.requests.filter((r) => !/^(GET|POST) \/(services\/v2|files)/.test(r)).join(', '));
  check('no errors in the window', errors.length === 0, errors.join(' | '));
  await app.close();
  server.close();
  done();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
