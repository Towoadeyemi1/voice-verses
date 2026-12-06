import { dayOf, shortDay, type OnlineEvent, type Place, type TeamPerson } from './schedule';

/**
 * Groups and moving between teams, in words (approved mock-up docs/design/serving-teams.html,
 * screen 8; D58). Pure, so CHECK 32 can test it; the database decides who is in a group and who
 * may move whom.
 */

export type GroupKind = 'all_workers' | 'heads' | 'chosen';

export interface Group {
  id: string;
  name: string;
  kind: GroupKind;
  /** Chosen by name (only an admin sees these) */
  people: string[];
  /** Whole teams in it (only an admin sees these) */
  teams: string[];
}

interface TeamLike {
  id: string;
  name: string;
  people: Pick<TeamPerson, 'memberId' | 'isLeader'>[];
}

/** Who is in it: the same rule as private.group_people() in the database */
export function groupPeople(g: Pick<Group, 'kind' | 'people' | 'teams'>, teams: TeamLike[]): Set<string> {
  const out = new Set<string>();
  for (const t of teams) {
    for (const p of t.people) {
      if (g.kind === 'all_workers' || (g.kind === 'heads' && p.isLeader) || g.teams.includes(t.id)) out.add(p.memberId);
    }
  }
  if (g.kind === 'chosen') for (const id of g.people) out.add(id);
  return out;
}

const people = (n: number) => (n === 1 ? '1 person' : `${n} people`);
const teamsWord = (n: number) => (n === 1 ? '1 team' : `${n} teams`);

/** "Everyone on any team · 74 people from 6 teams · kept up by itself" */
export function groupLine(g: Group, teams: TeamLike[]): string {
  const inIt = groupPeople(g, teams);
  if (g.kind === 'all_workers') {
    const from = teams.filter((t) => t.people.length).length;
    return `Everyone on any team · ${people(inIt.size)} from ${teamsWord(from)} · kept up by itself`;
  }
  if (g.kind === 'heads') return `Every team’s leaders · ${people(inIt.size)} · kept up by itself`;
  const whole = teams.filter((t) => g.teams.includes(t.id)).map((t) => t.name);
  const from = teams.filter((t) => t.people.some((p) => inIt.has(p.memberId))).length;
  const how = [g.people.length ? 'Chosen by name' : null, whole.length ? `the whole ${andList(whole)} ${whole.length === 1 ? 'team' : 'teams'}` : null].filter(Boolean).join(', and ');
  const source = !whole.length && from > 1 ? `, from ${teamsWord(from)}` : '';
  if (!inIt.size) return 'Nobody in it yet: choose people or whole teams';
  return `${how.charAt(0).toUpperCase()}${how.slice(1)}${source} · ${people(inIt.size)}`;
}

/** "Media and Choir", "Media, Choir and Protocol" */
export function andList(xs: string[]): string {
  if (xs.length <= 1) return xs.join('');
  return `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`;
}

/** "Sun 13 and Thu 24 Dec"; "Thu 31 Dec and Sun 3 Jan" */
export function datesWords(days: string[]): string {
  const sorted = [...new Set(days)].sort();
  if (!sorted.length) return '';
  const sameMonth = sorted.every((d) => d.slice(0, 7) === sorted[0].slice(0, 7));
  if (!sameMonth) return andList(sorted.map(shortDay));
  const month = shortDay(sorted[0]).split(' ')[2];
  return `${andList(sorted.map((d) => shortDay(d).split(' ').slice(0, 2).join(' ')))} ${month}`;
}

/** Their dates still to come in the team they leave (asked, said yes, or not sent yet) */
export function datesToCome(places: Place[], events: OnlineEvent[], memberId: string, teamId: string, now = new Date()): { place: Place; event: OnlineEvent }[] {
  return places
    .filter((p) => p.teamId === teamId && p.memberId === memberId && p.status !== 'no')
    .map((place) => ({ place, event: events.find((e) => e.id === place.eventId)! }))
    .filter((x) => x.event && new Date(x.event.startsAt).getTime() > now.getTime())
    .sort((a, b) => a.event.startsAt.localeCompare(b.event.startsAt));
}

/** Who looks after the dates handed back: "Miriam", "Miriam and Ben", or "the Choir’s leaders" */
export function leadersWords(team: { name: string; people: Pick<TeamPerson, 'name' | 'isLeader' | 'memberId'>[] }, notMe?: string): string {
  const leaders = team.people.filter((p) => p.isLeader && p.memberId !== notMe).map((p) => p.name);
  if (!leaders.length) return `the ${team.name} team`;
  if (leaders.length <= 2) return andList(leaders);
  return `the ${team.name} leaders`;
}

export interface MoveWords {
  title: string;
  handBack: { t: string; d: string };
  keep: { t: string; d: string } | null;
  told: string;
  button: string;
}

/**
 * The move card, in words: "Hand back James’s 2 Choir dates to Miriam" or "Keep them, then move".
 * With nothing still to come there is nothing to hand back or keep.
 */
export function moveWords(o: {
  name: string;
  from: { name: string; people: Pick<TeamPerson, 'name' | 'isLeader' | 'memberId'>[] };
  to: { name: string; people: Pick<TeamPerson, 'name' | 'isLeader' | 'memberId'>[] };
  dates: string[];
  /** Other teams they stay on */
  staysOn: string[];
  me?: string;
}): MoveWords {
  const n = o.dates.length;
  const whom = leadersWords(o.from, o.me);
  const when = datesWords(o.dates);
  const last = [...o.dates].sort().pop();
  const toLeaders = o.to.people.some((p) => p.isLeader && p.memberId !== o.me) ? `${o.to.name}’s leaders` : null;
  const told = [whom, toLeaders].filter((x): x is string => !!x);
  const one = told.length === 1 && !told[0].includes(' and ') && !told[0].endsWith('leaders');
  const toldLine = `${andList(told).replace(/^the /, 'The ')} ${one ? 'is' : 'are'} told.`;
  return {
    title: `Move ${o.name} to another team`,
    handBack: n
      ? { t: `Hand back ${o.name}’s ${n === 1 ? `${o.from.name} date` : `${n} ${o.from.name} dates`} to ${whom}`, d: `${when}: ${n === 1 ? 'the place opens' : 'the places open'} for ${whom} now` }
      : { t: 'Move now', d: `${o.name} has no ${o.from.name} dates still to come` },
    keep: n ? { t: 'Keep them, then move', d: `${o.name} still serves ${when}, then leaves ${o.from.name} after ${shortDay(last!)}. On ${o.to.name} from today.` } : null,
    told: [`What ${o.name} served stays with them.`, toldLine, o.staysOn.length ? `${o.name} stays on ${andList(o.staysOn)}.` : ''].filter(Boolean).join(' '),
    button: `Move to ${o.to.name}`,
  };
}

/** On a team's list: "Moving to Protocol after Thu 24 Dec" */
export function leavingWords(p: Pick<TeamPerson, 'leavingAfter' | 'movingTo'>): string | null {
  if (!p.leavingAfter) return null;
  return `${p.movingTo ? `Moving to ${p.movingTo}` : 'Leaving'} after ${shortDay(dayOf(`${p.leavingAfter}T12:00:00`))}`;
}

/** After the move, in a toast */
export function movedWords(o: { name: string; from: string; to: string; handedBack: number; keepsUntil: string | null }): string {
  if (o.keepsUntil) return `${o.name} is on ${o.to} now, and leaves ${o.from} after ${shortDay(o.keepsUntil)}.`;
  if (o.handedBack) return `${o.name} is on ${o.to} now. ${o.handedBack === 1 ? 'Their 1 date' : `Their ${o.handedBack} dates`} in ${o.from} ${o.handedBack === 1 ? 'is' : 'are'} open.`;
  return `${o.name} is on ${o.to} now, and off ${o.from}.`;
}
