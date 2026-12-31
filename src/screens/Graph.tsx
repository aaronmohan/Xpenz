import { addDays, addMonths, dayInMonth, monthOf } from '../core/date';
import { monthStats } from '../core/engine';
import { rupees, type Paise } from '../core/money';
import { catName, CATEGORIES } from '../core/model';
import { useStore } from '../store';
import { Icon } from '../ui/icons';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const nameOf = (month: string) => MONTHS[Number(month.slice(5)) - 1];
const icon = (id: string) => (CATEGORIES.some((c) => c.id === id) ? id : id === 'loan' ? 'lent' : 'other');
const short = (p: Paise) => { const r = p / 100; return r < 1000 ? String(Math.round(r)) : r < 1e5 ? `${Math.round(r / 100) / 10}k` : `${Math.round(r / 1e4) / 10}L`; };

/** The month is over: any earlier month, or its last evening. */
export const monthDone = (month: string, now: string, reportHour: number) =>
  month < monthOf(now) || (addDays(now, 1).slice(8) === '01' && new Date().getHours() >= reportHour);

/** What each category came to in a month: columns to compare, then the exact sums. */
export function MonthGraph({ month }: { month: string }) {
  const { s, now } = useStore();
  const m = monthStats(s, month);
  if (!m.total) return null;
  const done = monthDone(month, now, s.settings.reportHour);
  const before = addMonths(month, -1);
  const day = Number(now.slice(8));
  // A month still running is compared with the same days of the one before.
  const past = monthStats(s, before).byDay.slice(0, done ? undefined : day).reduce((a, x) => a + x, 0);
  const change = past ? Math.round(((m.total - past) / past) * 100) : null;
  const max = m.byCat[0].total;
  return (
    <section class="graph">
      <h2>{nameOf(month)} {done ? 'report' : 'so far'}<span class="num">{rupees(m.total)}</span></h2>
      {change !== null && <p class="hint">{change === 0 ? 'About the same as' : `${Math.abs(change).toLocaleString('en-IN')}% ${change < 0 ? 'less' : 'more'} than`} {done ? nameOf(before) : `by ${Number(dayInMonth(before, day).slice(8))} ${nameOf(before)}`}.</p>}
      <div class={`columns${m.byCat.length > 8 ? ' many' : ''}`} role="img" aria-label={`Spending by category in ${nameOf(month)}. The sums are listed below.`}>
        {m.byCat.map((c, i) => <div key={c.id} class={i ? '' : 'top'}><small>{short(c.total)}</small><i style={{ height: `${Math.max(3, (c.total / max) * 100)}px` }} /><Icon n={icon(c.id)} size={18} /></div>)}
      </div>
      <ul class="amounts">
        {m.byCat.map((c) => <li key={c.id}><Icon n={icon(c.id)} size={18} /><span>{catName(c.id)}</span><span class="num">{rupees(c.total)}</span><small>{Math.round((c.total / m.total) * 100)}%</small></li>)}
      </ul>
    </section>
  );
}
