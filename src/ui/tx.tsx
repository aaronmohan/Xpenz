import { relDay } from '../core/date';
import { canDelete, removeTx } from '../core/engine';
import { money } from '../core/money';
import { catName, CATEGORIES, type Pot, type State, type Tx } from '../core/model';
import { getNow, getState } from '../store';
import { AddSheet } from '../sheets';
import { Icon } from './icons';
import { commitUndoable, openMenu, openSheet, type MenuItem } from './shell';

const POTS: Record<string, string> = { needs: 'Needs', wants: 'Wants', savings: 'Savings', emergency: 'Emergency fund' };
export function potName(s: State, p: Pot): string {
  if (p.startsWith('goal:')) return s.goals.find((g) => `goal:${g.id}` === p)?.name ?? 'Goal';
  return POTS[p] ?? 'Lent';
}

export function describe(s: State, t: Tx): { icon: string; title: string; sub: string; sign: '−' | '+' | '' } {
  const keys = Object.keys(t.delta) as Pot[];
  switch (t.kind) {
    case 'expense': {
      const name = catName(t.cat);
      const pot = potName(s, keys[0]);
      return { icon: t.billId ? 'bills' : CATEGORIES.some((c) => c.id === t.cat) ? t.cat! : 'other', title: t.note || name, sub: t.note ? `${name}, ${pot}` : pot, sign: '−' };
    }
    case 'salary': return { icon: 'in', title: 'Salary', sub: t.carried ? `${money(t.carried)} ${t.carried > 0 ? 'left over added' : 'overspend covered'}` : 'Split into your pots', sign: '+' };
    case 'opening': return { icon: 'in', title: t.note ?? 'Starting money', sub: 'Set at the start', sign: '+' };
    case 'income': return { icon: 'in', title: t.note || 'Extra money', sub: keys.length > 1 ? 'Split into your pots' : 'Added to daily money', sign: '+' };
    case 'lend': return { icon: 'lent', title: `Lent to ${t.note}`, sub: `From ${potName(s, keys[0]) === 'Wants' ? 'daily money' : potName(s, keys[0]).toLowerCase()}`, sign: '−' };
    case 'borrow': return { icon: 'repaid', title: `Borrowed from ${t.note}`, sub: keys.length > 1 ? `Added to ${potName(s, keys[0]) === 'Wants' ? 'daily money' : potName(s, keys[0]).toLowerCase()}` : 'Recorded as owed', sign: keys.length > 1 ? '+' : '' };
    case 'payback': return { icon: 'lent', title: `Paid ${t.note}`, sub: 'Loan payment', sign: '−' };
    case 'repay': return { icon: 'repaid', title: `${t.note} paid back`, sub: 'Returned to where it came from', sign: '+' };
    case 'move': {
      if (t.resplit) return { icon: 'move', title: 'Percentages changed', sub: 'This month’s money shared out again', sign: '' };
      const from = keys.find((k) => t.delta[k]! < 0)!;
      const to = keys.find((k) => t.delta[k]! > 0)!;
      return { icon: 'move', title: `${potName(s, from)} to ${potName(s, to)}`, sub: t.note ?? 'Moved', sign: '' };
    }
  }
}

export function TxRow({ s, t, showDay }: { s: State; t: Tx; showDay?: boolean }) {
  const d = describe(s, t);
  const items: MenuItem[] = [];
  if (t.kind === 'expense' && !t.billId && !t.goalId) items.push({ label: 'Edit', run: () => openSheet('Edit expense', <AddSheet edit={t} />) });
  if (canDelete(s, t)) items.push({ label: 'Delete', danger: true, run: () => commitUndoable(removeTx(getState(), t.id), `${d.title} deleted`) });
  const body = (
    <>
      <span class={`disc${d.sign === '+' ? ' plus' : ''}`}><Icon n={d.icon} size={20} /></span>
      <span class="grow"><strong>{d.title}</strong><small>{showDay ? `${relDay(t.date, getNow())}, ` : ''}{d.sub}</small></span>
      <span class="num">{d.sign}{money(t.amount)}</span>
    </>
  );
  return items.length ? <button type="button" class="row" aria-haspopup="menu" onClick={(e) => openMenu(e, items)}>{body}</button> : <div class="row">{body}</div>;
}
