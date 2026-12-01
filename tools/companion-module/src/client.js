// Talks to the Voice Verses local API (docs/api/README.md): pairing, commands, and the event
// stream, over the encrypted connection checked by Voice Verses' fingerprint (1.19.29). No Companion code here, so Voice Verses' own tests can drive it (tools/e2e/companion.cjs).
'use strict';

class VoiceVersesError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

const https = require('node:https');
const tls = require('node:tls');

/** "4F2A 91C3 7B0E" or a full "4F:2A:…" fingerprint, as the letters to compare */
const clean = (fp) => String(fp || '').toUpperCase().replace(/[^0-9A-F]/g, '');

class VoiceVersesClient {
  /**
   * Over the encrypted connection (Voice Verses 1.19.29): the certificate is Voice Verses' own, so it
   * is checked against the fingerprint shown in Settings → Other apps and devices, every time.
   * @param {{ host: string, port: number, fingerprint: string, key?: string, onEvent?: (e: object) => void, onState?: (s: 'ok' | 'connecting' | 'lost', why?: string) => void }} o
   */
  constructor(o) {
    this.host = o.host || '127.0.0.1';
    // Voice Verses before 1.19.29 used 47100; its secure connection is the next port
    this.port = Number(o.port) === 47100 || !Number(o.port) ? 47101 : Number(o.port);
    this.fingerprint = clean(o.fingerprint);
    this.key = o.key || '';
    this.onEvent = o.onEvent || (() => {});
    this.onState = o.onState || (() => {});
    this.stopped = false;
    this.current = null;
    this.retry = null;
  }

  /**
   * The computer's own certificate, once its fingerprint is checked (nothing else is sent before it).
   * From then on only that exact certificate is trusted, so a key or a code can't reach another computer.
   */
  trusted() {
    if (this.fingerprint.length < 12) return Promise.reject(new VoiceVersesError('Type the fingerprint shown in Voice Verses (Settings → Other apps and devices), so these buttons only talk to your Voice Verses.', 495));
    if (this.ca) return Promise.resolve(this.ca);
    return new Promise((resolve, reject) => {
      const socket = tls.connect({ host: this.host, port: this.port, rejectUnauthorized: false, servername: undefined }, () => {
        const cert = socket.getPeerCertificate(true);
        socket.end();
        if (!cert?.raw || !clean(cert.fingerprint256).startsWith(this.fingerprint)) return reject(new VoiceVersesError('This isn’t your Voice Verses: its fingerprint doesn’t match the one typed in. Check Settings → Other apps and devices.', 495));
        this.ca = `-----BEGIN CERTIFICATE-----\n${cert.raw.toString('base64').match(/.{1,64}/g).join('\n')}\n-----END CERTIFICATE-----\n`;
        resolve(this.ca);
      });
      socket.setTimeout(8000, () => socket.destroy(new Error('timeout')));
      socket.on('error', reject);
    });
  }

  /** An encrypted request, to the checked computer only */
  async open(path, { method = 'GET', body, stream = false } = {}) {
    const ca = await this.trusted();
    return new Promise((resolve, reject) => {
      const data = body ? JSON.stringify(body) : null;
      const req = https.request(
        {
          host: this.host,
          port: this.port,
          path: `/api/v1${path}`,
          method,
          ca,
          rejectUnauthorized: true,
          // The certificate names Voice Verses, not this address: its fingerprint is what counts
          checkServerIdentity: (_host, cert) => (clean(cert.fingerprint256).startsWith(this.fingerprint) ? undefined : new VoiceVersesError('This isn’t your Voice Verses: its fingerprint doesn’t match.', 495)),
          timeout: stream ? 0 : 8000,
          headers: { ...(this.key ? { authorization: `Bearer ${this.key}` } : {}), ...(data ? { 'content-type': 'application/json', 'content-length': Buffer.byteLength(data) } : {}) },
        },
        resolve,
      );
      req.on('timeout', () => req.destroy(new Error('timeout')));
      req.on('error', reject);
      if (stream) this.current = req;
      if (data) req.write(data);
      req.end();
    });
  }

  async request(path, options = {}) {
    let res;
    try {
      res = await this.open(path, options);
    } catch (e) {
      if (e instanceof VoiceVersesError) throw e;
      throw new VoiceVersesError(`Voice Verses didn’t answer at ${this.host}:${this.port}. Is it open, with Other apps and devices switched on?`, 0);
    }
    const text = await new Promise((resolve) => {
      let t = '';
      res.on('data', (c) => (t += c));
      res.on('end', () => resolve(t));
      res.on('error', () => resolve(t));
    });
    let json = null;
    try {
      json = JSON.parse(text);
    } catch {
      // not JSON
    }
    if (res.statusCode >= 400) throw new VoiceVersesError(json?.error?.message || `Voice Verses said ${res.statusCode}`, res.statusCode);
    return json;
  }

  /** Is Voice Verses there? (needs no key) */
  about() {
    return this.request('');
  }

  /** Pairs with the six-digit code shown in Settings → Other apps and devices; keeps and returns the key */
  async pair(code, name = 'Stream Deck') {
    const paired = await this.request('/pair', { method: 'POST', body: { code: String(code).replace(/\D/g, ''), name } });
    this.key = paired.key;
    return paired;
  }

  /** What is on the screens and in Next */
  state() {
    return this.request('/live');
  }

  /** take, clear, logo, advance, back; show and next take { reference } */
  command(name, body) {
    return this.request(`/live/${name}`, { method: 'POST', body });
  }

  /** Follows events (Server-Sent Events), reconnecting by itself */
  follow(types = 'live.*,next.*') {
    this.stopped = false;
    let wait = 1000;
    const connect = async () => {
      if (this.stopped) return;
      this.onState('connecting');
      try {
        const res = await this.open(`/events?types=${encodeURIComponent(types)}`, { stream: true });
        if (res.statusCode === 401) {
          this.onState('lost', 'This button panel is no longer paired (or its key stopped). Pair it again with a new code.');
          return;
        }
        if (res.statusCode !== 200) throw new Error(String(res.statusCode));
        this.onState('ok');
        wait = 1000;
        let buffer = '';
        await new Promise((done) => {
          res.setEncoding('utf8');
          res.on('data', (chunk) => {
            buffer += chunk;
            let cut;
            while ((cut = buffer.indexOf('\n\n')) >= 0) {
              const piece = buffer.slice(0, cut);
              buffer = buffer.slice(cut + 2);
              const data = piece
                .split('\n')
                .filter((l) => l.startsWith('data:'))
                .map((l) => l.slice(5).trimStart())
                .join('\n');
              if (data) {
                try {
                  this.onEvent(JSON.parse(data));
                } catch {
                  // Not an event (a keep-alive): ignore
                }
              }
            }
          });
          res.on('end', done);
          res.on('error', done);
          res.on('close', done);
        });
      } catch (e) {
        if (e instanceof VoiceVersesError) {
          this.onState('lost', e.message);
          return;
        }
      }
      if (this.stopped) return;
      this.onState('lost', 'Lost Voice Verses. Trying again…');
      this.retry = setTimeout(connect, wait);
      wait = Math.min(wait * 2, 30000);
    };
    void connect();
  }

  stop() {
    this.stopped = true;
    clearTimeout(this.retry);
    this.current?.destroy();
  }
}

module.exports = { VoiceVersesClient, VoiceVersesError };
