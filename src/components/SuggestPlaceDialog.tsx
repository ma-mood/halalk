import { useState } from 'react';
import { Loader2, LocateFixed, Send, X } from 'lucide-react';
import { getCopy } from '../lib/i18n';
import {
  SUGGESTION_PLACE_TYPES,
  emptySuggestionInput,
  type SuggestionFormInput,
  type SuggestionPlaceType,
} from '../lib/placeSuggestions';
import { submitPlaceSuggestion } from '../services/placeSuggestions';
import type { Language } from '../types/halal';
import { verifiedPlaceTypeLabel } from './AdminPlacesPanel';

const inputCls =
  'w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 focus:border-teal-700 focus:outline-none';

/** Lets any user suggest a place. It stays private (pending) until the admin approves it. */
export function SuggestPlaceDialog({
  lang,
  onClose,
  onSent,
}: {
  lang: Language;
  onClose: () => void;
  onSent: () => void;
}) {
  const t = getCopy(lang);
  const [form, setForm] = useState<SuggestionFormInput>(emptySuggestionInput);
  const [busy, setBusy] = useState(false);
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const set = <K extends keyof SuggestionFormInput>(key: K, value: SuggestionFormInput[K]) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  const useMyLocation = () => {
    if (!navigator.geolocation) {
      setError(t.adminPlaceLocationFailed);
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        setForm((prev) => ({
          ...prev,
          lat: pos.coords.latitude.toFixed(6),
          lng: pos.coords.longitude.toFixed(6),
        }));
      },
      () => {
        setLocating(false);
        setError(t.adminPlaceLocationFailed);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const res = await submitPlaceSuggestion(form);
    setBusy(false);
    if (res.ok) {
      onSent();
      return;
    }
    switch (res.error) {
      case 'name_required':
      case 'name_too_long':
      case 'bad_type':
        setError(t.adminPlaceErrName);
        break;
      case 'coords_required':
      case 'bad_coords':
        setError(t.adminPlaceErrCoords);
        break;
      case 'address_too_long':
        setError(t.adminPlaceErrTooLong);
        break;
      case 'note_too_long':
        setError(t.suggestPlaceErrNote);
        break;
      case 'rate_limited':
        setError(t.suggestPlaceErrRate);
        break;
      default:
        setError(t.reportErrorFailed);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="suggest-place-title"
      className="fixed inset-0 z-50 bg-slate-900/50 flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <form
        onSubmit={submit}
        className="w-full sm:max-w-md max-h-[92vh] overflow-y-auto bg-white rounded-t-3xl sm:rounded-3xl p-5 space-y-3"
      >
        <div className="flex items-center justify-between gap-3">
          <h2 id="suggest-place-title" className="text-base font-extrabold text-slate-900">
            {t.suggestPlaceTitle}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.closeBtn}
            className="min-h-[40px] min-w-[40px] rounded-xl bg-slate-100 flex items-center justify-center hover:bg-slate-200"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
        <p className="text-xs text-slate-600">{t.suggestPlaceHint}</p>

        <label className="block space-y-1">
          <span className="text-xs font-bold text-slate-700">{t.adminPlaceName}</span>
          <input className={inputCls} value={form.name} maxLength={200} onChange={(e) => set('name', e.target.value)} />
        </label>
        <label className="block space-y-1">
          <span className="text-xs font-bold text-slate-700">{t.adminPlaceType}</span>
          <select className={inputCls} value={form.type} onChange={(e) => set('type', e.target.value as SuggestionPlaceType)}>
            {SUGGESTION_PLACE_TYPES.map((type) => (
              <option key={type} value={type}>
                {verifiedPlaceTypeLabel(type, lang)}
              </option>
            ))}
          </select>
        </label>
        <label className="block space-y-1">
          <span className="text-xs font-bold text-slate-700">{t.adminPlaceAddress}</span>
          <input className={inputCls} value={form.address} maxLength={300} onChange={(e) => set('address', e.target.value)} />
        </label>
        <div className="grid grid-cols-2 gap-2">
          <label className="block space-y-1">
            <span className="text-xs font-bold text-slate-700">{t.adminPlaceLat}</span>
            <input className={inputCls} inputMode="decimal" dir="ltr" value={form.lat} onChange={(e) => set('lat', e.target.value)} />
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-bold text-slate-700">{t.adminPlaceLng}</span>
            <input className={inputCls} inputMode="decimal" dir="ltr" value={form.lng} onChange={(e) => set('lng', e.target.value)} />
          </label>
        </div>
        <button
          type="button"
          onClick={useMyLocation}
          disabled={locating}
          className="min-h-[40px] px-3 rounded-xl bg-white border border-slate-300 text-xs font-bold text-slate-800 inline-flex items-center gap-1.5 hover:bg-slate-50 disabled:opacity-50"
        >
          {locating ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : <LocateFixed className="w-4 h-4" aria-hidden="true" />}
          {t.adminPlaceUseMyLocation}
        </button>
        <label className="block space-y-1">
          <span className="text-xs font-bold text-slate-700">{t.suggestPlaceNote}</span>
          <textarea
            className={`${inputCls} min-h-[72px]`}
            value={form.note}
            maxLength={500}
            placeholder={t.suggestPlaceNotePlaceholder}
            onChange={(e) => set('note', e.target.value)}
          />
        </label>

        {error && <p className="text-xs font-semibold text-rose-800">{error}</p>}

        <button
          type="submit"
          disabled={busy}
          className="w-full min-h-[48px] rounded-xl bg-teal-700 text-white text-sm font-bold hover:bg-teal-800 disabled:opacity-50 flex items-center justify-center gap-2"
        >
          {busy ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : <Send className="w-4 h-4" aria-hidden="true" />}
          {t.suggestPlaceSend}
        </button>
      </form>
    </div>
  );
}
