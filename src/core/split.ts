import { splitExact } from './money';
import type { Split } from './model';

export type Share = keyof Split;
export const SHARES: Share[] = ['needs', 'wants', 'savings', 'emergency'];

/**
 * Set one share and keep the total at 100. Shares the person has already set
 * by hand (`set`, oldest first) stay put: the untouched ones make room, in
 * proportion. Only when those run out does the one set longest ago give way.
 */
export function rebalance(split: Split, key: Share, value: number, set: Share[] = []): Split {
  const out = { ...split, [key]: Math.max(0, Math.min(100, Math.round(value))) };
  const held = set.filter((k) => k !== key);
  const free = SHARES.filter((k) => k !== key && !held.includes(k));
  let room = 100 - out[key] - held.reduce((a, k) => a + out[k], 0);
  if (free.length) {
    const weights = free.map((k) => split[k]);
    const parts = splitExact(Math.max(0, room), weights.some(Boolean) ? weights : free.map(() => 1));
    free.forEach((k, i) => (out[k] = parts[i]));
    room = Math.min(0, room);
  }
  for (const k of held) {
    const next = Math.max(0, out[k] + room);
    room -= next - out[k];
    out[k] = next;
  }
  return out;
}
