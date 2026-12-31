import { Icon } from '../ui/icons';

/** The first thing a new person sees: one page, three facts. Details live behind the ? on each page. */
export function Intro({ onDone }: { onDone: () => void }) {
  return (
    <main class="intro">
      <strong class="brand">Xpenz</strong>
      <div class="intro-card" aria-hidden="true"><span>Left for today</span><b>₹1,250</b></div>
      <h1>Know what you can spend today</h1>
      <ul>
        <li><span class="disc"><Icon n="plus" /></span>Tap + when you spend</li>
        <li><span class="disc"><Icon n="swipe" /></span>Swipe to change pages</li>
        <li><span class="disc"><Icon n="help" /></span>Tap ? to see how a page works</li>
      </ul>
      <button type="button" class="primary wide" onClick={onDone}>Set up my money</button>
    </main>
  );
}
