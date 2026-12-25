/**
 * Prayer times and qibla, calculated on the device (no API, no library).
 * Standard astronomical method (same formulas as praytimes.org / adhan):
 * sun declination + equation of time, then the hour angle for each sun angle.
 */

export type CalculationMethodId = 'mwl' | 'isna' | 'egypt' | 'makkah' | 'karachi' | 'jakim';
export type AsrMadhab = 'standard' | 'hanafi';

export interface CalculationMethod {
  id: CalculationMethodId;
  fajrAngle: number;
  /** Isha by sun angle, or a fixed number of minutes after maghrib. */
  isha: { angle: number } | { minutesAfterMaghrib: number };
}

export const CALCULATION_METHODS: Record<CalculationMethodId, CalculationMethod> = {
  mwl: { id: 'mwl', fajrAngle: 18, isha: { angle: 17 } },
  isna: { id: 'isna', fajrAngle: 15, isha: { angle: 15 } },
  egypt: { id: 'egypt', fajrAngle: 19.5, isha: { angle: 17.5 } },
  makkah: { id: 'makkah', fajrAngle: 18.5, isha: { minutesAfterMaghrib: 90 } },
  karachi: { id: 'karachi', fajrAngle: 18, isha: { angle: 18 } },
  jakim: { id: 'jakim', fajrAngle: 20, isha: { angle: 18 } },
};

/** Muslim World League is what most mosques in Japan publish. */
export const DEFAULT_METHOD: CalculationMethodId = 'mwl';

export type PrayerName = 'fajr' | 'sunrise' | 'dhuhr' | 'asr' | 'maghrib' | 'isha';
export const PRAYER_ORDER: PrayerName[] = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'];

export type PrayerTimes = Record<PrayerName, Date>;

const RAD = Math.PI / 180;
const sin = (d: number) => Math.sin(d * RAD);
const cos = (d: number) => Math.cos(d * RAD);
const tan = (d: number) => Math.tan(d * RAD);
const arcsin = (x: number) => Math.asin(x) / RAD;
const arccos = (x: number) => Math.acos(x) / RAD;
const arccot = (x: number) => Math.atan(1 / x) / RAD;
const fixAngle = (a: number) => a - 360 * Math.floor(a / 360);
const fixHour = (h: number) => h - 24 * Math.floor(h / 24);

function julianDate(year: number, month: number, day: number): number {
  if (month <= 2) {
    year -= 1;
    month += 12;
  }
  const a = Math.floor(year / 100);
  const b = 2 - a + Math.floor(a / 4);
  return Math.floor(365.25 * (year + 4716)) + Math.floor(30.6001 * (month + 1)) + day + b - 1524.5;
}

/** Sun declination and equation of time (hours) for a Julian date. */
function sunPosition(jd: number): { declination: number; equation: number } {
  const d = jd - 2451545.0;
  const g = fixAngle(357.529 + 0.98560028 * d);
  const q = fixAngle(280.459 + 0.98564736 * d);
  const l = fixAngle(q + 1.915 * sin(g) + 0.02 * sin(2 * g));
  const e = 23.439 - 0.00000036 * d;
  const ra = Math.atan2(cos(e) * sin(l), cos(l)) / RAD / 15;
  return { declination: arcsin(sin(e) * sin(l)), equation: q / 15 - fixHour(ra) };
}

/**
 * Prayer times for the calendar day of `date` in the device's time zone
 * (or `tzOffsetMinutes`, e.g. 540 for Japan).
 */
export function calculatePrayerTimes(
  date: Date,
  lat: number,
  lng: number,
  options: { method?: CalculationMethodId; madhab?: AsrMadhab; tzOffsetMinutes?: number } = {}
): PrayerTimes {
  const method = CALCULATION_METHODS[options.method ?? DEFAULT_METHOD];
  const tz = (options.tzOffsetMinutes ?? -date.getTimezoneOffset()) / 60;
  // Calendar day as seen in that time zone.
  const local = new Date(date.getTime() + tz * 3600_000);
  const y = local.getUTCFullYear();
  const m = local.getUTCMonth() + 1;
  const dd = local.getUTCDate();
  const jd = julianDate(y, m, dd) - lng / (15 * 24);

  // Times in hours, local time zone, refined once with the time-of-day estimate.
  const midDay = (t: number) => fixHour(12 - sunPosition(jd + t / 24).equation);
  const sunAngleTime = (angle: number, t: number, ccw: boolean) => {
    const decl = sunPosition(jd + t / 24).declination;
    const noon = midDay(t);
    const v = arccos((-sin(angle) - sin(decl) * sin(lat)) / (cos(decl) * cos(lat))) / 15;
    return noon + (ccw ? -v : v);
  };
  const asrFactor = options.madhab === 'hanafi' ? 2 : 1;
  const asrTime = (t: number) => {
    const decl = sunPosition(jd + t / 24).declination;
    const angle = -arccot(asrFactor + tan(Math.abs(lat - decl)));
    return sunAngleTime(angle, t, false);
  };

  const est = { fajr: 5, sunrise: 6, dhuhr: 12, asr: 13, maghrib: 18, isha: 18 };
  const h: Record<PrayerName, number> = {
    fajr: sunAngleTime(method.fajrAngle, est.fajr, true),
    sunrise: sunAngleTime(0.833, est.sunrise, true),
    dhuhr: midDay(est.dhuhr),
    asr: asrTime(est.asr),
    maghrib: sunAngleTime(0.833, est.maghrib, false),
    isha: 'angle' in method.isha ? sunAngleTime(method.isha.angle, est.isha, false) : NaN,
  };
  if (!('angle' in method.isha)) h.isha = h.maghrib + method.isha.minutesAfterMaghrib / 60;

  // High latitudes: if fajr/isha don't exist, use the "angle-based" night portion.
  const nightLen = 24 - (h.maghrib - h.sunrise);
  if (!Number.isFinite(h.fajr)) h.fajr = h.sunrise - (method.fajrAngle / 60) * nightLen;
  if (!Number.isFinite(h.isha) && 'angle' in method.isha) {
    h.isha = h.maghrib + (method.isha.angle / 60) * nightLen;
  }

  // The hours above are local mean solar time at `lng`; UTC = hours - lng/15.
  const out = {} as PrayerTimes;
  for (const name of PRAYER_ORDER) {
    out[name] = new Date(Date.UTC(y, m - 1, dd) + Math.round((h[name] - lng / 15) * 60) * 60_000);
  }
  return out;
}

/** Bearing from north (degrees, clockwise) towards the Kaaba. */
export function qiblaBearing(lat: number, lng: number): number {
  const kLat = 21.4225;
  const kLng = 39.8262;
  const dLng = (kLng - lng) * RAD;
  const y = Math.sin(dLng);
  const x = Math.cos(lat * RAD) * Math.tan(kLat * RAD) - Math.sin(lat * RAD) * Math.cos(dLng);
  return fixAngle(Math.atan2(y, x) / RAD);
}

/** Next prayer after `now` (sunrise excluded); null after isha. */
export function nextPrayer(times: PrayerTimes, now: Date): { name: PrayerName; at: Date } | null {
  for (const name of PRAYER_ORDER) {
    if (name === 'sunrise') continue;
    if (times[name].getTime() > now.getTime()) return { name, at: times[name] };
  }
  return null;
}

/** "HH:MM" in the device time zone (or a fixed offset, for tests). */
export function formatTime(d: Date, tzOffsetMinutes?: number): string {
  const offset = tzOffsetMinutes ?? -d.getTimezoneOffset();
  const local = new Date(d.getTime() + offset * 60_000);
  return `${String(local.getUTCHours()).padStart(2, '0')}:${String(local.getUTCMinutes()).padStart(2, '0')}`;
}
