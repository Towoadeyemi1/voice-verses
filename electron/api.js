// The local API v1 (1.19.5, D33): other apps and devices on the church network use Voice
// Verses through it: a Stream Deck, a phone, the CCCG Dashboard, Planning Center, sermon
// preparation on a laptop. Off unless the operator turns on Settings → Other apps and devices.
// Served by the same server as the network screens (electron/network.js) under /api/v1;
// described in electron/api-spec/openapi.json and asyncapi.json.
//
// Who may use it: a device pairs once with a six-digit code shown in Settings (one use, five
// minutes, five wrong tries) and receives its own key. Only a hash of each key is kept. Each
// key has scopes: read (what is on, events, services), control (Next, Take, Clear, logo) and
// write (send things in, from step 2.3). Keys are removed one by one in Settings.
//
// Events are the event bus's CloudEvents, passed on unchanged (practice never reaches here);
// over Server-Sent Events or a WebSocket at /api/v1/events, and to signed webhooks.
// Commands go to the operator's window, which answers them (src/core/commands.ts).
//
// Device control (1.19.29, approved mock-up docs/design/device-control.html): keys work only over
// the encrypted connection (its own self-signed certificate, electron/tlsCert.js, checked by its
// fingerprint), so nobody on the same Wi-Fi can copy one; a device paired before that pairs again
// once. What each device did is kept for 7 days and the live screen says it; the booth can pause
// all control from devices at once; a key stops working when it goes unused for a chosen time.
//
// No Electron imports here, so tools/checks/api-check.mjs can test it in plain Node.
import crypto from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';

export const SCOPES = ['read', 'control', 'write'];
const PAIR_MINUTES = 5;
const PAIR_TRIES = 5;
const BODY_LIMIT = 64 * 1024;
/** A service package can carry songs' words and small pictures */
const PACKAGE_LIMIT = 4 * 1024 * 1024;
/** A sermon can carry a few pictures */
const SERMON_LIMIT = 16 * 1024 * 1024;
const ANSWER_MS = 6000;
const MAX_DEVICES = 50;
const MAX_HOOKS = 10;
const DAY = 86_400_000;
/** What devices did: kept this long, at most this many */
const ACTIVITY_DAYS = 7;
const ACTIVITY_MAX = 500;
export const LIFETIMES = [30, 90, 180, 0];

let storePath = null;
let appVersion = '';
/** This computer's name, as Bonjour already announces it (1.19.32): a paired pulpit shows it */
let computerName = '';
let sendCommand = null; // (message) => boolean: delivers a command to the operator's window
let onChange = () => {};
/** The preacher's voice from a paired device (1.19.32): ({ type: 'start'|'pcm'|'stop', device, pcm? }) => void */
let onAudio = () => {};
/** The device whose sound the booth is receiving now: { device, end } (one at a time) */
let audioFrom = null;
let spec = { openapi: null, asyncapi: null };

let devices = []; // { id, name, scopes, hash, createdAt, lastUsed, lastAction, secure, webhooks: [{ id, url, types, secret, createdAt, failures, paused }] }
/** paused: control from devices paused by the booth; keyLifetimeDays: 0 = never */
let settings = { paused: false, keyLifetimeDays: 90 };
let activity = []; // { at, device, deviceId, action, detail }
/** The encrypted connection: { port, fingerprint, short } once it runs */
let secure = null;
let loaded = null;
let pairing = null; // { code, scopes, expires, tries }
let modules = [];
const state = { live: null, next: null, updatedAt: null };
const streams = new Set(); // { kind: 'sse'|'ws', patterns, device, write(event), ping(), close() }
const pending = new Map(); // command id → { resolve, timer }
const hookQueues = new Map(); // webhook id → Promise chain

// ---- Set-up --------------------------------------------------------------------------------

/** Called once by the main process. */
export function init(options) {
  storePath = options.storePath;
  appVersion = options.version ?? '';
  computerName = String(options.computerName ?? '').slice(0, 60);
  sendCommand = options.sendCommand ?? null;
  onChange = options.onChange ?? (() => {});
  onAudio = options.onAudio ?? (() => {});
  spec = options.spec ?? spec;
  loaded = load();
  return loaded;
}

async function load() {
  try {
    const saved = JSON.parse(await readFile(storePath, 'utf8'));
    devices = Array.isArray(saved.devices) ? saved.devices.filter((d) => d && typeof d.hash === 'string') : [];
    settings = { ...settings, ...(saved.settings ?? {}) };
    activity = Array.isArray(saved.activity) ? saved.activity.filter((a) => a && Date.now() - Date.parse(a.at) < ACTIVITY_DAYS * DAY).slice(-ACTIVITY_MAX) : [];
  } catch {
    devices = [];
  }
}

let saving = Promise.resolve();
function save() {
  saving = saving.then(async () => {
    if (!storePath) return;
    await mkdir(dirname(storePath), { recursive: true });
    const temp = `${storePath}.${process.pid}.tmp`;
    await writeFile(temp, JSON.stringify({ devices, settings, activity }, null, 2), { mode: 0o600 });
    await rename(temp, storePath);
  }).catch(() => {});
  return saving;
}

const hash = (key) => crypto.createHash('sha256').update(String(key)).digest('hex');
const newId = (prefix) => `${prefix}_${crypto.randomBytes(9).toString('base64url')}`;

// ---- What Settings shows -------------------------------------------------------------------

const publicHook = (h) => ({ id: h.id, url: h.url, types: h.types, createdAt: h.createdAt, failures: h.failures ?? 0, paused: Boolean(h.paused) });
const publicDevice = (d) => ({ id: d.id, name: d.name, scopes: d.scopes, createdAt: d.createdAt, lastUsed: d.lastUsed ?? null, lastAction: d.lastAction ?? null, stopped: stoppedWhy(d), webhooks: (d.webhooks ?? []).map(publicHook) });

/** Why a device's key no longer works, in words; null while it works */
export function stoppedWhy(d, now = Date.now()) {
  if (!d.secure) return 'Paired before the secure connection. Pair it again to use it.';
  const days = settings.keyLifetimeDays;
  const last = Date.parse(d.lastUsed ?? d.createdAt);
  if (days > 0 && now - last > days * DAY) return `Stopped: not used for ${days === 30 ? 'a month' : `${Math.round(days / 30)} months`}. Pair it again to use it.`;
  return null;
}

export async function overview() {
  await loaded;
  return {
    pairing: pairing && pairing.expires > Date.now() ? { code: pairing.code, scopes: pairing.scopes, expires: pairing.expires } : null,
    devices: devices.map(publicDevice),
    listening: streams.size,
    paused: Boolean(settings.paused),
    listeningTo: audioFrom?.device ?? null,
    keyLifetimeDays: settings.keyLifetimeDays,
    activity: activity.slice(-100).reverse(),
    secure,
  };
}

/** The encrypted connection is running (or not, with null): devices are told where and its fingerprint */
export function setSecure(info) {
  secure = info ? { port: info.port, fingerprint: info.fingerprint, short: info.short } : null;
}

/** Pause (or allow again) control of the screens from every device; they can still see what is on */
export async function setPaused(paused) {
  await loaded;
  settings.paused = Boolean(paused);
  remember(null, paused ? 'Paused' : 'Allowed again', 'control from devices, in the booth');
  await save();
  onChange({ paused: settings.paused });
  return overview();
}

/** How long a key may go unused before it stops working (days; 0 = never) */
export async function setKeyLifetime(days) {
  await loaded;
  if (LIFETIMES.includes(Number(days))) settings.keyLifetimeDays = Number(days);
  await save();
  onChange();
  return overview();
}

/** Something a device did (or the booth did about devices), for Settings and the live screen */
function remember(device, action, detail = '') {
  activity.push({ at: new Date().toISOString(), device: device?.name ?? null, deviceId: device?.id ?? null, action, detail });
  const since = Date.now() - ACTIVITY_DAYS * DAY;
  activity = activity.filter((a) => Date.parse(a.at) >= since).slice(-ACTIVITY_MAX);
  if (device) device.lastAction = action;
}

/** A new six-digit code for one device, with what it will be allowed to do. */
export async function startPairing(scopes) {
  await loaded;
  const chosen = SCOPES.filter((s) => Array.isArray(scopes) && scopes.includes(s));
  if (!chosen.includes('read')) chosen.unshift('read');
  pairing = { code: String(crypto.randomInt(0, 1_000_000)).padStart(6, '0'), scopes: chosen, expires: Date.now() + PAIR_MINUTES * 60_000, tries: 0 };
  onChange();
  return overview();
}

export function stopPairing() {
  pairing = null;
  onChange();
  return overview();
}

export async function removeDevice(id) {
  await loaded;
  const device = devices.find((d) => d.id === id);
  devices = devices.filter((d) => d.id !== id);
  if (device) remember(null, 'Removed', device.name);
  for (const s of [...streams]) if (s.device === id) s.close();
  for (const h of device?.webhooks ?? []) hookQueues.delete(h.id);
  await save();
  onChange();
  return overview();
}

export async function removeWebhook(deviceId, hookId) {
  await loaded;
  const device = devices.find((d) => d.id === deviceId);
  if (device) device.webhooks = (device.webhooks ?? []).filter((h) => h.id !== hookId);
  hookQueues.delete(hookId);
  await save();
  onChange();
  return overview();
}

export function setModules(list) {
  if (Array.isArray(list)) modules = list.slice(0, 100);
}

/** Closes every event stream (the API was turned off or the server is stopping). */
export function closeAll() {
  for (const s of [...streams]) s.close();
  for (const [id, p] of pending) {
    clearTimeout(p.timer);
    p.resolve({ ok: false, status: 503, message: 'Voice Verses stopped the API.' });
    pending.delete(id);
  }
}

// ---- Events from the bus -------------------------------------------------------------------

export function matches(pattern, name) {
  if (pattern === '*') return true;
  if (pattern.endsWith('.*')) return name.startsWith(pattern.slice(0, -1));
  return pattern === name;
}

const wanted = (patterns, name) => patterns.some((p) => matches(p, name));

/** An event from the operator's window (practice events never arrive). */
export function onEvent(event) {
  if (!event || typeof event !== 'object' || typeof event.name !== 'string' || typeof event.type !== 'string' || event.practice) return;
  const { remote: _remote, ...clean } = event;
  if (clean.name === 'live.changed') {
    state.live = clean.data;
    state.updatedAt = clean.time;
  } else if (clean.name === 'next.changed') state.next = clean.data;
  for (const s of [...streams]) if (wanted(s.patterns, clean.name)) s.write(clean);
  for (const d of devices) for (const h of d.webhooks ?? []) if (!h.paused && wanted(h.types, clean.name)) deliver(d, h, clean);
}

const delay = (ms) => new Promise((r) => setTimeout(r, ms));

/** Posts an event to a webhook, signed with its secret; three tries, in order per webhook. */
function deliver(device, hook, event) {
  const body = JSON.stringify(event);
  const signature = `sha256=${crypto.createHmac('sha256', hook.secret).update(body).digest('hex')}`;
  const send = async () => {
    for (const wait of [0, 2000, 10000]) {
      if (wait) await delay(wait);
      if (!devices.includes(device) || !(device.webhooks ?? []).includes(hook)) return;
      try {
        const res = await fetch(hook.url, {
          method: 'POST',
          headers: { 'content-type': 'application/cloudevents+json', 'x-voiceverses-signature': signature, 'x-voiceverses-delivery': event.id, 'user-agent': `VoiceVerses/${appVersion}` },
          body,
          signal: AbortSignal.timeout(5000),
          redirect: 'manual',
        });
        if (res.ok) {
          if (hook.failures) {
            hook.failures = 0;
            void save();
          }
          return;
        }
      } catch {
        // Tried again below
      }
    }
    hook.failures = (hook.failures ?? 0) + 1;
    // A webhook that keeps failing is paused (Settings shows it), so it can't slow the booth
    if (hook.failures >= 20) {
      hook.paused = true;
      onChange();
    }
    void save();
  };
  const chain = (hookQueues.get(hook.id) ?? Promise.resolve()).then(send, send);
  hookQueues.set(hook.id, chain);
}

// ---- Commands to the operator's window -----------------------------------------------------

/** Asks the operator's window to do something (for a device: `by`); resolves with { ok, status?, message?, result? }. */
function ask(command, body, ms = ANSWER_MS, by = null) {
  return new Promise((resolve) => {
    const id = crypto.randomUUID();
    const timer = setTimeout(() => {
      pending.delete(id);
      resolve({ ok: false, status: 504, message: 'Voice Verses did not answer. Is the app open?' });
    }, ms);
    pending.set(id, { resolve, timer });
    const sent = sendCommand?.({ id, command, body: body ?? {}, by: by ? { id: by.id, name: by.name } : null });
    if (!sent) {
      clearTimeout(timer);
      pending.delete(id);
      resolve({ ok: false, status: 503, message: 'The Voice Verses window is closed.' });
    }
  });
}

/** The operator's window answering a command. */
export function reply(id, answer) {
  const p = pending.get(id);
  if (!p) return;
  clearTimeout(p.timer);
  pending.delete(id);
  p.resolve(answer && typeof answer === 'object' ? answer : { ok: false, status: 500, message: 'No answer.' });
}

// ---- HTTP ----------------------------------------------------------------------------------

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'authorization, content-type',
  'access-control-allow-methods': 'GET, POST, DELETE, OPTIONS',
};

function json(res, code, value) {
  res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...CORS });
  res.end(JSON.stringify(value));
}

const problem = (res, code, error, message) => json(res, code, { error: { code: error, message } });

function readBody(req, limit = BODY_LIMIT) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) {
        reject(Object.assign(new Error('Too large'), { status: 413 }));
        req.destroy();
      } else chunks.push(c);
    });
    req.on('end', () => {
      const text = Buffer.concat(chunks).toString('utf8').trim();
      if (!text) return resolve({});
      try {
        const value = JSON.parse(text);
        resolve(value && typeof value === 'object' && !Array.isArray(value) ? value : {});
      } catch {
        reject(Object.assign(new Error('Not JSON'), { status: 400 }));
      }
    });
    req.on('error', reject);
  });
}

/**
 * The device a request's key belongs to, or null; `{ stopped }` when its key no longer works (paired
 * before the secure connection, or unused too long). `?key=` is accepted for event streams only.
 */
function deviceFor(req, url, allowQuery) {
  const header = /^Bearer\s+(\S+)$/i.exec(req.headers.authorization ?? '');
  const key = header?.[1] ?? (allowQuery ? url.searchParams.get('key') : null);
  if (!key) return null;
  const h = Buffer.from(hash(key), 'hex');
  for (const d of devices) {
    const mine = Buffer.from(d.hash, 'hex');
    if (mine.length === h.length && crypto.timingSafeEqual(mine, h)) {
      const why = stoppedWhy(d);
      if (why) return { stopped: why };
      const now = new Date().toISOString();
      // Remembered at most once a minute
      if (!d.lastUsed || Date.parse(now) - Date.parse(d.lastUsed) > 60_000) {
        d.lastUsed = now;
        void save();
      }
      return d;
    }
  }
  return null;
}

/** Wrong pairing codes, per address: after five in a minute, wait. */
const pairAttempts = new Map();
/** For tools/checks/api-check.mjs only. */
export const resetLimits = () => pairAttempts.clear();
const recentFailures = (address) => (pairAttempts.get(address) ?? []).filter((t) => Date.now() - t < 60_000);
const tooMany = (address) => recentFailures(address).length >= 5;
function failed(address) {
  pairAttempts.set(address, [...recentFailures(address), Date.now()]);
}

async function pair(req, res) {
  const body = await readBody(req);
  const address = req.socket.remoteAddress ?? '';
  if (tooMany(address)) return problem(res, 429, 'too_many_tries', 'Too many wrong codes. Wait a minute.');
  if (!pairing || pairing.expires < Date.now()) return problem(res, 403, 'no_pairing', 'No pairing code is showing. In Voice Verses, open Settings → Other apps and devices and choose Pair a device.');
  const code = String(body.code ?? '').replace(/\D/g, '');
  const a = Buffer.from(code.padEnd(6, ' ').slice(0, 6));
  const b = Buffer.from(pairing.code);
  if (code.length !== 6 || !crypto.timingSafeEqual(a, b)) {
    failed(address);
    pairing.tries++;
    if (pairing.tries >= PAIR_TRIES) {
      pairing = null;
      onChange();
      return problem(res, 403, 'code_used_up', 'Too many wrong codes. Ask for a new code in Voice Verses.');
    }
    return problem(res, 403, 'wrong_code', 'That code is not right.');
  }
  if (devices.length >= MAX_DEVICES) return problem(res, 409, 'too_many_devices', 'Remove a device in Voice Verses first.');
  const name = String(body.name ?? '').replace(/[\u0000-\u001f]/g, '').trim().slice(0, 60) || 'A device';
  const key = `vv1_${crypto.randomBytes(32).toString('base64url')}`;
  const device = { id: newId('dev'), name, scopes: pairing.scopes, hash: hash(key), createdAt: new Date().toISOString(), lastUsed: null, secure: true, webhooks: [] };
  devices.push(device);
  remember(device, 'Paired', 'with a code shown in the booth');
  pairing = null;
  await save();
  onChange({ paired: device.name });
  return json(res, 201, { key, device: publicDevice(device) });
}

function openStream(req, res, device, patterns) {
  res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', connection: 'keep-alive', ...CORS });
  res.write('retry: 2000\n\n');
  const stream = {
    kind: 'sse',
    device: device.id,
    patterns,
    write: (e) => res.write(`id: ${e.id}\nevent: ${e.name}\ndata: ${JSON.stringify(e)}\n\n`),
    ping: () => res.write(': keep-alive\n\n'),
    close: () => {
      streams.delete(stream);
      res.end();
    },
  };
  streams.add(stream);
  req.on('close', () => streams.delete(stream));
}

const patternsFrom = (url) => {
  const list = (url.searchParams.get('types') ?? '*')
    .split(',')
    .map((s) => s.trim())
    .filter((s) => /^(\*|[a-z][a-z0-9-]*(\.[a-z0-9-]+)*(\.\*)?)$/.test(s));
  return list.length ? list.slice(0, 20) : ['*'];
};

const LIVE_ACTIONS = new Set(['show', 'next', 'take', 'clear', 'logo', 'advance', 'back']);
/** Each action as the booth reads it */
const ACTION_WORDS = { show: 'Show', next: 'Next', take: 'Take', clear: 'Clear', logo: 'Logo', advance: 'Forward', back: 'Back' };

/** Handles a request under /api. */
export async function handle(req, res, pathname) {
  await loaded;
  if (req.method === 'OPTIONS') {
    res.writeHead(204, CORS);
    return res.end();
  }
  const url = new URL(req.url ?? '/', 'http://localhost');
  const path = pathname.replace(/\/+$/, '') || '/';
  const method = req.method ?? 'GET';
  try {
    // Open to all: what this is, and how to use it
    if (path === '/api' || path === '/api/v1') {
      if (method !== 'GET') return problem(res, 405, 'method', 'Use GET.');
      return json(res, 200, { name: 'Voice Verses', version: appVersion, api: '1', computer: computerName || null, pairing: Boolean(pairing && pairing.expires > Date.now()), secure: secure ? { port: secure.port, fingerprint: secure.fingerprint } : null, docs: { openapi: '/api/v1/openapi.json', asyncapi: '/api/v1/asyncapi.json' } });
    }
    if (path === '/api/v1/openapi.json' || path === '/api/v1/asyncapi.json') {
      const doc = path.endsWith('openapi.json') ? spec.openapi : spec.asyncapi;
      return doc ? json(res, 200, doc) : problem(res, 404, 'not_found', 'Not found.');
    }
    // Keys only over the encrypted connection, so nobody on the same Wi-Fi can copy one
    if (!req.socket?.encrypted) return problem(res, 403, 'use_https', secure ? `Use the secure connection: https on port ${secure.port}, and check the fingerprint shown in Voice Verses (${secure.short}).` : 'Use the secure connection (https).');
    if (path === '/api/v1/pair') {
      if (method !== 'POST') return problem(res, 405, 'method', 'Use POST.');
      return await pair(req, res);
    }

    const found = deviceFor(req, url, path === '/api/v1/events');
    if (found?.stopped) return problem(res, 401, 'key_stopped', found.stopped);
    const device = found;
    if (!device) return problem(res, 401, 'not_paired', 'Pair this device first: POST /api/v1/pair with the code shown in Voice Verses.');
    const may = (scope) => device.scopes.includes(scope);
    const forbid = (scope) => problem(res, 403, 'not_allowed', `This device is not allowed to ${scope === 'control' ? 'control the screens' : scope === 'write' ? 'send things in' : 'read'}. Pair it again with that allowed.`);

    if (path === '/api/v1/me' && method === 'GET') return json(res, 200, { ...publicDevice(device), paused: Boolean(settings.paused) });
    if (path === '/api/v1/modules' && method === 'GET') return may('read') ? json(res, 200, { modules }) : forbid('read');
    if (path === '/api/v1/live' && method === 'GET') return may('read') ? json(res, 200, state) : forbid('read');
    if (path === '/api/v1/events' && method === 'GET') return may('read') ? openStream(req, res, device, patternsFrom(url)) : forbid('read');

    if (path === '/api/v1/services' && method === 'GET') {
      if (!may('read')) return forbid('read');
      const date = url.searchParams.get('date');
      if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) return problem(res, 400, 'bad_date', 'Give the date as YYYY-MM-DD.');
      const answer = await ask('services.list', { date });
      return answer.ok ? json(res, 200, answer.result) : problem(res, answer.status ?? 500, 'no_answer', answer.message);
    }

    // Service packages (1.19.6): send one in, or get a service as one
    if (path === '/api/v1/packages') {
      if (method !== 'POST') return problem(res, 405, 'method', 'Use POST.');
      if (!may('write')) return forbid('write');
      const body = await readBody(req, PACKAGE_LIMIT);
      const answer = await ask('services.receive', { package: body, app: device.name }, 30_000, device);
      if (answer.ok) {
        remember(device, 'Sent in', String(body?.service?.name ?? 'a service').slice(0, 80));
        void save();
        onChange();
      }
      return answer.ok ? json(res, answer.result?.created ? 201 : 200, answer.result) : problem(res, answer.status ?? 400, 'not_used', answer.message);
    }
    // The preacher's voice from a paired device (1.19.32, approved mock-up docs/design/pulpit-connection.html):
    // a long POST of 16 kHz mono 16-bit sound, passed to the booth's listening while it lasts. One
    // device at a time: a new one takes over. Whether the booth listens to it is the booth's choice
    // (Settings → Listening); detection's rule is the same as for the desk.
    if (path === '/api/v1/audio') {
      if (method !== 'POST') return problem(res, 405, 'method', 'Use POST, with the sound as 16 kHz mono 16-bit (audio/L16; rate=16000).');
      if (!may('control')) return forbid('control');
      audioFrom?.end('Another device is sending its sound now.');
      req.socket.setTimeout(0);
      let ended = false;
      let odd = null;
      const me = {
        device: device.name,
        end: (why) => {
          if (ended) return;
          ended = true;
          if (audioFrom === me) audioFrom = null;
          onAudio({ type: 'stop', device: device.name });
          onChange();
          if (res.writableEnded) return;
          // The answer first, then the line is closed (the device stops sending)
          res.setHeader('connection', 'close');
          res.on('finish', () => setTimeout(() => req.destroy(), 200));
          json(res, 200, { ok: true, stopped: why ?? 'Stopped.' });
        },
      };
      audioFrom = me;
      remember(device, 'Sent its sound', 'for listening');
      void save();
      onAudio({ type: 'start', device: device.name });
      onChange();
      req.on('data', (chunk) => {
        if (ended) return;
        let buf = odd ? Buffer.concat([odd, chunk]) : chunk;
        odd = buf.length % 2 ? buf.subarray(buf.length - 1) : null;
        if (odd) buf = buf.subarray(0, buf.length - 1);
        if (buf.length) onAudio({ type: 'pcm', device: device.name, pcm: buf });
      });
      req.on('end', () => me.end('Finished.'));
      req.on('close', () => me.end());
      return;
    }
    // A sermon from the pulpit (1.19.30): into the sermon part of the services it is for
    if (path === '/api/v1/sermons') {
      if (method !== 'POST') return problem(res, 405, 'method', 'Use POST.');
      if (!may('write')) return forbid('write');
      const body = await readBody(req, SERMON_LIMIT);
      const answer = await ask('services.sermon', { sermon: body, app: device.name }, 30_000, device);
      if (answer.ok) {
        remember(device, 'Sent in', `the sermon “${String(body?.title ?? '').slice(0, 60)}”`);
        void save();
        onChange();
      }
      return answer.ok ? json(res, 200, answer.result) : problem(res, answer.status ?? 400, 'not_used', answer.message);
    }
    const packagePath = /^\/api\/v1\/services\/([\w-]+)\/package$/.exec(path);
    if (packagePath) {
      if (method !== 'GET') return problem(res, 405, 'method', 'Use GET.');
      if (!may('read')) return forbid('read');
      const answer = await ask('services.package', { id: packagePath[1] });
      return answer.ok ? json(res, 200, answer.result) : problem(res, answer.status ?? 404, 'not_found', answer.message);
    }

    const live = /^\/api\/v1\/live\/([a-z]+)$/.exec(path);
    if (live && LIVE_ACTIONS.has(live[1])) {
      if (method !== 'POST') return problem(res, 405, 'method', 'Use POST.');
      if (!may('control')) return forbid('control');
      // Paused, a device can still put something in Next for the booth (it doesn't change the screens)
      if (settings.paused && live[1] !== 'next') return problem(res, 423, 'paused', 'The booth has paused control from other devices. You can still see what’s on, and put something in Next.');
      const body = await readBody(req);
      if ((live[1] === 'show' || live[1] === 'next') && typeof body.reference !== 'string' && typeof body.text !== 'string' && typeof body.slideId !== 'string') return problem(res, 400, 'no_reference', 'Give a reference, e.g. { "reference": "John 3:16" }, or { "text": "…" }, or a sermon slide’s { "slideId": "…" }.');
      const answer = await ask(`live.${live[1]}`, body, ANSWER_MS, device);
      if (answer.ok) {
        remember(device, ACTION_WORDS[live[1]], live[1] === 'show' || live[1] === 'next' ? String(body.reference ?? body.title ?? body.text ?? answer.result?.live?.title ?? answer.result?.next?.title ?? '').slice(0, 60) : '');
        void save();
        onChange();
      }
      return answer.ok ? json(res, 200, { ok: true, ...(answer.result ?? {}) }) : problem(res, answer.status ?? 409, 'not_done', answer.message);
    }

    if (path === '/api/v1/webhooks') {
      if (!may('read')) return forbid('read');
      if (method === 'GET') return json(res, 200, { webhooks: (device.webhooks ?? []).map(publicHook) });
      if (method !== 'POST') return problem(res, 405, 'method', 'Use GET or POST.');
      const body = await readBody(req);
      let target;
      try {
        target = new URL(String(body.url ?? ''));
      } catch {
        return problem(res, 400, 'bad_url', 'Give the webhook as a full http:// or https:// address.');
      }
      if (target.protocol !== 'http:' && target.protocol !== 'https:') return problem(res, 400, 'bad_url', 'Only http:// and https:// addresses.');
      if (target.username || target.password) return problem(res, 400, 'bad_url', 'Put no password in the address; check the signature instead.');
      device.webhooks = device.webhooks ?? [];
      if (device.webhooks.length >= MAX_HOOKS) return problem(res, 409, 'too_many_webhooks', `At most ${MAX_HOOKS} webhooks per device.`);
      const types = (Array.isArray(body.types) ? body.types : ['*']).map(String).filter((s) => /^(\*|[a-z][a-z0-9-]*(\.[a-z0-9-]+)*(\.\*)?)$/.test(s)).slice(0, 20);
      const hook = { id: newId('hook'), url: target.toString(), types: types.length ? types : ['*'], secret: crypto.randomBytes(24).toString('base64url'), createdAt: new Date().toISOString(), failures: 0, paused: false };
      device.webhooks.push(hook);
      await save();
      onChange();
      // The secret is shown once: it signs every delivery (X-VoiceVerses-Signature)
      return json(res, 201, { ...publicHook(hook), secret: hook.secret });
    }
    const hookPath = /^\/api\/v1\/webhooks\/([\w-]+)$/.exec(path);
    if (hookPath) {
      if (method !== 'DELETE') return problem(res, 405, 'method', 'Use DELETE.');
      const before = (device.webhooks ?? []).length;
      device.webhooks = (device.webhooks ?? []).filter((h) => h.id !== hookPath[1]);
      if (device.webhooks.length === before) return problem(res, 404, 'not_found', 'No such webhook for this device.');
      hookQueues.delete(hookPath[1]);
      await save();
      onChange();
      return json(res, 200, { ok: true });
    }
    return problem(res, 404, 'not_found', 'Not found. See /api/v1/openapi.json.');
  } catch (error) {
    if (res.headersSent) return res.end();
    return problem(res, error?.status ?? 500, error?.status === 413 ? 'too_large' : error?.status === 400 ? 'bad_json' : 'error', error?.status ? error.message : 'Something went wrong.');
  }
}

// ---- WebSocket (events only, server to client) ---------------------------------------------

function frame(opcode, payload) {
  const data = Buffer.isBuffer(payload) ? payload : Buffer.from(String(payload), 'utf8');
  let head;
  if (data.length < 126) head = Buffer.from([0x80 | opcode, data.length]);
  else if (data.length < 65536) {
    head = Buffer.alloc(4);
    head[0] = 0x80 | opcode;
    head[1] = 126;
    head.writeUInt16BE(data.length, 2);
  } else {
    head = Buffer.alloc(10);
    head[0] = 0x80 | opcode;
    head[1] = 127;
    head.writeBigUInt64BE(BigInt(data.length), 2);
  }
  return Buffer.concat([head, data]);
}

/** Handles an HTTP upgrade to a WebSocket at /api/v1/events. Returns false if it isn't one of ours. */
export async function upgrade(req, socket) {
  await loaded;
  const url = new URL(req.url ?? '/', 'http://localhost');
  if (url.pathname.replace(/\/+$/, '') !== '/api/v1/events') return false;
  const refuse = (code, text) => {
    socket.end(`HTTP/1.1 ${code} ${text}\r\nconnection: close\r\ncontent-length: 0\r\n\r\n`);
    return true;
  };
  const key = req.headers['sec-websocket-key'];
  if (String(req.headers.upgrade ?? '').toLowerCase() !== 'websocket' || typeof key !== 'string') return refuse(400, 'Bad Request');
  if (!req.socket?.encrypted) return refuse(403, 'Forbidden');
  const device = deviceFor(req, url, true);
  if (!device || device.stopped) return refuse(401, 'Unauthorized');
  if (!device.scopes.includes('read')) return refuse(403, 'Forbidden');
  const accept = crypto.createHash('sha1').update(`${key}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`).digest('base64');
  socket.write(`HTTP/1.1 101 Switching Protocols\r\nupgrade: websocket\r\nconnection: Upgrade\r\nsec-websocket-accept: ${accept}\r\n\r\n`);
  socket.setNoDelay(true);
  const stream = {
    kind: 'ws',
    device: device.id,
    patterns: patternsFrom(url),
    write: (e) => {
      if (socket.writable) socket.write(frame(0x1, JSON.stringify(e)));
    },
    ping: () => {
      if (socket.writable) socket.write(frame(0x9, Buffer.alloc(0)));
    },
    close: () => {
      streams.delete(stream);
      if (socket.writable) socket.end(frame(0x8, Buffer.from([0x03, 0xe8])));
    },
  };
  streams.add(stream);
  // Read the client's frames only for ping and close (anything else is ignored)
  let buffer = Buffer.alloc(0);
  socket.on('data', (chunk) => {
    buffer = Buffer.concat([buffer, chunk]);
    while (buffer.length >= 2) {
      const opcode = buffer[0] & 0x0f;
      const masked = (buffer[1] & 0x80) !== 0;
      let length = buffer[1] & 0x7f;
      let offset = 2;
      if (length === 126) {
        if (buffer.length < 4) return;
        length = buffer.readUInt16BE(2);
        offset = 4;
      } else if (length === 127) {
        if (buffer.length < 10) return;
        const big = buffer.readBigUInt64BE(2);
        if (big > BigInt(BODY_LIMIT)) return stream.close();
        length = Number(big);
        offset = 10;
      }
      if (length > BODY_LIMIT) return stream.close();
      const total = offset + (masked ? 4 : 0) + length;
      if (buffer.length < total) return;
      const mask = masked ? buffer.subarray(offset, offset + 4) : null;
      const payload = Buffer.from(buffer.subarray(offset + (masked ? 4 : 0), total));
      if (mask) for (let i = 0; i < payload.length; i++) payload[i] ^= mask[i % 4];
      buffer = buffer.subarray(total);
      if (opcode === 0x8) return stream.close();
      if (opcode === 0x9 && socket.writable) socket.write(frame(0xa, payload));
    }
  });
  socket.on('close', () => streams.delete(stream));
  socket.on('error', () => streams.delete(stream));
  return true;
}

// Keeps idle streams (and proxies) from dropping them, and lets a device notice within seconds
// that the connection has gone (a pulpit treats 25 s of silence as gone, 1.19.31)
setInterval(() => {
  for (const s of streams) s.ping();
}, 10_000).unref?.();
