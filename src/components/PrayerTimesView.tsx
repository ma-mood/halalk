import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, Compass, Loader2, LocateFixed, Navigation } from 'lucide-react';
import { getCopy, isRtl } from '../lib/i18n';
import {
  CALCULATION_METHODS,
  PRAYER_ORDER,
  calculatePrayerTimes,
  formatTime,
  nextPrayer,
  qiblaBearing,
  type AsrMadhab,
  type CalculationMethodId,
  type PrayerName,
} from '../lib/prayerTimes';
import { getSavedLocation, requestLocation, type SavedLocation } from '../services/deviceLocation';
import { loadPrayerPrefs, savePrayerPrefs } from '../services/prayerPrefs';
import type { Language } from '../types/halal';

export function prayerLabel(name: PrayerName, lang: Language): string {
  const t = getCopy(lang);
  return {
    fajr: t.prayerFajr,
    sunrise: t.prayerSunrise,
    dhuhr: t.prayerDhuhr,
    asr: t.prayerAsr,
    maghrib: t.prayerMaghrib,
    isha: t.prayerIsha,
  }[name];
}

type OrientationEventWithCompass = DeviceOrientationEvent & { webkitCompassHeading?: number };

export function PrayerTimesView({
  lang,
  onBack,
  extra,
}: {
  lang: Language;
  onBack: () => void;
  /** Optional extra block (e.g. the Ramadan link). */
  extra?: React.ReactNode;
}) {
  const t = getCopy(lang);
  const BackIcon = isRtl(lang) ? ArrowRight : ArrowLeft;
  const [location, setLocation] = useState<SavedLocation | null>(() => getSavedLocation());
  const [locating, setLocating] = useState(false);
  const [locError, setLocError] = useState(false);
  const [prefs, setPrefs] = useState(() => loadPrayerPrefs());
  const [now, setNow] = useState(() => new Date());
  const [heading, setHeading] = useState<number | null>(null);
  const [compassState, setCompassState] = useState<'off' | 'on' | 'unavailable'>('off');

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(id);
  }, []);

  const locate = async () => {
    setLocating(true);
    setLocError(false);
    const loc = await requestLocation();
    setLocating(false);
    if (loc) setLocation(loc);
    else setLocError(true);
  };

  const times = useMemo(
    () => (location ? calculatePrayerTimes(now, location.lat, location.lng, prefs) : null),
    // Recalculate when the day, place or settings change (not every 30 s tick).
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [location, prefs, now.toDateString()]
  );
  const next = times ? nextPrayer(times, now) : null;
  const qibla = location ? qiblaBearing(location.lat, location.lng) : null;

  const updatePrefs = (patch: Partial<typeof prefs>) => {
    const nextPrefs = { ...prefs, ...patch };
    setPrefs(nextPrefs);
    savePrayerPrefs(nextPrefs);
  };

  useEffect(() => {
    if (compassState !== 'on') return;
    const onOrient = (e: Event) => {
      const ev = e as OrientationEventWithCompass;
      if (typeof ev.webkitCompassHeading === 'number') setHeading(ev.webkitCompassHeading);
      else if (ev.absolute && typeof ev.alpha === 'number') setHeading((360 - ev.alpha) % 360);
    };
    window.addEventListener('deviceorientationabsolute', onOrient);
    window.addEventListener('deviceorientation', onOrient);
    const timer = setTimeout(() => setHeading((h) => {
      if (h === null) setCompassState('unavailable');
      return h;
    }), 3000);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('deviceorientationabsolute', onOrient);
      window.removeEventListener('deviceorientation', onOrient);
    };
  }, [compassState]);

  const enableCompass = async () => {
    const DOE = window.DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> } | undefined;
    if (!DOE) {
      setCompassState('unavailable');
      return;
    }
    if (typeof DOE.requestPermission === 'function') {
      try {
        if ((await DOE.requestPermission()) !== 'granted') {
          setCompassState('unavailable');
          return;
        }
      } catch {
        setCompassState('unavailable');
        return;
      }
    }
    setCompassState('on');
  };

  const methodLabel: Record<CalculationMethodId, string> = {
    mwl: t.prayerMethodMwl,
    isna: t.prayerMethodIsna,
    egypt: t.prayerMethodEgypt,
    makkah: t.prayerMethodMakkah,
    karachi: t.prayerMethodKarachi,
    jakim: t.prayerMethodJakim,
  };

  const arrowRotation = qibla === null ? 0 : heading === null ? qibla : qibla - heading;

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
        <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900">{t.prayerTitle}</h1>
      </div>

      {!location ? (
        <section className="rounded-3xl bg-white border border-slate-200 p-5 space-y-3">
          <p className="text-sm text-slate-700">{t.prayerNeedLocation}</p>
          {locError && <p className="text-xs font-semibold text-rose-800">{t.prayerLocationFailed}</p>}
          <button
            type="button"
            onClick={() => void locate()}
            disabled={locating}
            className="min-h-[48px] px-5 rounded-xl bg-teal-700 text-white text-sm font-bold inline-flex items-center gap-2 hover:bg-teal-800 disabled:opacity-50"
          >
            {locating ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : <LocateFixed className="w-4 h-4" aria-hidden="true" />}
            {t.prayerUseLocation}
          </button>
        </section>
      ) : (
        <>
          {next && (
            <section className="rounded-3xl bg-teal-700 text-white p-5 flex items-center justify-between gap-4">
              <div>
                <div className="text-xs text-teal-100">{t.prayerNext}</div>
                <div className="text-2xl font-extrabold">{prayerLabel(next.name, lang)}</div>
              </div>
              <div className="text-3xl font-extrabold tabular-nums" dir="ltr">
                {formatTime(next.at)}
              </div>
            </section>
          )}

          <section className="rounded-3xl bg-white border border-slate-200 p-5 space-y-1">
            {times &&
              PRAYER_ORDER.map((name) => (
                <div
                  key={name}
                  className={`flex items-center justify-between py-2.5 px-2 rounded-xl ${
                    next?.name === name ? 'bg-teal-50 font-extrabold text-teal-900' : 'text-slate-800'
                  } ${name === 'sunrise' ? 'text-slate-500 text-sm' : ''}`}
                >
                  <span>{prayerLabel(name, lang)}</span>
                  <span className="tabular-nums font-bold" dir="ltr">
                    {formatTime(times[name])}
                  </span>
                </div>
              ))}
            <div className="pt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
              <span dir="ltr">
                {t.prayerLocationLabel}: {location.lat.toFixed(3)}, {location.lng.toFixed(3)}
              </span>
              <button
                type="button"
                onClick={() => void locate()}
                disabled={locating}
                className="min-h-[36px] px-3 rounded-lg bg-slate-100 font-bold text-slate-700 inline-flex items-center gap-1.5 hover:bg-slate-200"
              >
                {locating ? <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" /> : <LocateFixed className="w-3.5 h-3.5" aria-hidden="true" />}
                {t.prayerUpdateLocation}
              </button>
            </div>
            {locError && <p className="text-xs font-semibold text-rose-800">{t.prayerLocationFailed}</p>}
          </section>

          <section className="rounded-3xl bg-white border border-slate-200 p-5 space-y-3">
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Compass className="w-5 h-5 text-teal-700" aria-hidden="true" />
              {t.qiblaTitle}
            </h2>
            <div className="flex flex-col items-center gap-3">
              <div className="relative w-44 h-44 rounded-full border-4 border-slate-200 bg-slate-50 flex items-center justify-center">
                <span className="absolute top-1.5 text-xs font-extrabold text-rose-700">N</span>
                <Navigation
                  className="w-16 h-16 text-teal-700 transition-transform duration-300"
                  style={{ transform: `rotate(${arrowRotation - 45}deg)` }}
                  aria-hidden="true"
                />
              </div>
              <div className="text-sm text-slate-700">
                {t.qiblaBearing}:{' '}
                <span className="font-extrabold text-slate-900 tabular-nums" dir="ltr">
                  {qibla?.toFixed(0)}°
                </span>
              </div>
              {compassState === 'off' && (
                <button
                  type="button"
                  onClick={() => void enableCompass()}
                  className="min-h-[44px] px-4 rounded-xl bg-slate-900 text-white text-sm font-bold hover:bg-slate-800"
                >
                  {t.qiblaEnableCompass}
                </button>
              )}
              {compassState === 'on' && heading !== null && <p className="text-xs text-slate-600">{t.qiblaCompassHint}</p>}
              {compassState === 'unavailable' && <p className="text-xs text-slate-600">{t.qiblaNoCompass}</p>}
            </div>
          </section>
        </>
      )}

      {extra}

      <section className="rounded-3xl bg-white border border-slate-200 p-5 space-y-3">
        <label className="block space-y-1">
          <span className="text-xs font-bold text-slate-700">{t.prayerMethod}</span>
          <select
            value={prefs.method}
            onChange={(e) => updatePrefs({ method: e.target.value as CalculationMethodId })}
            className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 bg-white text-sm"
          >
            {(Object.keys(CALCULATION_METHODS) as CalculationMethodId[]).map((id) => (
              <option key={id} value={id}>
                {methodLabel[id]}
              </option>
            ))}
          </select>
        </label>
        <label className="block space-y-1">
          <span className="text-xs font-bold text-slate-700">{t.prayerMadhab}</span>
          <select
            value={prefs.madhab}
            onChange={(e) => updatePrefs({ madhab: e.target.value as AsrMadhab })}
            className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 bg-white text-sm"
          >
            <option value="standard">{t.prayerMadhabStandard}</option>
            <option value="hanafi">{t.prayerMadhabHanafi}</option>
          </select>
        </label>
        <p className="text-xs text-slate-500">{t.prayerDisclaimer}</p>
      </section>
    </div>
  );
}
