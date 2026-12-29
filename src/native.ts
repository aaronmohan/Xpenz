import { Capacitor, SystemBars, SystemBarsStyle, SystemBarType } from '@capacitor/core';
import { App } from '@capacitor/app';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';
import { LocalNotifications } from '@capacitor/local-notifications';
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { parts, type Day } from './core/date';
import { reminders, type Reminder } from './core/remind';
import type { State } from './core/model';
import { getNow, getState } from './store';

export const isNative = Capacitor.isNativePlatform();

/** Opening the app answers the reminders already showing. */
export const clearReminders = () => void (isNative && LocalNotifications.removeAllDeliveredNotifications().catch(() => {}));

export function buzz(kind: 'tick' | 'press' | 'done') {
  if (!isNative || !getState().settings.haptics) return;
  const p =
    kind === 'tick' ? Haptics.selectionChanged()
    : kind === 'press' ? Haptics.impact({ style: ImpactStyle.Medium })
    : Haptics.notification({ type: NotificationType.Success });
  p.catch(() => {});
}

export function setup(o: { onOpen: (tab: Reminder['tab']) => void; onResume: () => void; onBack: () => boolean }) {
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && o.onResume());
  if (!isNative) return;
  App.addListener('resume', o.onResume);
  LocalNotifications.addListener('localNotificationActionPerformed', (e) => o.onOpen(e.notification.extra?.tab));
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

/** Turned off in the phone's settings, or refused when asked. */
export async function notifyBlocked(): Promise<boolean> {
  if (!isNative) return false;
  const { display } = await LocalNotifications.checkPermissions();
  return display !== 'granted' && display !== 'prompt';
}

/** Rebuild the reminder queue from the current state, asking for permission the first time. */
let asked = false;
async function syncReminders(s: State) {
  const { notifications: old } = await LocalNotifications.getPending();
  if (old.length) await LocalNotifications.cancel({ notifications: old.map((n) => ({ id: n.id })) });
  const list = reminders(s, getNow(), new Date().getHours());
  if (!list.length) return;
  const { display } = await LocalNotifications.checkPermissions();
  if (display !== 'granted') {
    if (display !== 'prompt' || asked) return;
    asked = true;
    if (!(await askNotify())) return;
  }
  // Exact alarms would send people to a system settings page to allow them. A reminder can be a few minutes late.
  await LocalNotifications.schedule({ notifications: list.map((r, i) => ({ id: 100 + i, title: r.title, body: r.body, extra: { tab: r.tab }, isExactNotification: false, schedule: { at: at(r.day, r.hour), allowWhileIdle: true } })) });
}

let timer = 0;
let syncing = Promise.resolve();
export function queueReminders() {
  if (!isNative) return;
  clearTimeout(timer);
  timer = window.setTimeout(() => { syncing = syncing.then(() => syncReminders(getState())).catch(() => {}); }, 800);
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
