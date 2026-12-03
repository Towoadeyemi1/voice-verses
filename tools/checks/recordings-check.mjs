// Checks the sermon's recordings (electron/recordings.js, After the service 1.19.34) in plain Node:
// a WAV file written as the sound arrives and closed with its length, a slip shorter than 20 s not
// kept, the words saved beside it, a recording left open by a crash repaired, how loud along its
// length, the sound between two times, ranges for the app's player, 30 days unless kept, and no
// reaching outside the recordings folder. CI CHECK 19:
//   node tools/checks/recordings-check.mjs
import { mkdtempSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as rec from '../../electron/recordings.js';

let failed = 0;
const check = (name, ok, detail = '') => {
  console.log(`${ok ? '✓' : '✗'} ${name}${!ok && detail ? `  (${detail})` : ''}`);
  if (!ok) failed++;
};
const root = mkdtempSync(join(tmpdir(), 'vv-rec-'));
rec.init(root);

const RATE = 32000;
/** n seconds of a tone at `level` (0..1), as 16-bit samples */
const tone = (seconds, level) => {
  const s = new Int16Array(Math.round(seconds * RATE));
  for (let i = 0; i < s.length; i++) s[i] = Math.round(Math.sin((i / RATE) * 2 * Math.PI * 220) * level * 32767);
  return s;
};

// A sermon: 10 s quiet, 20 s loud, 10 s quiet, in half-second pieces as the window sends them
const id = rec.start({ rate: RATE, service: 'Sunday Celebration', serviceId: 'svc1', source: 'desk' });
check('a recording starts with an id the folder knows', /^rec-\d{8}-\d{6}-[a-z0-9]{4}$/.test(id), id);
const parts = [tone(10, 0.02), tone(20, 0.8), tone(10, 0.02)];
for (const p of parts) for (let i = 0; i < p.length; i += RATE / 2) rec.append(id, p.slice(i, i + RATE / 2));
check('while it runs, the list says it is recording', rec.list().find((m) => m.id === id)?.recording === true);
const meta = rec.stop(id);
check('stopped, it is 40 seconds long', Math.abs(meta.seconds - 40) < 0.01, meta?.seconds);
const wav = readFileSync(join(root, id, 'audio.wav'));
check('the file is a WAV: mono, 16-bit, 32 kHz', wav.toString('ascii', 0, 4) === 'RIFF' && wav.toString('ascii', 8, 12) === 'WAVE' && wav.readUInt16LE(22) === 1 && wav.readUInt32LE(24) === RATE && wav.readUInt16LE(34) === 16);
check('its header says how long it is', wav.readUInt32LE(40) === 40 * RATE * 2 && wav.readUInt32LE(4) === 36 + 40 * RATE * 2);

// The words and what went up
rec.saveSession(id, { version: 1, lines: [{ at: 12.5, end: 15, text: 'Turn with me to Hebrews 6' }], marks: [{ at: 11, kind: 'part', title: 'The Word' }] });
const got = rec.get(id);
check('the words are kept beside it', got.session.lines[0].text === 'Turn with me to Hebrews 6' && got.meta.service === 'Sunday Celebration');
check('the list says it has its words', rec.list().find((m) => m.id === id)?.hasSession === true);

// How loud along its length: the loud middle stands out
const pk = rec.peaks(id, 40);
check('how loud: 40 values', pk.length === 40);
check('…quiet at the start and end, loud in the middle', pk[3] < 0.05 && pk[20] > 0.7 && pk[36] < 0.05, pk.join(' '));

// The sound between two times
const c = rec.clip(id, 10, 30);
check('a clip of 20 seconds is 20 seconds of sound', c.readUInt32LE(40) === 20 * RATE * 2 && c.length === 44 + 20 * RATE * 2);
check('…from the right place (loud from its first moment)', Math.abs(c.readInt16LE(44 + 2 * 100)) > 1000 || Math.abs(c.readInt16LE(44 + 2 * 40)) > 1000);
check('a clip past the end stops at the end', rec.clip(id, 35, 999).readUInt32LE(40) === 5 * RATE * 2);

const saved = join(root, 'saved.wav');
const savedSeconds = rec.saveClip(id, 10, 30, saved);
const savedBytes = readFileSync(saved);
check('a copy saved to a file is the same as the clip', savedSeconds === 20 && savedBytes.equals(c));

// Ranges for the app's player
const full = await rec.respond(new Request(`vv-recording://audio/${id}`));
check('the player gets the whole file', full.status === 200 && Number(full.headers.get('content-length')) === wav.length);
const part = await rec.respond(new Request(`vv-recording://audio/${id}`, { headers: { range: 'bytes=44-1043' } }));
const partBytes = Buffer.from(await part.arrayBuffer());
check('…or a range of it, to jump to any time', part.status === 206 && partBytes.length === 1000 && part.headers.get('content-range') === `bytes 44-1043/${wav.length}`);
check('…and nothing outside the recordings', (await rec.respond(new Request('vv-recording://audio/..%2F..%2Fetc'))).status === 404);
let refused = false;
try {
  rec.get('../../secrets');
} catch {
  refused = true;
}
check('a name that reaches outside the folder is refused', refused);

// A slip: under 20 seconds is not kept
const short = rec.start({ rate: RATE });
rec.append(short, tone(5, 0.5));
check('a recording under 20 seconds is not kept', rec.stop(short) === null && !existsSync(join(root, short)));

// A crash: never stopped. Its header is fixed the next time the list is read
const crashed = rec.start({ rate: RATE, service: 'Evening' });
rec.append(crashed, tone(25, 0.3));
rec._test.open.delete(crashed); // as if the app had died
const repaired = rec.list().find((m) => m.id === crashed);
const fixed = readFileSync(join(root, crashed, 'audio.wav'));
check('a recording left open by a crash is repaired', repaired?.repaired === true && Math.abs(repaired.seconds - 25) < 0.01 && fixed.readUInt32LE(40) === 25 * RATE * 2, JSON.stringify(repaired));

// 30 days, unless kept
const old = rec.start({ rate: RATE });
rec.append(old, tone(21, 0.1));
rec.stop(old);
const oldMeta = JSON.parse(readFileSync(join(root, old, 'meta.json'), 'utf8'));
writeFileSync(join(root, old, 'meta.json'), JSON.stringify({ ...oldMeta, startedAt: new Date(Date.now() - 31 * 86_400_000).toISOString() }));
rec.keep(crashed, true);
const crashedMeta = JSON.parse(readFileSync(join(root, crashed, 'meta.json'), 'utf8'));
writeFileSync(join(root, crashed, 'meta.json'), JSON.stringify({ ...crashedMeta, startedAt: new Date(Date.now() - 40 * 86_400_000).toISOString() }));
rec._test.removeOld();
check('older than 30 days, it goes', !existsSync(join(root, old)));
check('…unless it was kept on purpose', existsSync(join(root, crashed)));
const all = rec.list();
check('newest first', all.length >= 2 && all.every((m, i) => i === 0 || all[i - 1].startedAt >= m.startedAt), all.map((m) => m.startedAt).join(' '));
rec.remove(id);
check('removed, it is gone', !existsSync(join(root, id)) && !rec.list().some((m) => m.id === id));
check('a strange sound rate is refused', (() => { try { rec.start({ rate: 5 }); return false; } catch { return true; } })());

console.log(failed ? `\n❌ ${failed} recording check${failed === 1 ? '' : 's'} failed` : '\n✅ Recording checks passed');
process.exit(failed ? 1 : 0);
