// Checks what After the service makes from a recording (src/lib/afterService.ts, 1.19.35): where the
// sermon is, the episode's chapters and description, the notes, and the transcript as text and
// subtitles. CI CHECK 20:
//   npx esbuild tools/checks/after-service-check.ts --bundle --platform=node --alias:@=./src --outfile=/tmp/as.cjs && node /tmp/as.cjs
import { chapters, clampTrim, clock, episodeDescription, episodeTitle, fileName, findSermon, howLong, notesText, sermonNotes, transcript } from '@/lib/afterService';
import type { RecordingMark, TranscriptLine } from '@/speech/sermonRecording';

let failed = 0;
const check = (name: string, ok: boolean, detail = '') => {
  console.log(`${ok ? '✓' : '✗'} ${name}${!ok && detail ? `  (${detail})` : ''}`);
  if (!ok) failed++;
};

// A service: worship, the Bible reading, the sermon with two points and two scriptures, the altar call
const lines: TranscriptLine[] = [
  { at: 30, end: 34, text: 'Lift your hands and worship' },
  { at: 600, end: 604, text: 'Our reading this morning is from Romans 5' },
  { at: 905, end: 909, text: 'Turn with me to Hebrews 6 and verse 19' },
  { at: 1000, end: 1004, text: 'Which hope we have as an anchor of the soul' },
  { at: 1500, end: 1504, text: 'And hope maketh not ashamed' },
  { at: 3300, end: 3306, text: 'Let us pray' },
  { at: 3500, end: 3504, text: 'Come forward as we sing' },
];
const marks: RecordingMark[] = [
  { at: 0, kind: 'part', title: 'Praise and worship', section: 'Worship' },
  { at: 40, kind: 'song', title: 'Amazing Grace' },
  { at: 590, kind: 'part', title: 'Bible reading', section: 'The Word' },
  { at: 895, kind: 'part', title: 'Sermon: Hope that holds', section: 'The Word' },
  { at: 1001, kind: 'verse', title: 'Hebrews 6:19', detail: 'Which hope we have as an anchor of the soul, both sure and {stedfast}' },
  { at: 1010, kind: 'point', title: 'Point 1', detail: 'Hope holds us' },
  { at: 1020, kind: 'verse', title: 'Hebrews 6:19', detail: 'again' },
  { at: 1505, kind: 'verse', title: 'Romans 5:5', detail: 'And hope maketh not ashamed' },
  { at: 1510, kind: 'point', title: 'Point 2', detail: 'Hope does not put us to shame' },
  { at: 3400, kind: 'part', title: 'Altar call', section: 'Response' },
];

// Where the sermon is
const trim = findSermon({ lines, marks }, 3600);
check('the sermon is found by its part, not the Bible reading', trim.from >= 895 && trim.from <= 905, JSON.stringify(trim));
check('…from its first words, to the last words before the next part', trim.from === 904 && trim.to === 3308, JSON.stringify(trim));
check('…and says why, in words', trim.why.includes("from “Turn with me to Hebrews 6 and…”") && /“Altar call” began/.test(trim.why), trim.why);
const noParts = findSermon({ lines: lines.slice(2, 5), marks: [] }, 3600);
check('no parts: from the first words heard to the last', noParts.from === 904 && noParts.to === 1506, JSON.stringify(noParts));
check('nothing heard: the whole recording', JSON.stringify(findSermon({ lines: [], marks: [] }, 120)) === JSON.stringify({ from: 0, to: 120, why: 'The whole recording. Drag either end to change it.' }));
check('a sermon part found by its section ("The Word") when no title says so', findSermon({ lines, marks: [{ at: 895, kind: 'part', title: 'Pastor Tunde', section: 'The Word' }, { at: 3400, kind: 'part', title: 'Altar call' }] }, 3600).from === 904);

// Chapters: by the points, from 0:00
const ch = chapters(marks, trim);
check('chapters by the points, starting at 0:00', ch.length === 3 && ch[0].at === 0 && ch[0].title === 'Opening' && ch[1].title === 'Point 1: Hope holds us' && ch[1].at === 106, JSON.stringify(ch));
const byVerse = chapters(marks.filter((m) => m.kind !== 'point'), trim);
check('no points: chapters by the scriptures, each once', byVerse.map((c) => c.title).join('|') === 'Opening|Hebrews 6:19|Romans 5:5', JSON.stringify(byVerse));
check('one chapter is no chapters', chapters([{ at: 1000, kind: 'verse', title: 'John 3:16' }], { from: 1000, to: 2000 }).length === 0);

// Notes
const notes = sermonNotes(marks, trim);
check('the notes hold the points and the scriptures, each once, in order', notes.points.length === 2 && notes.scriptures.map((s) => s.reference).join('|') === 'Hebrews 6:19|Romans 5:5', JSON.stringify(notes));
check('…not the song in worship', !JSON.stringify(notes).includes('Amazing Grace'));
const txt = notesText('Hope that holds', notes);
check('the notes as text read plainly (no {added words} braces)', txt.includes('POINTS\nPoint 1: Hope holds us') && txt.includes('both sure and stedfast') && !txt.includes('{'), txt);
const desc = episodeDescription(notes, ch);
check('the episode description: scriptures, points, chapters', desc.startsWith('Scriptures: Hebrews 6:19, Romans 5:5.') && desc.includes('Chapters\n0:00 Opening\n1:46 Point 1: Hope holds us'), desc);
check('the episode title: the service and its day', /^Sunday Celebration, \w+/.test(episodeTitle({ service: 'Sunday Celebration', startedAt: '2026-12-06T10:00:00Z' })));

// Transcript
const t = { from: 1000, to: 1504 };
check('transcript as text, timed from the start of the sermon', transcript(lines, t, 'txt') === '[0:00] Which hope we have as an anchor of the soul\n[8:20] And hope maketh not ashamed\n', transcript(lines, t, 'txt'));
const srt = transcript(lines, t, 'srt');
check('…as SRT subtitles', srt.startsWith('1\n00:00:00,000 --> 00:00:04,000\nWhich hope') && srt.includes('2\n00:08:20,000 --> 00:08:24,000\nAnd hope'), srt);
const vtt = transcript(lines, t, 'vtt');
check('…as WebVTT subtitles', vtt.startsWith('WEBVTT\n\n00:00:00.000 --> 00:00:04.000\n'), vtt);

// Small things
check('times read as a clock', clock(65) === '1:05' && clock(2472) === '41:12' && clock(3723) === '1:02:03');
check('lengths read in words', howLong(2472) === '41 minutes' && howLong(3900) === '1 hour 5 minutes' && howLong(45) === '45 seconds');
check('file names from the day and the service', fileName({ service: 'Sunday: Celebration', startedAt: new Date(2026, 11, 6, 10).toISOString() }, 'sermon', 'wav') === '2026-12-06 Sunday- Celebration - sermon.wav');
check('a trim stays inside the recording and at least 10 s long', JSON.stringify(clampTrim(-5, 3, 100)) === '{"from":0,"to":10}' && JSON.stringify(clampTrim(95, 90, 100)) === '{"from":90,"to":100}');

console.log(failed ? `\n❌ ${failed} After the service check${failed === 1 ? '' : 's'} failed` : '\n✅ After the service checks passed');
process.exit(failed ? 1 : 0);
