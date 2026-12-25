import { useEffect, useState } from 'react';
import { Check, MessageSquareText, X } from 'lucide-react';
import { getCopy } from '../lib/i18n';
import type { PlaceRating } from '../lib/placeRatings';
import type { VerifiedPlace } from '../lib/verifiedPlaces';
import { listPendingRatings, reviewRating } from '../services/placeRatings';
import type { Language } from '../types/halal';
import { StarsRow } from './PlaceRatingsBlock';

/** Rendered by AdminPlacesPanel (already admin-checked); the rules are the real gate. */
export function AdminRatingsPanel({ lang, verifiedPlaces }: { lang: Language; verifiedPlaces: VerifiedPlace[] }) {
  const t = getCopy(lang);
  const [items, setItems] = useState<PlaceRating[]>([]);
  const [failed, setFailed] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    void listPendingRatings()
      .then(setItems)
      .catch(() => setFailed(true));
  }, []);

  const placeName = (id: string) => verifiedPlaces.find((p) => p.id === id)?.name ?? id;

  const decide = async (id: string, status: 'approved' | 'rejected') => {
    setBusyId(id);
    try {
      await reviewRating(id, status);
      setItems((prev) => prev.filter((r) => r.id !== id));
    } catch {
      setFailed(true);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section className="rounded-3xl bg-white border border-slate-200 p-5 sm:p-6 space-y-3">
      <div className="flex items-center gap-2">
        <MessageSquareText className="w-5 h-5 text-slate-600" aria-hidden="true" />
        <h2 className="text-base font-bold text-slate-900">
          {t.adminRatingsTitle} ({items.length})
        </h2>
      </div>
      <p className="text-xs text-slate-600">{t.adminRatingsHint}</p>
      {failed && <p className="text-xs font-semibold text-rose-800">{t.reportErrorFailed}</p>}
      {items.length === 0 && <p className="text-sm text-slate-500 text-center py-3">{t.adminRatingsEmpty}</p>}
      <ul className="space-y-2">
        {items.map((r) => (
          <li key={r.id} className="rounded-2xl border border-slate-200 p-3 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-bold text-slate-900 font-jp truncate">{placeName(r.placeId)}</span>
              <StarsRow value={r.stars} />
            </div>
            <p className="text-sm text-slate-700 whitespace-pre-wrap">{r.comment}</p>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={busyId === r.id}
                onClick={() => void decide(r.id, 'approved')}
                className="flex-1 min-h-[40px] rounded-xl bg-emerald-600 text-white text-xs font-bold flex items-center justify-center gap-1.5 disabled:opacity-50"
              >
                <Check className="w-4 h-4" aria-hidden="true" />
                {t.adminReportAccept}
              </button>
              <button
                type="button"
                disabled={busyId === r.id}
                onClick={() => void decide(r.id, 'rejected')}
                className="flex-1 min-h-[40px] rounded-xl bg-slate-100 text-slate-800 text-xs font-bold flex items-center justify-center gap-1.5 disabled:opacity-50"
              >
                <X className="w-4 h-4" aria-hidden="true" />
                {t.adminReportReject}
              </button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
