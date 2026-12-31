import { addDays, fmtShort } from '../core/date';
import { dayPlan, dayReport } from '../core/engine';
import { money, rupees } from '../core/money';
import { catInfo } from '../core/cats';
import { hourName } from '../core/remind';
import { useStore } from '../store';
import { Bar } from '../ui/kit';

/** The day beside the one before it. From the evening on it is about today; until then, yesterday. */
export function DayReport() {
  const { s, now } = useStore();
  const { reportHour } = s.settings;
  const ready = new Date().getHours() >= reportHour;
  const day = ready ? now : addDays(now, -1);
  if (!s.cycles.length || s.cycles[0].start > day) return ready ? null : <section><h2>Day report</h2><p class="hint">Your first one comes today at {hourName(reportHour)}.</p></section>;
  const r = dayReport(s, day);
  const prev = ready ? 'yesterday' : 'the day before';
  const { change } = r;
  const headline = r.before === null ? `${rupees(r.spent)} spent`
    : !r.spent && !r.before ? `Nothing spent, like ${prev}`
    : change === null ? `${rupees(r.spent)} spent, nothing ${prev}`
    : change === 0 ? `About the same as ${prev}`
    : `${Math.abs(change).toLocaleString('en-IN')}% ${change < 0 ? 'less' : 'more'} than ${prev}`;
  const top = Math.max(r.spent, r.before ?? 0, 1);
  const left = ready ? dayPlan(s, now).left : null;
  const start = r.savings - r.saved;
  const pct = start > 0 ? Math.round((r.saved / start) * 1000) / 10 : 0;
  return (
    <section class="report" aria-label="Day report">
      <h2>{ready ? 'Today’s report' : 'Yesterday’s report'}<small>{fmtShort(day)}</small></h2>
      <p class="report-head">{headline}</p>
      <div class="cat now"><span>{ready ? 'Today' : 'Yesterday'}</span><span class="num">{rupees(r.spent)}</span><Bar f={r.spent / top} tone="savings" /></div>
      {r.before !== null && <div class="cat"><span>{ready ? 'Yesterday' : 'The day before'}</span><span class="num">{rupees(r.before)}</span><Bar f={r.before / top} tone="cat-bar" /></div>}
      {r.byCat.length > 0 && <dl class="sum cats">{r.byCat.map((c) => <div key={c.id}><dt>{catInfo(s, c.id).name}</dt><dd>{rupees(c.total)}</dd></div>)}</dl>}
      <dl class="sum">
        {left !== null && <div><dt>{left < 0 ? 'Over your limit' : 'Left from your limit'}</dt><dd>{rupees(Math.abs(left))}</dd></div>}
        {r.other > 0 && <div><dt>Bills and other payments</dt><dd>{rupees(r.other)}</dd></div>}
        <div><dt>Savings and emergency<small>{r.saved ? `${r.saved > 0 ? 'Up' : 'Down'} ${money(Math.abs(r.saved))}${pct ? `, ${Math.abs(pct)}%` : ''}` : 'No change'}</small></dt><dd>{rupees(r.savings)}</dd></div>
      </dl>
      {!ready && <p class="hint">Today’s report comes at {hourName(reportHour)}.</p>}
    </section>
  );
}
