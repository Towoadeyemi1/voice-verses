/**
 * Checks Voice Verses Online's own code in Node (D53): invitations read from any pasted list, the
 * services a booth sends (8 weeks, never samples or templates, only names, times, types and run sheets), and
 * problems said in words. Who may see and change what is checked in the database (CHECK 26); the
 * pages in tools/e2e/online-start.cjs. CI CHECK 27:
 *   npx esbuild tools/checks/online-check.ts --bundle --platform=node --alias:@=./src --outfile=/tmp/online-check.cjs && node /tmp/online-check.cjs
 */
const store = new Map<string, string>();
const g = globalThis as unknown as Record<string, unknown>;
g.localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v), removeItem: (k: string) => store.delete(k) };
g.window = globalThis;
g.dispatchEvent = () => true;
import { readInvites, nameFromEmail, colourFor, MAX_INVITES } from '@/lib/online/invites';
import { eventFor, servicesToSend, type BoothState } from '@/lib/online/boothSync';
import { inWords } from '@/lib/online/client';
import type { Service } from '@/types/service';
import { readFileSync } from 'fs';

let failed = 0;
const check = (name: string, ok: boolean, detail = '') => {
  console.log(`${ok ? '✓' : '✗'} ${name}${!ok && detail ? `  (${detail})` : ''}`);
  if (!ok) failed++;
};

// ---- Invitations from a pasted list
const r = readInvites(
  [
    'Name\tEmail',
    'Tobi, tobi@example.org',
    'Brother Peter <Peter@Example.org>',
    'ruth.adeyemi@example.org',
    'kemi@example.org\tKemi Bello',
    '"Mama, Comfort" ; comfort@example.org',
    '',
    'Sister Agnes',
    'TOBI@example.org',
    'esther@example.org',
  ].join('\n'),
  ['esther@example.org'],
);
const names = r.people.map((p) => `${p.name}|${p.email}`);
check('reads "Name, email"', names.includes('Tobi|tobi@example.org'));
check('reads "Name <email>", the email in small letters', names.includes('Brother Peter|peter@example.org'));
check('an email alone gets a name from it', names.includes('Ruth Adeyemi|ruth.adeyemi@example.org'));
check('reads spreadsheet columns in either order', names.includes('Kemi Bello|kemi@example.org'));
check('quotes and separators are not part of the name', names.includes('Mama Comfort|comfort@example.org'), names.join(' / '));
check('a spreadsheet header row is skipped', !r.problems.some((p) => /Name\tEmail/.test(p.line)) && !names.some((n) => /^Name/.test(n)));
check('a line with no email is said in words', r.problems.some((p) => p.line === 'Sister Agnes' && /No email on this line/.test(p.why)));
check('the same email twice is said', r.problems.some((p) => p.line === 'TOBI@example.org' && /twice/.test(p.why)));
check('someone already in the church is said', r.problems.some((p) => p.line === 'esther@example.org' && /already has this email/.test(p.why)));
check('five people read', r.people.length === 5, String(r.people.length));
const many = readInvites(Array.from({ length: MAX_INVITES + 3 }, (_, i) => `p${i}@example.org`).join('\n'));
check(`at most ${MAX_INVITES} at a time, the rest said`, many.people.length === MAX_INVITES && many.problems.length === 3);
check('names from emails drop numbers and dots', nameFromEmail('john.doe99@x.org') === 'John Doe99' && nameFromEmail('j_smith.2@x.org') === 'J Smith');
check('the same name always gets the same colour', colourFor('Sister Ruth') === colourFor('Sister Ruth'));

// ---- What a booth sends
const now = new Date(2026, 11, 6, 8, 0);
const svc = (over: Partial<Service>): Service => ({ id: 's', name: 'Sunday Celebration', date: new Date(2026, 11, 6), startTime: '10:00', sections: [{ id: 'x', name: 'Worship', subsections: [{ id: 'i', name: 'Opening song', slides: [{ id: 'l1', type: 'lyrics', songTitle: 'Amazing Grace', text: 'Amazing grace how sweet the sound' }] }] }] as unknown as Service['sections'], isTemplate: false, type: 'Sunday service', ...over });
const list = [
  svc({ id: 'today' }),
  svc({ id: 'yesterday', date: new Date(2026, 11, 5) }),
  svc({ id: 'last-week', date: new Date(2026, 10, 29) }),
  svc({ id: 'in-8-weeks', date: new Date(2027, 0, 30) }),
  svc({ id: 'in-9-weeks', date: new Date(2027, 1, 7) }),
  svc({ id: 'sample', sample: true }),
  svc({ id: 'template', isTemplate: true }),
];
const sending = servicesToSend(list, now).map((s) => s.id);
check('sends today, yesterday and up to 8 weeks ahead', ['today', 'yesterday', 'in-8-weeks'].every((id) => sending.includes(id)), sending.join(','));
check('never last week, past 8 weeks, samples or templates', !['last-week', 'in-9-weeks', 'sample', 'template'].some((id) => sending.includes(id)));
const booth: BoothState = { churchId: 'c', churchName: 'Grace Chapel', boothId: 'b', sendServices: true };
const ev = eventFor(list[0], booth);
check('a service goes online as its name, time and type, from this booth', ev.title === 'Sunday Celebration' && ev.kind === 'Sunday service' && ev.booth_service_id === 'today' && ev.booth_id === 'b' && ev.church_id === 'c' && new Date(ev.starts_at).getHours() === 10);
check('…with its run sheet (D55), and nothing else', Object.keys(ev).sort().join(',') === 'booth_id,booth_service_id,church_id,kind,parts,starts_at,title');
check('the run sheet names the part and its song', ev.parts.length === 1 && ev.parts[0].name === 'Opening song' && ev.parts[0].about === 'Amazing Grace', JSON.stringify(ev.parts));
check('the run sheet has each part’s name and times, never the words sung or read', Array.isArray(ev.parts) && !/how sweet the sound/i.test(JSON.stringify(ev)) && ev.parts.every((p) => Object.keys(p).sort().join(',') === 'about,minutes,name,section,start'));

// ---- Problems in words
check('a wrong or old code', /That code isn’t right/.test(inWords({ message: 'Token has expired or is invalid', status: 403 })));
check('too many codes', /Wait a minute/.test(inWords({ message: 'email rate limit exceeded', status: 429 })));
check('no internet', /Check the internet/.test(inWords(new TypeError('Failed to fetch'))));
check('an email someone in the church already has', /already has that email/.test(inWords({ message: 'duplicate key value violates unique constraint "member_contacts_email"' })));
check('the rules said no', /Only a leader or an admin/.test(inWords({ message: 'new row violates row-level security policy for table "teams"' })));
check('the database’s own words come through', inWords({ message: 'A church has at most two super admins.' }) === 'A church has at most two super admins.');
check('anything else, never raw', /Something went wrong/.test(inWords({ message: 'PGRST301 {"code":"x"}' })));

// ---- Nothing secret in the web build's code
const client = readFileSync('src/lib/online/client.ts', 'utf8');
check('the app never reads a service-role key', !/service.?role/i.test(client.replace(/\/\/.*|\/\*[\s\S]*?\*\//g, '')));
const fn = readFileSync('supabase/functions/_shared/handlers.ts', 'utf8');
check('the invite function checks who asks with their own token before using the service key', fn.indexOf('/auth/v1/user') > 0 && fn.indexOf('/auth/v1/user') < fn.indexOf('env.serviceKey}'));
const tpl = ['magic_link', 'confirmation', 'invite'].map((t) => readFileSync(`supabase/templates/${t}.html`, 'utf8'));
check('every email carries the 6-digit code and a link to #/online/welcome', tpl.every((t) => t.includes('{{ .Token }}') && t.includes('#/online/welcome?token_hash={{ .TokenHash }}')));

console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
