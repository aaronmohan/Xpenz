import { Capacitor, SystemBars, SystemBarsStyle, SystemBarType } from '@capacitor/core';
import { App } from '@capacitor/app';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';
import { LocalNotifications, type LocalNotificationSchema } from '@capacitor/local-notifications';
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { addDays, parts, type Day } from './core/date';
import { balances, cycleOf, nextPayment, spentOn } from './core/engine';
import { money } from './core/money';
import type { State } from './core/model';
import { getNow, getState } from './store';

export const isNative = Capacitor.isNativePlatform();

export function buzz(kind: 'tick' | 'press' | 'done') {
  if (!isNative || !getState().settings.haptics) return;
  const p =
    kind === 'tick' ? Haptics.selectionChanged()
    : kind === 'press' ? Haptics.impact({ style: ImpactStyle.Medium })
    : Haptics.notification({ type: NotificationType.Success });
  p.catch(() => {});
}

export function setup(o: { onResume: () => void; onBack: () => boolean }) {
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && o.onResume());
  if (!isNative) return;
  App.addListener('resume', o.onResume);
  App.addListener('backButton', () => {
    if (!o.onBack()) App.minimizeApp();
  });
}

/**
 * Black or white system icons, to suit what is behind them. Phones with an older
 * WebView keep a black strip there instead of the page, so those always get white.
 */
export function barIcons(top: 'black' | 'white', bottom: 'black' | 'white') {
  if (!isNative) return;
  const probe = document.body.appendChild(document.createElement('div'));
  probe.style.cssText = 'position:fixed;visibility:hidden;height:var(--top)';
  const covered = probe.offsetHeight > 0;
  probe.remove();
  const set = (bar: SystemBarType, c: string) => SystemBars.setStyle({ bar, style: covered && c === 'black' ? SystemBarsStyle.Light : SystemBarsStyle.Dark }).catch(() => {});
  set(SystemBarType.StatusBar, top);
  set(SystemBarType.NavigationBar, bottom);
}

export async function askNotify(): Promise<boolean> {
  if (!isNative) return false;
  const p = await LocalNotifications.requestPermissions();
  return p.display === 'granted';
}

const at = (day: Day, hour: number) => {
  const [y, m, d] = parts(day);
  return new Date(y, m - 1, d, hour, 0, 0);
};

/**
 * Rebuild the reminder queue from the current state. Today's nudge is dropped
 * once something is logged, and nudges stop two weeks after the app was last opened.
 */
async function syncReminders(s: State) {
  const { notifications: old } = await LocalNotifications.getPending();
  if (old.length) await LocalNotifications.cancel({ notifications: old.map((n) => ({ id: n.id })) });
  const list: LocalNotificationSchema[] = [];
  const now = getNow();
  const c = cycleOf(s);
  if (s.settings.remindDaily) {
    for (let i = spentOn(s, now) > 0 ? 1 : 0; i < 14; i++)
      list.push({ id: 100 + i, title: 'What did you spend today?', body: 'Add it now so tomorrow’s limit is right.', schedule: { at: at(addDays(now, i), s.settings.remindHour), allowWhileIdle: true } });
  }
  if (s.settings.remindSalary && c) {
    for (let i = 0; i < 3; i++)
      list.push({ id: 200 + i, title: 'Has your salary arrived?', body: 'Open Xpenz to add it and set your new daily limit.', schedule: { at: at(addDays(c.end, i), 10), allowWhileIdle: true } });
  }
  if (s.settings.remindDue) {
    const b = balances(s);
    const dues = [
      ...s.bills.map((x) => ({ day: x.next, title: `${x.name} is due today`, body: `${money(x.amount)}. Mark it paid in Xpenz when it’s done.` })),
      ...s.loans.filter((l) => l.due && nextPayment(b, l) > 0).map((l) => ({ day: l.due!, title: l.dir === 'owed' ? `Pay ${l.person} today` : `${l.person} is due to pay you today`, body: `${money(nextPayment(b, l))}. Record it in Xpenz when it’s done.` })),
    ].sort((x, y) => (x.day < y.day ? -1 : 1));
    dues.filter((d) => d.day >= now).slice(0, 40).forEach((d, i) => list.push({ id: 300 + i, title: d.title, body: d.body, schedule: { at: at(d.day, 9), allowWhileIdle: true } }));
  }
  const due = list.filter((n) => n.schedule!.at! > new Date());
  if (due.length) await LocalNotifications.schedule({ notifications: due });
}

let timer = 0;
export function queueReminders() {
  if (!isNative) return;
  clearTimeout(timer);
  timer = window.setTimeout(() => syncReminders(getState()).catch(() => {}), 800);
}

export async function exportBackup(day: Day) {
  const name = `xpenz-backup-${day}.json`;
  const data = JSON.stringify(getState());
  if (isNative) {
    const { uri } = await Filesystem.writeFile({ path: name, data, directory: Directory.Cache, encoding: Encoding.UTF8 });
    await Share.share({ title: name, files: [uri] });
    return;
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([data], { type: 'application/json' }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export const shareText = (text: string) => Share.share({ text });
