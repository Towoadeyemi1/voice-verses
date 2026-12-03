// Checks the finished podcast episode (electron/episode.js, 1.19.37) without Electron: the welcome
// and closing put around the sermon in the right places, the chapters moved to match, the MP3 the
// right length with its title and chapters inside, made again only when something changes.
// CI CHECK 22:  node tools/checks/episode-check.mjs
import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as episode from '../../electron/episode.js';

let failed = 0;
const check = (name, ok, detail = '') => {
  console.log(`${ok ? '✓' : '✗'} ${name}${!ok && detail ? `  (${detail})` : ''}`);
  if (!ok) failed++;
};

const wav = (seconds, rate, freq = 220) => {
  const n = Math.round(seconds * rate);
  const b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0, 'ascii');
  b.writeUInt32LE(36 + n * 2, 4);
  b.write('WAVEfmt ', 8, 'ascii');
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(1, 22);
  b.writeUInt32LE(rate, 24);
  b.writeUInt32LE(rate * 2, 28);
  b.writeUInt16LE(2, 32);
  b.writeUInt16LE(16, 34);
  b.write('data', 36, 'ascii');
  b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(Math.sin((2 * Math.PI * freq * i) / rate) * 8000), 44 + i * 2);
  return b;
};

/** The MP3's length from its frames, and its ID3 tag's size */
function readMp3(buf) {
  if (buf.toString('ascii', 0, 3) !== 'ID3') return { tag: 0, seconds: 0, frames: 0 };
  const tag = 10 + ((buf[6] << 21) | (buf[7] << 14) | (buf[8] << 7) | buf[9]);
  const RATES = { 3: [44100, 48000, 32000], 2: [22050, 24000, 16000], 0: [11025, 12000, 8000] };
  const KBPS = { 1: [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320], 2: [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160] };
  let pos = tag;
  let seconds = 0;
  let frames = 0;
  let rate = 0;
  while (pos + 4 <= buf.length) {
    if (buf[pos] !== 0xff || (buf[pos + 1] & 0xe0) !== 0xe0) break;
    const version = (buf[pos + 1] >> 3) & 3;
    const mpeg1 = version === 3;
    rate = RATES[version][(buf[pos + 2] >> 2) & 3];
    const kbps = KBPS[mpeg1 ? 1 : 2][buf[pos + 2] >> 4];
    const pad = (buf[pos + 2] >> 1) & 1;
    const length = Math.floor(((mpeg1 ? 144 : 72) * kbps * 1000) / rate) + pad;
    if (!length) break;
    seconds += (mpeg1 ? 1152 : 576) / rate;
    frames++;
    pos += length;
  }
  return { tag, seconds, frames, rate, end: pos, size: buf.length };
}

// The plan
const p = episode.plan({ sermon: 100, welcome: 18, closing: 25 });
check('the sermon starts after the welcome and a short gap', p.offset === 18.5);
check('…the closing comes after a short pause', p.closingAt === 119.5 && p.total === 144.5);
const none = episode.plan({ sermon: 100 });
check('with neither, the episode is the sermon alone', none.offset === 0 && none.total === 100 && none.closingAt === null);

const chapters = episode.placeChapters(
  [
    { at: 0, title: 'Opening' },
    { at: 40, title: 'Hebrews 6:19' },
  ],
  p,
);
check(
  'the chapters move on by the welcome, with Welcome first and Closing last',
  chapters.map((c) => `${c.at} ${c.title}`).join(' | ') === '0 Welcome | 18.5 Opening | 58.5 Hebrews 6:19 | 119.5 Closing',
  JSON.stringify(chapters),
);
check('…and each runs to the next', chapters[0].end === 18.5 && chapters[3].end === 144.5);
check('no welcome or closing: the chapters stay as they are', episode.placeChapters([{ at: 0, title: 'Opening' }], none).map((c) => c.title).join() === 'Opening');
check('no chapters but a welcome: "The sermon" marks where it starts', episode.placeChapters([], episode.plan({ sermon: 50, welcome: 10 })).map((c) => `${c.at} ${c.title}`).join(' | ') === '0 Welcome | 10.5 The sermon');
check('MP3 rates: 32 kHz stays 32 kHz; 16 kHz stays 16 kHz', episode.mp3Rate(32000) === 32000 && episode.mp3Rate(16000) === 16000 && episode.bitrateFor(32000) === 64);

// Made for real
const dir = mkdtempSync(join(tmpdir(), 'vv-episode-'));
try {
  episode.init(dir);
  const rec = join(dir, 'audio.wav');
  writeFileSync(rec, wav(60, 32000));
  const welcome = episode.addSound({ name: 'Welcome to Grace Chapel', wav: wav(4, 16000, 440) });
  const closing = episode.addSound({ name: 'Find us online', wav: wav(3, 32000, 330) });
  check('the welcome and closing are kept, with their lengths', episode.listSounds().length === 2 && welcome.seconds === 4 && closing.seconds === 3);
  let threw = '';
  try {
    episode.addSound({ name: 'x', wav: wav(0.2, 32000) });
  } catch (e) {
    threw = e.message;
  }
  check('a recording under half a second is refused, saying why', /too short/.test(threw));

  let progress = 0;
  const made = await episode.make(
    { recording: { file: rec, rate: 32000 }, from: 10, to: 40, start: welcome.id, end: closing.id, title: 'Hope that holds', artist: 'Grace Chapel', date: '2026-12-06', chapters: [{ at: 0, title: 'Opening' }, { at: 12, title: 'Hebrews 6:19' }] },
    (f) => (progress = f),
  );
  const mp3 = readFileSync(made.file);
  const info = readMp3(mp3);
  const expected = 4 + episode.GAP_AFTER_WELCOME + 30 + episode.PAUSE_BEFORE_CLOSING + 3;
  check('the episode is an MP3 with every frame whole', info.frames > 0 && info.end === info.size, `${info.end} of ${info.size}`);
  check(`…as long as the welcome, the sermon and the closing (${expected} s)`, Math.abs(info.seconds - expected) < 0.2, `${info.seconds.toFixed(2)} s`);
  check('…at 32 kHz, 64 kbit/s (about 29 MB an hour)', info.rate === 32000 && Math.abs(mp3.length / info.seconds - 8000) < 400, `${(mp3.length / info.seconds).toFixed(0)} bytes a second`);
  const tag = mp3.subarray(0, info.tag);
  const has = (t) => tag.includes(Buffer.from(t, 'utf16le'));
  check('the title and church are inside it', has('Hope that holds') && has('Grace Chapel'));
  check('…with its chapters (Welcome, Opening, Hebrews 6:19, Closing)', (tag.toString('latin1').match(/CHAP/g) ?? []).length === 4 && tag.includes(Buffer.from('CTOC')) && has('Hebrews 6:19'));
  check('the chapters returned match the plan', made.offset === 4.5 && made.chapters[2].at === 16.5 && made.chapters[3].title === 'Closing');
  check('progress reaches the end', progress === 1);

  const before = statSync(made.file).mtimeMs;
  const again = await episode.make({ recording: { file: rec, rate: 32000 }, from: 10, to: 40, start: welcome.id, end: closing.id, title: 'Hope that holds', artist: 'Grace Chapel', date: '2026-12-06', chapters: [{ at: 0, title: 'Opening' }, { at: 12, title: 'Hebrews 6:19' }] });
  check('the same episode is not made twice', again.file === made.file && statSync(again.file).mtimeMs === before);
  const plain = await episode.make({ recording: { file: rec, rate: 32000 }, from: 10, to: 40, title: 'Hope that holds' });
  check('without the welcome and closing, it is the sermon alone', plain.file !== made.file && Math.abs(readMp3(readFileSync(plain.file)).seconds - 30) < 0.2);

  const dest = episode.copyTo(made.file, join(dir, 'Sermons', '2026-12-06 Sunday - Hope that holds.mp3'));
  check('it is copied to where the church keeps sermons', statSync(dest).size === mp3.length);
  threw = '';
  try {
    episode.copyTo(rec, join(dir, 'x.mp3'));
  } catch (e) {
    threw = e.message;
  }
  check('only an episode made here can be copied', /not made here/.test(threw));
  episode.removeSound(welcome.id);
  check('a recording can be taken off', episode.listSounds().map((s) => s.id).join() === closing.id);
} finally {
  rmSync(dir, { recursive: true, force: true });
}

console.log(failed ? `\n❌ ${failed} episode check${failed === 1 ? '' : 's'} failed` : '\n✅ Episode checks passed');
process.exit(failed ? 1 : 0);
