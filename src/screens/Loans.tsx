import { useState } from 'preact/hooks';
import * as E from '../core/engine';
import { money, rupees } from '../core/money';
import type { Loan } from '../core/model';
import { dueText, LoanSheet, PaySheet } from '../loans';
import { AddRow, AddSheet } from '../sheets';
import { useStore } from '../store';
import { Bar, Pills, Roll } from '../ui/kit';
import { openSheet } from '../ui/shell';
import { HelpButton } from './Help';

export function Loans() {
  const { s, now } = useStore();
  const b = E.balances(s);
  const all = s.loans.map((l) => ({ l, left: E.loanLeft(b, l) }));
  const total = (d: Loan['dir']) => all.reduce((a, x) => (x.l.dir === d ? a + x.left : a), 0);
  const [dir, setDir] = useState<Loan['dir']>(() => (total('owed') > 0 && !total('lent') ? 'owed' : 'lent'));
  const lent = dir === 'lent';
  const mine = all.filter((x) => x.l.dir === dir);
  const open = mine.filter((x) => x.left > 0).sort((x, y) => ((x.l.due ?? '9') < (y.l.due ?? '9') ? -1 : 1));
  const settled = mine.filter((x) => x.left <= 0).reverse();
  const late = open.filter((x) => x.l.due && x.l.due < now).length;
  const details = (l: Loan) => openSheet(l.person, <LoanSheet id={l.id} />);

  return (
    <main class="page">
      <header class="bar-head"><h1>Loans</h1><HelpButton tab="lent" /></header>
      <div class="pad"><Pills label="Which loans" value={dir} onPick={setDir} options={[{ id: 'lent', name: 'They owe me' }, { id: 'owed', name: 'I owe' }]} /></div>
      <p class="label">{lent ? 'To be paid back to you' : 'For you to pay back'}</p>
      <p class="big"><Roll value={total(dir)} format={rupees} /></p>
      <p class="label">{open.length ? `${open.length} ${open.length === 1 ? 'loan' : 'loans'}${late ? `, ${late} overdue` : ''}` : lent ? 'Nobody owes you anything' : 'You don’t owe anyone'}</p>
      <section class="tickets">
        {open.map(({ l, left }) => (
          <div class={`ticket ${l.dir}`} key={l.id}>
            <button type="button" class="ticket-main" aria-label={`${l.person}, ${money(left)} left, details`} onClick={() => details(l)}>
              <span class="initial" aria-hidden="true">{l.person[0].toUpperCase()}</span>
              <span class="grow"><strong>{l.person}</strong><small>{left < l.amount ? `${money(l.amount - left)} of ${money(l.amount)} paid` : l.monthly ? `${money(l.monthly)} a month` : 'Nothing paid yet'}</small></span>
              <span class="num">{money(left)}</span>
              <Bar f={1 - left / l.amount} tone="savings" />
            </button>
            <div class="ticket-foot"><span class={l.due && l.due < now ? 'late' : ''}>{dueText(l, now)}</span><button type="button" class="ghost small" onClick={() => openSheet(lent ? 'Money back' : 'Pay a loan', <PaySheet loan={l} />)}>{lent ? 'They paid' : 'Pay'}</button></div>
          </div>
        ))}
        <AddRow onClick={() => openSheet('New entry', <AddSheet mode="loan" dir={dir} />)}>{lent ? 'Lend money' : 'Add a loan I owe'}</AddRow>
      </section>
      {settled.length > 0 && (
        <section>
          <h2>Settled</h2>
          {settled.map(({ l }) => (
            <button type="button" class="loan done" key={l.id} onClick={() => details(l)}>
              <span class="initial" aria-hidden="true">{l.person[0].toUpperCase()}</span>
              <span class="grow"><strong>{l.person}</strong><small>All paid</small></span><span class="num">{money(l.amount)}</span>
            </button>
          ))}
        </section>
      )}
    </main>
  );
}
