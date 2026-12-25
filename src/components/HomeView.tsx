import { useEffect, useState } from 'react';
import {
  BadgeCheck,
  Camera,
  ChevronLeft,
  ChevronRight,
  Clock,
  Compass,
  ExternalLink,
  KeyRound,
  Languages,
  MapPin,
  Megaphone,
  Moon,
  MessageSquare,
  Phone,
  Plus,
  ScanBarcode,
  Search,
  ShieldAlert,
  Star,
  Trash2,
  UtensilsCrossed,
} from 'lucide-react';
import { getUserContributionsCount } from '../lib/barcodeContrib';
import type { FavoriteProduct } from '../lib/favoriteProducts';
import { buildGoogleMapsPinUrl } from '../lib/halalMapLogic';
import { getCopy, isRtl } from '../lib/i18n';
import { calculatePrayerTimes, formatTime, nextPrayer } from '../lib/prayerTimes';
import { civilToday, isRamadan } from '../lib/ramadan';
import { sortForHome, type VerifiedPlace } from '../lib/verifiedPlaces';
import { getSavedLocation } from '../services/deviceLocation';
import { loadPrayerPrefs } from '../services/prayerPrefs';
import { fetchActiveVerifiedPlaces, getCachedVerifiedPlaces } from '../services/verifiedPlaces';
import type { Language, ScanHistoryItem, VerdictType } from '../types/halal';
import { verifiedPlaceTypeLabel } from './AdminPlacesPanel';
import { prayerLabel } from './PrayerTimesView';
import { ContactSection } from './ContactSection';
import { DisclaimerBanner } from './DisclaimerBanner';
import { SuggestPlaceDialog } from './SuggestPlaceDialog';

interface HomeViewProps {
  lang: Language;
  history: ScanHistoryItem[];
  onNavigate: (
    tab: 'barcode' | 'photo' | 'menu' | 'restaurant' | 'map' | 'learn_guide' | 'settings' | 'prayer' | 'ramadan'
  ) => void;
  onQuickManualCheck: (rawIngredients: string, titleJa?: string) => void;
  onOpenHistoryItem: (item: ScanHistoryItem) => void;
  onClearHistory: () => void;
  favoriteProducts?: FavoriteProduct[];
  onOpenFavorite?: (barcode: string) => void;
  /** Opens Learn & Guide on the Japanese phrases tab. */
  onOpenPhrases?: () => void;
  /** Opens Learn & Guide on the Beyond food tab. */
  onOpenBeyondFood?: () => void;
}

const SAMPLE_SNIPPETS = {
  halal: {
    titleJa: '植物性スナック (نموذج حلال)',
    text: '植物油脂、酵母エキス、牛乳',
  },
  suspicious: {
    titleJa: 'バタービスケット (نموذج مشبوه)',
    text: '牛乳、ショートニング、乳化剤、香料',
  },
  haram: {
    titleJa: 'カップラーメン (نموذج حرام)',
    text: '油揚げめん(植物油脂、ラード)、ポークエキス、ゼラチン(豚由来)、清酒、調味料(アミノ酸等)',
  },
};

export function verdictBadgeStyle(verdict: VerdictType, lang: Language) {
  switch (verdict) {
    case 'halal':
      return {
        cls: 'bg-emerald-50 text-emerald-800 border-emerald-200',
        label: lang === 'ar' ? 'حلال' : 'Halal',
      };
    case 'haram':
      return {
        cls: 'bg-rose-50 text-rose-800 border-rose-200',
        label: lang === 'ar' ? 'حرام' : 'Haram',
      };
    case 'suspicious_high':
      return {
        cls: 'bg-amber-100 text-amber-900 border-amber-300',
        label: lang === 'ar' ? 'مشبوه (عالي)' : 'Suspicious (High)',
      };
    case 'suspicious_low':
      return {
        cls: 'bg-yellow-50 text-yellow-900 border-yellow-200',
        label: lang === 'ar' ? 'يحتاج تحقق' : 'Needs Check',
      };
    case 'unknown':
      return {
        cls: 'bg-slate-100 text-slate-700 border-slate-300',
        label: lang === 'ar' ? 'تعذر القراءة' : 'Unknown',
      };
  }
}

export function HomeView({
  lang,
  history,
  onNavigate,
  onQuickManualCheck,
  onOpenHistoryItem,
  onClearHistory,
  favoriteProducts = [],
  onOpenFavorite,
  onOpenPhrases,
  onOpenBeyondFood,
}: HomeViewProps) {
  const t = getCopy(lang);
  const [quickText, setQuickText] = useState('');
  const Chevron = isRtl(lang) ? ChevronLeft : ChevronRight;
  const contributionsCount = getUserContributionsCount();
  const [verifiedPlaces, setVerifiedPlaces] = useState<VerifiedPlace[]>(() => getCachedVerifiedPlaces());
  const [suggestOpen, setSuggestOpen] = useState(false);
  const [suggestSent, setSuggestSent] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void fetchActiveVerifiedPlaces().then((list) => {
      if (!cancelled) setVerifiedPlaces(list);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleQuickSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickText.trim()) return;
    onQuickManualCheck(quickText);
  };

  const shortcuts: {
    key: string;
    label: string;
    sub: string;
    Icon: typeof MapPin;
    tileCls: string;
    iconCls: string;
    onClick: () => void;
  }[] = [
    {
      key: 'map',
      label: t.btnHalalMap,
      sub: t.btnHalalMapSub,
      Icon: MapPin,
      tileCls: 'bg-teal-50 border-teal-200 hover:bg-teal-100/70',
      iconCls: 'bg-teal-700/15 text-teal-900',
      onClick: () => onNavigate('map'),
    },
    {
      key: 'menu',
      label: t.btnMenuScanner,
      sub: t.btnMenuScannerSub,
      Icon: UtensilsCrossed,
      tileCls: 'bg-amber-50 border-amber-200 hover:bg-amber-100/70',
      iconCls: 'bg-amber-500/20 text-amber-900',
      onClick: () => onNavigate('menu'),
    },
    {
      key: 'restaurant',
      label: t.btnRestaurantMode,
      sub: t.btnRestaurantModeSub,
      Icon: MessageSquare,
      tileCls: 'bg-indigo-50 border-indigo-200 hover:bg-indigo-100/70',
      iconCls: 'bg-indigo-600/15 text-indigo-900',
      onClick: () => onNavigate('restaurant'),
    },
    {
      key: 'phrases',
      label: t.homeShortcutPhrases,
      sub: t.homeShortcutPhrasesSub,
      Icon: Languages,
      tileCls: 'bg-[#F3F7F5] border-slate-200 hover:bg-teal-50/70 hover:border-teal-300',
      iconCls: 'bg-teal-700/10 text-teal-800',
      onClick: () => (onOpenPhrases ? onOpenPhrases() : onNavigate('learn_guide')),
    },
  ];

  const homePlaces = sortForHome(verifiedPlaces).slice(0, 6);
  const suggestButton = suggestSent ? (
    <p className="text-sm font-semibold text-emerald-800 text-center py-2">{t.suggestPlaceSent}</p>
  ) : (
    <button
      type="button"
      onClick={() => setSuggestOpen(true)}
      className="w-full min-h-[44px] px-4 py-2 rounded-xl border border-dashed border-teal-400 bg-teal-50/50 text-sm font-bold text-teal-900 hover:bg-teal-50 flex items-center justify-center gap-2"
    >
      <Plus className="w-4 h-4" aria-hidden="true" />
      <span>{t.suggestPlaceBtn}</span>
    </button>
  );
  const recentHistory = history.slice(0, 10);
  let inRamadan = false;
  try {
    inRamadan = isRamadan(civilToday());
  } catch {
    // Old browsers without the Islamic calendar: just hide the banner.
  }
  // Next prayer on the home button, only if a location was saved before (never prompts here).
  const savedLoc = getSavedLocation();
  const homeNow = new Date();
  const homeNext = savedLoc
    ? nextPrayer(calculatePrayerTimes(homeNow, savedLoc.lat, savedLoc.lng, loadPrayerPrefs()), homeNow)
    : null;

  return (
    <div className="space-y-8">
      {/* Hero: the two main actions */}
      <section className="rounded-3xl bg-white border border-slate-200 p-6 sm:p-8 shadow-sm">
        <div className="max-w-2xl space-y-3">
          <h1
            className="text-2xl sm:text-4xl font-extrabold text-slate-900 leading-tight"
            style={{ textWrap: 'balance' }}
          >
            {t.heroTitle}
          </h1>
          <p className="text-sm sm:text-base text-slate-600 leading-relaxed">{t.heroDesc}</p>
        </div>

        <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
          <button
            type="button"
            onClick={() => onNavigate('barcode')}
            className="group min-h-[112px] w-full flex items-center justify-between gap-4 p-5 rounded-2xl bg-teal-700 text-white hover:bg-teal-800 active:scale-[0.99] transition-all text-start shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
          >
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
                <ScanBarcode className="w-7 h-7 text-white" aria-hidden="true" />
              </div>
              <div>
                <div className="text-lg sm:text-xl font-bold">{t.btnScanBarcode}</div>
                <div className="text-xs text-teal-100 mt-0.5">{t.btnScanBarcodeSub}</div>
              </div>
            </div>
            <Chevron className="w-5 h-5 text-teal-100 shrink-0" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => onNavigate('photo')}
            className="group min-h-[112px] w-full flex items-center justify-between gap-4 p-5 rounded-2xl bg-slate-900 text-white hover:bg-slate-800 active:scale-[0.99] transition-all text-start shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
          >
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
                <Camera className="w-7 h-7 text-white" aria-hidden="true" />
              </div>
              <div>
                <div className="text-lg sm:text-xl font-bold">{t.btnPhotoLabel}</div>
                <div className="text-xs text-slate-300 mt-0.5">{t.btnPhotoLabelSub}</div>
              </div>
            </div>
            <Chevron className="w-5 h-5 text-slate-300 shrink-0" aria-hidden="true" />
          </button>
        </div>

        {contributionsCount > 0 && (
          <div className="mt-4 inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-900">
            <span>{t.contributionsBadge}</span>
            <span className="tabular-nums font-extrabold">{contributionsCount}</span>
          </div>
        )}
      </section>

      {/* Quick Manual Check + Samples */}
      <section className="rounded-3xl bg-white border border-slate-200 p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <h2 className="text-base font-bold text-slate-900">{t.quickManualTitle}</h2>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-slate-500">{t.trySample}</span>
            <button
              type="button"
              onClick={() =>
                onQuickManualCheck(SAMPLE_SNIPPETS.halal.text, SAMPLE_SNIPPETS.halal.titleJa)
              }
              className="min-h-[36px] px-3 py-1 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 font-semibold hover:bg-emerald-100 transition-colors whitespace-nowrap"
            >
              {t.sampleHalal}
            </button>
            <button
              type="button"
              onClick={() =>
                onQuickManualCheck(
                  SAMPLE_SNIPPETS.suspicious.text,
                  SAMPLE_SNIPPETS.suspicious.titleJa
                )
              }
              className="min-h-[36px] px-3 py-1 rounded-lg bg-amber-50 text-amber-900 border border-amber-200 font-semibold hover:bg-amber-100 transition-colors whitespace-nowrap"
            >
              {t.sampleSuspicious}
            </button>
            <button
              type="button"
              onClick={() =>
                onQuickManualCheck(SAMPLE_SNIPPETS.haram.text, SAMPLE_SNIPPETS.haram.titleJa)
              }
              className="min-h-[36px] px-3 py-1 rounded-lg bg-rose-50 text-rose-800 border border-rose-200 font-semibold hover:bg-rose-100 transition-colors whitespace-nowrap"
            >
              {t.sampleHaram}
            </button>
          </div>
        </div>

        <form onSubmit={handleQuickSubmit} className="flex flex-col sm:flex-row gap-3">
          <label htmlFor="quick-manual-input" className="sr-only">
            {t.quickManualTitle}
          </label>
          <input
            id="quick-manual-input"
            type="text"
            value={quickText}
            onChange={(e) => setQuickText(e.target.value)}
            placeholder={t.quickManualPlaceholder}
            className="flex-1 min-h-[48px] px-4 py-3 rounded-xl border border-slate-300 bg-slate-50/50 text-sm text-slate-900 font-jp placeholder:font-sans focus:bg-white focus:border-teal-700 focus:outline-none"
          />
          <button
            type="submit"
            disabled={!quickText.trim()}
            className="min-h-[48px] px-6 py-3 rounded-xl bg-teal-700 text-white text-sm font-semibold hover:bg-teal-800 disabled:opacity-45 disabled:cursor-not-allowed transition-colors flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
          >
            <Search className="w-4 h-4" aria-hidden="true" />
            <span>{t.quickManualAction}</span>
          </button>
        </form>
      </section>

      {/* 4 shortcuts */}
      <nav aria-label={t.navHome} className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {shortcuts.map(({ key, label, sub, Icon, tileCls, iconCls, onClick }) => (
          <button
            key={key}
            type="button"
            onClick={onClick}
            className={`min-h-[104px] w-full p-4 rounded-2xl border text-slate-900 text-start transition-all flex flex-col gap-2.5 ${tileCls}`}
          >
            <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${iconCls}`}>
              <Icon className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <div className="text-sm font-bold leading-snug">{label}</div>
              <div className="text-[11px] text-slate-600 mt-0.5 leading-snug line-clamp-2">{sub}</div>
            </div>
          </button>
        ))}
      </nav>

      {/* Beyond-food awareness (one slim row) */}
      <button
        type="button"
        onClick={() => (onOpenBeyondFood ? onOpenBeyondFood() : onNavigate('learn_guide'))}
        className="w-full min-h-[56px] px-4 py-3 rounded-2xl bg-rose-50 border border-rose-200 hover:bg-rose-100/70 transition-colors flex items-center justify-between gap-3 text-start"
      >
        <span className="flex items-center gap-2.5 text-sm font-bold text-slate-900">
          <ShieldAlert className="w-5 h-5 text-rose-700" aria-hidden="true" />
          {t.subTabBeyondFood}
        </span>
        <Chevron className="w-4 h-4 text-rose-700" aria-hidden="true" />
      </button>

      {/* Shown automatically during Ramadan only */}
      {inRamadan && (
        <button
          type="button"
          onClick={() => onNavigate('ramadan')}
          className="w-full min-h-[56px] px-4 py-3 rounded-2xl bg-indigo-900 text-white hover:bg-indigo-800 transition-colors flex items-center justify-between gap-3 text-start"
        >
          <span className="flex items-center gap-2.5 text-sm font-bold">
            <Moon className="w-5 h-5 text-amber-300" aria-hidden="true" />
            {t.ramadanKareem} · {t.ramadanOpen}
          </span>
          <Chevron className="w-4 h-4 text-indigo-200" aria-hidden="true" />
        </button>
      )}

      {/* Prayer times & qibla (one slim row) */}
      <button
        type="button"
        onClick={() => onNavigate('prayer')}
        className="w-full min-h-[56px] px-4 py-3 rounded-2xl bg-white border border-slate-200 hover:border-teal-300 hover:bg-teal-50/50 transition-colors flex items-center justify-between gap-3 text-start"
      >
        <span className="flex items-center gap-2.5 text-sm font-bold text-slate-900">
          <Compass className="w-5 h-5 text-teal-700" aria-hidden="true" />
          {t.prayerHomeBtn}
        </span>
        <span className="flex items-center gap-2 text-xs text-slate-600">
          {homeNext && (
            <span>
              {prayerLabel(homeNext.name, lang)}{' '}
              <span className="font-extrabold text-teal-800 tabular-nums" dir="ltr">
                {formatTime(homeNext.at)}
              </span>
            </span>
          )}
          <Chevron className="w-4 h-4 text-slate-400" aria-hidden="true" />
        </span>
      </button>

      {/* Places & announcements managed by the Halalk admin */}
      {homePlaces.length > 0 && (
        <section className="rounded-3xl bg-white border border-slate-200 p-6 space-y-4">
          <div className="flex items-center gap-2">
            <BadgeCheck className="w-5 h-5 text-amber-600" aria-hidden="true" />
            <h2 className="text-base font-bold text-slate-900">{t.homePlacesTitle}</h2>
          </div>
          <ul className="space-y-3">
            {homePlaces.map((p) => {
              const isAnnouncement = p.type === 'announcement';
              return (
                <li
                  key={p.id}
                  className={`rounded-2xl border p-4 space-y-2 ${
                    isAnnouncement ? 'bg-amber-50/60 border-amber-200' : 'bg-slate-50/60 border-slate-200'
                  }`}
                >
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
                    <span
                      className={`px-2 py-0.5 rounded-md border inline-flex items-center gap-1 ${
                        isAnnouncement
                          ? 'bg-amber-100 border-amber-300 text-amber-950'
                          : 'bg-teal-50 border-teal-200 text-teal-900'
                      }`}
                    >
                      {isAnnouncement && <Megaphone className="w-3 h-3" aria-hidden="true" />}
                      {verifiedPlaceTypeLabel(p.type, lang)}
                    </span>
                    {!isAnnouncement && (
                      <span className="px-2 py-0.5 rounded-md border bg-amber-100 border-amber-400 text-amber-950">
                        ✓ {t.verifiedByHalalk}
                      </span>
                    )}
                  </div>
                  <div className="text-sm font-bold text-slate-900 font-jp">{p.name}</div>
                  {p.description && (
                    <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-wrap">{p.description}</p>
                  )}
                  {p.address && (
                    <p className="text-xs text-slate-500 flex items-start gap-1">
                      <MapPin className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />
                      <span>{p.address}</span>
                    </p>
                  )}
                  {(p.lat !== null || p.phone || p.link) && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      {p.lat !== null && p.lng !== null && (
                        <a
                          href={buildGoogleMapsPinUrl(p.lat, p.lng)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="min-h-[36px] px-3 py-1.5 rounded-xl bg-teal-700 text-white text-xs font-bold inline-flex items-center gap-1.5 hover:bg-teal-800"
                        >
                          <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{t.mapOpenInGoogleMaps}</span>
                        </a>
                      )}
                      {p.phone && (
                        <a
                          href={`tel:${p.phone.replace(/\s+/g, '')}`}
                          dir="ltr"
                          className="min-h-[36px] px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-xs font-bold text-slate-800 inline-flex items-center gap-1.5 hover:bg-slate-100"
                        >
                          <Phone className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{p.phone}</span>
                        </a>
                      )}
                      {p.link && (
                        <a
                          href={p.link}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="min-h-[36px] px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-xs font-bold text-slate-800 inline-flex items-center gap-1.5 hover:bg-slate-100"
                        >
                          <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{t.homePlacesLink}</span>
                        </a>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
          {suggestButton}
        </section>
      )}
      {homePlaces.length === 0 && (
        <section className="rounded-3xl bg-white border border-slate-200 p-4">{suggestButton}</section>
      )}
      {suggestOpen && (
        <SuggestPlaceDialog
          lang={lang}
          onClose={() => setSuggestOpen(false)}
          onSent={() => {
            setSuggestOpen(false);
            setSuggestSent(true);
          }}
        />
      )}

      {/* Favourite products (shown only when the user has saved some) */}
      {favoriteProducts.length > 0 && onOpenFavorite && (
        <section className="rounded-3xl bg-white border border-slate-200 p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Star className="w-5 h-5 text-amber-500 fill-amber-400" aria-hidden="true" />
            <h2 className="text-base font-bold text-slate-900">{t.favoriteProductsTitle}</h2>
          </div>
          <div className="divide-y divide-slate-100">
            {favoriteProducts.map((fav) => {
              const badge = verdictBadgeStyle(fav.seenVerdict, lang);
              const title =
                lang === 'ar' ? fav.name_ja || fav.name_en || fav.barcode : fav.name_en || fav.name_ja || fav.barcode;
              return (
                <button
                  key={fav.barcode}
                  type="button"
                  onClick={() => onOpenFavorite(fav.barcode)}
                  className="w-full min-h-[56px] py-3 px-2 flex items-center justify-between gap-4 text-start hover:bg-slate-50 rounded-xl transition-colors"
                >
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="text-sm font-semibold text-slate-900 truncate font-jp">{title}</div>
                    <div className="text-xs text-slate-500 font-mono-code">{fav.barcode}</div>
                  </div>
                  <span
                    className={`px-3 py-1 rounded-lg border text-xs font-bold whitespace-nowrap shrink-0 ${badge.cls}`}
                  >
                    {badge.label}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Recent Scan History */}
      <section className="rounded-3xl bg-white border border-slate-200 p-6 space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <Clock className="w-5 h-5 text-slate-500" aria-hidden="true" />
            <h2 className="text-base font-bold text-slate-900">{t.recentScans}</h2>
          </div>
          {history.length > 0 && (
            <button
              type="button"
              onClick={onClearHistory}
              className="min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-600 hover:text-rose-700 hover:bg-rose-50 transition-colors flex items-center gap-1.5 whitespace-nowrap"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{t.clearHistory}</span>
            </button>
          )}
        </div>

        {recentHistory.length === 0 ? (
          <p className="text-sm text-slate-500 py-4 text-center">{t.noHistory}</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {recentHistory.map((item) => {
              const badge = verdictBadgeStyle(item.verdict, lang);
              const title =
                lang === 'ar'
                  ? item.name_ja || item.name_en || item.barcode || 'منتج مفحوص'
                  : item.name_en || item.name_ja || item.barcode || 'Scanned product';
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onOpenHistoryItem(item)}
                  className="w-full min-h-[60px] py-3 px-2 flex items-center justify-between gap-4 text-start hover:bg-slate-50 rounded-xl transition-colors"
                >
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="text-sm font-semibold text-slate-900 truncate font-jp">
                      {title}
                    </div>
                    <div className="text-xs text-slate-500 flex items-center gap-2">
                      {item.barcode && (
                        <>
                          <span className="font-mono-code">{item.barcode}</span>
                          <span aria-hidden="true">·</span>
                        </>
                      )}
                      <span>
                        {new Date(item.scannedAt).toLocaleDateString(
                          lang === 'ar' ? 'ar-EG' : 'en-US',
                          { month: 'short', day: 'numeric' }
                        )}
                      </span>
                    </div>
                  </div>
                  <span
                    className={`px-3 py-1 rounded-lg border text-xs font-bold whitespace-nowrap shrink-0 ${badge.cls}`}
                  >
                    {badge.label}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Gemini key card (kept once, lower on the page) */}
      <button
        type="button"
        onClick={() => onNavigate('settings')}
        className="min-h-[84px] w-full flex items-center justify-between gap-4 p-4 sm:p-5 rounded-2xl bg-emerald-50 text-slate-900 border border-emerald-200 hover:bg-emerald-100/70 transition-all text-start"
      >
        <div className="flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-emerald-700/15 flex items-center justify-center shrink-0">
            <KeyRound className="w-5 h-5 text-emerald-900" aria-hidden="true" />
          </div>
          <div>
            <div className="text-sm sm:text-base font-bold">{t.btnGeminiSettings}</div>
            <div className="text-xs text-slate-600 mt-0.5">{t.btnGeminiSettingsSub}</div>
          </div>
        </div>
        <Chevron className="w-5 h-5 text-emerald-900 shrink-0" aria-hidden="true" />
      </button>

      <ContactSection lang={lang} />

      <DisclaimerBanner lang={lang} />
    </div>
  );
}
