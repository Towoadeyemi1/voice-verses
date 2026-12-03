/**
 * Pictures for the user guide with numbered marks (shared by capture.cjs and capture-pulpit.cjs):
 * each mark outlines a control and puts its number on a corner, matching the numbered steps.
 */
const path = require('path');

/** A marker: a locator, its number, and which corner the number sits on. */
const m = (loc, n, pos = 'tl', outline = true) => ({ loc, n, pos, outline });

function makeShot(IMG, only, missing) {
  return async function shot(win, name, marks = []) {
    if (only && !only.has(name)) return;
    // SHOTS_CLEAN=<folder>: the same pictures with no marks (for the download page)
    if (process.env.SHOTS_CLEAN) {
      await win.screenshot({ path: path.join(process.env.SHOTS_CLEAN, `${name}.jpg`), type: 'jpeg', quality: 86 });
      console.log('clean shot', name);
      return;
    }
    const boxes = [];
    for (const k of marks) {
      // 'after': just past the element's own words (a heading takes the full width), clear of its last letter
      const b =
        k.pos === 'after'
          ? await k.loc
              .first()
              .evaluate(
                (e) => {
                  const r = document.createRange();
                  r.selectNodeContents(e);
                  const x = r.getBoundingClientRect();
                  return x.width ? { x: x.x, y: x.y, width: x.width + 20, height: x.height } : null;
                },
                { timeout: 2500 },
              )
              .catch(() => null)
          : await k.loc
              .first()
              .boundingBox({ timeout: 2500 })
              .catch(() => null);
      if (!b) {
        missing.push(`${name} #${k.n}`);
        continue;
      }
      boxes.push({ ...b, n: k.n, pos: k.pos === 'after' ? 'r' : k.pos, outline: k.outline });
    }
    await win.evaluate((boxes) => {
      const root = document.createElement('div');
      root.id = 'vv-marks';
      root.style.cssText = 'position:fixed;inset:0;z-index:2147483647;pointer-events:none';
      for (const b of boxes) {
        if (b.outline) {
          const o = document.createElement('div');
          o.style.cssText = `position:fixed;left:${b.x - 4}px;top:${b.y - 4}px;width:${b.width + 8}px;height:${b.height + 8}px;border:2.5px solid #ffb020;border-radius:10px;box-shadow:0 0 0 2px rgba(0,0,0,.35)`;
          root.append(o);
        }
        const r = 15;
        let cx = b.x - 2;
        let cy = b.y - 2;
        if (b.pos.includes('r')) cx = b.x + b.width + 2;
        if (b.pos.includes('b')) cy = b.y + b.height + 2;
        if (b.pos === 'l') [cx, cy] = [b.x - 2, b.y + b.height / 2];
        if (b.pos === 'r') [cx, cy] = [b.x + b.width + 2, b.y + b.height / 2];
        if (b.pos === 'c') [cx, cy] = [b.x + b.width / 2, b.y + b.height / 2];
        cx = Math.min(Math.max(cx, r + 3), innerWidth - r - 3);
        cy = Math.min(Math.max(cy, r + 3), innerHeight - r - 3);
        const d = document.createElement('div');
        d.textContent = b.n;
        d.style.cssText = `position:fixed;left:${cx - r}px;top:${cy - r}px;width:${2 * r}px;height:${2 * r}px;border-radius:50%;background:#ffb020;color:#1a1204;font:800 16px/30px -apple-system,Figtree,sans-serif;text-align:center;box-shadow:0 0 0 3px #fff,0 4px 10px rgba(0,0,0,.55)`;
        root.append(d);
      }
      document.body.append(root);
    }, boxes);
    await win.screenshot({ path: path.join(IMG, `${name}.jpg`), type: 'jpeg', quality: 82 });
    await win.evaluate(() => document.getElementById('vv-marks')?.remove());
    console.log('shot', name, boxes.length, 'marks');
  };
}

module.exports = { m, makeShot };
