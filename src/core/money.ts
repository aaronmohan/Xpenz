// All money is held as whole paise, so nothing is ever lost to floating point.
export type Paise = number;

const inr = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });
const inr2 = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function money(p: Paise): string {
  const abs = Math.abs(p);
  return `${p < 0 ? '−' : ''}₹${abs % 100 === 0 ? inr.format(abs / 100) : inr2.format(abs / 100)}`;
}
/** Whole rupees, for headline figures. Rounds down so the app never promises more than there is. */
export const rupees = (p: Paise): string => money(Math.floor(p / 100) * 100);

export function compact(p: Paise): string {
  const r = Math.abs(p) / 100;
  const s = p < 0 ? '−' : '';
  const t = (n: number) => String(Math.floor(n * 10) / 10);
  if (r >= 1e7) return `${s}₹${t(r / 1e7)}Cr`;
  if (r >= 1e5) return `${s}₹${t(r / 1e5)}L`;
  if (r >= 1e4) return `${s}₹${t(r / 1e3)}k`;
  return rupees(p);
}

/** "1,250.5" → 125050. Null when it isn't a plain positive amount. */
export function parseMoney(text: string): Paise | null {
  const s = text.replace(/[₹,\s]/g, '');
  if (!/^(\d{1,10})(\.\d{0,2})?$/.test(s)) return null;
  return Math.round(Number(s) * 100);
}

/**
 * Split a whole amount by weights with the largest-remainder method.
 * The parts always add back up to exactly `total`; no paisa appears or vanishes.
 */
export function splitExact(total: Paise, weights: number[]): Paise[] {
  const sum = weights.reduce((a, b) => a + b, 0);
  if (sum <= 0) return weights.map(() => 0);
  const sign = total < 0 ? -1 : 1;
  const abs = Math.abs(total);
  const raw = weights.map((w) => (abs * w) / sum);
  const out = raw.map(Math.floor);
  let rest = abs - out.reduce((a, b) => a + b, 0);
  const order = raw.map((r, i) => [r - Math.floor(r), i] as const).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  for (let k = 0; rest > 0; k = (k + 1) % order.length) {
    if (weights[order[k][1]] > 0) {
      out[order[k][1]]++;
      rest--;
    }
  }
  return out.map((v) => (v === 0 ? 0 : v * sign));
}
