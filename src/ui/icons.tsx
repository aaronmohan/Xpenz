const P: Record<string, string> = {
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  gear: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 4.5v5M9 14.5v5',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14ZM20 20l-4-4',
  sun: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM12 2.500v2M12 19.500v2M2.500 12h2M19.500 12h2M5.300 5.300l1.400 1.400M17.300 17.300l1.400 1.400M18.700 5.300l-1.400 1.400M6.700 17.300l-1.400 1.400',
  moon: 'M20 14.500A8.500 8.500 0 0 1 9.500 4 8.500 8.500 0 1 0 20 14.500Z',
  help: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM9.500 9.500a2.500 2.500 0 1 1 3.500 2.300c-.7.3-1 .8-1 1.700M12 16.800h.01',
  close: 'M6 6l12 12M18 6L6 18',
  left: 'M14.5 6l-6 6 6 6',
  right: 'M9.5 6l6 6-6 6',
  back: 'M20 6H9l-6 6 6 6h11zM12.5 9.5l5 5M17.5 9.5l-5 5',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  more: 'M5 12h.01M12 12h.01M19 12h.01',
  food: 'M7 3v18M4.5 3v5a2.5 2.5 0 0 0 5 0V3M17 21v-7M17 14c-2 0-3-2-3-5.500S15.500 3 17 3z',
  groceries: 'M5 9h14l-1.500 11h-11zM8.500 9L12 3l3.500 6',
  travel: 'M5 17V8a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3v9zM5 12h14M8 17v2.500M16 17v2.500',
  bills: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9.500 8h5M9.500 12h5',
  health: 'M9.500 4h5v5.500H20v5h-5.500V20h-5v-5.500H4v-5h5.500z',
  eatingout: 'M5 9h11v5a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5zM16 10.500h1.500a2.500 2.500 0 0 1 0 5H16M8.500 3v2.500M12.500 3v2.500',
  shopping: 'M5 8h14v12H5zM8.500 8a3.500 3.500 0 0 1 7 0',
  swipe: 'M4 12h16M7.500 8.500L4 12l3.500 3.500M16.500 8.500L20 12l-3.500 3.500',
  clothes: 'M9 4L4 7l2 4 2-1v10h8V10l2 1 2-4-5-3a3 3 0 0 1-6 0z',
  movies: 'M4 9.500h16V20H4zM4 9.500l15-5M8.500 9.500l2-3.300M13 9.500l2-4.800',
  fun: 'M4 7h16v3.500a1.700 1.700 0 0 0 0 3V17H4v-3.500a1.700 1.700 0 0 0 0-3zM14 7v10',
  gifts: 'M4 9h16v4H4zM5.500 13h13v7h-13zM12 9v11M12 9C9 9 7.500 8 7.500 6.500S10.500 4 12 9c1.500-5 4.500-4 4.500-2.500S15 9 12 9',
  other: 'M12 4v16M4 12h16M6.500 6.500l11 11M17.500 6.500l-11 11',
  in: 'M12 4v14M6 12.500l6 6 6-6',
  lent: 'M5 12h13M13 6.500l5.500 5.500-5.500 5.500',
  repaid: 'M19 12H6M11 6.500L5.500 12l5.500 5.500',
  move: 'M4 8.500h15M15.500 5L19 8.500 15.500 12M20 15.500H5M8.500 12L5 15.500 8.500 19',
};
/** `=P` draws the letter P, for categories people add themselves. */
export function Icon({ n, size = 22 }: { n: string; size?: number }) {
  if (n[0] === '=') return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="1.9" /><text x="12" y="16.200" text-anchor="middle" font-size="11.500" font-weight="700" fill="currentColor">{n.slice(1)}</text></svg>;
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width={n === 'more' ? 3 : 1.9} stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d={P[n] ?? P.other} />
    </svg>
  );
}
