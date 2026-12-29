import type { Day } from './date';
import type { Paise } from './money';

/** Where money can sit. `goal:<id>` and `lent:<id>` are added as they are created. */
export type Pot = 'needs' | 'wants' | 'savings' | 'emergency' | `goal:${string}` | `lent:${string}`;

export interface Split { needs: number; wants: number; savings: number; emergency: number }

export type TxKind = 'opening' | 'salary' | 'income' | 'expense' | 'lend' | 'repay' | 'move';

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
export interface Bill { id: string; name: string; amount: Paise; day: number; paidIn: string[] }
export interface Loan { id: string; person: string; amount: Paise; date: Day; due?: Day; from: Pot; note?: string }

export interface Settings {
  income: Paise;
  payday: number;
  split: Split;
  emergencyMonths: number;
  remindDaily: boolean;
  remindSalary: boolean;
  remindHour: number;
  haptics: boolean;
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
    remindDaily: false,
    remindSalary: false,
    remindHour: 21,
    haptics: true,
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
  { id: 'shopping', name: 'Shopping', pot: 'wants' },
  { id: 'fun', name: 'Fun', pot: 'wants' },
  { id: 'gifts', name: 'Gifts', pot: 'wants' },
  { id: 'other', name: 'Other', pot: 'wants' },
];
export const catName = (id?: string) => CATEGORIES.find((c) => c.id === id)?.name ?? 'Other';

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
