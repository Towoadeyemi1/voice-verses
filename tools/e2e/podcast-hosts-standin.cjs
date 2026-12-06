// A stand-in that answers like the five podcast hosts Voice Verses sends episodes to (1.19.40):
// Buzzsprout, Transistor, Podbean, Podigee and Captivate, each under its own path, with the same
// endpoints, keys and answers their API documentation gives (no account needed). Used by
// tools/checks/podcast-hosts-check.mjs (CI CHECK 25) and tools/e2e/podcast-hosts.cjs.
//   const s = await start(); process.env.VV_TEST_PODCAST_BASE = s.base; … s.episodes, s.requests; s.close()
const http = require('http');

const KEYS = {
  buzzsprout: 'bz-token',
  transistor: 'tr-key',
  podbean: ['pb-client', 'pb-secret'],
  podigee: 'pg-key',
  captivate: ['cv-user', 'cv-key'],
};

function start({ multipartOver = 3 * 1024 * 1024, partSize = 1024 * 1024, storeDelay = 0 } = {}) {
  const requests = [];
  const episodes = [];
  const uploads = new Map(); // id → { kind, bytes, done, parts }
  let next = 1;
  const busyOnce = new Set();
  const state = { busyOnce, episodes, requests, uploads };

  const server = http.createServer((req, res) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      const body = Buffer.concat(chunks);
      const url = new URL(req.url, 'http://x');
      const [, kind, ...rest] = url.pathname.split('/');
      const path = `/${rest.join('/')}`;
      requests.push({ kind, method: req.method, path, headers: req.headers, size: body.length, query: Object.fromEntries(url.searchParams) });
      const json = (status, data) => {
        res.writeHead(status, { 'content-type': 'application/json' });
        res.end(JSON.stringify(data));
      };
      const base = `http://127.0.0.1:${server.address().port}`;
      const form = () => {
        const type = req.headers['content-type'] || '';
        if (type.includes('application/json')) return JSON.parse(body.toString() || '{}');
        if (type.includes('urlencoded')) return Object.fromEntries(new URLSearchParams(body.toString()));
        if (type.includes('multipart/form-data')) {
          const out = {};
          for (const m of body.toString('latin1').matchAll(/name="([^"]+)"(?:; filename="[^"]*")?\r\n(?:Content-Type: [^\r]*\r\n)?\r\n([\s\S]*?)\r\n--/g)) out[m[1]] = m[2];
          return out;
        }
        return {};
      };
      // The hosts' file stores: anything PUT to /store/<id> (no key needed, as with S3)
      if (kind === 'store') {
        const id = rest[0];
        const up = uploads.get(id);
        if (!up || req.headers.authorization || req.headers['x-api-key']) return json(403, { error: 'no' });
        if (Number(req.headers['content-length']) !== body.length) return json(400, { error: 'length' });
        if (rest[1] === 'part') {
          up.parts[Number(rest[2])] = body;
          res.writeHead(200, { etag: `"etag-${rest[2]}"` });
          return res.end();
        }
        if (rest[1] === 'complete') {
          const nums = [...body.toString().matchAll(/<PartNumber>(\d+)<\/PartNumber><ETag>&quot;etag-(\d+)&quot;<\/ETag>/g)];
          if (!nums.length || nums.some(([, a, b]) => a !== b)) return json(400, { error: 'parts' });
          up.bytes = Buffer.concat(nums.map(([, n]) => up.parts[Number(n)]));
          up.done = true;
          return json(200, {});
        }
        up.bytes = body;
        up.done = true;
        return setTimeout(() => {
          res.writeHead(200, { etag: '"whole"' });
          res.end();
        }, storeDelay);
      }
      const newUpload = (k) => {
        const id = `u${next++}`;
        uploads.set(id, { kind: k, bytes: null, done: false, parts: [] });
        return id;
      };
      // A host may ask to slow down once (tests the retry)
      if (busyOnce.has(`${kind} ${req.method} ${path}`)) {
        busyOnce.delete(`${kind} ${req.method} ${path}`);
        res.writeHead(429, { 'retry-after': '1' });
        return res.end('slow down');
      }

      if (kind === 'buzzsprout') {
        if (req.headers.authorization !== `Token token=${KEYS.buzzsprout}`) {
          res.writeHead(401, { 'content-type': 'text/plain' });
          return res.end('HTTP Token: Access denied.');
        }
        if (path === '/api/podcasts.json') return json(200, [{ id: 111, title: 'Grace Chapel Sermons' }, { id: 112, title: 'Youth Nights' }]);
        // Only the account's own podcasts
        if (!/^\/api\/(111|112)\//.test(path)) {
          res.writeHead(404, { 'content-type': 'text/plain' });
          return res.end('Not found');
        }
        let m;
        if ((m = path.match(/^\/api\/(\d+)\/episodes\.json$/)) && req.method === 'POST') {
          const f = form();
          const ep = { kind, id: next++, podcast: m[1], title: f.title, description: f.description, artist: f.artist, private: f.private, published: false, chapters: [], upload: null };
          episodes.push(ep);
          return json(201, { id: ep.id, title: ep.title, private: true, duration: -1 });
        }
        if ((m = path.match(/^\/api\/\d+\/episodes\/(\d+)\/uploads$/)) && req.method === 'POST') {
          const f = form();
          const ep = episodes.find((e) => e.id === Number(m[1]));
          if (!ep || f.type !== 'audio/mpeg' || !f.byte_size) return json(422, { error: { code: 'invalid', message: 'byte_size and type are needed' } });
          const id = newUpload(kind);
          ep.upload = id;
          ep.size = f.byte_size;
          return json(201, { upload: { id, multipart: false, upload_url: `${base}/store/${id}` } });
        }
        if ((m = path.match(/^\/api\/\d+\/episodes\/(\d+)\/uploads\/(\w+)\/complete$/))) {
          const up = uploads.get(m[2]);
          if (!up?.done) return json(422, { error: { code: 'upload_failed', message: 'The file is not there' } });
          episodes.find((e) => e.id === Number(m[1])).audio = up.bytes;
          return json(200, { id: Number(m[1]) });
        }
        if ((m = path.match(/^\/api\/\d+\/episodes\/(\d+)\/chapters$/)) && req.method === 'PUT') {
          episodes.find((e) => e.id === Number(m[1])).chapters = form().chapters;
          return json(200, {});
        }
        if ((m = path.match(/^\/api\/\d+\/episodes\/(\d+)\.json$/)) && req.method === 'PATCH') {
          const ep = episodes.find((e) => e.id === Number(m[1]));
          const f = form();
          if (f.private === false) ep.published = true;
          return json(200, { id: ep.id, private: !ep.published });
        }
        return json(404, { error: { code: 'not_found', message: 'Not found' } });
      }

      if (kind === 'transistor') {
        if (req.headers['x-api-key'] !== KEYS.transistor) return json(401, { errors: [{ title: 'Unauthorized' }] });
        if (path === '/v1/shows') return json(200, { data: [{ id: '501', type: 'show', attributes: { title: 'Grace Chapel Sermons' } }], meta: { totalCount: 1 } });
        if (path === '/v1/episodes/authorize_upload') {
          const id = newUpload(kind);
          return json(200, { data: { type: 'audio_upload', attributes: { upload_url: `${base}/store/${id}`, content_type: 'audio/mpeg', expires_in: 600, audio_url: `https://transistor.example/${id}.mp3` } } });
        }
        if (path === '/v1/episodes' && req.method === 'POST') {
          const f = form();
          const upId = String(f['episode[audio_url]'] || '').match(/(u\d+)\.mp3$/)?.[1];
          const ep = { kind, id: next++, podcast: f['episode[show_id]'], title: f['episode[title]'], description: f['episode[description]'], artist: f['episode[author]'], published: false, audio: uploads.get(upId)?.bytes ?? null };
          episodes.push(ep);
          return json(201, { data: { id: String(ep.id), type: 'episode', attributes: { title: ep.title, status: 'draft', share_url: `https://share.transistor.example/s/${ep.id}` } } });
        }
        let m;
        if ((m = path.match(/^\/v1\/episodes\/(\d+)\/publish$/)) && req.method === 'PATCH') {
          const ep = episodes.find((e) => e.id === Number(m[1]));
          if (form()['episode[status]'] === 'published') ep.published = true;
          return json(200, { data: { id: String(ep.id), attributes: { status: 'published', share_url: `https://share.transistor.example/s/${ep.id}` } } });
        }
        return json(404, { errors: [{ title: 'Not found' }] });
      }

      if (kind === 'podbean') {
        const basic = `Basic ${Buffer.from(KEYS.podbean.join(':')).toString('base64')}`;
        if (path === '/v1/oauth/multiplePodcastsToken' || path === '/v1/oauth/token') {
          if (req.headers.authorization !== basic) return json(200, { error: 'invalid_client', error_description: 'The client credentials are invalid' });
          if (path === '/v1/oauth/token') return json(200, { access_token: `pbtoken-${form().podcast_id || 'default'}`, expires_in: 604800 });
          return json(200, { podcasts: [{ podcast_id: 'pbA', title: 'Grace Chapel Podcast', access_token: 'x' }] });
        }
        const token = url.searchParams.get('access_token') || form().access_token;
        if (!/^pbtoken-/.test(token || '')) return json(401, { error: 'invalid_token', error_description: 'The access token is invalid' });
        if (path === '/v1/files/uploadAuthorize') {
          if (url.searchParams.get('content_type') !== 'audio/mpeg' || !Number(url.searchParams.get('filesize'))) return json(400, { error: 'input_error', error_description: 'Filesize and content type are needed' });
          const id = newUpload(kind);
          return json(200, { presigned_url: `${base}/store/${id}`, expire_at: 600, file_key: `key-${id}` });
        }
        if (path === '/v1/episodes' && req.method === 'POST') {
          const f = form();
          if (!f.title || !f.content || !['publish', 'draft'].includes(f.status)) return json(400, { error: 'input_error', error_description: 'title, content and status are needed' });
          const ep = { kind, id: `pbe${next++}`, podcast: token.slice(8), title: f.title, description: f.content, published: f.status === 'publish', audio: uploads.get(String(f.media_key).slice(4))?.bytes ?? null, chapters: [] };
          episodes.push(ep);
          return json(200, { episode: { id: ep.id, title: ep.title, status: f.status, permalink_url: `https://grace.podbean.example/e/${ep.id}` } });
        }
        let m;
        if ((m = path.match(/^\/v1\/episodes\/(\w+)\/saveChapters$/))) {
          const f = form();
          const ep = episodes.find((e) => e.id === m[1]);
          for (let i = 0; f[`chapters[${i}][title]`]; i++) ep.chapters.push({ title: f[`chapters[${i}][title]`], start_time: Number(f[`chapters[${i}][start_time]`]) });
          return json(200, { msg: 'ok' });
        }
        return json(404, { error: 'not_found', error_description: 'Not found' });
      }

      if (kind === 'podigee') {
        if (req.headers.token !== KEYS.podigee) return json(401, { code: 401, message: 'Unauthorized' });
        if (path === '/api/v1/podcasts') return json(200, [{ id: 77, title: 'Grace Chapel Sermons' }]);
        if (path === '/api/v1/uploads' && req.method === 'POST') {
          const size = Number(url.searchParams.get('filesize'));
          if (!size || !url.searchParams.get('filename')) return json(422, { code: 422, message: 'filename and filesize are needed' });
          const id = newUpload(kind);
          if (size > multipartOver) {
            const count = Math.ceil(size / partSize);
            return json(200, {
              multipart_upload: true,
              upload_key: id,
              multipart_upload_id: `mp-${id}`,
              part_size: partSize,
              // The first part addresses, the rest asked for one at a time
              upload_part_urls: [`${base}/store/${id}/part/1`],
              file_url: `https://cdn.podigee.example/${id}.mp3`,
              count,
            });
          }
          return json(200, { multipart_upload: false, upload_url: `${base}/store/${id}`, content_type: 'audio/mpeg', file_url: `https://cdn.podigee.example/${id}.mp3` });
        }
        if (path === '/api/v1/uploads/part_url') return json(200, { upload_part_url: `${base}/store/${url.searchParams.get('upload_key')}/part/${url.searchParams.get('part_number')}` });
        if (path === '/api/v1/uploads/complete_multipart_url') return json(200, { complete_multipart_upload_url: `${base}/store/${url.searchParams.get('upload_key')}/complete` });
        if (path === '/api/v1/episodes' && req.method === 'POST') {
          const f = form();
          if (!f.podcast_id) return json(422, { code: 422, message: 'podcast_id is needed' });
          const ep = { kind, id: next++, podcast: String(f.podcast_id), title: f.title, description: f.show_notes, published: false, audio: null };
          episodes.push(ep);
          return json(201, { id: ep.id, title: ep.title, permalink: `https://grace.podigee.example/${ep.id}` });
        }
        if (path === '/api/v1/productions' && req.method === 'POST') {
          const f = form();
          const ep = episodes.find((e) => e.id === f.episode_id);
          const upId = String(f.files?.[0]?.url || '').match(/(u\d+)\.mp3$/)?.[1];
          if (!ep || !uploads.get(upId)?.done) return json(422, { code: 422, message: 'The file is not there' });
          ep.audio = uploads.get(upId).bytes;
          ep.production = `pr${next++}`;
          return json(201, { id: ep.production, state: 'initial' });
        }
        let m;
        if ((m = path.match(/^\/api\/v1\/productions\/(\w+)\/start$/))) {
          const ep = episodes.find((e) => e.production === m[1]);
          ep.published = url.searchParams.get('publish_episode') === 'true';
          return json(200, { id: m[1], state: 'encoding' });
        }
        return json(404, { code: 404, message: 'Not found' });
      }

      if (kind === 'captivate') {
        if (path === '/authenticate/token') {
          const f = form();
          if (f.username !== KEYS.captivate[0] || f.token !== KEYS.captivate[1]) return json(401, { success: false, errors: ['Invalid credentials'] });
          return json(200, { success: true, user: { id: KEYS.captivate[0], token: 'cv-bearer' } });
        }
        if (req.headers.authorization !== 'Bearer cv-bearer') return json(401, { success: false, errors: ['Unauthorized'] });
        if (path === `/users/${KEYS.captivate[0]}/shows`) return json(200, { success: true, shows: [{ id: 'show-uuid-1', title: 'Grace Chapel Sermons' }] });
        let m;
        if ((m = path.match(/^\/shows\/([\w-]+)\/media$/)) && req.method === 'POST') {
          const text = body.toString('latin1');
          const start = text.indexOf('\r\n\r\n') + 4;
          const end = text.lastIndexOf('\r\n--');
          if (!/name="file"/.test(text.slice(0, start))) return json(400, { success: false, errors: ['file is needed'] });
          const id = `media-${next++}`;
          uploads.set(id, { kind, bytes: body.subarray(start, end), done: true, parts: [] });
          return json(200, { success: true, media: { id, shows_id: m[1] } });
        }
        if (path === '/episodes' && req.method === 'POST') {
          const f = form();
          if (!f.shows_id || !f.title || !f.media_id) return json(400, { success: false, errors: ['shows_id, title and media_id are needed'] });
          const ep = { kind, id: `cve${next++}`, podcast: f.shows_id, title: f.title, description: f.shownotes, published: f.status === 'Published', status: f.status, date: f.date, audio: uploads.get(f.media_id)?.bytes ?? null };
          episodes.push(ep);
          return json(200, { success: true, record: { id: ep.id, status: f.status } });
        }
        return json(404, { success: false, errors: ['Not found'] });
      }
      json(404, { error: 'no such host' });
    });
  });
  return new Promise((resolve) =>
    server.listen(0, '127.0.0.1', () => {
      resolve({ base: `http://127.0.0.1:${server.address().port}`, ...state, close: () => new Promise((r) => server.close(r)) });
    }),
  );
}

module.exports = { start, KEYS };
