// Planning Center's pictures and videos (1.19.27, approved mock-up docs/design/planning-center.html):
// Planning Center gives each file a short-lived address (the `open` action's attachment_url), on its
// own file host, which the page can't read from (no CORS). The desktop app downloads it here: https
// only, pictures and videos only, up to 300 MB, reporting how far it has got. The page keeps it on
// this computer, so it shows without the internet (Planning Center removes a plan's files 15 days after it).
import { net } from 'electron';

const MAX_BYTES = 300 * 1024 * 1024;

export async function downloadFile(address, progress) {
  let url;
  try {
    url = new URL(String(address));
  } catch {
    throw new Error('Planning Center sent an address Voice Verses can’t read.');
  }
  const testing = !!process.env.VV_TEST_PCO_BASE && url.origin === new URL(process.env.VV_TEST_PCO_BASE).origin;
  if (url.protocol !== 'https:' && !testing) throw new Error('Voice Verses only downloads files over a secure connection (https).');
  let res;
  try {
    res = await net.fetch(url.toString(), { redirect: 'follow' });
  } catch {
    throw new Error('The file didn’t download. Check the internet connection, then try again.');
  }
  if (!res.ok || !res.body) throw new Error(`Planning Center didn’t send the file (${res.status}).`);
  const type = (res.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
  if (!/^(image|video)\//.test(type)) throw new Error('Only pictures and videos come in from Planning Center.');
  const total = Number(res.headers.get('content-length')) || 0;
  if (total > MAX_BYTES) throw new Error('That file is larger than 300 MB, so it wasn’t downloaded.');
  const reader = res.body.getReader();
  const parts = [];
  let got = 0;
  let last = -1;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    got += value.length;
    if (got > MAX_BYTES) throw new Error('That file is larger than 300 MB, so it wasn’t downloaded.');
    parts.push(value);
    const pct = total ? Math.min(99, Math.floor((got / total) * 100)) : 0;
    if (pct !== last) {
      last = pct;
      progress(pct);
    }
  }
  const bytes = new Uint8Array(got);
  let at = 0;
  for (const p of parts) {
    bytes.set(p, at);
    at += p.length;
  }
  return { type, bytes };
}
