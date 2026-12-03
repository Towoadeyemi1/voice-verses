// Draws the approved Gospel Verses logo (3 Dec 2026) as outlined vector artwork: no fonts needed to
// show it. Playfair Display (SIL Open Font License) Bold Italic and Black Italic, the hand-drawn V.
// node make.cjs <font700> <font900> <outdir>
const fs = require('fs');
const path = require('path');
const opentype = require('opentype.js');
const [f700, f900, out] = process.argv.slice(2);
const bold = opentype.loadSync(f700);
const black = opentype.loadSync(f900);
console.log('weights', bold.tables.os2.usWeightClass, black.tables.os2.usWeightClass);

const S = 100; // the wordmark's font size
const LS = -0.005; // letter-spacing, em
// The V, in em of the wordmark, the line the letters sit on at y = 0 (as in the mock-up)
const V = `M0.255 0 C 0.10 -0.5, -0.10 -1.05, -0.40 -1.86 C -0.24 -1.58, -0.04 -1.12, 0.205 -0.66 L 0.375 -0.2 L 0.655 -0.62 C 0.69 -0.672, 0.66 -0.69, 0.6 -0.695 L 0.6 -0.71 L 0.84 -0.71 L 0.84 -0.695 C 0.78 -0.69, 0.75 -0.67, 0.71 -0.62 L 0.33 0 Z`;
const vPath = (x, y, s) => V.replace(/(-?\d*\.?\d+)[ ,]+(-?\d*\.?\d+)/g, (_, a, b) => `${(x + Number(a) * s).toFixed(2)} ${(y + Number(b) * s).toFixed(2)}`);
const vBox = (x, y, s) => ({ x1: x - 0.40 * s, y1: y - 1.86 * s, x2: x + 0.84 * s, y2: y });

/** Sets a run of text from x on the line y; returns its path data, its box and where the pen ends */
function run(font, text, x, y, size) {
  let d = '', pen = x, box = { x1: Infinity, y1: Infinity, x2: -Infinity, y2: -Infinity };
  const glyphs = font.stringToGlyphs(text);
  glyphs.forEach((g, i) => {
    const p = g.getPath(pen, y, size);
    d += p.toPathData(2);
    const b = p.getBoundingBox();
    box = { x1: Math.min(box.x1, b.x1), y1: Math.min(box.y1, b.y1), x2: Math.max(box.x2, b.x2), y2: Math.max(box.y2, b.y2) };
    pen += (g.advanceWidth * size) / font.unitsPerEm + LS * size;
    if (glyphs[i + 1]) pen += (font.getKerningValue(g, glyphs[i + 1]) * size) / font.unitsPerEm;
  });
  return { d, box, pen };
}
const join = (...b) => ({ x1: Math.min(...b.map((q) => q.x1)), y1: Math.min(...b.map((q) => q.y1)), x2: Math.max(...b.map((q) => q.x2)), y2: Math.max(...b.map((q) => q.y2)) });

// The wordmark, laid out as the mock-up does
const G = run(black, 'G', 0, 0, 1.32 * S);
const ospel = run(bold, 'ospel', G.pen - 0.02 * S, 0, S);
const vx = ospel.pen + 0.26 * S;
const erses = run(bold, 'erses', vx + 0.62 * S, 0, S);
const gold = [G.d, vPath(vx, 0, S)].join('');
const ink = [ospel.d, erses.d].join('');
const box = join(G.box, ospel.box, vBox(vx, 0, S), erses.box);
const pad = 0.12 * S;
const vb = [box.x1 - pad, box.y1 - pad, box.x2 - box.x1 + 2 * pad, box.y2 - box.y1 + 2 * pad].map((n) => n.toFixed(2)).join(' ');
const wordmark = (goldColour, inkColour, bg) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}" role="img" aria-label="Gospel Verses">
${bg ? `<rect x="${(box.x1 - pad).toFixed(2)}" y="${(box.y1 - pad).toFixed(2)}" width="100%" height="100%" fill="${bg}"/>\n` : ''}<path fill="${goldColour}" d="${gold}"/>
<path fill="${inkColour}" d="${ink}"/>
</svg>
`;

// The mark: the gold G and the long V, as in the app icon
const mG = run(black, 'G', 0, 0, 1.32 * S);
const mvx = mG.pen - 0.02 * S;
const mBox = join(mG.box, vBox(mvx, 0, S));
const markPaths = (colour) => `<path fill="${colour}" d="${mG.d}${vPath(mvx, 0, S)}"/>`;
const mw = mBox.x2 - mBox.x1, mh = mBox.y2 - mBox.y1;
// The app icon on Apple's grid: an 824 square with rounded corners inside 1024, the mark 60% of it tall
const scale = (824 * 0.6) / mh;
const tx = 512 - (mBox.x1 + mw / 2) * scale, ty = 512 - (mBox.y1 + mh / 2) * scale;
const icon = (full) => {
  const r = full ? { x: 0, y: 0, s: 1024, rx: 230 } : { x: 100, y: 100, s: 824, rx: 185 };
  const k = full ? (1024 / 824) : 1;
  const t = full ? `translate(512 512) scale(${k}) translate(-512 -512) ` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" role="img" aria-label="Gospel Verses">
<defs><radialGradient id="bg" cx="30%" cy="15%" r="95%"><stop offset="0" stop-color="#2d2536"/><stop offset="1" stop-color="#0d0b10"/></radialGradient></defs>
<rect x="${r.x}" y="${r.y}" width="${r.s}" height="${r.s}" rx="${r.rx}" fill="url(#bg)"/>
<g transform="${t}translate(${tx.toFixed(2)} ${ty.toFixed(2)}) scale(${scale.toFixed(4)})">${markPaths('#f0b44a')}</g>
</svg>
`;
};
const markOnly = (colour) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${[mBox.x1 - pad, mBox.y1 - pad, mw + 2 * pad, mh + 2 * pad].map((n) => n.toFixed(2)).join(' ')}" role="img" aria-label="Gospel Verses">${markPaths(colour)}</svg>\n`;

fs.mkdirSync(out, { recursive: true });
const files = {
  'gospel-verses-on-dark.svg': wordmark('#f0b44a', '#f6f2ea'),
  'gospel-verses-on-light.svg': wordmark('#9a6a0a', '#1d1b20'),
  'gospel-verses-white.svg': wordmark('#ffffff', '#ffffff'),
  'gospel-verses-black.svg': wordmark('#000000', '#000000'),
  'mark-gold.svg': markOnly('#f0b44a'),
  'mark-on-light.svg': markOnly('#9a6a0a'),
  'app-icon-mac.svg': icon(false),
  'app-icon.svg': icon(true),
};
for (const [name, svg] of Object.entries(files)) fs.writeFileSync(path.join(out, name), svg);
console.log('wrote', Object.keys(files).join(', '));
