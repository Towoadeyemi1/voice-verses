/* eslint-disable */
// A local copy of Voice Verses Online for the end-to-end tests (D53): Supabase's own Postgres, Auth
// (GoTrue), REST (PostgREST) and Storage images in Docker, the migrations in supabase/migrations, an email
// catcher, and one address in front of them like a Supabase project's (/auth/v1, /rest/v1,
// /storage/v1, /functions/v1). Nothing here is a real key: the keys are signed with a made-up secret for this run.
//
//   const stack = await require('./online-stack.cjs').start();
//   stack.url, stack.anonKey, stack.mails(), await stack.codeFor('a@b.c'), await stack.stop()
const { execFileSync } = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const http = require('http');
const net = require('net');
const path = require('path');

const ROOT = path.join(__dirname, '..', '..');
const IMAGES = {
  db: process.env.VV_SUPABASE_PG_IMAGE || 'public.ecr.aws/supabase/postgres:17.4.1.054',
  auth: 'public.ecr.aws/supabase/gotrue:v2.177.0',
  rest: 'public.ecr.aws/supabase/postgrest:v12.2.12',
  storage: 'public.ecr.aws/supabase/storage-api:v1.25.7',
};
const PASSWORD = 'local-test-only';
const SECRET = 'local-test-only-jwt-secret-at-least-32-characters';

const b64 = (v) => Buffer.from(typeof v === 'string' ? v : JSON.stringify(v)).toString('base64url');
function sign(claims) {
  const head = b64({ alg: 'HS256', typ: 'JWT' });
  const body = b64({ iss: 'supabase-local', iat: Math.floor(Date.now() / 1000), exp: Math.floor(Date.now() / 1000) + 3600 * 24, ...claims });
  const sig = crypto.createHmac('sha256', SECRET).update(`${head}.${body}`).digest('base64url');
  return `${head}.${body}.${sig}`;
}

const docker = (...args) => execFileSync('docker', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const freePort = () =>
  new Promise((resolve) => {
    const s = net.createServer();
    s.listen(0, '127.0.0.1', () => {
      const { port } = s.address();
      s.close(() => resolve(port));
    });
  });
const hostPort = (name, port) => Number(docker('port', name, `${port}/tcp`).split('\n')[0].split(':').pop());

// ---- An email catcher: the smallest SMTP server GoTrue will talk to
function smtpSink(mails) {
  const server = net.createServer((sock) => {
    let data = false;
    let buf = '';
    let msg = { from: '', to: [], raw: '' };
    sock.write('220 localhost catcher\r\n');
    sock.on('data', (chunk) => {
      buf += chunk.toString('utf8');
      let i;
      while ((i = buf.indexOf('\r\n')) >= 0 || (data && buf.includes('\r\n.\r\n'))) {
        if (data) {
          const end = buf.indexOf('\r\n.\r\n');
          if (end < 0) break;
          msg.raw = buf.slice(0, end);
          buf = buf.slice(end + 5);
          data = false;
          mails.push(parseMail(msg));
          msg = { from: '', to: [], raw: '' };
          sock.write('250 OK\r\n');
          continue;
        }
        const line = buf.slice(0, i);
        buf = buf.slice(i + 2);
        const cmd = line.slice(0, 4).toUpperCase();
        if (cmd === 'EHLO' || cmd === 'HELO') sock.write('250 localhost\r\n');
        else if (cmd === 'AUTH') sock.write('235 OK\r\n');
        else if (cmd === 'MAIL') { msg.from = line; sock.write('250 OK\r\n'); }
        else if (cmd === 'RCPT') { msg.to.push(line.replace(/^RCPT TO:\s*<?([^>]*)>?.*$/i, '$1').toLowerCase()); sock.write('250 OK\r\n'); }
        else if (cmd === 'DATA') { data = true; sock.write('354 Go on\r\n'); }
        else if (cmd === 'QUIT') { sock.write('221 Bye\r\n'); sock.end(); }
        else sock.write('250 OK\r\n');
      }
    });
    sock.on('error', () => {});
  });
  return server;
}

function decodeBody(raw) {
  // Quoted-printable or base64 parts, whichever GoTrue used
  const qp = (s) => s.replace(/=\r?\n/g, '').replace(/=([0-9A-F]{2})/gi, (_, h) => String.fromCharCode(parseInt(h, 16)));
  const parts = raw.split(/\r?\n--[^\r\n]+/);
  let text = '';
  for (const p of parts.length > 1 ? parts : [raw]) {
    const [head, ...rest] = p.split(/\r?\n\r?\n/);
    const body = rest.join('\n\n');
    if (/base64/i.test(head)) text += Buffer.from(body.replace(/\s+/g, ''), 'base64').toString('utf8');
    else if (/quoted-printable/i.test(head)) text += qp(body);
    else text += body;
  }
  return Buffer.from(text, 'latin1').toString('utf8').includes('�') ? text : Buffer.from(text, 'latin1').toString('utf8');
}

function parseMail({ to, raw }) {
  const subject = (raw.match(/^Subject:\s*(.*)$/im) || [])[1] || '';
  const body = decodeBody(raw);
  const code = (body.match(/data-code[^>]*>\s*(\d{6})\s*</) || body.match(/\b(\d{6})\b/) || [])[1] || null;
  const link = (body.match(/href="([^"]*token_hash[^"]*)"/) || [])[1]?.replace(/&amp;/g, '&') || null;
  return { to, subject: decodeSubject(subject), body, code, link, at: Date.now() };
}
const decodeSubject = (s) => s.replace(/=\?utf-8\?(q|b)\?([^?]*)\?=/gi, (_, enc, t) => (enc.toLowerCase() === 'b' ? Buffer.from(t, 'base64').toString('utf8') : Buffer.from(t.replace(/_/g, ' ').replace(/=([0-9A-F]{2})/gi, (__, h) => String.fromCharCode(parseInt(h, 16))), 'latin1').toString('utf8')));

// ---- The address in front, like a Supabase project's
function gateway({ authPort, restPort, storagePort, functions, staticDir, mails }) {
  const cors = {
    'access-control-allow-origin': '*',
    'access-control-allow-headers': 'authorization, apikey, content-type, x-client-info, prefer, range, accept-profile, content-profile, x-supabase-api-version, x-region',
    'access-control-allow-methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
    'access-control-expose-headers': 'content-range, x-supabase-api-version',
  };
  return http.createServer(async (req, res) => {
    if (req.method === 'OPTIONS') { res.writeHead(204, cors); return res.end(); }
    const url = new URL(req.url, 'http://local');
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const body = Buffer.concat(chunks);
    // A stand-in for the church's email service (Resend's API): what notify sends lands with the other mails
    if (url.pathname === '/email-standin' && req.method === 'POST') {
      const m = JSON.parse(body.toString('utf8') || '{}');
      const html = String(m.html || '');
      mails.push({ to: (m.to || []).map((x) => String(x).toLowerCase()), from: m.from, subject: m.subject || '', body: `${m.text || ''}\n${html}`, text: m.text || '', html, code: null, link: (html.match(/href="([^"]*)"/) || [])[1]?.replace(/&amp;/g, '&') || null, at: Date.now(), service: true });
      res.writeHead(200, { 'content-type': 'application/json' });
      return res.end(JSON.stringify({ id: `standin-${mails.length}` }));
    }
    const fn = url.pathname.match(/^\/functions\/v1\/([a-z-]+)$/);
    if (fn && functions[fn[1]]) {
      try {
        const request = new Request(`http://local${url.pathname}${url.search}`, { method: req.method, headers: req.headers, body: ['GET', 'HEAD'].includes(req.method) ? undefined : body });
        const out = await functions[fn[1]](request);
        res.writeHead(out.status, { ...cors, ...Object.fromEntries(out.headers) });
        return res.end(Buffer.from(await out.arrayBuffer()));
      } catch (e) {
        res.writeHead(500, cors);
        return res.end(String(e && e.stack || e));
      }
    }
    let target = null;
    if (url.pathname.startsWith('/auth/v1/')) target = { port: authPort, path: url.pathname.slice('/auth/v1'.length) };
    else if (url.pathname.startsWith('/rest/v1/')) target = { port: restPort, path: url.pathname.slice('/rest/v1'.length) };
    else if (url.pathname.startsWith('/storage/v1/')) target = { port: storagePort, path: url.pathname.slice('/storage/v1'.length) };
    if (!target && staticDir) {
      const file = path.join(staticDir, decodeURIComponent(url.pathname.replace(/^\/app\/?/, '/')) || '/');
      const real = fs.existsSync(file) && fs.statSync(file).isFile() ? file : path.join(staticDir, 'index.html');
      if (real.startsWith(staticDir)) {
        const type = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.wasm': 'application/wasm' }[path.extname(real)] || 'application/octet-stream';
        res.writeHead(200, { 'content-type': type });
        return res.end(fs.readFileSync(real));
      }
    }
    if (!target) { res.writeHead(404, cors); return res.end('not found'); }
    const headers = { ...req.headers };
    delete headers.host;
    // Like Supabase's own gateway: the apikey stands in for a missing Authorization
    if (!headers.authorization && headers.apikey) headers.authorization = `Bearer ${headers.apikey}`;
    const up = http.request({ host: '127.0.0.1', port: target.port, path: target.path + url.search, method: req.method, headers }, (r) => {
      res.writeHead(r.statusCode, { ...r.headers, ...cors });
      r.pipe(res);
    });
    up.on('error', (e) => { res.writeHead(502, cors); res.end(String(e)); });
    up.end(body);
  });
}

async function start({ staticDir, siteUrl, emailOff = false } = {}) {
  const id = `vvonline${process.pid}${Math.floor(Math.random() * 1e6)}`;
  const names = { net: id, db: `${id}-db`, auth: `${id}-auth`, rest: `${id}-rest`, storage: `${id}-storage` };
  const servers = [];
  const stop = async () => {
    for (const n of [names.storage, names.rest, names.auth, names.db]) try { docker('rm', '-f', n); } catch {}
    try { docker('network', 'rm', names.net); } catch {}
    await Promise.all(servers.map((s) => new Promise((r) => s.close(() => r()))));
  };
  try {
    docker('network', 'create', names.net);
    docker('run', '-d', '--name', names.db, '--network', names.net, '--network-alias', 'db', '-p', '127.0.0.1::5432', '-e', `POSTGRES_PASSWORD=${PASSWORD}`, IMAGES.db);
    const psql = (sql) => execFileSync('docker', ['exec', '-i', names.db, 'psql', '-U', 'postgres', '-h', 'localhost', '-v', 'ON_ERROR_STOP=1', '-q', '-tA'], { input: sql, encoding: 'utf8' });
    for (let i = 0; ; i++) {
      try { if (execFileSync('docker', ['exec', names.db, 'psql', '-U', 'postgres', '-h', 'localhost', '-tAc', "select to_regprocedure('auth.uid()') is not null"], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim() === 't') break; } catch {}
      if (i > 120) throw new Error('The database did not start');
      await sleep(1000);
    }
    await sleep(1500);
    // The roles Auth and REST sign in as (Supabase's own set-up gives them passwords; here, the superuser does)
    execFileSync('docker', ['exec', '-i', '-e', `PGPASSWORD=${PASSWORD}`, names.db, 'psql', '-U', 'supabase_admin', '-h', 'localhost', '-d', 'postgres', '-v', 'ON_ERROR_STOP=1', '-q'], {
      input: `alter role supabase_auth_admin with login password '${PASSWORD}'; alter role authenticator with login password '${PASSWORD}'; alter role supabase_storage_admin with login password '${PASSWORD}';`,
      encoding: 'utf8',
    });

    // Email: the catcher, and the templates (supabase/templates) served to Auth as Supabase would use them
    const mails = [];
    const smtp = smtpSink(mails);
    const smtpPort = await freePort();
    await new Promise((r) => smtp.listen(smtpPort, '0.0.0.0', r));
    servers.push(smtp);
    const tplDir = path.join(ROOT, 'supabase', 'templates');
    const tpl = http.createServer((req, res) => {
      const f = path.join(tplDir, path.basename(req.url));
      if (!fs.existsSync(f)) { res.writeHead(404); return res.end(); }
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      res.end(fs.readFileSync(f));
    });
    const tplPort = await freePort();
    await new Promise((r) => tpl.listen(tplPort, '0.0.0.0', r));
    servers.push(tpl);

    const gwPort = await freePort();
    const url = `http://127.0.0.1:${gwPort}`;
    const site = siteUrl || `${url}/app`;
    const host = 'host.docker.internal';
    docker(
      'run', '-d', '--name', names.auth, '--network', names.net, '--add-host', `${host}:host-gateway`, '-p', '127.0.0.1::9999',
      ...[
        'GOTRUE_API_HOST=0.0.0.0', 'GOTRUE_API_PORT=9999', `API_EXTERNAL_URL=${url}/auth/v1`,
        'GOTRUE_DB_DRIVER=postgres', `GOTRUE_DB_DATABASE_URL=postgres://supabase_auth_admin:${PASSWORD}@db:5432/postgres?search_path=auth`,
        `GOTRUE_SITE_URL=${site}`, `GOTRUE_URI_ALLOW_LIST=${site}/**`,
        `GOTRUE_JWT_SECRET=${SECRET}`, 'GOTRUE_JWT_EXP=3600', 'GOTRUE_JWT_AUD=authenticated', 'GOTRUE_JWT_DEFAULT_GROUP_NAME=authenticated', 'GOTRUE_JWT_ADMIN_ROLES=service_role',
        'GOTRUE_EXTERNAL_EMAIL_ENABLED=true', 'GOTRUE_MAILER_AUTOCONFIRM=false', 'GOTRUE_DISABLE_SIGNUP=false',
        'GOTRUE_MAILER_OTP_LENGTH=6', 'GOTRUE_MAILER_OTP_EXP=3600', 'GOTRUE_SMTP_MAX_FREQUENCY=1s',
        'GOTRUE_RATE_LIMIT_EMAIL_SENT=10000', 'GOTRUE_RATE_LIMIT_VERIFY=10000', 'GOTRUE_RATE_LIMIT_TOKEN_REFRESH=10000', 'GOTRUE_RATE_LIMIT_OTP=10000',
        `GOTRUE_SMTP_HOST=${host}`, `GOTRUE_SMTP_PORT=${smtpPort}`, 'GOTRUE_SMTP_USER=catcher', 'GOTRUE_SMTP_PASS=catcher',
        'GOTRUE_SMTP_ADMIN_EMAIL=online@voiceverses.example', 'GOTRUE_SMTP_SENDER_NAME=Voice Verses Online',
        `GOTRUE_MAILER_TEMPLATES_MAGIC_LINK=http://${host}:${tplPort}/magic_link.html`,
        `GOTRUE_MAILER_TEMPLATES_CONFIRMATION=http://${host}:${tplPort}/confirmation.html`,
        `GOTRUE_MAILER_TEMPLATES_INVITE=http://${host}:${tplPort}/invite.html`,
        'GOTRUE_MAILER_SUBJECTS_MAGIC_LINK=Your code for Voice Verses Online',
        'GOTRUE_MAILER_SUBJECTS_CONFIRMATION=Your code for Voice Verses Online',
        'GOTRUE_MAILER_SUBJECTS_INVITE=You’re invited to serve',
      ].flatMap((e) => ['-e', e]),
      IMAGES.auth,
    );
    const authPort = hostPort(names.auth, 9999);
    for (let i = 0; ; i++) {
      try { const r = await fetch(`http://127.0.0.1:${authPort}/health`); if (r.ok) break; } catch {}
      if (i > 90) throw new Error(`Auth did not start: ${docker('logs', '--tail', '30', names.auth)}`);
      await sleep(1000);
    }

    // Storage, before the migrations: its own come first (as on a real project), so the sermons bucket
    // is made with every column it has there
    const anonKey = sign({ role: 'anon' });
    const serviceKey = sign({ role: 'service_role' });
    docker(
      'run', '-d', '--name', names.storage, '--network', names.net, '-p', '127.0.0.1::5000',
      ...[
        `ANON_KEY=${anonKey}`, `SERVICE_KEY=${serviceKey}`, `PGRST_JWT_SECRET=${SECRET}`, `AUTH_JWT_SECRET=${SECRET}`,
        `DATABASE_URL=postgres://supabase_storage_admin:${PASSWORD}@db:5432/postgres`, 'POSTGREST_URL=http://rest:3000',
        'FILE_SIZE_LIMIT=314572800', 'STORAGE_BACKEND=file', 'FILE_STORAGE_BACKEND_PATH=/var/lib/storage',
        'TENANT_ID=stub', 'REGION=local', 'GLOBAL_S3_BUCKET=stub', 'ENABLE_IMAGE_TRANSFORMATION=false', 'DB_INSTALL_ROLES=false',
      ].flatMap((e) => ['-e', e]),
      IMAGES.storage,
    );
    const storagePort = hostPort(names.storage, 5000);
    for (let i = 0; ; i++) {
      try { const r = await fetch(`http://127.0.0.1:${storagePort}/status`); if (r.ok) break; } catch {}
      if (i > 90) throw new Error(`Storage did not start: ${docker('logs', '--tail', '30', names.storage)}`);
      await sleep(1000);
    }

    for (const f of fs.readdirSync(path.join(ROOT, 'supabase', 'migrations')).sort()) psql(fs.readFileSync(path.join(ROOT, 'supabase', 'migrations', f), 'utf8'));

    docker(
      'run', '-d', '--name', names.rest, '--network', names.net, '--network-alias', 'rest', '-p', '127.0.0.1::3000',
      ...[
        `PGRST_DB_URI=postgres://authenticator:${PASSWORD}@db:5432/postgres`, 'PGRST_DB_SCHEMAS=public', 'PGRST_DB_ANON_ROLE=anon',
        `PGRST_JWT_SECRET=${SECRET}`, 'PGRST_DB_USE_LEGACY_GUCS=false', 'PGRST_APP_SETTINGS_JWT_EXP=3600',
      ].flatMap((e) => ['-e', e]),
      IMAGES.rest,
    );
    const restPort = hostPort(names.rest, 3000);
    for (let i = 0; ; i++) {
      try { const r = await fetch(`http://127.0.0.1:${restPort}/churches?select=id`, { headers: { authorization: `Bearer ${anonKey}` } }); if (r.status < 500) break; } catch {}
      if (i > 60) throw new Error(`REST did not start: ${docker('logs', '--tail', '30', names.rest)}`);
      await sleep(1000);
    }

    // The Edge Functions, run here in Node from the same code Supabase runs
    const functions = {};
    const fnDir = path.join(ROOT, 'supabase', 'functions');
    const bundle = path.join(require('os').tmpdir(), `${id}-functions.cjs`);
    execFileSync('npx', ['esbuild', path.join(fnDir, '_shared', 'handlers.ts'), '--bundle', '--platform=node', '--format=cjs', `--outfile=${bundle}`, '--log-level=error'], { cwd: ROOT });
    const handlers = require(bundle);
    const env = { url, serviceKey, anonKey, siteUrl: site, emailApi: `${url}/email-standin`, emailKey: emailOff ? '' : 'local-test-only', emailFrom: 'Voice Verses Online <serving@voiceverses.example>' };
    for (const [name, h] of Object.entries(handlers.HANDLERS)) functions[name] = (req) => h(req, env);

    const gw = gateway({ authPort, restPort, storagePort, functions, staticDir, mails });
    await new Promise((r) => gw.listen(gwPort, '127.0.0.1', r));
    servers.push(gw);

    const mailsTo = (email) => mails.filter((m) => m.to.includes(email.toLowerCase()));
    const codeFor = async (email, after = 0) => {
      for (let i = 0; i < 100; i++) {
        const m = mailsTo(email).filter((x) => x.at >= after && x.code).pop();
        if (m) return m.code;
        await sleep(100);
      }
      throw new Error(`No code emailed to ${email}`);
    };
    const mailFor = async (email, after = 0) => {
      for (let i = 0; i < 100; i++) {
        const m = mailsTo(email).filter((x) => x.at >= after).pop();
        if (m) return m;
        await sleep(100);
      }
      throw new Error(`No email to ${email}`);
    };
    return { url, site, anonKey, serviceKey, mails: () => mails, mailsTo, codeFor, mailFor, psql, stop, logs: () => execFileSync('sh', ['-c', `docker logs --tail 40 ${names.auth} 2>&1`], { encoding: 'utf8' }) };
  } catch (e) {
    await stop();
    throw e;
  }
}

module.exports = { start, sign };
