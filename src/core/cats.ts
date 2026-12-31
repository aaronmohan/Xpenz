import { CATEGORIES, uid, type Category, type State } from './model';

/** The categories offered for a new entry: their own first, then the built-in ones, without any they deleted. */
export const catsOf = (s: State): Category[] => {
  const { own = [], off = [] } = s.cats ?? {};
  return [...own, ...CATEGORIES].filter((c) => !off.includes(c.id));
};
/** Deleted ones that can be brought back. */
export const deletedCats = (s: State): Category[] => {
  const { own = [], off = [] } = s.cats ?? {};
  return [...own, ...CATEGORIES].filter((c) => off.includes(c.id));
};

/** Name and icon for any entry, including entries in a category deleted since. Their own show their first letter. */
export function catInfo(s: State, id?: string): { name: string; icon: string } {
  if (id === 'loan') return { name: 'Loan payments', icon: 'lent' };
  const own = s.cats?.own.find((c) => c.id === id);
  if (own) return { name: own.name, icon: `=${[...own.name][0].toUpperCase()}` };
  const c = CATEGORIES.find((x) => x.id === id);
  return { name: c?.name ?? 'Other', icon: c?.id ?? 'other' };
}

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
export const hasCat = (s: State, name: string) => catsOf(s).some((c) => same(c.name, name));

export function restoreCat(s: State, id: string): State {
  return { ...s, cats: { own: s.cats?.own ?? [], off: (s.cats?.off ?? []).filter((x) => x !== id) } };
}

/** Typing the name of a deleted category brings that one back, so its old entries stay together. */
export function addCat(s: State, name: string, pot: Category['pot']): State {
  const clean = name.trim().replace(/\s+/g, ' ');
  if (!clean || hasCat(s, clean)) return s;
  const old = deletedCats(s).find((c) => same(c.name, clean));
  if (old) return restoreCat(s, old.id);
  return { ...s, cats: { own: [{ id: `own-${uid()}`, name: clean, pot }, ...(s.cats?.own ?? [])], off: s.cats?.off ?? [] } };
}

/** Entries keep their category. One is always left to choose. */
export function deleteCat(s: State, id: string): State {
  if (catsOf(s).length < 2) return s;
  const { own = [], off = [] } = s.cats ?? {};
  // Their own one that was never used leaves nothing behind.
  if (own.some((c) => c.id === id) && !s.txs.some((t) => t.cat === id)) return { ...s, cats: { own: own.filter((c) => c.id !== id), off } };
  return { ...s, cats: { own, off: [...off.filter((x) => x !== id), id] } };
}
