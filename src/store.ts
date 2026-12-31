import { createContext } from 'preact';
import { useContext, useEffect, useState } from 'preact/hooks';
import { Preferences } from '@capacitor/preferences';
import { addMonths, dayInMonth, monthOf, today, type Day } from './core/date';
import { emptyState, type Bill, type Settings, type State } from './core/model';
import { EVERY } from './core/remind';

const KEY = 'runway.v1';
let state: State = emptyState();
let now: Day = today();
let hour = new Date().getHours();
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());

/** Every change is written to the phone straight away, one write at a time, newest last. */
let writing = Promise.resolve();
let onSaveError: () => void = () => {};
export const setSaveErrorHandler = (f: () => void) => (onSaveError = f);
function persist(s: State) {
  const value = JSON.stringify(s);
  writing = writing.then(() => Preferences.set({ key: KEY, value })).catch(() => onSaveError());
}

export const getState = () => state;
export const getNow = () => now;
export function commit(next: State) {
  if (next === state) return;
  state = next;
  persist(state);
  emit();
}

export async function load() {
  const { value } = await Preferences.get({ key: KEY });
  if (!value) return;
  const parsed = readState(value);
  if (parsed) state = parsed;
  // Never overwrite data that can't be read; set it aside instead.
  else await Preferences.set({ key: `${KEY}.unreadable`, value });
}

export function tick() {
  const d = today();
  const h = new Date().getHours();
  // The greeting and the day report change with the hour.
  if (d !== now || h !== hour) {
    now = d;
    hour = h;
    emit();
  }
}

/** Lets the tour show the real screens with sample data. */
export const Sample = createContext<{ s: State; now: Day } | null>(null);

export function useStore(): { s: State; now: Day } {
  const sample = useContext(Sample);
  const [, set] = useState(0);
  useEffect(() => {
    const f = () => set((n) => n + 1);
    subs.add(f);
    return () => void subs.delete(f);
  }, []);
  return sample ?? { s: state, now };
}

/** Bring data from versions before 1.4 up to date: bills were monthly and marked paid per cycle. */
function upgrade(s: State): State {
  const c = s.cycles.at(-1);
  return {
    ...s,
    loans: s.loans.map((l) => ({ ...l, dir: l.dir ?? 'lent' })),
    bills: s.bills.map((b) => {
      const { paidIn, ...rest } = b as Bill & { paidIn?: string[] };
      if (rest.next || !c) return rest;
      const here = dayInMonth(monthOf(c.start), b.day);
      const first = here >= c.start ? here : dayInMonth(addMonths(monthOf(c.start), 1), b.day);
      return { ...rest, every: 1, next: paidIn?.includes(c.id) ? dayInMonth(addMonths(monthOf(first), 1), b.day) : first };
    }),
  };
}

/** Before 1.5 each reminder had its own switch, all off at first. Keep what was switched on, once a day; otherwise use the defaults. */
function upgradeSettings(old: Partial<Settings> & { remindHour?: number }): Settings {
  const { remindHour = 9, ...g } = old;
  const base = emptyState().settings;
  if (g.remindEvery !== undefined) return { ...base, ...g };
  const { remindDaily, remindSalary, remindDue, ...rest } = g;
  if (!remindDaily && !remindSalary && !remindDue) return { ...base, ...rest };
  return { ...base, ...rest, remindDaily: !!remindDaily, remindSalary: !!remindSalary, remindDue: !!remindDue, remindEvery: 24, remindFrom: remindDaily ? remindHour : 9, quiet: false };
}

/** Parse saved or imported data. Returns null unless every part the maths relies on is sound. */
export function readState(text: string): State | null {
  const isDay = (d: unknown) => typeof d === 'string' && /^\d{4}-\d\d-\d\d$/.test(d);
  const isInt = (n: unknown) => Number.isSafeInteger(n);
  const isText = (t: unknown) => typeof t === 'string';
  try {
    const d = JSON.parse(text) as State;
    if (d?.v !== 1) return null;
    const e = emptyState();
    const raw: State = { ...e, ...d, settings: upgradeSettings(d.settings ?? {}) };
    if (![raw.txs, raw.cycles, raw.goals, raw.bills, raw.loans].every(Array.isArray)) return null;
    const s = upgrade(raw);
    const g = s.settings;
    const ok =
      isInt(g.income) && isInt(g.payday) && g.payday >= 1 && g.payday <= 31 &&
      isInt(g.emergencyMonths) && EVERY.includes(g.remindEvery) && [g.remindFrom, g.quietFrom, g.quietTo, g.reportHour].every((h) => isInt(h) && h >= 0 && h < 24) && (g.theme === 'dark' || g.theme === 'light') &&
      [g.split.needs, g.split.wants, g.split.savings, g.split.emergency].every((n) => isInt(n) && n >= 0) &&
      g.split.needs + g.split.wants + g.split.savings + g.split.emergency === 100 &&
      (g.fixed === undefined || [g.fixed.wants, g.fixed.savings, g.fixed.emergency].every((n) => isInt(n) && n >= 0)) && (g.name === undefined || isText(g.name)) &&
      s.txs.every((t) => isText(t.id) && isText(t.kind) && isDay(t.date) && isInt(t.amount) && !!t.delta && Object.values(t.delta).every(isInt)) &&
      s.cycles.every((c) => isText(c.id) && isDay(c.start) && isDay(c.end) && (!c.alloc || [c.alloc.needs, c.alloc.wants, c.alloc.savings, c.alloc.emergency].every(isInt))) &&
      s.goals.every((x) => isText(x.id) && isText(x.name) && isInt(x.target) && isDay(x.by)) &&
      s.bills.every((b) => isText(b.id) && isText(b.name) && isInt(b.amount) && isInt(b.day) && isInt(b.every) && b.every >= 1 && isDay(b.next)) &&
      s.loans.every((l) => isText(l.id) && isText(l.person) && isInt(l.amount) && isDay(l.date) && isText(l.from) && (l.dir === 'lent' || l.dir === 'owed') && (l.due === undefined || isDay(l.due)) && (l.monthly === undefined || isInt(l.monthly))) &&
      (s.cats === undefined || (Array.isArray(s.cats.own) && s.cats.own.every((c) => isText(c.id) && isText(c.name) && !!c.name && (c.pot === 'needs' || c.pot === 'wants')) && Array.isArray(s.cats.off) && s.cats.off.every(isText))) &&
      (!s.ready || s.cycles.length > 0);
    return ok ? s : null;
  } catch {
    return null;
  }
}

export const subscribe = (f: () => void) => void subs.add(f);
