import type { ComponentChildren } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { addExpense } from '../core/engine';
import { buzz } from '../native';
import { AddSheet, SalarySheet, SplitSheet } from '../sheets';
import { Sample, useStore } from '../store';
import { calm } from '../ui/kit';
import { Loans } from './Loans';
import { Plan } from './Plan';
import { Reminders } from './Reminders';
import { sample } from './sample';
import { Spending } from './Spending';
import { Today } from './Today';

const InSheet = ({ title, children }: { title: string; children: ComponentChildren }) => <div class="tour-sheet"><h2>{title}</h2>{children}</div>;

/** One slide per page of the app. The phones show the real screens, with sample data. */
export function Tour({ onDone, end }: { onDone: () => void; end: string }) {
  const { s, now } = useStore();
  const theme = s.settings.theme;
  const [at, setAt] = useState(0);
  const row = useRef<HTMLDivElement>(null);
  const slides = useMemo(() => {
    const data = sample(now, theme);
    const over = addExpense(data, { amount: 210000, date: now, pot: 'wants', cat: 'shopping' });
    return [
      { s: data, view: <Today />, title: 'Today', text: 'The big number is what you can still spend today. Each bar is a day: dark ones are spent, pale ones are still to come.' },
      { s: over, view: <Today />, title: 'If you overspend', text: 'The screen turns lime. The extra comes off the days ahead, a little from each, so you still reach payday.' },
      { s: data, view: <InSheet title="New entry"><AddSheet start="450" /></InSheet>, title: 'Add with the + button', text: 'Record what you spent, money you got, or a loan. You see what it does to your limit before you save.' },
      { s: data, view: <Spending />, title: 'Spending', text: 'Your month by day and by category. Tap a bar to see one day, or search for anything you’ve added.' },
      { s: data, view: <Plan />, title: 'Plan', text: 'Your emergency fund, savings goals and bills. A bill can come every month, every 2 months or less often, and its money is kept aside.' },
      { s: data, view: <Loans />, title: 'Loans', text: 'Who owes you, and what you owe. Set a due date, record part payments, or pay it back every month.' },
      { s: data, view: <InSheet title="Your percentages"><SplitSheet /></InSheet>, title: 'Your percentages', text: 'Choose how much goes to needs, wants, savings and emergencies. Change it any time from Today, Plan or Settings.' },
      { s: data, view: <InSheet title="Salary arrived"><SalarySheet /></InSheet>, title: 'Salary day', text: 'Xpenz asks if your salary has come. Say yes and it adds what you have left, splits it again and sets a new daily limit.' },
      { s: data, view: <InSheet title="Reminders"><Reminders /></InSheet>, title: 'Reminders', text: 'Xpenz reminds you every 6 hours, and stays quiet at night. Change how often, or turn them off, in Settings.' },
    ];
  }, [now, theme]);
  const last = at === slides.length - 1;

  const go = (i: number) => {
    const el = row.current!;
    const to = el.children[i] as HTMLElement;
    el.scrollTo({ left: to.offsetLeft - (el.clientWidth - to.offsetWidth) / 2, behavior: calm() ? 'auto' : 'smooth' });
  };
  useEffect(() => {
    const el = row.current!;
    let raf = 0;
    // Slides near the middle stand full size; the ones beside them wait, smaller.
    const place = () => {
      raf = 0;
      const mid = el.scrollLeft + el.clientWidth / 2;
      let best = 0, gap = Infinity;
      [...el.children].forEach((c, i) => {
        const x = c as HTMLElement;
        const off = (x.offsetLeft + x.offsetWidth / 2 - mid) / x.offsetWidth;
        x.style.setProperty('--off', Math.max(-1, Math.min(1, off)).toFixed(3));
        if (Math.abs(off) < gap) { gap = Math.abs(off); best = i; }
      });
      setAt((old) => { if (old !== best) buzz('tick'); return best; });
    };
    const kick = () => { raf ||= requestAnimationFrame(place); };
    place();
    el.addEventListener('scroll', kick, { passive: true });
    addEventListener('resize', kick);
    return () => { el.removeEventListener('scroll', kick); removeEventListener('resize', kick); cancelAnimationFrame(raf); };
  }, []);

  return (
    <div class="tour" role="dialog" aria-modal="true" aria-label="How Xpenz works" onKeyDown={(e) => { if (e.key === 'ArrowRight' && !last) go(at + 1); if (e.key === 'ArrowLeft' && at) go(at - 1); if (e.key === 'Escape') onDone(); }}>
      <header><strong class="brand">Xpenz</strong>{!last && <button type="button" class="link" onClick={onDone}>Skip</button>}</header>
      <div class="tour-row" ref={row}>
        {slides.map((x, i) => (
          <article key={x.title} aria-hidden={i !== at}>
            <div class="phone" inert aria-hidden="true"><div class="phone-in">{Math.abs(i - at) < 3 && <Sample.Provider value={{ s: x.s, now }}>{x.view}</Sample.Provider>}</div></div>
            <h1>{x.title}</h1>
            <p>{x.text}</p>
          </article>
        ))}
      </div>
      <footer>
        <span class="tour-dots" role="img" aria-label={`Page ${at + 1} of ${slides.length}`}>{slides.map((x, i) => <i key={x.title} class={i === at ? 'on' : ''} />)}</span>
        <button type="button" class="primary" onClick={() => (last ? onDone() : go(at + 1))}>{last ? end : 'Next'}</button>
      </footer>
    </div>
  );
}
