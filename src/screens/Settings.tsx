import { useRef, useState } from 'preact/hooks';
import { emergencyTarget } from '../core/engine';
import { rupees } from '../core/money';
import { emptyState, type Settings as S, type State } from '../core/model';
import { exportBackup } from '../native';
import { IncomeSheet, NameSheet, PaydaySheet, SplitSheet } from '../sheets';
import { commit, getState, readState, useStore } from '../store';
import { Hold, Pills, Toggle } from '../ui/kit';
import { Icon } from '../ui/icons';
import { closeSheet, go, openSettings, openSheet, toast } from '../ui/shell';
import { switchTheme } from '../ui/theme';
import { catsOf } from '../core/cats';
import { openCategories } from './Categories';
import { Reminders } from './Reminders';

const ordinal = (n: number) => `${n}${n % 100 > 10 && n % 100 < 14 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th')}`;

export function Settings() {
  const { s, now } = useStore();
  const g = s.settings;
  const file = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const put = (p: Partial<S>) => { const c = getState(); commit({ ...c, settings: { ...c.settings, ...p } }); };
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
        <h2>You and the app</h2>
        <button type="button" class="set" onClick={() => openSheet('Your name', <NameSheet />)}><span>Your name</span><b class="clip">{g.name || 'Add'}</b></button>
        <button type="button" class="set" onClick={openCategories}><span>Spending categories</span><b>{catsOf(s).length}</b></button>
        <div class="set"><span>Dark mode</span><Toggle label="Dark mode" on={g.theme === 'dark'} set={() => switchTheme()} /></div>
      </section>
      <section>
        <h2>Salary</h2>
        <button type="button" class="set" onClick={() => openSheet('Monthly salary', <IncomeSheet />)}><span>Monthly salary</span><b class="num">{rupees(g.income)}</b></button>
        <button type="button" class="set" onClick={() => openSheet('Salary day', <PaydaySheet />)}><span>Salary day</span><b>{ordinal(g.payday)}</b></button>
        <button type="button" class="set" onClick={() => openSheet('Your split', <SplitSheet />)}><span>How it’s split</span><b class="num">{g.fixed ? 'By amount' : `${g.split.needs}/${g.split.wants}/${g.split.savings}/${g.split.emergency}`}</b></button>
      </section>
      <section>
        <h2>Emergency fund target, in months</h2>
        <Pills label="Months of needs to cover" value={String(g.emergencyMonths)} onPick={(m) => put({ emergencyMonths: Number(m) })} options={['3', '6', '9', '12'].map((m) => ({ id: m, name: m }))} />
        <p class="hint">{rupees(emergencyTarget(s))}, or {g.emergencyMonths} months of needs. Once it’s full, its share goes to savings.</p>
      </section>
      <section>
        <h2>Reminders</h2>
        <Reminders />
      </section>
      <section>
        <h2>Touch</h2>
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
