import { useState } from 'react';
import type { User } from 'firebase/auth';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Award,
  BadgeCheck,
  Camera,
  Star,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Globe,
  HelpCircle,
  Loader2,
  Mail,
  MessageSquare,
  PackagePlus,
  ShieldAlert,
  ThumbsDown,
  ThumbsUp,
  X,
  XCircle,
} from 'lucide-react';
import { getUserContributionsCount } from '../lib/barcodeContrib';
import { ACCOUNTS_ENABLED } from '../config/features';
import { signInWithGoogle } from '../firebase';
import { getCopy, isRtl } from '../lib/i18n';
import { RULES_TABLE } from '../lib/judge';
import { identifyHalalCertifier } from '../lib/halalCertifiers';
import { ReportWithPhotoDialog } from './ReportWithPhotoDialog';
import {
  ClientApiError,
  isTrialBlockedCode,
  verifySuspiciousSource,
} from '../services/geminiClient';
import {
  confirmCachedProduct,
  reportCachedProductIncorrect,
} from '../services/productCache';
import type {
  CachedProduct,
  EvaluatedIngredient,
  IngredientStatus,
  Language,
  OnlineVerificationResult,
  RuleEntry,
  ScanHistoryItem,
  VerdictType,
} from '../types/halal';
import { AddProductDialog } from './AddProductDialog';
import { DisclaimerBanner } from './DisclaimerBanner';
import { GuideDetailModal } from './EducationalGuideView';
import { TrialCounterBadge } from './TrialCounterBadge';

interface ResultViewProps {
  lang: Language;
  currentUser: User | null;
  scanItem: ScanHistoryItem;
  cachedProduct?: CachedProduct;
  isStale?: boolean;
  fromCache?: boolean;
  isNewContribution?: boolean;
  favorites: string[];
  onToggleFavorite: (ruleId: string) => void;
  /** Product (barcode) favourites: shown only when the result has a barcode. */
  isProductFavorite?: boolean;
  onToggleProductFavorite?: () => void;
  onUpdateCachedProduct: (updated: CachedProduct) => void;
  onOpenRestaurantMode?: (dishName?: string) => void;
  onTrialExhausted?: (reason?: string) => void;
  onOpenSettings?: () => void;
  onBack: () => void;
}

function getVerdictTheme(verdict: VerdictType, lang: Language) {
  const t = getCopy(lang);
  switch (verdict) {
    case 'haram':
      return {
        banner: 'bg-rose-600 text-white border-rose-700',
        title: t.verdictHaram,
        Icon: XCircle,
      };
    case 'suspicious_high':
      return {
        banner: 'bg-amber-400 text-slate-950 border-amber-500',
        title: t.verdictSuspiciousHigh,
        Icon: ShieldAlert,
      };
    case 'suspicious_low':
      return {
        banner: 'bg-yellow-300 text-slate-950 border-yellow-400',
        title: t.verdictSuspiciousLow,
        Icon: AlertTriangle,
      };
    case 'halal':
      return {
        banner: 'bg-emerald-600 text-white border-emerald-700',
        title: t.verdictHalal,
        Icon: CheckCircle2,
      };
    case 'unknown':
      return {
        banner: 'bg-slate-600 text-white border-slate-700',
        title: t.verdictUnknown,
        Icon: HelpCircle,
      };
  }
}

function getIngredientChip(status: IngredientStatus, lang: Language) {
  const t = getCopy(lang);
  switch (status) {
    case 'haram':
      return {
        cls: 'bg-rose-100 text-rose-900 border-rose-300',
        label: t.statusLabelHaram,
        Icon: XCircle,
      };
    case 'suspicious_high':
      return {
        cls: 'bg-amber-100 text-amber-950 border-amber-300',
        label: t.statusLabelSuspiciousHigh,
        Icon: ShieldAlert,
      };
    case 'suspicious_low':
      return {
        cls: 'bg-yellow-100 text-yellow-950 border-yellow-300',
        label: t.statusLabelSuspiciousLow,
        Icon: AlertTriangle,
      };
    case 'unknown':
      return {
        cls: 'bg-slate-100 text-slate-800 border-slate-300',
        label: t.statusLabelUnknown,
        Icon: HelpCircle,
      };
    case 'halal':
      return {
        cls: 'bg-emerald-50 text-emerald-900 border-emerald-200',
        label: t.statusLabelHalal,
        Icon: CheckCircle2,
      };
  }
}

export function ResultView({
  lang,
  currentUser,
  scanItem,
  cachedProduct,
  isStale = false,
  fromCache = false,
  isNewContribution = false,
  favorites,
  onToggleFavorite,
  isProductFavorite,
  onToggleProductFavorite,
  onUpdateCachedProduct,
  onOpenRestaurantMode,
  onTrialExhausted,
  onOpenSettings,
  onBack,
}: ResultViewProps) {
  const t = getCopy(lang);
  const BackIcon = isRtl(lang) ? ArrowRight : ArrowLeft;
  const verdictTheme = getVerdictTheme(scanItem.verdict, lang);
  const VerdictIcon = verdictTheme.Icon;
  const certifier = identifyHalalCertifier(scanItem.halal_logo_text);

  const [selectedRule, setSelectedRule] = useState<RuleEntry | null>(null);
  const [feedbackNotice, setFeedbackNotice] = useState<string | null>(null);
  const [verifyingOnline, setVerifyingOnline] = useState(false);
  const [onlineResult, setOnlineResult] = useState<OnlineVerificationResult | null>(null);
  const [onlineError, setOnlineError] = useState<string | null>(null);
  const [showStaffCard, setShowStaffCard] = useState(false);
  const [showReportDialog, setShowReportDialog] = useState(false);
  const [addProductOpen, setAddProductOpen] = useState(false);
  const [productSent, setProductSent] = useState(false);
  const [copiedJa, setCopiedJa] = useState(false);
  const [copiedEn, setCopiedEn] = useState(false);

  // Open Food Facts products are already found by everyone; public ones need no sending.
  const canSendProduct =
    Boolean(scanItem.barcode && cachedProduct) &&
    cachedProduct?.storageBackend !== 'firestore' &&
    scanItem.source !== 'openfoodfacts' &&
    !productSent;

  const isSuspicious =
    scanItem.verdict === 'suspicious_high' || scanItem.verdict === 'suspicious_low';

  const allEvaluatedItems = [
    ...scanItem.ingredients,
    ...(scanItem.allergen_notices ?? []),
  ];

  const flaggedForStaff = allEvaluatedItems.filter((i) => i.status !== 'halal');

  const suspiciousNames = allEvaluatedItems
    .filter((i) => i.status === 'suspicious_high' || i.status === 'suspicious_low' || i.status === 'unknown')
    .map((i) => i.ja);

  const productLabelJa = scanItem.name_ja || scanItem.name_en || '貴社の商品';
  const productLabelEn = scanItem.name_en || scanItem.name_ja || 'this product';
  const makerLabelJa = scanItem.manufacturer ? `${scanItem.manufacturer} ` : '';
  const inquiryIngredientsJa =
    suspiciousNames.length > 0 ? suspiciousNames.join('・') : '一部の原材料';
  const inquiryIngredientsEn =
    suspiciousNames.length > 0 ? suspiciousNames.join(', ') : 'certain additives/ingredients';

  const inquiryJapanese = `${makerLabelJa}お客様相談室 御中

いつも大変お世話になっております。
宗教上の理由（イスラム教のハラール規定）により、豚肉および豚由来原料・アルコール（酒精・みりん等）を避けております。

貴社製品「${productLabelJa}」${scanItem.barcode ? `（JANコード: ${scanItem.barcode}）` : ''} に含まれる原材料「${inquiryIngredientsJa}」につきまして、以下の点をご教示いただけますでしょうか。

1. 上記原材料の由来は、豚由来・牛由来・鶏由来・植物由来（または微生物由来）のいずれでしょうか。
2. 製造工程において、アルコール（酒精・発酵アルコール等）は使用・添加されておりますでしょうか。

お忙しいところ誠に恐れ入りますが、ご確認のほどよろしくお願い申し上げます。`;

  const inquiryEnglish = `Dear ${scanItem.manufacturer ? `${scanItem.manufacturer} ` : ''}Customer Service Team,

I am writing to kindly check the ingredient origin of your product "${productLabelEn}"${scanItem.barcode ? ` (Barcode: ${scanItem.barcode})` : ''} for halal dietary reasons.

Could you please confirm regarding ${inquiryIngredientsEn}:
1. Is the ingredient derived from pork, beef, chicken, or plant/microbial sources?
2. Is alcohol (ethanol / sake / mirin) used or added during manufacturing or as a carrier?

Thank you very much for your time and assistance.`;

  const contactLink =
    onlineResult?.sources.find((s) =>
      /contact|inquiry|support|faq|customer|otoiawase|soudan|お問い?合|お客様/i.test(
        `${s.uri} ${s.title}`
      )
    ) ?? onlineResult?.sources[0];

  const manufacturerSearchUrl = `https://www.google.com/search?q=${encodeURIComponent(
    `${scanItem.manufacturer || scanItem.name_ja || scanItem.name_en} お客様相談室 お問い合わせ`.trim()
  )}`;

  const handleCopyText = async (text: string, target: 'ja' | 'en') => {
    try {
      await navigator.clipboard.writeText(text);
      if (target === 'ja') {
        setCopiedJa(true);
        setTimeout(() => setCopiedJa(false), 2500);
      } else {
        setCopiedEn(true);
        setTimeout(() => setCopiedEn(false), 2500);
      }
    } catch {
      // Ignore clipboard error
    }
  };

  const handleIngredientTap = (ing: EvaluatedIngredient) => {
    if (!ing.ruleId) return;
    const rule = RULES_TABLE.find((r) => r.id === ing.ruleId);
    if (rule) setSelectedRule(rule);
  };

  const handleConfirm = async () => {
    if (!cachedProduct) return;
    const updated = await confirmCachedProduct(cachedProduct.barcode);
    if (updated) {
      onUpdateCachedProduct(updated);
      setFeedbackNotice(
        !ACCOUNTS_ENABLED || currentUser?.emailVerified ? t.confirmedThanks : `${t.confirmedThanks} ${t.signInToSyncNote}`
      );
    }
  };

  const handleReport = async () => {
    if (!cachedProduct) return;
    const updated = await reportCachedProductIncorrect(cachedProduct.barcode);
    if (updated) {
      onUpdateCachedProduct(updated);
      setFeedbackNotice(t.reportedThanks);
    }
  };

  const handleOnlineVerify = async () => {
    setVerifyingOnline(true);
    setOnlineError(null);
    try {
      const res = await verifySuspiciousSource({
        productNameJa: scanItem.name_ja || scanItem.name_en,
        manufacturer: scanItem.manufacturer,
        suspiciousIngredients: suspiciousNames.length > 0 ? suspiciousNames : ['乳化剤'],
      });
      setOnlineResult(res);
    } catch (err) {
      if (err instanceof ClientApiError) {
        if (isTrialBlockedCode(err.code)) {
          onTrialExhausted?.(err.code);
        } else if (err.code === 'INVALID_KEY') {
          setOnlineError(t.settingsErrorInvalidKey);
        } else if (err.code === 'QUOTA_EXCEEDED') {
          setOnlineError(t.settingsErrorQuota);
        } else if (err.code === 'OFFLINE' || err.code === 'NETWORK_ERROR') {
          setOnlineError(t.networkError);
        } else if (err.code === 'RATE_LIMIT') {
          setOnlineError(t.rateLimitError);
        } else {
          setOnlineError(err.message);
        }
      } else {
        setOnlineError(err instanceof Error ? err.message : t.networkError);
      }
    } finally {
      setVerifyingOnline(false);
    }
  };

  const sourceLabel = fromCache
    ? t.sourceCache
    : scanItem.source === 'openfoodfacts'
    ? t.sourceOpenFoodFacts
    : t.sourcePhoto;

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 bg-white flex items-center gap-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
        >
          <BackIcon className="w-4 h-4" aria-hidden="true" />
          <span>{t.backBtn}</span>
        </button>

        <span className="text-xs font-medium text-slate-500">
          {sourceLabel}
          {scanItem.barcode ? ` · ${scanItem.barcode}` : ''}
        </span>
      </div>

      {/* Large Colored Verdict Banner */}
      <section
        data-testid="verdict-banner"
        data-verdict={scanItem.verdict}
        className={`rounded-3xl border p-6 sm:p-8 shadow-sm space-y-3 ${verdictTheme.banner}`}
      >
        <div className="flex items-center gap-3">
          <VerdictIcon className="w-8 h-8 shrink-0" aria-hidden="true" />
          <h1 className="text-xl sm:text-2xl font-extrabold leading-snug">
            {verdictTheme.title}
          </h1>
        </div>

        {(scanItem.name_ja || scanItem.name_en || scanItem.manufacturer) && (
          <div className="pt-2 border-t border-current/15 text-sm space-y-0.5 opacity-95">
            {scanItem.name_ja && <div className="font-jp font-bold">{scanItem.name_ja}</div>}
            {scanItem.name_en && scanItem.name_en !== scanItem.name_ja && (
              <div>{scanItem.name_en}</div>
            )}
            {scanItem.manufacturer && (
              <div className="text-xs opacity-85 font-jp">{scanItem.manufacturer}</div>
            )}
          </div>
        )}
      </section>

      {isNewContribution && (
        <div
          data-testid="contribution-thank-you"
          className="rounded-2xl bg-emerald-50 border border-emerald-300 p-4 flex flex-wrap items-center justify-between gap-3 text-emerald-950"
        >
          <div className="flex items-center gap-2.5 text-sm font-bold">
            <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0" aria-hidden="true" />
            <span>{t.contributionThankYou}</span>
          </div>
          <span className="px-3 py-1 rounded-xl bg-white border border-emerald-200 text-xs font-extrabold text-emerald-800">
            {t.yourContributionsLabel} {getUserContributionsCount()}
          </span>
        </div>
      )}

      {/* A result kept on this device only: offer to send it for review */}
      {canSendProduct && (
        <button
          type="button"
          onClick={() => setAddProductOpen(true)}
          className="w-full min-h-[48px] px-4 py-2 rounded-2xl border border-dashed border-teal-400 bg-teal-50/50 text-sm font-bold text-teal-900 hover:bg-teal-50 flex items-center justify-center gap-2"
        >
          <PackagePlus className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{t.productSendResult}</span>
        </button>
      )}
      {productSent && (
        <p role="status" className="text-sm font-semibold text-emerald-800 text-center py-1">
          {t.productAddSent}
        </p>
      )}
      {addProductOpen && (
        <AddProductDialog
          lang={lang}
          initial={{
            barcode: scanItem.barcode ?? '',
            name: scanItem.name_ja || scanItem.name_en,
            ingredientsText: [
              ...scanItem.ingredients.map((i) => i.ja),
              ...(scanItem.allergen_notices?.length
                ? [`(一部に${scanItem.allergen_notices.map((i) => i.ja).join('・')}を含む)`]
                : []),
            ]
              .join('、')
              .slice(0, 3000),
          }}
          onClose={() => setAddProductOpen(false)}
          onSent={() => {
            setAddProductOpen(false);
            setProductSent(true);
          }}
        />
      )}

      {/* Show to the Staff & Restaurant Mode buttons (Available on ANY scan result) */}
      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          onClick={() => setShowStaffCard(true)}
          className="min-h-[48px] flex-1 sm:flex-initial px-5 py-3 rounded-2xl bg-slate-900 text-white text-sm font-bold hover:bg-slate-800 transition-colors flex items-center justify-center gap-2.5 shadow-sm"
        >
          <MessageSquare className="w-4 h-4" aria-hidden="true" />
          <span>{t.btnShowStaff}</span>
        </button>

        {onOpenRestaurantMode && (
          <button
            type="button"
            onClick={() => onOpenRestaurantMode(scanItem.name_ja || scanItem.name_en)}
            className="min-h-[48px] flex-1 sm:flex-initial px-5 py-3 rounded-2xl bg-teal-700 text-white text-sm font-bold hover:bg-teal-800 transition-colors flex items-center justify-center gap-2.5 shadow-sm"
          >
            <MessageSquare className="w-4 h-4" aria-hidden="true" />
            <span>{t.btnRestaurantMode}</span>
          </button>
        )}
        {scanItem.barcode && onToggleProductFavorite && (
          <button
            type="button"
            aria-pressed={Boolean(isProductFavorite)}
            onClick={onToggleProductFavorite}
            className={`min-h-[48px] flex-1 sm:flex-initial px-5 py-3 rounded-2xl text-sm font-bold transition-colors flex items-center justify-center gap-2.5 shadow-sm border ${
              isProductFavorite
                ? 'bg-amber-50 text-amber-900 border-amber-300 hover:bg-amber-100'
                : 'bg-white text-slate-800 border-slate-300 hover:bg-slate-50'
            }`}
          >
            <Star
              className={`w-4 h-4 ${isProductFavorite ? 'fill-amber-400 text-amber-500' : ''}`}
              aria-hidden="true"
            />
            <span>{isProductFavorite ? t.productFavoriteRemove : t.productFavoriteAdd}</span>
          </button>
        )}
      </div>

      {/* Positive Halal Logo Note (Never overrides ingredients) */}
      {scanItem.halal_logo_detected && (
        <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-4 flex items-start gap-3 text-emerald-950">
          <Award className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" aria-hidden="true" />
          <div className="space-y-0.5 text-sm">
            <p className="font-bold">{t.halalLogoPositiveNote}</p>
            {scanItem.halal_logo_text && (
              <p className="text-xs text-emerald-800">{scanItem.halal_logo_text}</p>
            )}
            {certifier ? (
              <p className="pt-1 text-xs">
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-700 text-white px-2 py-0.5 font-bold">
                  <BadgeCheck className="w-3.5 h-3.5" aria-hidden="true" />
                  {t.certifierRecognizedPrefix} {certifier.abbr} · {certifier.name_en}
                </span>{' '}
                <span className="text-emerald-800">{t.certifierRecognizedNote}</span>
              </p>
            ) : (
              <p className="pt-1 text-xs text-amber-800">{t.certifierUnknownNote}</p>
            )}
          </div>
        </div>
      )}

      {/* Online Source Verification for Suspicious Verdicts */}
      {isSuspicious && (
        <section className="rounded-3xl bg-white border border-amber-200 p-5 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-bold text-slate-900">{t.btnVerifyOnline}</h2>
                {onOpenSettings && (
                  <TrialCounterBadge lang={lang} onOpenSettings={onOpenSettings} compact />
                )}
              </div>
              <p className="text-xs text-slate-600">{t.aiFoundDisclaimer}</p>
            </div>
            <button
              type="button"
              disabled={verifyingOnline}
              onClick={handleOnlineVerify}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-amber-500 text-slate-950 text-xs sm:text-sm font-bold hover:bg-amber-600 disabled:opacity-60 transition-colors flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
            >
              {verifyingOnline ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  <span>{t.verifyingOnline}</span>
                </>
              ) : (
                <>
                  <Globe className="w-4 h-4" aria-hidden="true" />
                  <span>{t.btnVerifyOnline}</span>
                </>
              )}
            </button>
          </div>

          {onlineError && (
            <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-900">
              {onlineError}
            </div>
          )}

          {onlineResult && (
            <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-bold text-amber-900 bg-amber-100 px-2.5 py-1 rounded-lg">
                  {t.aiFoundDisclaimer}
                </span>
                <span className="font-semibold text-slate-700">
                  {t.confidenceLabel} {onlineResult.confidence.toUpperCase()}
                </span>
              </div>

              <div className="text-sm font-semibold text-slate-900">
                {onlineResult.origin_assessment === 'plant'
                  ? t.originPlant
                  : onlineResult.origin_assessment === 'animal'
                  ? t.originAnimal
                  : onlineResult.origin_assessment === 'mixed'
                  ? t.originMixed
                  : t.originUnclear}
              </div>

              <p className="text-sm text-slate-800 leading-relaxed">
                {lang === 'ar' ? onlineResult.summary_ar : onlineResult.summary_en}
              </p>

              {onlineResult.sources.length > 0 && (
                <div className="space-y-1.5 pt-1">
                  <div className="text-xs font-bold text-slate-700">{t.sourcesTitle}</div>
                  <ul className="space-y-1">
                    {onlineResult.sources.map((src) => (
                      <li key={src.uri}>
                        <a
                          href={src.uri}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 text-xs text-teal-700 hover:underline break-all"
                        >
                          <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span>{src.title}</span>
                        </a>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          {/* Manufacturer Customer Service Inquiry Generator */}
          <div className="pt-4 border-t border-slate-200 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <Mail className="w-4 h-4 text-teal-700" aria-hidden="true" />
                  <span>{t.inquiryTitle}</span>
                </h3>
                <p className="text-xs text-slate-600">{t.inquirySubtitle}</p>
              </div>
              {contactLink ? (
                <a
                  href={contactLink.uri}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[40px] px-4 py-2 rounded-xl bg-teal-700 text-white text-xs font-bold hover:bg-teal-800 transition-colors inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{t.openContactPageBtn}</span>
                </a>
              ) : (
                <a
                  href={manufacturerSearchUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[40px] px-4 py-2 rounded-xl bg-slate-100 border border-slate-300 text-slate-800 text-xs font-semibold hover:bg-slate-200 transition-colors inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{t.findContactPageBtn}</span>
                </a>
              )}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              {/* Polite Japanese Inquiry */}
              <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-800">
                    {t.japaneseInquiryLabel}
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleCopyText(inquiryJapanese, 'ja')}
                    className="min-h-[36px] px-3 py-1 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 transition-colors inline-flex items-center gap-1.5"
                  >
                    {copiedJa ? (
                      <>
                        <Check className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{t.copiedDone}</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{t.copyJapaneseBtn}</span>
                      </>
                    )}
                  </button>
                </div>
                <pre
                  dir="ltr"
                  className="font-jp text-xs text-slate-800 whitespace-pre-wrap leading-relaxed bg-white rounded-xl border border-slate-200 p-3 text-left"
                >
                  {inquiryJapanese}
                </pre>
              </div>

              {/* English Version */}
              <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-800">
                    {t.englishInquiryLabel}
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleCopyText(inquiryEnglish, 'en')}
                    className="min-h-[36px] px-3 py-1 rounded-lg bg-white border border-slate-300 text-slate-800 text-xs font-semibold hover:bg-slate-100 transition-colors inline-flex items-center gap-1.5"
                  >
                    {copiedEn ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
                        <span>{t.copiedDone}</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{t.copyEnglishBtn}</span>
                      </>
                    )}
                  </button>
                </div>
                <pre
                  dir="ltr"
                  className="text-xs text-slate-800 whitespace-pre-wrap leading-relaxed bg-white rounded-xl border border-slate-200 p-3 text-left font-sans"
                >
                  {inquiryEnglish}
                </pre>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Cache Verification Bar (shown when product has a barcode entry) */}
      {cachedProduct && (
        <section className="rounded-3xl bg-white border border-slate-200 p-5 space-y-4">
          {isStale && (
            <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs font-semibold text-amber-900">
              {t.staleWarning}
            </div>
          )}

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-xs text-slate-600 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold text-slate-900">
                  {t.lastVerifiedLabel}{' '}
                  {new Date(cachedProduct.last_verified).toLocaleDateString(
                    lang === 'ar' ? 'ar-EG' : 'en-US'
                  )}
                </span>
                <span aria-hidden="true">·</span>
                <span
                  className={
                    cachedProduct.status === 'verified' || cachedProduct.admin_reviewed
                      ? 'text-emerald-700 font-bold'
                      : 'text-amber-800 font-semibold'
                  }
                >
                  {cachedProduct.admin_reviewed
                    ? t.statusReviewed
                    : cachedProduct.status === 'verified'
                      ? t.statusVerified
                      : t.statusUnverified}
                </span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">
                  {t.confirmationsCount} {cachedProduct.verified_count}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleConfirm}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-bold hover:bg-emerald-100 transition-colors flex items-center gap-1.5 whitespace-nowrap"
              >
                <ThumbsUp className="w-4 h-4" aria-hidden="true" />
                <span>{t.btnConfirmCorrect}</span>
              </button>
              <button
                type="button"
                onClick={handleReport}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-50 border border-slate-200 text-slate-700 text-xs font-semibold hover:bg-rose-50 hover:text-rose-800 hover:border-rose-200 transition-colors flex items-center gap-1.5 whitespace-nowrap"
              >
                <ThumbsDown className="w-4 h-4" aria-hidden="true" />
                <span>{t.btnReportIncorrect}</span>
              </button>
              <button
                type="button"
                onClick={() => setShowReportDialog(true)}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-50 border border-slate-200 text-slate-700 text-xs font-semibold hover:bg-amber-50 hover:text-amber-900 hover:border-amber-200 transition-colors flex items-center gap-1.5 whitespace-nowrap"
              >
                <Camera className="w-4 h-4" aria-hidden="true" />
                <span>{t.reportWithPhotoBtn}</span>
              </button>
            </div>
          </div>

          {ACCOUNTS_ENABLED && !currentUser && (
            <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-100 text-xs text-slate-600">
              <span>{t.signInToSyncNote}</span>
              <button
                type="button"
                onClick={() => void signInWithGoogle()}
                className="min-h-[36px] px-3 py-1.5 rounded-lg bg-slate-900 text-white font-semibold hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                {t.signIn}
              </button>
            </div>
          )}

          {showReportDialog && (
            <ReportWithPhotoDialog
              lang={lang}
              barcode={cachedProduct.barcode}
              productVerdict={cachedProduct.verdict}
              onClose={() => setShowReportDialog(false)}
              onSent={() => {
                setShowReportDialog(false);
                setFeedbackNotice(t.reportSentThanks);
              }}
            />
          )}

          {feedbackNotice && (
            <div className="text-xs font-semibold text-teal-800 bg-teal-50 border border-teal-200 rounded-xl px-3.5 py-2">
              {feedbackNotice}
            </div>
          )}
        </section>
      )}

      {/* Ingredients List */}
      <section className="rounded-3xl bg-white border border-slate-200 p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
          <h2 className="text-base font-bold text-slate-900">
            {t.ingredientsListTitle} ({scanItem.ingredients.length})
          </h2>
          {scanItem.ingredients.length > 0 && (
            <p className="text-xs text-slate-500">{t.tapIngredientHint}</p>
          )}
        </div>

        {scanItem.ingredients.length === 0 ? (
          <p className="text-sm text-slate-600 py-2">{t.noIngredientsReadDesc}</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {scanItem.ingredients.map((ing, idx) => {
              const chip = getIngredientChip(ing.status, lang);
              const ChipIcon = chip.Icon;
              const clickable = Boolean(ing.ruleId);

              return (
                <div key={`${ing.ja}-${idx}`} className="py-3.5 first:pt-1 last:pb-1">
                  {clickable ? (
                    <button
                      type="button"
                      onClick={() => handleIngredientTap(ing)}
                      className="w-full text-start rounded-xl p-2 -mx-2 hover:bg-slate-50 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="font-jp text-base font-bold text-slate-900 break-words">
                          {ing.ja}
                        </div>
                        <div className="text-xs text-slate-600">
                          {lang === 'ar' ? ing.ar : ing.en}
                          {ing.en && ing.ar && (
                            <>
                              <span aria-hidden="true"> · </span>
                              <span>{lang === 'ar' ? ing.en : ing.ar}</span>
                            </>
                          )}
                        </div>
                        <p className="text-xs text-slate-700 leading-relaxed">
                          {lang === 'ar' ? ing.reason_ar : ing.reason_en}
                        </p>
                      </div>
                      <span
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-bold whitespace-nowrap shrink-0 self-start sm:self-center ${chip.cls}`}
                      >
                        <ChipIcon className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{chip.label}</span>
                      </span>
                    </button>
                  ) : (
                    <div className="p-2 -mx-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                      <div className="space-y-1 min-w-0">
                        <div className="font-jp text-base font-bold text-slate-900 break-words">
                          {ing.ja}
                        </div>
                        <div className="text-xs text-slate-600">
                          {lang === 'ar' ? ing.ar : ing.en}
                        </div>
                        <p className="text-xs text-slate-700 leading-relaxed">
                          {lang === 'ar' ? ing.reason_ar : ing.reason_en}
                        </p>
                      </div>
                      <span
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-bold whitespace-nowrap shrink-0 self-start sm:self-center ${chip.cls}`}
                      >
                        <ChipIcon className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{chip.label}</span>
                      </span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Allergen / notice section */}
      {scanItem.allergen_notices && scanItem.allergen_notices.length > 0 && (
        <section
          data-testid="allergen-notice-section"
          className="rounded-3xl bg-white border border-slate-200 p-5 sm:p-6 space-y-4"
        >
          <div className="space-y-1">
            <h2 className="text-base font-bold text-slate-900">
              {t.allergenNoticeSectionTitle} ({scanItem.allergen_notices.length})
            </h2>
            <p className="text-xs text-slate-500">{t.allergenNoticeSectionSubtitle}</p>
          </div>

          <div className="divide-y divide-slate-100">
            {scanItem.allergen_notices.map((ing, idx) => {
              const chip = getIngredientChip(ing.status, lang);
              const ChipIcon = chip.Icon;
              const clickable = Boolean(ing.ruleId);

              return (
                <div key={`allergen-${ing.ja}-${idx}`} className="py-3 first:pt-1 last:pb-1">
                  {clickable ? (
                    <button
                      type="button"
                      onClick={() => handleIngredientTap(ing)}
                      className="w-full text-start rounded-xl p-2 -mx-2 hover:bg-slate-50 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="font-jp text-base font-bold text-slate-900 break-words">
                          {ing.ja}
                        </div>
                        <div className="text-xs text-slate-600">
                          {lang === 'ar' ? ing.ar : ing.en}
                          {ing.en && ing.ar && (
                            <>
                              <span aria-hidden="true"> · </span>
                              <span>{lang === 'ar' ? ing.en : ing.ar}</span>
                            </>
                          )}
                        </div>
                        <p className="text-xs text-slate-700 leading-relaxed">
                          {lang === 'ar' ? ing.reason_ar : ing.reason_en}
                        </p>
                      </div>
                      <span
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-bold whitespace-nowrap shrink-0 self-start sm:self-center ${chip.cls}`}
                      >
                        <ChipIcon className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{chip.label}</span>
                      </span>
                    </button>
                  ) : (
                    <div className="p-2 -mx-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                      <div className="space-y-1 min-w-0">
                        <div className="font-jp text-base font-bold text-slate-900 break-words">
                          {ing.ja}
                        </div>
                        <div className="text-xs text-slate-600">
                          {lang === 'ar' ? ing.ar : ing.en}
                        </div>
                        <p className="text-xs text-slate-700 leading-relaxed">
                          {lang === 'ar' ? ing.reason_ar : ing.reason_en}
                        </p>
                      </div>
                      <span
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-bold whitespace-nowrap shrink-0 self-start sm:self-center ${chip.cls}`}
                      >
                        <ChipIcon className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{chip.label}</span>
                      </span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      <DisclaimerBanner lang={lang} />

      <GuideDetailModal
        rule={selectedRule}
        lang={lang}
        isFavorite={selectedRule ? favorites.includes(selectedRule.id) : false}
        onToggleFavorite={onToggleFavorite}
        onClose={() => setSelectedRule(null)}
      />

      {/* Full-Screen "Show to the staff" Japanese Card */}
      {showStaffCard && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t.staffCardTitle}
          className="fixed inset-0 z-50 bg-white overflow-y-auto flex flex-col justify-between p-6 sm:p-10"
        >
          <div className="max-w-3xl w-full mx-auto space-y-6">
            <div className="flex items-center justify-between gap-4 border-b border-slate-200 pb-4">
              <div>
                <div className="text-xs font-bold text-teal-700">{t.appName}</div>
                <h2 className="text-base sm:text-lg font-bold text-slate-900">
                  {t.staffCardTitle}
                </h2>
                <p className="text-xs text-slate-500">{t.staffCardSubtitle}</p>
              </div>
              <button
                type="button"
                onClick={() => setShowStaffCard(false)}
                aria-label={t.closeBtn}
                className="min-h-[48px] min-w-[48px] rounded-2xl bg-slate-900 text-white flex items-center justify-center hover:bg-slate-800 shrink-0"
              >
                <X className="w-6 h-6" aria-hidden="true" />
              </button>
            </div>

            {/* Large Japanese Question Block */}
            <div
              dir="ltr"
              className="rounded-3xl bg-slate-900 text-white p-6 sm:p-8 space-y-4 text-left shadow-lg"
            >
              <p className="font-jp text-2xl sm:text-4xl font-bold leading-relaxed">
                私はムスリムです。豚由来、アルコール、動物由来の原材料は食べられません。この商品にそれらは含まれていますか？
              </p>
              <p className="text-xs sm:text-sm text-slate-300 border-t border-white/15 pt-3">
                I am Muslim. I cannot eat pork-derived, alcohol, or animal-derived ingredients. Does this product contain any of those?
              </p>
            </div>

            {(scanItem.name_ja || scanItem.barcode) && (
              <div dir="ltr" className="rounded-2xl bg-slate-50 border border-slate-200 p-4 text-left">
                <div className="text-xs font-bold text-slate-500">対象商品 / Product:</div>
                <div className="font-jp text-lg font-bold text-slate-900 mt-0.5">
                  {scanItem.name_ja || scanItem.name_en}
                </div>
                {scanItem.barcode && (
                  <div className="font-mono-code text-xs text-slate-600 mt-0.5">
                    JAN: {scanItem.barcode}
                  </div>
                )}
              </div>
            )}

            {/* Specific Suspicious / Haram Ingredients in Large Japanese */}
            <div className="space-y-3">
              <h3 className="text-sm font-bold text-slate-800">{t.staffListTitle}</h3>
              {flaggedForStaff.length === 0 ? (
                <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-4 text-sm text-emerald-900">
                  <p className="font-jp font-bold text-base mb-1">
                    特に懸念される原材料は検出されませんでしたが、念のため製造ラインやアルコールの有無をご確認ください。
                  </p>
                  <p className="text-xs">{t.staffNoSpecificSuspicious}</p>
                </div>
              ) : (
                <div dir="ltr" className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-left">
                  {flaggedForStaff.map((item, idx) => (
                    <div
                      key={`${item.ja}-${idx}`}
                      className={`rounded-2xl border p-4 flex items-center justify-between gap-3 ${
                        item.status === 'haram'
                          ? 'bg-rose-50 border-rose-300'
                          : 'bg-amber-50 border-amber-300'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="font-jp text-xl sm:text-2xl font-bold text-slate-900 break-words">
                          {item.ja}
                        </div>
                        <div className="text-xs text-slate-600 mt-0.5">
                          {item.en} · {item.ar}
                        </div>
                      </div>
                      <span
                        className={`font-jp px-2.5 py-1 rounded-lg text-xs font-bold shrink-0 ${
                          item.status === 'haram'
                            ? 'bg-rose-600 text-white'
                            : 'bg-amber-500 text-slate-950'
                        }`}
                      >
                        {item.status === 'haram' ? 'NG (豚/酒等)' : '由来確認'}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="max-w-3xl w-full mx-auto pt-6">
            <button
              type="button"
              onClick={() => setShowStaffCard(false)}
              className="w-full min-h-[52px] rounded-2xl bg-slate-900 text-white text-base font-bold hover:bg-slate-800 transition-colors"
            >
              {t.closeBtn} / 閉じる
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
