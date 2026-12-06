// Checks sending the episode straight to the church's podcast host (1.19.40, part C2; D52) against a
// stand-in for each of the five hosts (tools/e2e/podcast-hosts-standin.cjs), with no account:
// the key checked and sent only to its own host, the podcasts listed, the whole sound uploaded with
// no key, the title, description and chapters, a draft or published, Podigee's parts for a large file,
// a busy host tried again, and every refusal said in words. Then the places' words in Settings.
// CI CHECK 25:
//   npx esbuild tools/checks/podcast-hosts-check.ts --bundle --platform=node --alias:@=./src --outfile=/tmp/podcast-hosts-check.cjs --log-level=error
//   node /tmp/podcast-hosts-check.cjs
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
// @ts-expect-error a CommonJS stand-in, bundled by esbuild
import standin from '../e2e/podcast-hosts-standin.cjs';

const store = new Map<string, string>();
(globalThis as unknown as { localStorage: unknown }).localStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, String(v)),
  removeItem: (k: string) => void store.delete(k),
};
(globalThis as unknown as { window: unknown }).window = { dispatchEvent: () => true };
(globalThis as unknown as { CustomEvent: unknown }).CustomEvent = class {};

let failed = 0;
const check = (name: string, ok: boolean, detail = '') => {
  console.log(`${ok ? '✓' : '✗'} ${name}${!ok && detail ? `  (${detail})` : ''}`);
  if (!ok) failed++;
};

type Episode = { kind: string; title: string; description: string; artist?: string; published: boolean; audio: Buffer | null; podcast: string; chapters?: { title: string; start_time: number }[]; status?: string; date?: string };
type Req = { kind: string; method: string; path: string; headers: Record<string, string>; size: number };

(async () => {
  const { start, KEYS } = standin;
  const s = await start({ multipartOver: 3 * 1024 * 1024, partSize: 1024 * 1024 });
  process.env.VV_TEST_PODCAST_BASE = s.base;
  const hosts = await import('../../electron/podcastHosts.js');
  const places = await import('../../src/lib/podcastPlaces');

  const dir = mkdtempSync(join(tmpdir(), 'vv-hosts-'));
  const file = join(dir, 'episode.mp3');
  const sound = Buffer.alloc(400_000);
  for (let i = 0; i < sound.length; i++) sound[i] = (i * 31 + 7) % 251;
  writeFileSync(file, sound);
  const big = join(dir, 'long.mp3');
  const bigSound = Buffer.alloc(3 * 1024 * 1024 + 300_000);
  for (let i = 0; i < bigSound.length; i++) bigSound[i] = (i * 17 + 3) % 253;
  writeFileSync(big, bigSound);

  const job = (extra = {}) => ({
    file,
    title: 'Hope that holds',
    description: 'Pastor Daniel on Romans 8.\n\nChapters\n0:00 Welcome\n0:20 Romans 8:28',
    author: 'Grace Chapel',
    chapters: [
      { at: 0, title: 'Welcome' },
      { at: 20, title: 'Romans 8:28' },
    ],
    publish: false,
    ...extra,
  });
  const episodes = s.episodes as Episode[];
  const requests = s.requests as Req[];
  const last = () => episodes[episodes.length - 1];
  const fails = async (p: Promise<unknown>) => {
    try {
      await p;
      return '';
    } catch (e) {
      return e instanceof Error ? e.message : String(e);
    }
  };
  const keyed = (r: Req) => !!(r.headers.authorization || r.headers['x-api-key'] || r.headers.token);

  // Each host's key: checked by listing its podcasts
  const key = { buzzsprout: KEYS.buzzsprout, transistor: KEYS.transistor, podbean: KEYS.podbean.join(':'), podigee: KEYS.podigee, captivate: KEYS.captivate.join(':') } as const;
  const lists: Record<string, { id: string; title: string }[]> = {};
  for (const kind of Object.keys(key) as (keyof typeof key)[]) lists[kind] = await hosts.podcastsFor(kind, key[kind]);
  check('Buzzsprout: the key lists both podcasts', lists.buzzsprout.length === 2 && lists.buzzsprout[0].title === 'Grace Chapel Sermons' && lists.buzzsprout[0].id === '111');
  check('Transistor, Podbean, Podigee and Captivate: the key lists the podcast', ['transistor', 'podbean', 'podigee', 'captivate'].every((k) => lists[k].length === 1 && lists[k][0].title.length > 0), JSON.stringify(lists));

  // Refusals, in words
  check('a wrong Buzzsprout token is said in words', /Buzzsprout didn’t accept the key\. Check it in Settings → Podcast/.test(await fails(hosts.podcastsFor('buzzsprout', 'wrong'))));
  check('a wrong Transistor key is said in words', /Transistor didn’t accept the key/.test(await fails(hosts.podcastsFor('transistor', 'wrong'))));
  check('Podbean refusing with 200 and an error is still a refusal, in words', /Podbean didn’t accept the key/.test(await fails(hosts.podcastsFor('podbean', 'pb-client:wrong'))));
  check('Podbean without both parts asks for both', /Enter both the client ID and the client secret/.test(await fails(hosts.podcastsFor('podbean', 'only-one'))));
  check('a wrong Captivate user ID and key is said in words', /Captivate didn’t accept/.test(await fails(hosts.podcastsFor('captivate', 'cv-user:wrong'))));
  check('no key at all says to connect first', /Connect Podigee first/.test(await fails(hosts.podcastsFor('podigee', ''))));
  check('a host Voice Verses doesn’t send to is refused', /can’t send episodes to that host/.test(await fails(hosts.podcastsFor('spreaker', 'x'))));

  // Buzzsprout: made private, the sound uploaded, chapters, then published
  let seen = requests.length;
  const progress: number[] = [];
  const bz = await hosts.send('buzzsprout', key.buzzsprout, { ...job({ publish: true }), podcastId: '111' }, (f: number) => progress.push(f));
  let ep = last();
  check('Buzzsprout: the episode with its title, description as HTML and the church’s name', ep.kind === 'buzzsprout' && ep.title === 'Hope that holds' && ep.description.startsWith('<p>Pastor Daniel on Romans 8.</p><p>Chapters<br>0:00 Welcome') && ep.artist === 'Grace Chapel' && ep.podcast === '111');
  check('…the whole sound, byte for byte', !!ep.audio && Buffer.compare(ep.audio, sound) === 0);
  check('…its chapters', JSON.stringify(ep.chapters) === JSON.stringify([{ title: 'Welcome', start_time: 0 }, { title: 'Romans 8:28', start_time: 20 }]));
  check('…made private first, published once the sound was in', ep.published && bz.state === 'published');
  check('…progress from the start to the end', progress[0] < 0.1 && progress[progress.length - 1] === 1 && progress.some((f) => f > 0.4 && f < 0.96));
  const bzReqs = requests.slice(seen);
  check('…the key went only to Buzzsprout, never to the file store', bzReqs.filter(keyed).every((r) => r.kind === 'buzzsprout') && bzReqs.some((r) => r.kind === 'store' && !keyed(r) && r.size === sound.length));
  check('…with a User-Agent', bzReqs.filter((r) => r.kind === 'buzzsprout').every((r) => /Voice Verses/.test(r.headers['user-agent'] || '')));
  await hosts.send('buzzsprout', key.buzzsprout, { ...job(), podcastId: '112' });
  check('Buzzsprout as a draft: stays private, to the podcast chosen', !last().published && last().podcast === '112');

  // Transistor: uploaded, made, then published by its own step
  seen = requests.length;
  const tr = await hosts.send('transistor', key.transistor, { ...job({ publish: true }), podcastId: '501' });
  ep = last();
  check('Transistor: the sound, the title and description', ep.kind === 'transistor' && !!ep.audio && Buffer.compare(ep.audio, sound) === 0 && ep.title === 'Hope that holds' && ep.description.includes('Romans 8:28'));
  check('…published, with its page', ep.published && tr.state === 'published' && tr.url === `https://share.transistor.example/s/${tr.id}`);
  check('…the key only to Transistor', requests.slice(seen).filter(keyed).every((r) => r.kind === 'transistor'));
  const trDraft = await hosts.send('transistor', key.transistor, { ...job(), podcastId: '501' });
  check('Transistor as a draft: never published', !last().published && trDraft.state === 'draft');

  // Podbean: a token for the podcast, uploaded, made as a draft or published, chapters
  seen = requests.length;
  const pb = await hosts.send('podbean', key.podbean, { ...job(), podcastId: 'pbA' });
  ep = last();
  check('Podbean: a token for the podcast chosen, the sound, as a draft', ep.kind === 'podbean' && ep.podcast === 'pbA' && !!ep.audio && Buffer.compare(ep.audio, sound) === 0 && !ep.published && pb.state === 'draft');
  check('…its chapters and its page', ep.chapters?.length === 2 && ep.chapters[1].start_time === 20 && pb.url === `https://grace.podbean.example/e/${pb.id}`);
  check('…the client secret only to Podbean', requests.slice(seen).filter((r) => r.headers.authorization).every((r) => r.kind === 'podbean'));
  await hosts.send('podbean', key.podbean, { ...job({ publish: true }), podcastId: 'pbA' });
  check('Podbean published', last().published);

  // Podigee: uploaded whole, or in parts when large; a production started with publish or not
  await hosts.send('podigee', key.podigee, { ...job(), podcastId: '77' });
  ep = last();
  check('Podigee: the sound through a production, kept as a draft', ep.kind === 'podigee' && !!ep.audio && Buffer.compare(ep.audio, sound) === 0 && !ep.published && ep.podcast === '77');
  seen = requests.length;
  const pg = await hosts.send('podigee', key.podigee, { ...job({ publish: true, file: big }), podcastId: '77' });
  ep = last();
  const parts = requests.slice(seen).filter((r) => r.kind === 'store' && r.path.includes('/part/'));
  check('Podigee: a large file goes up in parts and is joined, byte for byte', parts.length === 4 && !!ep.audio && Buffer.compare(ep.audio, bigSound) === 0, `${parts.length} parts`);
  check('…published, with its page', ep.published && pg.url === `https://grace.podigee.example/${pg.id}`);

  // Captivate: signed in, the sound to Captivate as a form, the episode as a draft or published
  await hosts.send('captivate', key.captivate, { ...job(), podcastId: 'show-uuid-1' });
  ep = last();
  check('Captivate: signed in, the sound, a draft', ep.kind === 'captivate' && !!ep.audio && Buffer.compare(ep.audio, sound) === 0 && ep.status === 'Draft' && !ep.published);
  check('…with a time just past, as Captivate asks', /^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/.test(ep.date ?? '') && new Date((ep.date ?? '').replace(' ', 'T')).getTime() < Date.now());
  await hosts.send('captivate', key.captivate, { ...job({ publish: true }), podcastId: 'show-uuid-1' });
  check('Captivate published', last().status === 'Published' && last().published);

  // A busy host is tried again once
  s.busyOnce.add('transistor GET /v1/shows');
  const t0 = Date.now();
  check('a busy host (429) is tried again', (await hosts.podcastsFor('transistor', key.transistor)).length === 1 && Date.now() - t0 >= 900);
  // Mistakes before anything is sent
  check('no podcast chosen: says where to choose it', /Choose which Buzzsprout podcast/.test(await fails(hosts.send('buzzsprout', key.buzzsprout, { ...job(), podcastId: '' }))));
  check('a podcast that isn’t there: said in words', /Buzzsprout couldn’t find that podcast/.test(await fails(hosts.send('buzzsprout', key.buzzsprout, { ...job(), podcastId: '999x' }))));

  // The words: HTML stays simple and safe
  check('the description as simple, safe HTML', hosts.toHtml('A <b>bold</b> & "quoted"\nline\n\n\nNext') === '<p>A &lt;b&gt;bold&lt;/b&gt; &amp; &quot;quoted&quot;<br>line</p><p>Next</p>');

  // Settings: which places are sent straight to, in words
  const place = { id: 'p1', kind: 'buzzsprout' as const, name: '', start: '', end: '', on: true };
  check('Spreaker and Spotify are made ready; the five are sent straight to', !places.isSendHost('spreaker') && !places.isSendHost('spotify') && ['buzzsprout', 'transistor', 'podbean', 'podigee', 'captivate'].every((k) => places.isSendHost(k as never)));
  check('not connected: said, and made ready meanwhile', /Not connected yet: saved, and made ready/.test(places.sendInWords(place, {})) && !places.sendsStraight(place, {}));
  check('connected but no podcast: asks for it', /Choose which podcast on Buzzsprout/.test(places.sendInWords(place, { buzzsprout: true })) && !places.sendsStraight(place, { buzzsprout: true }));
  check('connected with a podcast: sent straight, as a draft or published', places.sendInWords({ ...place, podcastId: '111', podcastTitle: 'Grace Chapel Sermons' }, { buzzsprout: true }) === 'Sent straight to “Grace Chapel Sermons” on Buzzsprout, as a draft to check.' && places.sendsStraight({ ...place, podcastId: '111' }, { buzzsprout: true }));
  check('two-part keys are kept together', places.joinKey([' pb-client ', 'pb-secret']) === 'pb-client:pb-secret');
  localStorage.setItem('podcast-settings', JSON.stringify({ author: 'Grace', places: [{ ...place, podcastId: 111, podcastTitle: 'Grace Chapel Sermons', publish: true }] }));
  const loaded = places.loadPodcast().places[0];
  check('the podcast chosen and draft or published are kept', loaded.podcastId === '111' && loaded.publish === true);
  check('the key is never kept with the places', !/token|secret|bz-token/i.test(localStorage.getItem('podcast-settings') ?? ''));

  // The key, read in the main process, goes nowhere but its host (secrets.js)
  const secretsSource = readFileSync(join(process.cwd(), 'electron/secrets.js'), 'utf8');
  check('the window can’t send requests with a host’s key', /if \(mainOnly\) throw/.test(secretsSource) && /hostKey\(name\)/.test(secretsSource));

  rmSync(dir, { recursive: true, force: true });
  await s.close();
  console.log(failed ? `\n${failed} failed` : '\nAll passed');
  process.exit(failed ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
