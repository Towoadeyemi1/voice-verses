// Free translations added in one click (1.19.24, approved mock-up docs/design/bible-page.html): the
// desktop app downloads them from eBible.org (it sends no headers that let the page do it), only the
// ones in src/lib/freeBibles.ts and only from eBible.org, reporting how far it has got. The page then
// reads the file and checks every book is there before keeping it.
import { net } from 'electron';

export const ALLOWED = new Set(['engbsb', 'engylt', 'enggnv', 'eng-webbe', 'engDRA', 'eng-rv']);
const MAX_BYTES = 20 * 1024 * 1024;

export async function download(id, progress) {
  if (!ALLOWED.has(id)) throw new Error('Voice Verses only adds the free translations it lists.');
  let res;
  try {
    // Electron's own network (it follows the computer's proxy settings). Tests point it at a stand-in.
    const base = process.env.VV_TEST_EBIBLE_BASE || 'https://ebible.org/Scriptures';
    res = await net.fetch(`${base}/${id}_usfm.zip`, { redirect: 'follow' });
  } catch {
    throw new Error('eBible.org didn’t answer. Check the internet connection, then try again.');
  }
  if (!res.ok || !res.body) throw new Error(`eBible.org didn’t send it (${res.status}). Try again later.`);
  const total = Number(res.headers.get('content-length')) || 0;
  const reader = res.body.getReader();
  const parts = [];
  let got = 0;
  let last = -1;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    got += value.length;
    if (got > MAX_BYTES) throw new Error('That file is larger than a Bible should be, so it wasn’t kept.');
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
  return bytes;
}

