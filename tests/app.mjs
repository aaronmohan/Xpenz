// Drives the built app in Chrome at phone size. Run `npm run build` first.
import { chromium } from 'playwright-core';
import { preview } from 'vite';
import { mkdirSync, readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { seeded } from './seed.mjs';

mkdirSync('shots', { recursive: true });
const server = await preview({ preview: { port: 4199, strictPort: true }, logLevel: 'error' });
const URL = 'http://localhost:4199/';
const browser = await chromium.launch({ channel: 'chrome' });
const KEY = 'CapacitorStorage.runway.v1';
const R = (n) => n * 100;

async function open(date, { hour = 10, state, w = 390, h = 844, reduced } = {}) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, locale: 'en-IN', reducedMotion: reduced ? 'reduce' : 'no-preference', acceptDownloads: true });
  const page = await ctx.newPage();
  page.setDefaultTimeout(8000);
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && page.errors.push(m.text()));
  page.on('request', (r) => { if (!/^(http:\/\/localhost:4199|data:|blob:)/.test(r.url())) page.errors.push('outside request ' + r.url()); });
  await page.clock.install({ time: new Date(`${date}T${hour}:00:00`) });
  await page.clock.resume();
  if (state) await page.addInitScript(([k, v]) => localStorage.getItem(k) ?? localStorage.setItem(k, v), [KEY, JSON.stringify(state)]);
  await page.goto(URL);
  await page.waitForSelector(state?.ready && state.cycles ? 'main' : '.intro');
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

const tests = {
  async 'new user: set up, spend within, overspend, reload'() {
    const p = await open('2026-12-21');
    await settle(p); await p.shot('00-intro'); await btn(p, 'Set up my money').click(); await settle(p); await p.shot('01-welcome');
    assert.ok(await btn(p, 'Skip').isEnabled()); await p.getByLabel('Your name').fill('Aaron'); await settle(p, 200); await p.shot('01-name'); await p.keyboard.press('Enter');
    await p.getByText('Hi Aaron, what’s your monthly salary?').waitFor();
    assert.ok(await btn(p, 'Next').isDisabled());
    await p.type_(50000); await btn(p, 'Next').click();
    await settle(p); await p.shot('02-payday'); await btn(p, 'Next').click();
    await p.type_(7858); await settle(p); await p.shot('03-have'); await btn(p, 'Next').click();
    await settle(p); await p.shot('04-split');
    // 70% of 7858 over 11 days, in whole rupees
    assert.match(await p.locator('.result').innerText(), /₹500/);
    await btn(p, 'Start tracking').click();
    await settle(p, 900); await p.shot('05-today-fresh'); assert.equal(await p.locator('.hero h1').innerText(), 'Good morning, Aaron');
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
  async 'set up by amount, day report at 10 pm'() {
    const p = await open('2026-12-01', { hour: 21 });
    await btn(p, 'Set up my money').click(); await btn(p, 'Skip').click();
    await p.type_(50000); await btn(p, 'Next').click(); await btn(p, 'Next').click();
    await btn(p, /My full salary/).click(); await btn(p, 'Next').click();
    await p.getByRole('radio', { name: 'By amount' }).click(); await settle(p, 400); await p.shot('70-amounts');
    assert.equal(await p.getByLabel('Type Savings amount').inputValue(), '10,000', 'starts from the percentages');
    await p.getByLabel('Type Savings amount').fill('60000'); assert.match(await p.locator('.splits').innerText(), /₹25,000 more than the ₹50,000/); assert.ok(await btn(p, 'Start tracking').isDisabled());
    await p.getByLabel('Type Savings amount').fill('2000'); await p.getByRole('slider', { name: 'Wants amount' }).fill('500000'); await p.getByLabel('Type Emergency amount').fill('1500'); await p.getByLabel('Type Emergency amount').blur(); await settle(p, 300); await p.shot('71-amounts-set');
    assert.match(await p.getByRole('group', { name: 'Needs' }).innerText(), /₹41,500/);
    await btn(p, 'Start tracking').click(); await settle(p, 500);
    assert.deepEqual((await p.saved()).txs[0].delta, { needs: R(41500), wants: R(5000), savings: R(2000), emergency: R(1500) });
    assert.equal(await p.locator('.hero h1').innerText(), 'Good evening', 'no name given, none used');
    await btn(p, 'Spending', true).click(); assert.match(await p.locator('main').innerText(), /first one comes today at 10 pm/);
    await btn(p, 'Add entry').click(); await p.type_(600); await btn(p, 'Add expense').click(); await sheetGone(p);
    await p.clock.setFixedTime(new Date('2026-12-02T22:01:00')); await p.reload(); await p.waitForSelector('.hero');
    await btn(p, 'Add entry').click(); await p.type_(450); await btn(p, 'Add expense').click(); await sheetGone(p);
    await btn(p, 'Spending', true).click(); await settle(p, 800); await p.shot('72-report');
    const report = p.locator('.report'); assert.match(await report.innerText(), /Today’s report[\s\S]*25% less than yesterday[\s\S]*₹450[\s\S]*₹600[\s\S]*No change/);
    await p.clock.setFixedTime(new Date('2026-12-03T08:00:00')); await p.reload(); await p.waitForSelector('.hero'); await btn(p, 'Spending', true).click(); await settle(p, 500); await p.shot('73-report-morning');
    assert.match(await report.innerText(), /Yesterday’s report[\s\S]*25% less than the day before[\s\S]*comes at 10 pm/);
    // salary day keeps the exact amounts
    await btn(p, 'Plan', true).click(); assert.match(await btn(p, /is split/).innerText(), /Savings ₹2,000/);
    await p.clock.setFixedTime(new Date('2027-01-01T09:00:00')); await p.reload(); await p.waitForSelector('.ask'); await p.clock.resume();
    await btn(p, 'Yes, it’s here').click(); await settle(p, 400); await p.shot('74-salary-amounts');
    await hold(p, btn(p, /Hold to add/), 1050); await settle(p, 500);
    { const t = (await p.saved()).txs.find((x) => x.kind === 'salary'); assert.deepEqual([t.delta.savings, t.delta.emergency], [R(2000), R(1500)]); }
    return p;
  },
  async 'name asked once after updating, greeting follows the clock'() {
    const s = seeded(); delete s.settings.name;
    const p = await open('2026-12-21', { state: s, hour: 13 });
    assert.equal(await p.locator('.hero h1').innerText(), 'Good afternoon'); await settle(p, 500); await p.shot('75-ask-name');
    await p.getByLabel('Your name, for the greeting').fill('  Aaron '); await btn(p, 'Save', true).click();
    assert.equal(await p.locator('.hero h1').innerText(), 'Good afternoon, Aaron'); assert.equal(await p.getByText('What should we call you?').count(), 0);
    await btn(p, 'Settings').click(); await btn(p, /Your name/).click(); await p.getByLabel('What should we call you?').fill('Christopher Montgomery'); await btn(p, 'Save name').click(); await sheetGone(p); await p.noOverflow('settings with a long name');
    await btn(p, 'Back', true).click(); await settle(p, 400); await p.shot('76-long-name'); await p.noOverflow('today with a long name');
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
    await btn(p.locator('.sheet'), 'Change split').click(); await settle(p, 300); await p.shot('24-salary-split'); await p.getByRole('radio', { name: 'Tight month' }).click(); await btn(p, 'Done').click();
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
    await btn(p, 'Add a bill').click(); await p.getByLabel('Which bill is it?').fill('Internet'); await p.getByLabel('How much is it each time?').fill('700'); await p.getByLabel('When is it due next?').fill('2026-12-28'); await settle(p, 200);
    assert.match(await p.locator('.sheet .effect').innerText(), /daily limit drops/);
    await btn(p, 'Add bill').click(); await sheetGone(p);
    assert.equal((await p.saved()).bills.at(-1).every, 1, 'monthly unless told otherwise');
    // the 2-month electricity bill: once paid, it comes back in two months
    await btn(p, /Electricity/).click(); await settle(p, 400); await p.shot('35-bill-menu'); await p.getByRole('menuitem', { name: 'Edit' }).click(); await p.getByRole('radio', { name: 'Every 2 months' }).click(); await settle(p, 300); await p.shot('36-bill-2-months');
    await btn(p, 'Save changes').click(); await sheetGone(p);
    assert.match(await btn(p, /Electricity/).innerText(), /every 2 months/);
    await btn(p, 'Today', true).click(); await btn(p.locator('.row', { hasText: 'Electricity' }), 'Mark paid').click();
    assert.equal((await p.saved()).bills.find((b) => b.name === 'Electricity').next, '2027-02-23');
    await btn(p, 'Undo').click(); assert.equal((await p.saved()).bills.find((b) => b.name === 'Electricity').next, '2026-12-23');
    await btn(p, 'Plan', true).click();
    await btn(p, /is split/).click(); await p.getByRole('slider', { name: 'Wants percent' }).fill('40');
    await p.getByLabel('Type Needs percent').fill('35'); await btn(p, 'More for Savings').click(); await settle(p, 500); await p.shot('34-split');
    assert.match(await p.locator('.sheet .effect').innerText(), /daily limit (rises|drops)/);
    await btn(p, 'Save split').click(); await sheetGone(p);
    const x = (await p.saved()).settings.split; assert.equal(x.wants, 40, 'wants stays as set'); assert.equal(x.needs, 35, 'needs stays as typed'); assert.equal(x.needs + x.wants + x.savings + x.emergency, 100);
    return p;
  },
  async 'loans both ways, settings, backup'() {
    const p = await open('2026-12-21', { state: seeded() });
    await btn(p, 'Loans', true).click(); await settle(p, 700); await p.shot('40-loans'); await p.noOverflow('loans');
    const left = (s, id) => Math.abs(s.txs.reduce((n, x) => n + (x.delta[id] ?? 0), 0));
    // part of it, by the slider, then the rest
    const ravi = p.locator('.ticket', { hasText: 'Ravi' });
    await btn(ravi, 'They paid').click(); await p.getByRole('slider').fill('1000'); await settle(p, 400); await p.shot('41-money-back');
    assert.match(await p.locator('.slip-foot').innerText(), /₹2,000 still to come/);
    await btn(p, 'Record payment').click(); await sheetGone(p);
    assert.equal(left(await p.saved(), 'lent:l1'), R(2000)); assert.match(await ravi.innerText(), /₹1,000 of ₹3,000 paid/);
    await btn(ravi, 'They paid').click(); await btn(p, 'All of it').click(); await btn(p, 'Record payment').click(); await sheetGone(p);
    assert.match(await p.locator('main').innerText(), /Settled/);
    // lend, due in a week
    await btn(p, 'Lend money').click(); assert.ok(await btn(p, 'Enter the amount').isDisabled());
    await btn(p, '+500', true).click(); assert.ok(await btn(p, 'Add a name').isDisabled());
    await p.getByLabel('Person').fill('Kabir'); await p.getByRole('radio', { name: 'In a week' }).click(); await settle(p, 300); await p.shot('42-lend');
    await btn(p, 'Record loan').click(); await sheetGone(p);
    { const l = (await p.saved()).loans.at(-1); assert.deepEqual([l.dir, l.amount, l.due], ['lent', R(500), '2026-12-28']); }
    // a loan I pay back every month: it shows on Today, and paying moves the due date on
    await p.getByRole('radio', { name: 'I owe', exact: true }).click(); await btn(p, 'Add a loan I owe').click();
    await p.getByLabel('Person').fill('City Bank'); await p.getByLabel('Loan amount').fill('12000'); await p.getByRole('radio', { name: 'Already spent' }).click();
    await p.getByRole('radio', { name: 'Every month' }).click(); await p.getByLabel('Monthly payment').fill('2000'); await p.getByRole('radio', { name: 'In a week' }).click(); await settle(p, 300); await p.shot('44-owe');
    assert.match(await p.locator('.sheet .effect').innerText(), /daily limit drops/);
    await btn(p, 'Record what I owe').click(); await sheetGone(p); await settle(p, 400); await p.shot('45-i-owe');
    await btn(p, 'Today', true).click(); const due = p.locator('.row', { hasText: 'City Bank' }).filter({ hasText: 'Due' }); assert.match(await due.innerText(), /28 Dec, ₹2,000/);
    const limit = await p.locator('.hero-sub').innerText();
    await btn(due, 'Pay').click(); await settle(p, 400); await p.shot('46-pay'); await btn(p, 'Record payment').click(); await sheetGone(p);
    { const s = await p.saved(); const l = s.loans.at(-1); assert.equal(left(s, 'owed:' + l.id), R(10000)); assert.equal(l.due, '2027-01-28'); }
    assert.equal(await due.count(), 0); assert.equal(await p.locator('.hero-sub').innerText(), limit, 'money held back for the payment pays it, so the limit stays');
    await btn(p, 'Loans', true).click(); await p.getByRole('radio', { name: 'I owe', exact: true }).click(); await btn(p, /City Bank/).first().click(); await settle(p, 400); await p.shot('47-loan-details');
    await btn(p, 'Change due date').click(); await p.getByRole('radio', { name: 'On payday' }).click(); await btn(p, 'Save date').click(); await sheetGone(p);
    assert.equal((await p.saved()).loans.at(-1).due, '2027-01-01');
    await btn(p, 'Today').click(); await btn(p, 'Settings').click(); await settle(p, 500); await p.screenshot({ path: 'shots/43-settings.png', fullPage: true }); await p.noOverflow('settings');
    // reminders: every 6 hours unless changed
    assert.match(await p.locator('.times').innerText(), /at 9 am, 3 pm and 9 pm/);
    await p.getByLabel('How often').selectOption('4'); await p.getByLabel('Starting at').selectOption('7'); await p.getByLabel('Quiet until').selectOption('7');
    assert.match(await p.locator('.times').innerText(), /at 7 am, 11 am, 3 pm and 7 pm/);
    await p.getByRole('switch', { name: 'Quiet at night' }).click(); assert.match(await p.locator('.times').innerText(), /at 3 am, 7 am, 11 am, 3 pm, 7 pm and 11 pm/);
    { const g = (await p.saved()).settings; assert.deepEqual([g.remindOn, g.remindEvery, g.remindFrom, g.quiet], [true, 4, 7, false]); }
    await p.getByRole('switch', { name: 'Reminders', exact: true }).click(); assert.equal(await p.getByLabel('How often').count(), 0); assert.equal((await p.saved()).settings.remindOn, false);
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
    await btn(p, 'Plan', true).click(); await btn(p, /is split/).click(); await p.waitForTimeout(200); await p.shot('53-small-split'); assert.ok(await p.evaluate(() => { const b = document.querySelector('.sheet-body'); return b.scrollWidth <= b.clientWidth; }), 'split editor fits'); await p.getByRole('radio', { name: 'By amount' }).click(); await p.waitForTimeout(200); await p.shot('56-small-amounts'); assert.ok(await p.evaluate(() => { const b = document.querySelector('.sheet-body'); return b.scrollWidth <= b.clientWidth; }), 'amount editor fits'); await p.keyboard.press('Escape'); await sheetGone(p);
    for (const t of ['Spending', 'Plan', 'Loans']) { await btn(p, t, true).click(); await p.waitForTimeout(150); await p.noOverflow('small ' + t); await p.shot('52-small-' + t); }
    await btn(p, 'Lend money').click(); await p.getByLabel('Person').fill('A very long name indeed, of a bank'); await p.getByLabel('Loan amount').fill('12345678'); await p.waitForTimeout(200); await p.shot('54-small-slip');
    assert.ok(await p.evaluate(() => { const b = document.querySelector('.sheet-body'); return b.scrollWidth <= b.clientWidth; }), 'loan slip fits');
    assert.deepEqual(await p.evaluate(() => [...document.querySelectorAll('.sheet .pills button, .bumps button')].filter((b) => b.scrollWidth > b.clientWidth || b.getBoundingClientRect().right > b.parentElement.getBoundingClientRect().right).map((b) => b.textContent)), [], 'slip labels fit'); await p.keyboard.press('Escape'); await sheetGone(p);
    await btn(p, 'Loans', true).click(); for (const t of ['Today', 'Spending', 'Plan', 'Loans']) {
      await btn(p, t, true).click(); await btn(p, `How ${t} works`).click(); await p.waitForTimeout(150); await p.shot('55-small-help-' + t);
      assert.ok(await p.locator('.demo-ring').isVisible()); assert.equal(await btn(p, 'Next', true).count(), 1, 'no movement with reduced motion');
      assert.ok(await p.evaluate(() => { const b = document.querySelector('.sheet-body'); return b.scrollWidth <= b.clientWidth; }), 'help fits'); await p.keyboard.press('Escape'); await sheetGone(p);
    }
    return p;
  },
  async 'swipe between pages'() {
    const p = await open('2026-12-21', { state: seeded() });
    const cdp = await p.context().newCDPSession(p);
    const swipe = async (from, to, { y = 600, dy = 0, steps = 8, hold = 0, shot } = {}) => {
      const at = (x, yy) => [{ x, y: yy, id: 1 }];
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(from, y) });
      for (let i = 1; i <= steps; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: at(from + ((to - from) * i) / steps, y + (dy * i) / steps) }); await p.waitForTimeout(16); }
      if (shot) await p.shot(shot);
      if (hold) await p.waitForTimeout(hold);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await settle(p, 450);
    };
    const on = () => p.locator('.nav [data-on]').innerText();
    await settle(p); await swipe(330, 60, { shot: '80-swiping' }); assert.equal(await on(), 'Spending'); assert.match(await p.locator('main').innerText(), /Spent this month/);
    await swipe(330, 60); assert.equal(await on(), 'Plan'); await swipe(330, 60, { y: 720 }); assert.equal(await on(), 'Loans');
    await swipe(330, 60); assert.equal(await on(), 'Loans', 'nothing after the last page');
    await swipe(60, 330, { y: 720 }); assert.equal(await on(), 'Plan');
    await swipe(330, 280, { hold: 200 }); assert.equal(await on(), 'Plan', 'a short slow drag springs back');
    assert.equal(await p.evaluate(() => document.querySelector('.screen').style.transform), ''); assert.equal(await p.locator('.beside').count(), 0);
    { const g = await p.locator('.goal').first().boundingBox(); await swipe(330, 60, { y: g.y + 60 }); assert.equal(await on(), 'Plan', 'the goals row scrolls instead'); assert.ok(await p.evaluate(() => document.querySelector('.tilt').scrollLeft > 50)); }
    await p.evaluate(() => scrollTo(0, 0)); await swipe(200, 190, { y: 700, dy: -300 }); assert.equal(await on(), 'Plan'); assert.ok(await p.evaluate(() => scrollY > 100), 'up and down still scrolls');
    await swipe(60, 330, { y: 720 }); assert.equal(await on(), 'Spending'); assert.equal(await p.evaluate(() => scrollY), 0, 'a new page opens at its top');
    await swipe(60, 330); assert.equal(await on(), 'Today'); assert.equal(await p.locator('.menu').count(), 0, 'a swipe never taps'); await p.noOverflow('after swiping');
    return p;
  },
  async 'money left, new categories, month graph, help'() {
    const p = await open('2026-12-31', { state: seeded(), hour: 21 });
    const tile = p.locator('.tiles button', { hasText: 'Wants' }); assert.match(await tile.innerText(), /₹3,730[\s\S]*of ₹10,000 left/);
    await btn(p, 'Add entry').click(); await p.type_(500); await p.getByRole('radio', { name: 'Clothes' }).click(); await btn(p, 'Add expense').click(); await sheetGone(p);
    await btn(p, 'Add entry').click(); await p.type_(230); await p.getByRole('radio', { name: 'Movies' }).click(); await btn(p, 'Add expense').click(); await sheetGone(p); await settle(p, 700); await p.shot('81-today');
    assert.match(await tile.innerText(), /₹3,000[\s\S]*of ₹10,000 left/);
    await btn(p, 'Spending', true).click(); await settle(p); await p.screenshot({ path: 'shots/82-spending-full.png', fullPage: true });
    assert.match(await p.locator('.quota').innerText(), /₹3,000 \/ ₹10,000[\s\S]*₹7,000 used/); assert.match(await p.locator('.graph').innerText(), /December so far[\s\S]*Clothes[\s\S]*₹500/);
    await p.clock.setFixedTime(new Date('2026-12-31T22:05:00')); await p.reload(); await p.waitForSelector('.hero'); await btn(p, 'Spending', true).click(); await settle(p);
    assert.match(await p.locator('.graph').innerText(), /December report/); assert.match(await p.locator('.report').innerText(), /Clothes\s*₹500\s*Movies\s*₹230/); await p.locator('.graph').scrollIntoViewIfNeeded(); await p.shot('83-month-report');
    await p.clock.resume();
    await btn(p, 'How Spending works').click(); const said = p.locator('.demo-text'); await settle(p, 1500); await p.shot('84-help-spending'); const first = await said.innerText();
    await p.waitForFunction((t) => document.querySelector('.demo-text').textContent !== t, first); await settle(p, 1300); await p.shot('85-help-spending-2');
    await btn(p, 'Pause').click(); const now = await said.innerText(); await settle(p, 3600); assert.equal(await said.innerText(), now, 'pausing stops it'); await btn(p, 'Play', true).click();
    await btn(p, 'Play again').waitFor({ timeout: 12000 }); await p.keyboard.press('Escape'); await sheetGone(p);
    await btn(p, 'Today', true).click(); await btn(p, 'How Today works').click(); await settle(p, 1500); await p.shot('86-help-today');
    return p;
  },
  async 'own categories: add, delete, bring back'() {
    const p = await open('2026-12-21', { state: seeded() });
    const kept = () => p.locator('.cat-list li span').allInnerTexts();
    await btn(p, 'Add entry').click(); await p.type_(300); await btn(p, 'Add or delete').click(); await settle(p, 400); await p.shot('90-cats');
    assert.ok(await btn(p, 'Add category').isDisabled());
    await p.getByLabel('New category').fill('food'); assert.ok(await btn(p, 'You already have this one').isDisabled());
    await p.getByLabel('New category').fill('Petrol'); await btn(p, 'Add category').click();
    assert.ok(await p.getByRole('radio', { name: 'Petrol' }).isChecked(), 'the new one is picked'); assert.match(await p.locator('.amount').innerText(), /300/, 'the amount is kept'); await settle(p, 300); await p.shot('91-petrol');
    await btn(p, 'Add expense').click(); await sheetGone(p);
    await btn(p, 'Spending', true).click(); assert.match(await p.locator('.graph').innerText(), /Petrol\s*₹300/); assert.doesNotMatch(await p.locator('.graph').innerText(), /Gifts|Movies/, 'only where money was spent');
    await p.locator('.graph').evaluate((e) => window.scrollTo(0, e.offsetTop - 60)); await settle(p); await p.shot('92-graph-petrol');
    await btn(p, 'Edit categories').click(); await btn(p, 'Delete Gifts').click(); await btn(p, 'Delete Groceries').click(); await btn(p, 'Delete Food').click();
    assert.ok(!(await kept()).some((t) => /Gifts|Groceries|Food/.test(t))); await p.locator('.cat-gone').scrollIntoViewIfNeeded(); await settle(p, 400); await p.shot('93-cats-deleted');
    await btn(p, 'Bring back Food').click(); assert.ok((await kept()).some((t) => /Food/.test(t)));
    await p.keyboard.press('Escape'); await sheetGone(p); assert.match(await p.locator('.graph').innerText(), /Groceries\s*₹1,940/, 'past spending stays');
    await p.reload(); await p.waitForSelector('.hero'); await btn(p, 'Add entry').click();
    const chips = await p.locator('.chips').first().innerText(); assert.match(chips, /Petrol/); assert.doesNotMatch(chips, /Gifts|Groceries/);
    return p;
  },
  async 'light and dark mode'() {
    const p = await open('2026-12-21', { state: seeded() });
    const bg = () => p.evaluate(() => getComputedStyle(document.documentElement).backgroundColor);
    assert.equal(await bg(), 'rgb(3, 4, 7)');
    await btn(p, 'Switch to light mode').click(); await settle(p, 700); assert.equal(await bg(), 'rgb(245, 247, 251)'); await p.screenshot({ path: 'shots/60-light-today.png', fullPage: true });
    await p.reload(); await p.waitForSelector('main'); assert.equal(await bg(), 'rgb(245, 247, 251)', 'light mode is remembered');
    // Every piece of text must stand out from what is behind it.
    const faint = () => p.evaluate(() => {
      const lum = ([r, g, b]) => { const f = (v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
      const rgb = (c) => { const m = c.match(/[\d.]+/g).map(Number); return [...m.slice(0, 3), m[3] ?? 1]; };
      const over = (a, b) => [0, 1, 2].map((i) => a[i] * a[3] + b[i] * (1 - a[3]));
      const out = [];
      const root = document.querySelector('.sheet') ?? document.body;
      for (const el of root.querySelectorAll('*')) {
        if (![...el.childNodes].some((n) => n.nodeType === 3 && n.data.trim()) || el.closest('.hero, .goal, :disabled, .pills, .heart, .phone') || !el.checkVisibility({ opacityProperty: true })) continue;
        const layers = []; for (let x = el; x; x = x.parentElement) { const c = rgb(getComputedStyle(x).backgroundColor); if (c[3]) layers.push(c); if (c[3] === 1) break; }
        const back = layers.reverse().reduce((b, a) => over(a, b), [255, 255, 255]);
        const l1 = lum(over(rgb(getComputedStyle(el).color), back)), l2 = lum(back), ratio = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
        if (ratio < 4.5) out.push(`${el.textContent.trim().slice(0, 30)} ${ratio.toFixed(1)}`);
      }
      return out;
    });
    for (const mode of ['light', 'dark']) {
      for (const t of ['Today', 'Spending', 'Plan', 'Loans']) { await btn(p, t, true).click(); await settle(p, 500); assert.deepEqual(await faint(), [], `${mode} ${t}`); }
      for (const [open, name] of [['Lend money', 'slip'], ['They paid', 'payment']]) { await btn(p, open).first().click(); await settle(p, 500); assert.deepEqual(await faint(), [], `${mode} ${name}`); await p.keyboard.press('Escape'); await sheetGone(p); }
      await btn(p, 'Today', true).click(); await btn(p, 'Settings').click(); await settle(p, 400); assert.deepEqual(await faint(), [], `${mode} settings`); await p.screenshot({ path: `shots/61-${mode}-settings.png`, fullPage: true });
      
      await p.getByRole('switch', { name: 'Dark mode' }).click(); await settle(p, 700);
      await btn(p, 'Back', true).click();
    }
    assert.equal((await p.saved()).settings.theme, 'light');
    return p;
  },
  async 'unreadable data is kept, not overwritten'() {
    const p = await open('2026-12-21', { state: { v: 1, ready: true, txs: 'broken' } });
    await btn(p, 'Set up my money').click(); await p.waitForSelector('.welcome');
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
