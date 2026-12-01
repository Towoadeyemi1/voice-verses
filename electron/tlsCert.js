// The local API's own certificate (1.19.29, approved mock-up docs/design/device-control.html):
// made once on this computer and kept, so devices can talk to Voice Verses encrypted. It is
// self-signed: a device trusts it by its fingerprint, shown in Settings and checked once when
// pairing (and then remembered), not by a certificate authority. P-256, valid for 20 years.
// Written with Node's crypto alone (no packages: D27, D34). No Electron imports, so
// tools/checks/api-check.mjs can test it in plain Node.
import crypto from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

// ---- A little DER (just what a certificate needs) ----
const len = (n) => (n < 0x80 ? Buffer.from([n]) : n < 0x100 ? Buffer.from([0x81, n]) : Buffer.from([0x82, n >> 8, n & 0xff]));
const tlv = (tag, ...parts) => {
  const body = Buffer.concat(parts);
  return Buffer.concat([Buffer.from([tag]), len(body.length), body]);
};
const seq = (...p) => tlv(0x30, ...p);
const set = (...p) => tlv(0x31, ...p);
const int = (buf) => tlv(0x02, buf[0] & 0x80 ? Buffer.concat([Buffer.from([0]), buf]) : buf);
const oid = (dotted) => {
  const [a, b, ...rest] = dotted.split('.').map(Number);
  const out = [40 * a + b];
  for (const n of rest) {
    const bytes = [n & 0x7f];
    for (let v = n >> 7; v > 0; v >>= 7) bytes.unshift((v & 0x7f) | 0x80);
    out.push(...bytes);
  }
  return tlv(0x06, Buffer.from(out));
};
const utf8 = (s) => tlv(0x0c, Buffer.from(s, 'utf8'));
const time = (d) => {
  const y = d.getUTCFullYear();
  const p = (n) => String(n).padStart(2, '0');
  const body = `${p(d.getUTCMonth() + 1)}${p(d.getUTCDate())}${p(d.getUTCHours())}${p(d.getUTCMinutes())}${p(d.getUTCSeconds())}Z`;
  return y < 2050 ? tlv(0x17, Buffer.from(`${String(y).slice(2)}${body}`)) : tlv(0x18, Buffer.from(`${y}${body}`));
};
const ECDSA_SHA256 = seq(oid('1.2.840.10045.4.3.2'));
const name = (cn) => seq(set(seq(oid('2.5.4.3'), utf8(cn))));

/** A new self-signed certificate and its private key, as PEM */
export function makeCertificate(commonName = 'Voice Verses', years = 20) {
  const { privateKey, publicKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const now = new Date();
  const until = new Date(now);
  until.setUTCFullYear(now.getUTCFullYear() + years);
  const serial = crypto.randomBytes(16);
  serial[0] &= 0x7f;
  const tbs = seq(
    tlv(0xa0, int(Buffer.from([2]))), // version 3
    int(serial),
    ECDSA_SHA256,
    name(commonName),
    seq(time(new Date(now.getTime() - 86_400_000)), time(until)),
    name(commonName),
    publicKey.export({ type: 'spki', format: 'der' }),
  );
  const signature = crypto.sign('sha256', tbs, privateKey); // DER ECDSA signature
  const der = seq(tbs, ECDSA_SHA256, tlv(0x03, Buffer.from([0]), signature));
  const pem = `-----BEGIN CERTIFICATE-----\n${der.toString('base64').match(/.{1,64}/g).join('\n')}\n-----END CERTIFICATE-----\n`;
  return { cert: pem, key: privateKey.export({ type: 'pkcs8', format: 'pem' }) };
}

/** "4F2A 91C3 7B0E": the first 12 of the certificate's SHA-256 fingerprint, as people read it */
export function shortFingerprint(certPem) {
  const fp = new crypto.X509Certificate(certPem).fingerprint256.replace(/:/g, '');
  return fp.slice(0, 12).match(/.{4}/g).join(' ');
}

/** The full SHA-256 fingerprint ("AB:CD:…"), which devices remember and check every time */
export const fingerprint = (certPem) => new crypto.X509Certificate(certPem).fingerprint256;

/** This computer's certificate: made the first time, then kept (dir is the app's own data folder) */
export async function loadOrMakeCertificate(dir) {
  const certPath = join(dir, 'api-cert.pem');
  const keyPath = join(dir, 'api-key.pem');
  try {
    const [cert, key] = await Promise.all([readFile(certPath, 'utf8'), readFile(keyPath, 'utf8')]);
    new crypto.X509Certificate(cert);
    return { cert, key, fingerprint: fingerprint(cert), short: shortFingerprint(cert) };
  } catch {
    const made = makeCertificate();
    await mkdir(dir, { recursive: true });
    await writeFile(keyPath, made.key, { mode: 0o600 });
    await writeFile(certPath, made.cert, { mode: 0o644 });
    return { ...made, fingerprint: fingerprint(made.cert), short: shortFingerprint(made.cert) };
  }
}
