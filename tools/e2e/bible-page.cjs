// The Bible page (1.19.24, approved mock-up docs/design/bible-page.html), with a stand-in for eBible.org
// (VV_TEST_EBIBLE_BASE) so it needs no internet: a free translation is added in one click with its
// progress, checked for every book, listed under Your Bibles and On this computer, shown on the screens
// by its short name and listed by the live screen's translation switch; one missing books is refused
// with why; a Bible file is added beside it (several Bibles); Remove asks once; and the one Bible file
// added before 1.19.24 moves into the list by itself.
const fs = require('fs');
const http = require('http');
const path = require('path');
const { strToU8, zipSync } = require('fflate');
const { OUT, ROOT, launch, check, done } = require('./lib.cjs');

const CODES = 'GEN EXO LEV NUM DEU JOS JDG RUT 1SA 2SA 1KI 2KI 1CH 2CH EZR NEH EST JOB PSA PRO ECC SNG ISA JER LAM EZK DAN HOS JOL AMO OBA JON MIC NAM HAB ZEP HAG ZEC MAL MAT MRK LUK JHN ACT ROM 1CO 2CO GAL EPH PHP COL 1TH 2TH 1TI 2TI TIT PHM HEB JAS 1PE 2PE 1JN 2JN 3JN JUD REV'.split(' ');

/** A USFM Bible as eBible.org shares one: the built-in KJV's words, marked so it can be told apart */
function usfmZip(mark, { onlyNewTestament = false } = {}) {
  const kjv = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/kjv-complete.json'), 'utf8').replace(/^﻿/, ''));
  const files = {};
  kjv.forEach((book, i) => {
    if (onlyNewTestament && i < 39) return;
    let usfm = `\\id ${CODES[i]} ${mark}\n\\h ${book.name}\n`;
    book.chapters.forEach((ch, c) => {
      usfm += `\\c ${c + 1}\n\\p\n`;
      ch.forEach((text, v) => {
        let t = text.replace(/\{[^}]*:[^}]*\}/g, '').replace(/\{([^}]*)\}/g, '$1').trim();
        if (i === 42 && c === 2 && v === 15) t += ` (${mark})`;
        usfm += `\\v ${v + 1} ${t}\n`;
      });
    });
    files[`${String(i + 1).padStart(2, '0')}-${CODES[i]}.usfm`] = strToU8(usfm);
  });
  return zipSync(files);
}

(async () => {
  const full = usfmZip('from the stand-in BSB');
  const partial = usfmZip('a part of a Bible', { onlyNewTestament: true });
  // The stand-in for eBible.org, sending slowly enough to see the progress
  const server = http.createServer((req, res) => {
    const body = req.url.includes('engbsb') ? full : req.url.includes('engylt') ? partial : null;
    if (!body) return res.writeHead(404).end();
    res.writeHead(200, { 'content-type': 'application/zip', 'content-length': body.length });
    let at = 0;
    const step = Math.ceil(body.length / 20);
    const send = () => {
      if (at >= body.length) return res.end();
      res.write(Buffer.from(body.subarray(at, at + step)));
      at += step;
      setTimeout(send, 120);
    };
    send();
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  process.env.VV_TEST_EBIBLE_BASE = `http://127.0.0.1:${server.address().port}`;

  const { app, win, errors } = await launch('bible-page');
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setBounds({ x: 0, y: 0, width: 1500, height: 1000 }));
  const until = async (fn, ms = 15000) => {
    const end = Date.now() + ms;
    while (Date.now() < end) {
      if (await fn().catch(() => false)) return true;
      await win.waitForTimeout(150);
    }
    return false;
  };
  const text = (sel) => win.locator(sel).first().innerText().catch(() => '');
  const openBible = async () => {
    await win.evaluate(() => (location.hash = '#/settings'));
    await win.waitForTimeout(1500);
    await win.locator('[data-pane="bible"]').click();
    await win.waitForTimeout(800);
  };
  await win.waitForTimeout(2000);
  await openBible();

  check('the free translations are listed, each with Add', (await win.locator('[data-free-bible]').count()) === 6 && (await win.locator('[data-add-free]').count()) === 6);
  await win.locator('[data-free-bible="bsb"] [data-add-free]').click();
  check('Add shows how far it has got', await until(async () => /Adding… \d+%/.test(await text('[data-free-bible="bsb"]')), 5000), await text('[data-free-bible="bsb"]'));
  await win.screenshot({ path: `${OUT}/bible-page-1-adding.png` });
  check('…then Added', await until(async () => /Added/.test(await text('[data-free-bible="bsb"] [data-added]'))));
  check('…listed under Your Bibles, with its verses and where it came from', /Berean Standard Bible[\s\S]*31,1\d\d verses · from eBible\.org · public domain/.test(await text('[data-your-bible="bsb"]')), await text('[data-your-bible="bsb"]'));
  check('…and to choose On this computer, marked Added', /BSB[\s\S]*Added/.test(await text('[data-version="added:bsb"]')));

  // One missing books is refused, with why
  await win.locator('[data-free-bible="ylt"] [data-add-free]').click();
  check('a translation missing books is not added, and says why', await until(async () => /missing 39 books/.test(await text('[data-free-bible="ylt"]'))) && (await win.locator('[data-your-bible="ylt"]').count()) === 0, await text('[data-free-bible="ylt"]'));
  check('…with Try again', /Try again/.test(await text('[data-free-bible="ylt"] [data-add-free]')));

  // A Bible file beside it: several Bibles
  const file = path.join(OUT, 'a-file-bible_usfm.zip');
  fs.writeFileSync(file, usfmZip('from a file'));
  await win.locator('[data-bible-file]').setInputFiles(file);
  check('a Bible file is added beside it (several Bibles)', await until(async () => (await win.locator('[data-your-bible]').count()) === 2));
  await win.screenshot({ path: `${OUT}/bible-page-2-your-bibles.png` });

  // BSB on the screens
  await win.locator('[data-version="added:bsb"]').click();
  await win.waitForTimeout(500);
  await win.evaluate(() => (location.hash = '#/'));
  await win.waitForTimeout(2500);
  await win.locator('[data-guide="search"]').click();
  await win.locator('[cmdk-input]').fill('John 3:16');
  await win.waitForTimeout(800);
  await win.keyboard.press('Enter');
  await win.waitForTimeout(800);
  if (!/John 3:16/.test(await text('[data-label-detail="live"]'))) await win.locator('[data-guide="take"]').click();
  const live = async () => `${await text('[data-guide="live"]')} ${await text('[data-label-detail="live"]')}`;
  check('John 3:16 on the screens comes from the added Bible, named BSB', await until(async () => /from the stand-in BSB/.test(await live()) && /BSB/.test(await live()), 8000), (await live()).slice(0, 160));
  const lib = win.locator('[data-guide="library"]');
  if (await lib.isVisible()) await lib.click();
  await win.waitForTimeout(500);
  await win.locator('[role="dialog"] [data-version-switcher], aside [data-version-switcher]').filter({ visible: true }).first().click();
  await win.waitForTimeout(500);
  const menu = await text('[role="menu"]');
  check('the live screen’s translation switch lists every added Bible', /BSB/.test(menu) && /Berean Standard Bible/.test(menu), menu.slice(0, 200));
  await win.keyboard.press('Escape');
  await win.waitForTimeout(400);
  if (await win.locator('[role="dialog"]').count()) await win.locator('[role="dialog"] button:has(svg.lucide-x)').first().click().catch(() => win.keyboard.press('Escape'));
  await win.waitForTimeout(600);

  // Remove asks once; the screens go back to the KJV
  await openBible();
  await win.locator('[data-your-bible="bsb"] [data-remove]').click();
  check('Remove asks once', /Remove BSB/.test(await text('[data-your-bible="bsb"] [data-remove-confirm]')));
  await win.locator('[data-your-bible="bsb"] [data-remove-confirm]').click();
  check('…then it is gone, and the screens use the KJV', await until(async () => (await win.locator('[data-your-bible="bsb"]').count()) === 0) && (await win.evaluate(() => localStorage.getItem('cornerstone-bible-version'))) === 'kjv');
  check('…and it can be added again', /Add/.test(await text('[data-free-bible="bsb"] [data-add-free]')));

  // The one Bible file added before 1.19.24 moves into the list
  await win.evaluate(() => new Promise((res) => {
    const books = [{ name: 'John', abbrev: 'jn', chapters: [[], [], Array.from({ length: 16 }, (_, i) => (i === 15 ? 'An older own Bible' : `verse ${i + 1}`))] }];
    localStorage.setItem('cornerstone-custom-bible-info', JSON.stringify({ name: 'Our Old Bible', abbreviation: 'OOB' }));
    localStorage.setItem('cornerstone-bible-version', 'custom');
    const r = indexedDB.open('cornerstone-bible-db');
    r.onsuccess = () => {
      const tx = r.result.transaction('files', 'readwrite');
      tx.objectStore('files').put(new Blob([JSON.stringify(books)], { type: 'application/json' }), 'custom-bible');
      tx.oncomplete = res;
    };
  }));
  await win.reload();
  await win.waitForTimeout(3000);
  const moved = await win.evaluate(() => ({ list: localStorage.getItem('voice-verses-added-bibles'), info: localStorage.getItem('cornerstone-custom-bible-info'), version: localStorage.getItem('cornerstone-bible-version') }));
  check('the Bible file added before moves into the list by itself, and stays on the screens', /Our Old Bible/.test(moved.list ?? '') && !moved.info && moved.version === 'added:oob', JSON.stringify(moved).slice(0, 160));

  check('no errors in the window', errors.length === 0, errors.join(' | '));
  await app.close();
  server.close();
  done();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
