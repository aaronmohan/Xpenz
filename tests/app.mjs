// Drives the built app in Chrome at phone size. Run `npm run build` first.
import { chromium } from 'playwright-core';
import { preview } from 'vite';
import { mkdirSync, readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

mkdirSync('shots', { recursive: true });
const server = await preview({ preview: { port: 4199, strictPort: true }, logLevel: 'error' });
const URL = 'http://localhost:4199/';
const browser = await chromium.launch({ channel: 'chrome' });
const KEY = 'CapacitorStorage.runway.v1';
const R = (n) => n * 100;

async function open(date, { state, w = 390, h = 844, reduced } = {}) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, locale: 'en-IN', reducedMotion: reduced ? 'reduce' : 'no-preference', acceptDownloads: true });
  const page = await ctx.newPage();
  page.setDefaultTimeout(8000);
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && page.errors.push(m.text()));
  page.on('request', (r) => { if (!/^(http:\/\/localhost:4199|data:|blob:)/.test(r.url())) page.errors.push('outside request ' + r.url()); });
  await page.clock.install({ time: new Date(`${date}T10:00:00`) });
  await page.clock.resume();
  if (state) await page.addInitScript(([k, v]) => localStorage.getItem(k) ?? localStorage.setItem(k, v), [KEY, JSON.stringify(state)]);
  await page.goto(URL);
  await page.waitForSelector('main');
  page.saved = () => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), KEY);
  page.type_ = async (n) => { for (const c of String(n)) await page.locator('.keypad button', { hasText: c === '.' ? '.' : c }).filter({ hasText: new RegExp(`^${c === '.' ? '\\.' : c}$`) }).click(); };
  page.shot = (name) => page.screenshot({ path: `shots/${name}.png` });
  page.noOverflow = async (where) => assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `sideways scroll on ${where}`);
  return page;
}
const btn = (p, name, exact = false) => p.getByRole('button', { name, exact });
const hold = async (p, loc, ms) => { await loc.scrollIntoViewIfNeeded(); const b = await loc.boundingBox(); await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await p.mouse.down(); await p.waitForTimeout(ms); await p.mouse.up(); };
const settle = (p, ms = 700) => p.waitForTimeout(ms);
const sheetGone = (p) => p.waitForSelector('.sheet', { state: 'detached' });

export const seeded = () => {
  let n = 0;
  const tx = (kind, date, amount, delta, o = {}) => ({ id: 't' + ++n, kind, date, at: n, amount, delta, ...o });
  const ex = (d, amt, pot, cat, note) => tx('expense', `2026-12-${d}`, R(amt), { [pot]: -R(amt) }, { cat, note });
  return {
    v: 1, ready: true,
    settings: { income: R(50000), payday: 1, split: { needs: 50, wants: 20, savings: 20, emergency: 10 }, emergencyMonths: 6, remindDaily: false, remindSalary: false, remindHour: 21, haptics: true },
    cycles: [{ id: 'c1', start: '2026-12-01', end: '2027-01-01', salary: R(50000) }],
    goals: [{ id: 'g1', name: 'Goa trip', target: R(30000), by: '2027-05-01' }, { id: 'g2', name: 'New phone', target: R(18000), by: '2027-03-01' }, { id: 'g3', name: 'Headphones', target: R(4000), by: '2027-02-01' }],
    bills: [{ id: 'b1', name: 'Rent', amount: R(9000), day: 3, paidIn: ['c1'] }, { id: 'b2', name: 'Electricity', amount: R(1400), day: 23, paidIn: [] }],
    loans: [{ id: 'l1', person: 'Ravi', amount: R(3000), date: '2026-12-05', due: '2026-12-15', from: 'wants' }, { id: 'l2', person: 'Meera', amount: R(1200), date: '2026-12-12', from: 'savings' }],
    txs: [
      tx('opening', '2026-12-01', R(36000), { savings: R(4000), emergency: R(32000) }, { note: 'Already saved' }),
      tx('salary', '2026-12-01', R(50000), { needs: R(25000), wants: R(10000), savings: R(10000), emergency: R(5000) }, { carried: 0 }),
      tx('move', '2026-12-01', R(6000), { savings: -R(6000), 'goal:g1': R(6000) }, { note: 'Payday top-up' }),
      tx('move', '2026-12-01', R(4000), { savings: -R(4000), 'goal:g3': R(4000) }),
      tx('expense', '2026-12-03', R(9000), { needs: -R(9000) }, { cat: 'bills', note: 'Rent', billId: 'b1' }),
      ex('02', 640, 'needs', 'groceries', 'Weekly shop'), ex('04', 220, 'needs', 'travel'), ex('05', 480, 'wants', 'eatingout', 'Dosa with Asha'),
      tx('lend', '2026-12-05', R(3000), { wants: -R(3000), 'lent:l1': R(3000) }, { loanId: 'l1', note: 'Ravi' }),
      ex('06', 350, 'needs', 'food'), ex('07', 900, 'wants', 'shopping', 'T-shirt'), ex('09', 310, 'needs', 'travel'), ex('10', 760, 'needs', 'groceries'),
      tx('lend', '2026-12-12', R(1200), { savings: -R(1200), 'lent:l2': R(1200) }, { loanId: 'l2', note: 'Meera' }),
      ex('12', 1500, 'wants', 'fun', 'Concert'), ex('13', 180, 'needs', 'food'), ex('15', 430, 'needs', 'health', 'Pharmacy'), ex('16', 260, 'needs', 'food'), ex('18', 540, 'needs', 'groceries'), ex('19', 390, 'wants', 'eatingout'), ex('20', 210, 'needs', 'travel'),
      ex('21', 180, 'needs', 'food', 'Lunch'),
    ],
  };
};

const tests = {
  async 'new user: set up, spend within, overspend, reload'() {
    const p = await open('2026-12-21');
    await settle(p); await p.shot('01-welcome');
    assert.ok(await btn(p, 'Next').isDisabled());
    await p.type_(50000); await btn(p, 'Next').click();
    await settle(p); await p.shot('02-payday'); await btn(p, 'Next').click();
    await p.type_(7858); await settle(p); await p.shot('03-have'); await btn(p, 'Next').click();
    await settle(p); await p.shot('04-split');
    // 70% of 7858 over 11 days, in whole rupees
    assert.match(await p.locator('.result').innerText(), /₹500/);
    await btn(p, 'Start tracking').click();
    await settle(p, 900); await p.shot('05-today-fresh');
    assert.match(await p.locator('.hero').innerText(), /10 more days at ₹500 each/);

    await btn(p, 'Add entry').click(); await p.type_(180); await settle(p, 500);
    assert.match(await p.locator('.effect').innerText(), /Leaves ₹320 for today/);
    await btn(p, 'Add expense').click(); await p.waitForTimeout(250); await p.shot('06-progress'); await sheetGone(p);
    await btn(p, 'Add entry').click(); await p.type_(720); await settle(p, 500);
    assert.match(await p.locator('.effect').innerText(), /₹400 over today\. The next 10 days drop from ₹500 to ₹460/);
    await p.shot('07-add-over');
    await btn(p, 'Add expense').click(); await sheetGone(p); await settle(p, 900);
    assert.match(await p.locator('.hero').innerText(), /Over for today/);
    assert.match(await p.locator('.hero').innerText(), /now ₹460 each.*₹40 less/);
    await p.shot('08-today-over');
    await p.reload(); await p.waitForSelector('.hero.over');
    assert.equal((await p.saved()).txs.length, 3);

    // next morning the limit is the promised one
    await p.clock.setFixedTime(new Date('2026-12-22T09:00:00')); await p.reload(); await p.waitForSelector('.hero');
    await settle(p); assert.match(await p.locator('.hero-sub').innerText(), /₹0 spent of ₹460/);
    return p;
  },
  async 'delete with undo, edit, search'() {
    const p = await open('2026-12-21', { state: seeded() });
    await settle(p, 900); await p.shot('10-today');
    assert.ok((await p.locator('.nav .pill').boundingBox()).width > 40, 'pill sits behind the open tab');
    await p.screenshot({ path: 'shots/11-today-full.png', fullPage: true });
    await btn(p, /Lunch/).click(); await settle(p, 450); await p.shot('12-menu');
    { const m = await p.locator('.menu').boundingBox(), r = await p.locator('.row', { hasText: 'Lunch' }).boundingBox(); assert.ok(Math.abs(m.y - (r.y + r.height / 2)) < 30, 'menu opens at the tap'); }
    await p.getByRole('menuitem', { name: 'Delete' }).click();
    assert.equal(await btn(p, /Lunch/).count(), 0);
    await btn(p, 'Undo').click(); assert.equal(await btn(p, /Lunch/).count(), 1);
    await btn(p, /Lunch/).click(); await p.getByRole('menuitem', { name: 'Edit' }).click();
    await btn(p, 'Delete digit').click(); await btn(p, 'Save changes').click(); await sheetGone(p);
    assert.match(await btn(p, /Lunch/).innerText(), /₹18(\D|$)/);
    await btn(p, 'Spending').click(); await settle(p, 800); await p.shot('13-spending'); await p.noOverflow('spending');
    await p.locator('.month-bars').click({ position: { x: 5, y: 60 } }).catch(() => {});
    await settle(p, 400);
    await btn(p, 'Search', true).click(); await p.getByRole('searchbox').fill('dosa'); await settle(p, 500); await p.shot('14-search');
    assert.match(await p.locator('main').innerText(), /1 found/);
    return p;
  },
  async 'salary day: not yet, then hold to confirm'() {
    const p = await open('2027-01-01', { state: seeded() });
    await settle(p); await p.screenshot({ path: 'shots/20-salary-due.png', fullPage: true });
    await btn(p, 'Not yet').click(); await settle(p, 400); await p.shot('21-not-yet');
    await p.getByRole('menuitem', { name: 'Ask me in 3 days' }).click();
    assert.equal(await p.getByText('Has your salary arrived?').count(), 0);
    await p.clock.setFixedTime(new Date('2027-01-04T09:00:00')); await p.reload(); await p.waitForSelector('.ask');
    const before = (await p.saved()).txs.flatMap((t) => [t.delta.needs ?? 0, t.delta.wants ?? 0]).reduce((a, b) => a + b, 0);
    await p.clock.resume();
    await btn(p, 'Yes, it’s here').click(); await settle(p, 500); await p.shot('22-salary');
    await btn(p, /Electricity.*mark paid/).click();
    await btn(p.locator('.sheet'), 'Change percentages').click(); await settle(p, 300); await p.shot('24-salary-split'); await p.getByRole('radio', { name: 'Tight month' }).click(); await btn(p, 'Done').click();
    const h = btn(p, /Hold to add/);
    await hold(p, h, 300); assert.equal((await p.saved()).cycles.length, 1, 'a short press must not confirm');
    await hold(p, h, 1050); await settle(p, 600);
    const s = await p.saved();
    assert.equal(s.cycles.length, 2); assert.equal(s.cycles[1].end, '2027-02-01');
    const bal = {}; for (const t of s.txs) for (const k in t.delta) bal[k] = (bal[k] ?? 0) + t.delta[k];
    const pool = before - R(1400) + R(50000);
    assert.equal(bal.needs, pool * 0.75); assert.equal(bal.wants, pool * 0.1);
    await p.shot('23-after-salary');
    return p;
  },
  async 'plan: goals, bills, emergency, split'() {
    const p = await open('2026-12-21', { state: seeded() });
    await btn(p, 'Plan').click(); await settle(p, 1500); await p.shot('30-plan'); await p.screenshot({ path: 'shots/31-plan-full.png', fullPage: true }); await p.noOverflow('plan');
    await btn(p, 'Use it').click(); await p.type_(500); await settle(p, 400); await p.shot('32-emergency');
    await btn(p, 'Add expense').click(); await sheetGone(p);
    assert.match(await p.locator('section.emergency').innerText(), /₹36,500/);
    await btn(p, 'Add a goal').click(); await p.getByLabel('What are you saving for?').fill('Bike'); await p.getByLabel('How much does it cost?').fill('60000'); await settle(p, 300); await p.shot('33-goal');
    await btn(p, 'Create goal').click(); await sheetGone(p); assert.equal((await p.saved()).goals.length, 4);
    await btn(p, /Headphones/).click(); await p.getByRole('menuitem', { name: 'I bought it' }).click(); await settle(p, 300);
    assert.match(await btn(p, /Headphones/).innerText(), /Bought/);
    await btn(p, 'Add a bill').click(); await p.getByLabel('Which bill is it?').fill('Internet'); await p.getByLabel('How much each month?').fill('700'); await settle(p, 200);
    assert.match(await p.locator('.sheet .effect').innerText(), /daily limit drops/);
    await btn(p, 'Add bill').click(); await sheetGone(p);
    await btn(p, /is split/).click(); await p.getByRole('slider', { name: 'Wants percent' }).fill('40');
    await p.getByLabel('Type Needs percent').fill('35'); await btn(p, 'More for Savings').click(); await settle(p, 500); await p.shot('34-split');
    assert.match(await p.locator('.sheet .effect').innerText(), /daily limit (rises|drops)/);
    await btn(p, 'Save percentages').click(); await sheetGone(p);
    const x = (await p.saved()).settings.split; assert.equal(x.wants, 40, 'wants stays as set'); assert.equal(x.needs, 35, 'needs stays as typed'); assert.equal(x.needs + x.wants + x.savings + x.emergency, 100);
    return p;
  },
  async 'lending and settings'() {
    const p = await open('2026-12-21', { state: seeded() });
    await btn(p, 'Lent', true).click(); await settle(p, 700); await p.shot('40-lent'); await p.noOverflow('lent');
    await btn(p, /Ravi/).click(); await p.getByRole('menuitem', { name: 'They paid me' }).click(); await settle(p, 400); await p.shot('41-repay');
    await btn(p, 'Record payment').click(); await sheetGone(p); assert.match(await p.locator('main').innerText(), /Settled/);
    await btn(p, 'Record a loan').click(); await p.type_(500); await p.getByLabel('Person').fill('Kabir'); await settle(p, 300); await p.shot('42-lend');
    await btn(p, 'Record loan').click(); await sheetGone(p); assert.equal((await p.saved()).loans.length, 3);
    await btn(p, 'Today').click(); await btn(p, 'Settings').click(); await settle(p, 500); await p.screenshot({ path: 'shots/43-settings.png', fullPage: true }); await p.noOverflow('settings');
    await p.getByRole('switch', { name: 'Vibrate on tap' }).click(); assert.equal((await p.saved()).settings.haptics, false);
    const [dl] = await Promise.all([p.waitForEvent('download'), btn(p, 'Save a backup').click()]);
    const file = await dl.path();
    await hold(p, btn(p, 'Hold to erase everything'), 1050); await p.waitForSelector('.welcome'); assert.equal((await p.saved()).txs.length, 0);
    await p.locator('input[type=file]').setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{"v":1,"ready":true}') });
    assert.equal((await p.saved()).txs.length, 0, 'a broken backup is refused');
    await p.locator('input[type=file]').setInputFiles(file); await p.waitForSelector('.hero');
    assert.deepEqual(await p.saved(), JSON.parse(readFileSync(file, 'utf8')));
    return p;
  },
  async 'small phone, large sums, reduced motion'() {
    const s = seeded(); const wants = s.txs[1]; wants.amount = R(9000000); wants.delta.needs = R(8000000); s.goals[0].target = R(12500000);
    const p = await open('2026-12-21', { state: s, w: 320, h: 640, reduced: true });
    await p.waitForTimeout(300); await p.shot('50-small'); await p.noOverflow('small today');
    await btn(p, 'Add entry').click(); await p.type_(12345678); await p.waitForTimeout(200); await p.shot('51-small-add');
    await p.noOverflow('small add'); await p.keyboard.press('Escape'); await sheetGone(p);
    await btn(p, 'Change percentages').click(); await p.waitForTimeout(200); await p.shot('53-small-split'); assert.ok(await p.evaluate(() => { const b = document.querySelector('.sheet-body'); return b.scrollWidth <= b.clientWidth; }), 'split editor fits'); await p.keyboard.press('Escape'); await sheetGone(p);
    for (const t of ['Spending', 'Plan', 'Lent']) { await btn(p, t, true).click(); await p.waitForTimeout(150); await p.noOverflow('small ' + t); await p.shot('52-small-' + t); }
    return p;
  },
  async 'unreadable data is kept, not overwritten'() {
    const p = await open('2026-12-21', { state: { v: 1, ready: true, txs: 'broken' } });
    assert.ok(await p.locator('.welcome').count());
    assert.match(await p.evaluate(() => localStorage.getItem('CapacitorStorage.runway.v1.unreadable')), /broken/);
    return p;
  },
};

const only = process.argv[2];
const results = await Promise.all(Object.entries(tests).filter(([n]) => !only || n.includes(only)).map(async ([name, run]) => {
  try {
    const p = await Promise.race([run(), new Promise((_, no) => setTimeout(() => no(new Error('took over 45 s')), 45000))]);
    assert.deepEqual(p.errors, []);
    return [true, name];
  } catch (e) { return [false, `${name}\n   ${e.message.split('\n').slice(0, 14).join('\n   ')}`]; }
}));
for (const [ok, n] of results) console.log(ok ? 'PASS' : 'FAIL', n);
await browser.close(); await server.close();
process.exit(results.every(([ok]) => ok) ? 0 : 1);
