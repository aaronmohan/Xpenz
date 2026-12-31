import { useEffect, useState } from 'preact/hooks';
import { dayPlan } from './core/engine';
import { barIcons } from './native';
import { Intro } from './screens/Intro';
import { Loans } from './screens/Loans';
import { Plan } from './screens/Plan';
import { Settings } from './screens/Settings';
import { Spending } from './screens/Spending';
import { Today } from './screens/Today';
import { Welcome } from './screens/Welcome';
import { useStore } from './store';
import { Dock } from './ui/dock';
import { MenuLayer, SheetLayer, ToastLayer } from './ui/kit';
import { Pager } from './ui/pager';
import { useUI, type Tab } from './ui/shell';
import { applyTheme } from './ui/theme';

const SCREENS = { today: Today, spending: Spending, plan: Plan, lent: Loans };

export function Root() {
  const { s, now } = useStore();
  const ui = useUI();
  const [intro, setIntro] = useState(!s.ready);
  // While a swipe settles, the bar already shows where it is going.
  const [aim, setAim] = useState<Tab | null>(null);
  const { theme } = s.settings;
  const page = theme === 'light' ? 'black' : 'white';
  const onHero = s.ready && !ui.settings && ui.tab === 'today';
  const top = onHero ? (dayPlan(s, now).left < 0 ? 'black' : 'white') : page;
  useEffect(() => applyTheme(theme), [theme]);
  useEffect(() => barIcons(top, page), [top, page]);

  if (!s.ready) return <>{intro ? <Intro onDone={() => setIntro(false)} /> : <Welcome />}<ToastLayer /></>;
  const busy = !!ui.sheet || !!ui.menu;
  return (
    <>
      {ui.settings ? <div class="screen" key="settings" inert={busy}><Settings /></div> : (
        <>
          <Pager tab={ui.tab} screens={SCREENS} inert={busy} onAim={setAim} />
          <Dock tab={aim ?? ui.tab} inert={busy} />
        </>
      )}
      <SheetLayer />
      <MenuLayer />
      <ToastLayer />
    </>
  );
}
