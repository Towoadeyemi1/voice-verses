# Gospel Verses: the logo

Approved by the owner on 3 Dec 2026 ("This is good"; mock-up `docs/design/gospel-verses-logo.html`): **Gospel Verses** on one line in the Bible-cover italic, the first stroke of the V, the one that falls like a backslash, rising long and tapering high above the name, the G and the V gold.

Every file here is outlined artwork: it needs no fonts and looks the same everywhere.

| File | Use it for |
| --- | --- |
| `gospel-verses-on-dark.svg` | The logo on dark backgrounds (gold `#f0b44a`, cream `#f6f2ea`) |
| `gospel-verses-on-light.svg` | The logo on light backgrounds (gold `#9a6a0a`, ink `#1d1b20`) |
| `gospel-verses-white.svg`, `gospel-verses-black.svg` | One colour: over photos, on a printed page, engraved |
| `mark-gold.svg`, `mark-on-light.svg` | The G and the long V alone, where the name doesn't fit |
| `app-icon-mac.svg`, `app-icon-mac-1024.png` | The Mac app icon on Apple's grid (an 824 square inside 1024) |
| `app-icon.svg`, `app-icon-1024.png`, `app-icon-256.png` | The app icon filling its square (Windows, the web, stores) |
| `favicon-32.png` | The browser tab |
| `contact-sheet.png` | Everything at a glance |

Keep clear space around the logo of at least the height of the "o", and don't stretch, recolour or outline it. The written name is always **Gospel Verses** (two words, capital G and V).

**The typeface:** Playfair Display Bold Italic and Black Italic (SIL Open Font License), turned into shapes; the V is drawn by hand.

**To draw it again** (after changing the V or the spacing in `tools/brand/make.cjs`): download Playfair Display Italic 700 and 900 as TTF from Google Fonts, then
`npm i opentype.js@1.3.4` in a scratch folder and run `node tools/brand/make.cjs <700.ttf> <900.ttf> docs/brand`, then `node tools/brand/render.cjs docs/brand <sheet.png>` for the PNGs.

**Not yet in the app:** the app is still called Voice Verses. Renaming it waits for the owner's trademark search; when it happens, settings, services and the library folder must stay where they are (keep the app id and the folder Electron keeps them in).
