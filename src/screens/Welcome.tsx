import { useRef, useState } from 'preact/hooks';
import { diffDays, fmtShort, nextPayday } from '../core/date';
import { dayPlan, start } from '../core/engine';
import { money, parseMoney, rupees } from '../core/money';
import { DEFAULT_SPLIT, emptyState } from '../core/model';
import { DayGrid, SplitEditor } from '../sheets';
import { commit, readState, useStore } from '../store';
import { Amount, Field, Keypad, Roll } from '../ui/kit';
import { Icon } from '../ui/icons';
import { toast } from '../ui/shell';

export function Welcome() {
  const { s, now } = useStore();
  const [step, setStep] = useState(0);
  const [income, setIncome] = useState('');
  const [payday, setPayday] = useState(1);
  const [hand, setHand] = useState('');
  const [more, setMore] = useState(false);
  const [saved, setSaved] = useState('');
  const [fund, setFund] = useState('');
  const [split, setSplit] = useState({ ...DEFAULT_SPLIT });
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
  const first = start({ ...emptyState(), settings: { ...emptyState().settings, theme: s.settings.theme } }, { income: inc, payday, split, onHand: parseMoney(hand) ?? 0, savings: parseMoney(saved) ?? 0, emergency: parseMoney(fund) ?? 0, now });
  const limit = dayPlan(first, now).limit;
  const ready = [inc > 0, true, okExtra, true][step];

  return (
    <main class="welcome">
      <header>
        {step > 0 ? <button type="button" class="icon" aria-label="Back" onClick={() => setStep(step - 1)}><Icon n="left" /></button> : <strong class="brand">Xpenz</strong>}
        <span class="steps" role="img" aria-label={`Step ${step + 1} of 4`}>{[0, 1, 2, 3].map((i) => <i class={i <= step ? 'on' : ''} />)}</span>
      </header>
      <div class="step" key={step}>
        {step === 0 && <><h1>What’s your monthly salary?</h1><p>Xpenz turns it into one number: what you can spend today.</p><Amount value={income} set={setIncome} />{!income && <div class="btns center"><button type="button" class="ghost small" onClick={() => file.current!.click()}>I have a backup file</button><input ref={file} type="file" accept=".json,application/json" hidden onChange={(e) => restore(e.currentTarget.files?.[0])} /></div>}<Keypad value={income} set={setIncome} /></>}
        {step === 1 && <><h1>Which day does it arrive?</h1><p>On that day the app asks if it has come in.</p><DayGrid value={payday} set={setPayday} /><p class="effect">Next one: {fmtShort(end)}, in {left} {left === 1 ? 'day' : 'days'}</p></>}
        {step === 2 && (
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
        {step === 3 && <><h1>How should it be split?</h1><SplitEditor split={split} set={setSplit} income={parseMoney(hand) || inc} /><p class="result"><span>You can spend</span><b><Roll value={limit} format={rupees} /></b><span>a day for {left} {left === 1 ? 'day' : 'days'}</span></p></>}
      </div>
      <button type="button" class="primary wide" disabled={!ready} onClick={() => (step < 3 ? setStep(step + 1) : commit(first))}>{step < 3 ? 'Next' : 'Start tracking'}</button>
    </main>
  );
}
