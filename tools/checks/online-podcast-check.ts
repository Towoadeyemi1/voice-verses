/**
 * Checks our podcast without the database (D61): the feed podcast apps read (RSS 2.0 with Apple's
 * tags; every word kept safe; each episode's file, size, lasting id, date and length), the words on
 * Settings → Podcast (listed since, each episode's line, the cover made square at 1400 to 3000
 * pixels), the place in Send the episode, and that the migration lets podcast apps only read the
 * feed. Who may read and write what is checked in the database (CHECK 26). CI CHECK 35:
 *   npx esbuild tools/checks/online-podcast-check.ts --bundle --platform=node --alias:@=./src --outfile=/tmp/online-podcast-check.cjs && node /tmp/online-podcast-check.cjs
 */
import { readFileSync } from 'fs';
import { feedDuration, feedXml, publicFile, rssDate, xmlText, type Feed } from '../../supabase/functions/_shared/handlers';
import { coverSquare, coverTooSmall, episodeLine, episodePath, firstTitle, isEmail, keptLine, lengthWords, listedFrom, listedLine, LISTEN_ORDER, LISTEN_PLACES } from '@/lib/online/podcastWords';
import { episodesNeeded, isHost, ourPlace, placeName, type PodcastPlace } from '@/lib/podcastPlaces';

let failed = 0;
const check = (name: string, ok: boolean, detail = '') => {
  console.log(`${ok ? '✓' : '✗'} ${name}${!ok && detail ? `  (${detail})` : ''}`);
  if (!ok) failed++;
};

// ---- The feed
const feed: Feed = {
  title: 'Grace & Truth Sermons',
  author: 'Grace Chapel',
  description: 'Sunday sermons <with> "quotes".',
  language: 'en-GB',
  category: 'Religion & Spirituality',
  subcategory: 'Christianity',
  ownerEmail: 'office@grace.example',
  coverPath: 'c1/podcast/cover-1.jpg',
  updatedAt: '2026-12-06T13:00:00Z',
  pageCode: 'abc123',
  episodes: [
    {
      guid: '0b6c1c2e-0000-4000-8000-000000000001',
      title: 'Hope that holds',
      description: 'Hope holds us.\n\nChapters\n0:00 Welcome\n1:30 Hope holds us',
      audioPath: 'c1/podcast/rec 1.mp3',
      bytes: 19800000,
      seconds: 2472,
      publishedAt: '2026-12-06T12:30:05Z',
      preachedAt: '2026-12-06T10:00:00Z',
    },
    {
      guid: '0b6c1c2e-0000-4000-8000-000000000002',
      title: 'A long one',
      description: '',
      audioPath: 'c1/podcast/rec-2.mp3',
      bytes: 40000000,
      seconds: 3725,
      publishedAt: '2026-11-29T12:00:00Z',
      preachedAt: '2026-11-29T10:00:00Z',
    },
  ],
};
const xml = feedXml(feed, { projectUrl: 'https://proj.supabase.co/', siteUrl: 'https://vv.example/voice-verses', self: 'https://proj.supabase.co/functions/v1/feed?p=abcdefabcdef1234' });
check(
  'an RSS 2.0 feed with Apple’s tags',
  xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:itunes="http://www.itunes.com/dtds/podcast-1.0.dtd"') && xml.trimEnd().endsWith('</rss>'),
);
check('the title kept safe', xml.includes('<title>Grace &amp; Truth Sermons</title>') && !/<title>[^<]*&(?!amp;|lt;|gt;|quot;)/.test(xml));
check('the description kept safe', xml.includes('<description>Sunday sermons &lt;with&gt; &quot;quotes&quot;.</description>'));
check('its category: Religion & Spirituality › Christianity', xml.includes('<itunes:category text="Religion &amp; Spirituality"><itunes:category text="Christianity"/></itunes:category>'));
check('the owner’s email, for the apps to send a code to', xml.includes('<itunes:owner><itunes:name>Grace Chapel</itunes:name><itunes:email>office@grace.example</itunes:email></itunes:owner>'));
check('its cover from the public bucket', xml.includes('<itunes:image href="https://proj.supabase.co/storage/v1/object/public/sermons/c1/podcast/cover-1.jpg"/>'));
check('its link: the church’s page when open', xml.includes('<link>https://vv.example/voice-verses/#/c/abc123</link>'));
check('its own address', xml.includes('<atom:link href="https://proj.supabase.co/functions/v1/feed?p=abcdefabcdef1234" rel="self" type="application/rss+xml"/>'));
check('in its language, clean', xml.includes('<language>en-GB</language>') && xml.includes('<itunes:explicit>false</itunes:explicit>'));
check('each episode', (xml.match(/<item>/g) ?? []).length === 2 && (xml.match(/<\/item>/g) ?? []).length === 2);
check('its sound, its size and type', xml.includes('<enclosure url="https://proj.supabase.co/storage/v1/object/public/sermons/c1/podcast/rec%201.mp3" length="19800000" type="audio/mpeg"/>'));
check('its lasting id, so it is never there twice', xml.includes('<guid isPermaLink="false">0b6c1c2e-0000-4000-8000-000000000001</guid>'));
check('when it was published', xml.includes('<pubDate>Sun, 06 Dec 2026 12:30:05 GMT</pubDate>'));
check('how long it is', xml.includes('<itunes:duration>41:12</itunes:duration>') && xml.includes('<itunes:duration>1:02:05</itunes:duration>'));
check('the chapters in its words, as paragraphs', xml.includes('<content:encoded>&lt;p&gt;Hope holds us.&lt;/p&gt;&lt;p&gt;Chapters&lt;br/&gt;0:00 Welcome'));
check('an episode without words gets its title', /<item>\n<title>A long one<\/title>\n<description>A long one<\/description>/.test(xml));
const bare = feedXml(
  { ...feed, coverPath: null, ownerEmail: null, pageCode: null, subcategory: null, updatedAt: null, episodes: [] },
  { projectUrl: 'https://p.example', siteUrl: 'https://vv.example/', self: 'https://p.example/functions/v1/feed?p=x' },
);
check(
  'no cover, email or page: left out, never empty',
  !bare.includes('itunes:image') && !bare.includes('itunes:owner') && bare.includes('<link>https://vv.example/</link>') && bare.includes('<itunes:category text="Religion &amp; Spirituality"/>'),
);
const tags = xml.match(/<\/?[a-z:]+[^>]*>/g) ?? [];
const stack: string[] = [];
let balanced = true;
for (const t of tags) {
  if (t.startsWith('<?') || t.endsWith('/>')) continue;
  const name = t.replace(/^<\/?([a-z:]+).*$/s, '$1');
  if (t.startsWith('</')) balanced = balanced && stack.pop() === name;
  else stack.push(name);
}
check('every tag closed in order', balanced && stack.length === 0, stack.join(','));
check('characters XML forbids are dropped', xmlText('a\u0000b\u0007c & d') === 'abc &amp; d');
check('dates as feeds write them', rssDate('2027-01-03T09:05:00Z') === 'Sun, 03 Jan 2027 09:05:00 GMT');
check('lengths', feedDuration(59) === '0:59' && feedDuration(3600) === '1:00:00' && feedDuration(2472.4) === '41:12');
check('a file’s address kept safe', publicFile('https://p.example/', 'c/podcast/a#b?.mp3') === 'https://p.example/storage/v1/object/public/sermons/c/podcast/a%23b%3F.mp3');

// ---- Where people listen
check('the four apps, in the approved order', LISTEN_ORDER.map((k) => LISTEN_PLACES[k].name).join(', ') === 'Apple Podcasts, Spotify, YouTube Music, Amazon Music');
check(
  'each with its steps and an https page',
  LISTEN_ORDER.every((k) => LISTEN_PLACES[k].steps.length >= 3 && /^https:\/\/[a-z.]+\/$/.test(LISTEN_PLACES[k].url)),
);
check('the steps say where the code goes', LISTEN_ORDER.filter((k) => LISTEN_PLACES[k].steps.some((s) => s.includes('the podcast’s address'))).length === 4);
check(
  'only well-made marks are kept',
  JSON.stringify(listedFrom({ apple: { at: '2026-11-02' }, spotify: { at: 'soon' }, youtube: { at: '2026-11-03', url: 'javascript:x' }, other: { at: '2026-11-02' } })) ===
    '{"apple":{"at":"2026-11-02"},"youtube":{"at":"2026-11-03"}}',
);
check('listed since, this year', listedLine('2026-11-02', new Date(2026, 11, 7)) === 'Listed since 2 November', listedLine('2026-11-02', new Date(2026, 11, 7)));
check('…and another year', listedLine('2025-11-02', new Date(2026, 11, 7)) === 'Listed since 2 November 2025');

// ---- The latest episodes and the podcast's line
check(
  'an episode’s line',
  episodeLine({ preachedAt: new Date(2026, 11, 6, 11).toISOString(), seconds: 2472 }) === 'Sun 6 Dec · 41 min',
  episodeLine({ preachedAt: new Date(2026, 11, 6, 11).toISOString(), seconds: 2472 }),
);
check('lengths in words', lengthWords(20) === '1 min' && lengthWords(3720) === '1 h 2 min' && lengthWords(3600) === '1 h');
check('kept for you, with the count', keptLine(48) === 'Kept for you by Voice Verses Online · 48 sermons' && keptLine(1).endsWith('1 sermon') && keptLine(0).endsWith('no sermons yet'));
check('the first title', firstTitle('Grace Chapel') === 'Grace Chapel Sermons' && firstTitle(' ') === 'Our church Sermons');
check('an email or not', isEmail('office@grace.example') && !isEmail('office@grace') && !isEmail('a b@c.d') && !isEmail(''));

// ---- The cover
const wide = coverSquare(4000, 2000);
check('a wide picture: its middle square, made 2000', wide.sx === 1000 && wide.sy === 0 && wide.side === 2000 && wide.size === 2000);
check('a small one enlarged to 1400', coverSquare(900, 1200).size === 1400 && coverSquare(900, 1200).sy === 150);
check('a large one made 3000', coverSquare(6000, 6000).size === 3000);
check('too small to look sharp', coverTooSmall(600, 2000) && !coverTooSmall(700, 700));
check('the episode’s file in the church’s folder', episodePath('c1', 'rec 1/../x') === 'c1/podcast/rec-1----x.mp3');

// ---- The place in Send the episode
const ours = ourPlace();
check('our podcast: a place of its own, published at once', ours.kind === 'ours' && ours.publish === true && ours.on && placeName(ours) === 'Our podcast');
check('not a host to make ready by hand', !isHost('ours') && !isHost('computer') && isHost('spotify'));
const places: PodcastPlace[] = [
  { id: 'computer', kind: 'computer', name: '', start: 'w', end: '', on: true },
  { ...ours, start: 'w' },
];
check('one episode made for both when the welcome is the same', episodesNeeded(places, false).length === 1);

// ---- The migration
const sql = readFileSync('supabase/migrations/20261214000000_online_podcast.sql', 'utf8');
check('the tables are closed to anyone signed out', /revoke all on public\.podcasts, public\.episodes from anon, authenticated;/.test(sql));
check('the feed function is taken from anon before being given back', /revoke execute on function public\.podcast_feed\(text\) from public, anon;/.test(sql));
check('only the feed is given to anon', (sql.match(/to anon/g) ?? []).length === 1 && /grant execute on function public\.podcast_feed\(text\) to anon, authenticated;/.test(sql));
check('the feed shows only published episodes', /e\.state = 'published'/.test(sql.slice(sql.indexOf('create function public.podcast_feed'))));
check('the sound and cover only in the church’s own folder', /starts_with\(audio_path, church_id/.test(sql) && /starts_with\(cover_path, church_id/.test(sql));
check('an episode keeps its lasting id when sent again', /new\.guid := old\.guid/.test(sql));
const fn = readFileSync('supabase/functions/feed/index.ts', 'utf8');
check('the feed reads with the public key, never the service key', /serviceKey: ''/.test(fn) && !/SERVICE_ROLE/.test(fn));
check('deployed without the sign-in check', /--no-verify-jwt/.test(fn) && /functions\/feed[^\n]*--no-verify-jwt|feed --no-verify-jwt/.test(readFileSync('supabase/README.md', 'utf8')));

console.log(failed ? `\n${failed} failed` : '\nAll our podcast checks pass');
process.exit(failed ? 1 : 0);
