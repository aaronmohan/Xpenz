import { useRef, useState } from 'preact/hooks';
import { fmtLong, fmtShort, type Day } from '../core/date';
import type { RunwayDay } from '../core/engine';
import { rupees, type Paise } from '../core/money';
import type { Split } from '../core/model';
import { buzz } from '../native';

/** Tap or slide a finger across bars to read one. */
function useScrub(n: number, onPick: (i: number | null) => void) {
  const ref = useRef<HTMLDivElement>(null);
  const last = useRef<number | null>(null);
  const read = (e: PointerEvent) => {
    const r = ref.current!.getBoundingClientRect();
    const i = Math.max(0, Math.min(n - 1, Math.floor(((e.clientX - r.left) / r.width) * n)));
    if (i !== last.current) { last.current = i; buzz('tick'); onPick(i); }
  };
  const clear = () => { last.current = null; onPick(null); };
  return { ref, onPointerDown: read, onPointerMove: (e: PointerEvent) => (e.pointerType === 'mouse' || e.pressure > 0) && read(e), onPointerLeave: clear, onPointerUp: (e: PointerEvent) => e.pointerType !== 'mouse' && clear(), onPointerCancel: clear };
}

/**
 * The runway: every day of this salary cycle as a bar. Days gone show what was
 * spent; days to come show what each can carry, and sink when today runs over.
 */
export function Runway({ days, limit, caption }: { days: RunwayDay[]; limit: Paise; caption: string }) {
  const [pick, setPick] = useState<number | null>(null);
  const scrub = useScrub(days.length, setPick);
  const next = days.find((d) => d.when === 'next')?.amount;
  // On the last day the limit is everything that's left, which says nothing about past days.
  const ref = next === undefined ? Math.max(1, ...days.map((d) => d.amount)) : Math.max(limit, next, 1);
  // One huge day would flatten the rest, so bars stop at three times the limit.
  const top = Math.min(3 * ref, Math.max(ref, ...days.map((d) => d.amount)));
  const d = pick === null ? null : days[pick];
  return (
    <div class="runway">
      <div class="runway-bars" role="img" aria-label={`Spending by day. ${caption}`} {...scrub}>
        {days.map((x, i) => (
          <i key={x.day} class={`${x.when}${x.amount > top ? ' cut' : ''}${pick === i ? ' on' : ''}`}>
            <b style={{ transform: `scaleY(${Math.max(0.03, Math.min(1, x.amount / top))})` }} />
          </i>
        ))}
      </div>
      <p>{d ? `${fmtLong(d.day)}: ${d.when === 'next' ? `${rupees(d.amount)} to spend` : `${rupees(d.amount)} spent`}` : caption}</p>
    </div>
  );
}

export function MonthBars({ month, byDay, pick, onPick, today }: { month: string; byDay: Paise[]; pick: Day | null; onPick: (d: Day | null) => void; today: Day }) {
  // Rent day would flatten every other day, so far outliers are cut and marked.
  const some = byDay.filter(Boolean).sort((a, b) => a - b);
  const max = Math.max(1, Math.min(some.at(-1) ?? 1, (some[Math.floor(0.85 * (some.length - 1))] ?? 1) * 1.6));
  const dayAt = (i: number): Day => `${month}-${String(i + 1).padStart(2, '0')}`;
  const at = (e: MouseEvent) => {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    return dayAt(Math.max(0, Math.min(byDay.length - 1, Math.floor(((e.clientX - r.left) / r.width) * byDay.length))));
  };
  const step = (n: number) => {
    const cur = pick ? Number(pick.slice(8)) - 1 : n > 0 ? -1 : byDay.length;
    onPick(dayAt(Math.max(0, Math.min(byDay.length - 1, cur + n))));
  };
  return (
    <div class="month">
      <div class="month-bars" role="slider" tabIndex={0} aria-label="Day of the month" aria-valuemin={1} aria-valuemax={byDay.length}
        aria-valuenow={pick ? Number(pick.slice(8)) : 1} aria-valuetext={pick ? `${fmtShort(pick)}, ${rupees(byDay[Number(pick.slice(8)) - 1])}` : 'Whole month'}
        onClick={(e) => { const d = at(e); buzz('tick'); onPick(d === pick ? null : d); }}
        onKeyDown={(e) => { if (e.key === 'ArrowRight') step(1); if (e.key === 'ArrowLeft') step(-1); if (e.key === 'Escape') onPick(null); }}>
        {byDay.map((v, i) => {
          const d = dayAt(i);
          return <i key={d} title={`${fmtShort(d)}: ${rupees(v)}`} class={`${pick === d ? 'on' : pick ? 'dim' : ''}${d === today ? ' now' : ''}${v > max ? ' cut' : ''}`}><b style={{ transform: `scaleY(${v ? Math.min(1, Math.max(0.03, v / max)) : 0})` }} /></i>;
        })}
      </div>
      <div class="month-axis" aria-hidden="true"><span>1</span><span>{Math.ceil(byDay.length / 2)}</span><span>{byDay.length}</span></div>
    </div>
  );
}

export const SplitBar = ({ split }: { split: Split }) => (
  <div class="splitbar" aria-hidden="true">
    {(['needs', 'wants', 'savings', 'emergency'] as const).map((k) => split[k] > 0 && <i key={k} class={k} style={{ flexGrow: split[k] }} />)}
  </div>
);
