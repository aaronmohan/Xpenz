// Calendar days are plain 'YYYY-MM-DD' strings: sortable, and immune to
// time zones and clock changes once created.
export type Day = string;

const pad = (n: number) => String(n).padStart(2, '0');
const DAY_MS = 86_400_000;

export const toDay = (d: Date): Day => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const today = (): Day => toDay(new Date());

export function parts(day: Day): [number, number, number] {
  const [y, m, d] = day.split('-').map(Number);
  return [y, m, d];
}
const utc = (day: Day) => {
  const [y, m, d] = parts(day);
  return Date.UTC(y, m - 1, d);
};
const fromUtc = (ms: number): Day => new Date(ms).toISOString().slice(0, 10);

export const addDays = (day: Day, n: number): Day => fromUtc(utc(day) + n * DAY_MS);
/** Whole days from a to b. Negative when b is earlier. */
export const diffDays = (a: Day, b: Day): number => Math.round((utc(b) - utc(a)) / DAY_MS);
export const daysInMonth = (y: number, m: number): number => new Date(Date.UTC(y, m, 0)).getUTCDate();
export const monthOf = (day: Day): string => day.slice(0, 7);

export function addMonths(month: string, n: number): string {
  const [y, m] = month.split('-').map(Number);
  const i = y * 12 + (m - 1) + n;
  return `${Math.floor(i / 12)}-${pad((i % 12) + 1)}`;
}

/** The given day-of-month in a month, pulled back to the last day when the month is short. */
export function dayInMonth(month: string, dom: number): Day {
  const [y, m] = month.split('-').map(Number);
  return `${month}-${pad(Math.min(dom, daysInMonth(y, m)))}`;
}

/** First payday strictly after `from`. */
export function nextPayday(from: Day, dom: number): Day {
  const here = dayInMonth(monthOf(from), dom);
  return here > from ? here : dayInMonth(addMonths(monthOf(from), 1), dom);
}

/**
 * The payday that ends the cycle opened by a salary received on `credited`:
 * the one nearest to a month later. A salary that lands two days early or
 * four days late still leads to next month's payday, not to one in two days.
 */
export function paydayAfterCredit(credited: Day, dom: number): Day {
  const target = addDays(credited, 30);
  const near = [0, 1, 2].map((n) => dayInMonth(addMonths(monthOf(credited), n), dom)).filter((d) => d > credited);
  return near.reduce((a, b) => (Math.abs(diffDays(target, b)) < Math.abs(diffDays(target, a)) ? b : a));
}

export function eachDay(from: Day, toExclusive: Day): Day[] {
  const out: Day[] = [];
  for (let d = from; d < toExclusive; d = addDays(d, 1)) out.push(d);
  return out;
}

const fmt = (o: Intl.DateTimeFormatOptions) => {
  const f = new Intl.DateTimeFormat('en-IN', { ...o, timeZone: 'UTC' });
  return (day: Day) => f.format(utc(day));
};
export const fmtShort = fmt({ day: 'numeric', month: 'short' });
export const fmtLong = fmt({ weekday: 'long', day: 'numeric', month: 'long' });
export const fmtMonth = (month: string) => fmt({ month: 'long', year: 'numeric' })(`${month}-01`);

/** For use mid-sentence: "today", but still "23 Dec". */
export const relDayIn = (day: Day, now: Day): string => (Math.abs(diffDays(now, day)) <= 1 ? relDay(day, now).toLowerCase() : `on ${fmtShort(day)}`);

export function relDay(day: Day, now: Day): string {
  const n = diffDays(now, day);
  if (n === 0) return 'Today';
  if (n === -1) return 'Yesterday';
  if (n === 1) return 'Tomorrow';
  return fmtShort(day);
}
