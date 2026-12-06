/**
 * Who serves when (approved mock-up docs/design/serving-teams.html screens 2, 3 and 6; D54): the
 * rules a schedule keeps, without the database, so they are checked in Node (CHECK 28).
 *
 * - Away days: days, part of a day, repeats (every week, every other week, the same weekday of
 *   each month) until a date, or for a while; for every team or one.
 * - Fill the open places: people who hold the position, aren't away, aren't on another team then,
 *   aren't already in this service, and are under their most a month; those who served least
 *   this month first. The leader checks before anything is sent.
 * - The words for each place, request and away day.
 */

export type Answer = 'draft' | 'asked' | 'yes' | 'no';
export type DayPart = 'all_day' | 'morning' | 'afternoon' | 'evening';
export type Repeat = 'none' | 'weekly' | 'every_other_week' | 'monthly_same_weekday';

export interface OnlineEvent {
  id: string;
  title: string;
  kind: string | null;
  startsAt: string;
}

export interface Place {
  id: string;
  eventId: string;
  teamId: string;
  positionId: string;
  memberId: string | null;
  status: Answer;
  notNeeded: boolean;
  note: string | null;
  askedBy: string | null;
  askedAt: string | null;
  answeredAt: string | null;
  /** On the day (D57): when they arrived, and who ticked it (themselves or a leader) */
  checkedInAt?: string | null;
  checkedInBy?: string | null;
}

export interface AwayDay {
  id: string;
  memberId: string;
  teamId: string | null;
  startsOn: string; // YYYY-MM-DD
  endsOn: string;
  part: DayPart;
  repeat: Repeat;
  repeatUntil: string | null;
  checkBackOn: string | null;
  shareReason: boolean;
  reason?: string | null;
}

export interface TeamPerson {
  memberId: string;
  name: string;
  isLeader: boolean;
  positions: string[];
  mostAMonth: number | null;
  /** joined, invited or added (no phone: a leader answers for them) */
  status?: string;
  /** Resting from serving until this day (YYYY-MM-DD): never asked before it */
  restingUntil?: string | null;
  /** Moving to another team (D58): serves the dates they kept, then leaves on the day after this one */
  leavingAfter?: string | null;
  /** The team they are moving to, by name */
  movingTo?: string | null;
}

/** Two of a household (D56): together where possible, or apart (asked only if needed) */
export interface HouseholdLink {
  memberId: string;
  partnerId: string;
  partnerName: string;
  together: boolean;
  /** An event the partner serves at (any team), or null for the link itself */
  eventId: string | null;
}

// ---- Days

const pad = (n: number) => String(n).padStart(2, '0');
/** The local day of a moment, as YYYY-MM-DD */
export const dayOf = (d: Date | string): string => {
  const x = typeof d === 'string' ? new Date(d) : d;
  return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}`;
};
const toDate = (day: string) => {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d, 12);
};
const daysBetween = (a: string, b: string) => Math.round((toDate(b).getTime() - toDate(a).getTime()) / 86_400_000);
const addDays = (day: string, n: number) => {
  const d = toDate(day);
  d.setDate(d.getDate() + n);
  return dayOf(d);
};
export const monthOf = (d: Date | string) => dayOf(d).slice(0, 7);

/** Morning before 12, afternoon until 5, evening after */
export function partOf(at: Date | string): Exclude<DayPart, 'all_day'> {
  const h = (typeof at === 'string' ? new Date(at) : at).getHours();
  return h < 12 ? 'morning' : h < 17 ? 'afternoon' : 'evening';
}

/** Which week of its month a day is in (the 1st to the 5th Sunday …) */
const nthWeekday = (day: string) => Math.ceil(toDate(day).getDate() / 7);

/** The first day of the occurrence of this away day that covers `day`, or null */
export function occurrenceCovering(a: AwayDay, day: string): string | null {
  const span = daysBetween(a.startsOn, a.endsOn);
  if (day < a.startsOn) return null;
  const until = a.repeat === 'none' ? a.endsOn : a.repeatUntil ? addDays(a.repeatUntil, span) : null;
  if (until && day > until) return null;
  if (a.repeat === 'none') return day <= a.endsOn ? a.startsOn : null;
  for (let back = 0; back <= span; back++) {
    const start = addDays(day, -back);
    if (start < a.startsOn || (a.repeatUntil && start > a.repeatUntil)) continue;
    const gap = daysBetween(a.startsOn, start);
    if (a.repeat === 'weekly' && gap % 7 === 0) return start;
    if (a.repeat === 'every_other_week' && gap % 14 === 0) return start;
    if (a.repeat === 'monthly_same_weekday' && toDate(start).getDay() === toDate(a.startsOn).getDay() && nthWeekday(start) === nthWeekday(a.startsOn)) return start;
  }
  return null;
}

/** Is someone away for this event (its day, and its part of the day), for this team? */
export function awayFor(list: AwayDay[], memberId: string, teamId: string, at: string): AwayDay | null {
  const day = dayOf(at);
  const part = partOf(at);
  return (
    list.find(
      (a) => a.memberId === memberId && (a.teamId === null || a.teamId === teamId) && (a.part === 'all_day' || a.part === part) && occurrenceCovering(a, day) !== null,
    ) ?? null
  );
}

/** Every day of a month an away day touches (for the calendar), all day or only part */
export function awayDaysInMonth(list: AwayDay[], month: string): Map<string, DayPart> {
  const out = new Map<string, DayPart>();
  const first = `${month}-01`;
  const days = new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0).getDate();
  for (let i = 0; i < days; i++) {
    const day = addDays(first, i);
    for (const a of list) {
      if (occurrenceCovering(a, day) === null) continue;
      if (a.part === 'all_day' || !out.has(day)) out.set(day, a.part);
    }
  }
  return out;
}

// ---- The words

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTHS_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DAYS_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const NTH = ['first', 'second', 'third', 'fourth', 'fifth'];

export const shortDay = (day: string) => {
  const d = toDate(day);
  return `${DAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}`;
};
export const longDay = (day: string) => {
  const d = toDate(day);
  return `${DAYS_LONG[d.getDay()]} ${d.getDate()} ${MONTHS_LONG[d.getMonth()]}`;
};
export const monthName = (month: string) => `${MONTHS_LONG[Number(month.slice(5, 7)) - 1]} ${month.slice(0, 4)}`;
export const timeOf = (at: string) => {
  const d = new Date(at);
  return `${d.getHours()}:${pad(d.getMinutes())}`;
};
/** "5–7 Dec", "20 Dec", "30 Dec – 2 Jan" */
export function dayRange(a: string, b: string): string {
  const x = toDate(a);
  const y = toDate(b);
  if (a === b) return `${x.getDate()} ${MONTHS[x.getMonth()]}`;
  if (x.getMonth() === y.getMonth() && x.getFullYear() === y.getFullYear()) return `${x.getDate()}–${y.getDate()} ${MONTHS[x.getMonth()]}`;
  return `${x.getDate()} ${MONTHS[x.getMonth()]} – ${y.getDate()} ${MONTHS[y.getMonth()]}`;
}

const PART_WORDS: Record<DayPart, string> = { all_day: 'Away', morning: 'Mornings only', afternoon: 'Afternoons only', evening: 'Evenings only' };

/** An away day in words: when, and how it repeats */
export function awayWords(a: AwayDay): { when: string; how: string } {
  const start = toDate(a.startsOn);
  const until = a.repeatUntil ? ` until ${dayRange(a.repeatUntil, a.repeatUntil)}` : '';
  const day = DAYS_LONG[start.getDay()];
  const part = a.part === 'all_day' ? '' : `, ${a.part}s only`;
  if (a.repeat === 'weekly') return { when: a.part === 'all_day' ? `Every ${day}` : `${day} ${a.part}s`, how: `Repeats${until || ', no end'}` };
  if (a.repeat === 'every_other_week') return { when: `Every other ${day}${part}`, how: `From ${dayRange(a.startsOn, a.startsOn)}${until}` };
  if (a.repeat === 'monthly_same_weekday') return { when: `The ${NTH[nthWeekday(a.startsOn) - 1]} ${day} of every month${part}`, how: `Repeats${until || ', no end'}` };
  if (a.checkBackOn) return { when: `From ${dayRange(a.startsOn, a.startsOn)}`, how: `For a while · until ${dayRange(a.endsOn, a.endsOn)}` };
  return { when: dayRange(a.startsOn, a.endsOn), how: a.part === 'all_day' ? 'Away' : PART_WORDS[a.part] };
}

export type Tone = 'ok' | 'ask' | 'plan' | 'open' | 'none';

/** One place in the schedule, in words */
export function placeWords(p: Place | null, names: Record<string, string>): { name: string | null; state: string; tone: Tone } {
  if (!p) return { name: null, state: 'Open', tone: 'open' };
  if (p.notNeeded) return { name: null, state: 'Not needed', tone: 'none' };
  if (!p.memberId) return { name: null, state: 'Open', tone: 'open' };
  const name = names[p.memberId] ?? 'Someone';
  if (p.status === 'yes') return { name, state: '✓ Coming', tone: 'ok' };
  if (p.status === 'asked') return { name, state: 'Asked · no answer yet', tone: 'ask' };
  if (p.status === 'no') return { name: null, state: `Open · ${name} can’t make it`, tone: 'open' };
  return { name, state: 'To ask', tone: 'plan' };
}

// ---- Planning

export interface Plan {
  team: { id: string; mostAMonth: number };
  positions: { id: string; name: string }[];
  events: OnlineEvent[];
  people: TeamPerson[];
  places: Place[];
  away: AwayDay[];
  /** From serving_elsewhere(): someone on another team at an event */
  elsewhere: { memberId: string; eventId: string; teamName: string }[];
  /** From households_of_team(): each person's household, and when the other serves */
  households?: HouseholdLink[];
}

/** Resting from serving on this day? */
export const restingOn = (restingUntil: string | null | undefined, at: string) => !!restingUntil && dayOf(at) < restingUntil;

/** The partner of someone in a household who serves at this event: in this plan, or on another team */
export function partnerAt(links: HouseholdLink[], memberId: string, eventId: string, places: Place[]): HouseholdLink | null {
  for (const l of links.filter((x) => x.memberId === memberId && x.eventId === null)) {
    if (links.some((x) => x.memberId === memberId && x.partnerId === l.partnerId && x.eventId === eventId)) return l;
    if (places.some((p) => p.eventId === eventId && p.memberId === l.partnerId && p.status !== 'no')) return l;
  }
  return null;
}

/** A place is filled while someone has it who hasn't said no, or it isn't needed */
export const filled = (p: Place) => p.notNeeded || (!!p.memberId && p.status !== 'no');

/** The places at one event for one position */
export const placesAt = (plan: Pick<Plan, 'places'>, eventId: string, positionId: string) =>
  plan.places.filter((p) => p.eventId === eventId && p.positionId === positionId);

/** How many times someone serves this month in this team (not counting a no) */
export function servingCount(places: Place[], events: OnlineEvent[], memberId: string, month: string): number {
  const inMonth = new Set(events.filter((e) => monthOf(e.startsAt) === month).map((e) => e.id));
  return places.filter((p) => p.memberId === memberId && p.status !== 'no' && inMonth.has(p.eventId)).length;
}

export const mostFor = (plan: Pick<Plan, 'team'>, person: Pick<TeamPerson, 'mostAMonth'>) => Math.min(plan.team.mostAMonth, person.mostAMonth ?? plan.team.mostAMonth);

/** Why someone isn't offered for a place (empty: they can be). "never" reasons are never asked. */
export function whyNot(plan: Plan, person: TeamPerson, event: OnlineEvent, positionId: string, extra: Place[] = []): { never: string[]; maybe: string[] } {
  const never: string[] = [];
  const maybe: string[] = [];
  const all = [...plan.places, ...extra];
  const away = awayFor(plan.away, person.memberId, plan.team.id, event.startsAt);
  if (away) never.push('Away');
  if (person.leavingAfter) never.push(person.movingTo ? `Moving to ${person.movingTo}` : 'Leaving the team');
  if (restingOn(person.restingUntil, event.startsAt)) never.push(`Resting until ${Number(person.restingUntil!.slice(8, 10))} ${MONTHS_LONG[Number(person.restingUntil!.slice(5, 7)) - 1]}`);
  const other = plan.elsewhere.find((e) => e.memberId === person.memberId && e.eventId === event.id);
  if (other) never.push(`On ${other.teamName} then`);
  if (all.some((p) => p.eventId === event.id && p.memberId === person.memberId && p.positionId !== positionId && p.status !== 'no')) never.push('Already serving in this service');
  if (all.some((p) => p.eventId === event.id && p.positionId === positionId && p.memberId === person.memberId && p.status === 'no')) never.push('Said they can’t');
  if (!person.positions.includes(positionId)) maybe.push('Not usually in this position');
  const month = monthOf(event.startsAt);
  const most = mostFor(plan, person);
  const count = servingCount(all, plan.events, person.memberId, month);
  if (count >= most) maybe.push(most === 1 ? 'Already serving once this month, their most' : `Already serving ${count} times this month, their most`);
  const partner = partnerAt(plan.households ?? [], person.memberId, event.id, all);
  if (partner && !partner.together) maybe.push(`Apart from their household: ${partner.partnerName} serves then`);
  return { never, maybe };
}

/** Fill the open places: one suggestion per open place, fairly. Nothing is sent. */
export function fillOpenPlaces(plan: Plan, eventIds?: string[]): { eventId: string; positionId: string; memberId: string; placeId?: string }[] {
  const out: { eventId: string; positionId: string; memberId: string; placeId?: string }[] = [];
  const extra: Place[] = [];
  const events = plan.events.filter((e) => !eventIds || eventIds.includes(e.id)).sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  for (const event of events) {
    for (const pos of plan.positions) {
      const here = placesAt(plan, event.id, pos.id);
      if (here.some(filled)) continue;
      const month = monthOf(event.startsAt);
      const candidates = plan.people
        .filter((p) => p.positions.includes(pos.id))
        .filter((p) => {
          const why = whyNot(plan, p, event, pos.id, extra);
          return why.never.length === 0 && why.maybe.length === 0;
        })
        .sort((a, b) => {
          // Together where possible: someone whose household is serving then comes first
          const all = [...plan.places, ...extra];
          const with_ = (p: TeamPerson) => (partnerAt(plan.households ?? [], p.memberId, event.id, all)?.together ? 0 : 1);
          return with_(a) - with_(b) || servingCount(all, plan.events, a.memberId, month) - servingCount(all, plan.events, b.memberId, month) || a.name.localeCompare(b.name);
        });
      const pick = candidates[0];
      if (!pick) continue;
      const open = here.find((p) => !p.memberId && !p.notNeeded) ?? here.find((p) => p.status === 'no');
      out.push({ eventId: event.id, positionId: pos.id, memberId: pick.memberId, placeId: open?.id });
      extra.push({ id: `new-${out.length}`, eventId: event.id, teamId: plan.team.id, positionId: pos.id, memberId: pick.memberId, status: 'draft', notNeeded: false, note: null, askedBy: null, askedAt: null, answeredAt: null });
    }
  }
  return out;
}

/** Planned places with someone in them: what Send asks */
export const toSend = (places: Place[]) => places.filter((p) => p.status === 'draft' && !!p.memberId && !p.notNeeded);

/** Planned places that should have been asked by now (the team asks N weeks ahead) */
export function dueToAsk(places: Place[], events: OnlineEvent[], weeksAhead: number, now = new Date()): Place[] {
  const by = now.getTime() + weeksAhead * 7 * 86_400_000;
  const soon = new Set(events.filter((e) => new Date(e.startsAt).getTime() <= by && new Date(e.startsAt).getTime() >= now.getTime()).map((e) => e.id));
  return toSend(places).filter((p) => soon.has(p.eventId));
}

/** A new away day that falls on places someone already said yes to, or was asked for */
export function awayClashes(a: AwayDay, mine: Place[], events: OnlineEvent[]): { place: Place; event: OnlineEvent }[] {
  const out: { place: Place; event: OnlineEvent }[] = [];
  for (const place of mine) {
    if (place.status !== 'yes' && place.status !== 'asked') continue;
    if (a.teamId && a.teamId !== place.teamId) continue;
    const event = events.find((e) => e.id === place.eventId);
    if (!event || new Date(event.startsAt).getTime() < Date.now() - 86_400_000) continue;
    if ((a.part === 'all_day' || a.part === partOf(event.startsAt)) && occurrenceCovering(a, dayOf(event.startsAt)) !== null) out.push({ place, event });
  }
  return out;
}

/** Ready-made teams to start from, each with its usual positions */
export const STARTER_TEAMS: { name: string; positions: string[] }[] = [
  { name: 'Media', positions: ['Presentation', 'Stream', 'Camera 1', 'Sound'] },
  { name: 'Choir and band', positions: ['Lead', 'Sopranos', 'Altos', 'Tenors', 'Keys', 'Drums', 'Bass'] },
  { name: 'Ushers and welcome', positions: ['Doors', 'Seating', 'Offering'] },
  { name: 'Children’s church', positions: ['Teacher', 'Helper', 'Check-in'] },
  { name: 'Hospitality', positions: ['Kitchen', 'Coffee', 'Guests'] },
  { name: 'Prayer', positions: ['Prayer team'] },
  { name: 'Protocol', positions: ['Usher at the front', 'Pulpit'] },
  { name: 'Security', positions: ['Doors', 'Car park'] },
  { name: 'Parking', positions: ['Car park'] },
  { name: 'Sanctuary', positions: ['Set up', 'Tidy up'] },
  { name: 'Drama', positions: ['Actor', 'Director'] },
  { name: 'Sign language', positions: ['Interpreter'] },
  { name: 'Follow-up', positions: ['Calls', 'Visits'] },
];
