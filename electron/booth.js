// The pulpit's connection to the booth (1.19.30, approved mock-up docs/design/sermon-preparation.html):
// a computer used for "Preparing and preaching" finds the booth's Voice Verses on the church network
// (Bonjour, _voiceverses._tcp), shows the booth's fingerprint for the person to check against the
// booth's screen, pairs once with the code shown there, and from then on talks only to that booth,
// over the encrypted connection with its certificate pinned (D43). When the booth's address changes,
// it finds it again by itself, by its fingerprint. The key is kept locked with safeStorage.
import { app, safeStorage } from 'electron';
import https from 'node:https';
import tls from 'node:tls';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { networkInterfaces } from 'node:os';
import { bonjourQuery, parseBonjour } from './propresenter.js';

const SERVICE = '_voiceverses._tcp.local';
const file = () => join(app.getPath('userData'), 'booth.json');
let saved = null; // { name, host, port, fingerprint, ca, key (encrypted, base64), device }
// Where the connection stands, in words (1.19.32): reason is 'reconnecting' (just lost; it is
// trying), 'not-found' (tried a few times and no booth answers), 'no-network' (this computer is on
// no network) or 'unpaired' (the booth no longer knows this computer)
let state = { connected: false, problem: null, reason: null, since: null, rtt: null, listen: { state: 'off', problem: null } };
let lastHeard = null;
let tries = 0;
const onNetwork = () => Object.values(networkInterfaces()).some((list) => (list ?? []).some((i) => !i.internal && i.family === 'IPv4'));
const WORDS = {
  reconnecting: 'Reconnecting… Your notes are all here.',
  'not-found': 'Can’t find the booth. Is this computer on the church Wi-Fi, and is Voice Verses open in the booth with Other apps and devices on?',
  'no-network': 'This computer isn’t on a network. Join the church Wi-Fi.',
  unpaired: 'The booth no longer knows this computer. Connect it again.',
};
function lost(reason) {
  tries++;
  const why = reason ?? (!onNetwork() ? 'no-network' : tries <= 3 ? 'reconnecting' : 'not-found');
  setState({ connected: false, reason: why, problem: WORDS[why], since: null });
}
function reached(rtt) {
  lastHeard = Date.now();
  tries = 0;
  if (!state.connected || state.reason) setState({ connected: true, reason: null, problem: null, since: state.connected ? state.since : new Date().toISOString(), ...(rtt !== undefined ? { rtt } : {}) });
  else if (rtt !== undefined) state = { ...state, rtt };
  // Back: the preacher's sound goes again by itself
  if (audioWanted && !audio) openAudio();
}
let notify = () => {};
let events = () => {};

const clean = (fp) => String(fp || '').toUpperCase().replace(/[^0-9A-F]/g, '');
const short = (fp) => clean(fp).slice(0, 12).match(/.{4}/g)?.join(' ') ?? '';

export function init({ onState, onEvent }) {
  notify = onState ?? notify;
  events = onEvent ?? events;
  return load();
}

async function load() {
  try {
    saved = JSON.parse(await readFile(file(), 'utf8'));
  } catch {
    saved = null;
  }
  if (saved) follow();
}

async function save() {
  await mkdir(app.getPath('userData'), { recursive: true });
  await writeFile(file(), JSON.stringify(saved), { mode: 0o600 });
}

function setState(change) {
  state = { ...state, ...change };
  notify(status());
}

export function status() {
  return saved ? { paired: true, name: saved.name, host: saved.host, port: saved.port, short: short(saved.fingerprint), device: saved.device, ...state, lastHeard } : { paired: false, connected: false, problem: null };
}

/** The certificate a computer shows, read without sending anything */
function peek(host, port, ms = 4000) {
  return new Promise((resolve) => {
    const socket = tls.connect({ host, port, rejectUnauthorized: false }, () => {
      const cert = socket.getPeerCertificate(true);
      socket.end();
      resolve(cert?.raw ? { fingerprint: cert.fingerprint256, ca: `-----BEGIN CERTIFICATE-----\n${cert.raw.toString('base64').match(/.{1,64}/g).join('\n')}\n-----END CERTIFICATE-----\n` } : null);
    });
    socket.setTimeout(ms, () => (socket.destroy(), resolve(null)));
    socket.on('error', () => resolve(null));
  });
}

/** The booths on this network: [{ label, host, port, fingerprint, short }] */
export async function find(ms = 2500) {
  const dgram = await import('node:dgram');
  const records = await new Promise((resolve) => {
    const got = [];
    let socket;
    try {
      socket = dgram.createSocket({ type: 'udp4', reuseAddr: true });
    } catch {
      return resolve([]);
    }
    const finish = () => {
      try {
        socket.close();
      } catch {
        // closed
      }
      resolve(got);
    };
    socket.on('error', finish);
    socket.on('message', (msg, from) => {
      for (const r of parseBonjour(msg)) {
        if (r.type === 'SRV' && !got.some((a) => a.type === 'A' && a.name === r.target)) got.push({ type: 'A', name: r.target, address: from.address });
        got.push(r);
        if (r.type === 'PTR' && r.to.endsWith(SERVICE)) socket.send(bonjourQuery([r.to]), 5353, '224.0.0.251');
      }
    });
    socket.bind(0, () => {
      socket.send(bonjourQuery([SERVICE]), 5353, '224.0.0.251', () => {});
      setTimeout(finish, ms);
    });
  });
  const addresses = new Map(records.filter((r) => r.type === 'A').map((r) => [r.name.toLowerCase(), r.address]));
  const seen = new Map();
  for (const r of records.filter((x) => x.type === 'SRV' && x.name.toLowerCase().includes('_voiceverses'))) {
    const host = addresses.get(r.target.toLowerCase()) ?? r.target.replace(/\.$/, '');
    const key = `${host}:${r.port}`;
    if (!seen.has(key)) seen.set(key, { label: r.name.split('._')[0], host, port: r.port });
  }
  const found = [];
  for (const b of seen.values()) {
    const cert = await peek(b.host, b.port);
    if (cert) found.push({ ...b, fingerprint: cert.fingerprint, short: short(cert.fingerprint) });
  }
  return found;
}

/**
 * A booth at an address typed in (where the church Wi-Fi doesn't let computers find each other):
 * "192.168.1.20", "192.168.1.20:47101" or the address the booth's Settings shows. Its certificate is
 * read first, then it is asked, over that certificate only, whether it is Voice Verses.
 */
export async function lookAt(address) {
  const text = String(address ?? '').trim();
  const m = /^(?:https?:\/\/)?(\[[0-9a-f:.]+\]|[\w.-]+)(?::(\d{1,5}))?(?:\/.*)?$/i.exec(text);
  if (!m) throw new Error('Type the address shown in the booth, like 192.168.1.20:47101.');
  const host = m[1].replace(/^\[|\]$/g, '');
  const port = Number(m[2] ?? 47101);
  const cert = await peek(host, port);
  if (!cert) throw new Error(`Nothing answered at ${host}:${port}. Check the address in the booth, and that this computer is on the same network.`);
  const about = await call({ host, port, ca: cert.ca, fingerprint: cert.fingerprint }, '').catch(() => null);
  if (about?.json?.name !== 'Voice Verses') throw new Error(`${host}:${port} isn’t Voice Verses. Check the address in the booth.`);
  return { label: `Voice Verses at ${host}`, host, port, fingerprint: cert.fingerprint, short: short(cert.fingerprint) };
}

/** A request to a computer whose certificate is pinned (nothing reaches any other) */
function call({ host, port, ca, fingerprint, key }, path, { method = 'GET', body, stream = false } = {}) {
  return new Promise((resolve, reject) => {
    const data = body !== undefined ? JSON.stringify(body) : null;
    const req = https.request(
      {
        host,
        port,
        path: `/api/v1${path}`,
        method,
        ca,
        rejectUnauthorized: true,
        checkServerIdentity: (_h, cert) => (clean(cert.fingerprint256) === clean(fingerprint) ? undefined : new Error('Not the booth this computer was paired with.')),
        // A tap in the pulpit fails fast rather than hanging (1.19.31); other requests may take longer
        timeout: stream ? 0 : path.startsWith('/live/') ? 5_000 : 10_000,
        headers: { accept: 'application/json', ...(key ? { authorization: `Bearer ${key}` } : {}), ...(data ? { 'content-type': 'application/json', 'content-length': Buffer.byteLength(data) } : {}) },
      },
      (res) => {
        if (stream) return resolve(res);
        let text = '';
        res.setEncoding('utf8');
        res.on('data', (c) => (text += c));
        res.on('end', () => {
          let json = null;
          try {
            json = JSON.parse(text);
          } catch {
            // not JSON
          }
          resolve({ status: res.statusCode, json });
        });
      },
    );
    req.on('timeout', () => req.destroy(new Error('timeout')));
    req.on('error', reject);
    if (data) req.write(data);
    req.end();
  });
}

const keyOf = () => (saved?.key ? safeStorage.decryptString(Buffer.from(saved.key, 'base64')) : null);

/** Pairs with the booth chosen, after the person checked its fingerprint */
export async function pair({ host, port, fingerprint, code, device }) {
  const cert = await peek(host, port);
  if (!cert) throw new Error('The booth didn’t answer. Is Voice Verses open there, with Other apps and devices on?');
  if (clean(cert.fingerprint) !== clean(fingerprint)) throw new Error('That booth’s fingerprint changed while pairing. Find it again.');
  if (!safeStorage.isEncryptionAvailable()) throw new Error('This computer can’t keep the booth’s key locked, so it can’t pair.');
  const res = await call({ host, port, ca: cert.ca, fingerprint: cert.fingerprint }, '/pair', { method: 'POST', body: { code: String(code).replace(/\D/g, ''), name: device } });
  if (res.status !== 201) throw new Error(res.json?.error?.message ?? 'The booth didn’t accept that code.');
  const about = await call({ host, port, ca: cert.ca, fingerprint: cert.fingerprint, key: res.json.key }, '/me');
  const info = await call({ host, port, ca: cert.ca, fingerprint: cert.fingerprint }, '').catch(() => null);
  saved = { name: info?.json?.computer || 'the booth', host, port, fingerprint: cert.fingerprint, ca: cert.ca, key: safeStorage.encryptString(res.json.key).toString('base64'), device: about.json?.name ?? device, scopes: res.json.device?.scopes ?? [] };
  await save();
  follow();
  return status();
}

export async function forget() {
  stopFollowing();
  listen(false);
  saved = null;
  await rm(file(), { force: true });
  setState({ connected: false, problem: null, reason: null, since: null, rtt: null });
  return status();
}

/** Finds the booth again (its address changed): by its fingerprint, nothing else */
async function refind() {
  const again = (await find(2000)).find((b) => clean(b.fingerprint) === clean(saved?.fingerprint));
  if (!again || !saved) return false;
  saved = { ...saved, host: again.host, port: again.port };
  await save();
  return true;
}

/** A request to the booth; finds it again once if its address changed */
export async function request(path, options = {}) {
  if (!saved) return { status: 0, json: { error: { code: 'not_paired', message: 'This computer isn’t connected to a booth yet.' } } };
  const go = async () => {
    const t = Date.now();
    const res = await call({ ...saved, key: keyOf() }, path, options);
    if (res.status === 401) lost('unpaired');
    else reached(Date.now() - t);
    return res;
  };
  try {
    return await go();
  } catch {
    if (await refind().catch(() => false)) {
      try {
        return await go();
      } catch {
        // below
      }
    }
    lost();
    return { status: 0, json: { error: { code: 'offline', message: 'Not connected to the booth right now.' } } };
  }
}

// ---- Following what the screens show (Server-Sent Events), reconnecting by itself ----
// Steady (1.19.31): the booth sends a keep-alive every 10 s, so 25 s of silence means the connection
// is gone (a Wi-Fi that dropped can leave it hanging for minutes); it then reconnects within
// seconds (at most 10 s apart), and at once when the computer wakes or its network comes back.
const SILENT_MS = 25_000;
let following = null;
let retry = null;
let watchdog = null;
let heard = 0;
function stopFollowing() {
  clearTimeout(retry);
  clearInterval(watchdog);
  following?.destroy();
  following = null;
}
function follow(wait = 1000) {
  stopFollowing();
  if (!saved) return;
  const again = () => {
    clearInterval(watchdog);
    following = null;
    lost();
    retry = setTimeout(async () => {
      await refind().catch(() => false);
      follow(Math.min(wait * 2, 10_000));
    }, wait);
  };
  call({ ...saved, key: keyOf() }, '/events?types=live.*,next.*', { stream: true })
    .then((res) => {
      if (res.statusCode === 401) return lost('unpaired');
      if (res.statusCode !== 200) return again();
      following = res;
      heard = Date.now();
      reached();
      watchdog = setInterval(() => {
        if (following === res && Date.now() - heard > SILENT_MS) res.destroy();
      }, 5_000);
      let buffer = '';
      res.setEncoding('utf8');
      res.on('data', (chunk) => {
        heard = Date.now();
        lastHeard = heard;
        buffer += chunk;
        let cut;
        while ((cut = buffer.indexOf('\n\n')) >= 0) {
          const piece = buffer.slice(0, cut);
          buffer = buffer.slice(cut + 2);
          const data = piece.split('\n').filter((l) => l.startsWith('data:')).map((l) => l.slice(5).trimStart()).join('\n');
          if (data) {
            try {
              events(JSON.parse(data));
            } catch {
              // a keep-alive
            }
          }
        }
      });
      res.on('close', () => following === res && again());
      res.on('error', () => {});
    })
    .catch(() => again());
}

/** The computer woke, or its network came back: look for the booth now, not at the next try */
export function wake() {
  if (saved && !following) follow(1000);
}

/** For tests: how long silence means the connection is gone */
export const silentMs = () => SILENT_MS;

// ---- Listen with this computer (1.19.32, approved mock-up docs/design/pulpit-connection.html, screen 4) ----
// The preacher's microphone, as 16 kHz mono 16-bit sound, in one long request to the booth over the
// pinned connection; the booth does the listening. Started again by itself if it drops. When the
// network is slow, sound is dropped rather than queued, so the booth never hears the preacher late.
let audio = null;
let audioWanted = false;
let audioRetry = null;
const MAX_QUEUED = 64 * 1024; // 2 s of sound

function setListen(change) {
  setState({ listen: { ...state.listen, ...change } });
}

export function listen(on) {
  audioWanted = Boolean(on);
  clearTimeout(audioRetry);
  if (audioWanted) openAudio();
  else {
    const was = audio;
    audio = null;
    was?.end();
    setListen({ state: 'off', problem: null });
  }
  return state.listen;
}

function openAudio() {
  if (!saved || audio || !audioWanted) return;
  const fp = saved.fingerprint;
  const req = https.request({
    host: saved.host,
    port: saved.port,
    path: '/api/v1/audio',
    method: 'POST',
    ca: saved.ca,
    rejectUnauthorized: true,
    checkServerIdentity: (_h, cert) => (clean(cert.fingerprint256) === clean(fp) ? undefined : new Error('Not the booth this computer was paired with.')),
    headers: { authorization: `Bearer ${keyOf()}`, 'content-type': 'audio/L16; rate=16000; channels=1', 'transfer-encoding': 'chunked' },
  });
  audio = req;
  let refused = null;
  req.on('response', (res) => {
    if (res.statusCode >= 400) {
      let text = '';
      res.setEncoding('utf8');
      res.on('data', (c) => (text += c));
      res.on('end', () => {
        let message = null;
        try {
          message = JSON.parse(text)?.error?.message ?? null;
        } catch {
          // no words
        }
        if (res.statusCode === 401 || res.statusCode === 403) refused = message ?? 'The booth didn’t allow this computer to send its sound. In the booth, pair it with Control the screens on.';
        req.destroy();
      });
    } else {
      // The booth ended it on purpose (another device took over): stop, don't take it back
      let text = '';
      res.setEncoding('utf8');
      res.on('data', (c) => (text += c));
      res.on('end', () => {
        try {
          refused = JSON.parse(text)?.stopped ?? 'The booth stopped listening to this computer.';
        } catch {
          refused = 'The booth stopped listening to this computer.';
        }
        req.destroy();
      });
    }
  });
  const ended = () => {
    if (audio !== req) return;
    audio = null;
    if (refused) {
      audioWanted = false;
      return setListen({ state: 'refused', problem: refused });
    }
    if (!audioWanted) return setListen({ state: 'off', problem: null });
    setListen({ state: 'reconnecting', problem: 'Reconnecting… The booth isn’t hearing you for now.' });
    audioRetry = setTimeout(async () => {
      await refind().catch(() => false);
      openAudio();
    }, 2000);
  };
  req.on('error', ended);
  req.on('close', ended);
  setListen({ state: 'sending', problem: null });
}

/** 100 ms of the preacher's voice (16 kHz mono 16-bit) */
export function sendAudio(bytes) {
  if (!audio || audio.writableEnded || !bytes?.length) return;
  if (audio.writableLength > MAX_QUEUED) return;
  audio.write(Buffer.from(bytes.buffer ?? bytes, bytes.byteOffset ?? 0, bytes.byteLength ?? bytes.length));
}
