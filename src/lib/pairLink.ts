/**
 * The booth’s pairing code as a QR code (1.19.32, approved mock-up
 * docs/design/pulpit-connection.html, screens 1 and 2): the booth's address, its full fingerprint and
 * the one-time code, so a preacher's device pairs by scanning, with nothing to type or compare. The
 * fingerprint in it is still checked against the booth's certificate before anything is sent.
 */
export interface PairLink {
  host: string;
  port: number;
  fingerprint: string;
  code: string;
}

const HEX = /^[0-9A-F]{64}$/;
const clean = (fp: string) => fp.toUpperCase().replace(/[^0-9A-F]/g, '');

/** voiceverses://pair?h=192.168.1.20&p=47101&f=<64 hex>&c=253930 */
export function makePairLink({ address, fingerprint, code }: { address: string; fingerprint: string; code: string }): string | null {
  try {
    const url = new URL(address);
    const fp = clean(fingerprint);
    if (!HEX.test(fp) || !/^\d{6}$/.test(code)) return null;
    return `voiceverses://pair?h=${encodeURIComponent(url.hostname)}&p=${url.port || '47101'}&f=${fp}&c=${code}`;
  } catch {
    return null;
  }
}

/** A scanned code, or null when it isn't a Voice Verses booth's */
export function parsePairLink(text: string): PairLink | null {
  const m = /^voiceverses:\/\/pair\?(.+)$/i.exec(text.trim());
  if (!m) return null;
  const q = new URLSearchParams(m[1]);
  const host = q.get('h') ?? '';
  const port = Number(q.get('p'));
  const fingerprint = clean(q.get('f') ?? '');
  const code = q.get('c') ?? '';
  if (!/^[\w.:-]{1,253}$/.test(host) || !Number.isInteger(port) || port < 1 || port > 65535 || !HEX.test(fingerprint) || !/^\d{6}$/.test(code)) return null;
  return { host, port, fingerprint, code };
}
