import { useState } from 'preact/hooks';
import { diffDays, fmtLong, fmtShort, relDayIn } from '../core/date';
import * as E from '../core/engine';
import { money, rupees } from '../core/money';
import type { Loan } from '../core/model';
import { AddSheet, askLater, MoveSheet, NAME_FIELD, SalarySheet, SplitSheet } from '../sheets';
import { greeting } from '../core/remind';
import { commit, getState, useStore } from '../store';
import { Runway } from '../ui/charts';
import { Bar, Field, Roll } from '../ui/kit';
import { Icon } from '../ui/icons';
import { commitUndoable, go, openSettings, openSheet } from '../ui/shell';
import { switchTheme } from '../ui/theme';
import { TxRow } from '../ui/tx';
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

  const since = (pot: 'needs' | 'wants') => s.txs.reduce((a, t) => (t.date >= c.start && t.kind === 'expense' ? a - (t.delta[pot] ?? 0) : a), 0);
  const share = (pot: 'needs' | 'wants') => { const left = Math.max(0, b[pot]); const all = left + since(pot); return all ? left / all : 0; };
  const goals = s.goals.reduce((a, g) => a + E.goalSaved(b, g), 0);
  const sum = (dir: Loan['dir']) => s.loans.reduce((a, l) => (l.dir === dir ? a + E.loanLeft(b, l) : a), 0);
  const lent = sum('lent');
  const owed = sum('owed');
  const target = E.emergencyTarget(s);
  const entries = s.txs.filter((t) => t.date === now && t.kind !== 'move').sort((x, y) => y.at - x.at);
  const bills = s.bills.filter((x) => diffDays(now, x.next) <= 7).sort((x, y) => (x.next < y.next ? -1 : 1));
  const debts = s.loans.filter((l) => l.dir === 'owed' && l.due && E.loanLeft(b, l) > 0 && diffDays(now, l.due) <= 7);

  return (
    <main>
      <section class={`hero${over ? ' over' : ''}`}>
        <header><div><h1>{greeting(new Date().getHours())}{s.settings.name ? `, ${s.settings.name}` : ''}</h1><small>{fmtLong(now)}</small></div><span><button type="button" class="icon" aria-label={s.settings.theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'} onClick={switchTheme}><Icon n={s.settings.theme === 'dark' ? 'sun' : 'moon'} /></button><button type="button" class="icon" aria-label="Settings" onClick={() => openSettings(true)}><Icon n="gear" /></button></span></header>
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
      {f && !due && p.short === 0 && (
        <p class="pace">{f.runsOut ? <>You’ve been spending about <b>{rupees(f.pace)}</b> a day. At that pace the money runs out on <b>{fmtShort(f.runsOut)}</b>.</> : <>At your recent pace of <b>{rupees(f.pace)}</b> a day, you’ll reach payday with <b>{rupees(f.endBalance)}</b> to spare.</>}</p>
      )}

      <section>
        <h2>Today</h2>
        {entries.length ? entries.map((t) => <TxRow key={t.id} s={s} t={t} />) : <button type="button" class="empty" onClick={() => openSheet('New entry', <AddSheet />)}>Nothing yet. Add what you spend and your limit adjusts itself.</button>}
      </section>

      {bills.length + debts.length > 0 && (
        <section>
          <h2>Due soon</h2>
          {bills.map((x) => (
            <div class="row" key={x.id}>
              <span class="disc"><Icon n="bills" size={20} /></span>
              <span class="grow"><strong>{x.name}</strong><small>{x.next < now ? `Was due ${fmtShort(x.next)}` : `Due ${relDayIn(x.next, now)}`}, {money(x.amount)}</small></span>
              <button type="button" class="ghost small" onClick={() => commitUndoable(E.payBill(getState(), x.id, x.amount, now), `${x.name} paid`)}>Mark paid</button>
            </div>
          ))}
          {debts.map((l) => (
            <div class="row" key={l.id}>
              <span class="disc"><Icon n="lent" size={20} /></span>
              <span class="grow"><strong>{l.person}</strong><small>{l.due! < now ? `Was due ${fmtShort(l.due!)}` : `Due ${relDayIn(l.due!, now)}`}, {money(E.nextPayment(b, l))}</small></span>
              <button type="button" class="ghost small" onClick={() => openSheet('Pay a loan', <PaySheet loan={l} />)}>Pay</button>
            </div>
          ))}
        </section>
      )}

      <section>
        <h2>Your money <button type="button" class="link" onClick={() => openSheet('Your split', <SplitSheet />)}>Change split</button></h2>
        <div class="pots">
          <Pot name="Needs" amount={b.needs} f={share('needs')} tone="needs" sub={p.billsHeld ? `${rupees(p.billsHeld)} held for payments` : 'Left this cycle'} />
          <Pot name="Wants" amount={b.wants} f={share('wants')} tone="wants" sub="Left this cycle" />
          <Pot name="Savings" amount={b.savings + goals} f={b.savings + goals > 0 ? 1 : 0} tone="savings" sub={goals ? `${rupees(goals)} in goals` : 'Free to use for goals'} onClick={() => go('plan')} />
          <Pot name="Emergency" amount={b.emergency} f={target ? b.emergency / target : 0} tone="emergency" sub={`Target ${rupees(target)}`} onClick={() => go('plan')} />
          {lent > 0 && <Pot name="Lent out" amount={lent} tone="lent" sub="To be paid back" onClick={() => go('lent')} />}
          {owed > 0 && <Pot name="You owe" amount={owed} tone="lent" sub="Loans to pay back" onClick={() => go('lent')} />}
        </div>
      </section>
      {b.needs < 0 !== b.wants < 0 && b.needs + b.wants >= 0 && (
        <button type="button" class="ghost" onClick={() => commit(E.move(getState(), b.needs < 0 ? 'wants' : 'needs', b.needs < 0 ? 'needs' : 'wants', Math.abs(Math.min(b.needs, b.wants)), now, 'Balanced'))}>
          {b.needs < 0 ? 'Needs went over. Cover it from wants' : 'Wants went over. Cover it from needs'}
        </button>
      )}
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

function Pot({ name, amount, sub, f, tone, onClick }: { name: string; amount: number; sub: string; f?: number; tone: string; onClick?: () => void }) {
  const body = <><span class="grow"><strong>{name}</strong><small>{sub}</small></span><span class="num">{rupees(amount)}</span>{f !== undefined && <Bar f={f} tone={tone} />}</>;
  return onClick ? <button type="button" class="pot" onClick={onClick}>{body}</button> : <div class="pot">{body}</div>;
}
