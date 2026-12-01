// Training for the preacher (1.19.31): on a computer for Preparing and preaching, Training is in the
// page bar and has the preacher's lessons only. Show me "Write a sermon" writes one in practice and
// takes it out again; Let me try waits for the preacher and keeps what they wrote; Show me "Preach
// from the pulpit" shows a verse, moves on and clears, with no booth at all; "Connect to the booth"
// opens and closes Connect. Practise in the pulpit, and nothing reaches a booth, is checked in pulpit.cjs.
const { OUT, launch, answerVoice, check, done } = require('./lib.cjs');

(async () => {
  const { app, win, errors } = await launch('preacher-training');
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setBounds({ x: 0, y: 0, width: 1440, height: 960 }));
  await win.evaluate(() => {
    localStorage.setItem('voice-verses-guide-voice', 'off');
    localStorage.setItem('voice-verses-role', 'pulpit');
    location.hash = '#/sermons';
    location.reload();
  });
  await win.waitForTimeout(2500);
  const say = () => win.locator('[data-guide-say]').innerText().catch(() => '');
  const until = async (fn, ms) => {
    const end = Date.now() + ms;
    while (Date.now() < end) {
      if (await fn().catch(() => false)) return true;
      await win.waitForTimeout(250);
    }
    return false;
  };
  const sermons = () =>
    win.evaluate(
      () =>
        new Promise((res) => {
          const r = indexedDB.open('cornerstone-bible-db');
          r.onsuccess = () => {
            const q = r.result.transaction('files').objectStore('files').get('sermons');
            q.onsuccess = () => (q.result ? q.result.text().then((t) => res(JSON.parse(t).map((s) => s.title))) : res([]));
          };
        }),
    );
  const progress = () => win.evaluate(() => JSON.parse(localStorage.getItem('voice-verses-training') || '{}'));
  const ended = () => until(async () => (await win.locator('[data-guide-card]').count()) === 0, 90000);
  const start = async (id, mode = 'show') => {
    await win.locator('nav[aria-label="Pages"] button', { hasText: 'Training' }).click();
    await win.waitForTimeout(1000);
    await win.locator(`[data-lesson="${id}"] [data-lesson-${mode}]`).click();
    await answerVoice(win);
  };

  const nav = await win.locator('nav[aria-label="Pages"] button').allInnerTexts();
  check('Training is in the preacher’s page bar', nav.join('|') === 'My sermons|In the pulpit|Training|Settings', nav.join('|'));
  await win.locator('nav[aria-label="Pages"] button', { hasText: 'Training' }).click();
  await win.waitForTimeout(1000);
  const lessons = await win.locator('[data-lesson]').evaluateAll((els) => els.map((e) => e.dataset.lesson));
  check('…with the preacher’s lessons only', lessons.join() === 'write-sermon,preach,connect-booth', lessons.join());
  check('…and practice explained for the preacher', (await win.locator('[data-training]').innerText()).includes('nothing reaches the booth or the screens'));
  await win.screenshot({ path: `${OUT}/preacher-training-1.png` });

  // Show me: Write a sermon
  await start('write-sermon');
  check('Show me writes a sermon, in practice', await until(async () => (await win.locator('[data-practice-band]').innerText()).includes('nothing goes to the booth'), 8000));
  check('…its title typed', await until(async () => (await win.locator('[data-sermon-title]').inputValue()) === 'Practice sermon', 30000));
  check('…a scripture with its words', await until(async () => (await win.locator('[data-verse-preview]').count()) > 0, 40000));
  await win.screenshot({ path: `${OUT}/preacher-training-2-write.png` });
  check('…and the words to say', await until(async () => (await win.locator('[data-words-text]').inputValue().catch(() => '')) === 'A refuge is a safe place.', 40000));
  check('…then ends, ticked off', (await ended()) && !!(await progress()).done?.['write-sermon']);
  await win.waitForTimeout(1500);
  check('Show me’s example sermon is taken out again', !(await sermons()).includes('Practice sermon'), (await sermons()).join(','));
  check('…and practice ends', (await win.locator('[data-practice-band]').count()) === 0);

  // Let me try: Write a sermon
  await start('write-sermon', 'try');
  await until(async () => /New sermon/.test(await say()), 8000);
  await win.locator('[data-new-sermon]').first().click();
  check('Let me try waits, then goes on when the preacher does it', await until(async () => /title/.test(await say()), 8000));
  await win.locator('[data-sermon-title]').fill('My own first sermon');
  await until(async () => /Its day/.test(await say()), 8000);
  await until(async () => /first point/.test(await say()), 15000);
  await win.locator('[data-point-text]').first().fill('Grace');
  await until(async () => /add a scripture/.test(await say()), 8000);
  await win.locator('[data-add-block="scripture"]').click();
  await until(async () => /Psalm 46:1/.test(await say()), 8000);
  await win.locator('[data-scripture-ref]').first().fill('Psalm 46:1');
  await until(async () => /Add words to say/.test(await say()), 25000);
  await win.locator('[data-add-block="words"]').click();
  await until(async () => /Type what you will say/.test(await say()), 8000);
  await win.locator('[data-words-text]').first().fill('Grace finds us.');
  check('…and it ends, ticked off', await ended());
  await win.waitForTimeout(1500);
  check('…keeping what the preacher wrote', (await sermons()).includes('My own first sermon'));

  // Show me: Preach from the pulpit, with no booth
  await start('preach');
  check('Preach from the pulpit opens a practice sermon in the pulpit', await until(async () => (await win.locator('[data-part-title]').innerText().catch(() => '')) === 'Hope holds us', 15000));
  const shown = await until(async () => (await win.locator('[data-live-now]').innerText()).includes('anchor'), 30000);
  check('…Show puts the verse up here, with no booth at all', shown);
  check('…saying it is practice', (await win.locator('[data-pulpit-live]').innerText()).includes('Practice'));
  await win.screenshot({ path: `${OUT}/preacher-training-3-preach.png` });
  check('…then the next point', await until(async () => (await win.locator('[data-part-title]').innerText()).includes('shame'), 30000));
  check('…and it ends, ticked off', (await ended()) && !!(await progress()).done?.preach);
  await win.waitForTimeout(1500);
  check('…its practice sermon taken out again', !(await sermons()).some((t) => t.startsWith('Practice:')));

  // Connect to the booth
  await start('connect-booth');
  check('Connect to the booth opens Connect', await until(async () => (await win.locator('[data-connect-booth]').count()) === 1, 15000));
  check('…and closes it again at the end', (await ended()) && (await win.locator('[data-connect-booth]').count()) === 0);

  check('no errors', errors.length === 0, errors.join(' | '));
  await app.close();
  done();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
