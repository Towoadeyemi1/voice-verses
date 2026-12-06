// People and roles at the booth (1.19.38, approved mock-up docs/design/roles.html): turning it on
// makes the first super admin; people are added with a role and choose their own 4-digit code at
// the booth; someone else's part is to see only (who looks after it, open once by a super admin);
// Live is never locked and switching never touches the screens; 5 wrong codes wait a minute; who
// changed what is written down and can be put back; it stays with the last person after a restart.
const { OUT, launch, setBounds, showVerse, check, done } = require('./lib.cjs');

const pane = async (win, id) => {
  await win.evaluate((p) => (location.hash = `#/settings?pane=${p}`), id);
  await win.waitForTimeout(900);
};
const type = async (win, code) => {
  for (const d of code) {
    await win.keyboard.press(d);
    await win.waitForTimeout(60);
  }
  await win.waitForTimeout(900); // the code is checked (PBKDF2)
};
const locked = (win) => win.locator('[data-part-locked]').count();

(async () => {
  const { app, win, errors } = await launch('people');
  await setBounds(app, 1440, 900);

  // Off: nothing changes for a church that hasn't turned it on
  await pane(win, 'podcast');
  check('off: nothing is locked', (await locked(win)) === 0);
  check('off: no one is asked who is at the booth', (await win.locator('[data-who-is-here]').count()) === 0);

  // Turning it on: the first super admin
  await pane(win, 'people');
  check('People and roles starts off', (await win.locator('[data-people-off]').count()) === 1);
  await win.locator('#people-enabled').click();
  await win.locator('[data-your-name]').fill('Pastor Daniel');
  await win.locator('[data-your-code]').fill('1111');
  await win.locator('[data-your-code-again]').fill('1111');
  await win.locator('[data-turn-on-go]').click();
  check('a code too easy to guess is refused', /harder to guess/.test(await win.locator('[data-turn-on]').innerText()));
  await win.locator('[data-your-code]').fill('2580');
  await win.locator('[data-your-code-again]').fill('2580');
  await win.locator('[data-turn-on-go]').click();
  await win.waitForSelector('[data-people-page]', { timeout: 10000 });
  check('turning it on makes the first super admin, at the booth', /Pastor Daniel/.test(await win.locator('[data-who-chip]').innerText()));
  check('…listed as super admin 1 of 2', /Super admins · 1 of 2/.test(await win.locator('[data-super-admins]').innerText()));
  const stored = await win.evaluate(() => localStorage.getItem('voice-verses-people'));
  check('codes are kept only as a hash', !stored.includes('2580') && /codeHash/.test(stored));

  // Adding people with a role
  await win.locator('[data-new-name]').fill('Samuel');
  await win.locator('[data-add]').click();
  await win.waitForSelector('[data-person-page="Samuel"]');
  check('a new person starts as Runs the presentation', (await win.locator('[data-preset="present"]').getAttribute('aria-checked')) === 'true');
  check('…Live and alerts are always theirs', (await win.locator('[data-part-row="live"]').innerText()).includes('Always'));
  await win.locator('[data-part-row="screens"] [role="radio"]', { hasText: 'Change' }).click();
  await win.waitForTimeout(300);
  check('a part changed by hand makes their own role', (await win.evaluate(() => JSON.parse(localStorage.getItem('voice-verses-people')).people.find((p) => p.name === 'Samuel').parts.screens)) === 'change');
  await win.screenshot({ path: `${OUT}/people-1-person.png` });
  await win.locator('[data-back-to-people]').click();
  await win.locator('[data-new-name]').fill('Miriam');
  await win.locator('[data-new-role]').selectOption('songs');
  await win.locator('[data-add]').click();
  await win.locator('[data-back-to-people]').click();
  check('everyone else is listed with what they change', /Samuel[\s\S]*Screens and outputs[\s\S]*Miriam[\s\S]*Songs/.test(await win.locator('[data-everyone-else]').innerText()));
  await win.screenshot({ path: `${OUT}/people-2-list.png` });

  // Switch: the screens stay as they are; keys typed never reach Live
  await win.evaluate(() => (location.hash = '#/'));
  await win.waitForTimeout(1500);
  await showVerse(win, { book: 'John', chapter: 3, verse: 16, text: 'For God so loved the world, that he gave his only begotten Son', reference: 'John 3:16' });
  const before = await win.evaluate(() => localStorage.getItem('voice-verses-live'));
  await win.locator('[data-who-chip] [data-switch]').click();
  await win.waitForSelector('[data-who-is-here]');
  await win.keyboard.press('Space');
  await win.keyboard.press('Escape');
  await win.waitForTimeout(500);
  check('switching person leaves the screens as they are', (await win.evaluate(() => localStorage.getItem('voice-verses-live'))) === before);

  // Today's serving people come first (from the booth's kept copy of Voice Verses Online, D57)
  await win.evaluate(() => {
    const people = [{ placeId: 'p1', memberId: 'm1', name: 'Sister Miriam', team: 'Media', position: 'Presentation', status: 'yes', checkedInAt: null }];
    localStorage.setItem('voice-verses-online-today', JSON.stringify({ churchId: 'c', fetchedAt: new Date().toISOString(), services: [{ id: 'e1', title: 'Sunday', startsAt: new Date().toISOString(), boothServiceId: null, people }] }));
    window.dispatchEvent(new CustomEvent('voice-verses-online-today-changed'));
  });
  await win.waitForTimeout(300);
  const firstPerson = win.locator('[data-who-is-here] [data-person]').first();
  check('serving today comes first on Who is at the booth? (Sister Miriam online is Miriam here)', (await firstPerson.getAttribute('data-person')) === 'Miriam' && /^Serving today · Presentation · /.test(await firstPerson.locator('b + span').innerText()), await firstPerson.innerText());
  await win.screenshot({ path: `${OUT}/people-3b-serving-today.png` });
  await win.evaluate(() => (localStorage.removeItem('voice-verses-online-today'), window.dispatchEvent(new CustomEvent('voice-verses-online-today-changed'))));

  // Samuel's first time: he chooses his code
  await win.locator('[data-person="Samuel"]').click();
  check('the first time, they choose their code', /Choose your 4-digit code/.test(await win.locator('[data-code-pad]').innerText()));
  await win.screenshot({ path: `${OUT}/people-3-who.png` });
  await type(win, '1234');
  check('…not an easy one', /harder to guess/.test(await win.locator('[data-code-problem]').innerText()));
  await type(win, '4826');
  check('…then the same again', /same code again/.test(await win.locator('[data-code-pad]').innerText()));
  await type(win, '4826');
  await win.waitForTimeout(600);
  check('…and they are at the booth', (await win.locator('[data-who-is-here]').count()) === 0 && /Samuel/.test(await win.locator('[data-who-chip]').innerText()));

  // What Samuel can change
  await pane(win, 'screens');
  check('Samuel changes the screens', (await locked(win)) === 0);
  await pane(win, 'podcast');
  check('someone else’s part says who looks after it', /Pastor Daniel looks after the recordings and the podcast/.test(await win.locator('[data-part-locked]').innerText()));
  check('…and is to see only (inert, not faded)', await win.evaluate(() => document.querySelector('[data-part-content]').inert === true && getComputedStyle(document.querySelector('[data-part-content]')).opacity === '1'));
  await win.screenshot({ path: `${OUT}/people-4-locked.png` });
  await win.locator('[data-open-once]').click();
  await win.waitForSelector('[data-open-once-dialog]');
  await type(win, '2580');
  await win.waitForTimeout(500);
  check('a super admin opens it once', (await locked(win)) === 0);
  await pane(win, 'screens');
  await pane(win, 'podcast');
  check('…until they leave that page', (await locked(win)) === 1);
  await win.evaluate(() => (location.hash = '#/service-planner'));
  await win.waitForTimeout(1200);
  check('Services are locked for Samuel', (await win.locator('[data-part-locked="services"]').count()) === 1);
  await win.evaluate(() => (location.hash = '#/'));
  await win.waitForTimeout(1200);
  check('Live is never locked', (await locked(win)) === 0 && (await win.locator('[data-guide="take"]').count()) === 1);

  // A change Samuel makes is written down
  await win.evaluate(() => localStorage.setItem('voice-verses-screen-shapes', JSON.stringify({ projection: '4:3' })));
  await win.waitForTimeout(400);

  // Five wrong codes wait a minute
  await win.locator('[data-who-chip] [data-switch]').click();
  await win.locator('[data-person="Pastor Daniel"]').click();
  for (let i = 0; i < 5; i++) await type(win, '0000');
  check('5 wrong codes wait a minute', /Wait \d+ seconds/.test(await win.locator('[data-code-problem]').innerText()));
  check('…the keys wait too', await win.locator('[data-code-pad] [data-key="1"]').isDisabled());
  await win.locator('[data-stay]').click();
  await win.waitForTimeout(400);
  check('Stay as … goes back to who was there', /Samuel/.test(await win.locator('[data-who-chip]').innerText()));

  // Miriam: songs only
  await win.locator('[data-who-chip] [data-switch]').click();
  await win.locator('[data-person="Miriam"]').click();
  await type(win, '7319');
  await type(win, '7319');
  await win.evaluate(() => (location.hash = '#/media-library'));
  await win.waitForTimeout(1500);
  check('Media: Miriam can’t change pictures', (await win.locator('[data-part-locked="media"]').count()) === 1);
  await win.locator('[data-songs-only]').click();
  await win.waitForTimeout(500);
  check('…and changes the songs', (await locked(win)) === 0);

  // Restart: it stays with the last person (never signed out in the middle of a service)
  await app.close();
  const again = await launch('people', { keep: true });
  await setBounds(again.app, 1440, 900);
  const w2 = again.win;
  await w2.waitForTimeout(1000);
  check('after a restart it stays with the last person', (await w2.locator('[data-who-is-here]').count()) === 0 && /Miriam/.test(await w2.locator('[data-who-chip]').innerText()));

  // Who changed what, and Put it back
  await w2.locator('[data-who-chip] [data-switch]').click();
  await w2.locator('[data-person="Pastor Daniel"]').click();
  await w2.waitForTimeout(300);
  const waiting = /Wait/.test(await w2.locator('[data-code-problem]').innerText());
  if (waiting) await w2.waitForFunction(() => !/Wait/.test(document.querySelector('[data-code-problem]')?.textContent ?? ''), null, { timeout: 70000 });
  await type(w2, '2580');
  await pane(w2, 'people');
  await w2.locator('[data-open-log]').click();
  await w2.waitForSelector('[data-who-changed-what]');
  await w2.waitForTimeout(500);
  const log = await w2.locator('[data-who-changed-what]').innerText();
  check('who changed what lists sign-ins', /Samuel chose their code and signed in/.test(log));
  check('…opening once, by whom', /Pastor Daniel opened after the service and podcast for Samuel, once/.test(log));
  check('…and Samuel’s change', /Samuel changed the shape of a screen/.test(log));
  await w2.screenshot({ path: `${OUT}/people-5-log.png` });
  await w2.locator('[data-change="changed the shape of a screen"] [data-put-back]').click();
  await w2.waitForTimeout(600);
  check('Put it back undoes it', (await w2.evaluate(() => localStorage.getItem('voice-verses-screen-shapes'))) === null);
  check('…and says so', /Put back by Pastor Daniel/.test(await w2.locator('[data-change="changed the shape of a screen"]').innerText()));

  // Turning it off: anyone changes anything, as before
  await w2.locator('[data-back-to-people]').click();
  await w2.locator('#people-enabled').click();
  await w2.waitForTimeout(400);
  await pane(w2, 'podcast');
  check('turned off, nothing is locked', (await locked(w2)) === 0 && (await w2.locator('[data-who-chip]').count()) === 0);

  check('no errors', !errors.length && !again.errors.length, [...errors, ...again.errors].join(' | '));
  await again.app.close();
  done();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
