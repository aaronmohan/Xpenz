import { useState } from 'preact/hooks';
import { addDays, addMonths, dayInMonth, fmtShort, monthOf, relDay, type Day } from './core/date';
import * as E from './core/engine';
import { money, parseMoney, rupees, type Paise } from './core/money';
import type { Loan } from './core/model';
import { buzz, isNative, shareText } from './native';
import { DateChip, effect, plain } from './parts';
import { commit, getState, useStore } from './store';
import { Bar, Chips, Pills, Submit } from './ui/kit';
import { closeSheet, commitUndoable, openSheet } from './ui/shell';

/** A typed amount, shown with Indian digit grouping. */
export function Figure({ value, set, label, big }: { value: string; set: (v: string) => void; label: string; big?: boolean }) {
  const [a, b] = value.split('.');
  const shown = value && Number(a || 0).toLocaleString('en-IN') + (b === undefined ? '' : `.${b}`);
  return (
    <label class={`figure${big ? ' big-figure' : ''}`} style={{ '--n': Math.max(4, shown.length + 1), '--em': 0.08 + [...(shown || '0')].reduce((w, ch) => w + (/\d/.test(ch) ? 0.62 : 0.28), 0) }}>
      <span aria-hidden="true">₹</span>
      <input inputMode="decimal" aria-label={label} placeholder="0" value={shown}
        onInput={(e) => { const v = e.currentTarget.value.replace(/[^\d.]/g, ''); if (/^\d{0,8}(\.\d{0,2})?$/.test(v)) set(v); else e.currentTarget.value = shown; }} />
    </label>
  );
}

function DuePicker({ value, set, monthly }: { value: Day | ''; set: (d: Day | '') => void; monthly?: boolean }) {
  const { s, now } = useStore();
  const payday = E.cycleOf(s)?.end;
  const quick: { id: string; name: string; day: Day | '' }[] = [
    { id: 'week', name: 'In a week', day: addDays(now, 7) },
    ...(payday && payday > now ? [{ id: 'payday', name: 'On payday', day: payday }] : []),
    { id: 'month', name: 'In a month', day: dayInMonth(addMonths(monthOf(now), 1), Number(now.slice(8))) },
    ...(monthly ? [] : [{ id: 'none', name: 'No date', day: '' as const }]),
  ];
  return (
    <div class="due-pick">
      <Chips label={monthly ? 'First payment' : 'Due date'} value={quick.find((q) => q.day === value)?.id ?? ''} options={quick} onPick={(id) => set(quick.find((q) => q.id === id)!.day)} />
      <DateChip label="Pick a date" value={quick.some((q) => q.day === value) ? '' : value} set={set} min={now} />
    </div>
  );
}

/* Adding a loan is filling in a slip, not typing on a calculator. */
export function LoanForm({ dir: first = 'lent' }: { dir?: Loan['dir'] }) {
  const { s, now } = useStore();
  const [base] = useState(s);
  const [dir, setDir] = useState(first);
  const [person, setPerson] = useState('');
  const [v, setV] = useState('');
  const [from, setFrom] = useState<'wants' | 'savings' | 'emergency' | 'spent'>('wants');
  const [plan, setPlan] = useState<'once' | 'monthly'>('once');
  const [part, setPart] = useState('');
  const [due, setDue] = useState<Day | ''>('');
  const lent = dir === 'lent';
  const amount = parseMoney(v) ?? 0;
  const monthly = plan === 'monthly' ? (parseMoney(part) ?? 0) : undefined;
  const pot = from === 'spent' ? 'wants' : from;
  const have = E.balances(base)[pot];
  const tooMuch = lent && from !== 'wants' && amount > have;
  const loan = { person: person.trim(), amount, date: now, from: pot, due: due || undefined, dueDay: due ? Number(due.slice(8)) : undefined, monthly: monthly || undefined, received: !lent && from === 'spent' ? false : undefined };
  const badPart = plan === 'monthly' && (!monthly || monthly > amount || !due);
  const missing = !amount ? 'Enter the amount' : !loan.person ? 'Add a name' : plan === 'monthly' && !monthly ? 'Enter the monthly amount' : plan === 'monthly' && !due ? 'Pick the first date' : '';
  const add = (st: typeof s) => (lent ? E.lend(st, loan) : E.borrow(st, loan));
  const people = [...new Set(s.loans.filter((l) => l.person).map((l) => l.person).reverse())].slice(0, 6);
  const switchDir = (d: Loan['dir']) => { setDir(d); setFrom('wants'); };

  return (
    <>
      <div class={`slip ${dir}`}>
        <Pills label="Direction" value={dir} onPick={switchDir} options={[{ id: 'lent', name: 'I lent money' }, { id: 'owed', name: 'I owe money' }]} />
        <label class="slip-name"><span>{lent ? 'To' : 'To pay back'}</span><input aria-label="Person" placeholder={lent ? 'Name' : 'Name or bank'} maxLength={40} autocapitalize="words" value={person} onInput={(e) => setPerson(e.currentTarget.value)} /></label>
        {people.length > 0 && !person && <div class="faces">{people.map((p) => <button type="button" key={p} onClick={() => { buzz('tick'); setPerson(p); }}><i aria-hidden="true">{p[0].toUpperCase()}</i>{p}</button>)}</div>}
        <Figure big label="Loan amount" value={v} set={setV} />
        <div class="bumps">{[100, 500, 1000, 5000].map((n) => <button type="button" key={n} onClick={() => { buzz('tick'); setV(plain(amount + n * 100)); }}>+{n.toLocaleString('en-IN')}</button>)}</div>
        <div class="slip-tear" aria-hidden="true" />
        <p class="slip-foot">{due ? `${plan === 'monthly' ? `${monthly ? money(monthly) : 'A payment'} a month from` : 'Due'} ${relDay(due, now)}` : 'No due date yet'}</p>
      </div>

      <p class="field-label">{lent ? 'Taken from' : 'Where did the money go?'}</p>
      <Pills label={lent ? 'Taken from' : 'Where the money went'} value={from} onPick={setFrom}
        options={lent ? [{ id: 'wants', name: 'Daily money' }, { id: 'savings', name: 'Savings' }, { id: 'emergency', name: 'Emergency' }] : [{ id: 'wants', name: 'Daily money' }, { id: 'savings', name: 'Savings' }, { id: 'spent', name: 'Already spent' }]} />
      <p class="field-label">{lent ? 'They pay back' : 'I pay it back'}</p>
      <Pills label="Repayment" value={plan} onPick={setPlan} options={[{ id: 'once', name: 'All at once' }, { id: 'monthly', name: 'Every month' }]} />
      {plan === 'monthly' && <div class="part"><span>Each month</span><Figure label="Monthly payment" value={part} set={setPart} /></div>}
      <p class="field-label">{plan === 'monthly' ? 'First payment' : 'Due date'}</p>
      <DuePicker value={due} set={setDue} monthly={plan === 'monthly'} />
      <p class="effect" aria-live="polite">
        {!amount ? (lent ? 'Money paid back returns to where it came from.' : 'Payments due before your next salary are held back for you.')
          : tooMuch ? `There is only ${money(have)} there.`
          : monthly && monthly > amount ? 'The monthly payment is more than the loan.'
          : effect(base, add(base), now, false)}
      </p>
      <Submit disabled={!!missing || tooMuch || badPart} after={closeSheet} onSubmit={() => commit(add(getState()))}>{missing || (lent ? 'Record loan' : 'Record what I owe')}</Submit>
    </>
  );
}

/** Payment on a loan, either way: slide to how much. */
export function PaySheet({ loan }: { loan: Loan }) {
  const { s, now } = useStore();
  const [base] = useState(s);
  const b = E.balances(base);
  const left = E.loanLeft(b, loan);
  const lent = loan.dir === 'lent';
  const [v, setV] = useState(plain(E.nextPayment(b, loan)));
  const [from, setFrom] = useState<'needs' | 'savings'>('needs');
  const amount = parseMoney(v) ?? 0;
  const over = amount > left;
  const short = !lent && from === 'savings' && amount > b.savings;
  const picks: [string, Paise][] = [
    ...(loan.monthly && loan.monthly < left ? [['One month', loan.monthly] as [string, Paise]] : []),
    ['Half', Math.round(left / 200) * 100], ['All of it', left],
  ];
  // The slider moves in whole rupees; "All of it" and typing reach the exact paise.
  const top = Math.ceil(left / 100);
  return (
    <>
      <div class={`slip ${loan.dir}`}>
        <p class="slip-line">{lent ? `${loan.person} paid you` : `You pay ${loan.person}`}</p>
        <Figure big label="Payment amount" value={v} set={setV} />
        <input type="range" class="slip-range" min={0} max={top} step={1} aria-label="Slide to choose the amount" value={Math.min(top, Math.round(amount / 100))} style={{ '--v': `${left ? Math.min(100, (amount / left) * 100) : 0}%` }}
          onInput={(e) => setV(plain(Math.min(left, Number(e.currentTarget.value) * 100)))} />
        <div class="bumps">{picks.map(([name, p]) => <button type="button" key={name} aria-pressed={amount === p} onClick={() => { buzz('tick'); setV(plain(p)); }}>{name}</button>)}</div>
        <div class="slip-tear" aria-hidden="true" />
        <p class="slip-foot" aria-live="polite">{over ? `Only ${money(left)} is left` : amount === left ? 'This settles it' : `${money(left - amount)} still to ${lent ? 'come' : 'pay'}`}</p>
      </div>
      {!lent && <><p class="field-label">Pay from</p><Pills label="Pay from" value={from} onPick={setFrom} options={[{ id: 'needs', name: 'Daily money' }, { id: 'savings', name: 'Savings' }]} /></>}
      <p class="effect">{short ? `There is only ${money(b.savings)} in free savings.` : amount && !over ? effect(base, E.payLoan(base, loan.id, amount, now, from), now, false) : ''}</p>
      <Submit disabled={!amount || over || short} after={closeSheet} onSubmit={() => commit(E.payLoan(getState(), loan.id, amount, now, from))}>Record payment</Submit>
    </>
  );
}

function DueSheet({ loan }: { loan: Loan }) {
  const [due, setDue] = useState<Day | ''>(loan.due ?? '');
  return (
    <>
      <DuePicker value={due} set={setDue} monthly={!!loan.monthly} />
      <p class="effect">{due ? `${loan.monthly ? 'Next payment' : 'Due'} ${fmtShort(due)}` : 'No due date'}</p>
      <Submit after={closeSheet} onSubmit={() => commit(E.editLoan(getState(), loan.id, { due: due || undefined, dueDay: due ? Number(due.slice(8)) : undefined }))}>Save date</Submit>
    </>
  );
}

export const dueText = (l: Loan, now: Day): string =>
  !l.due ? `Since ${fmtShort(l.date)}` : l.due < now ? `Overdue since ${fmtShort(l.due)}` : `${l.monthly ? 'Next payment' : 'Due'} ${relDay(l.due, now) === 'Today' ? 'today' : fmtShort(l.due)}`;

export function LoanSheet({ id }: { id: string }) {
  const { s, now } = useStore();
  const l = s.loans.find((x) => x.id === id);
  if (!l) return null;
  const left = E.loanLeft(E.balances(s), l);
  const lent = l.dir === 'lent';
  const paid = s.txs.filter((t) => t.loanId === id && (t.kind === 'repay' || t.kind === 'payback')).sort((a, b) => b.at - a.at);
  return (
    <>
      <p class="label flat">{left ? (lent ? 'Still to come' : 'Still to pay') : 'All paid'}</p>
      <p class="big flat">{rupees(left)}</p>
      <Bar f={l.amount ? 1 - left / l.amount : 1} tone="savings" />
      <dl class="sum">
        <div><dt>{lent ? 'Lent' : 'Borrowed'} {fmtShort(l.date)}</dt><dd>{money(l.amount)}</dd></div>
        {l.monthly && <div><dt>Every month</dt><dd>{money(l.monthly)}</dd></div>}
        {left > 0 && <div><dt>{l.monthly ? 'Next payment' : 'Due'}</dt><dd class={l.due && l.due < now ? 'late' : ''}>{l.due ? fmtShort(l.due) : 'No date'}</dd></div>}
      </dl>
      {paid.length > 0 && <><p class="field-label">Payments</p><dl class="sum">{paid.map((t) => <div key={t.id}><dt>{relDay(t.date, now)}</dt><dd>{money(t.amount)}</dd></div>)}</dl></>}
      {left > 0 && <button type="button" class="primary wide" onClick={() => openSheet(lent ? 'Money back' : 'Pay a loan', <PaySheet loan={l} />)}>Record payment</button>}
      <div class="btns">
        {left > 0 && <button type="button" class="ghost" onClick={() => openSheet('Due date', <DueSheet loan={l} />)}>Change due date</button>}
        {left > 0 && lent && isNative && <button type="button" class="ghost" onClick={() => shareText(`Hi ${l.person}, a small reminder about the ${money(left)} from ${fmtShort(l.date)}. Thank you!`).catch(() => {})}>Send a reminder</button>}
        <button type="button" class="ghost" onClick={() => { closeSheet(); commitUndoable(E.removeLoan(getState(), l.id), `Loan with ${l.person} deleted`); }}>Delete</button>
      </div>
    </>
  );
}
