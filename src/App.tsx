import { useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  BookOpen,
  Home,
  KeyRound,
  Languages,
  MapPin,
  MessageSquare,
  ScanBarcode,
} from 'lucide-react';
import { BarcodeView } from './components/BarcodeView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { FavoriteChangesBanner } from './components/FavoriteChangesBanner';
import { HalalMapView } from './components/HalalMapView';
import { HomeView } from './components/HomeView';
import { NearbyPlacesBanner } from './components/NearbyPlacesBanner';
import { PrayerTimesView } from './components/PrayerTimesView';
import { RamadanView } from './components/RamadanView';
import type { VerifiedPlace } from './lib/verifiedPlaces';
import { checkNewNearbyPlaces } from './services/nearbyAlert';
import { isAdminEntry } from './config/features';
import { LearnAndGuideView, type LearnGuideSubTab } from './components/LearnAndGuideView';
import { MenuScannerView } from './components/MenuScannerView';
import { PhotoAndManualView } from './components/PhotoAndManualView';
import { RestaurantModeView } from './components/RestaurantModeView';
import { ResultView } from './components/ResultView';
import { SettingsView } from './components/SettingsView';
import { TrialLimitModal } from './components/TrialLimitModal';
import { auth, signOutUser } from './firebase';
import {
  detectVerdictChanges,
  isFavoriteProduct,
  loadFavoriteProducts,
  markVerdictSeen,
  saveFavoriteProducts,
  toggleFavoriteProduct,
  type FavoriteProduct,
  type VerdictChange,
} from './lib/favoriteProducts';
import { getCopy, isLanguage, isRtl, LANGUAGES } from './lib/i18n';
import { evaluateIngredients, parseJapaneseIngredientsText } from './lib/judge';
import {
  addScanHistoryItem,
  clearScanHistory,
  getCachedProduct,
  getFavoriteRuleIds,
  getScanHistory,
  toggleFavoriteRuleId,
} from './services/productCache';
import type {
  CachedProduct,
  Language,
  ScanHistoryItem,
  VerdictType,
} from './types/halal';

type ActiveTab =
  | 'home'
  | 'barcode'
  | 'photo'
  | 'menu'
  | 'restaurant'
  | 'map'
  | 'learn_guide'
  | 'settings'
  | 'prayer'
  | 'ramadan';

interface ActiveResultState {
  scanItem: ScanHistoryItem;
  cachedProduct?: CachedProduct;
  isStale?: boolean;
  fromCache?: boolean;
  isNewContribution?: boolean;
}

const LANG_STORAGE_KEY = 'halalk_lang_v1';

export default function App() {
  const [lang, setLang] = useState<Language>(() => {
    try {
      const saved = localStorage.getItem(LANG_STORAGE_KEY);
      return isLanguage(saved) ? saved : 'ar';
    } catch {
      return 'ar';
    }
  });
  const [activeTab, setActiveTab] = useState<ActiveTab>(() => (isAdminEntry() ? 'settings' : 'home'));
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [history, setHistory] = useState<ScanHistoryItem[]>(() => getScanHistory());
  const [favorites, setFavorites] = useState<string[]>(() => getFavoriteRuleIds());
  const [activeResult, setActiveResult] = useState<ActiveResultState | null>(null);
  const [favoriteProducts, setFavoriteProducts] = useState<FavoriteProduct[]>(() =>
    loadFavoriteProducts()
  );
  const [verdictChanges, setVerdictChanges] = useState<VerdictChange[]>([]);
  const [learnSubTab, setLearnSubTab] = useState<LearnGuideSubTab>('ingredients');
  const [newNearby, setNewNearby] = useState<VerifiedPlace[]>([]);

  // "New halal place near you": once per app open, in-app only.
  useEffect(() => {
    void checkNewNearbyPlaces()
      .then(setNewNearby)
      .catch(() => {});
  }, []);

  const [trialModal, setTrialModal] = useState<{ open: boolean; reason?: string }>({
    open: false,
  });

  const [photoPrefill, setPhotoPrefill] = useState<{
    barcode: string;
    nameJa: string;
    manufacturer: string;
    mode: 'photo' | 'manual';
  }>({ barcode: '', nameJa: '', manufacturer: '', mode: 'photo' });

  const [restaurantPrefill, setRestaurantPrefill] = useState<{
    dishName: string;
    restaurantName: string;
  }>({ dishName: '', restaurantName: '' });

  const t = getCopy(lang);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = isRtl(lang) ? 'rtl' : 'ltr';
    try {
      localStorage.setItem(LANG_STORAGE_KEY, lang);
    } catch {
      // Private mode: the choice just isn't remembered.
    }
  }, [lang]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setCurrentUser(user);
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [activeTab, activeResult]);

  // Favourite products: look for verdict changes when the app opens, comes back
  // online, or returns to the foreground (at most every 10 minutes).
  useEffect(() => {
    let lastCheck = 0;
    let cancelled = false;
    const check = async () => {
      if (Date.now() - lastCheck < 10 * 60 * 1000) return;
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
      lastCheck = Date.now();
      const list = loadFavoriteProducts().slice(0, 50);
      if (list.length === 0) return;
      const latest: Record<string, VerdictType | undefined> = {};
      for (const fav of list) {
        try {
          const { product } = await getCachedProduct(fav.barcode);
          if (product?.verdict) latest[fav.barcode] = product.verdict;
        } catch {
          // Offline or not found: skip this product.
        }
      }
      if (!cancelled) setVerdictChanges(detectVerdictChanges(list, latest));
    };
    const onVisible = () => {
      if (document.visibilityState === 'visible') void check();
    };
    void check();
    window.addEventListener('online', check);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      cancelled = true;
      window.removeEventListener('online', check);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  // Opening a favourite's result counts as having seen its current verdict.
  useEffect(() => {
    const barcode = activeResult?.scanItem.barcode;
    if (!barcode) return;
    const verdict = activeResult.cachedProduct?.verdict ?? activeResult.scanItem.verdict;
    setFavoriteProducts((prev) => {
      if (!isFavoriteProduct(prev, barcode)) return prev;
      const next = markVerdictSeen(prev, barcode, verdict);
      return next === prev ? prev : saveFavoriteProducts(next);
    });
    setVerdictChanges((prev) => prev.filter((c) => c.barcode !== barcode));
  }, [activeResult]);

  const handleToggleProductFavorite = () => {
    if (!activeResult?.scanItem.barcode) return;
    const item = activeResult.scanItem;
    setFavoriteProducts((prev) =>
      saveFavoriteProducts(
        toggleFavoriteProduct(prev, {
          barcode: item.barcode!,
          name_ja: item.name_ja,
          name_en: item.name_en,
          verdict: activeResult.cachedProduct?.verdict ?? item.verdict,
        })
      )
    );
  };

  const handleOpenFavorite = async (barcode: string) => {
    const { product, isStale } = await getCachedProduct(barcode);
    if (product) {
      setActiveTab('home');
      setActiveResult({
        scanItem: {
          id: `fav-${barcode}`,
          barcode: product.barcode,
          name_ja: product.name_ja,
          name_en: product.name_en,
          manufacturer: product.manufacturer,
          verdict: product.verdict,
          source: product.source,
          ingredients: product.ingredients,
          allergen_notices: product.allergen_notices,
          verdict_details: product.verdict_details,
          halal_logo_detected: product.halal_logo_detected,
          halal_logo_text: product.halal_logo_text,
          scannedAt: new Date().toISOString(),
        },
        cachedProduct: product,
        isStale,
        fromCache: true,
      });
      return;
    }
    const fromHistory = history.find((h) => h.barcode === barcode);
    if (fromHistory) setActiveResult({ scanItem: fromHistory });
  };

  const handleDismissVerdictChange = (change: VerdictChange) => {
    setFavoriteProducts((prev) => saveFavoriteProducts(markVerdictSeen(prev, change.barcode, change.to)));
    setVerdictChanges((prev) => prev.filter((c) => c.barcode !== change.barcode));
  };

  const handleNavigate = (tab: ActiveTab) => {
    setActiveResult(null);
    if (tab !== 'photo') {
      setPhotoPrefill({ barcode: '', nameJa: '', manufacturer: '', mode: 'photo' });
    }
    if (tab !== 'restaurant') {
      setRestaurantPrefill({ dishName: '', restaurantName: '' });
    }
    setLearnSubTab('ingredients');
    setActiveTab(tab);
  };

  const handleOpenPhrases = () => {
    handleNavigate('learn_guide');
    setLearnSubTab('phrases');
  };

  const handleOpenBeyondFood = () => {
    handleNavigate('learn_guide');
    setLearnSubTab('beyond_food');
  };

  const handleOpenSettings = () => {
    setTrialModal({ open: false });
    setActiveResult(null);
    setActiveTab('settings');
  };

  const handleTrialExhausted = (reason?: string) => {
    setTrialModal({ open: true, reason });
  };

  const handleOpenRestaurantMode = (opts?: { dishName?: string; restaurantName?: string }) => {
    setActiveResult(null);
    setRestaurantPrefill({
      dishName: opts?.dishName || '',
      restaurantName: opts?.restaurantName || '',
    });
    setActiveTab('restaurant');
  };

  const handleToggleFavorite = (ruleId: string) => {
    setFavorites(toggleFavoriteRuleId(ruleId));
  };

  const handleQuickManualCheck = (rawText: string, titleJa?: string) => {
    const tokens = parseJapaneseIngredientsText(rawText);
    const judgment = evaluateIngredients(tokens.map((ja) => ({ ja })));
    const scanItem: ScanHistoryItem = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name_ja: titleJa || (lang === 'ar' ? 'فحص سريع' : 'Quick Check'),
      name_en: titleJa || 'Quick Check',
      manufacturer: '',
      verdict: judgment.verdict,
      source: 'user_photo',
      ingredients: judgment.ingredients,
      allergen_notices: judgment.allergen_notices,
      verdict_details: judgment.verdict_details,
      scannedAt: new Date().toISOString(),
    };
    setHistory(addScanHistoryItem(scanItem));
    setActiveResult({ scanItem });
  };

  const handleBarcodeResolved = (
    product: CachedProduct,
    isStale: boolean,
    fromCache: boolean,
    isNewContribution = false
  ) => {
    const scanItem: ScanHistoryItem = {
      id: `${Date.now()}-${product.barcode}`,
      barcode: product.barcode,
      name_ja: product.name_ja,
      name_en: product.name_en,
      manufacturer: product.manufacturer,
      verdict: product.verdict,
      source: product.source,
      ingredients: product.ingredients,
      allergen_notices: product.allergen_notices,
      verdict_details: product.verdict_details,
      halal_logo_detected: product.halal_logo_detected,
      halal_logo_text: product.halal_logo_text,
      scannedAt: new Date().toISOString(),
    };
    setHistory(addScanHistoryItem(scanItem));
    setActiveResult({
      scanItem,
      cachedProduct: product,
      isStale,
      fromCache,
      isNewContribution,
    });
  };

  const handleFallbackToPhoto = (
    barcode: string,
    nameJa = '',
    manufacturer = '',
    mode: 'photo' | 'manual' = 'photo'
  ) => {
    setPhotoPrefill({ barcode, nameJa, manufacturer, mode });
    setActiveResult(null);
    setActiveTab('photo');
  };

  const handlePhotoAnalysisComplete = ({
    cachedProduct,
    scanItem,
    isNewContribution = false,
  }: {
    cachedProduct?: CachedProduct;
    scanItem: ScanHistoryItem;
    isNewContribution?: boolean;
  }) => {
    setHistory(addScanHistoryItem(scanItem));
    setActiveResult({
      scanItem,
      cachedProduct,
      isStale: false,
      fromCache: false,
      isNewContribution,
    });
  };

  const handleOpenHistoryItem = async (item: ScanHistoryItem) => {
    if (item.barcode) {
      const { product, isStale } = await getCachedProduct(item.barcode);
      if (product) {
        setActiveResult({
          // Once the admin has checked the product, their verdict replaces the one in the history.
          scanItem: product.admin_reviewed
            ? {
                ...item,
                verdict: product.verdict,
                ingredients: product.ingredients,
                allergen_notices: product.allergen_notices,
                verdict_details: product.verdict_details,
              }
            : item,
          cachedProduct: product,
          isStale,
          fromCache: true,
        });
        return;
      }
    }
    setActiveResult({ scanItem: item });
  };

  const handleClearHistory = () => {
    clearScanHistory();
    setHistory([]);
  };

  const desktopNavItems: { id: ActiveTab; label: string }[] = [
    { id: 'barcode', label: t.navBarcode },
    { id: 'photo', label: t.navPhoto },
    { id: 'restaurant', label: t.navRestaurant },
    { id: 'map', label: t.navMap },
    { id: 'learn_guide', label: t.navLearnGuide },
  ];

  const mobileNavItems: { id: ActiveTab; label: string; Icon: typeof Home }[] = [
    { id: 'home', label: t.navHome, Icon: Home },
    { id: 'barcode', label: t.navBarcode, Icon: ScanBarcode },
    { id: 'restaurant', label: t.navRestaurant, Icon: MessageSquare },
    { id: 'map', label: t.navMap, Icon: MapPin },
    { id: 'learn_guide', label: t.navLearnGuide, Icon: BookOpen },
  ];

  return (
    <ErrorBoundary>
      <div className="min-h-screen flex flex-col bg-[#F8FAF9] text-slate-900">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 h-12 md:h-16 bg-white/95 backdrop-blur-md border-b border-slate-200 no-print">
          <div className="max-w-6xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => handleNavigate('home')}
              className="text-base sm:text-lg font-extrabold tracking-tight text-slate-900 whitespace-nowrap shrink-0 hover:text-teal-700 transition-colors flex items-center gap-1.5"
            >
              <span>{t.appNameAr}</span>
              <span className="text-teal-700 font-bold font-sans">{t.appNameEn}</span>
            </button>

            <nav
              aria-label="Primary navigation"
              className="hidden md:flex items-center gap-4 lg:gap-5 text-sm font-semibold text-slate-600"
            >
              {desktopNavItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavigate(item.id)}
                  className={`py-1.5 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                    activeTab === item.id && !activeResult
                      ? 'border-teal-700 text-teal-800'
                      : 'border-transparent hover:text-slate-900'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </nav>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleOpenSettings}
                aria-label={t.settingsTitle}
                title={t.settingsTitle}
                className={`min-h-[36px] min-w-[36px] md:min-h-[40px] px-2.5 rounded-xl border text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 shrink-0 ${
                  activeTab === 'settings' && !activeResult
                    ? 'bg-teal-700 text-white border-teal-800'
                    : 'bg-slate-100 text-slate-700 border-slate-200 hover:bg-slate-200'
                }`}
              >
                <KeyRound className="w-3.5 h-3.5" aria-hidden="true" />
                <span className="hidden lg:inline">{t.navSettings}</span>
              </button>

              <label className="relative min-h-[36px] md:min-h-[40px] px-3.5 py-1.5 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer">
                <Languages className="w-3.5 h-3.5" aria-hidden="true" />
                <span className="sr-only">Language</span>
                <select
                  value={lang}
                  onChange={(e) => setLang(e.target.value as Language)}
                  aria-label="Language"
                  className="bg-transparent text-white text-xs font-semibold outline-none cursor-pointer appearance-none"
                >
                  {LANGUAGES.map((l) => (
                    <option key={l.code} value={l.code} className="text-slate-900">
                      {l.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </div>
        </header>

        {/* Main Content */}
        <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-6 pb-20 md:pb-10">
          {activeTab === 'home' && !activeResult && (
            <NearbyPlacesBanner
              lang={lang}
              places={newNearby}
              onOpenMap={() => {
                setNewNearby([]);
                handleNavigate('map');
              }}
              onDismiss={() => setNewNearby([])}
            />
          )}
          <FavoriteChangesBanner
            lang={lang}
            changes={verdictChanges}
            onOpen={(barcode) => void handleOpenFavorite(barcode)}
            onDismiss={handleDismissVerdictChange}
          />
          {activeResult ? (
            <ResultView
              lang={lang}
              currentUser={currentUser}
              scanItem={activeResult.scanItem}
              cachedProduct={activeResult.cachedProduct}
              isStale={activeResult.isStale}
              fromCache={activeResult.fromCache}
              isNewContribution={activeResult.isNewContribution}
              favorites={favorites}
              onToggleFavorite={handleToggleFavorite}
              isProductFavorite={isFavoriteProduct(favoriteProducts, activeResult.scanItem.barcode)}
              onToggleProductFavorite={handleToggleProductFavorite}
              onUpdateCachedProduct={(updated) =>
                setActiveResult((prev) =>
                  prev ? { ...prev, cachedProduct: updated } : prev
                )
              }
              onOpenRestaurantMode={(dishName) =>
                handleOpenRestaurantMode({ dishName })
              }
              onTrialExhausted={handleTrialExhausted}
              onOpenSettings={handleOpenSettings}
              onBack={() => setActiveResult(null)}
            />
          ) : activeTab === 'home' ? (
            <HomeView
              lang={lang}
              history={history}
              onNavigate={handleNavigate}
              onQuickManualCheck={handleQuickManualCheck}
              onOpenHistoryItem={handleOpenHistoryItem}
              onClearHistory={handleClearHistory}
              favoriteProducts={favoriteProducts}
              onOpenFavorite={(barcode) => void handleOpenFavorite(barcode)}
              onOpenPhrases={handleOpenPhrases}
              onOpenBeyondFood={handleOpenBeyondFood}
            />
          ) : activeTab === 'barcode' ? (
            <BarcodeView
              lang={lang}
              onBack={() => handleNavigate('home')}
              onTrialExhausted={handleTrialExhausted}
              onOpenSettings={handleOpenSettings}
              onProductResolved={handleBarcodeResolved}
              onFallbackToPhoto={handleFallbackToPhoto}
            />
          ) : activeTab === 'photo' ? (
            <PhotoAndManualView
              lang={lang}
              initialMode={photoPrefill.mode}
              prefillBarcode={photoPrefill.barcode}
              prefillNameJa={photoPrefill.nameJa}
              prefillManufacturer={photoPrefill.manufacturer}
              onBack={() => handleNavigate('home')}
              onTrialExhausted={handleTrialExhausted}
              onOpenSettings={handleOpenSettings}
              onAnalysisComplete={handlePhotoAnalysisComplete}
            />
          ) : activeTab === 'menu' ? (
            <MenuScannerView
              lang={lang}
              onBack={() => handleNavigate('home')}
              onTrialExhausted={handleTrialExhausted}
              onOpenSettings={handleOpenSettings}
            />
          ) : activeTab === 'restaurant' ? (
            <RestaurantModeView
              lang={lang}
              initialDishName={restaurantPrefill.dishName}
              initialRestaurantName={restaurantPrefill.restaurantName}
              onTrialExhausted={handleTrialExhausted}
              onBack={() => handleNavigate('home')}
            />
          ) : activeTab === 'map' ? (
            <HalalMapView
              lang={lang}
              onBack={() => handleNavigate('home')}
              onOpenRestaurantMode={(restaurantName) =>
                handleOpenRestaurantMode({ restaurantName })
              }
            />
          ) : activeTab === 'prayer' ? (
            <PrayerTimesView
              lang={lang}
              onBack={() => handleNavigate('home')}
              extra={
                <button
                  type="button"
                  onClick={() => handleNavigate('ramadan')}
                  className="w-full min-h-[52px] px-4 rounded-2xl bg-indigo-50 border border-indigo-200 text-indigo-950 text-sm font-bold flex items-center justify-between hover:bg-indigo-100"
                >
                  <span>
                    {t.ramadanTitle} · {t.ramadanOpen}
                  </span>
                  <span aria-hidden="true">{isRtl(lang) ? '‹' : '›'}</span>
                </button>
              }
            />
          ) : activeTab === 'ramadan' ? (
            <RamadanView lang={lang} onBack={() => handleNavigate('prayer')} />
          ) : activeTab === 'settings' ? (
            <SettingsView
              lang={lang}
              onBack={() => handleNavigate('home')}
            />
          ) : (
            <LearnAndGuideView
              key={learnSubTab}
              lang={lang}
              initialSubTab={learnSubTab}
              favorites={favorites}
              onToggleFavorite={handleToggleFavorite}
            />
          )}
        </main>

        {/* Quiet Desktop Footer */}
        <footer className="hidden md:block border-t border-slate-200 bg-white/70 py-4 no-print">
          <div className="max-w-6xl mx-auto px-6 flex items-center justify-between text-xs text-slate-500">
            <span>
              {t.appName} · {t.appSubtitle}
            </span>
            {currentUser && !currentUser.isAnonymous && (
              <div className="flex items-center gap-3">
                <span>
                  {t.signedInAs} {currentUser.displayName || currentUser.email}
                </span>
                <button
                  type="button"
                  onClick={() => void signOutUser()}
                  className="text-slate-700 hover:underline font-semibold"
                >
                  {t.signOut}
                </button>
              </div>
            )}
          </div>
        </footer>

        {/* Mobile Bottom Tab Bar (56px height) */}
        <nav
          aria-label="Mobile bottom navigation"
          className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-14 bg-white/95 backdrop-blur-md border-t border-slate-200 grid grid-cols-5 items-center no-print"
        >
          {mobileNavItems.map((item) => {
            const Icon = item.Icon;
            const active = activeTab === item.id && !activeResult;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavigate(item.id)}
                className={`h-full flex flex-col items-center justify-center gap-0.5 transition-colors ${
                  active ? 'text-teal-700 font-bold' : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <Icon className="w-5 h-5" aria-hidden="true" />
                <span className="text-[11px] whitespace-nowrap">{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Friendly Trial Exhausted Sheet */}
        <TrialLimitModal
          open={trialModal.open}
          reason={trialModal.reason}
          lang={lang}
          onClose={() => setTrialModal({ open: false })}
          onSetupKey={handleOpenSettings}
          onUseManual={() => {
            setTrialModal({ open: false });
            handleFallbackToPhoto('', '', '', 'manual');
          }}
          onUseBarcode={() => {
            setTrialModal({ open: false });
            handleNavigate('barcode');
          }}
          onUseLearnGuide={() => {
            setTrialModal({ open: false });
            handleNavigate('learn_guide');
          }}
        />
      </div>
    </ErrorBoundary>
  );
}
