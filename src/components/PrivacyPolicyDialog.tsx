import { ShieldCheck, X } from 'lucide-react';
import { PRIVACY_POLICY } from '../data/privacyPolicy';
import { getCopy } from '../lib/i18n';
import { PRIVACY_POLICY_VERSION } from '../lib/userProfile';
import type { Language } from '../types/halal';

/** Full-screen in-app privacy policy (draft for owner review). */
export function PrivacyPolicyDialog({ lang, onClose }: { lang: Language; onClose: () => void }) {
  const t = getCopy(lang);
  const policy = PRIVACY_POLICY[lang];
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="privacy-policy-title"
      className="fixed inset-0 z-[60] bg-slate-900/50 flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <div className="w-full sm:max-w-2xl max-h-[94vh] overflow-y-auto bg-white rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <h2 id="privacy-policy-title" className="text-lg font-extrabold text-slate-900 flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-teal-700" aria-hidden="true" />
            {policy.title}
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
        <p className="text-xs font-semibold text-slate-500">
          {policy.updatedNote} <span className="font-mono-code" dir="ltr">({PRIVACY_POLICY_VERSION})</span>
        </p>
        {policy.sections.map((section) => (
          <section key={section.title} className="space-y-1.5">
            <h3 className="text-sm font-bold text-slate-900">{section.title}</h3>
            <ul className="list-disc ps-5 space-y-1 text-sm text-slate-700 leading-relaxed">
              {section.body.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </section>
        ))}
        <button
          type="button"
          onClick={onClose}
          className="w-full min-h-[44px] rounded-xl bg-slate-900 text-white text-sm font-bold hover:bg-slate-800"
        >
          {t.closeBtn}
        </button>
      </div>
    </div>
  );
}
