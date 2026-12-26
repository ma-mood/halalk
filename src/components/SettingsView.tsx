import { useState } from 'react';
import { ACCOUNTS_ENABLED, isAdminEntry } from '../config/features';
import { AccountSection } from './AccountSection';
import { AdminMessagesPanel } from './AdminMessagesPanel';
import { ContactSection } from './ContactSection';
import { AdminSubscribersPanel } from './AdminSubscribersPanel';
import { PrivacyPolicyDialog } from './PrivacyPolicyDialog';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import {
  getSavedGeminiKey,
  maskGeminiKey,
  removeGeminiKey,
  saveGeminiKey,
} from '../lib/geminiKeyStorage';
import { getCopy, isRtl } from '../lib/i18n';
import { testUserGeminiKey } from '../services/geminiBrowserService';
import { loadNearbyAlertState, setNearbyAlertEnabled } from '../services/nearbyAlert';
import type { Language } from '../types/halal';
import { AdminPlacesPanel } from './AdminPlacesPanel';
import { AdminProductsPanel } from './AdminProductsPanel';
import { AdminReportsPanel } from './AdminReportsPanel';
import { TrialCounterBadge } from './TrialCounterBadge';

interface SettingsViewProps {
  lang: Language;
  onBack: () => void;
}

export function SettingsView({ lang, onBack }: SettingsViewProps) {
  const t = getCopy(lang);
  const BackIcon = isRtl(lang) ? ArrowRight : ArrowLeft;

  const [savedKey, setSavedKey] = useState<string>(() => getSavedGeminiKey());
  const [inputValue, setInputValue] = useState<string>(() => getSavedGeminiKey());
  const [showSecret, setShowSecret] = useState(false);
  const [showPolicy, setShowPolicy] = useState(false);
  const [nearbyAlert, setNearbyAlert] = useState(() => loadNearbyAlertState().enabled);
  const [testing, setTesting] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = inputValue.trim();
    if (!cleaned) {
      setFeedback({ type: 'error', text: t.settingsErrorInvalidKey });
      return;
    }
    const stored = saveGeminiKey(cleaned);
    setSavedKey(stored);
    setInputValue(stored);
    setFeedback({ type: 'success', text: t.settingsSavedOk });
  };

  const handleTest = async () => {
    const candidate = inputValue.trim() || savedKey;
    if (!candidate) {
      setFeedback({ type: 'error', text: t.settingsErrorInvalidKey });
      return;
    }
    setTesting(true);
    setFeedback(null);
    try {
      const result = await testUserGeminiKey(candidate);
      if (result.ok) {
        setFeedback({ type: 'success', text: t.settingsTestSuccess });
      } else {
        const msg =
          result.code === 'QUOTA_EXCEEDED'
            ? t.settingsErrorQuota
            : result.code === 'RATE_LIMIT'
            ? t.settingsErrorRateLimit
            : result.code === 'NETWORK_ERROR'
            ? t.settingsErrorNetwork
            : t.settingsErrorInvalidKey;
        setFeedback({ type: 'error', text: msg });
      }
    } finally {
      setTesting(false);
    }
  };

  const handleRemove = () => {
    removeGeminiKey();
    setSavedKey('');
    setInputValue('');
    setShowSecret(false);
    setFeedback({ type: 'success', text: t.settingsRemovedOk });
  };

  // ?admin opens a page of its own, sign-in first. The Gemini key field also looks
  // like a password field, so the two must never share a screen here.
  if (!ACCOUNTS_ENABLED && isAdminEntry()) {
    return (
      <div className="max-w-3xl mx-auto space-y-6">
        <AccountSection lang={lang} adminOnly />
        <AdminMessagesPanel lang={lang} />
        <AdminProductsPanel lang={lang} />
        <AdminReportsPanel lang={lang} />
        <AdminPlacesPanel lang={lang} />
        <ContactSection lang={lang} />
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="min-h-[44px] min-w-[44px] rounded-xl border border-slate-200 bg-white flex items-center justify-center hover:bg-slate-50 transition-colors"
            aria-label={t.backBtn}
          >
            <BackIcon className="w-5 h-5 text-slate-700" aria-hidden="true" />
          </button>
          <div>
            <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
              <KeyRound className="w-5 h-5 text-teal-700" aria-hidden="true" />
              <span>{t.settingsTitle}</span>
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 mt-0.5">{t.settingsSubtitle}</p>
          </div>
        </div>

        <TrialCounterBadge lang={lang} onOpenSettings={() => {}} />
      </div>

      {/* Key Input Card */}
      <form
        onSubmit={handleSave}
        className="rounded-3xl bg-white border border-slate-200 p-5 sm:p-6 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label htmlFor="gemini-api-key-input" className="text-sm font-bold text-slate-900">
            {t.settingsInputLabel}
          </label>
          {savedKey && (
            <span className="text-xs font-mono-code text-emerald-800 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-lg">
              {maskGeminiKey(savedKey)}
            </span>
          )}
        </div>

        <div className="relative">
          <input
            id="gemini-api-key-input"
            type={showSecret ? 'text' : 'password'}
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            placeholder={t.settingsInputPlaceholder}
            autoComplete="off"
            spellCheck={false}
            dir="ltr"
            className="w-full min-h-[48px] ps-4 pe-12 py-3 rounded-xl border border-slate-300 bg-slate-50/50 text-sm font-mono-code text-slate-900 focus:bg-white focus:border-teal-700 focus:outline-none text-left"
          />
          <button
            type="button"
            onClick={() => setShowSecret((prev) => !prev)}
            aria-label={showSecret ? 'Hide key' : 'Show key'}
            className="min-h-[40px] min-w-[40px] rounded-lg text-slate-500 hover:text-slate-800 flex items-center justify-center absolute top-1/2 -translate-y-1/2 end-1.5"
          >
            {showSecret ? (
              <EyeOff className="w-4 h-4" aria-hidden="true" />
            ) : (
              <Eye className="w-4 h-4" aria-hidden="true" />
            )}
          </button>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <button
            type="submit"
            disabled={!inputValue.trim()}
            className="min-h-[46px] flex-1 sm:flex-initial px-5 py-2.5 rounded-xl bg-teal-700 text-white text-sm font-bold hover:bg-teal-800 disabled:opacity-45 transition-colors"
          >
            {t.settingsSaveBtn}
          </button>

          <button
            type="button"
            disabled={testing || (!inputValue.trim() && !savedKey)}
            onClick={() => void handleTest()}
            className="min-h-[46px] flex-1 sm:flex-initial px-5 py-2.5 rounded-xl bg-slate-900 text-white text-sm font-bold hover:bg-slate-800 disabled:opacity-45 transition-colors flex items-center justify-center gap-2"
          >
            {testing && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
            <span>{testing ? t.settingsTestingBtn : t.settingsTestBtn}</span>
          </button>

          {savedKey && (
            <button
              type="button"
              onClick={handleRemove}
              className="min-h-[46px] px-4 py-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-sm font-bold hover:bg-rose-100 transition-colors flex items-center justify-center gap-1.5"
            >
              <Trash2 className="w-4 h-4" aria-hidden="true" />
              <span>{t.settingsRemoveBtn}</span>
            </button>
          )}
        </div>

        {feedback && (
          <div
            data-testid="settings-feedback"
            className={`rounded-2xl border p-3.5 text-xs sm:text-sm font-semibold flex items-start gap-2.5 ${
              feedback.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-rose-50 border-rose-200 text-rose-900'
            }`}
          >
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" aria-hidden="true" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" aria-hidden="true" />
            )}
            <span>{feedback.text}</span>
          </div>
        )}
      </form>

      {/* 4-step Visual Guide */}
      <section className="rounded-3xl bg-white border border-slate-200 p-5 sm:p-6 space-y-4">
        <h2 className="text-base font-bold text-slate-900">{t.settingsGuideTitle}</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <a
            href="https://aistudio.google.com/apikey"
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-2xl bg-teal-50 border border-teal-200 p-4 space-y-1.5 hover:bg-teal-100/70 transition-colors block"
          >
            <div className="text-sm font-bold text-teal-950 flex items-center justify-between gap-2">
              <span>{t.settingsStep1Title}</span>
              <ExternalLink className="w-4 h-4 text-teal-700 shrink-0" aria-hidden="true" />
            </div>
            <div dir="ltr" className="font-mono-code text-xs text-teal-800 break-all text-left">
              {t.settingsStep1Link}
            </div>
          </a>

          <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 flex items-center">
            <span className="text-sm font-bold text-slate-900">{t.settingsStep2Title}</span>
          </div>

          <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 flex items-center">
            <span className="text-sm font-bold text-slate-900">{t.settingsStep3Title}</span>
          </div>

          <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 flex items-center">
            <span className="text-sm font-bold text-slate-900">{t.settingsStep4Title}</span>
          </div>
        </div>
      </section>

      {/* Required Key-Sharing Warning */}
      <section className="rounded-2xl bg-amber-50 border border-amber-300 p-4 sm:p-5 flex items-start gap-3">
        <ShieldAlert className="w-5 h-5 text-amber-800 shrink-0 mt-0.5" aria-hidden="true" />
        <div className="space-y-1 text-xs sm:text-sm text-amber-950">
          <div className="font-extrabold">{t.settingsWarningTitle}</div>
          <p className="leading-relaxed">{t.settingsWarningText}</p>
        </div>
      </section>

      {/* Required Privacy Note */}
      <section className="rounded-2xl bg-slate-100 border border-slate-200 p-4 sm:p-5 space-y-1 text-xs sm:text-sm text-slate-700">
        <div className="font-bold text-slate-900">{t.settingsPrivacyTitle}</div>
        <p className="leading-relaxed">{t.settingsPrivacyText}</p>
        <button
          type="button"
          onClick={() => setShowPolicy(true)}
          className="text-teal-800 font-bold underline"
        >
          {t.accountReadPrivacy}
        </button>
      </section>
      {showPolicy && <PrivacyPolicyDialog lang={lang} onClose={() => setShowPolicy(false)} />}

      {/* In-app "new nearby places" alert switch */}
      <section className="rounded-3xl bg-white border border-slate-200 p-5 sm:p-6">
        <label className="flex items-start gap-3">
          <input
            type="checkbox"
            className="w-5 h-5 mt-0.5"
            checked={nearbyAlert}
            onChange={(e) => {
              setNearbyAlert(e.target.checked);
              setNearbyAlertEnabled(e.target.checked);
            }}
          />
          <span className="space-y-1">
            <span className="block text-sm font-bold text-slate-900">{t.nearbySettingTitle}</span>
            <span className="block text-xs text-slate-600">{t.nearbySettingDesc}</span>
          </span>
        </label>
      </section>

      <ContactSection lang={lang} />

      {ACCOUNTS_ENABLED && <AccountSection lang={lang} />}

      {/* Admin-only: "Contact us" inbox */}
      <AdminMessagesPanel lang={lang} />

      {/* Admin-only: products sent by users */}
      <AdminProductsPanel lang={lang} />

      {/* Admin-only: user reports review (renders nothing for regular users) */}
      <AdminReportsPanel lang={lang} />

      {/* Admin-only: "Verified by Halalk" places & announcements */}
      <AdminPlacesPanel lang={lang} />

      {/* Admin-only: users who opted in to updates (CSV export) */}
      {ACCOUNTS_ENABLED && <AdminSubscribersPanel lang={lang} />}
    </div>
  );
}
