import { relDay, type Day } from './core/date';
import * as E from './core/engine';
import { rupees, type Paise } from './core/money';
import type { State } from './core/model';
import { useStore } from './store';

export const plain = (p: Paise) => (p ? String(p / 100) : '');
export const days = (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`;

/** What an entry does to today and the days after it, in words. */
export function effect(before: State, after: State, now: Day, isToday: boolean): string {
  const a = E.dayPlan(before, now);
  const b = E.dayPlan(after, now);
  if (b.short > 0) return `That is ${rupees(b.short)} more than you have until payday.`;
  if (isToday) {
    if (b.left >= 0) return `Leaves ${rupees(b.left)} for today.`;
    const over = `${rupees(-b.left)} over today.`;
    if (b.nextLimit === null || b.nextLimit === b.limit) return over;
    return `${over} The next ${days(b.daysLeft - 1)} drop from ${rupees(b.limit)} to ${rupees(b.nextLimit)}.`;
  }
  if (a.limit === b.limit) return `Your daily limit stays at ${rupees(b.limit)}.`;
  return `Your daily limit ${b.limit < a.limit ? 'drops' : 'rises'} from ${rupees(a.limit)} to ${rupees(b.limit)}.`;
}

export const DateChip = ({ value, set, max, min, label }: { value: Day; set: (d: Day) => void; max?: Day; min?: Day; label: string }) => {
  const { now } = useStore();
  return (
    <label class="datechip"><span>{value ? relDay(value, now) : label}</span>
      <input type="date" aria-label={label} value={value} max={max} min={min} onInput={(e) => { const v = e.currentTarget.value; if ((!max || v <= max) && (!min || !v || v >= min)) set(v); }} />
    </label>
  );
};
