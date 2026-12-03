// A recording as After the service part A leaves it (a 10-minute "service": worship, the sermon on
// Hebrews 6:19 and Romans 5:5 with two points, the altar call), written into a profile's recordings
// folder. Used by tools/e2e/after-the-service-review.cjs and tools/guide/capture-after-service.cjs.
const fs = require('fs');
const path = require('path');

const RATE = 16000;
const SECONDS = 600;
const ID = 'rec-20261206-100000-test';

/** A WAV (a tone, louder in the sermon), its meta and its words */
function seed(profile) {
  const dir = path.join(profile, 'recordings', ID);
  fs.mkdirSync(dir, { recursive: true });
  const samples = Buffer.alloc(SECONDS * RATE * 2);
  for (let i = 0; i < SECONDS * RATE; i++) {
    const t = i / RATE;
    const level = t > 120 && t < 480 ? 0.6 : 0.15;
    samples.writeInt16LE(Math.round(Math.sin(t * 2 * Math.PI * 180) * level * 32767 * (0.6 + 0.4 * Math.sin(t * 0.7))), i * 2);
  }
  const h = Buffer.alloc(44);
  h.write('RIFF', 0); h.writeUInt32LE(36 + samples.length, 4); h.write('WAVE', 8); h.write('fmt ', 12); h.writeUInt32LE(16, 16);
  h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(RATE, 24); h.writeUInt32LE(RATE * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34);
  h.write('data', 36); h.writeUInt32LE(samples.length, 40);
  fs.writeFileSync(path.join(dir, 'audio.wav'), Buffer.concat([h, samples]));
  const startedAt = new Date(Date.now() - 2 * 86_400_000).toISOString();
  fs.writeFileSync(path.join(dir, 'meta.json'), JSON.stringify({ id: ID, startedAt, sampleRate: RATE, service: 'Sunday Celebration', serviceId: 'svc', source: 'desk', seconds: SECONDS, open: false, keep: false, endedAt: startedAt }));
  const lines = [
    { at: 20, end: 24, text: 'Lift your hands and worship the Lord' },
    { at: 125, end: 129, text: 'Turn with me to Hebrews chapter 6 and verse 19' },
    { at: 140, end: 145, text: 'Which hope we have as an anchor of the soul' },
    { at: 200, end: 204, text: 'An anchor does not stop the wind, it holds the boat' },
    { at: 300, end: 305, text: 'And hope maketh not ashamed' },
    { at: 470, end: 474, text: 'Let us pray' },
    { at: 500, end: 505, text: 'Come forward as we sing' },
  ];
  const marks = [
    { at: 0, kind: 'part', title: 'Praise and worship', section: 'Worship' },
    { at: 118, kind: 'part', title: 'Sermon', section: 'The Word' },
    { at: 141, kind: 'verse', title: 'Hebrews 6:19', detail: 'Which hope we have as an anchor of the soul, both sure and stedfast, and which entereth into that within the veil;' },
    { at: 150, kind: 'point', title: 'Point 1', detail: 'Hope holds us' },
    { at: 301, kind: 'verse', title: 'Romans 5:5', detail: 'And hope maketh not ashamed; because the love of God is shed abroad in our hearts by the Holy Ghost which is given unto us.' },
    { at: 310, kind: 'point', title: 'Point 2', detail: 'Hope does not put us to shame' },
    { at: 490, kind: 'part', title: 'Altar call', section: 'Response' },
  ];
  fs.writeFileSync(path.join(dir, 'session.json'), JSON.stringify({ version: 1, service: 'Sunday Celebration', serviceId: 'svc', startedAt, lines, marks }));
  return dir;
}

module.exports = { RATE, SECONDS, ID, seed };
