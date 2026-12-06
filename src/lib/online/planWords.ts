/**
 * Planning a month (approved mock-up docs/design/serving-teams.html screen 7; D56), without the
 * database, so it is checked in Node (CHECK 30).
 *
 * - Each team plans on a set day (the 20th, say); a week before, everyone is asked to check the
 *   next month's away days, and the leader sees who has.
 * - Resting from serving: never asked until the day they chose.
 * - Household together or apart: apart is asked only if needed; together is kept where possible.
 * - What the leader is told while planning: another team at the same time, a household, resting.
 */

import { dayOf, monthName, monthOf, shortDay, timeOf, type HouseholdLink, type OnlineEvent, type TeamPerson } from './schedule';

const pad = (n: number) => String(n).padStart(2, '0');
const MONTHS_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export const ordinal = (n: number) => `${n}${n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th'}`;
/** "January" (the year only when it isn't this year's or next month's) */
export const monthOnly = (month: string) => MONTHS_LONG[Number(month.slice(5, 7)) - 1] ?? month;
/** "1 February" */
export const dayMonth = (day: string) => `${Number(day.slice(8, 10))} ${MONTHS_LONG[Number(day.slice(5, 7)) - 1]}`;

export const addMonths = (month: string, n: number) => {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(y, m - 1 + n, 1);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
};

/** The day a month is planned: the plan day of the month before (YYYY-MM-DD) */
export const planOn = (month: string, planDay: number) => `${addMonths(month, -1)}-${pad(planDay)}`;
/** Everyone is asked to check a week before the plan day (at the earliest the 1st) */
export const askOn = (month: string, planDay: number) => `${addMonths(month, -1)}-${pad(Math.max(1, planDay - 7))}`;

/** The month a team is planning now: next month until its plan day, then the month after */
export function planningMonth(planDay: number | null, now = new Date()): string {
  const today = dayOf(now);
  const next = addMonths(monthOf(now), 1);
  if (planDay == null) return next;
  return today <= planOn(next, planDay) ? next : addMonths(next, 1);
}

/** The months someone should check now: for each of their teams with a plan day, once its asking day has come (or the leader asked) */
export function monthsToCheck(teams: { planDay: number | null; askedMonths?: string[] }[], checked: string[], now = new Date()): string[] {
  const today = dayOf(now);
  const out = new Set<string>();
  for (const t of teams) {
    for (const m of t.askedMonths ?? []) if (m > monthOf(now) || m === monthOf(now)) out.add(m);
    if (t.planDay == null) continue;
    const month = planningMonth(t.planDay, now);
    if (today >= askOn(month, t.planDay)) out.add(month);
  }
  return [...out].filter((m) => !checked.includes(m)).sort();
}

/** "You plan each month on the 20th. Everyone was asked on the 13th to add their away days for January." */
export function planHeader(month: string, planDay: number | null, asked: { askedAt: string | null; remindedAt: string | null } | null, now = new Date()): string {
  const name = monthOnly(month);
  if (planDay == null)
    return asked?.askedAt ? `Everyone was asked on ${dayMonth(dayOf(asked.askedAt))} to add their away days for ${name}.` : `Ask everyone to add their away days for ${name} before you plan it.`;
  const first = `You plan each month on the ${ordinal(planDay)}.`;
  if (asked?.askedAt)
    return `${first} Everyone was asked on ${dayMonth(dayOf(asked.askedAt))} to add their away days for ${name}${asked.remindedAt ? `, and reminded on ${dayMonth(dayOf(asked.remindedAt))}` : ''}.`;
  const ask = askOn(month, planDay);
  if (dayOf(now) < ask) return `${first} Everyone is asked to check ${name} from ${dayMonth(ask)}; their phones show it by themselves.`;
  return `${first} Their phones ask everyone to check ${name} now; you can email them too.`;
}

export type CheckPerson = Pick<TeamPerson, 'memberId' | 'name' | 'status'>;

/** "11 of 14 have checked January", who hasn't, and who has no phone */
export function checkedWords(people: CheckPerson[], checked: Set<string>, month: string, me?: string) {
  const counted = people.filter((p) => p.status === 'joined' || p.status === 'added');
  const notYet = counted.filter((p) => !checked.has(p.memberId));
  const noPhone = notYet.filter((p) => p.status === 'added');
  const toRemind = notYet.filter((p) => p.status === 'joined' && p.memberId !== me);
  const n = counted.length - notYet.length;
  const name = monthOnly(month);
  return {
    checked: n,
    total: counted.length,
    title: !counted.length ? 'Nobody on the team yet' : n === counted.length ? `Everyone has checked ${name}` : `${n} of ${counted.length} ${counted.length === 1 ? 'has' : 'have'} checked ${name}`,
    notYet,
    noPhone,
    toRemind,
    detail: notYet.length
      ? `Not yet: ${listNames(notYet.map((p) => p.name))}.${noPhone.length ? ` ${listNames(noPhone.map((p) => p.name))} ${noPhone.length === 1 ? 'has' : 'have'} no phone: you add their away days.` : ''}`
      : counted.length
        ? 'You can plan with everyone’s away days in.'
        : '',
  };
}

export const listNames = (names: string[]) => (names.length <= 1 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`);

// ---- Resting and households (the rules themselves are in schedule.ts, with whyNot)

export { restingOn, partnerAt, type HouseholdLink } from './schedule';
export const restingWords = (until: string) => `Resting from serving until ${dayMonth(until)}`;

export const householdWords = (together: boolean) => (together ? 'At the same service where possible' : 'Not at the same service: one of them stays with the children, or the other is needed at home');

// ---- What the leader is told while planning a month

export interface PlanNote {
  key: string;
  who: string;
  text: string;
  tag: 'Another team' | 'Household' | 'Resting';
}

export function planNotes(
  people: (TeamPerson & { restingUntil?: string | null })[],
  events: OnlineEvent[],
  elsewhere: { memberId: string; eventId: string; teamName: string }[],
  links: HouseholdLink[],
  month: string,
): PlanNote[] {
  const inMonth = events.filter((e) => monthOf(e.startsAt) === month);
  const name = (id: string) => people.find((p) => p.memberId === id)?.name ?? 'Someone';
  const out: PlanNote[] = [];
  for (const e of elsewhere) {
    const ev = inMonth.find((x) => x.id === e.eventId);
    if (!ev) continue;
    out.push({
      key: `o-${e.memberId}-${e.eventId}`,
      who: `${name(e.memberId)}, ${shortDay(dayOf(ev.startsAt))}`,
      text: `Already on ${e.teamName} at ${timeOf(ev.startsAt)}, so not offered then`,
      tag: 'Another team',
    });
  }
  const seen = new Set<string>();
  for (const l of links.filter((x) => x.eventId === null)) {
    const pair = [l.memberId, l.partnerId].sort().join('|');
    if (seen.has(pair)) continue;
    seen.add(pair);
    const both = people.some((p) => p.memberId === l.partnerId);
    out.push({
      key: `h-${pair}`,
      who: `${name(l.memberId)} and ${both ? name(l.partnerId) : l.partnerName}`,
      text: l.together ? 'At the same service where possible' : 'Not at the same service: one of them stays home or with the children',
      tag: 'Household',
    });
  }
  const firstDay = `${month}-01`;
  for (const p of people) {
    if (p.restingUntil && p.restingUntil > firstDay)
      out.push({
        key: `r-${p.memberId}`,
        who: p.name,
        text: `${restingWords(p.restingUntil)}, their choice`,
        tag: 'Resting',
      });
  }
  return out;
}

/** "January 2027" when it's not this year, for headings */
export const monthHeading = (month: string, now = new Date()) => (month.slice(0, 4) === String(now.getFullYear()) ? monthOnly(month) : monthName(month));
