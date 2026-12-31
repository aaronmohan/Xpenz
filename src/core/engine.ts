import { addDays, addMonths, dayInMonth, diffDays, eachDay, monthOf, nextPayday, paydayAfterCredit, type Day } from './date';
import { splitExact, type Paise } from './money';
import { SHARES } from './split';
import { uid, type Bill, type Cycle, type Fixed, type Goal, type Loan, type Pot, type Settings, type Split, type State, type Tx } from './model';

type Balances = Record<string, Paise>;

/* ---------- balances ---------- */

export function balances(s: State, upTo?: Day): Balances {
  const b: Balances = { needs: 0, wants: 0, savings: 0, emergency: 0 };
  for (const t of s.txs) {
    if (upTo && t.date > upTo) continue;
    for (const k in t.delta) b[k] = (b[k] ?? 0) + t.delta[k as Pot]!;
  }
  return b;
}

export const cycleOf = (s: State): Cycle | undefined => s.cycles[s.cycles.length - 1];

/** Money that belongs to day-to-day spending. Emergency and goal spending are not part of it. */
const isDaily = (t: Tx) => t.kind === 'expense' && !t.billId && !!(t.delta.needs || t.delta.wants);
export const spentOn = (s: State, day: Day): Paise =>
  s.txs.reduce((a, t) => (t.date === day && isDaily(t) ? a + t.amount : a), 0);

/** Bills that fall due before the next salary, plus any that are late. */
export const unpaidBills = (s: State): Bill[] => {
  const c = cycleOf(s);
  return c ? s.bills.filter((b) => b.next < c.end) : [];
};
const later = (day: Day, months: number, dom: number): Day => dayInMonth(addMonths(monthOf(day), months), dom);
const domOf = (day: Day) => Number(day.slice(8));

/** What the next payment on a loan should be: an instalment, or all that is left. */
export const nextPayment = (b: Balances, l: Loan): Paise => Math.min(loanLeft(b, l), l.monthly ?? Infinity);

/** Money promised before the next salary: unpaid bills, and payments due on what I owe. */
export function heldBack(s: State): Paise {
  const c = cycleOf(s);
  const b = balances(s);
  const debts = s.loans.reduce((a, l) => (c && l.dir === 'owed' && l.due && l.due < c.end ? a + nextPayment(b, l) : a), 0);
  return debts + unpaidBills(s).reduce((a, x) => a + x.amount, 0);
}

/* ---------- the daily limit ----------
 *
 *   S = needs + wants − bills and debts due   money free to spend right now
 *   D = days until payday, counting today
 *   x = spent today
 *
 *   limit today    L  = (S + x) / D
 *   left today     L − x
 *   limit tomorrow L' = S / (D − 1)
 *
 * Spend more than L and the excess (x − L) leaves S, so each remaining day
 * drops by exactly (x − L) / (D − 1). Spend less and each day rises the same way.
 */
export interface DayPlan {
  free: Paise;
  billsHeld: Paise;
  spent: Paise;
  daysLeft: number;
  limit: Paise;
  left: Paise;
  nextLimit: Paise | null;
  /** Change to every remaining day caused by today's spending so far. */
  shift: Paise;
  short: Paise;
}

/** Limits are shown in whole rupees; the paise dropped here simply stay in the pool. */
const perDay = (pool: Paise, days: number): Paise => Math.max(0, Math.floor(pool / days / 100) * 100);

export function dayPlan(s: State, now: Day, extra: Paise = 0): DayPlan {
  const c = cycleOf(s);
  const b = balances(s);
  const billsHeld = heldBack(s);
  const free = b.needs + b.wants - billsHeld - extra;
  const spent = spentOn(s, now) + extra;
  const daysLeft = c ? Math.max(1, diffDays(now, c.end)) : 1;
  const limit = perDay(free + spent, daysLeft);
  const nextLimit = daysLeft > 1 ? perDay(free, daysLeft - 1) : null;
  return {
    free, billsHeld, spent, daysLeft, limit,
    left: limit - spent,
    nextLimit,
    shift: nextLimit === null ? 0 : nextLimit - limit,
    short: Math.max(0, -free),
  };
}

/* ---------- forecast ---------- */

export interface Forecast { pace: Paise; endBalance: Paise; runsOut: Day | null }

/**
 * Recent days say more than old ones, so pace is an exponentially weighted
 * mean of completed days: pace = α·spent + (1 − α)·pace, α = 0.3.
 * Needs three finished days before it says anything.
 */
export function forecast(s: State, now: Day): Forecast | null {
  const c = cycleOf(s);
  if (!c || diffDays(c.start, now) < 3) return null;
  let pace = -1;
  for (const d of eachDay(c.start, now)) {
    const x = spentOn(s, d);
    pace = pace < 0 ? x : 0.3 * x + 0.7 * pace;
  }
  pace = Math.round(pace);
  const p = dayPlan(s, now);
  const restOfToday = Math.max(0, pace - p.spent);
  const endBalance = p.free - restOfToday - pace * (p.daysLeft - 1);
  const daysCovered = pace > 0 ? Math.floor((p.free - restOfToday) / pace) + 1 : Infinity;
  return { pace, endBalance, runsOut: endBalance < 0 ? addDays(now, Math.max(0, daysCovered)) : null };
}

/* ---------- salary split ---------- */

export interface Allocation extends Split { overflow: Paise }

export const fixedTotal = (f: Fixed): Paise => f.wants + f.savings + f.emergency;

/** What each share of a normal month's salary comes to. */
export function monthlyPlan(g: Pick<Settings, 'income' | 'split' | 'fixed'>): Split {
  if (g.fixed) return { needs: Math.max(0, g.income - fixedTotal(g.fixed)), wants: g.fixed.wants, savings: g.fixed.savings, emergency: g.fixed.emergency };
  const of = (n: number) => Math.round((g.income * n) / 100);
  return { needs: of(g.split.needs), wants: of(g.split.wants), savings: of(g.split.savings), emergency: of(g.split.emergency) };
}

/** What the emergency fund should hold: N months of planned essentials. */
export const emergencyTarget = (s: State): Paise => monthlyPlan(s.settings).needs * s.settings.emergencyMonths;

/**
 * Split a pool by percentage, or by exact amounts with the rest going to needs.
 * Amounts are set for a whole salary, so a pool too small to cover them, or `extra`
 * money on top of the salary, is shared in the same proportions instead.
 * Whatever the emergency fund has no room for goes to savings.
 */
export function allocate(s: State, pool: Paise, already: Paise = balances(s).emergency, extra = false): Allocation {
  const { split, fixed } = s.settings;
  const total = Math.max(0, pool);
  const w = fixed ? monthlyPlan(s.settings) : split;
  const [needs, wants, savings, emergency] = fixed && !extra && total >= fixedTotal(fixed)
    ? [total - fixedTotal(fixed), fixed.wants, fixed.savings, fixed.emergency]
    : splitExact(total, [w.needs, w.wants, w.savings, w.emergency]);
  const room = Math.max(0, emergencyTarget(s) - already);
  const kept = Math.min(emergency, room);
  return { needs, wants, savings: savings + emergency - kept, emergency: kept, overflow: emergency - kept };
}

export interface Quota { id: keyof Split; left: Paise; used: Paise; total: Paise }

/**
 * What is left of each part since money was last shared out, and what it started with.
 * Spending, lending and loan payments use a part up, and money paid back undoes that.
 * Other income and moves between parts change what it started with instead, so
 * total = left + used always holds. Goals count as savings.
 */
export function quotas(s: State): { parts: Quota[]; left: Paise; total: Paise } {
  const from = s.txs.findLastIndex((t) => t.kind === 'salary' || (t.kind === 'opening' && 'needs' in t.delta));
  const partOf = (k: string) => (k.startsWith('goal:') ? 'savings' : k);
  const left: Balances = { needs: 0, wants: 0, savings: 0, emergency: 0 };
  const used: Balances = { ...left };
  s.txs.forEach((t, i) => {
    const uses = i > from && (t.kind === 'expense' || t.kind === 'lend' || t.kind === 'repay' || t.kind === 'payback');
    for (const k in t.delta) {
      const p = partOf(k);
      if (!(p in left)) continue;
      left[p] += t.delta[k as Pot]!;
      if (uses) used[p] -= t.delta[k as Pot]!;
    }
  });
  const parts = SHARES.map((id) => { const u = Math.max(0, used[id]); return { id, left: left[id], used: u, total: left[id] + u }; });
  return { parts, left: parts.reduce((a, x) => a + x.left, 0), total: parts.reduce((a, x) => a + x.total, 0) };
}

/** Spendable money still there when the salary lands. May be negative after overspending. */
export const leftover = (s: State): Paise => {
  const b = balances(s);
  return b.needs + b.wants;
};

export const salaryDue = (s: State, now: Day): boolean => {
  const c = cycleOf(s);
  return !!c && now >= c.end;
};

/* ---------- goals ---------- */

export const goalSaved = (b: Balances, g: Goal): Paise => b[`goal:${g.id}`] ?? 0;

/** Needed each month from now to finish on time. */
export function goalMonthly(b: Balances, g: Goal, now: Day): Paise {
  const rest = Math.max(0, g.target - goalSaved(b, g));
  return Math.ceil(rest / Math.max(1, Math.ceil(diffDays(now, g.by) / 30.44)));
}

/**
 * Share savings between goals. When there isn't enough for everyone, each goal
 * gets a slice in proportion to what it needs per month; when there is, the
 * extra stays as free savings.
 */
export function fundGoals(s: State, amount: Paise, now: Day): { id: string; amount: Paise }[] {
  const b = balances(s);
  const open = s.goals.filter((g) => !g.done && goalSaved(b, g) < g.target);
  const need = open.map((g) => goalMonthly(b, g, now));
  const total = need.reduce((a, x) => a + x, 0);
  if (!total || amount <= 0) return [];
  const got = total <= amount ? need : splitExact(amount, need);
  return open.map((g, i) => ({ id: g.id, amount: got[i] })).filter((x) => x.amount > 0);
}

/* ---------- loans ---------- */

export const loanLeft = (b: Balances, l: Loan): Paise => Math.abs(b[`${l.dir}:${l.id}`] ?? 0);

/* ---------- actions: State in, new State out ---------- */

const withTx = (s: State, ...t: Tx[]): State => ({ ...s, txs: [...s.txs, ...t] });
const make = (t: Omit<Tx, 'id' | 'at'>): Tx => ({ ...t, id: uid(), at: Date.now() });

export function start(
  s: State,
  o: { income: Paise; payday: number; split: Split; fixed?: Fixed; onHand: Paise; savings: Paise; emergency: Paise; now: Day },
): State {
  const base: State = { ...s, ready: true, settings: { ...s.settings, income: o.income, payday: o.payday, split: o.split, fixed: o.fixed } };
  const kept = make({ kind: 'opening', date: o.now, amount: o.savings + o.emergency, delta: { savings: o.savings, emergency: o.emergency }, note: 'Already saved' });
  const withKept = o.savings + o.emergency > 0 ? withTx(base, kept) : base;
  const { overflow: _, ...delta } = allocate(withKept, o.onHand);
  const cycle: Cycle = { id: uid(), start: o.now, end: nextPayday(o.now, o.payday), salary: o.onHand, alloc: delta };
  const next = o.onHand > 0 ? withTx(withKept, make({ kind: 'opening', date: o.now, amount: o.onHand, delta, note: 'Starting money' })) : withKept;
  return { ...next, cycles: [cycle] };
}

/** Salary arrived: add it to what is left, split the total again and open a new cycle. */
export function creditSalary(s: State, amount: Paise, now: Day): State {
  const b = balances(s);
  const carried = b.needs + b.wants;
  const { overflow: _, ...a } = allocate(s, amount + carried);
  const short = Math.min(0, amount + carried);
  const tx = make({
    kind: 'salary', date: now, amount, carried,
    delta: { needs: a.needs + short - b.needs, wants: a.wants - b.wants, savings: a.savings, emergency: a.emergency },
  });
  const next: State = {
    ...withTx(s, tx),
    cycles: [...s.cycles, { id: uid(), start: now, end: paydayAfterCredit(now, s.settings.payday), salary: amount, alloc: a }],
  };
  // Goals draw on this salary's savings share only, so savings kept free on purpose stay free.
  const free = Math.min(a.savings, Math.max(0, balances(next).savings));
  return withTx(next, ...fundGoals(next, free, now).map((g) => moveTx('savings', `goal:${g.id}`, g.amount, now, 'Payday top-up')));
}

/** How the current cycle's money was shared out, worked out from the ledger when it wasn't stored. */
function cycleAlloc(s: State, c: Cycle): Split {
  if (c.alloc) return c.alloc;
  const a: Split = { needs: 0, wants: 0, savings: 0, emergency: 0 };
  for (const t of s.txs) {
    if (t.date !== c.start || !(t.kind === 'salary' || (t.kind === 'opening' && 'needs' in t.delta))) continue;
    for (const k of SHARES) a[k] += t.delta[k] ?? 0;
    a.needs += t.carried ?? 0;
  }
  const { needs, wants } = s.settings.fixed ? monthlyPlan(s.settings) : s.settings.split;
  [a.needs, a.wants] = splitExact(Math.max(0, a.needs + a.wants), needs + wants ? [needs, wants] : [1, 1]);
  return a;
}

/**
 * Change the percentages or amounts. With `now`, this cycle's money is shared out again as
 * if they had applied on salary day. Money that is already spent, promised to
 * bills or sitting in goals can't be pulled back, so each pot gives up at most
 * what it still has and the others grow by exactly that much.
 */
export function changeSplit(s: State, split: Split, now: Day | null, fixed?: Fixed): State {
  const next: State = { ...s, settings: { ...s.settings, split, fixed } };
  const c = cycleOf(s);
  if (!now || !c) return next;
  const was = cycleAlloc(s, c);
  const pool = was.needs + was.wants + was.savings + was.emergency;
  const b = balances(s);
  const want = allocate(next, pool, b.emergency - was.emergency);
  const change = SHARES.map((k) => want[k] - was[k]);
  const lose = change.map((d) => Math.max(0, -d));
  lose[2] = Math.min(lose[2], Math.max(0, b.savings));
  lose[3] = Math.min(lose[3], Math.max(0, b.emergency));
  // Needs and wants are one spendable pool, so only what leaves the pair is limited.
  const daily = change[0] + change[1];
  const leaving = Math.min(Math.max(0, -daily), Math.max(0, dayPlan(s, now).free));
  const entering = Math.max(0, daily);
  const given = leaving + lose[2] + lose[3];
  const [toDaily, toSavings, toEmergency] = splitExact(given, [entering, Math.max(0, change[2]), Math.max(0, change[3])]);
  const pair = was.needs + was.wants + toDaily - leaving;
  const [needs, wants] = splitExact(pair, want.needs + want.wants ? [want.needs, want.wants] : [1, 1]);
  const alloc: Split = { needs, wants, savings: was.savings + toSavings - lose[2], emergency: was.emergency + toEmergency - lose[3] };
  const delta = Object.fromEntries(SHARES.map((k) => [k, alloc[k] - was[k]]).filter(([, d]) => d !== 0)) as Tx['delta'];
  const moved = SHARES.reduce((a, k) => a + Math.max(0, alloc[k] - was[k]), 0);
  if (!moved) return next;
  return {
    ...withTx(next, make({ kind: 'move', date: now, amount: moved, resplit: true, delta })),
    cycles: s.cycles.map((x) => (x.id === c.id ? { ...x, alloc } : x)),
  };
}

/** Not credited yet: stretch the money to a new expected date. */
export const postponeSalary = (s: State, until: Day): State => ({
  ...s,
  cycles: s.cycles.map((c, i) => (i === s.cycles.length - 1 ? { ...c, end: until } : c)),
});

/** Change the salary day. The current cycle now runs to the new date, unless salary is already due. */
export function setPayday(s: State, payday: number, now: Day): State {
  const next = { ...s, settings: { ...s.settings, payday } };
  return salaryDue(s, now) ? next : postponeSalary(next, nextPayday(now, payday));
}

export function addIncome(s: State, amount: Paise, date: Day, how: 'split' | 'daily', note?: string): State {
  if (how === 'daily') return withTx(s, make({ kind: 'income', date, amount, note, delta: { wants: amount } }));
  const { overflow: _, ...delta } = allocate(s, amount, undefined, true);
  return withTx(s, make({ kind: 'income', date, amount, note, delta }));
}

export function addExpense(s: State, e: { amount: Paise; date: Day; pot: Pot; cat?: string; note?: string }): State {
  return withTx(s, make({ kind: 'expense', date: e.date, amount: e.amount, cat: e.cat, note: e.note, delta: { [e.pot]: -e.amount } }));
}

export function editExpense(s: State, id: string, e: { amount: Paise; date: Day; pot: Pot; cat?: string; note?: string }): State {
  return { ...s, txs: s.txs.map((t) => (t.id === id ? { ...t, date: e.date, amount: e.amount, cat: e.cat, note: e.note, delta: { [e.pot]: -e.amount } } : t)) };
}

const moveTx = (from: Pot, to: Pot, amount: Paise, date: Day, note?: string) =>
  make({ kind: 'move', date, amount, note, delta: { [from]: -amount, [to]: amount } });
export const move = (s: State, from: Pot, to: Pot, amount: Paise, date: Day, note?: string): State =>
  withTx(s, moveTx(from, to, amount, date, note));

export function payBill(s: State, id: string, amount: Paise, date: Day): State {
  const bill = s.bills.find((b) => b.id === id);
  if (!bill) return s;
  const next = withTx(s, make({ kind: 'expense', date, amount, cat: 'bills', note: bill.name, billId: id, due: bill.next, delta: { needs: -amount } }));
  return { ...next, bills: s.bills.map((b) => (b.id === id ? { ...b, next: later(b.next, b.every, b.day) } : b)) };
}

export function lend(s: State, l: Omit<Loan, 'id' | 'dir'>): State {
  const id = uid();
  const next = withTx(s, make({ kind: 'lend', date: l.date, amount: l.amount, loanId: id, note: l.person, delta: { [l.from]: -l.amount, [`lent:${id}`]: l.amount } }));
  return { ...next, loans: [...s.loans, { ...l, id, dir: 'lent' }] };
}

/** Take on a debt. Money that arrives with it goes into a pot; an older loan only records what is owed. */
export function borrow(s: State, l: Omit<Loan, 'id' | 'dir'>): State {
  const id = uid();
  const delta = { ...(l.received === false ? {} : { [l.from]: l.amount }), [`owed:${id}`]: -l.amount };
  const next = withTx(s, make({ kind: 'borrow', date: l.date, amount: l.amount, loanId: id, note: l.person, delta }));
  return { ...next, loans: [...s.loans, { ...l, id, dir: 'owed' }] };
}

/**
 * Record a payment on a loan, in either direction. Money coming back returns to the
 * pot it was lent from; money I pay leaves `from`. Instalments move the due date on.
 */
export function payLoan(s: State, id: string, amount: Paise, date: Day, from: 'needs' | 'savings' = 'needs'): State {
  const loan = s.loans.find((l) => l.id === id);
  if (!loan) return s;
  const left = loanLeft(balances(s), loan);
  const paid = Math.min(amount, left);
  if (paid <= 0) return s;
  const base = { date, amount: paid, loanId: id, note: loan.person, due: loan.due };
  const tx =
    loan.dir === 'lent'
      ? make({ ...base, kind: 'repay', delta: { [`lent:${id}`]: -paid, [loan.from]: paid } })
      : // Paying off money that never passed through the app is the first time it is seen being spent.
        make({ ...base, kind: 'payback', cat: loan.received === false ? 'loan' : undefined, delta: { [from]: -paid, [`owed:${id}`]: paid } });
  const moves = loan.monthly && loan.due && paid < left && paid >= loan.monthly;
  return { ...withTx(s, tx), loans: moves ? s.loans.map((l) => (l.id === id ? { ...l, due: later(l.due!, 1, l.dueDay ?? domOf(l.due!)) } : l)) : s.loans };
}

export const editLoan = (s: State, id: string, change: Partial<Pick<Loan, 'due' | 'dueDay' | 'monthly' | 'person'>>): State => ({
  ...s,
  loans: s.loans.map((l) => (l.id === id ? { ...l, ...change } : l)),
});

/**
 * Only entries whose removal leaves everything else meaningful can be deleted.
 * Moves are undone by moving the money back; a bought goal needs its goal to return to.
 */
export const canDelete = (s: State, t: Tx): boolean =>
  t.kind === 'income' || t.kind === 'repay' || t.kind === 'payback' || (t.kind === 'expense' && (!t.goalId || s.goals.some((g) => g.id === t.goalId)));

export function removeTx(s: State, id: string): State {
  const t = s.txs.find((x) => x.id === id);
  if (!t || !canDelete(s, t)) return s;
  // Deleting a payment makes that bill or instalment due again on its old date.
  const back = <T extends { id: string }>(list: T[], id: string | undefined, key: 'next' | 'due') =>
    id && t.due ? list.map((x) => (x.id === id && ((x as Record<string, unknown>)[key] ?? '') > t.due! ? { ...x, [key]: t.due } : x)) : list;
  return {
    ...s,
    txs: s.txs.filter((x) => x.id !== id),
    goals: t.goalId ? s.goals.map((g) => (g.id === t.goalId ? { ...g, done: false } : g)) : s.goals,
    bills: back(s.bills, t.billId, 'next'),
    loans: back(s.loans, t.loanId, 'due'),
  };
}

/** Deleting a loan undoes it completely, as if it had never been recorded. */
export const removeLoan = (s: State, id: string): State => ({
  ...s,
  txs: s.txs.filter((t) => t.loanId !== id),
  loans: s.loans.filter((l) => l.id !== id),
});

/** Deleting a goal returns its money to free savings. */
export function removeGoal(s: State, id: string, date: Day): State {
  const saved = balances(s)[`goal:${id}`] ?? 0;
  const next = saved ? move(s, `goal:${id}`, 'savings', saved, date, 'Goal removed') : s;
  return { ...next, goals: next.goals.filter((g) => g.id !== id) };
}

/** Goal reached and bought: the saved money is spent from the goal, not from daily money. */
export function buyGoal(s: State, id: string, date: Day): State {
  const g = s.goals.find((x) => x.id === id);
  const saved = balances(s)[`goal:${id}`] ?? 0;
  if (!g || saved <= 0) return s;
  const next = withTx(s, make({ kind: 'expense', date, amount: saved, goalId: id, cat: 'shopping', note: g.name, delta: { [`goal:${id}`]: -saved } }));
  return { ...next, goals: next.goals.map((x) => (x.id === id ? { ...x, done: true } : x)) };
}

/* ---------- history ---------- */

export interface MonthStats { total: Paise; needs: Paise; wants: Paise; other: Paise; byDay: Paise[]; byCat: { id: string; total: Paise }[] }

export function monthStats(s: State, month: string): MonthStats {
  const [y, m] = month.split('-').map(Number);
  const byDay = new Array<Paise>(new Date(Date.UTC(y, m, 0)).getUTCDate()).fill(0);
  const cats = new Map<string, Paise>();
  const r = { total: 0, needs: 0, wants: 0, other: 0 };
  for (const t of s.txs) {
    if (!(t.kind === 'expense' || (t.kind === 'payback' && t.cat)) || monthOf(t.date) !== month) continue;
    r.total += t.amount;
    r[t.delta.needs ? 'needs' : t.delta.wants ? 'wants' : 'other'] += t.amount;
    byDay[Number(t.date.slice(8)) - 1] += t.amount;
    const c = t.cat ?? 'other';
    cats.set(c, (cats.get(c) ?? 0) + t.amount);
  }
  return { ...r, byDay, byCat: [...cats].map(([id, total]) => ({ id, total })).sort((a, b) => b.total - a.total) };
}

export interface Report {
  spent: Paise;
  /** Spending the day before, or null when that is before Xpenz was set up. */
  before: Paise | null;
  /** Percent more or less than the day before. Null when there is nothing to compare with. */
  change: number | null;
  /** Daily spending by category, largest first. */
  byCat: { id: string; total: Paise }[];
  /** Bills, loan payments, and spending from goals or the emergency fund. */
  other: Paise;
  /** Change to savings, goals and the emergency fund that day, and their total at its end. */
  saved: Paise;
  savings: Paise;
}
export function dayReport(s: State, day: Day): Report {
  const yesterday = addDays(day, -1);
  const spent = spentOn(s, day);
  const before = s.cycles.length && s.cycles[0].start <= yesterday ? spentOn(s, yesterday) : null;
  const cats = new Map<string, Paise>();
  let other = 0;
  for (const t of s.txs) {
    if (t.date !== day) continue;
    if (isDaily(t)) cats.set(t.cat ?? 'other', (cats.get(t.cat ?? 'other') ?? 0) + t.amount);
    else if (t.kind === 'expense' || t.kind === 'payback') other += t.amount;
  }
  const kept = (b: Balances) => Object.keys(b).reduce((a, k) => (k === 'savings' || k === 'emergency' || k.startsWith('goal:') ? a + b[k] : a), 0);
  const savings = kept(balances(s, day));
  return {
    spent, before, other, savings,
    change: before ? Math.round(((spent - before) / before) * 100) : null,
    byCat: [...cats].map(([id, total]) => ({ id, total })).sort((a, b) => b.total - a.total),
    saved: savings - kept(balances(s, yesterday)),
  };
}

/** One bar per day of the current cycle: what was spent, then what each coming day can carry. */
export interface RunwayDay { day: Day; amount: Paise; when: 'past' | 'today' | 'next' }
export function runway(s: State, now: Day, extra: Paise = 0): RunwayDay[] {
  const c = cycleOf(s);
  if (!c) return [];
  const p = dayPlan(s, now, extra);
  const end = c.end > now ? c.end : addDays(now, 1);
  // Within the limit, coming days are shown as if today is used in full, so the bars only move when it matters.
  const coming = p.left < 0 ? (p.nextLimit ?? 0) : p.limit;
  return eachDay(c.start, end).map((day) => ({
    day,
    when: day < now ? 'past' : day === now ? 'today' : 'next',
    amount: day < now ? spentOn(s, day) : day === now ? p.spent : coming,
  }));
}
