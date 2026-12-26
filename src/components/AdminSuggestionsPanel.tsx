import { useEffect, useState } from 'react';
import { Check, Inbox, Loader2, MapPin, RefreshCw, X } from 'lucide-react';
import { buildGoogleMapsPinUrl } from '../lib/halalMapLogic';
import { getCopy } from '../lib/i18n';
import { isSameAsVerified, type PlaceSuggestion } from '../lib/placeSuggestions';
import type { VerifiedPlace } from '../lib/verifiedPlaces';
import {
  approveSuggestion,
  listPendingSuggestions,
  rejectSuggestion,
} from '../services/placeSuggestions';
import type { Language } from '../types/halal';
import { verifiedPlaceTypeLabel } from './AdminPlacesPanel';
import { LocationPicker } from './LocationPicker';

/**
 * Pending place suggestions. Rendered by AdminPlacesPanel, which already
 * checked the admin claim; the Firestore rules are the real gate.
 */
export function AdminSuggestionsPanel({
  lang,
  verifiedPlaces,
  onApproved,
}: {
  lang: Language;
  verifiedPlaces: VerifiedPlace[];
  onApproved: () => void;
}) {
  const t = getCopy(lang);
  const [items, setItems] = useState<PlaceSuggestion[]>([]);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Suggestions sent as a short link only: the admin sets the spot here before approving.
  const setPoint = (id: string, lat: number, lng: number) =>
    setItems((prev) => prev.map((x) => (x.id === id ? { ...x, lat, lng } : x)));
  const [linkOnlyIds, setLinkOnlyIds] = useState<string[]>([]);

  const load = async () => {
    setLoading(true);
    setFailed(false);
    try {
      const list = await listPendingSuggestions();
      setItems(list);
      setLinkOnlyIds(list.filter((s) => s.lat === null).map((s) => s.id));
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const decide = async (s: PlaceSuggestion, approve: boolean) => {
    setBusyId(s.id);
    setFailed(false);
    try {
      if (approve) {
        await approveSuggestion(s);
        onApproved();
      } else {
        await rejectSuggestion(s.id);
      }
      setItems((prev) => prev.filter((x) => x.id !== s.id));
    } catch {
      setFailed(true);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section className="rounded-3xl bg-white border border-slate-200 p-5 sm:p-6 space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Inbox className="w-5 h-5 text-slate-600" aria-hidden="true" />
          <h2 className="text-base font-bold text-slate-900">
            {t.adminSuggestionsTitle} ({items.length})
          </h2>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          aria-label={t.adminReportsRefresh}
          className="min-h-[40px] min-w-[40px] rounded-xl bg-slate-100 flex items-center justify-center hover:bg-slate-200"
        >
          {loading ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : <RefreshCw className="w-4 h-4" aria-hidden="true" />}
        </button>
      </div>
      <p className="text-xs text-slate-600">{t.adminSuggestionsHint}</p>

      {failed && <p className="text-xs font-semibold text-rose-800">{t.reportErrorFailed}</p>}
      {!loading && items.length === 0 && (
        <p className="text-sm text-slate-500 text-center py-4">{t.adminSuggestionsEmpty}</p>
      )}

      <ul className="space-y-3">
        {items.map((s) => {
          const duplicate = verifiedPlaces.some((p) => isSameAsVerified(s, p));
          return (
            <li key={s.id} className="rounded-2xl border border-slate-200 p-4 space-y-2">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="px-2 py-0.5 rounded-md bg-teal-50 border border-teal-200 text-teal-900 font-bold">
                  {verifiedPlaceTypeLabel(s.type, lang)}
                </span>
                <span className="text-slate-500">
                  {s.createdAt && new Date(s.createdAt).toLocaleString(lang === 'ar' ? 'ar-EG' : 'en-US')}
                </span>
              </div>
              <p className="text-sm font-bold text-slate-900 font-jp">{s.name}</p>
              {s.address && <p className="text-xs text-slate-600">{s.address}</p>}
              {s.note && <p className="text-sm text-slate-700 whitespace-pre-wrap">{s.note}</p>}
              {(s.mapLink || (s.lat !== null && s.lng !== null)) && (
                <a
                  href={s.mapLink ?? buildGoogleMapsPinUrl(s.lat!, s.lng!)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-teal-800 hover:underline"
                >
                  <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
                  {t.adminSuggestionOpenMap}
                </a>
              )}
              {linkOnlyIds.includes(s.id) && (
                <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 space-y-2">
                  <p className="text-xs font-semibold text-amber-900">{t.adminSuggestionNeedsLocation}</p>
                  <LocationPicker
                    lang={lang}
                    value={s.lat !== null && s.lng !== null ? { lat: s.lat, lng: s.lng } : null}
                    onChange={(p) => setPoint(s.id, p.lat, p.lng)}
                  />
                </div>
              )}
              {duplicate && <p className="text-xs font-semibold text-amber-800">{t.adminSuggestionDuplicate}</p>}
              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  disabled={busyId === s.id || s.lat === null}
                  onClick={() => void decide(s, true)}
                  className="flex-1 min-h-[44px] rounded-xl bg-emerald-600 text-white text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-emerald-700 disabled:opacity-50"
                >
                  <Check className="w-4 h-4" aria-hidden="true" />
                  {t.adminSuggestionApprove}
                </button>
                <button
                  type="button"
                  disabled={busyId === s.id}
                  onClick={() => void decide(s, false)}
                  className="flex-1 min-h-[44px] rounded-xl bg-slate-100 text-slate-800 text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-slate-200 disabled:opacity-50"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                  {t.adminSuggestionReject}
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
