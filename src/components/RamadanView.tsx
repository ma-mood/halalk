import { useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, Loader2, LocateFixed, Moon } from 'lucide-react';
import { getCopy, isRtl } from '../lib/i18n';
import { calculatePrayerTimes, formatTime } from '../lib/prayerTimes';
import { civilToday, localNoon, ramadanMonth } from '../lib/ramadan';
import { getSavedLocation, requestLocation, type SavedLocation } from '../services/deviceLocation';
import { loadPrayerPrefs } from '../services/prayerPrefs';
import type { Language } from '../types/halal';

/** Suhoor (fajr) and iftar (maghrib) for today and the whole month, reusing the prayer calculation. */
export function RamadanView({ lang, onBack }: { lang: Language; onBack: () => void }) {
  const t = getCopy(lang);
  const BackIcon = isRtl(lang) ? ArrowRight : ArrowLeft;
  const [location, setLocation] = useState<SavedLocation | null>(() => getSavedLocation());
  const [locating, setLocating] = useState(false);
  const today = civilToday();
  const month = useMemo(() => ramadanMonth(today), [today.y, today.m, today.d]); // eslint-disable-line react-hooks/exhaustive-deps
  const prefs = loadPrayerPrefs();
  const locale = lang === 'ar' ? 'ar-EG' : 'en-US';

  const rows = useMemo(
    () =>
      location
        ? month.days.map((day, i) => {
            const times = calculatePrayerTimes(localNoon(day), location.lat, location.lng, prefs);
            const isToday = day.y === today.y && day.m === today.m && day.d === today.d;
            return { n: i + 1, day, fajr: formatTime(times.fajr), maghrib: formatTime(times.maghrib), isToday };
          })
        : [],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [location, month]
  );
  const todayRow = rows.find((r) => r.isToday);

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          aria-label={t.backBtn}
          className="min-h-[40px] min-w-[40px] rounded-xl bg-white border border-slate-200 flex items-center justify-center hover:bg-slate-50"
        >
          <BackIcon className="w-4 h-4" aria-hidden="true" />
        </button>
        <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 flex items-center gap-2">
          <Moon className="w-6 h-6 text-indigo-700" aria-hidden="true" />
          {month.isNow ? `${t.ramadanKareem} ${month.hijriYear}` : `${t.ramadanNext} ${month.hijriYear || ''}`}
        </h1>
      </div>

      {!location ? (
        <section className="rounded-3xl bg-white border border-slate-200 p-5 space-y-3">
          <p className="text-sm text-slate-700">{t.prayerNeedLocation}</p>
          <button
            type="button"
            disabled={locating}
            onClick={async () => {
              setLocating(true);
              setLocation(await requestLocation());
              setLocating(false);
            }}
            className="min-h-[48px] px-5 rounded-xl bg-teal-700 text-white text-sm font-bold inline-flex items-center gap-2 disabled:opacity-50"
          >
            {locating ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : <LocateFixed className="w-4 h-4" aria-hidden="true" />}
            {t.prayerUseLocation}
          </button>
        </section>
      ) : (
        <>
          {todayRow && (
            <section className="rounded-3xl bg-indigo-900 text-white p-5 grid grid-cols-2 gap-4">
              <div>
                <div className="text-xs text-indigo-200">{t.ramadanSuhoor}</div>
                <div className="text-3xl font-extrabold tabular-nums" dir="ltr">{todayRow.fajr}</div>
              </div>
              <div>
                <div className="text-xs text-indigo-200">{t.ramadanIftar}</div>
                <div className="text-3xl font-extrabold tabular-nums" dir="ltr">{todayRow.maghrib}</div>
              </div>
            </section>
          )}

          <section className="rounded-3xl bg-white border border-slate-200 p-3 sm:p-5 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-xs text-slate-500 text-start">
                  <th className="py-2 px-2 text-start">{t.ramadanDay}</th>
                  <th className="py-2 px-2 text-start">{t.ramadanDate}</th>
                  <th className="py-2 px-2 text-start">{t.ramadanSuhoor}</th>
                  <th className="py-2 px-2 text-start">{t.ramadanIftar}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.n} className={`border-t border-slate-100 ${r.isToday ? 'bg-indigo-50 font-extrabold' : ''}`}>
                    <td className="py-2 px-2 tabular-nums">{r.n}</td>
                    <td className="py-2 px-2">
                      {localNoon(r.day).toLocaleDateString(locale, { month: 'short', day: 'numeric', weekday: 'short' })}
                    </td>
                    <td className="py-2 px-2 tabular-nums" dir="ltr">{r.fajr}</td>
                    <td className="py-2 px-2 tabular-nums" dir="ltr">{r.maghrib}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </>
      )}

      <p className="text-xs text-slate-500">{t.ramadanCalendarNote}</p>
      <p className="text-xs text-slate-500">{t.prayerDisclaimer}</p>
    </div>
  );
}
