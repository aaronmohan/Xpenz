import type { ComponentType } from 'preact';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { calm } from './kit';
import { go, type Tab } from './shell';

const TABS: Tab[] = ['today', 'spending', 'plan', 'lent'];

/** Things that use a sideways drag themselves keep it. */
function ownsDrag(el: Element, stop: Element) {
  if (el.closest('.runway-bars, .pills, input, select')) return true;
  for (let x: Element | null = el; x && x !== stop; x = x.parentElement)
    if (x.scrollWidth > x.clientWidth + 1 && /auto|scroll/.test(getComputedStyle(x).overflowX)) return true;
  return false;
}

/** The open page follows the finger, with the next one beside it. Let go past a quarter, or flick, to change. */
export function Pager({ tab, screens, inert, onAim }: { tab: Tab; screens: Record<Tab, ComponentType>; inert: boolean; onAim: (t: Tab | null) => void }) {
  const here = useRef<HTMLDivElement>(null);
  const beside = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: number; x: number; y: number; dx: number; dir: 0 | 1 | -1; lastX: number; lastT: number; speed: number } | null>(null);
  const busy = useRef(false);
  const swiped = useRef<Tab | null>(null);
  const [peek, setPeek] = useState<{ tab: Tab; dir: 1 | -1 } | null>(null);

  const place = (dx: number, dir: number) => {
    here.current!.style.transform = dx ? `translateX(${dx}px)` : '';
    if (beside.current) beside.current.style.transform = `translateX(calc(${dir * 100}% + ${dx}px))`;
  };
  // The neighbour appears one render after the drag starts, so put it in place before it is painted.
  useLayoutEffect(() => { if (peek && drag.current) place(drag.current.dx, peek.dir); }, [peek]);

  const settle = (to: Tab | null, dir: number) => {
    drag.current = null;
    busy.current = true;
    const els = [here.current!, beside.current].filter(Boolean) as HTMLElement[];
    const ms = calm() ? 0 : 240;
    els.forEach((e) => (e.style.transition = `transform ${ms}ms cubic-bezier(0.2, 0.8, 0.2, 1)`));
    place(to ? -dir * here.current!.offsetWidth : 0, dir);
    if (to) onAim(to);
    setTimeout(() => {
      busy.current = false;
      els.forEach((e) => (e.style.transition = ''));
      if (to) { swiped.current = to; go(to); }
      onAim(null);
      setPeek(null);
    }, ms);
  };

  const down = (e: PointerEvent) => {
    if (drag.current || busy.current || inert || e.pointerType === 'mouse' || !e.isPrimary || ownsDrag(e.target as Element, e.currentTarget as Element)) return;
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dir: 0, lastX: e.clientX, lastT: e.timeStamp, speed: 0 };
  };
  const move = (e: PointerEvent) => {
    const d = drag.current;
    if (!d || e.pointerId !== d.id) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (!d.dir) {
      if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) { drag.current = null; return; }
      if (Math.abs(dx) < 12 || Math.abs(dx) < 1.4 * Math.abs(dy)) return;
      d.dir = dx < 0 ? 1 : -1;
      d.x = e.clientX;
      const next = TABS[TABS.indexOf(tab) + d.dir];
      if (next) setPeek({ tab: next, dir: d.dir });
      return;
    }
    if (e.timeStamp > d.lastT) d.speed = 0.6 * ((e.clientX - d.lastX) / (e.timeStamp - d.lastT)) + 0.4 * d.speed;
    d.lastX = e.clientX;
    d.lastT = e.timeStamp;
    const along = Math.max(0, -d.dir * dx);
    // Nothing beyond the first and last page: it gives a little, then springs back.
    d.dx = -d.dir * (TABS[TABS.indexOf(tab) + d.dir] ? along : along * 0.2);
    place(d.dx, d.dir);
  };
  const up = (e: PointerEvent) => {
    const d = drag.current;
    if (!d || e.pointerId !== d.id) return;
    if (!d.dir) { drag.current = null; return; }
    const next = TABS[TABS.indexOf(tab) + d.dir];
    const far = Math.abs(d.dx);
    const flick = -d.dir * d.speed > 0.4 && e.timeStamp - d.lastT < 80 && far > 20;
    settle(next && e.type === 'pointerup' && (far > here.current!.offsetWidth * 0.25 || flick) ? next : null, d.dir);
  };

  const Screen = screens[tab];
  const Beside = peek && screens[peek.tab];
  return (
    <div class="pager" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
      <div ref={here} class={`screen${swiped.current === tab ? ' still' : ''}`} key={tab} inert={inert}><Screen /></div>
      {Beside && <div ref={beside} class="beside" key="beside" inert aria-hidden="true"><Beside /></div>}
    </div>
  );
}
