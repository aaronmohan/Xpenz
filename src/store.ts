import { useEffect, useState } from 'preact/hooks';
import { Preferences } from '@capacitor/preferences';
import { today, type Day } from './core/date';
import { emptyState, type State } from './core/model';

const KEY = 'runway.v1';
let state: State = emptyState();
let now: Day = today();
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
  if (d !== now) {
    now = d;
    emit();
  }
}

export function useStore(): { s: State; now: Day } {
  const [, set] = useState(0);
  useEffect(() => {
    const f = () => set((n) => n + 1);
    subs.add(f);
    return () => void subs.delete(f);
  }, []);
  return { s: state, now };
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
    const s: State = { ...e, ...d, settings: { ...e.settings, ...d.settings } };
    const g = s.settings;
    const ok =
      [s.txs, s.cycles, s.goals, s.bills, s.loans].every(Array.isArray) &&
      isInt(g.income) && isInt(g.payday) && g.payday >= 1 && g.payday <= 31 &&
      isInt(g.emergencyMonths) && isInt(g.remindHour) &&
      [g.split.needs, g.split.wants, g.split.savings, g.split.emergency].every((n) => isInt(n) && n >= 0) &&
      g.split.needs + g.split.wants + g.split.savings + g.split.emergency === 100 &&
      s.txs.every((t) => isText(t.id) && isText(t.kind) && isDay(t.date) && isInt(t.amount) && !!t.delta && Object.values(t.delta).every(isInt)) &&
      s.cycles.every((c) => isText(c.id) && isDay(c.start) && isDay(c.end) && (!c.alloc || [c.alloc.needs, c.alloc.wants, c.alloc.savings, c.alloc.emergency].every(isInt))) &&
      s.goals.every((x) => isText(x.id) && isText(x.name) && isInt(x.target) && isDay(x.by)) &&
      s.bills.every((b) => isText(b.id) && isText(b.name) && isInt(b.amount) && isInt(b.day) && Array.isArray(b.paidIn)) &&
      s.loans.every((l) => isText(l.id) && isText(l.person) && isInt(l.amount) && isDay(l.date) && isText(l.from)) &&
      (!s.ready || s.cycles.length > 0);
    return ok ? s : null;
  } catch {
    return null;
  }
}

export const subscribe = (f: () => void) => void subs.add(f);
