import { addDays, addMonths, dayInMonth, monthOf } from '../core/date';
import { monthStats } from '../core/engine';
import { rupees, type Paise } from '../core/money';
import { catInfo } from '../core/cats';
import { useStore } from '../store';
import { Icon } from '../ui/icons';
import { openCategories } from './Categories';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const nameOf = (month: string) => MONTHS[Number(month.slice(5)) - 1];
const short = (p: Paise) => { const r = p / 100; return r < 1000 ? String(Math.round(r)) : r < 1e5 ? `${Math.round(r / 100) / 10}k` : `${Math.round(r / 1e4) / 10}L`; };

/** The month is over: any earlier month, or its last evening. */
export const monthDone = (month: string, now: string, reportHour: number) =>
  month < monthOf(now) || (addDays(now, 1).slice(8) === '01' && new Date().getHours() >= reportHour);

const Edit = () => <button type="button" class="link cat-edit" onClick={openCategories}>Edit categories</button>;

/** What each category came to in a month: columns to compare the biggest ten, then every exact sum. Only categories with spending appear. */
export function MonthGraph({ month }: { month: string }) {
  const { s, now } = useStore();
  const m = monthStats(s, month);
  if (!m.total) return month === monthOf(now) ? <section><h2>Categories<Edit /></h2><p class="hint">Each one shows up here once you spend on it.</p></section> : null;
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
        {m.byCat.slice(0, 10).map((c, i) => <div key={c.id} class={i ? '' : 'top'}><small>{short(c.total)}</small><i style={{ height: `${Math.max(3, (c.total / max) * 100)}px` }} /><Icon n={catInfo(s, c.id).icon} size={18} /></div>)}
      </div>
      <ul class="amounts">
        {m.byCat.map((c) => <li key={c.id}><Icon n={catInfo(s, c.id).icon} size={18} /><span>{catInfo(s, c.id).name}</span><span class="num">{rupees(c.total)}</span><small>{Math.round((c.total / m.total) * 100)}%</small></li>)}
      </ul>
      <Edit />
    </section>
  );
}
