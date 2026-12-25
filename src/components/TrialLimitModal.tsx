import { BookOpen, FileText, KeyRound, ScanBarcode, Sparkles, X } from 'lucide-react';
import { getCopy } from '../lib/i18n';
import type { Language } from '../types/halal';

interface TrialLimitModalProps {
  open: boolean;
  reason?: string;
  lang: Language;
  onClose: () => void;
  onSetupKey: () => void;
  onUseManual: () => void;
  onUseBarcode: () => void;
  onUseLearnGuide: () => void;
}

export function TrialLimitModal({
  open,
  reason,
  lang,
  onClose,
  onSetupKey,
  onUseManual,
  onUseBarcode,
  onUseLearnGuide,
}: TrialLimitModalProps) {
  if (!open) return null;
  const t = getCopy(lang);
  const isDailyCap = reason === 'DAILY_CAP_REACHED' || reason === 'IP_DAILY_CAP_REACHED';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isDailyCap ? t.trialSheetDailyCapTitle : t.trialSheetTitle}
      data-testid="trial-limit-modal"
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-3xl p-6 max-h-[90vh] overflow-y-auto shadow-2xl space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-amber-100 text-amber-800 flex items-center justify-center shrink-0">
              <Sparkles className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-lg font-extrabold text-slate-900">
                {isDailyCap ? t.trialSheetDailyCapTitle : t.trialSheetTitle}
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.closeBtn}
            className="min-h-[40px] min-w-[40px] rounded-xl bg-slate-100 flex items-center justify-center hover:bg-slate-200 transition-colors shrink-0"
          >
            <X className="w-5 h-5 text-slate-700" aria-hidden="true" />
          </button>
        </div>

        {/* Honest disclosure */}
        <div className="rounded-2xl bg-amber-50 border border-amber-200 p-4 text-sm font-semibold text-amber-950 leading-relaxed">
          {t.trialSheetHonestNote}
        </div>

        {/* What the key is & why it's needed */}
        <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 space-y-1.5">
          <h3 className="text-sm font-bold text-slate-900">{t.trialSheetWhatIsKeyTitle}</h3>
          <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
            {t.trialSheetWhatIsKeyDesc}
          </p>
        </div>

        {/* Primary CTA: Set up key (1 minute) */}
        <button
          type="button"
          onClick={onSetupKey}
          className="min-h-[52px] w-full px-5 py-3 rounded-2xl bg-teal-700 text-white text-sm sm:text-base font-bold hover:bg-teal-800 transition-colors flex items-center justify-center gap-2 shadow-sm"
        >
          <KeyRound className="w-5 h-5" aria-hidden="true" />
          <span>{t.trialSheetSetupCta}</span>
        </button>

        {/* No-AI free alternatives */}
        <div className="space-y-2.5 pt-2 border-t border-slate-100">
          <p className="text-xs font-bold text-slate-600">{t.trialSheetNoAiTitle}</p>
          <div className="grid grid-cols-1 gap-2">
            <button
              type="button"
              onClick={onUseManual}
              className="min-h-[44px] w-full px-4 py-2.5 rounded-xl bg-slate-50 border border-slate-200 hover:bg-slate-100 text-start text-xs sm:text-sm font-semibold text-slate-800 flex items-center gap-2.5"
            >
              <FileText className="w-4 h-4 text-teal-700 shrink-0" aria-hidden="true" />
              <span>{t.trialSheetAltManual}</span>
            </button>
            <button
              type="button"
              onClick={onUseBarcode}
              className="min-h-[44px] w-full px-4 py-2.5 rounded-xl bg-slate-50 border border-slate-200 hover:bg-slate-100 text-start text-xs sm:text-sm font-semibold text-slate-800 flex items-center gap-2.5"
            >
              <ScanBarcode className="w-4 h-4 text-teal-700 shrink-0" aria-hidden="true" />
              <span>{t.trialSheetAltBarcode}</span>
            </button>
            <button
              type="button"
              onClick={onUseLearnGuide}
              className="min-h-[44px] w-full px-4 py-2.5 rounded-xl bg-slate-50 border border-slate-200 hover:bg-slate-100 text-start text-xs sm:text-sm font-semibold text-slate-800 flex items-center gap-2.5"
            >
              <BookOpen className="w-4 h-4 text-teal-700 shrink-0" aria-hidden="true" />
              <span>{t.trialSheetAltLearnGuide}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
