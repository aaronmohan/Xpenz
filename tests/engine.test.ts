import { describe, expect, it } from 'vitest';
import * as E from '../src/core/engine';
import { readState } from '../src/store';
import { EVERY, greeting, reminderHours, reminders } from '../src/core/remind';
import { addDays, diffDays, nextPayday, paydayAfterCredit } from '../src/core/date';
import { money, parseMoney, splitExact, compact } from '../src/core/money';
import { rebalance, SHARES } from '../src/core/split';
import { DEFAULT_SPLIT, emptyState, type State } from '../src/core/model';
import { addCat, catInfo, catsOf, deleteCat, deletedCats, restoreCat } from '../src/core/cats';

const R = (n: number) => n * 100;
const NOW = '2026-12-21';
const begin = (onHand: number, o: Partial<Parameters<typeof E.start>[1]> = {}) =>
  E.start(emptyState(), { income: R(50000), payday: 1, split: DEFAULT_SPLIT, onHand: R(onHand), savings: 0, emergency: 0, now: NOW, ...o });
const total = (s: State) => Object.values(E.balances(s)).reduce((a, b) => a + b, 0);

describe('money', () => {
  it('splits without losing a paisa', () => {
    for (let i = 0; i < 2000; i++) {
      const t = Math.floor(Math.random() * 1e8) - 2e7;
      const w = [0, 0, 0, 0].map(() => Math.floor(Math.random() * 50));
      if (!w.some(Boolean)) continue;
      const parts = splitExact(t, w);
      expect(parts.reduce((a, b) => a + b, 0)).toBe(t);
      w.forEach((x, k) => x === 0 && expect(parts[k]).toBe(0));
    }
  });
  it('reads and writes rupees', () => {
    expect(parseMoney('1,250.5')).toBe(125050);
    expect(parseMoney('0.29')).toBe(29);
    for (const bad of ['', 'abc', '-5', '1.234', '1.2.3']) expect(parseMoney(bad)).toBeNull();
    expect(money(R(124500))).toBe('₹1,24,500');
    expect(money(-12345)).toBe('−₹123.45');
    expect(compact(R(124500))).toBe('₹1.2L');
  });
});

describe('paydays', () => {
  it('handles short months and year ends', () => {
    expect(nextPayday('2026-12-21', 1)).toBe('2027-01-01');
    expect(nextPayday('2027-01-31', 31)).toBe('2027-02-28');
    expect(nextPayday('2027-01-01', 1)).toBe('2027-02-01');
  });
  it('early or late credit still leads to next month', () => {
    expect(paydayAfterCredit('2027-01-30', 1)).toBe('2027-03-01');
    expect(paydayAfterCredit('2027-01-01', 1)).toBe('2027-02-01');
    expect(paydayAfterCredit('2027-01-05', 1)).toBe('2027-02-01');
    expect(paydayAfterCredit('2027-01-31', 31)).toBe('2027-02-28');
  });
  it('every credit gives a cycle of sensible length', () => {
    for (let dom = 1; dom <= 31; dom++)
      for (let i = 0; i < 365; i++) {
        const d = addDays('2027-01-01', i);
        const n = diffDays(d, paydayAfterCredit(d, dom));
        expect(n).toBeGreaterThanOrEqual(14);
        expect(n).toBeLessThanOrEqual(46);
      }
  });
});

describe('daily limit', () => {
  // 11 days to go including today. 70% of the money is spendable.
  const s = () => begin(5500 / 0.7);
  it('matches the agreed example: ₹900 on a ₹500 day with 10 days after it → ₹460', () => {
    expect(E.dayPlan(s(), NOW)).toMatchObject({ limit: R(500), daysLeft: 11, left: R(500) });
    const p = E.dayPlan(E.addExpense(s(), { amount: R(900), date: NOW, pot: 'needs' }), NOW);
    expect(p).toMatchObject({ limit: R(500), left: -R(400), nextLimit: R(460), shift: -R(40) });
  });
  it('underspending raises the coming days', () => {
    const p = E.dayPlan(E.addExpense(s(), { amount: R(100), date: NOW, pot: 'wants' }), NOW);
    expect(p.nextLimit).toBe(R(540));
  });
  it('previewing an expense equals saving it', () => {
    const saved = E.dayPlan(E.addExpense(s(), { amount: R(777), date: NOW, pot: 'needs' }), NOW);
    expect(E.dayPlan(s(), NOW, R(777))).toEqual(saved);
  });
  it('holds unpaid bills back, and paying one changes nothing', () => {
    const b = { ...s(), bills: [{ id: 'r', name: 'Rent', amount: R(1100), day: 25, every: 1, next: '2026-12-25' }] };
    expect(E.dayPlan(b, NOW).limit).toBe(R(400));
    expect(E.dayPlan(E.payBill(b, 'r', R(1100), NOW), NOW)).toMatchObject({ limit: R(400), spent: 0 });
  });
  it('never goes below zero and reports the shortfall', () => {
    const p = E.dayPlan(E.addExpense(s(), { amount: R(6000), date: NOW, pot: 'needs' }), NOW);
    expect(p).toMatchObject({ nextLimit: 0, short: R(500) });
  });
  it('emergency spending leaves the limit alone', () => {
    const p = E.dayPlan(E.addExpense(s(), { amount: R(300), date: NOW, pot: 'emergency' }), NOW);
    expect(p).toMatchObject({ limit: R(500), spent: 0 });
  });
  it('works on the last day and when salary is overdue', () => {
    expect(E.dayPlan(s(), '2026-12-31')).toMatchObject({ daysLeft: 1, nextLimit: null, limit: R(5500) });
    expect(E.dayPlan(s(), '2027-01-04').daysLeft).toBe(1);
    expect(E.dayPlan(E.postponeSalary(s(), '2027-01-06'), '2027-01-01').limit).toBe(R(1100));
  });
});

describe('salary', () => {
  it('adds what is left and splits the total again', () => {
    let s = begin(10000);
    s = E.addExpense(s, { amount: R(4000), date: NOW, pot: 'needs' });
    expect(E.leftover(s)).toBe(R(3000));
    const n = E.creditSalary(s, R(50000), '2027-01-01');
    expect(E.balances(n)).toMatchObject({ needs: R(26500), wants: R(10600), savings: R(2000 + 10600), emergency: R(1000 + 5300) });
    expect(E.cycleOf(n)).toMatchObject({ start: '2027-01-01', end: '2027-02-01' });
  });
  it('takes overspending out of the new salary first', () => {
    const s = E.addExpense(begin(10000), { amount: R(9000), date: NOW, pot: 'wants' });
    const b = E.balances(E.creditSalary(s, R(50000), '2027-01-01'));
    expect(b.needs + b.wants).toBe(R(48000 * 0.7));
  });
  it('sends money the emergency fund has no room for to savings', () => {
    const s = begin(10000, { emergency: R(150000) - R(500) });
    expect(E.balances(s)).toMatchObject({ emergency: R(150000), savings: R(2500) });
  });
  it('shares savings between goals by need', () => {
    let s = begin(0);
    s = { ...s, goals: [
      { id: 'a', name: 'A', target: R(60000), by: addDays('2027-01-01', 60) },
      { id: 'b', name: 'B', target: R(20000), by: addDays('2027-01-01', 60) } ] };
    const b = E.balances(E.creditSalary(s, R(50000), '2027-01-01'));
    expect([b['goal:a'], b['goal:b'], b.savings]).toEqual([R(7500), R(2500), 0]);
  });
});

describe('percentages', () => {
  const sum = (x: typeof DEFAULT_SPLIT) => SHARES.reduce((a, k) => a + x[k], 0);
  it('keeps what was set by hand and always totals 100', () => {
    let x = rebalance(DEFAULT_SPLIT, 'needs', 45, ['needs']);
    x = rebalance(x, 'wants', 25, ['needs', 'wants']);
    x = rebalance(x, 'savings', 22, ['needs', 'wants', 'savings']);
    expect(x).toEqual({ needs: 45, wants: 25, savings: 22, emergency: 8 });
    // All four set: the oldest gives way.
    expect(rebalance(x, 'emergency', 13, ['needs', 'wants', 'savings', 'emergency'])).toEqual({ needs: 40, wants: 25, savings: 22, emergency: 13 });
  });
  it('totals 100 for any input', () => {
    let x = DEFAULT_SPLIT;
    for (let i = 0; i < 3000; i++) {
      const set = SHARES.filter(() => Math.random() < 0.5).sort(() => Math.random() - 0.5);
      const k = SHARES[i % 4];
      const v = Math.floor(Math.random() * 101);
      x = rebalance(x, k, v, set);
      expect(x[k]).toBe(v);
      expect(sum(x)).toBe(100);
      for (const s of SHARES) expect(x[s]).toBeGreaterThanOrEqual(0);
    }
  });
  const split = { needs: 40, wants: 10, savings: 35, emergency: 15 };
  it('applied now, matches having chosen them on salary day', () => {
    const spend = (s: State) => E.addExpense(s, { amount: R(700), date: NOW, pot: 'needs' });
    const changed = E.changeSplit(spend(begin(10000)), split, NOW);
    expect(E.balances(changed)).toEqual(E.balances(spend(begin(10000, { split }))));
    // And back again, including for data saved before allocations were stored.
    expect(E.balances(E.changeSplit(changed, DEFAULT_SPLIT, NOW))).toEqual(E.balances(spend(begin(10000))));
    const old = spend(begin(10000));
    old.cycles = old.cycles.map(({ alloc: _, ...c }) => c);
    expect(E.balances(E.changeSplit(old, split, NOW))).toEqual(E.balances(changed));
  });
  it('from next salary, leaves balances alone', () => {
    const s = begin(10000);
    expect(E.balances(E.changeSplit(s, split, null))).toEqual(E.balances(s));
  });
  it('never takes back money that is spent or in goals, and conserves the total', () => {
    let s = E.move(begin(10000), 'savings', 'goal:g', R(1900), NOW);
    s = E.changeSplit(s, { needs: 80, wants: 20, savings: 0, emergency: 0 }, NOW);
    expect(E.balances(s)).toMatchObject({ savings: 0, emergency: 0, 'goal:g': R(1900) });
    expect(total(s)).toBe(R(10000));
    let t = E.addExpense(begin(10000), { amount: R(6900), date: NOW, pot: 'needs' });
    t = E.changeSplit(t, { needs: 0, wants: 0, savings: 100, emergency: 0 }, NOW);
    expect(E.dayPlan(t, NOW).free).toBe(0);
    expect(total(t)).toBe(R(3100));
  });
});

describe('lending', () => {
  it('comes back to where it was lent from, never more than is owed', () => {
    let s = begin(10000);
    const before = E.balances(s);
    s = E.lend(s, { person: 'Ravi', amount: R(1000), date: NOW, from: 'savings' });
    expect(E.balances(s).savings).toBe(before.savings - R(1000));
    s = E.payLoan(s, s.loans[0].id, R(400), NOW);
    expect(E.loanLeft(E.balances(s), s.loans[0])).toBe(R(600));
    s = E.payLoan(s, s.loans[0].id, R(9999), NOW);
    expect(E.balances(s).savings).toBe(before.savings);
    expect(total(s)).toBe(R(10000));
  });
});

describe('bills that come every few months', () => {
  const power = { id: 'e', name: 'Electricity', amount: R(1100), day: 23, every: 2, next: '2026-12-23' };
  it('is held back only in the cycle it falls due, then skips a month', () => {
    let s: State = { ...begin(5500 / 0.7), bills: [power] };
    expect(E.dayPlan(s, NOW).limit).toBe(R(400));
    s = E.payBill(s, 'e', R(1100), NOW);
    expect(s.bills[0].next).toBe('2027-02-23');
    expect(E.dayPlan(s, NOW).limit).toBe(R(400));
    s = E.creditSalary(s, R(50000), '2027-01-01');
    expect(E.heldBack(s)).toBe(0);
    s = E.creditSalary(s, R(50000), '2027-02-01');
    expect(E.heldBack(s)).toBe(R(1100));
  });
  it('stays due when it is missed, and undoing a payment restores the date', () => {
    const s: State = { ...begin(8000), bills: [power] };
    expect(E.heldBack(E.creditSalary(s, R(50000), '2027-01-01'))).toBe(R(1100));
    const paid = E.payBill(s, 'e', R(900), NOW);
    expect(E.removeTx(paid, paid.txs.at(-1)!.id).bills[0].next).toBe('2026-12-23');
  });
  it('keeps the 31st through short months', () => {
    let s: State = { ...begin(8000), bills: [{ ...power, day: 31, every: 1, next: '2027-01-31' }] };
    s = E.payBill(s, 'e', 100, NOW);
    expect(s.bills[0].next).toBe('2027-02-28');
    expect(E.payBill(s, 'e', 100, NOW).bills[0].next).toBe('2027-03-31');
  });
});

describe('money I owe', () => {
  it('borrowing adds spendable money, but what is due before payday is held back', () => {
    const s = begin(5500 / 0.7);
    const later = E.borrow(s, { person: 'Bank', amount: R(1100), date: NOW, from: 'wants', due: '2027-01-20' });
    expect(E.dayPlan(later, NOW).limit).toBe(R(600));
    const soon = E.borrow(s, { person: 'Asha', amount: R(1100), date: NOW, from: 'wants', due: '2026-12-28' });
    expect(E.dayPlan(soon, NOW).limit).toBe(R(500));
    const paid = E.payLoan(soon, soon.loans[0].id, R(1100), NOW);
    expect(E.dayPlan(paid, NOW)).toMatchObject({ limit: R(500), spent: 0 });
    expect(E.loanLeft(E.balances(paid), paid.loans[0])).toBe(0);
  });
  it('instalments hold one payment at a time and move the date on', () => {
    let s = E.borrow(begin(5500 / 0.7), { person: 'Bike loan', amount: R(3000), date: NOW, from: 'wants', received: false, due: '2026-12-28', dueDay: 28, monthly: R(1100) });
    const id = s.loans[0].id;
    expect(E.dayPlan(s, NOW).limit).toBe(R(400));
    s = E.payLoan(s, id, R(1100), NOW);
    expect(s.loans[0].due).toBe('2027-01-28');
    expect(E.dayPlan(s, NOW).limit).toBe(R(400));
    expect(E.monthStats(s, '2026-12').total).toBe(R(1100));
    expect(E.removeTx(s, s.txs.at(-1)!.id).loans[0].due).toBe('2026-12-28');
  });
});

describe('data from version 1.3', () => {
  it('is brought up to date without changing the daily limit', () => {
    const s = begin(8000);
    const id = s.cycles[0].id;
    const old = JSON.stringify({ ...s, loans: [{ id: 'l', person: 'Ravi', amount: 100, date: NOW, from: 'wants' }], bills: [
      { id: 'a', name: 'A', amount: 100, day: 25, paidIn: [] }, { id: 'b', name: 'B', amount: 100, day: 25, paidIn: [id] }] });
    const up = readState(old)!;
    expect(up.bills).toEqual([{ id: 'a', name: 'A', amount: 100, day: 25, every: 1, next: '2026-12-25' }, { id: 'b', name: 'B', amount: 100, day: 25, every: 1, next: '2027-01-25' }]);
    expect(up.loans[0].dir).toBe('lent');
    expect(up.settings.theme).toBe('dark');
    expect(readState(JSON.stringify(up))).toEqual(up);
  });
});

describe('forecast', () => {
  it('waits for three days, then warns when the pace is too high', () => {
    let s = begin(5500 / 0.7);
    expect(E.forecast(s, addDays(NOW, 2))).toBeNull();
    for (let i = 0; i < 4; i++) s = E.addExpense(s, { amount: R(1000), date: addDays(NOW, i), pot: 'needs' });
    const f = E.forecast(s, addDays(NOW, 4))!;
    expect(f.pace).toBe(R(1000));
    expect(f.endBalance).toBe(R(1500 - 7000));
    expect(f.runsOut).toBe(addDays(NOW, 5));
  });
});

describe('the ledger', () => {
  it('conserves money through any sequence of actions', () => {
    for (let run = 0; run < 60; run++) {
      let s = begin(20000, { savings: R(3000), emergency: R(1000) });
      s = { ...s, goals: [{ id: 'g', name: 'G', target: R(9000), by: addDays(NOW, 200) }], bills: [{ id: 'r', name: 'Rent', amount: R(800), day: 25, every: 1, next: '2026-12-25' }] };
      if (run % 2) s = E.changeSplit(s, DEFAULT_SPLIT, NOW, { wants: R(run * 100), savings: R(2000), emergency: R(run * 50) });
      let now = NOW;
      for (let i = 0; i < 80; i++) {
        const amt = 1 + Math.floor(Math.random() * R(900));
        const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];
        switch (Math.floor(Math.random() * 10)) {
          case 0: case 1: case 2: s = E.addExpense(s, { amount: amt, date: now, pot: pick(['needs', 'wants', 'emergency'] as const) }); break;
          case 3: s = E.addIncome(s, amt, now, pick(['split', 'daily'] as const)); break;
          case 4: if (Math.random() < 0.5) s = E.borrow(s, { person: 'B', amount: amt, date: now, from: 'wants', due: now, monthly: 5000, received: Math.random() < 0.5 }); else s = E.lend(s, { person: 'P', amount: amt, date: now, from: pick(['wants', 'savings'] as const) }); break;
          case 5: if (s.loans.length) s = E.payLoan(s, pick(s.loans).id, amt, now); break;
          case 6: s = E.removeTx(s, pick(s.txs).id); break;
          case 7: s = E.payBill(s, 'r', amt, now); break;
          case 8: now = addDays(now, 5); if (E.salaryDue(s, now)) s = E.creditSalary(s, R(50000), now); break;
          case 9: if (s.loans.length && Math.random() < 0.3) s = E.removeLoan(s, pick(s.loans).id); break;
        }
        const inflow = s.txs.filter((t) => ['opening', 'salary', 'income'].includes(t.kind)).reduce((a, t) => a + t.amount, 0);
        const debts = s.txs.filter((t) => t.kind === 'borrow' && Object.keys(t.delta).length === 1).reduce((a, t) => a + t.amount, 0);
        const out = debts + s.txs.filter((t) => t.kind === 'expense').reduce((a, t) => a + t.amount, 0);
        expect(total(s)).toBe(inflow - out);
        const q = E.quotas(s), b = E.balances(s);
        expect(q.left).toBe(b.needs + b.wants + b.savings + b.emergency + (b['goal:g'] ?? 0));
        for (const x of q.parts) { expect(x.total).toBe(x.left + x.used); expect(x.used).toBeGreaterThanOrEqual(0); }
      }
    }
  });
  it('deleting a bill payment makes the bill due again', () => {
    let s: State = { ...begin(10000), bills: [{ id: 'r', name: 'Rent', amount: R(800), day: 25, every: 1, next: '2026-12-25' }] };
    s = E.payBill(s, 'r', R(800), NOW);
    expect(E.unpaidBills(s)).toHaveLength(0);
    expect(E.unpaidBills(E.removeTx(s, s.txs.at(-1)!.id))).toHaveLength(1);
  });
  it('buying or removing a goal empties its pot', () => {
    let s: State = { ...begin(10000), goals: [{ id: 'g', name: 'G', target: R(1000), by: addDays(NOW, 60) }] };
    s = E.move(s, 'savings', 'goal:g', R(1000), NOW);
    expect(E.balances(E.buyGoal(s, 'g', NOW))['goal:g']).toBe(0);
    expect(E.dayPlan(E.buyGoal(s, 'g', NOW), NOW).spent).toBe(0);
    expect(E.balances(E.removeGoal(s, 'g', NOW)).savings).toBe(R(2000));
  });
});

describe('reminders', () => {
  const g = emptyState().settings;
  it('come every 6 hours by default, but not at night', () => {
    expect(reminderHours(g)).toEqual([9, 15, 21]);
    expect(reminderHours({ ...g, quiet: false })).toEqual([3, 9, 15, 21]);
  });
  it('follow any choice of interval and quiet hours', () => {
    for (const remindEvery of EVERY) expect(reminderHours({ ...g, quiet: false, remindEvery })).toHaveLength(24 / remindEvery);
    expect(reminderHours({ ...g, remindEvery: 4, quietFrom: 13, quietTo: 18 })).toEqual([1, 5, 9, 21]);
    expect(reminderHours({ ...g, remindEvery: 24, remindFrom: 23 })).toEqual([]);
    expect(reminderHours({ ...g, quietFrom: 8, quietTo: 8 })).toEqual([3, 9, 15, 21]);
  });
  it('start after the current hour and cover two weeks', () => {
    const r = reminders({ ...begin(5500), settings: { ...begin(5500).settings, remindSalary: false, remindReport: false } }, NOW, 15);
    expect(r[0]).toMatchObject({ day: NOW, hour: 21, title: 'Spent anything?' });
    expect(r).toHaveLength(1 + 13 * 3);
  });
  it('name what is due until it is paid, then ask about the salary', () => {
    const s: State = { ...begin(5500), bills: [{ id: 'b', name: 'Electricity', amount: R(1400), day: 23, every: 2, next: '2026-12-23' }] };
    const on = (st: State, day: string) => reminders(st, NOW, 0).find((r) => r.day === day)?.title;
    expect([on(s, NOW), on(s, '2026-12-23'), on(s, '2026-12-24')]).toEqual(['Spent anything?', 'Electricity is due', 'Electricity is due']);
    const paid = E.payBill(s, 'b', R(1400), NOW);
    expect([on(paid, '2026-12-24'), on(paid, '2027-01-01'), on(paid, '2027-02-23')]).toEqual(['Spent anything?', 'Has your salary arrived?', 'Electricity is due']);
  });
  it('stop when turned off, and never exceed the limit', () => {
    const s = begin(5500);
    expect(reminders({ ...s, settings: { ...g, remindOn: false } }, NOW, 0)).toEqual([]);
    expect(reminders({ ...s, settings: { ...g, remindEvery: 1, quiet: false } }, NOW, 0)).toHaveLength(100);
  });
  it('switch on for people coming from 1.4, unless they had chosen their own', () => {
    const { remindOn: _a, remindEvery: _b, remindFrom: _c, quiet: _d, quietFrom: _e, quietTo: _f, ...rest } = g;
    const old = (o: object) => readState(JSON.stringify({ ...begin(5500), settings: { ...rest, income: R(50000), remindDaily: false, remindSalary: false, remindDue: false, remindHour: 21, ...o } }))!.settings;
    expect(old({})).toMatchObject({ remindOn: true, remindEvery: 6, remindDaily: true, remindSalary: true, remindDue: true });
    expect(reminderHours(old({ remindDaily: true, remindHour: 22 }))).toEqual([22]);
    expect(old({ remindDaily: true })).toMatchObject({ remindSalary: false, remindDue: false });
    expect(readState(JSON.stringify({ ...begin(5500), settings: { ...g, remindEvery: 0 } }))).toBeNull();
  });
});

describe('splitting by amount', () => {
  const fixed = { wants: R(8000), savings: R(2000), emergency: R(1000) };
  const by = (onHand: number, o = {}) => begin(onHand, { fixed, ...o });
  const pots = (s: State) => { const b = E.balances(s); return [b.needs, b.wants, b.savings, b.emergency]; };
  it('sets aside exactly what was asked, and needs gets the rest', () => {
    expect(pots(by(50000))).toEqual([R(39000), R(8000), R(2000), R(1000)]);
    expect(pots(by(43210.57))).toEqual([R(43210.57) - R(11000), R(8000), R(2000), R(1000)]);
  });
  it('stays exact on salary day, whatever was left over', () => {
    const s = E.addExpense(by(50000), { amount: R(12345), date: NOW, pot: 'needs' });
    const b = E.balances(E.creditSalary(s, R(50000), '2027-01-01'));
    expect([b.savings, b.emergency, b.wants]).toEqual([R(4000), R(2000), R(8000)]);
    expect(b.needs).toBe(R(50000) * 2 - R(12345) - R(14000));
  });
  it('shares in proportion when there is too little, and for extra income', () => {
    expect(pots(by(5000))).toEqual([R(3900), R(800), R(200), R(100)]);
    expect(pots(E.addIncome(by(50000), R(5000), NOW, 'split'))).toEqual([R(42900), R(8800), R(2200), R(1100)]);
  });
  it('can be switched on and off mid-month without losing money', () => {
    const s = begin(50000);
    const on = E.changeSplit(s, DEFAULT_SPLIT, NOW, fixed);
    expect(pots(on)).toEqual(pots(by(50000)));
    expect(pots(E.changeSplit(on, DEFAULT_SPLIT, NOW))).toEqual(pots(s));
    expect(readState(JSON.stringify(on))!.settings.fixed).toEqual(fixed);
    expect(readState(JSON.stringify({ ...on, settings: { ...on.settings, fixed: { ...fixed, savings: -1 } } }))).toBeNull();
  });
  it('sets the emergency target from what needs really gets', () => {
    expect(E.emergencyTarget(by(50000))).toBe(R(39000) * 6);
    expect(E.emergencyTarget(begin(50000))).toBe(R(25000) * 6);
  });
});

describe('the day report', () => {
  const T = addDays(NOW, 1);
  const spend = (s: State, date: string, n: number, cat = 'food') => E.addExpense(s, { amount: R(n), date, pot: 'needs', cat });
  it('compares with the day before', () => {
    const s = spend(spend(spend(begin(20000), NOW, 400), T, 100), T, 200, 'travel');
    expect(E.dayReport(s, T)).toMatchObject({ spent: R(300), before: R(400), change: -25, byCat: [{ id: 'travel', total: R(200) }, { id: 'food', total: R(100) }] });
    expect(E.dayReport(spend(s, T, 300), T).change).toBe(50);
  });
  it('makes no comparison without something to compare with', () => {
    expect(E.dayReport(spend(begin(20000), NOW, 400), NOW)).toMatchObject({ before: null, change: null });
    expect(E.dayReport(spend(begin(20000), T, 400), T)).toMatchObject({ before: 0, change: null });
  });
  it('keeps bills out of the comparison and shows what savings gained', () => {
    let s: State = { ...begin(20000), goals: [{ id: 'g', name: 'G', target: R(9000), by: addDays(NOW, 200) }], bills: [{ id: 'b', name: 'Rent', amount: R(5000), day: 25, every: 1, next: '2026-12-25' }] };
    s = E.payBill(spend(s, NOW, 100), 'b', R(5000), T);
    expect(E.dayReport(s, T)).toMatchObject({ spent: 0, change: -100, other: R(5000), saved: 0, savings: R(6000) });
    expect(E.dayReport(E.move(s, 'savings', 'goal:g', R(500), T), T).saved).toBe(0);
    expect(E.dayReport(E.move(s, 'needs', 'savings', R(600), T), T)).toMatchObject({ saved: R(600), savings: R(6600) });
  });
  it('is announced once a day at its own hour, even in quiet hours', () => {
    const s = begin(5500);
    const on = (st: State) => reminders(st, NOW, 0).filter((r) => r.day === NOW).map((r) => [r.hour, r.tab]);
    expect(on(s)).toEqual([[9, undefined], [15, undefined], [21, undefined], [22, 'spending']]);
    expect(on({ ...s, settings: { ...s.settings, reportHour: 21 } })).toEqual([[9, undefined], [15, undefined], [21, 'spending']]);
    expect(on({ ...s, settings: { ...s.settings, remindReport: false } })).toHaveLength(3);
  });
  it('greets by the hour', () => {
    expect([4, 5, 11, 12, 16, 17, 23].map(greeting)).toEqual(['Good evening', 'Good morning', 'Good morning', 'Good afternoon', 'Good afternoon', 'Good evening', 'Good evening']);
  });
});

describe('what is left of each part', () => {
  const row = (s: State, id: string) => { const x = E.quotas(s).parts.find((p) => p.id === id)!; return [x.left, x.used, x.total]; };
  const fixed = { wants: R(8000), savings: R(2000), emergency: R(1000) };
  it('takes spending off its own part only', () => {
    const s = E.addExpense(begin(16000, { fixed }), { amount: R(1500), date: NOW, pot: 'needs', cat: 'food' });
    expect(row(s, 'needs')).toEqual([R(3500), R(1500), R(5000)]);
    expect(row(s, 'wants')).toEqual([R(8000), 0, R(8000)]);
    expect(E.quotas(s)).toMatchObject({ left: R(14500), total: R(16000) });
  });
  it('starts afresh on salary day, with what was left over', () => {
    let s = E.addExpense(begin(16000, { fixed }), { amount: R(1500), date: NOW, pot: 'needs' });
    s = E.creditSalary(s, R(50000), '2027-01-01');
    expect(row(s, 'needs')[1]).toBe(0);
    expect(row(s, 'savings')).toEqual([R(4000), 0, R(4000)]);
  });
  it('counts a loan as used until it is paid back, and moves and income as a new start', () => {
    let s = E.lend(begin(16000, { fixed }), { person: 'P', amount: R(1000), date: NOW, from: 'wants' });
    expect(row(s, 'wants')).toEqual([R(7000), R(1000), R(8000)]);
    s = E.payLoan(s, s.loans[0].id, R(1000), NOW);
    expect(row(s, 'wants')).toEqual([R(8000), 0, R(8000)]);
    expect(row(E.addIncome(s, R(500), NOW, 'daily'), 'wants')).toEqual([R(8500), 0, R(8500)]);
    expect(row(E.move(s, 'wants', 'needs', R(300), NOW), 'needs')).toEqual([R(5300), 0, R(5300)]);
  });
  it('announces the month report on the last day instead of the day report', () => {
    const r = reminders(begin(5500), '2026-12-30', 0).filter((x) => x.tab);
    expect(r.slice(0, 3).map((x) => x.title)).toEqual(['Your day report is ready', 'Your month report is ready', 'Your day report is ready']);
  });
});

describe('categories', () => {
  const names = (s: State) => catsOf(s).map((c) => c.name);
  it('adds their own first, once', () => {
    const s = addCat(begin(1000), '  Petrol ', 'needs');
    expect(names(s)[0]).toBe('Petrol');
    expect(catInfo(s, catsOf(s)[0].id)).toEqual({ name: 'Petrol', icon: '=P' });
    expect(addCat(s, 'petrol', 'wants')).toBe(s);
    expect(addCat(s, 'FOOD', 'wants')).toBe(s);
    expect(addCat(s, ' ', 'wants')).toBe(s);
  });
  it('deletes and brings back, and entries keep their name', () => {
    let s = addCat(begin(1000), 'Petrol', 'needs');
    const id = catsOf(s)[0].id;
    expect(deleteCat(s, id).cats!.own).toEqual([]);
    s = E.addExpense(s, { amount: R(100), date: NOW, pot: 'needs', cat: id });
    const b = E.balances(s);
    s = deleteCat(deleteCat(s, id), 'groceries');
    expect(names(s)).not.toContain('Petrol');
    expect(names(s)).not.toContain('Groceries');
    expect(deletedCats(s).map((c) => c.name)).toEqual(['Petrol', 'Groceries']);
    expect(catInfo(s, id).name).toBe('Petrol');
    expect(E.balances(s)).toEqual(b);
    expect(E.monthStats(s, NOW.slice(0, 7)).byCat).toEqual([{ id, total: R(100) }]);
    expect(catsOf(addCat(s, 'petrol', 'wants'))[0].id).toBe(id);
    expect(names(restoreCat(s, 'groceries'))).toContain('Groceries');
  });
  it('always leaves one', () => {
    let s = begin(1000);
    for (const c of catsOf(s)) s = deleteCat(s, c.id);
    expect(catsOf(s)).toHaveLength(1);
  });
  it('survives a backup and rejects broken lists', () => {
    const s = deleteCat(addCat(begin(1000), 'Petrol', 'needs'), 'gifts');
    expect(readState(JSON.stringify(s))!.cats).toEqual(s.cats);
    expect(readState(JSON.stringify({ ...s, cats: { own: [{ id: 'x' }], off: [] } }))).toBeNull();
  });
});
