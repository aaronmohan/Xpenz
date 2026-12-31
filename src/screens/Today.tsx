import { useState } from 'preact/hooks';
import { diffDays, fmtLong, fmtShort, relDayIn } from '../core/date';
import * as E from '../core/engine';
import { money, rupees } from '../core/money';
import { AddSheet, askLater, MoveSheet, NAME_FIELD, SalarySheet } from '../sheets';
import { greeting } from '../core/remind';
import { commit, getState, useStore } from '../store';
import { Runway } from '../ui/charts';
import { Field, Roll } from '../ui/kit';
import { Icon } from '../ui/icons';
import { commitUndoable, go, openSettings, openSheet } from '../ui/shell';
import { switchTheme } from '../ui/theme';
import { TxRow } from '../ui/tx';
import { HelpButton } from './Help';
import { Tiles } from './Money';
import { PaySheet } from '../loans';

export function Today() {
  const { s, now } = useStore();
  const p = E.dayPlan(s, now);
  const c = E.cycleOf(s)!;
  const b = E.balances(s);
  const due = E.salaryDue(s, now);
  const over = p.left < 0;
  const after = p.daysLeft - 1;
  const f = E.forecast(s, now);
  const dayWord = after === 1 ? 'day' : 'days';

  const caption = due ? 'Your salary is due. This is what’s left until it arrives.'
    : !after ? 'Last day before your salary.'
    : over ? `${after} more ${dayWord}, now ${rupees(p.nextLimit ?? 0)}${after > 1 ? ' each' : ''}.${p.shift < 0 ? ` That’s ${rupees(-p.shift)} less.` : ''}`
    : p.spent > 0 && p.shift > 0 ? `Stop here and the next ${after > 1 ? `${after} days rise` : 'day rises'} to ${rupees(p.nextLimit!)}.`
    : `${after} more ${dayWord} at ${rupees(p.limit)}${after > 1 ? ' each' : ''}.`;

  const entries = s.txs.filter((t) => t.date === now && t.kind !== 'move').sort((x, y) => y.at - x.at);
  const bills = s.bills.filter((x) => diffDays(now, x.next) <= 7).sort((x, y) => (x.next < y.next ? -1 : 1));
  const debts = s.loans.filter((l) => l.dir === 'owed' && l.due && E.loanLeft(b, l) > 0 && diffDays(now, l.due) <= 7);

  return (
    <main>
      <section class={`hero${over ? ' over' : ''}`}>
        <header><div><h1>{greeting(new Date().getHours())}{s.settings.name ? `, ${s.settings.name}` : ''}</h1><small>{fmtLong(now)}</small></div><span><HelpButton tab="today" /><button type="button" class="icon theme" aria-label={s.settings.theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'} onClick={switchTheme}><Icon n={s.settings.theme === 'dark' ? 'sun' : 'moon'} /></button><button type="button" class="icon" aria-label="Settings" onClick={() => openSettings(true)}><Icon n="gear" /></button></span></header>
        <p class="hero-label">{over ? 'Over for today' : due ? 'Left until your salary' : 'Left for today'}</p>
        <p class="hero-num" style={{ '--n': rupees(Math.abs(p.left)).length }}><Roll value={Math.abs(p.left)} format={rupees} /></p>
        <p class="hero-sub">{rupees(p.spent)} spent of {rupees(p.limit)}</p>
        <Runway days={E.runway(s, now)} limit={p.limit} caption={caption} />
      </section>

      {s.settings.name === undefined && <AskName />}
      {due && (
        <section class="ask">
          <h2>Has your salary arrived?</h2>
          <p>It was expected {relDayIn(c.end, now)}. Whatever you have left is added to it, then everything is split again.</p>
          <div><button type="button" class="primary" onClick={() => openSheet('Salary arrived', <SalarySheet />)}>Yes, it’s here</button><button type="button" class="ghost" onClick={(e) => askLater(e, now)}>Not yet</button></div>
        </section>
      )}
      {p.short > 0 && (
        <section class="ask">
          <h2>You’re {rupees(p.short)} short until payday</h2>
          <p>{p.billsHeld > 0 ? `${rupees(p.billsHeld)} is held back for bills and loans due. ` : ''}{b.emergency > 0 ? 'You can cover it from your emergency fund.' : b.savings > 0 ? 'You can cover it from your savings.' : 'It will come out of your next salary first.'}</p>
          {(b.emergency > 0 || b.savings > 0) && <div><button type="button" class="primary" onClick={() => openSheet('Cover the gap', <MoveSheet from={b.emergency > 0 ? 'emergency' : 'savings'} to="needs" verb="Move to daily money" start={Math.min(Math.ceil(p.short / 100) * 100, b.emergency > 0 ? b.emergency : b.savings)} />)}>Cover the gap</button></div>}
        </section>
      )}
      {f?.runsOut && !due && p.short === 0 && <p class="pace">At about <b>{rupees(f.pace)}</b> a day, your money runs out on <b>{fmtShort(f.runsOut)}</b>.</p>}

      <Tiles />

      {bills.length + debts.length > 0 && (
        <section>
          <h2>Due soon{Math.max(bills.length, debts.length) > 2 && <button type="button" class="link" onClick={() => go(bills.length > 2 ? 'plan' : 'lent')}>See all</button>}</h2>
          {bills.slice(0, 2).map((x) => (
            <div class="row" key={x.id}>
              <span class="disc"><Icon n="bills" size={20} /></span>
              <span class="grow"><strong>{x.name}</strong><small>{x.next < now ? `Was due ${fmtShort(x.next)}` : `Due ${relDayIn(x.next, now)}`}, {money(x.amount)}</small></span>
              <button type="button" class="ghost small" onClick={() => commitUndoable(E.payBill(getState(), x.id, x.amount, now), `${x.name} paid`)}>Mark paid</button>
            </div>
          ))}
          {debts.slice(0, 2).map((l) => (
            <div class="row" key={l.id}>
              <span class="disc"><Icon n="lent" size={20} /></span>
              <span class="grow"><strong>{l.person}</strong><small>{l.due! < now ? `Was due ${fmtShort(l.due!)}` : `Due ${relDayIn(l.due!, now)}`}, {money(E.nextPayment(b, l))}</small></span>
              <button type="button" class="ghost small" onClick={() => openSheet('Pay a loan', <PaySheet loan={l} />)}>Pay</button>
            </div>
          ))}
        </section>
      )}

      <section>
        <h2>Today{entries.length > 3 && <button type="button" class="link" onClick={() => go('spending')}>See all {entries.length}</button>}</h2>
        {entries.length ? entries.slice(0, 3).map((t) => <TxRow key={t.id} s={s} t={t} />) : <button type="button" class="empty" onClick={() => openSheet('New entry', <AddSheet />)}>Nothing yet. Tap to add what you spend.</button>}
      </section>
    </main>
  );
}

/** Shown once to people who set up Xpenz before it asked for a name. */
function AskName() {
  const [v, setV] = useState('');
  const save = (name: string) => { const c = getState(); commit({ ...c, settings: { ...c.settings, name } }); };
  return (
    <form class="ask" onSubmit={(e) => { e.preventDefault(); if (v.trim()) save(v.trim()); }}>
      <h2>What should we call you?</h2>
      <Field label="Your name, for the greeting" {...NAME_FIELD} value={v} onInput={(e) => setV(e.currentTarget.value)} />
      <div><button class="primary" disabled={!v.trim()}>Save</button><button type="button" class="ghost" onClick={() => save('')}>No thanks</button></div>
    </form>
  );
}
