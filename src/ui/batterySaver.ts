import { BATTERY_SAVER_KEY } from '../core/storageKeys';

// Frame scheduling reads this every frame. Only consult storage once.
let enabled: boolean | undefined;

export function batterySaverOn(): boolean {
  if (enabled === undefined) {
    try { enabled = localStorage.getItem(BATTERY_SAVER_KEY) === 'on'; }
    catch { enabled = false; }
  }
  return enabled;
}

export function setBatterySaver(on: boolean): void {
  enabled = on;
  try { localStorage.setItem(BATTERY_SAVER_KEY, on ? 'on' : 'off'); }
  catch { /* Keep this session's choice when storage is unavailable. */ }
}
