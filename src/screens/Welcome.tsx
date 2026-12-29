import { useRef, useState } from 'preact/hooks';
import { diffDays, fmtShort, nextPayday } from '../core/date';
import { dayPlan, start } from '../core/engine';
import { money, parseMoney, rupees } from '../core/money';
import { DEFAULT_SPLIT, emptyState, type Fixed } from '../core/model';
import { DayGrid, NAME_FIELD, SplitEditor, splitFits } from '../sheets';
import { commit, readState, useStore } from '../store';
import { Amount, Field, Keypad, Roll } from '../ui/kit';
import { Icon } from '../ui/icons';
import { toast } from '../ui/shell';

export function Welcome() {
  const { s, now } = useStore();
  const [step, setStep] = useState(0);
  const [name, setName] = useState(s.settings.name ?? '');
  const [income, setIncome] = useState('');
  const [payday, setPayday] = useState(1);
  const [hand, setHand] = useState('');
  const [more, setMore] = useState(false);
  const [saved, setSaved] = useState('');
  const [fund, setFund] = useState('');
  const [split, setSplit] = useState({ ...DEFAULT_SPLIT });
  const [fixed, setFixed] = useState<Fixed>();
  const file = useRef<HTMLInputElement>(null);
  const restore = async (f?: File) => {
    if (!f) return;
    const next = readState(await f.text());
    if (!next?.ready) return toast('That file isn’t an Xpenz backup.');
    commit(next);
    toast('Backup restored.');
  };
  const inc = parseMoney(income) ?? 0;
  const end = nextPayday(now, payday);
  const left = diffDays(now, end);
  const okExtra = [saved, fund].every((x) => !x.trim() || parseMoney(x) !== null);
  const first = start({ ...emptyState(), settings: { ...emptyState().settings, theme: s.settings.theme, name: name.trim() } }, { income: inc, payday, split, fixed, onHand: parseMoney(hand) ?? 0, savings: parseMoney(saved) ?? 0, emergency: parseMoney(fund) ?? 0, now });
  const limit = dayPlan(first, now).limit;
  const pool = parseMoney(hand) || inc;
  const ready = [true, inc > 0, true, okExtra, splitFits(fixed, pool)][step];
  const next = () => { if (ready) step < 4 ? setStep(step + 1) : commit(first); };

  return (
    <main class="welcome">
      <header>
        {step > 0 ? <button type="button" class="icon" aria-label="Back" onClick={() => setStep(step - 1)}><Icon n="left" /></button> : <strong class="brand">Xpenz</strong>}
        <span class="steps" role="img" aria-label={`Step ${step + 1} of 5`}>{[0, 1, 2, 3, 4].map((i) => <i class={i <= step ? 'on' : ''} />)}</span>
      </header>
      <div class="step" key={step}>
        {step === 0 && (
          <form class="step-name" onSubmit={(e) => { e.preventDefault(); next(); }}>
            <h1>What should we call you?</h1><p>Your name stays on this phone, for a friendly hello each day.</p>
            <Field label="Your name" {...NAME_FIELD} enterkeyhint="next" value={name} onInput={(e) => setName(e.currentTarget.value)} />
            <div class="btns center"><button type="button" class="ghost small" onClick={() => file.current!.click()}>I have a backup file</button><input ref={file} type="file" accept=".json,application/json" hidden onChange={(e) => restore(e.currentTarget.files?.[0])} /></div>
          </form>
        )}
        {step === 1 && <><h1>{name.trim() ? `Hi ${name.trim()}, what’s` : 'What’s'} your monthly salary?</h1><p>Xpenz turns it into one number: what you can spend today.</p><Amount value={income} set={setIncome} /><Keypad value={income} set={setIncome} /></>}
        {step === 2 && <><h1>Which day does it arrive?</h1><p>On that day the app asks if it has come in.</p><DayGrid value={payday} set={setPayday} /><p class="effect">Next one: {fmtShort(end)}, in {left} {left === 1 ? 'day' : 'days'}</p></>}
        {step === 3 && (
          <>
            <h1>How much do you have now?</h1><p>The money that has to last until {fmtShort(end)}. Leave out savings you won’t touch.</p>
            {more ? (
              <>
                <Field label="Money until payday" inputMode="decimal" value={hand} onInput={(e) => setHand(e.currentTarget.value.replace(/[^\d.]/g, ''))} />
                <Field label="Already in savings" inputMode="decimal" placeholder="0" value={saved} onInput={(e) => setSaved(e.currentTarget.value)} />
                <Field label="Already set aside for emergencies" inputMode="decimal" placeholder="0" value={fund} onInput={(e) => setFund(e.currentTarget.value)} />
              </>
            ) : (
              <>
                <Amount value={hand} set={setHand} />
                <div class="btns center"><button type="button" class="ghost small" onClick={() => setHand(income)}>My full salary, {money(inc)}</button><button type="button" class="ghost small" onClick={() => setMore(true)}>I have savings too</button></div>
                <Keypad value={hand} set={setHand} />
              </>
            )}
          </>
        )}
        {step === 4 && <><h1>How should it be split?</h1><SplitEditor split={split} set={setSplit} fixed={fixed} setFixed={setFixed} income={pool} />{fixed && <p class="effect">{pool < inc ? `This shares the ${rupees(pool)} you have now. You can change the amounts on salary day.` : 'The same amounts are set aside from each salary.'}</p>}<p class="result"><span>You can spend</span><b><Roll value={limit} format={rupees} /></b><span>a day for {left} {left === 1 ? 'day' : 'days'}</span></p></>}
      </div>
      <button type="button" class="primary wide" disabled={!ready} onClick={next}>{step === 0 && !name.trim() ? 'Skip' : step < 4 ? 'Next' : 'Start tracking'}</button>
    </main>
  );
}
