import { useEffect, useState } from 'react';
import { Check, Inbox, Loader2, RefreshCw, X } from 'lucide-react';
import { onAuthStateChanged } from 'firebase/auth';
import { auth } from '../firebase';
import { getCopy } from '../lib/i18n';
import type { ReportReason } from '../lib/reportValidation';
import {
  isCurrentUserAdmin,
  listOpenReports,
  reviewReport,
  type ProductReport,
} from '../services/reports';
import type { Language } from '../types/halal';
import { verdictBadgeStyle } from './HomeView';

/**
 * Admin-only list of open user reports. Renders nothing for everyone else.
 * The Firestore rules are the real gate: a non-admin cannot list reports.
 */
export function AdminReportsPanel({ lang }: { lang: Language }) {
  const t = getCopy(lang);
  const [isAdmin, setIsAdmin] = useState(false);
  const [reports, setReports] = useState<ProductReport[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const reasonLabel: Record<ReportReason, string> = {
    wrong_verdict: t.reportReasonWrongVerdict,
    ingredients_changed: t.reportReasonIngredientsChanged,
    halal_logo: t.reportReasonHalalLogo,
    other: t.reportReasonOther,
  };

  const load = async () => {
    setLoading(true);
    setError(false);
    try {
      setReports(await listOpenReports());
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    return onAuthStateChanged(auth, async () => {
      const admin = await isCurrentUserAdmin();
      setIsAdmin(admin);
      if (admin) void load();
    });
  }, []);

  if (!isAdmin) return null;

  const decide = async (id: string, status: 'accepted' | 'rejected') => {
    setBusyId(id);
    try {
      await reviewReport(id, status);
      setReports((prev) => prev.filter((r) => r.id !== id));
    } catch {
      setError(true);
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
            {t.adminReportsTitle} ({reports.length})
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
      <p className="text-xs text-slate-600">{t.adminReportsHint}</p>

      {error && <p className="text-xs font-semibold text-rose-800">{t.reportErrorFailed}</p>}
      {!loading && reports.length === 0 && (
        <p className="text-sm text-slate-500 text-center py-4">{t.adminReportsEmpty}</p>
      )}

      <ul className="space-y-3">
        {reports.map((r) => {
          const badge = verdictBadgeStyle(r.product_verdict, lang);
          return (
            <li key={r.id} className="rounded-2xl border border-slate-200 p-4 space-y-2">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="font-mono-code font-bold">{r.barcode}</span>
                <span className={`px-2 py-0.5 rounded-md border ${badge.cls}`}>{badge.label}</span>
                <span className="text-slate-500">
                  {r.created_at && new Date(r.created_at).toLocaleString(lang === 'ar' ? 'ar-EG' : 'en-US')}
                </span>
              </div>
              <p className="text-sm font-semibold text-slate-900">{reasonLabel[r.reason] ?? r.reason}</p>
              {r.note && <p className="text-sm text-slate-700 whitespace-pre-wrap">{r.note}</p>}
              {r.photo && (
                <img src={r.photo} alt={r.barcode} className="w-full max-h-96 object-contain rounded-xl border border-slate-200" />
              )}
              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  disabled={busyId === r.id}
                  onClick={() => void decide(r.id, 'accepted')}
                  className="flex-1 min-h-[44px] rounded-xl bg-emerald-600 text-white text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-emerald-700 disabled:opacity-50"
                >
                  <Check className="w-4 h-4" aria-hidden="true" />
                  {t.adminReportAccept}
                </button>
                <button
                  type="button"
                  disabled={busyId === r.id}
                  onClick={() => void decide(r.id, 'rejected')}
                  className="flex-1 min-h-[44px] rounded-xl bg-slate-100 text-slate-800 text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-slate-200 disabled:opacity-50"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                  {t.adminReportReject}
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
