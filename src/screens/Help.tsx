import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { Dock } from '../ui/dock';
import { calm } from '../ui/kit';
import { Icon } from '../ui/icons';
import { openSheet, type Tab } from '../ui/shell';
import { Sample, useStore } from '../store';
import { Loans } from './Loans';
import { Plan } from './Plan';
import { sample } from './sample';
import { Spending } from './Spending';
import { Today } from './Today';

interface Step { at: string; text: string; do?: 'tap' | 'swipe' }
const STEPS: Record<Tab, Step[]> = {
  today: [
    { at: '.hero-num', text: 'This is what you can still spend today.' },
    { at: '.magnet', text: 'Tap + each time you spend. The number updates itself.', do: 'tap' },
    { at: '.tiles', text: 'See what is left in each part of your money.' },
    { at: '.tiles', text: 'Swipe left or right to change pages.', do: 'swipe' },
  ],
  spending: [
    { at: '.month-bars', text: 'Each bar is a day. Tap one to see it.', do: 'tap' },
    { at: '.quota', text: 'What you spend comes off its part. Here is what is left.' },
    { at: '.report', text: 'Each evening, your day is compared with yesterday.' },
    { at: '.graph', text: 'See what you spent on each category, any time.' },
  ],
  plan: [
    { at: '.heart', text: 'Your emergency fund fills up with each salary.' },
    { at: '.goal', text: 'Tap a goal to add money or take some out.', do: 'tap' },
    { at: '.add-bill', text: 'Add your bills. Their money is kept aside for you.', do: 'tap' },
    { at: '.splitcard', text: 'Tap here to change how your salary is split.', do: 'tap' },
  ],
  lent: [
    { at: '.pad .pills', text: 'Switch between who owes you and what you owe.', do: 'tap' },
    { at: '.ticket-foot .ghost', text: 'Tap when money is paid, in part or in full.', do: 'tap' },
    { at: '.tickets .add', text: 'Add a new loan here.', do: 'tap' },
  ],
};
const NAMES: Record<Tab, string> = { today: 'Today', spending: 'Spending', plan: 'Plan', lent: 'Loans' };
const EACH = 3200;

export const HelpButton = ({ tab }: { tab: Tab }) => (
  <button type="button" class="icon help" aria-label={`How ${NAMES[tab]} works`} onClick={() => openSheet(`How ${NAMES[tab]} works`, <Help tab={tab} />)}><Icon n="help" /></button>
);

/** A finger moves over the real page, filled with sample data. It plays once, then waits. */
function Help({ tab }: { tab: Tab }) {
  const { s, now } = useStore();
  const still = calm();
  const [i, setI] = useState(0);
  const [playing, setPlaying] = useState(!still);
  const [spot, setSpot] = useState<{ x: number; y: number; w: number; h: number; up: number } | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const page = useRef<HTMLDivElement>(null);
  const data = useMemo(() => sample(now, s.settings.theme), [now, s.settings.theme]);
  const steps = STEPS[tab];
  const last = i === steps.length - 1;
  const step = steps[i];

  useLayoutEffect(() => {
    const frame = box.current!;
    const el = frame.querySelector<HTMLElement>(step.at);
    if (!el) return setSpot(null);
    const f = frame.getBoundingClientRect();
    const k = f.width / frame.offsetWidth || 1;
    const r = el.getBoundingClientRect();
    const inPage = page.current!.contains(el);
    // Where it sits with the page scrolled to the top, then how far to scroll to bring it into view.
    const top = (r.top - (inPage ? page.current!.getBoundingClientRect().top : f.top)) / k;
    const h = r.height / k;
    const room = frame.offsetHeight - 110;
    const up = inPage ? Math.max(0, Math.min(page.current!.offsetHeight - frame.offsetHeight, h > room ? top - 20 : top + h / 2 - room / 2)) : (spot?.up ?? 0);
    const x = Math.max(8, (r.left - f.left) / k);
    setSpot({ x, y: top - (inPage ? up : 0), w: Math.min(r.width / k, frame.offsetWidth - x - 8), h: Math.min(h, room), up });
  }, [i]);

  useEffect(() => {
    if (!playing) return;
    const t = setTimeout(() => (last ? setPlaying(false) : setI(i + 1)), EACH);
    return () => clearTimeout(t);
  }, [i, playing]);

  const press = () => {
    if (still) return setI(last ? 0 : i + 1);
    if (!playing && last) setI(0);
    setPlaying(!playing);
  };
  const Page = { today: Today, spending: Spending, plan: Plan, lent: Loans }[tab];
  return (
    <div class="demo">
      <div class="phone" inert aria-hidden="true">
        <div class="phone-in" ref={box}>
          <div class={`demo-page${step.do === 'swipe' && !still ? ' swiping' : ''}`} style={{ transform: `translateY(${-(spot?.up ?? 0)}px)` }}><div ref={page}><Sample.Provider value={{ s: data, now }}><Page /></Sample.Provider></div></div>
          <Dock tab={tab} />
          {spot && <>
            <i class="demo-ring" style={{ transform: `translate(${spot.x}px, ${spot.y}px)`, width: `${spot.w}px`, height: `${spot.h}px` }} />
            <span class="demo-hand" style={{ transform: `translate(${spot.x + spot.w * (step.do ? 0.5 : 0.7)}px, ${spot.y + spot.h * 0.6}px)` }}><i key={i} class={step.do ?? ''} /></span>
          </>}
        </div>
      </div>
      <p class="demo-text" aria-live="polite">{step.text}</p>
      <div class="demo-foot">
        <span class="dots" role="img" aria-label={`Step ${i + 1} of ${steps.length}`}>{steps.map((x, n) => <i key={x.text} class={n === i ? 'on' : ''} />)}</span>
        <button type="button" class="ghost" onClick={press}>{still ? (last ? 'Start again' : 'Next') : playing ? 'Pause' : last ? 'Play again' : 'Play'}</button>
      </div>
    </div>
  );
}
