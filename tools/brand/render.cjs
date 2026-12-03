// Renders the brand SVGs: a contact sheet to check by eye, and the app icon PNGs.
// node render.cjs <brand dir> <sheet.png>
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
(async () => {
  const [dir, sheet] = process.argv.slice(2);
  const read = (f) => fs.readFileSync(path.join(dir, f), 'utf8');
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1200, height: 900 } });
  await p.setContent(`<body style="margin:0;background:#efebe5;font:14px sans-serif">
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;padding:12px">
      <div style="background:#141118;padding:40px;border-radius:16px">${read('gospel-verses-on-dark.svg').replace('<svg', '<svg width="100%"')}</div>
      <div style="background:#fbf8f2;padding:40px;border-radius:16px">${read('gospel-verses-on-light.svg').replace('<svg', '<svg width="100%"')}</div>
      <div style="display:flex;gap:16px;align-items:end">
        <div style="width:256px">${read('app-icon-mac.svg')}</div>
        <div style="width:128px">${read('app-icon.svg')}</div>
        <div style="width:64px">${read('app-icon.svg')}</div>
        <div style="width:32px">${read('app-icon.svg')}</div>
      </div>
      <div style="background:#000;padding:30px;border-radius:16px">${read('gospel-verses-white.svg').replace('<svg', '<svg width="100%"')}</div>
    </div></body>`);
  await p.screenshot({ path: sheet, fullPage: true });
  for (const [file, size, name] of [['app-icon-mac.svg', 1024, 'app-icon-mac-1024.png'], ['app-icon.svg', 1024, 'app-icon-1024.png'], ['app-icon.svg', 256, 'app-icon-256.png'], ['app-icon.svg', 32, 'favicon-32.png']]) {
    await p.setViewportSize({ width: size, height: size });
    await p.setContent(`<body style="margin:0;background:transparent">${read(file).replace('<svg', `<svg width="${size}" height="${size}"`)}</body>`);
    await p.screenshot({ path: path.join(dir, name), omitBackground: true, clip: { x: 0, y: 0, width: size, height: size } });
  }
  await b.close();
})();
