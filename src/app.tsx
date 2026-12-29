import { useEffect, useState } from 'preact/hooks';
import { dayPlan, salaryDue } from './core/engine';
import { barIcons } from './native';
import { Loans } from './screens/Loans';
import { Plan } from './screens/Plan';
import { Settings } from './screens/Settings';
import { Spending } from './screens/Spending';
import { Today } from './screens/Today';
import { Tour } from './screens/Tour';
import { Welcome } from './screens/Welcome';
import { AddSheet } from './sheets';
import { useStore } from './store';
import { Magnetic, MenuLayer, Pills, SheetLayer, ToastLayer } from './ui/kit';
import { Icon } from './ui/icons';
import { go, openSheet, useUI, type Tab } from './ui/shell';
import { applyTheme } from './ui/theme';

const SCREENS = { today: Today, spending: Spending, plan: Plan, lent: Loans };

export function Root() {
  const { s, now } = useStore();
  const ui = useUI();
  const [intro, setIntro] = useState(!s.ready);
  const { theme } = s.settings;
  const page = theme === 'light' ? 'black' : 'white';
  const onHero = s.ready && !ui.full && !ui.settings && ui.tab === 'today';
  const top = onHero ? (dayPlan(s, now).left < 0 ? 'black' : 'white') : page;
  useEffect(() => applyTheme(theme), [theme]);
  useEffect(() => barIcons(top, page), [top, page]);

  if (!s.ready) return <>{intro ? <Tour end="Set up my money" onDone={() => setIntro(false)} /> : <Welcome />}<ToastLayer /></>;
  const Screen = ui.settings ? Settings : SCREENS[ui.tab];
  const busy = !!ui.sheet || !!ui.menu || !!ui.full;
  return (
    <>
      <div class="screen" key={ui.settings ? 'settings' : ui.tab} inert={busy}><Screen /></div>
      {!ui.settings && (
        <div class="dock" inert={busy}>
          <Pills<Tab> nav label="Main" value={ui.tab} onPick={go} options={[{ id: 'today', name: 'Today', dot: ui.tab !== 'today' && salaryDue(s, now) }, { id: 'spending', name: 'Spending' }, { id: 'plan', name: 'Plan' }, { id: 'lent', name: 'Loans' }]} />
          <Magnetic label="Add entry" onClick={() => openSheet('New entry', <AddSheet />)}><Icon n="plus" size={28} /></Magnetic>
        </div>
      )}
      <SheetLayer />
      <MenuLayer />
      {ui.full}
      <ToastLayer />
    </>
  );
}
