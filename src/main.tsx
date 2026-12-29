import { render } from 'preact';
import { Root } from './app';
import { clearReminders, queueReminders, setup } from './native';
import { getState, load, setSaveErrorHandler, subscribe, tick } from './store';
import { back, closeFree, go, openSettings, toast } from './ui/shell';
import { applyTheme } from './ui/theme';
import './styles.css';

/* 5. Skeleton handoff: index.html paints the shape of the Today screen at once;
   when saved data has been read, the real screen fades in over it. */
async function boot() {
  try {
    await load();
  } catch {
    // Don't open as a new user: starting over would write on top of the saved data.
    document.getElementById('skeleton')?.remove();
    render(<main class="page"><section class="ask"><h2>Your saved data didn’t load</h2><p>Nothing has been deleted. Try opening it again.</p><button type="button" class="primary" onClick={() => location.reload()}>Try again</button></section></main>, document.getElementById('app')!);
    return;
  }
  setSaveErrorHandler(() => toast('That change could not be saved. Free up some storage on your phone.'));
  applyTheme(getState().settings.theme);
  render(<Root />, document.getElementById('app')!);
  const sk = document.getElementById('skeleton');
  if (sk) {
    if (!getState().ready) sk.remove();
    else {
      sk.classList.add('gone');
      setTimeout(() => sk.remove(), 450);
    }
  }
  setup({ onOpen: (tab) => { if (tab && getState().ready) { closeFree(); openSettings(false); go(tab); } }, onResume: () => { tick(); clearReminders(); queueReminders(); }, onBack: back });
  subscribe(queueReminders);
  clearReminders();
  queueReminders();
  setInterval(tick, 30_000);
}
boot();
