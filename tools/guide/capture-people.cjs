/**
 * The user guide's pictures for People and roles (1.19.38): Who is at the booth?, Settings → People
 * and roles, what one person can change, a part someone else looks after, and Who changed what.
 * Writes docs/user-guide/img/people-1-who.jpg … people-5-log.jpg.
 *   ELECTRON_BUILD=true npx vite build && xvfb-run -a -s "-screen 0 3840x1600x24" node tools/guide/capture-people.cjs
 * then python3 tools/guide/build.py
 */
const path = require('path');
const { launch, setBounds } = require('../e2e/lib.cjs');
const { m, makeShot } = require('./marks.cjs');

const IMG = path.resolve(__dirname, '../../docs/user-guide/img');
const only = process.env.SHOTS ? new Set(process.env.SHOTS.split(',')) : null;
const missing = [];
const shot = makeShot(IMG, only, missing);

const pane = async (win, id) => {
  await win.evaluate((p) => (location.hash = `#/settings?pane=${p}`), id);
  await win.waitForTimeout(900);
};
const type = async (win, code) => {
  for (const d of code) await win.keyboard.press(d);
  await win.waitForTimeout(900);
};
const add = async (win, name, role) => {
  await win.locator('[data-new-name]').fill(name);
  await win.locator('[data-new-role]').selectOption(role);
  await win.locator('[data-add]').click();
  await win.waitForSelector(`[data-person-page="${name}"]`);
};
/** Scrolls whatever scrolls so the element's top sits just under the page bar */
const reveal = (win, selector) =>
  win.evaluate((sel) => {
    const el = document.querySelector(sel);
    let p = el.parentElement;
    while (p && !(p.scrollHeight > p.clientHeight && /auto|scroll/.test(getComputedStyle(p).overflowY))) p = p.parentElement;
    (p ?? document.scrollingElement).scrollBy(0, el.getBoundingClientRect().top - 90);
  }, selector);
const back = (win) => win.locator('[data-back-to-people]').click();
const signInAs = async (win, name, code, first = false) => {
  await win.locator('[data-who-chip] [data-switch]').click();
  await win.locator(`[data-person="${name}"]`).click();
  await type(win, code);
  if (first) await type(win, code);
  await win.waitForTimeout(500);
};

(async () => {
  const { app, win } = await launch('guide-people');
  await setBounds(app, 1440, 900);

  // The first super admin, then the people who use the booth
  await pane(win, 'people');
  await win.locator('#people-enabled').click();
  await win.locator('[data-your-name]').fill('Pastor Daniel');
  await win.locator('[data-your-code]').fill('2580');
  await win.locator('[data-your-code-again]').fill('2580');
  await win.locator('[data-turn-on-go]').click();
  await win.waitForSelector('[data-people-page]');
  await add(win, 'Brother James', 'admin');
  await win.locator('[data-make-super]').click();
  await back(win);
  await add(win, 'Sister Ruth', 'present');
  await back(win);
  await add(win, 'Samuel', 'present');
  await win.locator('[data-part-row="screens"] [role="radio"]', { hasText: 'Change' }).click();
  await back(win);
  await add(win, 'Esther', 'plan');
  await back(win);
  await add(win, 'Miriam', 'songs');
  await back(win);
  await add(win, 'David', 'podcast');
  await back(win);
  await win.waitForTimeout(4500); // the messages go

  await win.evaluate(() => document.querySelector('.st-main')?.scrollTo(0, 0));
  await shot(win, 'people-2-list', [
    m(win.locator('[data-new-name]'), 1, 'tl'),
    m(win.locator('[data-add-person] [data-add]'), 2, 'tr'),
    m(win.locator('[data-super-admins]'), 3, 'tl'),
    m(win.locator('[data-person-row="Sister Ruth"] .pp-parts'), 4, 'bl'),
    m(win.locator('[data-change-person="Sister Ruth"]'), 5, 'tr'),
  ]);
  await win.locator('[data-change-person="Samuel"]').click();
  await win.waitForSelector('[data-person-page="Samuel"]');
  await win.evaluate(() => document.querySelector('.st-main')?.scrollTo(0, 0));
  await win.waitForTimeout(300);
  await shot(win, 'people-3-person', [
    m(win.locator('[data-preset="present"]'), 1, 'tl'),
    m(win.locator('[data-part-row="live"] .pp-always'), 2, 'tr'),
    m(win.locator('[data-part-row="screens"] [role="radiogroup"]'), 3, 'tr'),
    m(win.locator('[data-new-code]'), 4, 'bl'),
    m(win.locator('[data-make-super]'), 5, 'br'),
  ]);
  await back(win);

  // Who is at the booth? Samuel's first time
  await win.evaluate(() => (location.hash = '#/'));
  await win.waitForTimeout(1500);
  await win.locator('[data-who-chip] [data-switch]').click();
  await win.locator('[data-person="Samuel"]').click();
  await win.keyboard.press('4');
  await win.keyboard.press('8');
  await win.waitForTimeout(300);
  await shot(win, 'people-1-who', [
    m(win.locator('[data-person="Samuel"]'), 1, 'tl'),
    m(win.locator('[data-code-pad] .pp-label'), 2, 'tl'),
    m(win.locator('[data-code-pad] .pp-keys'), 3, 'br'),
    m(win.locator('[data-who-is-here] .st-note'), 4, 'bl'),
    m(win.locator('[data-stay]'), 5, 'bl'),
  ]);
  await win.keyboard.press('2');
  await win.keyboard.press('6');
  await win.waitForTimeout(900);
  await type(win, '4826');
  await win.waitForTimeout(500);

  // A part someone else looks after
  await win.evaluate(() => localStorage.setItem('voice-verses-screen-shapes', JSON.stringify({ projection: '16:10' })));
  await pane(win, 'podcast');
  await shot(win, 'people-4-locked', [
    m(win.locator('[data-who-chip]'), 1, 'bl'),
    m(win.locator('[data-part-locked] h2'), 2, 'after'),
    m(win.locator('[data-open-once]'), 3, 'bl'),
    m(win.locator('[data-back-to-live]'), 4, 'br'),
  ]);
  await win.locator('[data-open-once]').click();
  await win.waitForSelector('[data-open-once-dialog]');
  await win.locator('[data-super="Pastor Daniel"]').click();
  await win.keyboard.press('2');
  await win.waitForTimeout(200);
  await shot(win, 'people-4b-open-once', [m(win.locator('[data-super="Pastor Daniel"]'), 1, 'tl'), m(win.locator('[data-open-once-dialog] [data-code-pad]'), 2, 'tr')]);
  await type(win, '580');

  // A few more at the booth, then Who changed what
  await signInAs(win, 'Miriam', '7319', true);
  await signInAs(win, 'Pastor Daniel', '2580');
  await pane(win, 'people');
  await win.locator('[data-open-log]').click();
  await win.waitForSelector('[data-who-changed-what]');
  await win.waitForTimeout(500);
  await reveal(win, '[data-who-changed-what]');
  await win.waitForTimeout(300);
  await shot(win, 'people-5-log', [
    m(win.locator('[data-who-changed-what] [role="radiogroup"]'), 1, 'tr'),
    m(win.locator('[data-change="changed the shape of a screen"]'), 2, 'tl'),
    m(win.locator('[data-change="changed the shape of a screen"] [data-put-back]'), 3, 'tr'),
  ]);

  await app.close();
  if (missing.length) {
    console.log('Marks not found:', missing.join(', '));
    process.exit(1);
  }
  console.log('People and roles pictures taken');
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
