import type { ComponentChildren, JSX } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { buzz } from '../native';
import { Icon } from './icons';
import { closeMenu, closeToast, dropSheet, onShut, useUI } from './shell';

export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/* 1. Toggle squash: the knob flattens as it lands. */
export function Toggle({ on, set, label }: { on: boolean; set: (v: boolean) => void; label: string }) {
  const [moved, setMoved] = useState(false);
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} class={`toggle${moved ? ' moved' : ''}`}
      onClick={() => { setMoved(true); buzz('tick'); set(!on); }}>
      <i key={String(on)} />
    </button>
  );
}

/* 2. Hold to confirm: fills while held, drains when let go early. */
export function Hold({ children, onDone, tone = 'lime', disabled }: { children: ComponentChildren; onDone: () => void; tone?: 'lime' | 'plain'; disabled?: boolean }) {
  const [state, setState] = useState<'idle' | 'holding' | 'done'>('idle');
  const [hint, setHint] = useState(false);
  const timer = useRef(0);
  const begin = () => {
    if (disabled || state !== 'idle') return;
    buzz('tick');
    setHint(false);
    setState('holding');
    timer.current = window.setTimeout(() => { setState('done'); buzz('done'); onDone(); }, 900);
  };
  const stop = () => {
    if (state !== 'holding') return;
    clearTimeout(timer.current);
    setState('idle');
    setHint(true);
  };
  useEffect(() => () => clearTimeout(timer.current), []);
  const isKey = (e: KeyboardEvent) => e.key === 'Enter' || e.key === ' ';
  return (
    <button type="button" class={`hold ${tone} ${state}`} disabled={disabled}
      onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); begin(); }}
      onPointerUp={stop} onPointerCancel={stop} onContextMenu={(e) => e.preventDefault()}
      onKeyDown={(e) => { if (isKey(e)) { e.preventDefault(); if (!e.repeat) begin(); } }}
      onKeyUp={(e) => isKey(e) && stop()} onBlur={stop}>
      <span class="hold-fill" aria-hidden="true"><b>{children}</b></span>
      <b>{children}</b>
      <span class="hold-hint" role="status">{hint ? 'Keep holding to confirm' : ''}</span>
    </button>
  );
}

/* 3. Magnetic button: leans toward a finger or cursor that comes near. */
export function Magnetic({ onClick, label, children }: { onClick: () => void; label: string; children: ComponentChildren }) {
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (calm()) return;
    const el = ref.current!;
    const REACH = 110;
    let pulled = false;
    const rest = () => { if (pulled) { pulled = false; el.style.transform = ''; } };
    const move = (e: PointerEvent) => {
      const cx = el.offsetLeft + el.offsetWidth / 2;
      const box = (el.offsetParent as HTMLElement).getBoundingClientRect();
      const dx = e.clientX - box.left - cx;
      const dy = e.clientY - box.top - (el.offsetTop + el.offsetHeight / 2);
      const d = Math.hypot(dx, dy);
      if (d > REACH) return rest();
      pulled = true;
      const k = 0.42 * (1 - d / REACH) + 0.08;
      el.style.transform = `translate(${dx * k}px, ${dy * k}px)`;
    };
    addEventListener('pointermove', move, { passive: true });
    addEventListener('pointerup', rest);
    addEventListener('pointercancel', rest);
    return () => { removeEventListener('pointermove', move); removeEventListener('pointerup', rest); removeEventListener('pointercancel', rest); };
  }, []);
  return <button ref={ref} type="button" class="magnet" aria-label={label} onClick={() => { buzz('press'); onClick(); }}>{children}</button>;
}

/* 4. Tap pill glide: one pill slides between options. */
export function Pills<T extends string>({ options, value, onPick, label, nav }: { options: { id: T; name: string; dot?: boolean }[]; value: T; onPick: (id: T) => void; label: string; nav?: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const [pill, setPill] = useState<{ x: number; w: number } | null>(null);
  useLayoutEffect(() => {
    const el = box.current!;
    const place = () => {
      const on = el.querySelector<HTMLElement>('[data-on]');
      if (on) setPill((p) => (p && p.x === on.offsetLeft && p.w === on.offsetWidth ? p : { x: on.offsetLeft, w: on.offsetWidth }));
    };
    place();
    const ro = new ResizeObserver(place);
    ro.observe(el);
    return () => ro.disconnect();
  }, [value]);
  return (
    <div ref={box} class={`pills${nav ? ' nav' : ''}`} role={nav ? 'navigation' : 'radiogroup'} aria-label={label}>
      {pill && <i class="pill" style={{ transform: `translateX(${pill.x}px)`, width: `${pill.w}px` }} />}
      {options.map((o) => (
        <button type="button" key={o.id} data-on={o.id === value ? '' : undefined}
          {...(nav ? { 'aria-current': o.id === value ? ('page' as const) : undefined } : { role: 'radio' as const, 'aria-checked': o.id === value })}
          onClick={() => { if (o.id !== value) buzz('tick'); onPick(o.id); }}>
          {o.name}{o.dot && <em aria-label="needs attention" />}
        </button>
      ))}
    </div>
  );
}

/* 6. Button to progress: becomes a meter of how much of the day's limit is used. */
export function Submit({ children, onSubmit, after, disabled, fill, note }: { children: ComponentChildren; onSubmit: () => void; after: () => void; disabled?: boolean; fill?: number; note?: string }) {
  const [phase, setPhase] = useState<'idle' | 'run' | 'done'>('idle');
  const timers = useRef<number[]>([]);
  // The meter shows the figures as they were when tapped; saving changes the live ones.
  const shot = useRef({ fill: 1, note: '' });
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  const press = () => {
    if (phase !== 'idle') return;
    shot.current = { fill: Math.min(1, Math.max(0.04, fill ?? 1)), note: note ?? 'Saved' };
    buzz('press');
    setPhase('run');
    onSubmit();
    const t = calm() ? 0 : 480;
    timers.current = [window.setTimeout(() => { setPhase('done'); buzz('done'); }, t), window.setTimeout(after, t + 620)];
  };
  return (
    <button type="button" class={`submit ${phase}`} disabled={disabled} onClick={press} style={{ '--to': shot.current.fill }}>
      <i aria-hidden="true" />
      <b aria-live="polite">{phase === 'idle' ? children : phase === 'done' ? shot.current.note : ''}</b>
    </button>
  );
}

/* 7. Origin aware menu: grows out of the exact point that was tapped. */
export function MenuLayer() {
  const { menu } = useUI();
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ left: 0, top: 0, ox: 0, oy: 0 });
  useLayoutEffect(() => {
    if (!menu) return;
    const { offsetWidth: w, offsetHeight: h } = ref.current!;
    const left = Math.min(Math.max(12, menu.x - w + 28), innerWidth - w - 12);
    const below = menu.y + 10 + h < innerHeight - 24;
    const top = Math.max(12, below ? menu.y + 10 : menu.y - h - 10);
    setPos({ left, top, ox: menu.x - left, oy: menu.y - top });
    const from = document.activeElement as HTMLElement | null;
    ref.current!.querySelector('button')?.focus({ preventScroll: true });
    return () => from?.isConnected && from.focus({ preventScroll: true });
  }, [menu]);
  if (!menu) return null;
  return (
    <div class="menu-back" onClick={closeMenu} onKeyDown={(e) => {
      if (e.key === 'Escape') closeMenu();
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        const all = [...ref.current!.querySelectorAll('button')];
        const i = all.indexOf(document.activeElement as HTMLButtonElement);
        all[(i + (e.key === 'ArrowDown' ? 1 : -1) + all.length) % all.length].focus();
      }
    }}>
      <div ref={ref} key={`${menu.x},${menu.y}`} class="menu" role="menu" style={{ left: `${pos.left}px`, top: `${pos.top}px`, transformOrigin: `${pos.ox}px ${pos.oy}px` }}>
        {menu.items.map((m) => (
          <button type="button" role="menuitem" class={m.danger ? 'danger' : ''} onClick={(e) => { e.stopPropagation(); closeMenu(); m.run(); }}>{m.label}</button>
        ))}
      </div>
    </div>
  );
}

/* 8. Search expand: the icon stretches into the field. */
export function Search({ value, set, open, setOpen }: { value: string; set: (v: string) => void; open: boolean; setOpen: (v: boolean) => void }) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <div class={`search${open ? ' open' : ''}`} role="search">
      <button type="button" aria-label="Search" aria-expanded={open} onClick={() => { setOpen(true); input.current?.focus(); }}><Icon n="search" /></button>
      <input ref={input} type="search" enterkeyhint="search" placeholder="Name, note or amount" aria-label="Search entries" tabIndex={open ? 0 : -1} value={value}
        onInput={(e) => set(e.currentTarget.value)} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') { set(''); setOpen(false); } }} />
      {open && <button type="button" aria-label="Close search" onClick={() => { set(''); setOpen(false); }}><Icon n="close" /></button>}
    </div>
  );
}

/* 9. Velocity tilt: cards lean with the speed of the swipe, then settle. */
export function TiltRow({ children, label }: { children: ComponentChildren; label: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (calm()) return;
    const el = ref.current!;
    let last = el.scrollLeft, tilt = 0, raf = 0;
    const frame = () => {
      const v = el.scrollLeft - last;
      last = el.scrollLeft;
      tilt += (Math.max(-16, Math.min(16, v * 0.9)) - tilt) * 0.22;
      const live = Math.abs(tilt) > 0.05 || v !== 0;
      el.style.setProperty('--tilt', live ? tilt.toFixed(2) : '0');
      raf = live ? requestAnimationFrame(frame) : 0;
    };
    const kick = () => { if (!raf) raf = requestAnimationFrame(frame); };
    el.addEventListener('scroll', kick, { passive: true });
    return () => { el.removeEventListener('scroll', kick); cancelAnimationFrame(raf); };
  }, []);
  return <div ref={ref} class="tilt" role="group" aria-label={label}>{children}</div>;
}

/* 10. Liquid heart: the emergency fund, filled to its real level. */
export function Heart({ level, children }: { level: number; children?: ComponentChildren }) {
  const [slosh, setSlosh] = useState(0);
  const f = Math.max(0, Math.min(1, level));
  // The heart spans y 6 to 94 in its box, so an empty fund shows none and a full one shows no gap.
  const y = 94 - f * 92;
  const wave = 'M-100 0 Q-87.500 -5 -75 0 T-50 0 T-25 0 T0 0 T25 0 T50 0 T75 0 T100 0 T125 0 T150 0 T175 0 T200 0 V110 H-100Z';
  const heart = 'M50 94C20 72 4 55 4 34 4 17 17 6 30 6c9 0 16 5 20 12C54 11 61 6 70 6c13 0 26 11 26 28 0 21-16 38-46 60Z';
  return (
    <button type="button" class="heart" aria-label={`Emergency fund ${Math.floor(f * 100)}% full`} onClick={() => { buzz('press'); setSlosh((n) => n + 1); }}>
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <defs><clipPath id="hc"><path d={heart} /></clipPath></defs>
        <path d={heart} class="heart-bg" />
        <g clip-path="url(#hc)">
          <g class="heart-level" style={{ transform: `translateY(${f ? y : 104}px)` }}>
            <g key={slosh} class={slosh ? 'slosh' : ''}>
              <path d={wave} class="wave back" />
              <path d={wave} class="wave" />
            </g>
          </g>
        </g>
        <path d={heart} class="heart-line" />
      </svg>
      <span>{children}</span>
    </button>
  );
}

/* Bottom sheet: drag the handle down to dismiss. */
export function SheetLayer() {
  const { sheet } = useUI();
  return sheet && <Sheet key={sheet.key} id={sheet.key} label={sheet.label}>{sheet.body}</Sheet>;
}
function Sheet({ id, label, children }: { id: number; label: string; children: ComponentChildren }) {
  const ref = useRef<HTMLDivElement>(null);
  const [closing, setClosing] = useState(false);
  const drag = useRef<{ y: number; t: number } | null>(null);
  const timer = useRef(0);
  const close = () => { setClosing(true); clearTimeout(timer.current); timer.current = window.setTimeout(() => dropSheet(id), calm() ? 0 : 240); };
  useEffect(() => {
    onShut(close);
    const from = document.activeElement as HTMLElement | null;
    ref.current!.focus({ preventScroll: true });
    document.documentElement.classList.add('locked');
    // When a tapped button goes away with its row, keep the focus in the sheet.
    const keep = new MutationObserver(() => { if (document.activeElement === document.body) ref.current?.focus({ preventScroll: true }); });
    keep.observe(ref.current!, { childList: true, subtree: true });
    return () => { keep.disconnect(); clearTimeout(timer.current); onShut(null); document.documentElement.classList.remove('locked'); if (from?.isConnected) from.focus({ preventScroll: true }); };
  }, []);
  const end = (e: PointerEvent) => {
    if (!drag.current) return;
    const dy = e.clientY - drag.current.y;
    const speed = dy / Math.max(1, e.timeStamp - drag.current.t);
    drag.current = null;
    ref.current!.style.transition = '';
    ref.current!.style.transform = '';
    if (dy > 120 || (speed > 0.6 && dy > 24)) close();
  };
  const trap = (e: KeyboardEvent) => {
    if (e.key === 'Escape') return close();
    if (e.key !== 'Tab') return;
    const all = [...ref.current!.querySelectorAll<HTMLElement>('button:not(:disabled),input,select')].filter((x) => x.tabIndex >= 0);
    if (!all.length) return;
    const edge = e.shiftKey ? all[0] : all[all.length - 1];
    if (document.activeElement === edge || document.activeElement === ref.current) { e.preventDefault(); (e.shiftKey ? all[all.length - 1] : all[0]).focus(); }
  };
  return (
    <div class={`sheet-back${closing ? ' closing' : ''}`} onClick={(e) => e.target === e.currentTarget && close()} onKeyDown={trap}>
      <div ref={ref} class="sheet" role="dialog" aria-modal="true" aria-label={label} tabIndex={-1}>
        <div class="grip"
          onPointerDown={(e) => { if ((e.target as HTMLElement).closest('button')) return; e.currentTarget.setPointerCapture(e.pointerId); drag.current = { y: e.clientY, t: e.timeStamp }; ref.current!.style.transition = 'none'; }}
          onPointerMove={(e) => { if (drag.current) ref.current!.style.transform = `translateY(${Math.max(0, e.clientY - drag.current.y)}px)`; }}
          onPointerUp={end} onPointerCancel={end}>
          <i aria-hidden="true" />
          <h2>{label}</h2>
          <button type="button" class="icon" aria-label="Close" onClick={close}><Icon n="close" /></button>
        </div>
        <div class="sheet-body">{children}</div>
      </div>
    </div>
  );
}

export function ToastLayer() {
  const { toast } = useUI();
  return (
    <div class="toast-box" role="status">
      {toast && <div class="toast" key={toast.key}><span>{toast.text}</span>{toast.undo && <button type="button" onClick={toast.undo}>Undo</button>}{!toast.undo && <button type="button" class="icon" aria-label="Dismiss" onClick={closeToast}><Icon n="close" size={18} /></button>}</div>}
    </div>
  );
}

/** A figure that rolls to its new value. Screen readers get only the final one. */
export function Roll({ value, format }: { value: number; format: (n: number) => string }) {
  const [shown, setShown] = useState(value);
  const cur = useRef(value);
  useEffect(() => {
    const from = cur.current;
    if (from === value) return;
    const done = () => { cur.current = value; setShown(value); };
    if (calm()) return done();
    const t0 = performance.now();
    let raf = requestAnimationFrame(function step(t) {
      const p = Math.min(1, Math.max(0, (t - t0) / 520));
      if (p === 1) return done();
      cur.current = Math.round((from + (value - from) * (1 - (1 - p) ** 4)) / 100) * 100;
      setShown(cur.current);
      raf = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return <><span aria-hidden="true">{format(shown)}</span><span class="sr">{format(value)}</span></>;
}

/* Amount entry */
export function typeKey(v: string, k: string): string {
  if (k === 'del') return v.slice(0, -1);
  if (k === '.') return v.includes('.') ? v : (v || '0') + '.';
  if (/\.\d\d$/.test(v)) return v;
  if (v === '0') return k;
  return v.replace(/\..*/, '').length >= 8 && !v.includes('.') ? v : v + k;
}
export const groupDigits = (v: string) => {
  const [a, b] = v.split('.');
  return Number(a || 0).toLocaleString('en-IN') + (b === undefined ? '' : `.${b}`);
};
export function Amount({ value, set }: { value: string; set: (v: string) => void }) {
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      if (/^(INPUT|SELECT)$/.test((e.target as HTMLElement).tagName) || e.ctrlKey || e.metaKey) return;
      const k = e.key === 'Backspace' ? 'del' : e.key;
      if (/^(\d|\.|del)$/.test(k)) set(typeKey(value, k));
    };
    addEventListener('keydown', f);
    return () => removeEventListener('keydown', f);
  });
  return <output class={`amount${value ? '' : ' empty'}`} style={{ '--n': groupDigits(value).length + 1 }} aria-label="Amount"><small>₹</small>{groupDigits(value)}</output>;
}
export function Keypad({ value, set }: { value: string; set: (v: string) => void }) {
  return (
    <div class="keypad" role="group" aria-label="Number pad">
      {['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'del'].map((k) => (
        <button type="button" key={k} aria-label={k === 'del' ? 'Delete digit' : k === '.' ? 'Decimal point' : k} onPointerDown={() => buzz('tick')} onClick={() => set(typeKey(value, k))}>
          {k === 'del' ? <Icon n="back" /> : k}
        </button>
      ))}
    </div>
  );
}

export function Field({ label, hint, ...p }: { label: string; hint?: string } & JSX.IntrinsicElements['input']) {
  return <label class="field"><span>{label}</span><input {...p} />{hint && <small>{hint}</small>}</label>;
}
export function Chips<T extends string>({ options, value, onPick, label, more }: { options: { id: T; name: string; icon?: string }[]; value: T; onPick: (v: T) => void; label: string; more?: ComponentChildren }) {
  return (
    <div class="chips" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button type="button" role="radio" key={o.id} aria-checked={o.id === value} onClick={() => { buzz('tick'); onPick(o.id); }}>
          {o.icon && <Icon n={o.icon} size={18} />}{o.name}
        </button>
      ))}
      {more}
    </div>
  );
}
export const Bar = ({ f, tone = '' }: { f: number; tone?: string }) => <i class={`bar ${tone}`} aria-hidden="true"><i style={{ transform: `scaleX(${Math.max(0, Math.min(1, f))})` }} /></i>;
