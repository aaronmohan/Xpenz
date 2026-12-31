// Takes the README screenshots from the built app: node tools/demo.mjs
import { chromium } from 'playwright-core';
import { preview } from 'vite';
import { mkdirSync } from 'node:fs';
import { seeded } from '../tests/seed.mjs';

mkdirSync('docs', { recursive: true });
const server = await preview({ preview: { port: 4211, strictPort: true }, logLevel: 'error' });
const browser = await chromium.launch({ channel: 'chrome' });
const btn = (p, name, exact = false) => p.getByRole('button', { name, exact });
const type = async (p, n) => { for (const c of String(n)) await p.locator('.keypad').getByRole('button', { name: c, exact: true }).click(); };

// The shared test data, plus a two-month bill, a part payment and a loan paid monthly.
const demo = (theme) => {
  const s = seeded();
  s.settings.theme = theme;
  s.bills = [{ id: 'b1', name: 'Rent', amount: 900000, day: 3, every: 1, next: '2027-01-03' }, { id: 'b2', name: 'Electricity', amount: 140000, day: 23, every: 2, next: '2026-12-23' }];
  s.loans.push({ id: 'l3', dir: 'owed', person: 'City Bank', amount: 1200000, date: '2026-11-28', due: '2026-12-28', dueDay: 28, monthly: 200000, from: 'wants', received: false });
  s.cats = { own: [{ id: 'own-1', name: 'Petrol', pot: 'needs' }], off: [] };
  s.txs.push({ id: 'c3', kind: 'expense', date: '2026-12-17', at: 87, amount: 60000, delta: { needs: -60000 }, cat: 'own-1', note: '' });
  s.txs.push({ id: 'c1', kind: 'expense', date: '2026-12-13', at: 88, amount: 149900, delta: { wants: -149900 }, cat: 'clothes', note: '' }, { id: 'c2', kind: 'expense', date: '2026-12-20', at: 89, amount: 48000, delta: { wants: -48000 }, cat: 'movies', note: '' });
  s.txs.push({ id: 'p1', kind: 'repay', date: '2026-12-18', at: 90, amount: 100000, delta: { 'lent:l1': -100000, wants: 100000 }, loanId: 'l1', note: 'Ravi' }, { id: 'p2', kind: 'borrow', date: '2026-11-28', at: 91, amount: 1200000, delta: { 'owed:l3': -1200000 }, loanId: 'l3', note: 'City Bank' });
  return s;
};

async function shot(name, date, steps, theme = 'dark', state = demo(theme)) {
  const p = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, locale: 'en-IN' });
  p.setDefaultTimeout(8000);
  await p.clock.install({ time: new Date(date.includes('T') ? `${date}:00:00` : `${date}T10:00:00`) });
  await p.clock.resume();
  await p.addInitScript((v) => v === 'null' || (localStorage.getItem('CapacitorStorage.runway.v1') ?? localStorage.setItem('CapacitorStorage.runway.v1', v)), JSON.stringify(state));
  await p.goto('http://localhost:4211/');
  await p.waitForSelector(state ? '.hero' : '.intro');
  await steps(p);
  await p.waitForTimeout(1600);
  const raw = (await p.screenshot()).toString('base64');
  // Round the corners like a phone screen, on a transparent background.
  const f = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1.5 });
  await f.setContent(`<body style="margin:0;background:none"><img style="display:block;width:390px;border-radius:34px" src="data:image/png;base64,${raw}">`);
  await f.screenshot({ path: `docs/${name}.png`, omitBackground: true });
}

const day = '2026-12-21';
const spend = async (p) => { await btn(p, 'Add entry').click(); await type(p, 1900); };
const shots = [
  () => shot('today', day, async () => {}),
  () => shot('add', day, spend),
  () => shot('over', day, async (p) => { await spend(p); await btn(p, 'Add expense').click(); await p.waitForSelector('.sheet', { state: 'detached' }); }),
  () => shot('spending', day, (p) => btn(p, 'Spending', true).click()),
  () => shot('plan', day, (p) => btn(p, 'Plan', true).click()),
  () => shot('split', day, async (p) => { await btn(p, 'Plan', true).click(); await p.locator('.splitcard').click(); await p.getByRole('radio', { name: 'By amount' }).click(); await p.getByLabel('Type Savings amount').fill('2000'); await p.getByLabel('Type Savings amount').blur(); }),
  () => shot('report', `${day}T22`, async (p) => { await btn(p, 'Spending', true).click(); await p.locator('.report').evaluate((e) => window.scrollTo(0, e.offsetTop - 150)); }),
  () => shot('loans', day, (p) => btn(p, 'Loans', true).click()),
  () => shot('graph', day, async (p) => { await btn(p, 'Spending', true).click(); await p.locator('.graph').evaluate((e) => window.scrollTo(0, e.offsetTop - 60)); }),
  () => shot('bill', day, async (p) => { await btn(p, 'Plan', true).click(); await btn(p, /Electricity/).click(); await p.getByRole('menuitem', { name: 'Edit' }).click(); }),
  () => shot('light', day, async () => {}, 'light'),
  () => shot('help', day, async (p) => { await btn(p, 'Spending', true).click(); await btn(p, 'How Spending works').click(); await p.waitForTimeout(3400); }),
];
// A few at a time, so slower computers keep up.
for (let i = 0; i < shots.length; i += 4) await Promise.all(shots.slice(i, i + 4).map((f) => f()));
await browser.close();
await server.close();
process.exit(0);
