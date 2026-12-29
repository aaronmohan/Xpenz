import { salaryDue } from './core/engine';
import { Lent } from './screens/Lent';
import { Plan } from './screens/Plan';
import { Settings } from './screens/Settings';
import { Spending } from './screens/Spending';
import { Today } from './screens/Today';
import { Welcome } from './screens/Welcome';
import { AddSheet } from './sheets';
import { useStore } from './store';
import { Magnetic, MenuLayer, Pills, SheetLayer, ToastLayer } from './ui/kit';
import { Icon } from './ui/icons';
import { go, openSheet, useUI, type Tab } from './ui/shell';

const SCREENS = { today: Today, spending: Spending, plan: Plan, lent: Lent };

export function Root() {
  const { s, now } = useStore();
  const ui = useUI();
  if (!s.ready) return <><Welcome /><ToastLayer /></>;
  const Screen = ui.settings ? Settings : SCREENS[ui.tab];
  return (
    <>
      <div class="screen" key={ui.settings ? 'settings' : ui.tab} inert={!!ui.sheet || !!ui.menu}><Screen /></div>
      {!ui.settings && (
        <div class="dock" inert={!!ui.sheet || !!ui.menu}>
          <Pills<Tab> nav label="Main" value={ui.tab} onPick={go} options={[{ id: 'today', name: 'Today', dot: ui.tab !== 'today' && salaryDue(s, now) }, { id: 'spending', name: 'Spending' }, { id: 'plan', name: 'Plan' }, { id: 'lent', name: 'Lent' }]} />
          <Magnetic label="Add entry" onClick={() => openSheet('New entry', <AddSheet />)}><Icon n="plus" size={28} /></Magnetic>
        </div>
      )}
      <SheetLayer />
      <MenuLayer />
      <ToastLayer />
    </>
  );
}
