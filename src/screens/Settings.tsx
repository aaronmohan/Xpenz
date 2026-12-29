import { useRef, useState } from 'preact/hooks';
import { emergencyTarget } from '../core/engine';
import { rupees } from '../core/money';
import { emptyState, type Settings as S, type State } from '../core/model';
import { askNotify, exportBackup, isNative } from '../native';
import { IncomeSheet, PaydaySheet, SplitSheet } from '../sheets';
import { commit, getState, readState, useStore } from '../store';
import { Hold, Pills, Toggle } from '../ui/kit';
import { Icon } from '../ui/icons';
import { closeFree, closeSheet, go, openFree, openSettings, openSheet, toast } from '../ui/shell';
import { switchTheme } from '../ui/theme';
import { Tour } from './Tour';

const ordinal = (n: number) => `${n}${n % 100 > 10 && n % 100 < 14 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th')}`;

export function Settings() {
  const { s, now } = useStore();
  const g = s.settings;
  const file = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const put = (p: Partial<S>) => { const c = getState(); commit({ ...c, settings: { ...c.settings, ...p } }); };
  const remind = async (key: 'remindDaily' | 'remindSalary' | 'remindDue', on: boolean) => {
    if (on && !isNative) return toast('Reminders work in the installed app.');
    if (on && !(await askNotify().catch(() => false))) return toast('Allow notifications for Xpenz in your phone’s settings first.');
    put({ [key]: on });
  };
  const backup = async () => {
    setBusy(true);
    // Closing the share sheet without choosing an app also ends up here, and isn't an error.
    await exportBackup(now).catch((e) => { if (!/cancel/i.test(String(e?.message))) toast('The backup could not be made. Try again.'); });
    setBusy(false);
  };
  const restore = async (f?: File) => {
    if (!f) return;
    const next = readState(await f.text());
    if (!next?.ready) return toast('That file isn’t an Xpenz backup.');
    openSheet('Restore backup', <Restore next={next} />);
  };

  return (
    <main class="page">
      <header class="bar-head"><button type="button" class="icon" aria-label="Back" onClick={() => openSettings(false)}><Icon n="left" /></button><h1>Settings</h1></header>
      <section>
        <h2>Look and help</h2>
        <div class="set"><span>Dark mode</span><Toggle label="Dark mode" on={g.theme === 'dark'} set={() => switchTheme()} /></div>
        <button type="button" class="set" onClick={() => openFree(<Tour onDone={closeFree} end="Done" />)}><span>How Xpenz works</span><b>Take the tour</b></button>
      </section>
      <section>
        <h2>Salary</h2>
        <button type="button" class="set" onClick={() => openSheet('Monthly salary', <IncomeSheet />)}><span>Monthly salary</span><b class="num">{rupees(g.income)}</b></button>
        <button type="button" class="set" onClick={() => openSheet('Salary day', <PaydaySheet />)}><span>Salary day</span><b>{ordinal(g.payday)}</b></button>
        <button type="button" class="set" onClick={() => openSheet('Your percentages', <SplitSheet />)}><span>Percentages</span><b class="num">{g.split.needs}/{g.split.wants}/{g.split.savings}/{g.split.emergency}</b></button>
      </section>
      <section>
        <h2>Emergency fund target, in months</h2>
        <Pills label="Months of needs to cover" value={String(g.emergencyMonths)} onPick={(m) => put({ emergencyMonths: Number(m) })} options={['3', '6', '9', '12'].map((m) => ({ id: m, name: m }))} />
        <p class="hint">{rupees(emergencyTarget(s))}, or {g.emergencyMonths} months of needs. Once it’s full, its share goes to savings.</p>
      </section>
      <section>
        <h2>Reminders</h2>
        <div class="set"><span>Ask what I spent each evening</span><Toggle label="Evening reminder" on={g.remindDaily} set={(v) => remind('remindDaily', v)} /></div>
        {g.remindDaily && <label class="set"><span>Time</span><select value={g.remindHour} onChange={(e) => put({ remindHour: Number(e.currentTarget.value) })}>{[18, 19, 20, 21, 22, 23].map((h) => <option value={h}>{h - 12} pm</option>)}</select></label>}
        <div class="set"><span>Ask about salary on the day</span><Toggle label="Salary reminder" on={g.remindSalary} set={(v) => remind('remindSalary', v)} /></div>
        <div class="set"><span>Bills and loans on their due day</span><Toggle label="Due day reminder" on={g.remindDue} set={(v) => remind('remindDue', v)} /></div>
        <div class="set"><span>Vibrate on tap</span><Toggle label="Vibrate on tap" on={g.haptics} set={(v) => put({ haptics: v })} /></div>
      </section>
      <section>
        <h2>Your data</h2>
        <p class="hint">Everything is saved on this phone only. If you uninstall the app or lose the phone it’s gone, so keep a backup file now and then.</p>
        <div class="btns"><button type="button" class="ghost" disabled={busy} onClick={backup}>Save a backup</button><button type="button" class="ghost" onClick={() => file.current!.click()}>Restore</button></div>
        <input ref={file} type="file" accept=".json,application/json" hidden onChange={(e) => { restore(e.currentTarget.files?.[0]); e.currentTarget.value = ''; }} />
      </section>
      <section>
        <Hold tone="plain" onDone={() => { commit({ ...emptyState(), settings: { ...emptyState().settings, theme: g.theme } }); openSettings(false); go('today'); }}>Hold to erase everything</Hold>
      </section>
      <footer class="credit">Developed by Aaron<small>© 2026 Aaron. All rights reserved.</small></footer>
    </main>
  );
}

function Restore({ next }: { next: State }) {
  return (
    <>
      <p class="effect left">This backup has {next.txs.length} entries, {next.goals.length} goals and {next.loans.length} loans. It replaces everything in the app now.</p>
      <Hold onDone={() => { commit(next); closeSheet(); toast('Backup restored.'); }}>Hold to replace</Hold>
    </>
  );
}
