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

async function shot(name, date, steps) {
  const p = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, locale: 'en-IN' });
  p.setDefaultTimeout(8000);
  await p.clock.install({ time: new Date(`${date}T10:00:00`) });
  await p.clock.resume();
  await p.addInitScript((v) => localStorage.getItem('CapacitorStorage.runway.v1') ?? localStorage.setItem('CapacitorStorage.runway.v1', v), JSON.stringify(seeded()));
  await p.goto('http://localhost:4211/');
  await p.waitForSelector('.hero');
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
await Promise.all([
  shot('today', day, async () => {}),
  shot('add', day, spend),
  shot('over', day, async (p) => { await spend(p); await btn(p, 'Add expense').click(); await p.waitForSelector('.sheet', { state: 'detached' }); }),
  shot('spending', day, (p) => btn(p, 'Spending', true).click()),
  shot('plan', day, (p) => btn(p, 'Plan', true).click()),
  shot('percentages', day, async (p) => { await btn(p, 'Change percentages').click(); await p.getByRole('radio', { name: 'Save hard' }).click(); }),
  shot('salary', '2027-01-01', (p) => btn(p, 'Yes, it’s here').click()),
  shot('lent', day, (p) => btn(p, 'Lent', true).click()),
]);
await browser.close();
await server.close();
process.exit(0);
