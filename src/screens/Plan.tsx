import { diffDays, fmtShort, relDayIn } from '../core/date';
import * as E from '../core/engine';
import { compact, money, rupees } from '../core/money';
import type { Goal } from '../core/model';
import { AddRow, AddSheet, BillSheet, everyText, GoalSheet, MoveSheet, PayBillSheet, SalarySheet, SplitSheet } from '../sheets';
import { getState, useStore } from '../store';
import { SplitBar } from '../ui/charts';
import { Heart, TiltRow } from '../ui/kit';
import { Icon } from '../ui/icons';
import { commitUndoable, openMenu, openSheet, type MenuItem } from '../ui/shell';

import { HelpButton } from './Help';

export function Plan() {
  const { s, now } = useStore();
  const b = E.balances(s);
  const c = E.cycleOf(s)!;
  const target = E.emergencyTarget(s);
  const monthly = target / s.settings.emergencyMonths;
  const months = monthly ? b.emergency / monthly : 0;
  const { split, fixed } = s.settings;
  const plan = E.monthlyPlan(s.settings);
  const bills = s.bills.map((x) => ({ ...x, later: x.next >= c.end })).sort((x, y) => (x.next < y.next ? -1 : 1));
  const perMonth = bills.reduce((a, x) => a + x.amount / x.every, 0);

  const goalMenu = (g: Goal, saved: number): MenuItem[] => [
    ...(g.done ? [] : [
      ...(b.savings > 0 && saved < g.target ? [{ label: 'Add from savings', run: () => openSheet(`Add to ${g.name}`, <MoveSheet from="savings" to={`goal:${g.id}`} verb="Add to goal" start={Math.min(b.savings, g.target - saved)} />) }] : []),
      ...(saved > 0 ? [
        { label: 'Take money out', run: () => openSheet(`Take from ${g.name}`, <MoveSheet from={`goal:${g.id}`} to="savings" verb="Move to savings" />) },
        { label: 'I bought it', run: () => commitUndoable(E.buyGoal(getState(), g.id, now), `${g.name}: ${money(saved)} spent`) },
      ] : []),
      { label: 'Edit', run: () => openSheet('Edit goal', <GoalSheet goal={g} />) },
    ]),
    { label: 'Remove', danger: true, run: () => commitUndoable(E.removeGoal(getState(), g.id, now), saved ? `${money(saved)} moved to savings` : 'Goal removed') },
  ];

  return (
    <main class="page">
      <header class="bar-head"><h1>Plan</h1><HelpButton tab="plan" /></header>

      <section class="emergency">
        <Heart level={target ? b.emergency / target : 0}>{target ? Math.floor(Math.min(1, b.emergency / target) * 100) : 0}%</Heart>
        <div>
          <h2>Emergency fund</h2>
          <p class="big mid">{rupees(b.emergency)}</p>
          <p class="hint">{months >= s.settings.emergencyMonths ? `Full. It covers ${s.settings.emergencyMonths} months of needs.` : `Covers ${(Math.floor(months * 10) / 10).toFixed(1)} of ${s.settings.emergencyMonths} months of needs.`}</p>
          <div class="btns">
            <button type="button" class="ghost small" disabled={b.savings <= 0} onClick={() => openSheet('Add to emergency fund', <MoveSheet from="savings" to="emergency" verb="Move from savings" />)}>Add</button>
            <button type="button" class="ghost small" disabled={b.emergency <= 0} onClick={() => openSheet('Emergency expense', <AddSheet pot="emergency" />)}>Use it</button>
          </div>
        </div>
      </section>

      <section>
        <h2>Goals <span class="num">{rupees(Math.max(0, b.savings))} free</span></h2>
        {s.goals.length > 0 && (
          <TiltRow label="Goals">
            {s.goals.map((g) => {
              const saved = E.goalSaved(b, g);
              const f = saved / g.target;
              return (
                <button type="button" key={g.id} class={`goal${f >= 1 || g.done ? ' full' : ''}`} aria-haspopup="menu" onClick={(e) => openMenu(e, goalMenu(g, saved))}>
                  <i class="goal-fill" style={{ transform: `scaleY(${g.done ? 1 : Math.min(1, f)})` }} aria-hidden="true" />
                  <strong>{g.name}</strong>
                  <span class="num">{g.done ? 'Bought' : compact(saved)}</span>
                  <small>{g.done ? compact(g.target) : f >= 1 ? `All ${compact(g.target)} saved` : <>of {compact(g.target)}{diffDays(now, g.by) > 0 ? ` by ${fmtShort(g.by)}` : ''}<br />{diffDays(now, g.by) > 0 ? `${compact(E.goalMonthly(b, g, now))} a month` : `Was for ${fmtShort(g.by)}`}</>}</small>
                </button>
              );
            })}
          </TiltRow>
        )}
        <AddRow onClick={() => openSheet('New goal', <GoalSheet />)}>Add a goal</AddRow>
      </section>

      <section>
        <h2>Bills {bills.length > 0 && <span class="num">{rupees(perMonth)} a month</span>}</h2>
        {bills.map((x) => (
          <button type="button" class={`row${x.later ? ' done' : ''}`} key={x.id} aria-haspopup="menu" onClick={(e) => openMenu(e, [
            ...[
              { label: `Paid ${money(x.amount)}`, run: () => commitUndoable(E.payBill(getState(), x.id, x.amount, now), `${x.name} paid`) },
              { label: 'Paid a different amount', run: () => openSheet(`Pay ${x.name}`, <PayBillSheet bill={x} />) },
            ],
            { label: 'Edit', run: () => openSheet('Edit bill', <BillSheet bill={x} />) },
            { label: 'Remove', danger: true, run: () => commitUndoable({ ...getState(), bills: getState().bills.filter((y) => y.id !== x.id) }, `${x.name} removed`) },
          ])}>
            <span class="disc"><Icon n="bills" size={20} /></span>
            <span class="grow"><strong>{x.name}</strong><small>{x.next < now ? `Was due ${fmtShort(x.next)}` : `Due ${relDayIn(x.next, now)}`}{x.every > 1 ? `, ${everyText(x.every).toLowerCase()}` : ''}</small></span>
            <span class="num">{money(x.amount)}</span>
          </button>
        ))}
        <AddRow name="add-bill" onClick={() => openSheet('New bill', <BillSheet />)}>Add a bill</AddRow>
      </section>

      <section>
        <h2>Salary</h2>
        <button type="button" class="splitcard" onClick={() => openSheet('Your split', <SplitSheet />)}>
          <span><strong>How {rupees(s.settings.income)} is split</strong><em>Change</em></span>
          <SplitBar split={fixed ? plan : split} />
          <span class="legend">{(['needs', 'wants', 'savings', 'emergency'] as const).map((k) => <span key={k}><i class={k} />{k[0].toUpperCase() + k.slice(1)} {fixed ? rupees(plan[k]) : `${split[k]}%`}</span>)}</span>
        </button>
        <div class="row">
          <span class="disc"><Icon n="in" size={20} /></span>
          <span class="grow"><strong>Next salary</strong><small>{c.end > now ? `${fmtShort(c.end)}, in ${diffDays(now, c.end)} ${diffDays(now, c.end) === 1 ? 'day' : 'days'}` : 'Due now'}</small></span>
          <button type="button" class="ghost small" onClick={() => openSheet('Salary arrived', <SalarySheet />)}>It arrived</button>
        </div>
      </section>
    </main>
  );
}
