/**
 * Invite people (docs/design/online-start.html, screen 3): names and emails, one per line, or
 * pasted from a spreadsheet. Every way people paste a list is read: "Tobi, tobi@example.org",
 * "Tobi <tobi@example.org>", "tobi@example.org Tobi", columns from a spreadsheet, or an email alone.
 */
export interface Invitee {
  name: string;
  email: string;
}

export interface ReadInvites {
  people: Invitee[];
  /** Lines that couldn't be read, in words, with the line */
  problems: { line: string; why: string }[];
}

export const MAX_INVITES = 100;
const EMAIL = /[A-Z0-9._%+'-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;

/** A name from an email when none is given: tobi.adeyemi@… → Tobi Adeyemi */
export const nameFromEmail = (email: string) =>
  email
    .split('@')[0]
    .split(/[._-]+/)
    .filter((w) => w && !/^\d+$/.test(w))
    .map((w) => w[0].toUpperCase() + w.slice(1))
    .join(' ') || email.split('@')[0];

export function readInvites(text: string, known: string[] = []): ReadInvites {
  const people: Invitee[] = [];
  const problems: ReadInvites['problems'] = [];
  const seen = new Set(known.map((e) => e.toLowerCase()));
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    // A header row pasted from a spreadsheet
    if (/^(name|names)\b/i.test(line) && /e-?mail/i.test(line) && !EMAIL.test(line)) continue;
    const found = line.match(EMAIL);
    if (!found) {
      problems.push({ line, why: 'No email on this line. To add someone without a phone or email, use Add someone without a phone.' });
      continue;
    }
    const email = found[0].replace(/^[.'-]+|[.'-]+$/g, '').toLowerCase();
    const rest = (line.slice(0, found.index) + ' ' + line.slice((found.index ?? 0) + found[0].length))
      .replace(/[<>()[\]"“”;|\t]/g, ' ')
      .replace(/(^|\s)(mailto:)/gi, ' ')
      .replace(/\s*,\s*/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    const name = (rest || nameFromEmail(email)).slice(0, 80);
    if (seen.has(email)) {
      problems.push({ line, why: people.some((p) => p.email === email) ? 'This email is in the list twice.' : 'Someone in your church already has this email.' });
      continue;
    }
    seen.add(email);
    if (people.length >= MAX_INVITES) {
      problems.push({ line, why: `At most ${MAX_INVITES} at a time. Send these, then the rest.` });
      continue;
    }
    people.push({ name, email });
  }
  return { people, problems };
}

/** A steady colour for someone's initials (white on each reads at 4.5:1 or more) */
const COLOURS = ['#156e37', '#9a3a27', '#5b4bd8', '#8f5410', '#1c6e65', '#7c3aed', '#2456a6', '#a3245b'];
export const colourFor = (name: string) => COLOURS[[...name].reduce((n, ch) => (n * 31 + ch.charCodeAt(0)) >>> 0, 7) % COLOURS.length];
