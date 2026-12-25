import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Printer,
  Search,
  Share2,
  ShieldAlert,
  Star,
  X,
  XCircle,
} from 'lucide-react';
import { getCopy, isRtl } from '../lib/i18n';
import { RULES_TABLE, normalizeText } from '../lib/judge';
import type { Language, RuleEntry, RuleStatus } from '../types/halal';

interface EducationalGuideViewProps {
  lang: Language;
  favorites: string[];
  onToggleFavorite: (ruleId: string) => void;
}

type GuideFilter = 'all' | 'haram' | 'suspicious' | 'favorites';

function getCardStyles(level: RuleStatus, lang: Language) {
  switch (level) {
    case 'haram':
      return {
        card: 'bg-rose-50 border-rose-200',
        badge: 'bg-rose-600 text-white',
        label: lang === 'ar' ? 'حرام' : 'Haram',
        tip_ar: 'تجنب المنتج إذا ظهر هذا المصطلح أو أحد بدائله في قائمة المكونات.',
        tip_en: 'Avoid the product if this term or any of its aliases appear on the label.',
        Icon: XCircle,
      };
    case 'suspicious_high':
      return {
        card: 'bg-amber-100/80 border-amber-300',
        badge: 'bg-amber-700 text-white',
        label: lang === 'ar' ? 'مشبوه (عالي)' : 'Suspicious · High',
        tip_ar: 'يُنصح باستخدام زر التحقق عبر الإنترنت أو التواصل مع خدمة عملاء الشركة (お客様相談室).',
        tip_en: 'Use online verification or contact the manufacturer (お客様相談室) to confirm plant/fish origin.',
        Icon: ShieldAlert,
      };
    case 'suspicious_low':
      return {
        card: 'bg-yellow-50 border-yellow-200',
        badge: 'bg-yellow-500 text-slate-950',
        label: lang === 'ar' ? 'مشبوه (منخفض)' : 'Suspicious · Low',
        tip_ar: 'تحقق من وجود توضيح مثل (大豆) أو (植物性) بجانب المكون أو اسأل الشركة عند الحاجة.',
        tip_en: 'Check for clarifying notes such as (大豆) or (植物性) in parentheses or ask the maker if needed.',
        Icon: AlertTriangle,
      };
    case 'halal':
      return {
        card: 'bg-emerald-50/70 border-emerald-200',
        badge: 'bg-emerald-700 text-white',
        label: lang === 'ar' ? 'حلال' : 'Halal',
        tip_ar: 'مصدر نباتي أو مباح عادةً؛ تأكد فقط من باقي المكونات المجاورة في الملصق.',
        tip_en: 'Generally plant-based or permitted; review adjacent ingredients on the label.',
        Icon: CheckCircle2,
      };
  }
}

export function RuleCard({
  rule,
  lang,
  isFavorite,
  onToggleFavorite,
}: {
  rule: RuleEntry;
  lang: Language;
  isFavorite: boolean;
  onToggleFavorite: (ruleId: string) => void;
}) {
  const t = getCopy(lang);
  const style = getCardStyles(rule.level, lang);
  const StatusIcon = style.Icon;
  const eNumbers = rule.aliases.filter((a) => /^E\d+/i.test(a));

  return (
    <article className={`rounded-2xl border p-5 space-y-4 ${style.card}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2 mb-1.5">
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold whitespace-nowrap ${style.badge}`}
            >
              <StatusIcon className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{style.label}</span>
            </span>
            {eNumbers.length > 0 && (
              <span className="text-xs font-mono-code text-slate-700">
                {eNumbers.join(' · ')}
              </span>
            )}
          </div>
          <h3 className="text-2xl font-bold text-slate-900 font-jp leading-snug break-words">
            {rule.ja}
          </h3>
          <div className="text-sm font-semibold text-slate-800">{rule.en}</div>
          <div
            dir="rtl"
            className={`text-base font-bold text-slate-900 ${
              isRtl(lang) ? 'text-right' : 'text-left'
            }`}
          >
            {rule.ar}
          </div>
        </div>

        <button
          type="button"
          onClick={() => onToggleFavorite(rule.id)}
          aria-label={
            isFavorite
              ? `Remove ${rule.en} from favorites`
              : `Add ${rule.en} to favorites`
          }
          aria-pressed={isFavorite}
          className="min-h-[44px] min-w-[44px] rounded-xl bg-white/80 border border-slate-200/80 flex items-center justify-center hover:bg-white transition-colors shrink-0"
        >
          <Star
            className={`w-5 h-5 ${
              isFavorite ? 'fill-amber-400 text-amber-500' : 'text-slate-400'
            }`}
            aria-hidden="true"
          />
        </button>
      </div>

      {/* Aliases */}
      {rule.aliases.length > 0 && (
        <div className="text-xs text-slate-700 font-jp leading-relaxed">
          <span className="font-sans font-semibold text-slate-900">
            {lang === 'ar' ? 'مسميات أخرى: ' : 'Also listed as: '}
          </span>
          <span>{rule.aliases.join(' · ')}</span>
        </div>
      )}

      {/* Bilingual Reasons */}
      <div className="space-y-1.5 text-sm leading-relaxed text-slate-800 bg-white/75 rounded-xl p-3.5 border border-black/5">
        <p
          dir="rtl"
          className={`font-medium text-slate-900 ${
            isRtl(lang) ? 'text-right' : 'text-left'
          }`}
        >
          {rule.reason_ar}
        </p>
        <p
          dir="ltr"
          className={`text-xs text-slate-600 ${isRtl(lang) ? 'text-right' : 'text-left'}`}
        >
          {rule.reason_en}
        </p>
      </div>

      {/* Commonly found in */}
      {rule.found_in_ar && (
        <div className="text-xs text-slate-700">
          <span className="font-bold text-slate-900">{t.commonlyFoundIn} </span>
          <span dir="rtl">{rule.found_in_ar}</span>
        </div>
      )}

      {/* Verify tip */}
      <div className="text-xs text-slate-700 bg-white/60 rounded-xl px-3.5 py-2.5 border border-black/5">
        <span className="font-bold text-slate-900">{t.howToVerify} </span>
        <span>{lang === 'ar' ? style.tip_ar : style.tip_en}</span>
      </div>
    </article>
  );
}

export function GuideDetailModal({
  rule,
  lang,
  isFavorite,
  onToggleFavorite,
  onClose,
}: {
  rule: RuleEntry | null;
  lang: Language;
  isFavorite: boolean;
  onToggleFavorite: (ruleId: string) => void;
  onClose: () => void;
}) {
  const t = getCopy(lang);
  if (!rule) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={rule.ja}
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-3xl p-5 max-h-[88vh] overflow-y-auto shadow-xl space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-slate-500">{t.btnLearnGuide}</span>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.closeBtn}
            className="min-h-[44px] min-w-[44px] rounded-xl bg-slate-100 flex items-center justify-center hover:bg-slate-200 transition-colors"
          >
            <X className="w-5 h-5 text-slate-700" aria-hidden="true" />
          </button>
        </div>
        <RuleCard
          rule={rule}
          lang={lang}
          isFavorite={isFavorite}
          onToggleFavorite={onToggleFavorite}
        />
      </div>
    </div>
  );
}

export function QuickReferenceContent({ lang }: { lang: Language }) {
  const t = getCopy(lang);
  const [copied, setCopied] = useState(false);

  const quickRefRules = useMemo(
    () => RULES_TABLE.filter((r) => r.level !== 'halal'),
    []
  );

  const handleShareQuickRef = async () => {
    const textLines = quickRefRules.map(
      (r) =>
        `${r.ja} (${r.aliases.slice(0, 3).join(' / ')}) — ${r.en} — ${r.ar} [${r.level}]`
    );
    const shareText = `حلالك Halalk — Avoid / Check Terms:\n\n${textLines.join('\n')}`;

    if (navigator.share) {
      try {
        await navigator.share({
          title: t.quickRefTitle,
          text: shareText,
        });
        return;
      } catch {
        // Fallback to clipboard
      }
    }
    try {
      await navigator.clipboard.writeText(shareText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 text-center space-y-1.5 shadow-sm">
        <h2 className="text-base sm:text-lg font-bold text-slate-900">{t.quickRefTitle}</h2>
        <p className="text-xs text-slate-600">{t.quickRefDesc}</p>
        <div className="mt-2 pt-2 border-t border-slate-100 space-y-1">
          <p className="font-jp text-base sm:text-lg font-bold text-slate-900">
            以下の原材料が含まれているか確認していただけますか？
          </p>
          <p className="text-xs text-slate-600">
            Could you please check if this product contains any of the following ingredients? (No pork, no animal gelatin, no alcohol/mirin)
          </p>
        </div>
      </div>

      <div className="flex flex-wrap gap-3 no-print">
        <button
          type="button"
          onClick={() => window.print()}
          className="min-h-[44px] flex-1 px-4 py-2.5 rounded-xl bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800 transition-colors flex items-center justify-center gap-2"
        >
          <Printer className="w-4 h-4" aria-hidden="true" />
          <span>{t.quickRefPrint}</span>
        </button>
        <button
          type="button"
          onClick={handleShareQuickRef}
          className="min-h-[44px] flex-1 px-4 py-2.5 rounded-xl bg-teal-700 text-white text-sm font-semibold hover:bg-teal-800 transition-colors flex items-center justify-center gap-2"
        >
          {copied ? (
            <>
              <Check className="w-4 h-4" aria-hidden="true" />
              <span>{t.quickRefCopied}</span>
            </>
          ) : (
            <>
              <Share2 className="w-4 h-4" aria-hidden="true" />
              <span>{t.quickRefShare}</span>
            </>
          )}
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {quickRefRules.map((rule) => {
          const isHaram = rule.level === 'haram';
          return (
            <div
              key={rule.id}
              className={`rounded-xl border p-3.5 flex items-start justify-between gap-3 ${
                isHaram
                  ? 'bg-rose-50 border-rose-200'
                  : rule.level === 'suspicious_high'
                  ? 'bg-amber-50 border-amber-200'
                  : 'bg-yellow-50 border-yellow-200'
              }`}
            >
              <div className="min-w-0">
                <div className="font-jp text-lg font-bold text-slate-900">{rule.ja}</div>
                {rule.aliases.length > 0 && (
                  <div className="font-jp text-xs text-slate-600 truncate">
                    {rule.aliases.slice(0, 4).join('・')}
                  </div>
                )}
                <div className="text-xs text-slate-700 mt-1">
                  {rule.en} · {rule.ar}
                </div>
              </div>
              <span
                className={`px-2 py-0.5 rounded-md text-[11px] font-bold shrink-0 ${
                  isHaram
                    ? 'bg-rose-600 text-white'
                    : rule.level === 'suspicious_high'
                    ? 'bg-amber-600 text-white'
                    : 'bg-yellow-400 text-slate-950'
                }`}
              >
                {isHaram ? (lang === 'ar' ? 'حرام' : 'Haram') : lang === 'ar' ? 'تحقق' : 'Check'}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function EducationalGuideView({
  lang,
  favorites,
  onToggleFavorite,
  embedded = false,
}: EducationalGuideViewProps & { embedded?: boolean }) {
  const t = getCopy(lang);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<GuideFilter>('all');
  const [showQuickRef, setShowQuickRef] = useState(false);

  const filteredRules = useMemo(() => {
    const q = normalizeText(query);
    return RULES_TABLE.filter((rule) => {
      if (filter === 'haram' && rule.level !== 'haram') return false;
      if (
        filter === 'suspicious' &&
        rule.level !== 'suspicious_high' &&
        rule.level !== 'suspicious_low'
      ) {
        return false;
      }
      if (filter === 'favorites' && !favorites.includes(rule.id)) return false;

      if (!q) return true;
      const haystack = [rule.ja, ...rule.aliases, rule.en, rule.ar, rule.found_in_ar]
        .map(normalizeText)
        .join(' ');
      return haystack.includes(q);
    });
  }, [query, filter, favorites]);

  return (
    <div className="space-y-6">
      {!embedded && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900">{t.guideTitle}</h1>
            <p className="text-xs sm:text-sm text-slate-600 mt-0.5">{t.guideSubtitle}</p>
          </div>

          <button
            type="button"
            onClick={() => setShowQuickRef(true)}
            className="min-h-[44px] px-4 py-2.5 rounded-xl bg-slate-900 text-white text-xs sm:text-sm font-semibold hover:bg-slate-800 transition-colors flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
          >
            <Printer className="w-4 h-4" aria-hidden="true" />
            <span>{t.btnQuickRef}</span>
          </button>
        </div>
      )}

      {/* Search & Filter Bar */}
      <div className="rounded-2xl bg-white border border-slate-200 p-4 space-y-3">
        <div className="relative">
          <Search
            className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3.5"
            aria-hidden="true"
          />
          <label htmlFor="guide-search" className="sr-only">
            {t.searchGuidePlaceholder}
          </label>
          <input
            id="guide-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t.searchGuidePlaceholder}
            className="w-full min-h-[44px] ps-10 pe-4 py-2.5 rounded-xl border border-slate-300 bg-slate-50/50 text-sm text-slate-900 focus:bg-white focus:border-teal-700 focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap gap-2" role="group" aria-label="Filter guide cards">
          {(
            [
              { id: 'all', label: t.filterAll },
              { id: 'haram', label: t.filterHaram },
              { id: 'suspicious', label: t.filterSuspicious },
              { id: 'favorites', label: `${t.filterFavorites} (${favorites.length})` },
            ] as const
          ).map((chip) => (
            <button
              key={chip.id}
              type="button"
              onClick={() => setFilter(chip.id)}
              className={`min-h-[40px] px-4 py-1.5 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                filter === chip.id
                  ? 'bg-teal-700 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {chip.label}
            </button>
          ))}
        </div>
      </div>

      {/* Cards Grid */}
      {filteredRules.length === 0 ? (
        <div className="rounded-2xl bg-white border border-slate-200 p-8 text-center text-sm text-slate-500">
          {t.noGuideResults}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filteredRules.map((rule) => (
            <RuleCard
              key={rule.id}
              rule={rule}
              lang={lang}
              isFavorite={favorites.includes(rule.id)}
              onToggleFavorite={onToggleFavorite}
            />
          ))}
        </div>
      )}

      {/* Quick Reference Modal when not embedded */}
      {showQuickRef && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t.quickRefTitle}
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6"
          onClick={() => setShowQuickRef(false)}
        >
          <div
            className="w-full max-w-3xl bg-white rounded-3xl p-5 sm:p-7 max-h-[90vh] overflow-y-auto shadow-2xl space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-end no-print">
              <button
                type="button"
                onClick={() => setShowQuickRef(false)}
                aria-label={t.closeBtn}
                className="min-h-[44px] min-w-[44px] rounded-xl bg-slate-100 flex items-center justify-center hover:bg-slate-200"
              >
                <X className="w-5 h-5 text-slate-700" aria-hidden="true" />
              </button>
            </div>
            <QuickReferenceContent lang={lang} />
          </div>
        </div>
      )}
    </div>
  );
}
