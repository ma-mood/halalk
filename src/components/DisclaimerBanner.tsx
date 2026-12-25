import { Info } from 'lucide-react';
import { getCopy } from '../lib/i18n';
import type { Language } from '../types/halal';

export function DisclaimerBanner({ lang }: { lang: Language }) {
  const t = getCopy(lang);
  return (
    <aside
      aria-label={t.disclaimerTitle}
      className="rounded-2xl border border-slate-200 bg-slate-50/90 p-4 text-slate-700"
    >
      <div className="flex items-start gap-3">
        <Info className="w-5 h-5 text-slate-500 shrink-0 mt-0.5" aria-hidden="true" />
        <div className="space-y-1">
          <p className="text-xs font-bold text-slate-800">{t.disclaimerTitle}</p>
          <p className="text-xs leading-relaxed text-slate-600">{t.disclaimerText}</p>
        </div>
      </div>
    </aside>
  );
}
