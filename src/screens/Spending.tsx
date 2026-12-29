import { useState } from 'preact/hooks';
import { addMonths, fmtLong, fmtMonth, monthOf, type Day } from '../core/date';
import { monthlyPlan, monthStats, spentOn } from '../core/engine';
import { rupees } from '../core/money';
import { catName, type Tx } from '../core/model';
import { useStore } from '../store';
import { MonthBars } from '../ui/charts';
import { Bar, Roll, Search } from '../ui/kit';
import { Icon } from '../ui/icons';
import { DayReport } from './Report';
import { describe, TxRow } from '../ui/tx';

const PAGE = 60;
export function Spending() {
  const { s, now } = useStore();
  const [month, setMonth] = useState(monthOf(now));
  const [day, setDay] = useState<Day | null>(null);
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [shown, setShown] = useState(PAGE);
  const m = monthStats(s, month);
  const first = s.txs.reduce((a, t) => (t.date < a ? t.date : a), now);
  const shift = (n: number) => { setMonth(addMonths(month, n)); setDay(null); setShown(PAGE); };

  const needle = q.trim().toLowerCase();
  const hit = (t: Tx) => {
    const d = describe(s, t);
    return `${d.title} ${d.sub} ${t.amount / 100}`.toLowerCase().includes(needle.replace(/[₹,]/g, ''));
  };
  const list = s.txs.filter((t) => (needle ? hit(t) : day ? t.date === day : monthOf(t.date) === month)).sort((a, b) => (a.date === b.date ? b.at - a.at : a.date < b.date ? 1 : -1));
  const groups = new Map<Day, Tx[]>();
  for (const t of list.slice(0, shown)) groups.set(t.date, [...(groups.get(t.date) ?? []), t]);

  const elapsed = month === monthOf(now) ? Number(now.slice(8)) : m.byDay.length;
  const mix = m.needs + m.wants;
  const want = monthlyPlan(s.settings);
  const plan = want.needs + want.wants;
  const planWants = plan ? Math.round((want.wants / plan) * 100) : 0;
  const realWants = mix ? Math.round((m.wants / mix) * 100) : 0;

  return (
    <main class="page">
      <header class={`bar-head${open ? ' searching' : ''}`}>
        <div class="monthnav" inert={open}>
          <button type="button" class="icon" aria-label="Previous month" disabled={month <= monthOf(first)} onClick={() => shift(-1)}><Icon n="left" /></button>
          <h1>{fmtMonth(month)}</h1>
          <button type="button" class="icon" aria-label="Next month" disabled={month >= monthOf(now)} onClick={() => shift(1)}><Icon n="right" /></button>
        </div>
        <Search value={q} set={setQ} open={open} setOpen={setOpen} />
      </header>

      {!needle && (
        <>
          <p class="label">{day ? fmtLong(day) : 'Spent this month'}</p>
          <p class="big"><Roll value={day ? m.byDay[Number(day.slice(8)) - 1] : m.total} format={rupees} /></p>
          <p class="label">{day ? <button type="button" class="link" onClick={() => setDay(null)}>Show the whole month</button> : m.total ? `About ${rupees(m.total / elapsed)} a day` : 'No spending recorded'}</p>
          <MonthBars month={month} byDay={m.byDay} pick={day} onPick={setDay} today={now} />
          {!day && month === monthOf(now) && <DayReport />}
          {!day && m.total > 0 && (
            <section>
              <h2>Where it went</h2>
              {m.byCat.map((c) => (
                <div class="cat" key={c.id}><span>{catName(c.id)}</span><span class="num">{rupees(c.total)}<small>{Math.round((c.total / m.total) * 100)}%</small></span><Bar f={c.total / m.byCat[0].total} tone="cat-bar" /></div>
              ))}
              {mix > 0 && <p class="hint">{realWants}% of daily spending went on wants. Your plan allows {planWants}%.</p>}
            </section>
          )}
        </>
      )}

      <section aria-live="polite">
        {needle && <h2>{list.length ? `${list.length} found` : `Nothing matches “${q.trim()}”`}</h2>}
        {!needle && !list.length && <p class="hint">Nothing here yet.</p>}
        {[...groups].map(([d, ts]) => (
          <div class="daygroup" key={d}>
            <h3><span>{fmtLong(d)}</span>{!needle && spentOn(s, d) > 0 && <span class="num">{rupees(spentOn(s, d))}</span>}</h3>
            {ts.map((t) => <TxRow key={t.id} s={s} t={t} />)}
          </div>
        ))}
        {list.length > shown && <button type="button" class="ghost" onClick={() => setShown(shown + PAGE)}>Show more</button>}
      </section>
    </main>
  );
}
