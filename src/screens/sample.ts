import { addDays, type Day } from '../core/date';
import * as E from '../core/engine';
import { emptyState, type State } from '../core/model';

const R = (n: number) => n * 100;

/** Three weeks of believable use, ending today, for the tour. */
export function sample(now: Day, theme: State['settings']['theme']): State {
  const d = (ago: number) => addDays(now, -ago);
  const blank = emptyState();
  let s = E.start({ ...blank, settings: { ...blank.settings, theme, name: '' } }, { income: R(50000), payday: 1, split: blank.settings.split, onHand: R(50000), savings: R(4000), emergency: R(58000), now: d(18) });
  s = E.postponeSalary(s, addDays(now, 12));
  s = { ...s, goals: [
    { id: 'a', name: 'Goa trip', target: R(24000), by: addDays(now, 120) },
    { id: 'b', name: 'New phone', target: R(18000), by: addDays(now, 80) },
  ], bills: [
    { id: 'p', name: 'Electricity', amount: R(1400), day: Number(addDays(now, 3).slice(8)), every: 2, next: addDays(now, 3) },
    { id: 'r', name: 'Rent', amount: R(9000), day: Number(addDays(now, 16).slice(8)), every: 1, next: addDays(now, 16) },
  ] };
  s = E.move(s, 'savings', 'goal:a', R(9000), d(18));
  s = E.move(s, 'savings', 'goal:b', R(4000), d(18));
  const spent: [number, number, 'needs' | 'wants', string][] = [[17, 640, 'needs', 'groceries'], [16, 220, 'needs', 'travel'], [15, 780, 'wants', 'eatingout'], [13, 1350, 'wants', 'shopping'], [12, 310, 'needs', 'food'], [10, 890, 'needs', 'groceries'], [9, 240, 'needs', 'travel'], [7, 1600, 'wants', 'fun'], [6, 430, 'needs', 'health'], [4, 560, 'needs', 'food'], [3, 920, 'needs', 'groceries'], [1, 380, 'wants', 'eatingout'], [0, 180, 'needs', 'food']];
  for (const [ago, n, pot, cat] of spent) s = E.addExpense(s, { amount: R(n), date: d(ago), pot, cat });
  s = E.lend(s, { person: 'Ravi', amount: R(3000), date: d(12), from: 'wants', due: addDays(now, 5) });
  s = E.payLoan(s, s.loans[0].id, R(1000), d(2));
  s = E.lend(s, { person: 'Meera', amount: R(1200), date: d(6), from: 'savings' });
  return s;
}
