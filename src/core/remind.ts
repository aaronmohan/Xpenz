import { addDays, type Day } from './date';
import { balances, cycleOf, nextPayment } from './engine';
import { money } from './money';
import type { Settings, State } from './model';

/** Hours between reminders. All divide a day, so they come at the same times every day. */
export const EVERY = [1, 2, 3, 4, 6, 8, 12, 24];
type When = Pick<Settings, 'remindEvery' | 'remindFrom' | 'quiet' | 'quietFrom' | 'quietTo'>;

/** The hours of the day a reminder comes, earliest first. */
export function reminderHours(g: When): number[] {
  const { quietFrom: a, quietTo: b } = g;
  const quiet = (h: number) => g.quiet && (a <= b ? h >= a && h < b : h >= a || h < b);
  return Array.from({ length: 24 / g.remindEvery }, (_, i) => (g.remindFrom + i * g.remindEvery) % 24).filter((h) => !quiet(h)).sort((x, y) => x - y);
}

const NUDGE: [string, string] = ['Spent anything?', 'Add it now so your daily limit stays right.'];

export interface Reminder { day: Day; hour: number; title: string; body: string; tab?: 'spending' }

/**
 * Reminders from `now` on. Each says the most useful thing for its day: a payment due,
 * a salary to confirm, or else a nudge to add spending. The regular ones cover the next
 * two weeks and are renewed whenever the app is opened; later due days still get theirs.
 */
export function reminders(s: State, now: Day, hourNow: number, max = 100): Reminder[] {
  const g = s.settings;
  const c = cycleOf(s);
  if (!s.ready || !g.remindOn || !c) return [];
  const hours = reminderHours(g);
  const b = balances(s);
  const dues = !g.remindDue ? [] : [
    ...s.bills.map((x) => ({ day: x.next, name: x.name, amount: x.amount, mine: true })),
    ...s.loans.filter((l) => l.due).map((l) => ({ day: l.due!, name: l.person, amount: nextPayment(b, l), mine: l.dir === 'owed' })),
  ].filter((d) => d.amount > 0);

  const text = (day: Day, soon: boolean): [string, string] | null => {
    const due = dues.filter((d) => (soon ? d.day <= day : d.day === day));
    if (due.length > 1) return [`${due.length} payments are due`, `${due.map((d) => d.name).join(', ')}. Mark them in Xpenz when they’re done.`];
    if (due.length) return [due[0].mine ? `${due[0].name} is due` : `${due[0].name} is due to pay you`, `${money(due[0].amount)}. Mark it in Xpenz when it’s done.`];
    if (g.remindSalary && day >= c.end && (soon || day === c.end)) return ['Has your salary arrived?', 'Open Xpenz to add it and set your new daily limit.'];
    return g.remindDaily && soon ? NUDGE : null;
  };

  const report = (day: Day): Reminder => addDays(day, 1).slice(8) === '01' ? { day, hour: g.reportHour, title: 'Your month report is ready', body: 'See what you spent on each category this month.', tab: 'spending' } : ({ day, hour: g.reportHour, title: 'Your day report is ready', body: 'See what you spent today next to yesterday.', tab: 'spending' });
  const out: Reminder[] = [];
  for (let i = 0; i < 100 && out.length < max; i++) {
    const day = addDays(now, i);
    const t = text(day, i < 14);
    const today: Reminder[] = t ? hours.map((hour) => ({ day, hour, title: t[0], body: t[1] })) : [];
    if (g.remindReport && i < 14) {
      // One notification at that hour is enough, unless something is due.
      if (t?.[0] === NUDGE[0]) today.splice(0, today.length, ...today.filter((r) => r.hour !== g.reportHour));
      today.push(report(day));
    }
    today.sort((x, y) => x.hour - y.hour);
    for (const r of today) if ((i || r.hour > hourNow) && out.length < max) out.push(r);
  }
  return out;
}

/** The greeting for an hour of the day. Late night still counts as evening. */
export const greeting = (h: number) => (h >= 5 && h < 12 ? 'Good morning' : h >= 12 && h < 17 ? 'Good afternoon' : 'Good evening');

export const hourName = (h: number) => `${h % 12 || 12} ${h < 12 ? 'am' : 'pm'}`;
