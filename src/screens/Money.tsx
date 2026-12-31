import * as E from '../core/engine';
import { money, rupees } from '../core/money';
import { commit, getState, useStore } from '../store';
import { Bar, Roll } from '../ui/kit';
import { go } from '../ui/shell';

export const PARTS = { needs: 'Needs', wants: 'Wants', savings: 'Savings', emergency: 'Emergency' } as const;
const part = (x: { left: number; total: number }) => (x.total > 0 ? Math.max(0, x.left) / x.total : 0);

/** Four small tiles for Today: what is left of each part. */
export function Tiles() {
  const { s } = useStore();
  return (
    <section class="tiles" aria-label="Your money">
      {E.quotas(s).parts.map((x) => (
        <button type="button" key={x.id} onClick={() => go(x.id === 'needs' || x.id === 'wants' ? 'spending' : 'plan')}>
          <span>{PARTS[x.id]}</span>
          <strong class="num">{rupees(x.left)}</strong>
          <small>{x.left < 0 ? `over ${rupees(x.total)}` : `of ${rupees(x.total)} left`}</small>
          <Bar f={part(x)} tone={x.id} />
        </button>
      ))}
    </section>
  );
}

/** The same on Spending, with what was used and the total. */
export function Quota() {
  const { s, now } = useStore();
  const q = E.quotas(s);
  const held = E.heldBack(s);
  const b = E.balances(s);
  const gap = b.needs < 0 !== b.wants < 0 && b.needs + b.wants >= 0;
  return (
    <section class="quota">
      <h2>Money left</h2>
      <p class="quota-total"><b><Roll value={q.left} format={rupees} /></b> of {rupees(q.total)}</p>
      {q.parts.map((x) => (
        <div class="cat" key={x.id}>
          <span>{PARTS[x.id]}</span><span class="num">{rupees(x.left)}<em> / {rupees(x.total)}</em></span>
          <Bar f={part(x)} tone={x.id} />
          <small>{x.used ? `${rupees(x.used)} used` : 'Nothing used yet'}{x.id === 'needs' && held > 0 ? `, ${rupees(held)} kept for payments due` : ''}</small>
        </div>
      ))}
      {gap && (
        <button type="button" class="ghost small" onClick={() => commit(E.move(getState(), b.needs < 0 ? 'wants' : 'needs', b.needs < 0 ? 'needs' : 'wants', Math.abs(Math.min(b.needs, b.wants)), now, 'Balanced'))}>
          Cover {money(Math.abs(Math.min(b.needs, b.wants)))} from {b.needs < 0 ? 'wants' : 'needs'}
        </button>
      )}
    </section>
  );
}
