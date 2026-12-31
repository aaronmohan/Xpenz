import { useState } from 'preact/hooks';
import { addCat, catInfo, catsOf, deleteCat, deletedCats, hasCat, restoreCat } from '../core/cats';
import type { Category } from '../core/model';
import { buzz } from '../native';
import { commit, getState, useStore } from '../store';
import { Pills } from '../ui/kit';
import { Icon } from '../ui/icons';
import { openSheet } from '../ui/shell';

export const openCategories = () => openSheet('Your categories', <Categories />);

/** Add, delete and bring back categories. `onAdd` hears about each one added. */
export function Categories({ onAdd }: { onAdd?: (c: Category) => void }) {
  const { s } = useStore();
  const [name, setName] = useState('');
  const [pot, setPot] = useState<Category['pot']>('needs');
  const kept = catsOf(s);
  const gone = deletedCats(s);
  const taken = hasCat(s, name);
  const add = () => {
    if (!name.trim() || taken) return;
    const had = new Set(kept.map((c) => c.id));
    buzz('press');
    commit(addCat(getState(), name, pot));
    setName('');
    onAdd?.(catsOf(getState()).find((c) => !had.has(c.id))!);
  };
  return (
    <>
      <form class="cat-new" onSubmit={(e) => { e.preventDefault(); add(); }}>
        <input class="note" placeholder="Add one, like Petrol" aria-label="New category" maxLength={20} enterkeyhint="done" value={name} onInput={(e) => setName(e.currentTarget.value)} />
        <Pills label="Need or want" value={pot} onPick={setPot} options={[{ id: 'needs', name: 'Need' }, { id: 'wants', name: 'Want' }]} />
        <button type="submit" class="primary" disabled={!name.trim() || taken}>{taken ? 'You already have this one' : 'Add category'}</button>
      </form>
      <ul class="cat-list">
        {kept.map((c) => (
          <li key={c.id}>
            <Icon n={catInfo(s, c.id).icon} size={20} />
            <span>{c.name}<small>{c.pot === 'needs' ? 'Need' : 'Want'}</small></span>
            <button type="button" class="icon" aria-label={`Delete ${c.name}`} disabled={kept.length < 2} onClick={() => { buzz('tick'); commit(deleteCat(getState(), c.id)); }}><Icon n="close" size={18} /></button>
          </li>
        ))}
      </ul>
      {gone.length > 0 && (
        <>
          <p class="field-label">Deleted. Tap to bring back.</p>
          <div class="cat-gone">{gone.map((c) => <button type="button" key={c.id} aria-label={`Bring back ${c.name}`} onClick={() => { buzz('tick'); commit(restoreCat(getState(), c.id)); }}><Icon n="plus" size={16} />{c.name}</button>)}</div>
        </>
      )}
      <p class="hint">Money you already spent keeps its category, even if you delete it here.</p>
    </>
  );
}
