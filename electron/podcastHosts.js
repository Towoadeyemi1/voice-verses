// Sending the episode straight to the church's podcast host (After the service, part C2, 1.19.40;
// approved mock-up docs/design/where-sermons-go.html, screens 1 and 3; D52). Five hosts let another
// app send them episodes with a key the church copies from its own account: Buzzsprout, Transistor,
// Podbean, Podigee and Captivate. Each gets the finished MP3, its title, its description with the
// chapters, and goes up as a draft to check or published. (Spreaker only takes episodes from apps it
// has registered, signed in through the browser, and Spotify for Creators from none: those are made
// ready for the operator to put up, as before.)
//
// Keys are read in the main process (secrets.js) and passed in here; each is sent only to its own
// host's API (asserted on every request). The sound itself goes to the short-lived upload address
// the host gives (its file store), with no key. No account is needed to test: VV_TEST_PODCAST_BASE
// points every host at a stand-in, each under its own path (tools/e2e/podcast-hosts.cjs,
// tools/checks/podcast-hosts-check.mjs).
import { createReadStream, statSync } from 'node:fs';
import http from 'node:http';
import https from 'node:https';

export const HOST_NAMES = { buzzsprout: 'Buzzsprout', transistor: 'Transistor', podbean: 'Podbean', podigee: 'Podigee', captivate: 'Captivate' };
const REAL_BASES = {
  buzzsprout: 'https://www.buzzsprout.com/api',
  transistor: 'https://api.transistor.fm/v1',
  podbean: 'https://api.podbean.com/v1',
  podigee: 'https://app.podigee.com/api/v1',
  captivate: 'https://api.captivate.fm',
};

let userAgent = 'Voice Verses';
export function configure(options = {}) {
  if (options.userAgent) userAgent = String(options.userAgent);
}

/** The host's API, or the stand-in's path for it when testing */
export function baseOf(kind) {
  if (!REAL_BASES[kind]) throw new Error('Voice Verses can’t send episodes to that host');
  const test = process.env.VV_TEST_PODCAST_BASE;
  return test ? `${test.replace(/\/$/, '')}/${kind}${new URL(REAL_BASES[kind]).pathname.replace(/\/$/, '')}` : REAL_BASES[kind];
}

export const isHost = (kind) => Object.hasOwn(HOST_NAMES, kind);

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** A problem in words the operator can act on */
class HostProblem extends Error {}
const say = (message) => new HostProblem(message);

function messageIn(body) {
  if (!body || typeof body !== 'object') return '';
  const e = body.error;
  const parts = [
    typeof e === 'string' ? body.error_description || e : e?.message,
    body.message,
    Array.isArray(body.errors) ? body.errors.map((x) => (typeof x === 'string' ? x : x?.detail || x?.title || x?.message)).filter(Boolean).join('; ') : '',
    body.response?.error?.messages?.join?.('; '),
  ];
  return String(parts.find((p) => p && String(p).trim()) ?? '').slice(0, 200);
}

function problemFor(kind, status, body) {
  const name = HOST_NAMES[kind];
  if (status === 401 || status === 403) return say(`${name} didn’t accept the key. Check it in Settings → Podcast, then send again.`);
  if (status === 402) return say(`${name} says the account’s plan has run out for this (for example its upload minutes). Check the account at ${name}.`);
  if (status === 404) return say(`${name} couldn’t find that podcast. Choose it again in Settings → Podcast.`);
  if (status === 429) return say(`${name} is busy. Send again in a minute.`);
  if (status >= 500) return say(`${name} had a problem of its own (${status}). Send again in a few minutes.`);
  const said = messageIn(body);
  return say(said ? `${name} said: ${said}` : `${name} didn’t take it (${status}).`);
}

/**
 * A request to a host's own API. The key, if any, is added by `auth` and goes nowhere else: the
 * address must be on the host's API. Retries once when the host asks to slow down.
 */
async function api(kind, path, { method = 'GET', auth = {}, json, form, multipart, query } = {}) {
  const base = baseOf(kind);
  const url = new URL(base + path);
  if (url.origin !== new URL(base).origin || !url.pathname.startsWith(new URL(base).pathname)) throw new Error('That address isn’t on the host’s API');
  for (const [k, v] of Object.entries(query ?? {})) if (v !== undefined) url.searchParams.set(k, String(v));
  const headers = { accept: 'application/json', 'user-agent': userAgent, ...auth };
  let body;
  if (json !== undefined) {
    headers['content-type'] = 'application/json';
    body = JSON.stringify(json);
  } else if (form) {
    headers['content-type'] = 'application/x-www-form-urlencoded';
    body = new URLSearchParams(Object.entries(form).filter(([, v]) => v !== undefined && v !== null).map(([k, v]) => [k, String(v)])).toString();
  } else if (multipart) {
    body = new FormData();
    for (const [k, v] of Object.entries(multipart)) if (v !== undefined && v !== null) body.append(k, String(v));
  }
  for (let attempt = 0; ; attempt++) {
    let res;
    try {
      res = await fetch(url, { method, headers, body });
    } catch {
      throw say(`${HOST_NAMES[kind]} couldn’t be reached. Check the internet connection, then send again.`);
    }
    const text = await res.text();
    let data = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = null;
    }
    if (res.status === 429 && attempt === 0) {
      await wait(Math.min(15, Number(res.headers.get('retry-after')) || 10) * 1000);
      continue;
    }
    if (!res.ok) throw problemFor(kind, res.status, data);
    // Podbean answers some refusals with 200 and an error
    if (data && typeof data === 'object' && typeof data.error === 'string') throw problemFor(kind, /invalid_(client|token|grant)|unauthori[sz]ed/i.test(data.error) ? 401 : 400, data);
    return data ?? {};
  }
}

/**
 * Sends a file (or part of it) to an upload address, with its length, reporting how far it has got.
 * `before` and `after` wrap it (a multipart form). No key is sent: the address carries its own permission.
 */
export function upload({ url, method = 'PUT', headers = {}, file, start = 0, end, before = '', after = '' }, onProgress = () => {}) {
  const size = statSync(file).size;
  const last = end ?? size - 1;
  const head = Buffer.from(before);
  const tail = Buffer.from(after);
  const total = head.length + (last - start + 1) + tail.length;
  const target = new URL(url);
  const testing = !!process.env.VV_TEST_PODCAST_BASE && target.origin === new URL(process.env.VV_TEST_PODCAST_BASE).origin;
  if (target.protocol !== 'https:' && !testing) return Promise.reject(say('The host gave an upload address that isn’t secure (https), so nothing was sent.'));
  const lib = target.protocol === 'https:' ? https : http;
  return new Promise((resolve, reject) => {
    const req = lib.request(target, { method, headers: { 'user-agent': userAgent, ...headers, 'content-length': total } }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => {
        const text = Buffer.concat(chunks).toString('utf8');
        if (res.statusCode >= 200 && res.statusCode < 300) resolve({ status: res.statusCode, etag: res.headers.etag ?? '', text });
        else reject(say(`The sound didn’t upload (${res.statusCode}). Send again.`));
      });
    });
    req.on('error', () => reject(say('The sound stopped uploading. Check the internet connection, then send again.')));
    req.write(head);
    let sent = 0;
    const stream = createReadStream(file, { start, end: last, highWaterMark: 256 * 1024 });
    stream.on('data', (chunk) => {
      sent += chunk.length;
      onProgress(sent / (last - start + 1));
      if (!req.write(chunk)) {
        stream.pause();
        req.once('drain', () => stream.resume());
      }
    });
    stream.on('error', () => {
      req.destroy();
      reject(say('The episode file couldn’t be read. Make it again, then send.'));
    });
    stream.on('end', () => req.end(tail));
  });
}

// ---------------------------------------------------------------- words

const escapeHtml = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** The description as simple HTML (paragraphs and line breaks only; hosts refuse anything fancier) */
export function toHtml(text) {
  return String(text ?? '')
    .trim()
    .split(/\n{2,}/)
    .filter((p) => p.trim())
    .map((p) => `<p>${escapeHtml(p.trim()).replace(/\n/g, '<br>')}</p>`)
    .join('');
}

const pad = (n) => String(n).padStart(2, '0');
/** A local time as "YYYY-MM-DD HH:mm:ss" */
export const localStamp = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;

const pairOf = (key, what) => {
  const at = String(key ?? '').indexOf(':');
  if (at < 1) throw say(`Enter both the ${what}.`);
  return [key.slice(0, at).trim(), key.slice(at + 1).trim()];
};

const cleanList = (list) =>
  (Array.isArray(list) ? list : list ? [list] : [])
    .map((p) => ({ id: String(p.id ?? ''), title: String(p.title ?? '').trim() || 'Untitled podcast' }))
    .filter((p) => p.id);

// ---------------------------------------------------------------- the hosts

const buzzsprout = {
  auth: (key) => ({ authorization: `Token token=${key}` }),
  async podcasts(key) {
    return cleanList(await api('buzzsprout', '/podcasts.json', { auth: this.auth(key) }));
  },
  async send(key, job, progress) {
    const auth = this.auth(key);
    const pid = encodeURIComponent(job.podcastId);
    // Made private first, so nobody hears an episode with no sound; published once the sound is in
    const episode = await api('buzzsprout', `/${pid}/episodes.json`, { method: 'POST', auth, json: { title: job.title, description: toHtml(job.description), artist: job.author || undefined, private: true } });
    const id = encodeURIComponent(episode.id);
    const started = await api('buzzsprout', `/${pid}/episodes/${id}/uploads`, { method: 'POST', auth, json: { filename: job.filename, byte_size: job.size, type: 'audio/mpeg' } });
    const up = started.upload ?? started;
    await upload({ url: up.upload_url, file: job.file }, progress);
    await api('buzzsprout', `/${pid}/episodes/${id}/uploads/${encodeURIComponent(up.id)}/complete`, { method: 'POST', auth });
    if (job.chapters.length > 1) {
      await api('buzzsprout', `/${pid}/episodes/${id}/chapters`, { method: 'PUT', auth, json: { chapters: job.chapters.map((c) => ({ title: c.title, start_time: Math.round(c.at) })) } }).catch(() => {});
    }
    if (job.publish) await api('buzzsprout', `/${pid}/episodes/${id}.json`, { method: 'PATCH', auth, json: { private: false, published_at: new Date().toISOString() } });
    return { id: String(episode.id), state: job.publish ? 'published' : 'draft' };
  },
};

const transistor = {
  auth: (key) => ({ 'x-api-key': key }),
  async podcasts(key) {
    const r = await api('transistor', '/shows', { auth: this.auth(key), query: { 'pagination[per]': 50 } });
    return cleanList((r.data ?? []).map((s) => ({ id: s.id, title: s.attributes?.title })));
  },
  async send(key, job, progress) {
    const auth = this.auth(key);
    const a = await api('transistor', '/episodes/authorize_upload', { auth, query: { filename: job.filename } });
    const up = a.data?.attributes ?? a;
    await upload({ url: up.upload_url, file: job.file, headers: { 'content-type': up.content_type || 'audio/mpeg' } }, progress);
    // Every new episode starts as a draft; published by its own step
    const made = await api('transistor', '/episodes', {
      method: 'POST',
      auth,
      form: { 'episode[show_id]': job.podcastId, 'episode[title]': job.title, 'episode[description]': toHtml(job.description), 'episode[author]': job.author || undefined, 'episode[audio_url]': up.audio_url, 'episode[type]': 'full' },
    });
    const id = String(made.data?.id ?? '');
    let url = made.data?.attributes?.share_url;
    if (job.publish) {
      const done = await api('transistor', `/episodes/${encodeURIComponent(id)}/publish`, { method: 'PATCH', auth, form: { 'episode[status]': 'published' } });
      url = done.data?.attributes?.share_url ?? url;
    }
    return { id, url, state: job.publish ? 'published' : 'draft' };
  },
};

const podbean = {
  basic: (key) => ({ authorization: `Basic ${Buffer.from(pairOf(key, 'client ID and the client secret').join(':')).toString('base64')}` }),
  async token(key, podcastId) {
    const r = await api('podbean', '/oauth/token', { method: 'POST', auth: this.basic(key), form: { grant_type: 'client_credentials', podcast_id: podcastId || undefined } });
    if (!r.access_token) throw say('Podbean didn’t accept the client ID and secret. Check them in Settings → Podcast.');
    return r.access_token;
  },
  async podcasts(key) {
    try {
      const r = await api('podbean', '/oauth/multiplePodcastsToken', { method: 'POST', auth: this.basic(key), form: { grant_type: 'client_credentials' } });
      if (Array.isArray(r.podcasts) && r.podcasts.length) return cleanList(r.podcasts.map((p) => ({ id: p.podcast_id, title: p.title })));
    } catch (e) {
      if (e instanceof HostProblem && /key|client/i.test(e.message)) throw e;
    }
    // An account with one podcast: the token's own
    const token = await this.token(key);
    const r = await api('podbean', '/podcast', { query: { access_token: token } });
    return cleanList(r.podcast ? [{ id: r.podcast.id, title: r.podcast.title }] : []);
  },
  async send(key, job, progress) {
    const token = await this.token(key, job.podcastId);
    const a = await api('podbean', '/files/uploadAuthorize', { query: { access_token: token, filename: job.filename, filesize: job.size, content_type: 'audio/mpeg' } });
    await upload({ url: a.presigned_url, file: job.file, headers: { 'content-type': 'audio/mpeg' } }, progress);
    const r = await api('podbean', '/episodes', { method: 'POST', form: { access_token: token, title: job.title, content: toHtml(job.description), status: job.publish ? 'publish' : 'draft', media_key: a.file_key } });
    const episode = r.episode ?? {};
    if (job.chapters.length > 1 && episode.id) {
      const form = { access_token: token };
      job.chapters.forEach((c, i) => {
        form[`chapters[${i}][title]`] = c.title;
        form[`chapters[${i}][start_time]`] = Math.round(c.at);
      });
      await api('podbean', `/episodes/${encodeURIComponent(episode.id)}/saveChapters`, { method: 'POST', form }).catch(() => {});
    }
    return { id: String(episode.id ?? ''), url: episode.permalink_url, state: job.publish ? 'published' : 'draft' };
  },
};

const podigee = {
  auth: (key) => ({ token: key }),
  async podcasts(key) {
    return cleanList(await api('podigee', '/podcasts', { auth: this.auth(key) }));
  },
  async send(key, job, progress) {
    const auth = this.auth(key);
    const up = await api('podigee', '/uploads', { method: 'POST', auth, query: { filename: job.filename, filesize: job.size } });
    if (!up.multipart_upload) {
      await upload({ url: up.upload_url, file: job.file, headers: { 'content-type': up.content_type || 'audio/mpeg' } }, progress);
    } else {
      // Larger files (over 30 MB) go up in parts, then the parts are joined
      const size = Number(up.part_size) || 10 * 1024 * 1024;
      const count = Math.ceil(job.size / size);
      const etags = [];
      for (let i = 0; i < count; i++) {
        let url = up.upload_part_urls?.[i];
        if (!url) {
          const r = await api('podigee', '/uploads/part_url', { method: 'POST', auth, query: { upload_key: up.upload_key, multipart_upload_id: up.multipart_upload_id, part_number: i + 1 } });
          url = r.upload_part_url ?? r.url ?? r.part_url;
        }
        const start = i * size;
        const end = Math.min(job.size, start + size) - 1;
        const r = await upload({ url, file: job.file, start, end }, (f) => progress((start + f * (end - start + 1)) / job.size));
        etags.push(r.etag);
      }
      const c = await api('podigee', '/uploads/complete_multipart_url', { method: 'POST', auth, query: { upload_key: up.upload_key, multipart_upload_id: up.multipart_upload_id } });
      const xml = `<CompleteMultipartUpload>${etags.map((e, i) => `<Part><PartNumber>${i + 1}</PartNumber><ETag>${escapeHtml(e)}</ETag></Part>`).join('')}</CompleteMultipartUpload>`;
      const done = await fetch(c.complete_multipart_upload_url, { method: 'POST', headers: { 'content-type': 'application/xml' }, body: xml }).catch(() => null);
      if (!done?.ok) throw say('Podigee didn’t join the parts of the sound. Send again.');
    }
    const episode = await api('podigee', '/episodes', { method: 'POST', auth, json: { podcast_id: Number(job.podcastId) || job.podcastId, title: job.title, description: job.description.split('\n')[0].slice(0, 255), show_notes: toHtml(job.description), publication_type: 'full' } });
    // The sound becomes the episode's through a "production"; started with publish, or kept as a draft
    const production = await api('podigee', '/productions', { method: 'POST', auth, json: { episode_id: episode.id, files: [{ url: up.file_url }] } });
    await api('podigee', `/productions/${encodeURIComponent(production.id)}/start`, { method: 'POST', auth, query: { publish_episode: job.publish ? 'true' : undefined } });
    return { id: String(episode.id ?? ''), url: episode.permalink, state: job.publish ? 'published' : 'draft' };
  },
};

const captivate = {
  async login(key) {
    const [userId, apiKey] = pairOf(key, 'user ID and the API key');
    const r = await api('captivate', '/authenticate/token', { method: 'POST', multipart: { username: userId, token: apiKey } });
    const token = r.user?.token;
    if (!token) throw say('Captivate didn’t accept the user ID and API key. Check them in Settings → Podcast.');
    return { userId, auth: { authorization: `Bearer ${token}` } };
  },
  async podcasts(key) {
    const { userId, auth } = await this.login(key);
    const r = await api('captivate', `/users/${encodeURIComponent(userId)}/shows`, { auth });
    return cleanList(r.shows);
  },
  async send(key, job, progress) {
    const { auth } = await this.login(key);
    // The sound goes to Captivate itself as a form, so the sign-in token goes with it (to Captivate only)
    const boundary = `----VoiceVerses${Date.now().toString(16)}`;
    const before = `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${job.filename.replace(/"/g, '')}"\r\nContent-Type: audio/mpeg\r\n\r\n`;
    const after = `\r\n--${boundary}--\r\n`;
    const media = await upload({ url: `${baseOf('captivate')}/shows/${encodeURIComponent(job.podcastId)}/media`, method: 'POST', file: job.file, headers: { ...auth, accept: 'application/json', 'content-type': `multipart/form-data; boundary=${boundary}` }, before, after }, progress);
    let mediaId;
    try {
      mediaId = JSON.parse(media.text).media?.id;
    } catch {
      mediaId = null;
    }
    if (!mediaId) throw say('Captivate took the sound but didn’t say where it is. Send again.');
    // Published needs a time already past where the podcast is; a few minutes ago here
    const r = await api('captivate', '/episodes', {
      method: 'POST',
      auth,
      multipart: { shows_id: job.podcastId, title: job.title, media_id: mediaId, date: localStamp(new Date(Date.now() - 5 * 60_000)), status: job.publish ? 'Published' : 'Draft', shownotes: toHtml(job.description).slice(0, 4000), author: job.author || undefined, episode_type: 'full' },
    });
    return { id: String(r.record?.id ?? ''), state: job.publish ? 'published' : 'draft' };
  },
};

const HOSTS = { buzzsprout, transistor, podbean, podigee, captivate };

/** The podcasts this key can send to: [{ id, title }]. Also how a key is checked before it is kept */
export async function podcastsFor(kind, key) {
  if (!isHost(kind)) throw new Error('Voice Verses can’t send episodes to that host');
  if (!key) throw say(`Connect ${HOST_NAMES[kind]} first, in Settings → Podcast.`);
  const list = await HOSTS[kind].podcasts(key);
  if (!list.length) throw say(`${HOST_NAMES[kind]} accepted the key, but it has no podcast to send to yet. Make one there first.`);
  return list;
}

/**
 * Sends the made episode: { kind, podcastId, file, title, description, author, chapters, publish }.
 * Returns { id, url?, state: 'draft' | 'published' }.
 */
export async function send(kind, key, job, onProgress = () => {}) {
  if (!isHost(kind)) throw new Error('Voice Verses can’t send episodes to that host');
  if (!key) throw say(`Connect ${HOST_NAMES[kind]} first, in Settings → Podcast.`);
  if (!job?.podcastId) throw say(`Choose which ${HOST_NAMES[kind]} podcast it goes to, in Settings → Podcast.`);
  const size = statSync(job.file).size;
  const title = String(job.title ?? '').trim().slice(0, 200) || 'Sermon';
  const ready = {
    ...job,
    podcastId: String(job.podcastId),
    title,
    description: String(job.description ?? ''),
    author: String(job.author ?? '').slice(0, 200),
    chapters: (Array.isArray(job.chapters) ? job.chapters : []).filter((c) => c && Number.isFinite(c.at) && c.title).slice(0, 200),
    publish: !!job.publish,
    size,
    filename: `${title.replace(/[^\p{L}\p{N} _-]+/gu, '').trim().slice(0, 80) || 'sermon'}.mp3`,
  };
  // The upload is most of the work: it moves the bar from 5% to 95%
  onProgress(0.02);
  const result = await HOSTS[kind].send(key, ready, (f) => onProgress(0.05 + Math.min(1, f) * 0.9));
  onProgress(1);
  return result;
}
