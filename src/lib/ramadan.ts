/**
 * Ramadan helpers using the built-in Intl Islamic (Umm al-Qura) calendar.
 * Real start/end depend on the moon sighting announced locally; this is the
 * calculated calendar.
 */

export interface CivilDay {
  y: number;
  m: number; // 1-12
  d: number;
}

export interface HijriParts {
  year: number;
  month: number;
  day: number;
}

let formatter: Intl.DateTimeFormat | null = null;

export function hijriOf(day: CivilDay): HijriParts {
  formatter ??= new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', {
    day: 'numeric',
    month: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
  const parts = formatter.formatToParts(new Date(Date.UTC(day.y, day.m - 1, day.d, 12)));
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? NaN);
  return { year: get('year'), month: get('month'), day: get('day') };
}

/** Today's calendar day on this device. */
export function civilToday(now = new Date()): CivilDay {
  return { y: now.getFullYear(), m: now.getMonth() + 1, d: now.getDate() };
}

function addDays(day: CivilDay, n: number): CivilDay {
  const t = new Date(Date.UTC(day.y, day.m - 1, day.d + n, 12));
  return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() };
}

export function isRamadan(day: CivilDay): boolean {
  return hijriOf(day).month === 9;
}

/** The current Ramadan if we are in it, otherwise the next one. */
export function ramadanMonth(today: CivilDay): { hijriYear: number; days: CivilDay[]; isNow: boolean } {
  let start = today;
  const isNow = isRamadan(today);
  if (isNow) {
    while (isRamadan(addDays(start, -1))) start = addDays(start, -1);
  } else {
    let found = false;
    for (let i = 1; i <= 400; i++) {
      const c = addDays(today, i);
      if (isRamadan(c)) {
        start = c;
        found = true;
        break;
      }
    }
    if (!found) return { hijriYear: NaN, days: [], isNow: false };
  }
  const days: CivilDay[] = [];
  for (let c = start; isRamadan(c) && days.length < 31; c = addDays(c, 1)) days.push(c);
  return { hijriYear: hijriOf(start).year, days, isNow };
}

/** Local noon of a civil day, good for prayer time calculation on that day. */
export function localNoon(day: CivilDay): Date {
  return new Date(day.y, day.m - 1, day.d, 12);
}
