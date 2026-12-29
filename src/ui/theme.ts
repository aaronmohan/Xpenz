import { commit, getState } from '../store';
import { calm } from './kit';

export function applyTheme(theme: 'dark' | 'light') {
  document.documentElement.dataset.theme = theme;
  document.querySelector('meta[name="color-scheme"]')?.setAttribute('content', theme);
  // Read by index.html before the app starts, so it never opens in the wrong colours.
  try { localStorage.setItem('theme', theme); } catch { /* only costs a brief flash */ }
}

/** Flip light and dark, spreading the new colours out from the switch that was tapped. */
export function switchTheme(e?: MouseEvent) {
  const s = getState();
  const theme = s.settings.theme === 'dark' ? 'light' : 'dark';
  const flip = () => {
    applyTheme(theme);
    commit({ ...s, settings: { ...s.settings, theme } });
  };
  if (calm() || !document.startViewTransition) return flip();
  const at = (e?.currentTarget as HTMLElement | undefined) ?? (document.activeElement as HTMLElement | null);
  const r = at?.getBoundingClientRect();
  const x = r?.width ? r.left + r.width / 2 : innerWidth / 2;
  const y = r?.width ? r.top + r.height / 2 : 0;
  const far = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  document.startViewTransition(async () => {
    flip();
    await new Promise((done) => setTimeout(done));
  }).ready.then(() => {
    document.documentElement.animate(
      { clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${far}px at ${x}px ${y}px)`] },
      { duration: 520, easing: 'cubic-bezier(0.3, 0.7, 0.2, 1)', pseudoElement: '::view-transition-new(root)' },
    );
  }).catch(() => {});
}
