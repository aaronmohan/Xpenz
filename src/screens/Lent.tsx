import { fmtShort } from '../core/date';
import * as E from '../core/engine';
import { money, rupees } from '../core/money';
import type { Loan } from '../core/model';
import { isNative, shareText } from '../native';
import { AddRow, AddSheet, RepaySheet } from '../sheets';
import { getState, useStore } from '../store';
import { Bar, Roll } from '../ui/kit';
import { commitUndoable, openMenu, openSheet } from '../ui/shell';

export function Lent() {
  const { s, now } = useStore();
  const b = E.balances(s);
  const all = s.loans.map((l) => ({ l, left: E.loanLeft(b, l) }));
  const open = all.filter((x) => x.left > 0).sort((x, y) => ((x.l.due ?? '9') < (y.l.due ?? '9') ? -1 : 1));
  const settled = all.filter((x) => x.left <= 0).reverse();
  const total = open.reduce((a, x) => a + x.left, 0);
  const late = open.filter((x) => x.l.due && x.l.due < now).length;
  const remove = (l: Loan) => ({ label: 'Delete', danger: true, run: () => commitUndoable(E.removeLoan(getState(), l.id), `Loan to ${l.person} deleted`) });

  return (
    <main class="page">
      <header class="bar-head"><h1>Lent</h1></header>
      <p class="label">To be paid back</p>
      <p class="big"><Roll value={total} format={rupees} /></p>
      <p class="label">{open.length ? `${open.length} ${open.length === 1 ? 'loan' : 'loans'}${late ? `, ${late} overdue` : ''}` : 'Nobody owes you anything'}</p>
      <section>
        {open.map(({ l, left }) => (
          <button type="button" class="loan" key={l.id} aria-haspopup="menu" onClick={(e) => openMenu(e, [
            { label: 'They paid me', run: () => openSheet(`${l.person} paid back`, <RepaySheet loan={l} />) },
            ...(isNative ? [{ label: 'Send a reminder', run: () => shareText(`Hi ${l.person}, a small reminder about the ${money(left)} from ${fmtShort(l.date)}. Thank you!`).catch(() => {}) }] : []),
            remove(l),
          ])}>
            <span class="initial" aria-hidden="true">{l.person[0].toUpperCase()}</span>
            <span class="grow"><strong>{l.person}</strong><small class={l.due && l.due < now ? 'late' : ''}>{l.due ? (l.due < now ? `Overdue since ${fmtShort(l.due)}` : `Due ${fmtShort(l.due)}`) : `Since ${fmtShort(l.date)}`}</small></span>
            <span class="num">{money(left)}{left < l.amount && <small>of {money(l.amount)}</small>}</span>
            {left < l.amount && <Bar f={1 - left / l.amount} tone="savings" />}
          </button>
        ))}
        <AddRow onClick={() => openSheet('New entry', <AddSheet mode="lend" />)}>Record a loan</AddRow>
      </section>
      {settled.length > 0 && (
        <section>
          <h2>Settled</h2>
          {settled.map(({ l }) => (
            <button type="button" class="loan done" key={l.id} aria-haspopup="menu" onClick={(e) => openMenu(e, [remove(l)])}>
              <span class="initial" aria-hidden="true">{l.person[0].toUpperCase()}</span>
              <span class="grow"><strong>{l.person}</strong><small>Lent {fmtShort(l.date)}</small></span><span class="num">{money(l.amount)}</span>
            </button>
          ))}
        </section>
      )}
    </main>
  );
}
