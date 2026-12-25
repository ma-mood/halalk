import { CALCULATION_METHODS, DEFAULT_METHOD, type AsrMadhab, type CalculationMethodId } from '../lib/prayerTimes';

const KEY = 'halalk_prayer_prefs_v1';

export interface PrayerPrefs {
  method: CalculationMethodId;
  madhab: AsrMadhab;
}

export function loadPrayerPrefs(): PrayerPrefs {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || '{}') as Partial<PrayerPrefs>;
    return {
      method: v.method && v.method in CALCULATION_METHODS ? v.method : DEFAULT_METHOD,
      madhab: v.madhab === 'hanafi' ? 'hanafi' : 'standard',
    };
  } catch {
    return { method: DEFAULT_METHOD, madhab: 'standard' };
  }
}

export function savePrayerPrefs(prefs: PrayerPrefs) {
  try {
    localStorage.setItem(KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage errors
  }
}
