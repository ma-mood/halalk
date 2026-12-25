import { useEffect, useState } from 'react';
import { Loader2, Star } from 'lucide-react';
import { getCopy } from '../lib/i18n';
import { RATING_COMMENT_MAX, summarizeRatings, visibleComments, type PlaceRating } from '../lib/placeRatings';
import { fetchApprovedRatings, fetchMyRating, submitRating } from '../services/placeRatings';
import type { Language } from '../types/halal';

export function StarsRow({ value, size = 'w-4 h-4' }: { value: number; size?: string }) {
  return (
    <span className="inline-flex items-center gap-0.5" dir="ltr" aria-hidden="true">
      {[1, 2, 3, 4, 5].map((n) => (
        <Star key={n} className={`${size} ${n <= Math.round(value) ? 'text-amber-500 fill-amber-400' : 'text-slate-300'}`} />
      ))}
    </span>
  );
}

/** Ratings of one "Verified by Halalk" place: average, approved comments, and the user's own rating. */
export function PlaceRatingsBlock({ lang, placeId }: { lang: Language; placeId: string }) {
  const t = getCopy(lang);
  const [ratings, setRatings] = useState<PlaceRating[]>([]);
  const [mine, setMine] = useState<PlaceRating | null>(null);
  const [stars, setStars] = useState(0);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    let cancelled = false;
    setMessage(null);
    void fetchApprovedRatings(placeId)
      .then((list) => !cancelled && setRatings(list))
      .catch(() => {});
    void fetchMyRating(placeId)
      .then((r) => {
        if (cancelled || !r) return;
        setMine(r);
        setStars(r.stars);
        setComment(r.comment);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [placeId]);

  const summary = summarizeRatings(ratings);
  const comments = visibleComments(ratings);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!stars) {
      setMessage({ ok: false, text: t.ratingsPickStars });
      return;
    }
    setBusy(true);
    const res = await submitRating(placeId, stars, comment);
    setBusy(false);
    if (!res.ok) {
      setMessage({ ok: false, text: res.error === 'rate_limited' ? t.ratingsErrRate : t.reportErrorFailed });
      return;
    }
    setMine(res.rating);
    setMessage({ ok: true, text: res.rating.status === 'pending' ? t.ratingsYourPending : t.ratingsSaved });
    setRatings(await fetchApprovedRatings(placeId).catch(() => ratings));
  };

  return (
    <div className="space-y-3 pt-2 border-t border-slate-100">
      <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
        <span>{t.ratingsTitle}</span>
        {summary.count > 0 ? (
          <span className="inline-flex items-center gap-1.5 text-xs text-slate-700">
            <StarsRow value={summary.average} />
            <span className="tabular-nums font-extrabold" dir="ltr">
              {summary.average.toFixed(1)}
            </span>
            <span className="text-slate-500">({summary.count})</span>
          </span>
        ) : (
          <span className="text-xs font-normal text-slate-500">{t.ratingsNone}</span>
        )}
      </div>

      {comments.length > 0 && (
        <ul className="space-y-2">
          {comments.map((r) => (
            <li key={r.id} className="rounded-xl bg-slate-50 border border-slate-100 p-2.5 space-y-1">
              <StarsRow value={r.stars} size="w-3 h-3" />
              <p className="text-xs text-slate-700 whitespace-pre-wrap">{r.comment}</p>
            </li>
          ))}
        </ul>
      )}

      <form onSubmit={submit} className="space-y-2">
        <div className="text-xs font-bold text-slate-700">{t.ratingsYourRating}</div>
        <div className="flex gap-1" dir="ltr" role="radiogroup" aria-label={t.ratingsYourRating}>
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              type="button"
              role="radio"
              aria-checked={stars === n}
              aria-label={`${n} ${t.ratingsStarLabel}`}
              onClick={() => setStars(n)}
              className="min-h-[40px] min-w-[40px] rounded-lg flex items-center justify-center hover:bg-amber-50"
            >
              <Star className={`w-6 h-6 ${n <= stars ? 'text-amber-500 fill-amber-400' : 'text-slate-300'}`} aria-hidden="true" />
            </button>
          ))}
        </div>
        <textarea
          value={comment}
          maxLength={RATING_COMMENT_MAX}
          onChange={(e) => setComment(e.target.value)}
          placeholder={t.ratingsComment}
          className="w-full min-h-[60px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm focus:border-teal-700 focus:outline-none"
        />
        <p className="text-[11px] text-slate-500">{t.ratingsPendingNote}</p>
        {mine?.status === 'pending' && !message && <p className="text-xs text-amber-800">{t.ratingsYourPending}</p>}
        {message && (
          <p className={`text-xs font-semibold ${message.ok ? 'text-emerald-800' : 'text-rose-800'}`}>{message.text}</p>
        )}
        <button
          type="submit"
          disabled={busy}
          className="w-full min-h-[44px] rounded-xl bg-amber-500 text-amber-950 text-sm font-bold hover:bg-amber-400 disabled:opacity-50 flex items-center justify-center gap-2"
        >
          {busy && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
          {t.ratingsSubmit}
        </button>
      </form>
    </div>
  );
}
