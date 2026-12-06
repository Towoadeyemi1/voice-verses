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

export const HANDLERS = { invite };
