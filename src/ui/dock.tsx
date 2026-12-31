import { salaryDue } from '../core/engine';
import { AddSheet } from '../sheets';
import { useStore } from '../store';
import { Icon } from './icons';
import { Magnetic, Pills } from './kit';
import { go, openSheet, type Tab } from './shell';

export function Dock({ tab, inert }: { tab: Tab; inert?: boolean }) {
  const { s, now } = useStore();
  return (
    <div class="dock" inert={inert}>
      <Pills<Tab> nav label="Main" value={tab} onPick={go} options={[{ id: 'today', name: 'Today', dot: tab !== 'today' && salaryDue(s, now) }, { id: 'spending', name: 'Spending' }, { id: 'plan', name: 'Plan' }, { id: 'lent', name: 'Loans' }]} />
      <Magnetic label="Add entry" onClick={() => openSheet('New entry', <AddSheet />)}><Icon n="plus" size={28} /></Magnetic>
    </div>
  );
}
