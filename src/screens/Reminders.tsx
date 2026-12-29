import { useEffect, useState } from 'preact/hooks';
import type { Settings } from '../core/model';
import { EVERY, hourName, reminderHours } from '../core/remind';
import { askNotify, notifyBlocked } from '../native';
import { commit, getState, useStore } from '../store';
import { Toggle } from '../ui/kit';
import { toast } from '../ui/shell';

const HOURS = Array.from({ length: 24 }, (_, h) => h);
const list = (x: string[]) => (x.length < 2 ? x.join('') : `${x.slice(0, -1).join(', ')} and ${x.at(-1)}`);

export function Reminders() {
  const { s } = useStore();
  const g = s.settings;
  const [blocked, setBlocked] = useState(false);
  const check = () => notifyBlocked().then(setBlocked, () => {});
  useEffect(() => {
    check();
    // Coming back from the phone's settings.
    document.addEventListener('visibilitychange', check);
    return () => document.removeEventListener('visibilitychange', check);
  }, []);
  const put = (p: Partial<Settings>) => { const c = getState(); commit({ ...c, settings: { ...c.settings, ...p } }); };
  const allow = async () => {
    if (!(await askNotify().catch(() => false))) toast('Allow notifications for Xpenz in your phone’s settings.');
    check();
  };
  const Hour = ({ name, k }: { name: string; k: 'remindFrom' | 'quietFrom' | 'quietTo' | 'reportHour' }) => (
    <label class="set"><span>{name}</span><select value={g[k]} onChange={(e) => put({ [k]: Number(e.currentTarget.value) })}>{(k === 'reportHour' ? HOURS.slice(18) : HOURS).map((h) => <option key={h} value={h}>{hourName(h)}</option>)}</select></label>
  );
  const hours = reminderHours(g);

  return (
    <>
      <div class="set"><span>Remind me</span><Toggle label="Reminders" on={g.remindOn} set={(v) => { put({ remindOn: v }); if (v) allow(); }} /></div>
      {g.remindOn && (
        <>
          {blocked && <button type="button" class="set" onClick={allow}><span>Your phone is blocking them</span><b>Allow</b></button>}
          <label class="set"><span>How often</span><select value={g.remindEvery} onChange={(e) => put({ remindEvery: Number(e.currentTarget.value) })}>{EVERY.map((n) => <option key={n} value={n}>{n === 1 ? 'Every hour' : n === 24 ? 'Once a day' : `Every ${n} hours`}</option>)}</select></label>
          {Hour({ name: 'Starting at', k: 'remindFrom' })}
          <div class="set"><span>Quiet at night</span><Toggle label="Quiet at night" on={g.quiet} set={(v) => put({ quiet: v })} /></div>
          {g.quiet && <>{Hour({ name: 'Quiet from', k: 'quietFrom' })}{Hour({ name: 'Quiet until', k: 'quietTo' })}</>}
          <p class="hint times" aria-live="polite">{!hours.length ? 'Every time falls in your quiet hours, so no reminders will come.' : hours.length > 6 ? `${hours.length} reminders a day, from ${hourName(hours[0])} to ${hourName(hours.at(-1)!)}.` : `You’ll get ${hours.length === 1 ? 'one' : 'them'} at ${list(hours.map(hourName))}.`}</p>
          <div class="set"><span>To add what I spent</span><Toggle label="Spending reminders" on={g.remindDaily} set={(v) => put({ remindDaily: v })} /></div>
          <div class="set"><span>When my salary is due</span><Toggle label="Salary reminders" on={g.remindSalary} set={(v) => put({ remindSalary: v })} /></div>
          <div class="set"><span>When bills and loans are due</span><Toggle label="Bill and loan reminders" on={g.remindDue} set={(v) => put({ remindDue: v })} /></div>
          <div class="set"><span>When my day report is ready</span><Toggle label="Day report" on={g.remindReport} set={(v) => put({ remindReport: v })} /></div>
        </>
      )}
      {Hour({ name: 'Day report at', k: 'reportHour' })}
    </>
  );
}
