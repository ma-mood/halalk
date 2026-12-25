import { useEffect, useState } from 'react';
import { Download, Loader2, Mail } from 'lucide-react';
import { onAuthStateChanged } from 'firebase/auth';
import { auth } from '../firebase';
import { getCopy } from '../lib/i18n';
import { profilesToCsv, type UserProfile } from '../lib/userProfile';
import { listOptedInProfiles } from '../services/account';
import { isCurrentUserAdmin } from '../services/reports';
import type { Language } from '../types/halal';

/** Admin-only: count + CSV export of users who opted in to updates. */
export function AdminSubscribersPanel({ lang }: { lang: Language }) {
  const t = getCopy(lang);
  const [isAdmin, setIsAdmin] = useState(false);
  const [list, setList] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    return onAuthStateChanged(auth, async () => {
      const admin = await isCurrentUserAdmin();
      setIsAdmin(admin);
      if (!admin) return;
      setLoading(true);
      setFailed(false);
      try {
        setList(await listOptedInProfiles());
      } catch {
        setFailed(true);
      } finally {
        setLoading(false);
      }
    });
  }, []);

  if (!isAdmin) return null;

  const download = () => {
    const blob = new Blob(['﻿' + profilesToCsv(list)], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `halalk-subscribers-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <section className="rounded-3xl bg-white border border-slate-200 p-5 sm:p-6 space-y-3">
      <div className="flex items-center gap-2">
        <Mail className="w-5 h-5 text-slate-600" aria-hidden="true" />
        <h2 className="text-base font-bold text-slate-900">
          {t.adminSubscribersTitle} ({loading ? '…' : list.length})
        </h2>
      </div>
      <p className="text-xs text-slate-600">{t.adminSubscribersHint}</p>
      {failed && <p className="text-xs font-semibold text-rose-800">{t.reportErrorFailed}</p>}
      <button
        type="button"
        disabled={loading || list.length === 0}
        onClick={download}
        className="min-h-[44px] px-4 rounded-xl bg-slate-900 text-white text-sm font-bold inline-flex items-center gap-2 hover:bg-slate-800 disabled:opacity-50"
      >
        {loading ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : <Download className="w-4 h-4" aria-hidden="true" />}
        {t.adminSubscribersExport}
      </button>
    </section>
  );
}
