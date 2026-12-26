import { useEffect, useRef, useState } from 'react';
import { BrowserMultiFormatReader } from '@zxing/browser';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Camera,
  CameraOff,
  CheckCircle2,
  ExternalLink,
  FileText,
  Globe,
  Loader2,
  PackagePlus,
  Search,
} from 'lucide-react';
import {
  getUserContributionsCount,
  incrementUserContributionsCount,
} from '../lib/barcodeContrib';
import { getCopy, isRtl } from '../lib/i18n';
import {
  evaluateIngredients,
  matchIngredientAgainstRules,
  parseJapaneseIngredientsText,
} from '../lib/judge';
import {
  ClientApiError,
  isTrialBlockedCode,
  searchBarcodeWeb,
  translateIngredientsWithAI,
} from '../services/geminiClient';
import { fetchOpenFoodFactsProduct } from '../services/openFoodFacts';
import { getCachedProduct, saveCachedProduct } from '../services/productCache';
import type {
  BarcodeWebSearchResult,
  CachedProduct,
  Language,
} from '../types/halal';
import { AddProductDialog } from './AddProductDialog';
import { TrialCounterBadge } from './TrialCounterBadge';

interface BarcodeViewProps {
  lang: Language;
  onBack: () => void;
  onTrialExhausted?: (reason?: string) => void;
  onOpenSettings?: () => void;
  onProductResolved: (
    product: CachedProduct,
    isStale: boolean,
    fromCache: boolean,
    isNewContribution?: boolean
  ) => void;
  onFallbackToPhoto: (
    barcode: string,
    nameJa?: string,
    manufacturer?: string,
    mode?: 'photo' | 'manual'
  ) => void;
}

export function BarcodeView({
  lang,
  onBack,
  onTrialExhausted,
  onOpenSettings,
  onProductResolved,
  onFallbackToPhoto,
}: BarcodeViewProps) {
  const t = getCopy(lang);
  const BackIcon = isRtl(lang) ? ArrowRight : ArrowLeft;

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const controlsRef = useRef<{ stop: () => void } | null>(null);

  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [barcodeInput, setBarcodeInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [missingProductInfo, setMissingProductInfo] = useState<{
    barcode: string;
    nameJa?: string;
    manufacturer?: string;
  } | null>(null);

  const [productHint, setProductHint] = useState('');
  const [webSearching, setWebSearching] = useState(false);
  const [webResult, setWebResult] = useState<BarcodeWebSearchResult | null>(null);
  const [webError, setWebError] = useState<string | null>(null);
  const [savingWebProduct, setSavingWebProduct] = useState(false);

  const [addProductOpen, setAddProductOpen] = useState(false);
  const [productSent, setProductSent] = useState(false);

  const contributionsCount = getUserContributionsCount();

  const stopCamera = () => {
    if (controlsRef.current) {
      try {
        controlsRef.current.stop();
      } catch {
        // Ignore stop errors
      }
      controlsRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, []);

  const handleLookup = async (rawCode: string) => {
    const code = rawCode.replace(/\s+/g, '').trim();
    if (!code) return;

    stopCamera();
    setLoading(true);
    setErrorMsg(null);
    setMissingProductInfo(null);
    setWebResult(null);
    setWebError(null);
    setProductSent(false);

    try {
      // 1. Always check cache first (Firestore + local mirror)
      const { product: cached, isStale } = await getCachedProduct(code);
      // A verdict set by the admin is never replaced by an automatic one, however old it is.
      if (cached && (!isStale || cached.admin_reviewed)) {
        onProductResolved(cached, isStale, true, false);
        return;
      }

      // If offline and stale cache exists, show cached with stale warning
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        if (cached) {
          onProductResolved(cached, isStale, true, false);
          return;
        }
        setErrorMsg(t.networkError);
        return;
      }

      // 2. Query Open Food Facts API v2 (World + JP + EAN-13/UPC-A leading-zero variants)
      const off = await fetchOpenFoodFactsProduct(code);
      if (!off.found || !off.hasIngredients) {
        if (cached) {
          onProductResolved(cached, isStale, true, false);
          return;
        }
        const hintName = off.name_ja || off.name_en || '';
        setMissingProductInfo({
          barcode: code,
          nameJa: hintName,
          manufacturer: off.manufacturer,
        });
        setProductHint(hintName);
        return;
      }

      // 3. Parse Japanese/Latin ingredients deterministically
      const rawTokens = parseJapaneseIngredientsText(off.ingredientsText);
      const unmatched = rawTokens.filter((ja) => !matchIngredientAgainstRules({ ja }));
      const translationMap = new Map<string, { ja: string; en: string; ar: string }>();

      if (unmatched.length > 0) {
        try {
          const translated = await translateIngredientsWithAI(unmatched);
          for (const item of translated) {
            translationMap.set(item.ja, item);
          }
        } catch {
          // Keep local tokens when AI translation is unavailable
        }
      }

      const enrichedInputs = rawTokens.map((token) => translationMap.get(token) ?? { ja: token });

      const judgment = evaluateIngredients(enrichedInputs, {
        halalLogoDetected: off.halalLabelDetected,
        halalLogoText: off.halalLabelDetected ? 'Open Food Facts Halal Label' : '',
      });

      const saved = await saveCachedProduct({
        barcode: code,
        name_ja: off.name_ja,
        name_en: off.name_en,
        manufacturer: off.manufacturer,
        ingredients: judgment.ingredients,
        allergen_notices: judgment.allergen_notices,
        verdict: judgment.verdict,
        verdict_details: judgment.verdict_details,
        source: 'openfoodfacts',
        verified_count: 0,
        report_count: 0,
        halal_logo_detected: judgment.halalLogoNote,
        halal_logo_text: judgment.halalLogoText,
      });

      onProductResolved(saved, false, false, false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t.networkError);
    } finally {
      setLoading(false);
    }
  };

  const handleWebSearch = async () => {
    if (!missingProductInfo) return;
    setWebSearching(true);
    setWebError(null);
    setWebResult(null);
    try {
      const res = await searchBarcodeWeb({
        barcode: missingProductInfo.barcode,
        productNameHint: productHint.trim(),
      });
      setWebResult(res);
    } catch (err) {
      if (err instanceof ClientApiError) {
        if (isTrialBlockedCode(err.code)) {
          onTrialExhausted?.(err.code);
        } else if (err.code === 'INVALID_KEY') {
          setWebError(t.settingsErrorInvalidKey);
        } else if (err.code === 'QUOTA_EXCEEDED') {
          setWebError(t.settingsErrorQuota);
        } else if (err.code === 'RATE_LIMIT') {
          setWebError(t.rateLimitError);
        } else if (err.code === 'OFFLINE' || err.code === 'NETWORK_ERROR') {
          setWebError(t.networkError);
        } else {
          setWebError(err.message);
        }
      } else {
        setWebError(err instanceof Error ? err.message : t.networkError);
      }
    } finally {
      setWebSearching(false);
    }
  };

  const handleConfirmSaveWebResult = async () => {
    if (!missingProductInfo || !webResult || webResult.ingredients_ja.length === 0) return;
    setSavingWebProduct(true);
    try {
      const tokens = webResult.ingredients_ja.flatMap((line) =>
        parseJapaneseIngredientsText(line)
      );
      const uniqueTokens = tokens.length > 0 ? tokens : webResult.ingredients_ja;
      const unmatched = uniqueTokens.filter((ja) => !matchIngredientAgainstRules({ ja }));
      const translationMap = new Map<string, { ja: string; en: string; ar: string }>();

      if (unmatched.length > 0) {
        try {
          const translated = await translateIngredientsWithAI(unmatched);
          for (const item of translated) {
            translationMap.set(item.ja, item);
          }
        } catch {
          // Keep original Japanese tokens if translation fails
        }
      }

      const inputs = uniqueTokens.map((ja) => translationMap.get(ja) ?? { ja });
      const judgment = evaluateIngredients(inputs);

      const saved = await saveCachedProduct({
        barcode: missingProductInfo.barcode,
        name_ja: webResult.product_name_ja || productHint.trim(),
        name_en: webResult.product_name_en || '',
        manufacturer: webResult.manufacturer || missingProductInfo.manufacturer || '',
        ingredients: judgment.ingredients,
        allergen_notices: judgment.allergen_notices,
        verdict: judgment.verdict,
        verdict_details: judgment.verdict_details,
        source: 'web_search',
        verified_count: 0,
        report_count: 0,
      });

      incrementUserContributionsCount();
      onProductResolved(saved, false, false, true);
    } finally {
      setSavingWebProduct(false);
    }
  };

  const startCamera = async () => {
    setCameraError(null);
    setMissingProductInfo(null);
    setErrorMsg(null);

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError(t.cameraError);
      return;
    }

    setCameraActive(true);
    try {
      const reader = new BrowserMultiFormatReader();
      await new Promise((r) => setTimeout(r, 80));
      if (!videoRef.current) {
        setCameraError(t.cameraError);
        setCameraActive(false);
        return;
      }

      const controls = await reader.decodeFromConstraints(
        { video: { facingMode: { ideal: 'environment' } } },
        videoRef.current,
        (result) => {
          if (result) {
            const code = result.getText();
            if (code) {
              setBarcodeInput(code);
              void handleLookup(code);
            }
          }
        }
      );
      controlsRef.current = controls;
    } catch {
      setCameraError(t.cameraError);
      setCameraActive(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => {
              stopCamera();
              onBack();
            }}
            className="min-h-[44px] min-w-[44px] rounded-xl border border-slate-200 bg-white flex items-center justify-center hover:bg-slate-50 transition-colors"
            aria-label={t.backBtn}
          >
            <BackIcon className="w-5 h-5 text-slate-700" aria-hidden="true" />
          </button>
          <div>
            <h1 className="text-xl font-bold text-slate-900">{t.barcodeScreenTitle}</h1>
            <p className="text-xs text-slate-500 mt-0.5">{t.barcodeHint}</p>
          </div>
        </div>

        {contributionsCount > 0 && (
          <span className="px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-900 whitespace-nowrap">
            {t.yourContributionsLabel} {contributionsCount}
          </span>
        )}
      </div>

      {/* Camera Scanner Card */}
      <div className="rounded-3xl bg-white border border-slate-200 p-5 sm:p-6 space-y-4">
        <div className="relative overflow-hidden rounded-2xl bg-slate-950 aspect-[16/10] flex items-center justify-center">
          <video
            ref={videoRef}
            className={`w-full h-full object-cover ${cameraActive ? 'block' : 'hidden'}`}
            playsInline
            muted
          />
          {!cameraActive && (
            <div className="text-center p-6 space-y-3">
              <div className="w-14 h-14 rounded-2xl bg-white/10 flex items-center justify-center mx-auto">
                <Camera className="w-7 h-7 text-teal-300" aria-hidden="true" />
              </div>
              <p className="text-xs text-slate-300 max-w-xs mx-auto">{t.barcodeHint}</p>
            </div>
          )}
          {cameraActive && (
            <div className="pointer-events-none absolute inset-6 border-2 border-teal-400/80 rounded-xl" />
          )}
        </div>

        <div className="flex flex-wrap gap-3">
          {!cameraActive ? (
            <button
              type="button"
              onClick={startCamera}
              className="min-h-[48px] flex-1 px-5 py-3 rounded-xl bg-teal-700 text-white text-sm font-semibold hover:bg-teal-800 transition-colors flex items-center justify-center gap-2"
            >
              <Camera className="w-4 h-4" aria-hidden="true" />
              <span>{t.startCamera}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={stopCamera}
              className="min-h-[48px] flex-1 px-5 py-3 rounded-xl bg-rose-600 text-white text-sm font-semibold hover:bg-rose-700 transition-colors flex items-center justify-center gap-2"
            >
              <CameraOff className="w-4 h-4" aria-hidden="true" />
              <span>{t.stopCamera}</span>
            </button>
          )}
        </div>

        {cameraError && (
          <div className="rounded-xl bg-amber-50 border border-amber-200 p-3.5 text-xs text-amber-900 flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{cameraError}</span>
          </div>
        )}
      </div>

      {/* Manual Barcode Input */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void handleLookup(barcodeInput);
        }}
        className="rounded-3xl bg-white border border-slate-200 p-5 sm:p-6 space-y-4"
      >
        <label htmlFor="barcode-digits" className="block text-sm font-bold text-slate-900">
          {t.barcodeInputLabel}
        </label>
        <div className="flex flex-col sm:flex-row gap-3">
          <input
            id="barcode-digits"
            type="text"
            inputMode="numeric"
            value={barcodeInput}
            onChange={(e) => setBarcodeInput(e.target.value)}
            placeholder={t.barcodeInputPlaceholder}
            className="flex-1 min-h-[48px] px-4 py-3 rounded-xl border border-slate-300 bg-slate-50/50 text-base font-mono-code text-slate-900 focus:bg-white focus:border-teal-700 focus:outline-none"
          />
          <button
            type="submit"
            disabled={loading || !barcodeInput.trim()}
            className="min-h-[48px] px-6 py-3 rounded-xl bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800 disabled:opacity-45 disabled:cursor-not-allowed transition-colors flex items-center justify-center gap-2 whitespace-nowrap"
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                <span>{t.lookingUpCache}</span>
              </>
            ) : (
              <>
                <Search className="w-4 h-4" aria-hidden="true" />
                <span>{t.lookupBarcode}</span>
              </>
            )}
          </button>
        </div>
      </form>

      {errorMsg && (
        <div className="rounded-2xl bg-rose-50 border border-rose-200 p-4 text-sm text-rose-900 flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Friendly Missing-Barcode Contribution Screen */}
      {missingProductInfo && (
        <section
          data-testid="missing-barcode-card"
          className="rounded-3xl bg-amber-50/90 border border-amber-200 p-6 space-y-5"
        >
          <div className="space-y-1.5">
            <h2 className="text-lg font-extrabold text-amber-950">
              {missingProductInfo.nameJa ? t.missingIngredientsTitle : t.missingBarcodeTitle}
            </h2>
            <p className="text-sm text-amber-900 leading-relaxed">
              {missingProductInfo.nameJa ? t.missingIngredientsSubtitle : t.missingBarcodeSubtitle}
            </p>
            <p className="text-xs font-mono-code font-bold text-amber-900 pt-1">
              JAN / EAN: {missingProductInfo.barcode}
              {missingProductInfo.nameJa ? ` · ${missingProductInfo.nameJa}` : ''}
            </p>
          </div>

          <div className="space-y-3">
            {/* Option 1: Main CTA - Photograph the ingredient label */}
            <button
              type="button"
              onClick={() =>
                onFallbackToPhoto(
                  missingProductInfo.barcode,
                  missingProductInfo.nameJa,
                  missingProductInfo.manufacturer,
                  'photo'
                )
              }
              className="w-full min-h-[68px] p-4 rounded-2xl bg-teal-700 text-white hover:bg-teal-800 transition-colors flex items-center gap-3.5 text-start shadow-sm"
            >
              <div className="w-11 h-11 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
                <Camera className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <div className="text-sm sm:text-base font-bold">{t.optionPhotoCta}</div>
                <div className="text-xs text-teal-100 mt-0.5">{t.optionPhotoDesc}</div>
              </div>
            </button>

            {/* Option 2: Type or paste ingredients */}
            <button
              type="button"
              onClick={() =>
                onFallbackToPhoto(
                  missingProductInfo.barcode,
                  missingProductInfo.nameJa,
                  missingProductInfo.manufacturer,
                  'manual'
                )
              }
              className="w-full min-h-[64px] p-4 rounded-2xl bg-white border border-slate-200 hover:border-teal-300 hover:bg-slate-50 transition-colors flex items-center gap-3.5 text-start"
            >
              <div className="w-11 h-11 rounded-xl bg-slate-100 flex items-center justify-center shrink-0">
                <FileText className="w-5 h-5 text-slate-700" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-bold text-slate-900">{t.optionManualCta}</div>
                <div className="text-xs text-slate-600 mt-0.5">{t.optionManualDesc}</div>
              </div>
            </button>

            {/* Option 3: Search the web */}
            <div className="rounded-2xl bg-white border border-slate-200 p-4 space-y-3">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-amber-100 flex items-center justify-center shrink-0">
                  <Globe className="w-5 h-5 text-amber-900" aria-hidden="true" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-sm font-bold text-slate-900">{t.optionWebSearchCta}</div>
                    {onOpenSettings && (
                      <TrialCounterBadge lang={lang} onOpenSettings={onOpenSettings} compact />
                    )}
                  </div>
                  <div className="text-xs text-slate-600 mt-0.5">{t.optionWebSearchDesc}</div>
                </div>
              </div>

              <div className="space-y-2">
                <label
                  htmlFor="web-product-hint"
                  className="block text-xs font-semibold text-slate-700"
                >
                  {t.productHintLabel}
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    id="web-product-hint"
                    type="text"
                    value={productHint}
                    onChange={(e) => setProductHint(e.target.value)}
                    placeholder={t.productHintPlaceholder}
                    className="flex-1 min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 bg-slate-50 text-sm font-jp focus:bg-white focus:border-teal-700 focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={webSearching}
                    onClick={() => void handleWebSearch()}
                    className="min-h-[44px] px-4 py-2 rounded-xl bg-amber-500 text-slate-950 text-xs sm:text-sm font-bold hover:bg-amber-600 disabled:opacity-60 transition-colors flex items-center justify-center gap-2 whitespace-nowrap"
                  >
                    {webSearching ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                        <span>{t.searchingWeb}</span>
                      </>
                    ) : (
                      <>
                        <Search className="w-4 h-4" aria-hidden="true" />
                        <span>{t.searchWebBtn}</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {webError && (
                <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-900">
                  {webError}
                </div>
              )}

              {webResult && (
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-3">
                  {webResult.found && webResult.ingredients_ja.length > 0 ? (
                    <>
                      <div className="text-xs font-bold text-teal-800">
                        {t.webSearchFoundTitle}
                      </div>
                      {(webResult.product_name_ja || webResult.product_name_en) && (
                        <div className="text-sm font-bold text-slate-900 font-jp">
                          {webResult.product_name_ja || webResult.product_name_en}
                          {webResult.manufacturer ? ` · ${webResult.manufacturer}` : ''}
                        </div>
                      )}
                      <p className="text-xs text-slate-700">
                        {lang === 'ar' ? webResult.summary_ar : webResult.summary_en}
                      </p>
                      <div
                        dir="ltr"
                        className="rounded-lg bg-white border border-slate-200 p-3 font-jp text-xs text-slate-800 leading-relaxed text-left"
                      >
                        {webResult.ingredients_ja.join('、')}
                      </div>

                      {webResult.sources.length > 0 && (
                        <div className="space-y-1">
                          <div className="text-xs font-bold text-slate-700">{t.sourcesTitle}</div>
                          <ul className="space-y-1">
                            {webResult.sources.map((src) => (
                              <li key={src.uri}>
                                <a
                                  href={src.uri}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1.5 text-xs text-teal-700 hover:underline break-all"
                                >
                                  <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
                                  <span>{src.title}</span>
                                </a>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}

                      <button
                        type="button"
                        disabled={savingWebProduct}
                        onClick={() => void handleConfirmSaveWebResult()}
                        className="min-h-[46px] w-full px-5 py-2.5 rounded-xl bg-emerald-700 text-white text-sm font-bold hover:bg-emerald-800 disabled:opacity-60 transition-colors flex items-center justify-center gap-2"
                      >
                        {savingWebProduct ? (
                          <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                        ) : (
                          <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                        )}
                        <span>{t.confirmAndSaveProductBtn}</span>
                      </button>
                    </>
                  ) : (
                    <div className="space-y-2 text-xs text-slate-700">
                      <p className="font-semibold text-amber-900">{t.webSearchNotFound}</p>
                      <p>{lang === 'ar' ? webResult.summary_ar : webResult.summary_en}</p>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      {/* Send a product for review; it appears for everyone only after approval */}
      {productSent ? (
        <p role="status" className="text-sm font-semibold text-emerald-800 text-center py-2">
          {t.productAddSent}
        </p>
      ) : (
        <button
          type="button"
          onClick={() => {
            stopCamera();
            setAddProductOpen(true);
          }}
          className="w-full min-h-[48px] px-4 py-2 rounded-2xl border border-dashed border-teal-400 bg-teal-50/50 text-sm font-bold text-teal-900 hover:bg-teal-50 flex items-center justify-center gap-2"
        >
          <PackagePlus className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{t.productAddBtn}</span>
        </button>
      )}
      {addProductOpen && (
        <AddProductDialog
          lang={lang}
          initial={{
            barcode: missingProductInfo?.barcode ?? barcodeInput.trim(),
            name: missingProductInfo?.nameJa ?? '',
          }}
          onClose={() => setAddProductOpen(false)}
          onSent={() => {
            setAddProductOpen(false);
            setProductSent(true);
          }}
        />
      )}
    </div>
  );
}
