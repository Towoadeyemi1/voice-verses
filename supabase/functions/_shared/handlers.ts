// Voice Verses Online's Edge Functions (D53). Plain fetch only, so the same code runs on Supabase
// (Deno, supabase/functions/<name>/index.ts) and in the tests (Node, tools/e2e/online-stack.cjs).
//
// invite: sends the invitation emails for people a leader or admin has already added as invited.
// The person asking is checked by Auth with their own token, and their own token reads the people
// and emails through the database's rules, so they can only invite people they may see the email
// of (D53). Only then does the service key ask Auth to send the email.

export interface Env {
  /** The project's own address */
  url: string;
  serviceKey: string;
  anonKey: string;
  siteUrl: string;
}

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'authorization, apikey, content-type, x-client-info',
  'access-control-allow-methods': 'POST, OPTIONS',
};

const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'content-type': 'application/json' } });

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX = 100;

export type InviteResult = { member_id: string; sent: 'invitation' | 'code' | 'not-sent'; why?: string };

export async function invite(req: Request, env: Env): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  if (req.method !== 'POST') return reply(405, { error: 'Use POST' });
  const auth = req.headers.get('authorization') ?? '';
  if (!/^Bearer\s+\S+$/.test(auth)) return reply(401, { error: 'Sign in first.' });

  let body: { church_id?: unknown; member_ids?: unknown };
  try {
    body = await req.json();
  } catch {
    return reply(400, { error: 'Send church_id and member_ids.' });
  }
  const church = String(body.church_id ?? '');
  const ids = Array.isArray(body.member_ids) ? body.member_ids.map(String) : [];
  if (!UUID.test(church) || !ids.length || ids.length > MAX || !ids.every((i) => UUID.test(i))) {
    return reply(400, { error: `Send church_id and between 1 and ${MAX} member_ids.` });
  }

  // Who is asking: Auth checks the token
  const asUser = { authorization: auth, apikey: env.anonKey };
  const meRes = await fetch(`${env.url}/auth/v1/user`, { headers: asUser });
  if (!meRes.ok) return reply(401, { error: 'Sign in again.' });
  const me = (await meRes.json()) as { id: string };

  // What they may see, through the database's rules with their own token
  const rest = async <T>(q: string): Promise<T> => {
    const r = await fetch(`${env.url}/rest/v1/${q}`, { headers: { ...asUser, accept: 'application/json' } });
    if (!r.ok) throw new Error(`The database said ${r.status}`);
    return (await r.json()) as T;
  };
  const [churches, mine, people] = await Promise.all([
    rest<{ name: string }[]>(`churches?select=name&id=eq.${church}`),
    rest<{ name: string; status: string }[]>(`members?select=name,status&church_id=eq.${church}&user_id=eq.${me.id}`),
    rest<{ id: string; name: string; status: string; member_contacts: { email: string | null } | { email: string | null }[] | null }[]>(
      `members?select=id,name,status,member_contacts(email)&church_id=eq.${church}&id=in.(${ids.join(',')})`,
    ),
  ]);
  if (!churches.length || mine[0]?.status !== 'joined') return reply(403, { error: 'Only people in the church can invite to it.' });

  const results: InviteResult[] = [];
  for (const id of ids) {
    const person = people.find((p) => p.id === id);
    const contact = Array.isArray(person?.member_contacts) ? person?.member_contacts[0] : person?.member_contacts;
    const email = contact?.email ?? null;
    if (!person || !email) {
      results.push({ member_id: id, sent: 'not-sent', why: person ? 'No email' : 'Not someone you can invite' });
      continue;
    }
    if (person.status !== 'invited') {
      results.push({ member_id: id, sent: 'not-sent', why: 'Already joined' });
      continue;
    }
    const data = { church_name: churches[0].name, invited_by: mine[0].name };
    const sent = await fetch(`${env.url}/auth/v1/invite`, {
      method: 'POST',
      headers: { authorization: `Bearer ${env.serviceKey}`, apikey: env.serviceKey, 'content-type': 'application/json' },
      body: JSON.stringify({ email, data }),
    });
    if (sent.ok) {
      results.push({ member_id: id, sent: 'invitation' });
      continue;
    }
    // Someone who already has Voice Verses Online (another church, or asked before): a sign-in code,
    // and the invitation is theirs when they sign in with it
    const code = await fetch(`${env.url}/auth/v1/otp`, {
      method: 'POST',
      headers: { apikey: env.anonKey, 'content-type': 'application/json' },
      body: JSON.stringify({ email, create_user: false }),
    });
    results.push(code.ok ? { member_id: id, sent: 'code' } : { member_id: id, sent: 'not-sent', why: 'The email could not be sent. Try again in a minute.' });
  }
  return reply(200, { results });
}


// ---------------------------------------------------------------------------------------------
// notify (D55): emails what Voice Verses Online already shows in the app, to the people who chose
// email: a leader's requests to serve (with I'll be there / I can't), a team message and its
// reminder, a swap asked for, and a swap taken. Who may send each is checked with the person's own
// token, through the database's rules; only then does the service key read the email addresses it
// needs and note what was emailed. The email service is the church's own choice, any service with
// Resend's simple API (VV_EMAIL_KEY and VV_EMAIL_FROM; VV_EMAIL_API for another address). Without
// a key nothing is emailed and the app says so: everything is still in the app.

export interface NotifyEnv extends Env {
  emailApi?: string;
  emailKey?: string;
  emailFrom?: string;
}

export type NotifyResult = { member_id: string; sent: 'email' | 'not-sent'; why?: string };

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** "Sunday 13 December, 9:00" in the church's own time zone */
function when(iso: string, timeZone: string): string {
  const d = new Date(iso);
  try {
    const day = new Intl.DateTimeFormat('en-GB', { timeZone, weekday: 'long', day: 'numeric', month: 'long' }).format(d);
    const time = new Intl.DateTimeFormat('en-GB', { timeZone, hour: 'numeric', minute: '2-digit' }).format(d);
    return `${day.replace(',', '')}, ${time}`;
  } catch {
    return d.toUTCString().slice(0, 22);
  }
}

/** One email, plain and simple: a few lines and up to two buttons */
export function emailBody(church: string, lines: string[], buttons: { label: string; href: string }[], settings: string) {
  const text = [...lines, '', ...buttons.map((b) => `${b.label}: ${b.href}`), '', `Choose how you hear from ${church}: ${settings}`].join('\n');
  const html = `<!doctype html><html><body style="margin:0;background:#f6f3ee;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#1f1b16">
<div style="max-width:520px;margin:0 auto;padding:24px">
<p style="font-size:14px;color:#5c544a;margin:0 0 12px">${esc(church)} · Voice Verses Online</p>
${lines.map((l, i) => `<p style="font-size:${i === 0 ? 20 : 16}px;line-height:1.45;margin:0 0 10px${i === 0 ? ';font-weight:600' : ''}">${esc(l)}</p>`).join('\n')}
<p style="margin:18px 0">${buttons.map((b, i) => `<a href="${esc(b.href)}" style="display:inline-block;padding:12px 18px;margin:0 8px 8px 0;border-radius:8px;font-size:16px;text-decoration:none;${i === 0 ? 'background:#1d6b3a;color:#ffffff' : 'background:#ffffff;color:#1f1b16;border:1px solid #b9ae9f'}">${esc(b.label)}</a>`).join('')}</p>
<p style="font-size:13px;color:#5c544a;margin:24px 0 0"><a href="${esc(settings)}" style="color:#5c544a">Choose how you hear from ${esc(church)}</a></p>
</div></body></html>`;
  return { text, html };
}

export async function notify(req: Request, env: NotifyEnv): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  if (req.method !== 'POST') return reply(405, { error: 'Use POST' });
  const auth = req.headers.get('authorization') ?? '';
  if (!/^Bearer\s+\S+$/.test(auth)) return reply(401, { error: 'Sign in first.' });
  let body: { kind?: unknown; id?: unknown; ids?: unknown; unread_only?: unknown; month?: unknown; from?: unknown; to?: unknown; places?: unknown; keeps_until?: unknown; event?: unknown; member?: unknown; step?: unknown };
  try {
    body = await req.json();
  } catch {
    return reply(400, { error: 'Send kind and id.' });
  }
  const kind = String(body.kind ?? '');
  const ids = (Array.isArray(body.ids) ? body.ids : [body.id]).map(String).filter((i) => UUID.test(i));
  if (!['requests', 'message', 'swap', 'swap-taken', 'check', 'moved', 'cant'].includes(kind) || !ids.length || ids.length > MAX) {
    return reply(400, { error: 'Send kind (requests, message, swap, swap-taken, check, moved or cant) and the ids.' });
  }
  const eventId = String(body.event ?? '');
  const memberId = String(body.member ?? '');
  const stepId = String(body.step ?? '');
  if (kind === 'cant' && (!UUID.test(eventId) || !UUID.test(memberId) || !/^[\w-]{1,40}$/.test(stepId))) return reply(400, { error: 'Send the service, the person and the step.' });
  const fromTeam = String(body.from ?? '');
  const toTeam = String(body.to ?? '');
  const handedBack = (Array.isArray(body.places) ? body.places : []).map(String).filter((i) => UUID.test(i)).slice(0, MAX);
  const keepsUntil = /^\d{4}-\d{2}-\d{2}$/.test(String(body.keeps_until ?? '')) ? String(body.keeps_until) : null;
  if (kind === 'moved' && (!UUID.test(fromTeam) || !UUID.test(toTeam))) return reply(400, { error: 'Send the team they moved from and to.' });
  const month = String(body.month ?? '');
  if (kind === 'check' && !/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return reply(400, { error: 'Send the month as YYYY-MM.' });

  const asUser = { authorization: auth, apikey: env.anonKey };
  const meRes = await fetch(`${env.url}/auth/v1/user`, { headers: asUser });
  if (!meRes.ok) return reply(401, { error: 'Sign in again.' });
  const me = (await meRes.json()) as { id: string };
  const asService = { authorization: `Bearer ${env.serviceKey}`, apikey: env.serviceKey };
  const get = async <T>(q: string, service = false): Promise<T> => {
    const r = await fetch(`${env.url}/rest/v1/${q}`, { headers: { ...(service ? asService : asUser), accept: 'application/json' } });
    if (!r.ok) throw new Error(`The database said ${r.status}`);
    return (await r.json()) as T;
  };
  const patch = (q: string, row: Record<string, unknown>) =>
    fetch(`${env.url}/rest/v1/${q}`, { method: 'PATCH', headers: { ...asService, 'content-type': 'application/json', prefer: 'return=minimal' }, body: JSON.stringify(row) });

  type Person = { id: string; name: string; status: string; hear_by_email: boolean; user_id: string | null; member_contacts: { email: string | null } | { email: string | null }[] | null };
  const emailOf = (p: Person) => {
    const c = Array.isArray(p.member_contacts) ? p.member_contacts[0] : p.member_contacts;
    return c?.email ?? null;
  };
  const people = async (memberIds: string[]) =>
    memberIds.length
      ? get<Person[]>(`members?select=id,name,status,hear_by_email,user_id,member_contacts(email)&id=in.(${[...new Set(memberIds)].join(',')})`, true)
      : [];
  const site = env.siteUrl.replace(/\/?$/, '/');
  const link = (route: string) => `${site}#${route}`;
  const settings = link('/online/me');

  const results: NotifyResult[] = [];
  const send = async (person: Person | undefined, memberId: string, church: string, subject: string, lines: string[], buttons: { label: string; href: string }[]) => {
    if (!person) return results.push({ member_id: memberId, sent: 'not-sent', why: 'Not found' });
    const email = emailOf(person);
    if (!person.hear_by_email) return results.push({ member_id: memberId, sent: 'not-sent', why: 'Chose the app only' });
    if (!email) return results.push({ member_id: memberId, sent: 'not-sent', why: 'No email' });
    if (!env.emailKey || !env.emailFrom) return results.push({ member_id: memberId, sent: 'not-sent', why: 'Email isn’t set up yet' });
    const { text, html } = emailBody(church, lines, buttons, settings);
    const r = await fetch(env.emailApi || 'https://api.resend.com/emails', {
      method: 'POST',
      headers: { authorization: `Bearer ${env.emailKey}`, 'content-type': 'application/json' },
      body: JSON.stringify({ from: env.emailFrom, to: [email], subject, text, html }),
    }).catch(() => null);
    results.push(r?.ok ? { member_id: memberId, sent: 'email' } : { member_id: memberId, sent: 'not-sent', why: 'The email could not be sent. Try again in a minute.' });
    return r?.ok;
  };

  type Church = { id: string; name: string; time_zone: string };
  const churchOf = async (id: string) => (await get<Church[]>(`churches?select=id,name,time_zone&id=eq.${id}`))[0];
  const myMember = async (church: string) =>
    (await get<{ id: string; name: string; role: string }[]>(`members?select=id,name,role&church_id=eq.${church}&user_id=eq.${me.id}&status=eq.joined`))[0];

  try {
    if (kind === 'requests') {
      // Places this leader asked: each person gets one email listing theirs
      type P = { id: string; church_id: string; member_id: string; status: string; asked_by: string | null; events: { title: string; starts_at: string }; positions: { name: string }; teams: { name: string } };
      const places = await get<P[]>(`assignments?select=id,church_id,member_id,status,asked_by,events(title,starts_at),positions(name),teams(name)&id=in.(${ids.join(',')})&status=eq.asked`);
      if (!places.length) return reply(200, { results });
      const church = await churchOf(places[0].church_id);
      const mine = await myMember(places[0].church_id);
      const asked = places.filter((p) => p.church_id === church.id && p.asked_by === mine?.id);
      const who = await people(asked.map((p) => p.member_id));
      for (const memberId of [...new Set(asked.map((p) => p.member_id))]) {
        const theirs = asked.filter((p) => p.member_id === memberId);
        const first = theirs[0];
        const lines = [
          theirs.length === 1 ? `${mine!.name} asks: ${first.positions.name} on ${when(first.events.starts_at, church.time_zone)}` : `${mine!.name} asks you to serve ${theirs.length} times`,
          ...theirs.map((p) => `${p.events.title} · ${p.positions.name} · ${when(p.events.starts_at, church.time_zone)} · ${p.teams.name}`),
          'Answer in Voice Verses Online, or with the buttons here.',
        ];
        const buttons =
          theirs.length === 1
            ? [{ label: 'I’ll be there', href: link(`/online?answer=${first.id}&coming=yes`) }, { label: 'I can’t', href: link(`/online?answer=${first.id}&coming=no`) }]
            : [{ label: 'Answer them', href: link('/online') }];
        await send(who.find((x) => x.id === memberId), memberId, church.name, `${first.teams.name}: can you serve?`, lines, buttons);
      }
    } else if (kind === 'message') {
      // The writer, the team's leaders or an admin; to everyone it went to not yet emailed (or, for a reminder, not yet read)
      // (or, for a group's message, the writer or an admin)
      type M = { id: string; church_id: string; team_id: string | null; group_id: string | null; author_id: string | null; body: string; reply_to: string | null; event_id: string | null; ask_coming: boolean; teams: { name: string } | null; groups: { name: string } | null };
      const msg = (await get<M[]>(`messages?select=id,church_id,team_id,group_id,author_id,body,reply_to,event_id,ask_coming,teams(name),groups(name)&id=eq.${ids[0]}`))[0];
      if (!msg) return reply(403, { error: 'That message isn’t one you can send.' });
      const mine = await myMember(msg.church_id);
      const leads = mine && msg.team_id ? (await get<unknown[]>(`team_members?select=member_id&team_id=eq.${msg.team_id}&member_id=eq.${mine.id}&is_leader=eq.true`)).length > 0 : false;
      const named = msg.teams?.name ?? msg.groups?.name ?? 'Your church';
      if (!mine || !(msg.author_id === mine.id || leads || mine.role !== 'member')) return reply(403, { error: 'Only the writer or the team’s leaders send it by email.' });
      const reminder = body.unread_only === true;
      const rec = await get<{ member_id: string; read_at: string | null; emailed_at: string | null }[]>(`message_recipients?select=member_id,read_at,emailed_at&message_id=eq.${msg.id}`, true);
      const to = rec.filter((r) => (reminder ? !r.read_at : !r.emailed_at)).map((r) => r.member_id);
      const church = await churchOf(msg.church_id);
      const who = await people(to);
      const author = msg.author_id === mine.id ? mine.name : (await people(msg.author_id ? [msg.author_id] : []))[0]?.name ?? named;
      const route = msg.team_id ? `/online/messages?team=${msg.team_id}&m=${msg.reply_to ?? msg.id}` : `/online/messages?m=${msg.reply_to ?? msg.id}`;
      for (const memberId of to) {
        const ok = await send(
          who.find((x) => x.id === memberId),
          memberId,
          church.name,
          `${reminder ? 'Reminder: ' : ''}${author} · ${named}`,
          [`${author}${msg.reply_to ? ' replied' : ''}:`, msg.body, ...(msg.ask_coming ? ['Say whether you’re coming in Voice Verses Online.'] : [])],
          [{ label: msg.ask_coming ? 'Say if I’m coming' : 'Open the message', href: link(route) }],
        );
        if (ok) await patch(`message_recipients?message_id=eq.${msg.id}&member_id=eq.${memberId}`, { emailed_at: new Date().toISOString() });
      }
      if (reminder) await patch(`messages?id=eq.${msg.id}`, { reminded_at: new Date().toISOString() });
    } else if (kind === 'moved') {
      // Someone moved between teams: both teams' leaders are told (D58). Only an admin, or someone
      // who leads both teams, moves people, so only they tell the leaders.
      type T = { id: string; church_id: string; name: string };
      const teams = await get<T[]>(`teams?select=id,church_id,name&id=in.(${fromTeam},${toTeam})`);
      const from = teams.find((t) => t.id === fromTeam);
      const to = teams.find((t) => t.id === toTeam);
      if (!from || !to || from.church_id !== to.church_id) return reply(403, { error: 'Only an admin, or someone who leads both teams, tells the leaders.' });
      const mine = await myMember(from.church_id);
      const leaders = await get<{ team_id: string; member_id: string }[]>(`team_members?select=team_id,member_id&team_id=in.(${fromTeam},${toTeam})&is_leader=eq.true`, true);
      const leadsBoth = !!mine && [fromTeam, toTeam].every((t) => leaders.some((l) => l.team_id === t && l.member_id === mine.id));
      if (!mine || !(mine.role !== 'member' || leadsBoth)) return reply(403, { error: 'Only an admin, or someone who leads both teams, tells the leaders.' });
      const church = await churchOf(from.church_id);
      const person = (await people([ids[0]]))[0];
      if (!person) return reply(400, { error: 'That person isn’t in the church.' });
      const position = (await get<{ positions: { name: string } }[]>(`member_positions?select=positions(name)&team_id=eq.${toTeam}&member_id=eq.${person.id}`, true))[0]?.positions.name;
      type P = { id: string; team_id: string; member_id: string | null; events: { starts_at: string } };
      const opened = handedBack.length ? (await get<P[]>(`assignments?select=id,team_id,member_id,events(starts_at)&id=in.(${handedBack.join(',')})`, true)).filter((p) => p.team_id === fromTeam && !p.member_id) : [];
      const dates = opened.map((p) => when(p.events.starts_at, church.time_zone).split(', ').slice(0, 1).join('')).join(', ');
      const day = keepsUntil ? when(`${keepsUntil}T12:00:00Z`, 'UTC').split(', ')[0] : '';
      const tell = leaders.filter((l) => l.member_id !== mine.id);
      const who = await people(tell.map((l) => l.member_id));
      for (const l of tell.filter((x, i) => tell.findIndex((y) => y.member_id === x.member_id) === i)) {
        const leadsFrom = tell.some((x) => x.member_id === l.member_id && x.team_id === fromTeam);
        const lines = leadsFrom
          ? [
              `${mine.name} moved ${person.name} from ${from.name} to ${to.name}.`,
              opened.length
                ? `${person.name}’s ${opened.length === 1 ? 'date' : `${opened.length} dates`} in ${from.name} ${opened.length === 1 ? 'is' : 'are'} open for you now: ${dates}.`
                : keepsUntil
                  ? `${person.name} keeps the ${from.name} dates already planned, until ${day}, then leaves ${from.name}.`
                  : `${person.name} had no dates planned in ${from.name}.`,
              `What ${person.name} served stays with them.`,
            ]
          : [`${mine.name} moved ${person.name} to ${to.name}${position ? ` (${position})` : ''}.`, `${person.name} can be asked to serve on ${to.name} now.`];
        await send(
          who.find((x) => x.id === l.member_id),
          l.member_id,
          church.name,
          leadsFrom ? `${person.name} moves to ${to.name}` : `${person.name} joins ${to.name}`,
          lines,
          [{ label: 'Open who serves when', href: link(`/online/teams/${leadsFrom ? fromTeam : toTeam}`) }],
        );
      }
    } else if (kind === 'cant') {
      // "Can't do this one" on a checklist (D59): the list's leaders are told at once. Only the one
      // who marked it can't tells them, and only for a mark that is there now.
      type L = { id: string; church_id: string; name: string; team_id: string | null; group_id: string | null; made_by: string | null; steps: { id: string; text: string }[] };
      const list = (await get<L[]>(`checklists?select=id,church_id,name,team_id,group_id,made_by,steps&id=eq.${ids[0]}`))[0];
      if (!list) return reply(403, { error: 'Only the person who said it can’t be done tells the leaders.' });
      const mine = await myMember(list.church_id);
      type M = { state: string; note: string | null; marked_by: string | null };
      const mark = (await get<M[]>(`checklist_marks?select=state,note,marked_by&checklist_id=eq.${list.id}&event_id=eq.${eventId}&member_id=eq.${memberId}&step_id=eq.${encodeURIComponent(stepId)}`, true))[0];
      if (!mine || !mark || mark.state !== 'cant' || mark.marked_by !== mine.id) return reply(403, { error: 'Only the person who said it can’t be done tells the leaders.' });
      const church = await churchOf(list.church_id);
      const event = (await get<{ title: string; starts_at: string }[]>(`events?select=title,starts_at&id=eq.${eventId}&church_id=eq.${list.church_id}`, true))[0];
      const step = list.steps.find((x) => x.id === stepId);
      const person = (await people([memberId]))[0];
      if (!event || !step || !person) return reply(400, { error: 'That step or service isn’t there now.' });
      let tell: string[] = [];
      if (list.team_id) tell = (await get<{ member_id: string }[]>(`team_members?select=member_id&team_id=eq.${list.team_id}&is_leader=eq.true`, true)).map((x) => x.member_id);
      if (!tell.length && list.made_by) tell = [list.made_by];
      if (!tell.length) tell = (await get<{ id: string }[]>(`members?select=id&church_id=eq.${list.church_id}&role=in.(super_admin,admin)&status=eq.joined`, true)).map((x) => x.id);
      tell = [...new Set(tell)].filter((x) => x !== mine.id && x !== memberId);
      const who = await people(tell);
      const by = mine.id === memberId ? '' : ` (marked by ${mine.name})`;
      for (const id of tell) {
        await send(
          who.find((x) => x.id === id),
          id,
          church.name,
          `${person.name} can’t: ${step.text}`,
          [`${list.name} · ${event.title}, ${when(event.starts_at, church.time_zone)}`, `${person.name} can’t do “${step.text}”${by}.`, `Why: ${mark.note ?? 'not given'}`],
          [{ label: 'Open serving today', href: link('/online/today') }],
        );
      }
    } else if (kind === 'check') {
      // A team's leader asks everyone to check their away days for a month (or reminds those who
      // haven't). The database checks it is the team's leader and says whom to tell.
      type T = { id: string; church_id: string; name: string; plan_day: number | null };
      const team = (await get<T[]>(`teams?select=id,church_id,name,plan_day&id=eq.${ids[0]}`))[0];
      if (!team) return reply(403, { error: 'Only the team’s leaders ask the team to check a month.' });
      const before = (await get<unknown[]>(`month_asks?select=team_id&team_id=eq.${team.id}&month=eq.${month}-01`)).length > 0;
      const r = await fetch(`${env.url}/rest/v1/rpc/ask_to_check`, {
        method: 'POST',
        headers: { ...asUser, 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify({ team: team.id, month: `${month}-01` }),
      });
      if (!r.ok) return reply(r.status === 400 ? 400 : 403, { error: ((await r.json().catch(() => ({}))) as { message?: string }).message ?? 'Only the team’s leaders ask the team to check a month.' });
      const to = (await r.json()) as string[];
      const church = await churchOf(team.church_id);
      const mine = await myMember(team.church_id);
      const who = await people(to);
      const name = monthWords(month);
      const plan = team.plan_day ? `${mine?.name ?? 'Your leader'} plans ${name} on the ${ordinal(team.plan_day)}.` : `${mine?.name ?? 'Your leader'} plans ${name} soon.`;
      for (const memberId of to) {
        await send(
          who.find((x) => x.id === memberId),
          memberId,
          church.name,
          `${before ? 'Reminder: ' : ''}${team.name}: check your away days for ${name}`,
          [`Are you away any day in ${name}?`, plan, 'Add the days you’re away, then press “I’ve checked”. Nobody sees why, unless you share it.'],
          [{ label: `Check ${name}`, href: link(`/online?check=${month}`) }],
        );
      }
    } else {
      // Swaps: the person who asked tells those who can take it; the person who took it tells whom it concerns
      type S = { id: string; church_id: string; team_id: string; asked_by: string; offered_to: string | null; taken_by: string | null; state: string; note: string | null; assignment_id: string; kind: string; for_member: string | null; teams: { name: string } };
      const swap = (await get<S[]>(`swaps?select=id,church_id,team_id,asked_by,offered_to,taken_by,state,note,assignment_id,kind,for_member,teams(name)&id=eq.${ids[0]}`))[0];
      const mine = swap && (await myMember(swap.church_id));
      if (!swap || !mine) return reply(403, { error: 'That swap isn’t one you can send.' });
      type A = { id: string; position_id: string; event_id: string; member_id: string | null; asked_by: string | null; events: { title: string; starts_at: string }; positions: { name: string } };
      const place = (await get<A[]>(`assignments?select=id,position_id,event_id,member_id,asked_by,events(title,starts_at),positions(name)&id=eq.${swap.assignment_id}`, true))[0];
      const church = await churchOf(swap.church_id);
      const what = `${place.positions.name} on ${when(place.events.starts_at, church.time_zone)}`;
      if (kind === 'swap') {
        // For someone without a phone, only an admin or the team's leader sends it
        const noPhone = (await get<{ id: string }[]>(`members?select=id&id=eq.${swap.asked_by}&user_id=is.null`)).length > 0;
        const leadsTeam = (await get<unknown[]>(`team_members?select=member_id&team_id=eq.${swap.team_id}&member_id=eq.${mine.id}&is_leader=eq.true`)).length > 0;
        const speaksFor = noPhone && (leadsTeam || mine.role !== 'member');
        if (swap.state !== 'open' || (swap.asked_by !== mine.id && !speaksFor)) return reply(403, { error: 'Only the person who asked sends their swap.' });
        const holders = await get<{ member_id: string }[]>(`member_positions?select=member_id&team_id=eq.${swap.team_id}&position_id=eq.${place.position_id}`, true);
        const busy = new Set((await get<{ member_id: string }[]>(`assignments?select=member_id&event_id=eq.${place.event_id}&status=in.(asked,yes)`, true)).map((x) => x.member_id));
        const to = swap.offered_to ? [swap.offered_to] : holders.map((h) => h.member_id).filter((m) => m !== swap.asked_by && !busy.has(m));
        const who = await people([...to, swap.asked_by, ...(swap.for_member ? [swap.for_member] : [])]);
        const asker = who.find((x) => x.id === swap.asked_by)?.name ?? 'Someone';
        const missing = swap.for_member ? who.find((x) => x.id === swap.for_member)?.name ?? 'Someone' : null;
        for (const memberId of to) {
          const p = who.find((x) => x.id === memberId);
          if (p?.status !== 'joined') continue;
          if (swap.kind === 'stand_in')
            await send(p, memberId, church.name, `Can you stand in on ${place.positions.name} now?`, [`${asker} asks: can you stand in on ${place.positions.name} now?`, `${missing} isn’t here yet for ${place.events.title} at ${when(place.events.starts_at, church.time_zone).split(', ').pop()}.`, ...(swap.note ? [`${asker}: “${swap.note}”`] : [])], [{ label: 'I’ll stand in', href: link(`/online?swap=${swap.id}`) }]);
          else
            await send(p, memberId, church.name, `Can you take ${place.positions.name} for ${asker}?`, [`Can you take ${what} for ${asker}?`, `${place.events.title} · ${swap.teams.name}`, ...(swap.note ? [`${asker}: “${swap.note}”`] : [])], [{ label: 'I’ll take it', href: link(`/online?swap=${swap.id}`) }]);
        }
      } else {
        if (swap.state !== 'taken' || swap.taken_by !== mine.id) return reply(403, { error: 'Only the person who took it sends this.' });
        const to = [...new Set([swap.asked_by, place.asked_by, swap.for_member].filter((x): x is string => !!x && x !== mine.id))];
        const who = await people(to);
        for (const memberId of to) {
          if (swap.kind === 'stand_in' && memberId === swap.for_member)
            await send(who.find((x) => x.id === memberId), memberId, church.name, `${mine.name} is standing in for you`, [`${mine.name} is standing in for you on ${what}.`, `${place.events.title} · ${swap.teams.name}`, 'If you’re on your way, tell your leader.'], [{ label: 'Open Voice Verses Online', href: link('/online') }]);
          else
            await send(who.find((x) => x.id === memberId), memberId, church.name, swap.kind === 'stand_in' ? `${mine.name} is standing in on ${place.positions.name}` : `${mine.name} swapped ${place.positions.name}`, [swap.kind === 'stand_in' ? `${mine.name} is standing in on ${what}, and is here.` : `${mine.name} is now on ${what}.`, `${place.events.title} · ${swap.teams.name}`, 'Who serves when has changed by itself.'], [{ label: 'Open who serves when', href: link(`/online/teams/${swap.team_id}`) }]);
        }
      }
    }
  } catch (e) {
    return reply(502, { error: 'Voice Verses Online didn’t answer. Try again in a minute.', detail: String(e) });
  }
  return reply(200, { results });
}

// ---------------------------------------------------------------------------------------------
// calendar (D56): each person's serving days as a calendar their phone keeps up with. The link
// carries a long private token (made by calendar_link()); the calendar app can't sign in, so the
// function is deployed without the sign-in check and the service key reads only that person's
// places. Asked and yes places, from two months back; a new link stops the old one.

const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const monthWords = (month: string) => MONTH_NAMES[Number(month.slice(5, 7)) - 1] ?? month;
export const ordinal = (n: number) => `${n}${n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th'}`;

export interface CalendarPlace {
  id: string;
  status: string;
  title: string;
  startsAt: string;
  endsAt: string | null;
  position: string;
  team: string;
}

const icsText = (s: string) => s.replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/([,;])/g, '\\$1');
const icsTime = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
/** Lines longer than 75 bytes go on to the next line, as calendars expect */
function fold(line: string): string {
  const out: string[] = [];
  let cur = '';
  for (const ch of line) {
    if (new TextEncoder().encode(cur + ch).length > (out.length ? 74 : 75)) {
      out.push(cur);
      cur = '';
    }
    cur += ch;
  }
  out.push(cur);
  return out.join('\r\n ');
}

/** The calendar file for one person: each place they were asked for or said yes to */
export function icsFor(church: string, person: string, places: CalendarPlace[], now = new Date()): string {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Voice Verses//Online//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${icsText(`Serving at ${church}`)}`,
    'REFRESH-INTERVAL;VALUE=DURATION:PT6H',
    'X-PUBLISHED-TTL:PT6H',
  ];
  for (const p of places) {
    const start = new Date(p.startsAt);
    const end = p.endsAt ? new Date(p.endsAt) : new Date(start.getTime() + 90 * 60_000);
    const asked = p.status === 'asked';
    lines.push(
      'BEGIN:VEVENT',
      `UID:${p.id}@voiceverses.online`,
      `DTSTAMP:${icsTime(now)}`,
      `DTSTART:${icsTime(start)}`,
      `DTEND:${icsTime(end)}`,
      `SUMMARY:${icsText(`${asked ? 'Asked: ' : ''}${p.position} · ${p.title}`)}`,
      `DESCRIPTION:${icsText(`${person}: ${p.position}, ${p.team}. ${asked ? 'You haven’t answered yet: answer in Voice Verses Online.' : 'You said you’ll be there.'}`)}`,
      `STATUS:${asked ? 'TENTATIVE' : 'CONFIRMED'}`,
      'END:VEVENT',
    );
  }
  lines.push('END:VCALENDAR');
  return lines.map(fold).join('\r\n') + '\r\n';
}

export async function calendar(req: Request, env: Env): Promise<Response> {
  const text = (status: number, body: string) => new Response(body, { status, headers: { 'content-type': 'text/plain; charset=utf-8' } });
  if (req.method !== 'GET' && req.method !== 'HEAD') return text(405, 'Use GET');
  const token = new URL(req.url).searchParams.get('t') ?? '';
  if (!/^[0-9a-f]{64}$/.test(token)) return text(404, 'This calendar link isn’t right. Copy it again from Voice Verses Online.');
  const asService = { authorization: `Bearer ${env.serviceKey}`, apikey: env.serviceKey, accept: 'application/json' };
  const get = async <T>(q: string): Promise<T> => {
    const r = await fetch(`${env.url}/rest/v1/${q}`, { headers: asService });
    if (!r.ok) throw new Error(`The database said ${r.status}`);
    return (await r.json()) as T;
  };
  try {
    const link = (await get<{ member_id: string; church_id: string }[]>(`calendar_links?select=member_id,church_id&token=eq.${token}`))[0];
    if (!link) return text(404, 'This calendar link has been replaced. Copy the new one from Voice Verses Online.');
    const church = (await get<{ name: string }[]>(`churches?select=name&id=eq.${link.church_id}`))[0];
    const person = (await get<{ name: string; status: string }[]>(`members?select=name,status&id=eq.${link.member_id}`))[0];
    if (!church || !person || person.status === 'left') return text(404, 'This calendar link no longer works.');
    const from = new Date(Date.now() - 62 * 86_400_000).toISOString();
    type A = { id: string; status: string; events: { title: string; starts_at: string; ends_at: string | null } | null; positions: { name: string } | null; teams: { name: string } | null };
    const rows = await get<A[]>(
      `assignments?select=id,status,events!inner(title,starts_at,ends_at),positions(name),teams(name)&member_id=eq.${link.member_id}&status=in.(asked,yes)&events.starts_at=gte.${encodeURIComponent(from)}`,
    );
    const places: CalendarPlace[] = rows
      .filter((r) => r.events)
      .map((r) => ({ id: r.id, status: r.status, title: r.events!.title, startsAt: r.events!.starts_at, endsAt: r.events!.ends_at, position: r.positions?.name ?? 'Serving', team: r.teams?.name ?? '' }))
      .sort((a, b) => a.startsAt.localeCompare(b.startsAt));
    return new Response(req.method === 'HEAD' ? null : icsFor(church.name, person.name, places), {
      status: 200,
      headers: { 'content-type': 'text/calendar; charset=utf-8', 'cache-control': 'private, max-age=300', 'content-disposition': 'inline; filename="serving.ics"' },
    });
  } catch {
    return text(502, 'Voice Verses Online didn’t answer. Your calendar will try again by itself.');
  }
}

// ---------------------------------------------------------------------------------------------
// feed (D61): the church's own podcast as podcast apps read it: RSS 2.0 with Apple's tags, which
// Apple Podcasts, Spotify, YouTube Music and Amazon Music all read. Podcast apps can't sign in, so
// the function is deployed without the sign-in check, and reads with the public key through
// podcast_feed(), which shows only published episodes.

export interface FeedEpisode {
  guid: string;
  title: string;
  description: string;
  audioPath: string;
  bytes: number;
  seconds: number;
  publishedAt: string;
  preachedAt: string;
}

export interface Feed {
  title: string;
  author: string;
  description: string;
  language: string;
  category: string;
  subcategory: string | null;
  ownerEmail: string | null;
  coverPath: string | null;
  updatedAt: string | null;
  pageCode: string | null;
  episodes: FeedEpisode[];
}

/** Text as XML carries it (and never a character XML forbids) */
export const xmlText = (s: string) =>
  String(s ?? '')
    .replace(/[^\u0009\u000A\u000D -퟿-�\u{10000}-\u{10FFFF}]/gu, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const two = (n: number) => String(n).padStart(2, '0');
/** "Sun, 06 Dec 2026 12:30:00 GMT", the date podcast feeds use */
export const rssDate = (iso: string) => {
  const d = new Date(iso);
  return `${DAYS[d.getUTCDay()]}, ${two(d.getUTCDate())} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()} ${two(d.getUTCHours())}:${two(d.getUTCMinutes())}:${two(d.getUTCSeconds())} GMT`;
};
/** "41:12" or "1:02:05" */
export const feedDuration = (seconds: number) => {
  const s = Math.max(0, Math.round(seconds));
  const h = Math.floor(s / 3600);
  return h ? `${h}:${two(Math.floor((s % 3600) / 60))}:${two(s % 60)}` : `${Math.floor(s / 60)}:${two(s % 60)}`;
};
/** A file in the public bucket, each part of its path kept safe */
export const publicFile = (projectUrl: string, path: string) => `${projectUrl.replace(/\/$/, '')}/storage/v1/object/public/sermons/${path.split('/').map(encodeURIComponent).join('/')}`;

/** The feed itself */
export function feedXml(feed: Feed, at: { projectUrl: string; siteUrl: string; self: string }): string {
  const site = at.siteUrl.replace(/\/?$/, '/');
  const link = feed.pageCode ? `${site}#/c/${feed.pageCode}` : site;
  const cover = feed.coverPath ? publicFile(at.projectUrl, feed.coverPath) : '';
  const t = xmlText;
  const lines = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:itunes="http://www.itunes.com/dtds/podcast-1.0.dtd" xmlns:content="http://purl.org/rss/1.0/modules/content/" xmlns:atom="http://www.w3.org/2005/Atom">',
    '<channel>',
    `<title>${t(feed.title)}</title>`,
    `<link>${t(link)}</link>`,
    `<atom:link href="${t(at.self)}" rel="self" type="application/rss+xml"/>`,
    `<description>${t(feed.description || feed.title)}</description>`,
    `<language>${t(feed.language)}</language>`,
    `<generator>Voice Verses Online</generator>`,
    ...(feed.updatedAt ? [`<lastBuildDate>${rssDate(feed.updatedAt)}</lastBuildDate>`] : []),
    `<itunes:author>${t(feed.author)}</itunes:author>`,
    `<itunes:summary>${t(feed.description || feed.title)}</itunes:summary>`,
    `<itunes:type>episodic</itunes:type>`,
    `<itunes:explicit>false</itunes:explicit>`,
    feed.subcategory ? `<itunes:category text="${t(feed.category)}"><itunes:category text="${t(feed.subcategory)}"/></itunes:category>` : `<itunes:category text="${t(feed.category)}"/>`,
    ...(feed.ownerEmail ? [`<itunes:owner><itunes:name>${t(feed.author)}</itunes:name><itunes:email>${t(feed.ownerEmail)}</itunes:email></itunes:owner>`] : []),
    ...(cover ? [`<itunes:image href="${t(cover)}"/>`, `<image><url>${t(cover)}</url><title>${t(feed.title)}</title><link>${t(link)}</link></image>`] : []),
  ];
  for (const e of feed.episodes) {
    const audio = publicFile(at.projectUrl, e.audioPath);
    lines.push(
      '<item>',
      `<title>${t(e.title)}</title>`,
      `<description>${t(e.description || e.title)}</description>`,
      `<content:encoded>${t((e.description || e.title).split(/\n{2,}/).map((p) => `<p>${t(p).replace(/\n/g, '<br/>')}</p>`).join(''))}</content:encoded>`,
      `<enclosure url="${t(audio)}" length="${Math.max(0, Math.round(e.bytes))}" type="audio/mpeg"/>`,
      `<guid isPermaLink="false">${t(e.guid)}</guid>`,
      `<pubDate>${rssDate(e.publishedAt || e.preachedAt)}</pubDate>`,
      `<itunes:duration>${feedDuration(e.seconds)}</itunes:duration>`,
      `<itunes:episodeType>full</itunes:episodeType>`,
      `<itunes:explicit>false</itunes:explicit>`,
      `<itunes:author>${t(feed.author)}</itunes:author>`,
      ...(cover ? [`<itunes:image href="${t(cover)}"/>`] : []),
      '</item>',
    );
  }
  lines.push('</channel>', '</rss>', '');
  return lines.join('\n');
}

export async function feed(req: Request, env: Env): Promise<Response> {
  const text = (status: number, body: string) => new Response(body, { status, headers: { 'content-type': 'text/plain; charset=utf-8', 'access-control-allow-origin': '*' } });
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET, HEAD, OPTIONS' } });
  if (req.method !== 'GET' && req.method !== 'HEAD') return text(405, 'Use GET');
  const url = new URL(req.url);
  const code = (url.searchParams.get('p') ?? '').toLowerCase();
  if (!/^[a-z0-9]{12,32}$/.test(code)) return text(404, 'This podcast link isn’t right. Copy it again from Voice Verses.');
  try {
    const r = await fetch(`${env.url}/rest/v1/rpc/podcast_feed`, {
      method: 'POST',
      headers: { authorization: `Bearer ${env.anonKey}`, apikey: env.anonKey, 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({ code }),
    });
    if (!r.ok) throw new Error(`${r.status}`);
    const data = (await r.json()) as Feed | null;
    if (!data) return text(404, 'There is no podcast at this link.');
    const self = `${env.url.replace(/\/$/, '')}/functions/v1/feed?p=${code}`;
    const body = feedXml(data, { projectUrl: env.url, siteUrl: env.siteUrl, self });
    return new Response(req.method === 'HEAD' ? null : body, {
      status: 200,
      headers: { 'content-type': 'application/rss+xml; charset=utf-8', 'cache-control': 'public, max-age=300', 'access-control-allow-origin': '*' },
    });
  } catch {
    return text(502, 'Voice Verses Online didn’t answer. Podcast apps will try again by themselves.');
  }
}

export const HANDLERS = { invite, notify, calendar, feed } as Record<string, (req: Request, env: NotifyEnv) => Promise<Response>>;
