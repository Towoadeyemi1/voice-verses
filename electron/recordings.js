// The sermon's recordings (After the service, 1.19.34). While Voice Verses listens with its own
// engine, the sound it hears is kept here as a plain WAV file (mono, 16-bit), beside the words it
// heard with their times and what went on the screens (session.json, written by the operator's
// window). Nothing leaves the computer from here; After the service reads, trims and saves copies.
//
//   <userData>/recordings/<id>/audio.wav     the sound, written as it arrives
//   <userData>/recordings/<id>/meta.json     when, which service, how long, how loud
//   <userData>/recordings/<id>/session.json  the words heard and what went on the screens
//
// A recording left open by a crash or power cut is repaired the next time the list is read (its
// header gets the length of what was written). Recordings are kept 30 days unless kept on purpose.
import { closeSync, existsSync, mkdirSync, openSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync, writeSync, readSync, createReadStream } from 'node:fs';
import { join } from 'node:path';
import { Readable } from 'node:stream';

const HEADER = 44;
const KEEP_DAYS = 30;
/** Shorter than this, a recording is a test or a slip: it is not kept */
const MIN_SECONDS = 20;
const ID = /^rec-\d{8}-\d{6}-[a-z0-9]{4}$/;

let root = null;
/** Open recordings: id → { fd, bytes, meta, peak } */
const open = new Map();

export function init(dir) {
  root = dir;
  mkdirSync(root, { recursive: true });
  removeOld();
}

const dirOf = (id) => {
  if (!ID.test(String(id))) throw new Error('That recording is not on this computer');
  return join(root, id);
};

/** A WAV header for `bytes` bytes of mono 16-bit sound at `rate` */
export function wavHeader(bytes, rate) {
  const h = Buffer.alloc(HEADER);
  h.write('RIFF', 0, 'ascii');
  h.writeUInt32LE(36 + bytes, 4);
  h.write('WAVE', 8, 'ascii');
  h.write('fmt ', 12, 'ascii');
  h.writeUInt32LE(16, 16);
  h.writeUInt16LE(1, 20); // PCM
  h.writeUInt16LE(1, 22); // mono
  h.writeUInt32LE(rate, 24);
  h.writeUInt32LE(rate * 2, 28);
  h.writeUInt16LE(2, 32);
  h.writeUInt16LE(16, 34);
  h.write('data', 36, 'ascii');
  h.writeUInt32LE(bytes, 40);
  return h;
}

const writeJson = (file, value) => {
  writeFileSync(`${file}.tmp`, JSON.stringify(value, null, 1));
  renameSync(`${file}.tmp`, file);
};
const readJson = (file, fallback) => {
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    return fallback;
  }
};

const stamp = (d) => {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
};

/** Starts a recording; returns its id */
export function start({ rate, service = '', serviceId = '', source = '' } = {}) {
  if (!root) throw new Error('Recordings are not ready');
  const sampleRate = Number(rate);
  if (!Number.isInteger(sampleRate) || sampleRate < 8000 || sampleRate > 96000) throw new Error('That sound rate is not supported');
  const now = new Date();
  const id = `rec-${stamp(now)}-${Math.random().toString(36).slice(2, 6).padEnd(4, '0')}`;
  const dir = join(root, id);
  mkdirSync(dir, { recursive: true });
  const fd = openSync(join(dir, 'audio.wav'), 'w');
  writeSync(fd, wavHeader(0, sampleRate), 0, HEADER, 0);
  const meta = { id, startedAt: now.toISOString(), sampleRate, service: String(service).slice(0, 200), serviceId: String(serviceId).slice(0, 100), source: String(source).slice(0, 100), seconds: 0, open: true, keep: false };
  writeJson(join(dir, 'meta.json'), meta);
  open.set(id, { fd, bytes: 0, meta });
  return id;
}

/** Adds sound (16-bit samples) to an open recording */
export function append(id, samples) {
  const rec = open.get(id);
  if (!rec) return false;
  const bytes = samples instanceof ArrayBuffer ? Buffer.from(samples) : Buffer.from(samples.buffer, samples.byteOffset, samples.byteLength);
  if (bytes.length % 2) return false;
  writeSync(rec.fd, bytes, 0, bytes.length, HEADER + rec.bytes);
  rec.bytes += bytes.length;
  return true;
}

/** Finishes a recording. A very short one is not kept. Returns its meta, or null */
export function stop(id) {
  const rec = open.get(id);
  if (!rec) return null;
  open.delete(id);
  writeSync(rec.fd, wavHeader(rec.bytes, rec.meta.sampleRate), 0, HEADER, 0);
  closeSync(rec.fd);
  const seconds = rec.bytes / 2 / rec.meta.sampleRate;
  if (seconds < MIN_SECONDS) {
    rmSync(join(root, id), { recursive: true, force: true });
    return null;
  }
  const meta = { ...rec.meta, seconds, open: false, endedAt: new Date().toISOString() };
  writeJson(join(root, id, 'meta.json'), meta);
  return meta;
}

/** Stops every open recording (the app is closing) */
export const stopAll = () => [...open.keys()].forEach((id) => stop(id));

/** The words heard and what went on the screens, from the operator's window */
export function saveSession(id, session) {
  const dir = dirOf(id);
  if (!existsSync(dir)) throw new Error('That recording is not on this computer');
  const text = JSON.stringify(session ?? {});
  if (text.length > 20_000_000) throw new Error('That is too much to keep');
  writeFileSync(join(dir, 'session.json.tmp'), text);
  renameSync(join(dir, 'session.json.tmp'), join(dir, 'session.json'));
}

/** A recording that was never closed (a crash): give its header the length that was written */
function repair(dir, meta) {
  const file = join(dir, 'audio.wav');
  const bytes = Math.max(0, statSync(file).size - HEADER) & ~1;
  const fd = openSync(file, 'r+');
  writeSync(fd, wavHeader(bytes, meta.sampleRate), 0, HEADER, 0);
  closeSync(fd);
  const fixed = { ...meta, seconds: bytes / 2 / meta.sampleRate, open: false, repaired: true };
  writeJson(join(dir, 'meta.json'), fixed);
  return fixed;
}

/** Every recording, newest first */
export function list() {
  if (!root) return [];
  const out = [];
  for (const id of readdirSync(root)) {
    if (!ID.test(id)) continue;
    const dir = join(root, id);
    let meta = readJson(join(dir, 'meta.json'), null);
    if (!meta || !existsSync(join(dir, 'audio.wav'))) continue;
    if (meta.open && !open.has(id)) meta = repair(dir, meta);
    if (open.has(id)) meta = { ...meta, seconds: open.get(id).bytes / 2 / meta.sampleRate, recording: true };
    out.push({ ...meta, size: statSync(join(dir, 'audio.wav')).size, hasSession: existsSync(join(dir, 'session.json')) });
  }
  return out.sort((a, b) => (a.startedAt < b.startedAt ? 1 : -1));
}

export function get(id) {
  const dir = dirOf(id);
  const meta = readJson(join(dir, 'meta.json'), null);
  if (!meta) throw new Error('That recording is not on this computer');
  return { meta: open.has(id) ? { ...meta, recording: true } : meta, session: readJson(join(dir, 'session.json'), null) };
}

/** Keep a recording past 30 days (or let it go) */
export function keep(id, on) {
  const dir = dirOf(id);
  const meta = readJson(join(dir, 'meta.json'), null);
  if (!meta) throw new Error('That recording is not on this computer');
  writeJson(join(dir, 'meta.json'), { ...meta, keep: !!on });
}

export function remove(id) {
  if (open.has(id)) throw new Error('That recording is still going');
  rmSync(dirOf(id), { recursive: true, force: true });
}

function removeOld(now = Date.now()) {
  for (const meta of list()) {
    if (!meta.keep && !meta.recording && now - Date.parse(meta.startedAt) > KEEP_DAYS * 86_400_000) rmSync(join(root, meta.id), { recursive: true, force: true });
  }
}

/** How loud the recording is along its length: `count` values from 0 to 1 (the loudest sample in each slice) */
export function peaks(id, count = 600) {
  const file = join(dirOf(id), 'audio.wav');
  const samples = Math.floor((statSync(file).size - HEADER) / 2);
  const n = Math.max(1, Math.min(4000, Math.floor(count)));
  const out = new Array(n).fill(0);
  if (samples <= 0) return out;
  const per = samples / n;
  const fd = openSync(file, 'r');
  const CHUNK = 1 << 20;
  const buf = Buffer.alloc(CHUNK);
  let index = 0;
  try {
    for (let pos = 0; pos < samples * 2; pos += CHUNK) {
      const got = readSync(fd, buf, 0, Math.min(CHUNK, samples * 2 - pos), HEADER + pos);
      for (let i = 0; i + 1 < got; i += 2, index++) {
        const v = Math.abs(buf.readInt16LE(i)) / 32768;
        const slot = Math.min(n - 1, Math.floor(index / per));
        if (v > out[slot]) out[slot] = v;
      }
    }
  } finally {
    closeSync(fd);
  }
  return out.map((v) => Math.round(v * 1000) / 1000);
}

/** The sound between two times (seconds) as a WAV file's bytes */
export function clip(id, from = 0, to = Infinity) {
  const file = join(dirOf(id), 'audio.wav');
  const meta = readJson(join(dirOf(id), 'meta.json'), null);
  if (!meta) throw new Error('That recording is not on this computer');
  const total = Math.floor((statSync(file).size - HEADER) / 2);
  const a = Math.max(0, Math.min(total, Math.floor(Number(from) * meta.sampleRate) || 0));
  const b = Math.max(a, Math.min(total, Number.isFinite(Number(to)) ? Math.floor(Number(to) * meta.sampleRate) : total));
  const bytes = (b - a) * 2;
  const out = Buffer.alloc(HEADER + bytes);
  wavHeader(bytes, meta.sampleRate).copy(out, 0);
  const fd = openSync(file, 'r');
  try {
    readSync(fd, out, HEADER, bytes, HEADER + a * 2);
  } finally {
    closeSync(fd);
  }
  return out;
}

/** Where a recording's sound is, and its rate (for making the podcast episode) */
export function audioOf(id) {
  const meta = readJson(join(dirOf(id), 'meta.json'), null);
  const file = join(dirOf(id), 'audio.wav');
  if (!meta || !existsSync(file)) throw new Error('That recording is not on this computer');
  return { file, rate: meta.sampleRate };
}

/** Writes the sound between two times to a WAV file, a piece at a time (a whole sermon is ~150 MB) */
export function saveClip(id, from, to, filePath) {
  const file = join(dirOf(id), 'audio.wav');
  const meta = readJson(join(dirOf(id), 'meta.json'), null);
  if (!meta) throw new Error('That recording is not on this computer');
  const total = Math.floor((statSync(file).size - HEADER) / 2);
  const a = Math.max(0, Math.min(total, Math.floor(Number(from) * meta.sampleRate) || 0));
  const b = Math.max(a, Math.min(total, Number.isFinite(Number(to)) ? Math.floor(Number(to) * meta.sampleRate) : total));
  const bytes = (b - a) * 2;
  const input = openSync(file, 'r');
  const output = openSync(filePath, 'w');
  try {
    writeSync(output, wavHeader(bytes, meta.sampleRate), 0, HEADER, 0);
    const buf = Buffer.alloc(1 << 20);
    for (let done = 0; done < bytes; ) {
      const got = readSync(input, buf, 0, Math.min(buf.length, bytes - done), HEADER + a * 2 + done);
      if (!got) break;
      writeSync(output, buf, 0, got, HEADER + done);
      done += got;
    }
  } finally {
    closeSync(input);
    closeSync(output);
  }
  return bytes / 2 / meta.sampleRate;
}

/**
 * Serves a recording's sound to the app's own audio player (vv-recording://audio/<id>), with
 * ranges so it can jump to any time without reading the whole file.
 */
export function respond(request) {
  let id;
  try {
    const url = new URL(request.url);
    id = url.pathname.replace(/^\//, '');
    dirOf(id);
  } catch {
    return new Response('Not found', { status: 404 });
  }
  const file = join(root, id, 'audio.wav');
  if (!existsSync(file)) return new Response('Not found', { status: 404 });
  const size = statSync(file).size;
  const range = /bytes=(\d*)-(\d*)/.exec(request.headers.get('range') || '');
  const headers = { 'Content-Type': 'audio/wav', 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-store' };
  if (!range) return new Response(Readable.toWeb(createReadStream(file)), { status: 200, headers: { ...headers, 'Content-Length': String(size) } });
  let startAt = range[1] === '' ? size - Number(range[2]) : Number(range[1]);
  let endAt = range[1] !== '' && range[2] !== '' ? Number(range[2]) : size - 1;
  startAt = Math.max(0, Math.min(size - 1, startAt));
  endAt = Math.max(startAt, Math.min(size - 1, endAt));
  return new Response(Readable.toWeb(createReadStream(file, { start: startAt, end: endAt })), {
    status: 206,
    headers: { ...headers, 'Content-Length': String(endAt - startAt + 1), 'Content-Range': `bytes ${startAt}-${endAt}/${size}` },
  });
}

export const SCHEME = 'vv-recording';
export const _test = { removeOld, open };
