import { useRef, useState } from 'preact/hooks';
import { addDays, addMonths, dayInMonth, diffDays, fmtShort, monthOf, nextPayday, type Day } from './core/date';
import * as E from './core/engine';
import { money, parseMoney, rupees, type Paise } from './core/money';
import { catInfo, catsOf } from './core/cats';
import { uid, type Bill, type Fixed, type Goal, type Loan, type Pot, type Split, type State, type Tx } from './core/model';
import { rebalance, type Share } from './core/split';
import { Figure, LoanForm } from './loans';
import { DateChip, days, effect, plain } from './parts';
import { commit, getState, useStore } from './store';
import { Categories } from './screens/Categories';
import { SplitBar } from './ui/charts';
import { Amount, Chips, Field, Hold, Keypad, Pills, Submit } from './ui/kit';
import { Icon } from './ui/icons';
import { closeSheet, commitUndoable, openMenu, toast } from './ui/shell';

/* ---------- the + button ---------- */

type Mode = 'expense' | 'income' | 'loan';
export function AddSheet({ mode = 'expense', edit, pot, start, dir }: { mode?: Mode; edit?: Tx; pot?: Pot; start?: string; dir?: Loan['dir'] }) {
  const [m, setM] = useState<Mode>(mode);
  return (
    <>
      {!edit && !pot && <Pills label="Kind of entry" value={m} onPick={setM} options={[{ id: 'expense', name: 'Spent' }, { id: 'income', name: 'Got money' }, { id: 'loan', name: 'Loan' }]} />}
      {m === 'expense' ? <ExpenseForm edit={edit} fixed={pot} start={start} /> : m === 'income' ? <IncomeForm /> : <LoanForm dir={dir} />}
    </>
  );
}

function ExpenseForm({ edit, fixed, start = '' }: { edit?: Tx; fixed?: Pot; start?: string }) {
  const { s, now } = useStore();
  // Freeze the starting point, so the preview doesn't count this entry twice once it is saved.
  const [base] = useState(() => (edit ? { ...s, txs: s.txs.filter((t) => t.id !== edit.id) } : s));
  const [v, setV] = useState(edit ? plain(edit.amount) : start);
  const kept = catsOf(s);
  const [cat, setCat] = useState(() => edit?.cat ?? (kept.find((c) => c.id === (fixed ? 'health' : '')) ?? kept[0]).id);
  const [pot, setPot] = useState<Pot>(fixed ?? (edit ? (Object.keys(edit.delta)[0] as Pot) : kept[0].pot));
  const [editing, setEditing] = useState(false);
  // An entry being edited can still use a category deleted since.
  const choices = kept.some((c) => c.id === cat) ? kept : [{ id: cat, name: catInfo(s, cat).name, pot: undefined }, ...kept];
  const pick = (id: string) => { setCat(id); const to = choices.find((c) => c.id === id)?.pot; if (daily && to) setPot(to); };
  const [date, setDate] = useState(edit?.date ?? now);
  const [note, setNote] = useState(edit?.note ?? '');
  const amount = parseMoney(v) ?? 0;
  const daily = pot === 'needs' || pot === 'wants';
  const have = E.balances(base)[pot] ?? 0;
  const tooMuch = !daily && amount > have;
  const entry = { amount, date, pot, cat, note: note.trim() || undefined };
  const after = amount ? E.addExpense(base, entry) : base;
  const p = E.dayPlan(after, now);
  const isToday = date === now;
  const text = !amount ? (daily ? `${rupees(Math.max(0, p.left))} left for today` : `${money(have)} in the fund`)
    : tooMuch ? `There is only ${money(have)} in the fund.`
    : daily ? effect(base, after, now, isToday) : `Leaves ${money(have - amount)}. Your daily limit stays the same.`;
  const back = () => { setEditing(false); if (!edit && !kept.some((c) => c.id === cat)) pick(kept[0].id); };
  if (editing) return <><Categories onAdd={(c) => { setCat(c.id); if (daily) setPot(c.pot); setEditing(false); }} /><button type="button" class="ghost" onClick={back}>Back to the entry</button></>;
  return (
    <>
      <Amount value={v} set={setV} />
      <p class={`effect${daily && isToday && p.left < 0 ? ' warn' : ''}`} aria-live="polite">{text}</p>
      <Chips label="Category" value={cat} options={choices.map((c) => ({ id: c.id, name: c.name, icon: catInfo(s, c.id).icon }))} onPick={pick}
        more={<button type="button" onClick={() => setEditing(true)}><Icon n="plus" size={18} />Add or delete</button>} />
      <div class="pair">
        {daily && <Pills label="Need or want" value={pot as 'needs' | 'wants'} onPick={setPot} options={[{ id: 'needs', name: 'Need' }, { id: 'wants', name: 'Want' }]} />}
        <DateChip label="Date" value={date} set={(d) => d && setDate(d)} max={now} />
        <input class="note" placeholder="Add a note" aria-label="Note" maxLength={60} value={note} onInput={(e) => setNote(e.currentTarget.value)} />
      </div>
      <Keypad value={v} set={setV} />
      <Submit disabled={!amount || tooMuch} after={closeSheet}
        fill={daily && isToday ? (p.limit ? p.spent / p.limit : 1) : 1}
        note={daily && isToday ? (p.left < 0 ? `${rupees(-p.left)} over today` : `${rupees(p.left)} left today`) : 'Saved'}
        onSubmit={() => commit(edit ? E.editExpense(getState(), edit.id, entry) : E.addExpense(getState(), entry))}>
        {edit ? 'Save changes' : 'Add expense'}
      </Submit>
    </>
  );
}

function IncomeForm() {
  const { s, now } = useStore();
  const [base] = useState(s);
  const [v, setV] = useState('');
  const [how, setHow] = useState<'split' | 'daily'>('split');
  const [note, setNote] = useState('');
  const amount = parseMoney(v) ?? 0;
  const a = E.allocate(base, amount, undefined, true);
  return (
    <>
      <Amount value={v} set={setV} />
      <p class="effect" aria-live="polite">
        {!amount ? 'Gifts, refunds, side work: anything besides salary.'
          : how === 'split' ? `${money(a.needs + a.wants)} to spend, ${money(a.savings)} saved, ${money(a.emergency)} for emergencies.`
          : effect(base, E.addIncome(base, amount, now, 'daily'), now, false)}
      </p>
      <Pills label="Where it goes" value={how} onPick={setHow} options={[{ id: 'split', name: 'Split like salary' }, { id: 'daily', name: 'All to daily money' }]} />
      <input class="note wide" placeholder="Where is it from?" aria-label="Note" maxLength={60} value={note} onInput={(e) => setNote(e.currentTarget.value)} />
      <Keypad value={v} set={setV} />
      <Submit disabled={!amount} after={closeSheet} onSubmit={() => commit(E.addIncome(getState(), amount, now, how, note.trim() || undefined))}>Add money</Submit>
    </>
  );
}

/* ---------- salary ---------- */

export function SalarySheet() {
  const { s, now } = useStore();
  const [v, setV] = useState(plain(s.settings.income));
  const [typing, setTyping] = useState(false);
  const [split, setSplit] = useState(s.settings.split);
  const [fixed, setFixed] = useState(s.settings.fixed);
  const [editing, setEditing] = useState(false);
  const amount = parseMoney(v) ?? 0;
  const left = E.leftover(s);
  const pool = Math.max(0, amount + left);
  const a = E.allocate({ ...s, settings: { ...s.settings, split, fixed } }, pool);
  const unpaid = E.unpaidBills(s);
  return (
    <>
      <button type="button" class="amount-tap" aria-label="Change the amount" onClick={() => setTyping(!typing)}><Amount value={v} set={setV} /></button>
      {typing ? <><Keypad value={v} set={setV} /><button type="button" class="ghost" onClick={() => setTyping(false)}>Done</button></> : (
        <>
          <p class="effect">Tap the amount if a different sum arrived.</p>
          <dl class="sum">
            <div><dt>Salary</dt><dd>{money(amount)}</dd></div>
            <div><dt>{left < 0 ? 'Overspent last cycle' : 'Left from last cycle'}</dt><dd>{left < 0 ? '' : '+'}{money(left)}</dd></div>
            <div class="total"><dt>To split</dt><dd>{money(pool)}</dd></div>
          </dl>
          {editing ? <><SplitEditor split={split} set={setSplit} fixed={fixed} setFixed={setFixed} income={pool} /><button type="button" class="ghost" onClick={() => setEditing(false)}>Done</button></> : <><SplitBar split={a} />
          <dl class="sum shares">
            <div><dt><i class="needs" />Needs</dt><dd>{money(a.needs)}</dd></div>
            <div><dt><i class="wants" />Wants</dt><dd>{money(a.wants)}</dd></div>
            <div><dt><i class="savings" />Savings</dt><dd>{money(a.savings)}</dd></div>
            <div><dt><i class="emergency" />Emergency</dt><dd>{money(a.emergency)}</dd></div>
          </dl>
          <button type="button" class="ghost" onClick={() => setEditing(true)}>Change split</button></>}
          {fixed && pool < E.fixedTotal(fixed) && <p class="hint">This doesn’t cover the amounts you set, so each share is smaller this time.</p>}
          {a.overflow > 0 && <p class="hint">Your emergency fund is full, so {money(a.overflow)} of its share goes to savings.</p>}
          {unpaid.length > 0 && (
            <div class="unpaid">
              <p class="hint">Did you pay these? Mark any you did, so the money isn’t split twice.</p>
              {unpaid.map((b) => <button type="button" class="ghost" key={b.id} onClick={() => commit(E.payBill(getState(), b.id, b.amount, now))}>{b.name} {money(b.amount)}: mark paid</button>)}
            </div>
          )}
          <Hold disabled={!amount} onDone={() => {
            commit(E.creditSalary(E.changeSplit(getState(), split, null, fixed), amount, now));
            closeSheet();
            toast(`Salary added. Your daily limit is ${rupees(E.dayPlan(getState(), now).limit)}.`);
          }}>Hold to add {money(amount)}</Hold>
        </>
      )}
    </>
  );
}

export function askLater(e: MouseEvent, now: Day) {
  const later = (n: number) => () => {
    commit(E.postponeSalary(getState(), addDays(now, n)));
    toast(`Your money now has to last ${days(n)}.`);
  };
  openMenu(e, [
    { label: 'Ask me tomorrow', run: later(1) },
    { label: 'Ask me in 3 days', run: later(3) },
    { label: 'Ask me in a week', run: later(7) },
  ]);
}

/* ---------- moving money ---------- */

export function MoveSheet({ from, to, verb, start = 0 }: { from: Pot; to: Pot; verb: string; start?: Paise }) {
  const { s, now } = useStore();
  const [base] = useState(s);
  const [v, setV] = useState(plain(start));
  const amount = parseMoney(v) ?? 0;
  const b = E.balances(base);
  // Daily money is needs and wants together, minus what bills will take.
  const isDaily = from === 'needs' || from === 'wants';
  const have = isDaily ? Math.max(0, E.dayPlan(base, now).free) : (b[from] ?? 0);
  const touchesDaily = isDaily || to === 'needs' || to === 'wants';
  return (
    <>
      <Amount value={v} set={setV} />
      <p class="effect" aria-live="polite">
        {amount > have ? `There is only ${money(have)} to move.`
          : amount && touchesDaily ? effect(base, E.move(base, from, to, amount, now), now, false)
          : `${money(have - amount)} ${amount ? 'stays where it is' : 'available'}.`}
      </p>
      <Keypad value={v} set={setV} />
      <Submit disabled={!amount || amount > have} after={closeSheet} onSubmit={() => commit(E.move(getState(), from, to, amount, now))}>{verb}</Submit>
    </>
  );
}

/* ---------- goals and bills ---------- */

export function GoalSheet({ goal }: { goal?: Goal }) {
  const { s, now } = useStore();
  const [name, setName] = useState(goal?.name ?? '');
  const [target, setTarget] = useState(goal ? plain(goal.target) : '');
  const [by, setBy] = useState(goal?.by ?? dayInMonth(addMonths(monthOf(now), 6), 1));
  const amount = parseMoney(target) ?? 0;
  const ok = !!name.trim() && amount > 0 && by > now;
  const draft: Goal = { id: goal?.id ?? uid(), name: name.trim(), target: amount, by };
  const monthly = ok ? E.goalMonthly(E.balances(s), draft, now) : 0;
  const share = E.monthlyPlan(s.settings).savings;
  return (
    <>
      <Field label="What are you saving for?" value={name} maxLength={30} autocapitalize="sentences" placeholder="Goa trip" onInput={(e) => setName(e.currentTarget.value)} />
      <Field label="How much does it cost?" inputMode="decimal" value={target} placeholder="30000" onInput={(e) => setTarget(e.currentTarget.value)} />
      <Field label="When do you want it by?" type="date" min={addDays(now, 1)} value={by} onInput={(e) => setBy(e.currentTarget.value)} />
      <p class="effect left" aria-live="polite">
        {!ok ? 'Each payday tops your goals up from the savings share.'
          : `That takes ${money(monthly)} a month. ${monthly <= share ? `Your savings share is ${money(share)} a month.` : `Your savings share is only ${money(share)}, so it will take longer unless you raise it.`}`}
      </p>
      <Submit disabled={!ok} after={closeSheet} onSubmit={() => {
        const c = getState();
        commit({ ...c, goals: goal ? c.goals.map((g) => (g.id === goal.id ? { ...g, ...draft } : g)) : [...c.goals, draft] });
      }}>{goal ? 'Save changes' : 'Create goal'}</Submit>
    </>
  );
}

const REPEATS = [1, 2, 3, 6, 12];
export const everyText = (n: number) => (n === 1 ? 'Every month' : n === 12 ? 'Every year' : `Every ${n} months`);

export function BillSheet({ bill }: { bill?: Bill }) {
  const { s, now } = useStore();
  const [base] = useState(s);
  const [name, setName] = useState(bill?.name ?? '');
  const [value, setValue] = useState(bill ? plain(bill.amount) : '');
  const [every, setEvery] = useState(bill?.every ?? 1);
  const [other, setOther] = useState(!!bill && !REPEATS.includes(bill.every));
  const [next, setNext] = useState(bill?.next ?? nextPayday(now, 5));
  const amount = parseMoney(value) ?? 0;
  const ok = !!name.trim() && amount > 0 && !!next && every >= 1 && every <= 60;
  // Keep the 31st when the date shown was only pulled back by a short month.
  const day = bill && next === bill.next ? bill.day : Number(next.slice(8));
  const draft: Bill = { id: bill?.id ?? uid(), name: name.trim(), amount, day, every, next };
  const put = (c: State): State => ({ ...c, bills: bill ? c.bills.map((b) => (b.id === bill.id ? draft : b)) : [...c.bills, draft] });
  const c = E.cycleOf(s);
  const nowDue = !!c && next < c.end;
  return (
    <>
      <Field label="Which bill is it?" value={name} maxLength={30} autocapitalize="sentences" placeholder="Electricity" onInput={(e) => setName(e.currentTarget.value)} />
      <Field label="How much is it each time?" inputMode="decimal" value={value} placeholder="1400" onInput={(e) => setValue(e.currentTarget.value)} />
      <p class="field-label">How often does it come?</p>
      <Chips label="How often" value={other ? 'other' : String(every)} onPick={(id) => { setOther(id === 'other'); if (id !== 'other') setEvery(Number(id)); }}
        options={[...REPEATS.map((n) => ({ id: String(n), name: everyText(n) })), { id: 'other', name: 'Other' }]} />
      {other && <Field label="Months between bills" inputMode="numeric" value={every ? String(every) : ''} onInput={(e) => setEvery(Math.min(60, Number(e.currentTarget.value.replace(/\D/g, ''))))} />}
      <Field label="When is it due next?" type="date" value={next} onInput={(e) => setNext(e.currentTarget.value)} />
      <p class="effect left" aria-live="polite">
        {!ok ? 'Money for a bill is held back from your daily limit until you pay it.'
          : nowDue ? effect(base, put(base), now, false)
          : `Due after your next salary, so today’s limit doesn’t change.`}
      </p>
      <Submit disabled={!ok} after={closeSheet} onSubmit={() => commit(put(getState()))}>{bill ? 'Save changes' : 'Add bill'}</Submit>
    </>
  );
}

export function PayBillSheet({ bill }: { bill: Bill }) {
  const { now } = useStore();
  const [v, setV] = useState(plain(bill.amount));
  const amount = parseMoney(v) ?? 0;
  return (
    <>
      <Amount value={v} set={setV} />
      <p class="effect">{bill.name} due {fmtShort(bill.next)}. {bill.every > 1 ? `The next one comes in ${bill.every} months.` : ''}</p>
      <Keypad value={v} set={setV} />
      <Submit disabled={!amount} after={closeSheet} onSubmit={() => commit(E.payBill(getState(), bill.id, amount, now))}>Mark paid</Submit>
    </>
  );
}

/* ---------- split ---------- */

const NAMES: [Share, string, string][] = [
  ['needs', 'Needs', 'food, travel, bills'],
  ['wants', 'Wants', 'eating out, shopping, fun'],
  ['savings', 'Savings', 'your goals'],
  ['emergency', 'Emergency', 'the unexpected'],
];
const STARTS: { id: string; name: string; split: Split }[] = [
  { id: 'balanced', name: 'Balanced', split: { needs: 50, wants: 20, savings: 20, emergency: 10 } },
  { id: 'save', name: 'Save hard', split: { needs: 40, wants: 10, savings: 35, emergency: 15 } },
  { id: 'enjoy', name: 'More fun', split: { needs: 45, wants: 35, savings: 10, emergency: 10 } },
  { id: 'tight', name: 'Tight month', split: { needs: 75, wants: 10, savings: 10, emergency: 5 } },
];
const same = (a: Split, b: Split) => NAMES.every(([k]) => a[k] === b[k]);

export const splitFits = (fixed: Fixed | undefined, income: Paise) => !fixed || E.fixedTotal(fixed) <= income;

export function SplitEditor({ split, set, fixed, setFixed, income }: { split: Split; set: (s: Split) => void; fixed?: Fixed; setFixed: (f: Fixed | undefined) => void; income: Paise }) {
  // Coming back to amounts finds them as they were left. At first they are the percentages, in round hundreds.
  const last = useRef(fixed);
  const round = (n: number) => Math.floor((income * n) / 1_000_000) * 10_000;
  const mode = (m: 'percent' | 'amount') => {
    if (m === 'percent') { last.current = fixed ?? last.current; setFixed(undefined); }
    else if (!fixed) setFixed(last.current && splitFits(last.current, income) ? last.current : { wants: round(split.wants), savings: round(split.savings), emergency: round(split.emergency) });
  };
  return (
    <div class="splits">
      <Pills label="Split by" value={fixed ? 'amount' : 'percent'} onPick={mode} options={[{ id: 'percent', name: 'By percentage' }, { id: 'amount', name: 'By amount' }]} />
      {fixed ? <Amounts fixed={fixed} set={setFixed} income={income} /> : <Percents split={split} set={set} income={income} />}
    </div>
  );
}

function Amounts({ fixed, set, income }: { fixed: Fixed; set: (f: Fixed) => void; income: Paise }) {
  const rest = income - E.fixedTotal(fixed);
  const step = income > 10_000_000 ? 50_000 : 10_000;
  return (
    <>
      <SplitBar split={{ needs: Math.max(0, rest), ...fixed }} />
      <div class="split needs" role="group" aria-label="Needs">
        <span class="grow"><strong>Needs</strong><small>{rest < 0 ? <span class="late">You’ve set {money(-rest)} more than the {money(income)} there is.</span> : 'Whatever is left, for food, travel, bills'}</small></span>
        <b class="num">{money(Math.max(0, rest))}</b>
      </div>
      {NAMES.filter(([k]) => k !== 'needs').map(([key, name, what]) => {
        const k = key as keyof Fixed;
        const put = (v: Paise) => set({ ...fixed, [k]: v });
        return (
          <div key={k} class={`split ${k}`} role="group" aria-label={name}>
            <span class="grow"><strong>{name}</strong><small>for {what}</small></span>
            <AmountBox name={name} value={fixed[k]} set={put} />
            <input type="range" min={0} max={Math.max(step, income)} step={step} value={fixed[k]} aria-label={`${name} amount`} style={{ '--v': `${income ? Math.min(100, (fixed[k] / income) * 100) : 0}%` }}
              onInput={(e) => { const v = Math.max(0, Math.min(Number(e.currentTarget.value), fixed[k] + Math.max(0, rest))); put(v); e.currentTarget.value = String(v); }} />
          </div>
        );
      })}
    </>
  );
}
function AmountBox({ name, value, set }: { name: string; value: Paise; set: (v: Paise) => void }) {
  const [text, setText] = useState<string | null>(null);
  return <div class="amount-box" onFocusOut={() => setText(null)}><Figure label={`Type ${name} amount`} value={text ?? plain(value)} set={(t) => { setText(t); set(parseMoney(t) ?? 0); }} /></div>;
}

function Percents({ split, set, income }: { split: Split; set: (s: Split) => void; income: Paise }) {
  // Shares set by hand, oldest first, and the split as it was when the current one was first touched.
  // Working from that starting point means dragging out and back returns to the same place.
  const touched = useRef<Share[]>([]);
  const base = useRef(split);
  const change = (k: Share, v: number) => {
    if (touched.current.at(-1) !== k) {
      base.current = split;
      touched.current = [...touched.current.filter((x) => x !== k), k];
    }
    set(rebalance(base.current, k, v, touched.current));
  };
  return (
    <>
      <Chips label="Start from" value={STARTS.find((p) => same(p.split, split))?.id ?? ''} options={STARTS} onPick={(id) => { touched.current = []; set(STARTS.find((p) => p.id === id)!.split); }} />
      <SplitBar split={split} />
      {NAMES.map(([k, name, what]) => (
        <div key={k} class={`split ${k}`} role="group" aria-label={name}>
          <span class="grow"><strong>{name}</strong><small>{rupees((income * split[k]) / 100)} for {what}</small></span>
          <button type="button" class="step-btn" aria-label={`Less for ${name}`} disabled={split[k] <= 0} onClick={() => change(k, split[k] - 1)}><Icon n="minus" size={18} /></button>
          <Percent name={name} value={split[k]} set={(v) => change(k, v)} />
          <button type="button" class="step-btn" aria-label={`More for ${name}`} disabled={split[k] >= 100} onClick={() => change(k, split[k] + 1)}><Icon n="plus" size={18} /></button>
          <input type="range" min={0} max={100} step={1} value={split[k]} aria-label={`${name} percent`} style={{ '--v': `${split[k]}%` }} onInput={(e) => change(k, Number(e.currentTarget.value))} />
        </div>
      ))}
    </>
  );
}
function Percent({ name, value, set }: { name: string; value: number; set: (v: number) => void }) {
  const [text, setText] = useState<string | null>(null);
  return (
    <label class="percent">
      <input inputMode="numeric" aria-label={`Type ${name} percent`} value={text ?? String(value)} onFocus={(e) => e.currentTarget.select()} onBlur={() => setText(null)}
        onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
        onInput={(e) => { const t = e.currentTarget.value.replace(/\D/g, '').slice(0, 3); e.currentTarget.value = t; setText(t); if (t) set(Math.min(100, Number(t))); }} />%
    </label>
  );
}

export function SplitSheet() {
  const { s, now } = useStore();
  const [base] = useState(s);
  const [split, set] = useState(s.settings.split);
  const [fixed, setFixed] = useState(s.settings.fixed);
  const [when, setWhen] = useState<'now' | 'next'>('now');
  const after = E.changeSplit(base, split, when === 'now' ? now : null, fixed);
  const old = base.settings.fixed;
  const changed = fixed ? !old || same({ needs: 0, ...fixed }, { needs: 0, ...old }) === false : !!old || !same(split, base.settings.split);
  return (
    <>
      <SplitEditor split={split} set={set} fixed={fixed} setFixed={setFixed} income={s.settings.income} />
      <Pills label="When it starts" value={when} onPick={setWhen} options={[{ id: 'now', name: 'This month too' }, { id: 'next', name: 'From next salary' }]} />
      <p class="effect" aria-live="polite">{!changed ? (fixed ? 'These exact amounts are set aside from each salary.' : 'What you set stays put. The others adjust to make 100%.') : when === 'next' ? 'This month’s money stays where it is.' : effect(base, after, now, false)}</p>
      <Submit disabled={!changed || !splitFits(fixed, s.settings.income)} after={closeSheet} onSubmit={() => commitUndoable(E.changeSplit(getState(), split, when === 'now' ? now : null, fixed), 'Split changed')}>Save split</Submit>
    </>
  );
}

export const NAME_FIELD = { maxLength: 24, autocapitalize: 'words', autocomplete: 'given-name', enterkeyhint: 'done' } as const;
export function NameSheet() {
  const { s } = useStore();
  const [v, setV] = useState(s.settings.name ?? '');
  return (
    <>
      <Field label="What should we call you?" {...NAME_FIELD} value={v} onInput={(e) => setV(e.currentTarget.value)} />
      <Submit after={closeSheet} onSubmit={() => { const c = getState(); commit({ ...c, settings: { ...c.settings, name: v.trim() } }); }}>Save name</Submit>
    </>
  );
}

export function IncomeSheet() {
  const { s } = useStore();
  const [v, setV] = useState(plain(s.settings.income));
  const income = parseMoney(v) ?? 0;
  return (
    <>
      <Amount value={v} set={setV} />
      <p class="effect">Filled in for you each payday. You can change it then too.</p>
      <Keypad value={v} set={setV} />
      <Submit disabled={!income} after={closeSheet} onSubmit={() => { const c = getState(); commit({ ...c, settings: { ...c.settings, income } }); }}>Save salary</Submit>
    </>
  );
}

export const DayGrid = ({ value, set }: { value: number; set: (n: number) => void }) => (
  <div class="daygrid" role="radiogroup" aria-label="Day of the month">
    {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => <button type="button" role="radio" aria-checked={d === value} key={d} onClick={() => set(d)}>{d}</button>)}
  </div>
);
export function PaydaySheet() {
  const { s, now } = useStore();
  const [d, set] = useState(s.settings.payday);
  const [base] = useState(s);
  const c = E.cycleOf(E.setPayday(base, d, now))!;
  return (
    <>
      <DayGrid value={d} set={set} />
      <p class="effect" aria-live="polite">Next salary {fmtShort(c.end)}, {c.end > now ? `in ${days(diffDays(now, c.end))}` : 'due now'}. {d > 28 ? 'Shorter months use their last day.' : ''}</p>
      <Submit after={closeSheet} onSubmit={() => commit(E.setPayday(getState(), d, now))}>Save salary day</Submit>
    </>
  );
}

export const AddRow = ({ children, onClick, name = '' }: { children: string; onClick: () => void; name?: string }) => <button type="button" class={`row add ${name}`} onClick={onClick}><span class="disc"><Icon n="plus" size={20} /></span><strong>{children}</strong></button>;
