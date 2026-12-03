// Checks Write with AI's guards (src/ai/sermonWriter.ts, 1.19.36) without any AI: quotes kept only
// when the preacher said them, a devotional's scripture only when the sermon used it (with the
// sermon's words, never the AI's), what goes to the AI, and the files. CI CHECK 21:
//   npx esbuild tools/checks/sermon-writer-check.ts --bundle --platform=node --alias:@=./src --outfile=/tmp/sw.cjs && node /tmp/sw.cjs
import { devotionalText, keepSaidQuotes, MAX_WORDS, questionsText, readDevotional, readEpisode, sourceText, type SermonSource } from '@/ai/sermonWriter';

let failed = 0;
const check = (name: string, ok: boolean, detail = '') => {
  console.log(`${ok ? '✓' : '✗'} ${name}${!ok && detail ? `  (${detail})` : ''}`);
  if (!ok) failed++;
};

const source: SermonSource = {
  title: 'Hope that holds',
  service: 'Sunday Celebration',
  words: ['Turn with me to Hebrews 6 and verse 19.', 'An anchor does not stop the wind, it holds the boat.', 'Hope is not a feeling; it is held.', 'And hope maketh not ashamed.'],
  scriptures: [
    { reference: 'Hebrews 6:19', text: 'Which hope we have as an anchor of the soul, both sure and {stedfast}' },
    { reference: 'Romans 5:5', text: 'And hope maketh not ashamed' },
  ],
  points: [{ title: 'Point 1', text: 'Hope holds us' }],
};

// What the AI reads
const src = sourceText(source);
check('the AI reads the scriptures, the points and the words, and is told they may be misheard', src.includes('- Hebrews 6:19: Which hope we have as an anchor of the soul, both sure and stedfast') && src.includes('- Point 1: Hope holds us') && /misheard/.test(src) && src.includes('it holds the boat'));
const long = sourceText({ ...source, words: [Array.from({ length: MAX_WORDS + 500 }, () => 'grace').join(' ')] });
check(`at most ${MAX_WORDS} of the sermon's words go`, long.split('grace').length - 1 === MAX_WORDS && long.endsWith('…'));

// Quotes: only what was said
const quotes = keepSaidQuotes(['“An anchor does not stop the wind, it holds the boat.”', 'Hope is not a feeling: it is held', 'Hope always wins in the end, church', 'hope maketh', 'An anchor does not stop the wind it holds the boat'], source.words);
check('a quote the preacher said is kept (curly quotes and punctuation aside)', quotes[0] === 'An anchor does not stop the wind, it holds the boat.' && quotes.includes('Hope is not a feeling: it is held'), JSON.stringify(quotes));
check('a quote the preacher never said is dropped', !quotes.some((q) => /always wins/.test(q)));
check('…as is one too short to be a quote, and the same quote twice', quotes.length === 2, JSON.stringify(quotes));

// The episode
const ep = readEpisode('Here you go: {"summary":"Hope is an anchor for the soul.","quotes":["Hope is not a feeling; it is held.","The Lord told me to buy a boat"],"questions":["What storm are you in?"," ",7]}', source);
check('the episode reply is read even with words around the JSON', ep.summary === 'Hope is an anchor for the soul.' && ep.questions.length === 1 && ep.quotes.length === 1, JSON.stringify(ep));
let threw = false;
try {
  readEpisode('{"quotes":[]}', source);
} catch {
  threw = true;
}
check('no summary: it says so, rather than an empty draft', threw);

// The devotional: scripture only from the sermon, its words from the sermon's Bible
const days = readDevotional(
  JSON.stringify({
    days: [
      { title: 'An anchor in the storm', reference: 'hebrews 6:19', thought: 'An anchor does not stop the wind.', today: 'Name your storm.' },
      { title: 'Not ashamed', reference: 'Romans 5:5', thought: 'Hope is held.', today: 'Thank God.' },
      { title: 'A verse never read', reference: 'John 3:16', thought: 'Something else.', today: 'Pray.' },
      { title: '', reference: '', thought: 'No title', today: '' },
      { title: 'Rest', reference: '', thought: 'Rest in hope.', today: 'Rest.' },
    ],
  }),
  source,
);
check('a day’s scripture is one the sermon used, written as the sermon has it', days[0].reference === 'Hebrews 6:19' && days[1].reference === 'Romans 5:5');
check('…with the words from the Bible the booth showed, never the AI’s', days[0].verse === 'Which hope we have as an anchor of the soul, both sure and stedfast');
check('a scripture the sermon never used is left out of that day', days[2].title === 'A verse never read' && days[2].reference === undefined && days[2].verse === undefined);
check('a day with no title is dropped, and the days are numbered again', days.length === 4 && days.map((d) => d.day).join('') === '1234');
let few = false;
try {
  readDevotional('{"days":[{"title":"One","thought":"x","today":"y"}]}', source);
} catch {
  few = true;
}
check('fewer than 3 days: it says so', few);

// The files
const dev = devotionalText('Hope that holds', days);
check('the devotional as text: each day, its verse, the thought and Today', dev.startsWith('Hope that holds: the week’s devotional\n\nMonday: An anchor in the storm\nWhich hope we have as an anchor of the soul, both sure and stedfast (Hebrews 6:19)\nAn anchor does not stop the wind.\nToday: Name your storm.'), dev);
check('the questions as text, numbered', questionsText('Hope that holds', ['A?', 'B?']) === 'Hope that holds: for small groups\n\n1. A?\n2. B?\n');

console.log(failed ? `\n❌ ${failed} Write with AI check${failed === 1 ? '' : 's'} failed` : '\n✅ Write with AI checks passed');
process.exit(failed ? 1 : 0);
