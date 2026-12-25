import { useEffect, useState } from 'react';
import { KeyRound, Sparkles } from 'lucide-react';
import { GEMINI_KEY_CHANGED_EVENT, hasSavedGeminiKey } from '../lib/geminiKeyStorage';
import { getCopy } from '../lib/i18n';
import {
  TRIAL_STATUS_CHANGED_EVENT,
  getCachedTrialStatus,
  refreshTrialStatus,
} from '../services/geminiClient';
import type { Language } from '../types/halal';

interface TrialCounterBadgeProps {
  lang: Language;
  onOpenSettings: () => void;
  compact?: boolean;
}

export function TrialCounterBadge({
  lang,
  onOpenSettings,
  compact = false,
}: TrialCounterBadgeProps) {
  const t = getCopy(lang);
  const [status, setStatus] = useState(() => getCachedTrialStatus());
  const [hasKey, setHasKey] = useState(() => hasSavedGeminiKey());

  useEffect(() => {
    const sync = () => {
      setHasKey(hasSavedGeminiKey());
      setStatus(getCachedTrialStatus());
    };
    window.addEventListener(GEMINI_KEY_CHANGED_EVENT, sync);
    window.addEventListener(TRIAL_STATUS_CHANGED_EVENT, sync);
    void refreshTrialStatus();
    return () => {
      window.removeEventListener(GEMINI_KEY_CHANGED_EVENT, sync);
      window.removeEventListener(TRIAL_STATUS_CHANGED_EVENT, sync);
    };
  }, []);

  if (hasKey) {
    return (
      <button
        type="button"
        data-testid="trial-counter-badge"
        onClick={onOpenSettings}
        className={`rounded-xl border border-emerald-300 bg-emerald-50 text-emerald-900 font-bold hover:bg-emerald-100 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap ${
          compact ? 'min-h-[36px] px-2.5 py-1 text-[11px]' : 'min-h-[38px] px-3 py-1.5 text-xs'
        }`}
      >
        <KeyRound className="w-3.5 h-3.5 text-emerald-700 shrink-0" aria-hidden="true" />
        <span>{t.trialBadgeOwnKey}</span>
      </button>
    );
  }

  const exhausted = status.remaining <= 0 || status.dailyCapReached || status.ipCapReached;
  const label = exhausted
    ? t.trialBadgeExhausted
    : t.trialBadgeLeft
        .replace('{remaining}', String(status.remaining))
        .replace('{limit}', String(status.limit));

  return (
    <button
      type="button"
      data-testid="trial-counter-badge"
      onClick={onOpenSettings}
      className={`rounded-xl border font-bold transition-colors inline-flex items-center gap-1.5 whitespace-nowrap ${
        exhausted
          ? 'border-amber-300 bg-amber-50 text-amber-950 hover:bg-amber-100'
          : 'border-teal-200 bg-teal-50 text-teal-900 hover:bg-teal-100'
      } ${compact ? 'min-h-[36px] px-2.5 py-1 text-[11px]' : 'min-h-[38px] px-3 py-1.5 text-xs'}`}
    >
      <Sparkles className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </button>
  );
}
