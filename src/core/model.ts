import type { Day } from './date';
import type { Paise } from './money';

/** Where money can sit. `goal:<id>`, `lent:<id>` and `owed:<id>`
 * are added as they are created. An `owed` pot is a debt, so its balance is negative. */
export type Pot = 'needs' | 'wants' | 'savings' | 'emergency' | `goal:${string}` | `lent:${string}` | `owed:${string}`;

export interface Split { needs: number; wants: number; savings: number; emergency: number }

/** Exact sums for each salary. Needs has no sum of its own: it gets whatever is left. */
export type Fixed = Omit<Split, 'needs'>;

export type TxKind = 'opening' | 'salary' | 'income' | 'expense' | 'lend' | 'repay' | 'borrow' | 'payback' | 'move';

/**
 * One line in the ledger. `delta` says how each pot changes, and a balance is
 * just the sum of deltas. Addition doesn't care about order, so editing or
 * deleting an old entry can never corrupt a newer one.
 */
export interface Tx {
  id: string;
  kind: TxKind;
  date: Day;
  at: number;
  amount: Paise;
  delta: Partial<Record<Pot, Paise>>;
  cat?: string;
  note?: string;
  billId?: string;
  /** The due date this payment settled, so deleting it can put the date back. */
  due?: Day;
  loanId?: string;
  goalId?: string;
  /** Salary only: spendable money left over that was split again with it. */
  carried?: Paise;
  /** A move made by changing the percentages mid-cycle. */
  resplit?: boolean;
}

/** `alloc` is how this cycle's money was shared out. Cycles saved by version 1.0 don't have it. */
export interface Cycle { id: string; start: Day; end: Day; salary: Paise; alloc?: Split }
export interface Goal { id: string; name: string; target: Paise; by: Day; done?: boolean }
/** Comes every `every` months. `next` is the earliest due date not yet paid; `day` survives short months. */
export interface Bill { id: string; name: string; amount: Paise; day: number; every: number; next: Day }
/**
 * `lent`: they owe me. `owed`: I owe them. `from` is the pot the money left, or for a debt
 * the pot it went into; `received: false` marks a debt whose money was spent before Xpenz.
 * With `monthly`, `due` is the next instalment and moves on with each payment, always
 * to `dueDay` (so the 31st survives February).
 */
export interface Loan { id: string; dir: 'lent' | 'owed'; person: string; amount: Paise; date: Day; due?: Day; dueDay?: number; monthly?: Paise; from: Pot; received?: boolean }

export interface Settings {
  income: Paise;
  payday: number;
  /** Percentages, used unless `fixed` holds exact amounts instead. */
  split: Split;
  fixed?: Fixed;
  /** Undefined until asked; empty when they would rather not say. */
  name?: string;
  emergencyMonths: number;
  /** Reminders come every `remindEvery` hours counted from `remindFrom`, except in quiet hours. */
  remindOn: boolean;
  remindEvery: number;
  remindFrom: number;
  quiet: boolean;
  quietFrom: number;
  quietTo: number;
  /** What they are about: spending, salary, and bills and loans. */
  remindDaily: boolean;
  remindSalary: boolean;
  haptics: boolean;
  remindDue: boolean;
  /** The day report, ready at `reportHour` whatever the quiet hours are. */
  remindReport: boolean;
  reportHour: number;
  theme: 'dark' | 'light';
}

export interface State {
  v: 1;
  ready: boolean;
  settings: Settings;
  cycles: Cycle[];
  txs: Tx[];
  goals: Goal[];
  bills: Bill[];
  loans: Loan[];
  /** Changes to the built-in categories: their own, newest first, and the ids they deleted. */
  cats?: { own: Category[]; off: string[] };
}

export const DEFAULT_SPLIT: Split = { needs: 50, wants: 20, savings: 20, emergency: 10 };

export const emptyState = (): State => ({
  v: 1,
  ready: false,
  settings: {
    income: 0,
    payday: 1,
    split: { ...DEFAULT_SPLIT },
    emergencyMonths: 6,
    remindOn: true,
    remindEvery: 6,
    remindFrom: 9,
    quiet: true,
    quietFrom: 22,
    quietTo: 8,
    remindDaily: true,
    remindSalary: true,
    haptics: true,
    remindDue: true,
    remindReport: true,
    reportHour: 22,
    theme: 'dark',
  },
  cycles: [],
  txs: [],
  goals: [],
  bills: [],
  loans: [],
});

export interface Category { id: string; name: string; pot: 'needs' | 'wants' }
export const CATEGORIES: Category[] = [
  { id: 'food', name: 'Food', pot: 'needs' },
  { id: 'groceries', name: 'Groceries', pot: 'needs' },
  { id: 'travel', name: 'Travel', pot: 'needs' },
  { id: 'bills', name: 'Bills', pot: 'needs' },
  { id: 'health', name: 'Health', pot: 'needs' },
  { id: 'eatingout', name: 'Eating out', pot: 'wants' },
  { id: 'clothes', name: 'Clothes', pot: 'wants' },
  { id: 'movies', name: 'Movies', pot: 'wants' },
  { id: 'shopping', name: 'Shopping', pot: 'wants' },
  { id: 'fun', name: 'Fun', pot: 'wants' },
  { id: 'gifts', name: 'Gifts', pot: 'wants' },
  { id: 'other', name: 'Other', pot: 'wants' },
];

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
