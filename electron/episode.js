// The finished podcast episode (After the service, part C, 1.19.37; approved mock-up
// docs/design/where-sermons-go.html). The sermon between the handles, with the church's own welcome
// before it and closing after it if it has them, made into one MP3 file that every podcast app plays,
// with its title, date and chapters written inside it (ID3 chapters, which Apple Podcasts and most
// hosts read). Made on this computer, a little at a time, so the rest of the app never waits.
//
//   <userData>/podcast/sounds/<id>.wav    the welcome and closing recordings (mono, 16-bit)
//   <userData>/podcast/sounds/index.json  their names and lengths
//   <userData>/podcast/episodes/<key>.mp3 episodes already made (kept 7 days, made again if anything changes)
//
// The MP3 encoder is LAME (LGPL), compiled to WebAssembly by wasm-media-encoders (MIT). It is loaded
// from its own file (node_modules/wasm-media-encoders/wasm/mp3.wasm), which can be replaced, as the
// LGPL asks. No sound leaves the computer from here.
import { createHash, randomBytes } from 'node:crypto';
import { closeSync, copyFileSync, existsSync, mkdirSync, openSync, readFileSync, readSync, readdirSync, renameSync, rmSync, statSync, writeFileSync, writeSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

const HEADER = 44;
/** Silence after the welcome, before the sermon fades in */
export const GAP_AFTER_WELCOME = 0.5;
/** A short pause before the closing */
export const PAUSE_BEFORE_CLOSING = 1.0;
/** The sermon fades in over this long (so a cut never clicks) and out over FADE_OUT */
export const FADE_IN = 0.3;
export const FADE_OUT = 1.0;
const KEEP_EPISODE_DAYS = 7;
const SOUND_ID = /^snd-[a-z0-9]{8}$/;
const MP3_RATES = [8000, 11025, 12000, 16000, 22050, 24000, 32000, 44100, 48000];
/** Bump when the way episodes are made changes, so old ones are made again */
const VERSION = 1;

let root = null;
const require = createRequire(import.meta.url);

export function init(dir) {
  root = dir;
  mkdirSync(join(root, 'sounds'), { recursive: true });
  mkdirSync(join(root, 'episodes'), { recursive: true });
  const old = Date.now() - KEEP_EPISODE_DAYS * 86_400_000;
  for (const f of readdirSync(join(root, 'episodes'))) {
    try {
      if (statSync(join(root, 'episodes', f)).mtimeMs < old) rmSync(join(root, 'episodes', f), { force: true });
    } catch {
      // Gone already
    }
  }
}

const ready = () => {
  if (!root) throw new Error('Podcast episodes are not ready');
  return root;
};

// ---------------------------------------------------------------- WAV files

/** Reads a mono 16-bit WAV file's rate and where its sound starts (any chunk order) */
export function readWavInfo(buf) {
  if (buf.toString('ascii', 0, 4) !== 'RIFF' || buf.toString('ascii', 8, 12) !== 'WAVE') throw new Error('That is not a WAV file');
  let pos = 12;
  let rate = 0;
  let channels = 0;
  let bits = 0;
  while (pos + 8 <= buf.length) {
    const id = buf.toString('ascii', pos, pos + 4);
    const size = buf.readUInt32LE(pos + 4);
    if (id === 'fmt ') {
      channels = buf.readUInt16LE(pos + 10);
      rate = buf.readUInt32LE(pos + 12);
      bits = buf.readUInt16LE(pos + 22);
    } else if (id === 'data') {
      if (channels !== 1 || bits !== 16) throw new Error('The sound must be mono, 16-bit');
      return { rate, start: pos + 8, bytes: Math.min(size, buf.length - pos - 8) };
    }
    pos += 8 + size + (size % 2);
  }
  throw new Error('That WAV file has no sound in it');
}

const wavHeader = (bytes, rate) => {
  const h = Buffer.alloc(HEADER);
  h.write('RIFF', 0, 'ascii');
  h.writeUInt32LE(36 + bytes, 4);
  h.write('WAVE', 8, 'ascii');
  h.write('fmt ', 12, 'ascii');
  h.writeUInt32LE(16, 16);
  h.writeUInt16LE(1, 20);
  h.writeUInt16LE(1, 22);
  h.writeUInt32LE(rate, 24);
  h.writeUInt32LE(rate * 2, 28);
  h.writeUInt16LE(2, 32);
  h.writeUInt16LE(16, 34);
  h.write('data', 36, 'ascii');
  h.writeUInt32LE(bytes, 40);
  return h;
};

// ---------------------------------------------------------------- The welcome and closing recordings

const soundsIndex = () => join(ready(), 'sounds', 'index.json');
const readIndex = () => {
  try {
    const list = JSON.parse(readFileSync(soundsIndex(), 'utf8'));
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
};
const writeIndex = (list) => {
  writeFileSync(`${soundsIndex()}.tmp`, JSON.stringify(list, null, 1));
  renameSync(`${soundsIndex()}.tmp`, soundsIndex());
};
const soundFile = (id) => {
  if (!SOUND_ID.test(String(id))) throw new Error('That recording is not on this computer');
  return join(ready(), 'sounds', `${id}.wav`);
};

/** The church's welcome and closing recordings: [{ id, name, seconds }] */
export const listSounds = () => readIndex().filter((s) => existsSync(join(ready(), 'sounds', `${s.id}.wav`)));

/** Keeps a recording (a mono 16-bit WAV, made by the app from the file chosen or recorded) */
export function addSound({ name, wav }) {
  const buf = Buffer.from(wav);
  const info = readWavInfo(buf);
  const seconds = info.bytes / 2 / info.rate;
  if (seconds < 0.5) throw new Error('That recording is too short');
  if (seconds > 600) throw new Error('That recording is longer than 10 minutes. Choose a shorter one.');
  const id = `snd-${randomBytes(4).toString('hex')}`;
  writeFileSync(soundFile(id), Buffer.concat([wavHeader(info.bytes, info.rate), buf.subarray(info.start, info.start + info.bytes)]));
  const sound = { id, name: String(name || 'Recording').slice(0, 80), seconds: Math.round(seconds * 10) / 10 };
  writeIndex([...readIndex(), sound]);
  return sound;
}

export function renameSound(id, name) {
  soundFile(id);
  writeIndex(readIndex().map((s) => (s.id === id ? { ...s, name: String(name || s.name).slice(0, 80) } : s)));
}

export function removeSound(id) {
  rmSync(soundFile(id), { force: true });
  writeIndex(readIndex().filter((s) => s.id !== id));
}

/** A recording's samples at `rate` (resampled in a straight line between samples when it differs) */
function soundSamples(id, rate) {
  const buf = readFileSync(soundFile(id));
  const info = readWavInfo(buf);
  const n = Math.floor(info.bytes / 2);
  const src = new Int16Array(n);
  for (let i = 0; i < n; i++) src[i] = buf.readInt16LE(info.start + i * 2);
  if (info.rate === rate) return src;
  const out = new Int16Array(Math.max(1, Math.floor((n * rate) / info.rate)));
  const step = info.rate / rate;
  for (let i = 0; i < out.length; i++) {
    const x = i * step;
    const a = Math.floor(x);
    const b = Math.min(n - 1, a + 1);
    out[i] = Math.round(src[a] + (src[b] - src[a]) * (x - a));
  }
  return out;
}

// ---------------------------------------------------------------- How the episode is put together

/**
 * Where each piece goes, in seconds: the welcome, a short gap, the sermon (faded in and out), a pause,
 * the closing. `offset` is where the sermon starts in the finished episode, for moving the chapters.
 */
export function plan({ sermon, welcome = 0, closing = 0 }) {
  const offset = welcome ? welcome + GAP_AFTER_WELCOME : 0;
  const end = offset + sermon;
  const total = closing ? end + PAUSE_BEFORE_CLOSING + closing : end;
  return { offset, sermonEnd: end, closingAt: closing ? end + PAUSE_BEFORE_CLOSING : null, total };
}

/** The chapters as they fall in the finished episode: moved on by the welcome, a "Welcome" first, a "Closing" last */
export function placeChapters(chapters, { offset, sermonEnd, closingAt, total }) {
  const out = [];
  if (offset > 0) out.push({ at: 0, title: 'Welcome' });
  for (const c of chapters ?? []) {
    const at = offset + Math.max(0, Number(c.at) || 0);
    if (at < sermonEnd) out.push({ at, title: String(c.title || '').slice(0, 120) || 'Chapter' });
  }
  if ((offset > 0 || closingAt !== null) && !(chapters ?? []).some((c) => Number(c.at) === 0)) out.splice(offset > 0 ? 1 : 0, 0, { at: offset, title: 'The sermon' });
  if (closingAt !== null) out.push({ at: closingAt, title: 'Closing' });
  return out.map((c, i) => ({ ...c, end: i + 1 < out.length ? out[i + 1].at : total }));
}

/** The MP3 rate for a recording's rate: the same when an MP3 can have it, else the nearest above */
export const mp3Rate = (rate) => MP3_RATES.find((r) => r >= rate) ?? 48000;
/** Mono speech: 64 kbit/s is clear and small (about 29 MB an hour) */
export const bitrateFor = (rate) => (rate >= 32000 ? 64 : rate >= 16000 ? 48 : 32);

// ---------------------------------------------------------------- ID3 tags with chapters

const utf16 = (text) => Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(String(text), 'utf16le')]);
const textFrame = (id, text) => frame(id, Buffer.concat([Buffer.from([1]), utf16(text), Buffer.from([0, 0])]));
function frame(id, body) {
  const h = Buffer.alloc(10);
  h.write(id, 0, 'ascii');
  h.writeUInt32BE(body.length, 4); // ID3 v2.3: a plain size
  return Buffer.concat([h, body]);
}
const syncsafe = (n) => Buffer.from([(n >> 21) & 0x7f, (n >> 14) & 0x7f, (n >> 7) & 0x7f, n & 0x7f]);

/** An ID3 v2.3 tag: the title, the artist (the church), the year and the chapters (CHAP and CTOC) */
export function id3Tag({ title, artist, year, chapters = [] }) {
  const frames = [];
  if (title) frames.push(textFrame('TIT2', title));
  if (artist) frames.push(textFrame('TPE1', artist));
  if (year) frames.push(textFrame('TYER', String(year)));
  if (chapters.length) {
    const ids = chapters.map((_, i) => `ch${i}`);
    const toc = Buffer.concat([Buffer.from('toc\0', 'ascii'), Buffer.from([0x03, ids.length]), ...ids.map((id) => Buffer.from(`${id}\0`, 'ascii'))]);
    frames.push(frame('CTOC', toc));
    chapters.forEach((c, i) => {
      const times = Buffer.alloc(16);
      times.writeUInt32BE(Math.round(c.at * 1000), 0);
      times.writeUInt32BE(Math.round(c.end * 1000), 4);
      times.writeUInt32BE(0xffffffff, 8);
      times.writeUInt32BE(0xffffffff, 12);
      frames.push(frame('CHAP', Buffer.concat([Buffer.from(`${ids[i]}\0`, 'ascii'), times, textFrame('TIT2', c.title)])));
    });
  }
  const body = Buffer.concat(frames);
  return Buffer.concat([Buffer.from('ID3', 'ascii'), Buffer.from([3, 0, 0]), syncsafe(body.length), body]);
}

// ---------------------------------------------------------------- Making it

let encoderModule = null;
async function newEncoder(rate) {
  const { createEncoder } = require('wasm-media-encoders');
  if (!encoderModule) encoderModule = readFileSync(require.resolve('wasm-media-encoders/wasm/mp3'));
  const encoder = await createEncoder('audio/mpeg', encoderModule);
  const out = mp3Rate(rate);
  encoder.configure({ sampleRate: rate, channels: 1, bitrate: bitrateFor(out), outputSampleRate: out });
  return encoder;
}

const breathe = () => new Promise((resolve) => setImmediate(resolve));

/**
 * Makes the episode: returns { file, seconds, offset, chapters } (file is in the episodes folder).
 * `recording` is { file: audio.wav path, rate }; `start` and `end` are recording ids or ''.
 * An episode made before with the same everything is used again.
 */
export async function make({ recording, from, to, start = '', end = '', title = '', artist = '', date = '', chapters = [] }, onProgress = () => {}) {
  const rate = recording.rate;
  const total = Math.floor((statSync(recording.file).size - HEADER) / 2);
  const a = Math.max(0, Math.min(total, Math.floor(Number(from) * rate) || 0));
  const b = Math.max(a, Math.min(total, Number.isFinite(Number(to)) ? Math.floor(Number(to) * rate) : total));
  if (b - a < rate) throw new Error('There is less than a second of sermon between the handles');
  const welcome = start ? soundSamples(start, rate) : null;
  const closing = end ? soundSamples(end, rate) : null;
  const layout = plan({ sermon: (b - a) / rate, welcome: welcome ? welcome.length / rate : 0, closing: closing ? closing.length / rate : 0 });
  const placed = placeChapters(chapters, layout);

  const key = createHash('sha1')
    .update(JSON.stringify({ VERSION, file: recording.file, size: statSync(recording.file).size, a, b, start, end, ws: welcome?.length, cs: closing?.length, title, artist, date, placed }))
    .digest('hex')
    .slice(0, 16);
  const file = join(ready(), 'episodes', `${key}.mp3`);
  const result = { file, seconds: layout.total, offset: layout.offset, chapters: placed };
  if (existsSync(file)) {
    onProgress(1);
    return result;
  }

  const encoder = await newEncoder(rate);
  const temp = `${file}.part`;
  const out = openSync(temp, 'w');
  const input = openSync(recording.file, 'r');
  let written = 0;
  const write = (bytes) => {
    if (bytes.length) written += writeSync(out, bytes, 0, bytes.length, written);
  };
  const toFloat = (int16) => {
    const f = new Float32Array(int16.length);
    for (let i = 0; i < int16.length; i++) f[i] = int16[i] / 32768;
    return f;
  };
  const silence = (seconds) => write(encoder.encode([new Float32Array(Math.round(seconds * rate))]));
  try {
    write(id3Tag({ title, artist, year: date ? String(date).slice(0, 4) : '', chapters: placed }));
    if (welcome) {
      for (let i = 0; i < welcome.length; i += rate * 2) write(encoder.encode([toFloat(welcome.subarray(i, i + rate * 2))]));
      silence(GAP_AFTER_WELCOME);
    }
    // The sermon, two seconds at a time, letting the app breathe between pieces
    const fadeIn = Math.round(FADE_IN * rate);
    const fadeOut = Math.round(FADE_OUT * rate);
    const length = b - a;
    const CHUNK = rate * 2;
    const buf = Buffer.alloc(CHUNK * 2);
    for (let done = 0; done < length; ) {
      const want = Math.min(CHUNK, length - done);
      const got = readSync(input, buf, 0, want * 2, HEADER + (a + done) * 2) >> 1;
      if (!got) break;
      const f = new Float32Array(got);
      for (let i = 0; i < got; i++) {
        const at = done + i;
        let gain = 1;
        if (at < fadeIn) gain = at / fadeIn;
        if (length - at < fadeOut) gain = Math.min(gain, (length - at) / fadeOut);
        f[i] = (buf.readInt16LE(i * 2) / 32768) * gain;
      }
      write(encoder.encode([f]));
      done += got;
      onProgress(Math.min(0.99, done / length));
      await breathe();
    }
    if (closing) {
      silence(PAUSE_BEFORE_CLOSING);
      for (let i = 0; i < closing.length; i += rate * 2) write(encoder.encode([toFloat(closing.subarray(i, i + rate * 2))]));
    }
    write(encoder.finalize());
  } catch (e) {
    closeSync(out);
    rmSync(temp, { force: true });
    throw e;
  } finally {
    closeSync(input);
  }
  closeSync(out);
  renameSync(temp, file);
  onProgress(1);
  return result;
}

/** Copies a made episode to where the church keeps them; a file of the same name is replaced */
export function copyTo(file, dest) {
  if (!String(file).startsWith(join(ready(), 'episodes'))) throw new Error('That episode was not made here');
  mkdirSync(dirname(dest), { recursive: true });
  copyFileSync(file, dest);
  return dest;
}

/** Serves a welcome or closing recording to the app's player (vv-recording://sound/<id>) */
export function soundBytes(id) {
  return readFileSync(soundFile(id));
}
