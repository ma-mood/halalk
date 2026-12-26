import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Camera,
  CameraOff,
  FileText,
  Image as ImageIcon,
  Loader2,
  RotateCcw,
  Sparkles,
  Trash2,
  Video,
} from 'lucide-react';
import { incrementUserContributionsCount } from '../lib/barcodeContrib';
import { getCopy, isRtl } from '../lib/i18n';
import {
  evaluateIngredients,
  matchIngredientAgainstRules,
  parseJapaneseIngredientsText,
} from '../lib/judge';
import {
  ClientApiError,
  analyzeLabelPhoto,
  isTrialBlockedCode,
  translateIngredientsWithAI,
} from '../services/geminiClient';
import { saveCachedProduct } from '../services/productCache';
import type {
  CachedProduct,
  Language,
  ProductSource,
  ScanHistoryItem,
} from '../types/halal';
import { TrialCounterBadge } from './TrialCounterBadge';

interface PhotoAndManualViewProps {
  lang: Language;
  initialMode?: 'photo' | 'manual';
  prefillBarcode?: string;
  prefillNameJa?: string;
  prefillManufacturer?: string;
  onBack: () => void;
  onTrialExhausted?: (reason?: string) => void;
  onOpenSettings?: () => void;
  onAnalysisComplete: (payload: {
    cachedProduct?: CachedProduct;
    scanItem: ScanHistoryItem;
    isNewContribution?: boolean;
  }) => void;
}

interface CapturedPhoto {
  id: string;
  base64: string;
  mimeType: string;
}

function resizeCanvasToJpeg(
  source: HTMLImageElement | HTMLVideoElement,
  srcWidth: number,
  srcHeight: number
): string {
  const maxDim = 1600;
  let width = srcWidth;
  let height = srcHeight;
  if (width > maxDim || height > maxDim) {
    const scale = maxDim / Math.max(width, height);
    width = Math.round(width * scale);
    height = Math.round(height * scale);
  }
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  ctx.drawImage(source, 0, 0, width, height);
  return canvas.toDataURL('image/jpeg', 0.85);
}

async function compressImageFileToJpeg(
  file: File
): Promise<{ base64: string; mimeType: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.onload = () => {
      const dataUrl = reader.result as string;
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file'));
      img.onload = () => {
        const compressed = resizeCanvasToJpeg(img, img.width, img.height);
        resolve({
          base64: compressed || dataUrl,
          mimeType: 'image/jpeg',
        });
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
}

export function PhotoAndManualView({
  lang,
  initialMode = 'photo',
  prefillBarcode = '',
  prefillNameJa = '',
  prefillManufacturer = '',
  onBack,
  onTrialExhausted,
  onOpenSettings,
  onAnalysisComplete,
}: PhotoAndManualViewProps) {
  const t = getCopy(lang);
  const BackIcon = isRtl(lang) ? ArrowRight : ArrowLeft;

  const takePhotoInputRef = useRef<HTMLInputElement | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [mode, setMode] = useState<'photo' | 'manual'>(initialMode);
  const [barcode, setBarcode] = useState(prefillBarcode);
  const [productNameJa, setProductNameJa] = useState(prefillNameJa);
  const [manufacturer, setManufacturer] = useState(prefillManufacturer);
  const [manualText, setManualText] = useState('');

  const [photos, setPhotos] = useState<CapturedPhoto[]>([]);
  const [liveCameraOpen, setLiveCameraOpen] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  useEffect(() => {
    setBarcode(prefillBarcode);
    setProductNameJa(prefillNameJa);
    setManufacturer(prefillManufacturer);
  }, [prefillBarcode, prefillNameJa, prefillManufacturer]);

  const stopLiveCamera = () => {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    setLiveCameraOpen(false);
  };

  useEffect(() => {
    return () => {
      stopLiveCamera();
    };
  }, []);

  const startLiveCamera = async () => {
    setCameraError(null);
    setErrorMsg(null);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError(t.cameraPermInstructions);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1920 },
        },
        audio: false,
      });
      streamRef.current = stream;
      setLiveCameraOpen(true);
      await new Promise((r) => setTimeout(r, 60));
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }
    } catch {
      setCameraError(t.cameraPermInstructions);
      setLiveCameraOpen(false);
    }
  };

  const handleCaptureFrame = () => {
    if (!videoRef.current || photos.length >= 3) return;
    const video = videoRef.current;
    const w = video.videoWidth || 1280;
    const h = video.videoHeight || 720;
    const base64 = resizeCanvasToJpeg(video, w, h);
    if (!base64) return;
    setPhotos((prev) =>
      [...prev, { id: `${Date.now()}-${Math.random()}`, base64, mimeType: 'image/jpeg' }].slice(0, 3)
    );
    stopLiveCamera();
  };

  const handleFilesSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (fileList.length === 0) return;

    setErrorMsg(null);
    setCameraError(null);
    const remainingSlots = 3 - photos.length;
    const selected = fileList.slice(0, Math.max(1, remainingSlots));

    try {
      const compressed = await Promise.all(selected.map((f) => compressImageFileToJpeg(f)));
      setPhotos((prev) =>
        [
          ...prev,
          ...compressed.map((c) => ({
            id: `${Date.now()}-${Math.random()}`,
            base64: c.base64,
            mimeType: c.mimeType,
          })),
        ].slice(0, 3)
      );
    } catch {
      setErrorMsg(t.photoBlurryError);
    }
  };

  const handleRemovePhoto = (id: string) => {
    setPhotos((prev) => prev.filter((p) => p.id !== id));
  };

  const handleRetakeLast = () => {
    setPhotos((prev) => prev.slice(0, -1));
    void startLiveCamera();
  };

  const finalizeAndEmit = async (params: {
    name_ja: string;
    name_en: string;
    manufacturer: string;
    source: ProductSource;
    inputs: { ja: string; en?: string; ar?: string }[];
    allergensJa?: string[];
    halalLogoDetected?: boolean;
    halalLogoText?: string;
    alcoholMentioned?: boolean;
  }) => {
    const judgment = evaluateIngredients(params.inputs, {
      halalLogoDetected: params.halalLogoDetected,
      halalLogoText: params.halalLogoText,
      alcoholMentioned: params.alcoholMentioned,
      allergensJa: params.allergensJa,
    });

    const cleanBarcode = barcode.trim();
    let cachedProduct: CachedProduct | undefined;
    let isNewContribution = false;
    if (cleanBarcode && judgment.verdict !== 'unknown') {
      cachedProduct = await saveCachedProduct({
        barcode: cleanBarcode,
        name_ja: params.name_ja,
        name_en: params.name_en,
        manufacturer: params.manufacturer,
        ingredients: judgment.ingredients,
        allergen_notices: judgment.allergen_notices,
        verdict: judgment.verdict,
        verdict_details: judgment.verdict_details,
        source: params.source,
        verified_count: 0,
        report_count: 0,
        halal_logo_detected: judgment.halalLogoNote,
        halal_logo_text: judgment.halalLogoText,
      });
      incrementUserContributionsCount();
      isNewContribution = true;
    }

    const scanItem: ScanHistoryItem = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      barcode: cleanBarcode || undefined,
      name_ja: params.name_ja,
      name_en: params.name_en,
      manufacturer: params.manufacturer,
      verdict: judgment.verdict,
      source: params.source,
      ingredients: judgment.ingredients,
      allergen_notices: judgment.allergen_notices,
      verdict_details: judgment.verdict_details,
      halal_logo_detected: judgment.halalLogoNote,
      halal_logo_text: judgment.halalLogoText,
      scannedAt: new Date().toISOString(),
    };

    onAnalysisComplete({ cachedProduct, scanItem, isNewContribution });
  };

  const handleAnalyzePhotos = async () => {
    if (photos.length === 0) return;
    setErrorMsg(null);
    setLoading(true);
    try {
      const extracted = await analyzeLabelPhoto(
        photos.map((p) => ({ base64: p.base64, mimeType: p.mimeType }))
      );
      const hasAnyExtracted =
        (extracted.ingredients && extracted.ingredients.length > 0) ||
        (extracted.allergens_ja && extracted.allergens_ja.length > 0);

      if (!hasAnyExtracted && extracted.confidence < 0.25) {
        setErrorMsg(t.photoBlurryError);
        return;
      }

      await finalizeAndEmit({
        name_ja: extracted.product_name_ja || productNameJa,
        name_en: extracted.product_name_en || '',
        manufacturer: extracted.manufacturer || manufacturer,
        source: 'user_photo',
        inputs: extracted.ingredients ?? [],
        allergensJa: extracted.allergens_ja ?? [],
        halalLogoDetected: extracted.halal_logo_detected,
        halalLogoText: extracted.halal_logo_text,
        alcoholMentioned: extracted.alcohol_mentioned,
      });
    } catch (err) {
      if (err instanceof ClientApiError) {
        if (isTrialBlockedCode(err.code)) {
          onTrialExhausted?.(err.code);
        } else if (err.code === 'OFFLINE' || err.code === 'NETWORK_ERROR') {
          setErrorMsg(t.networkError);
        } else if (err.code === 'INVALID_KEY') {
          setErrorMsg(t.settingsErrorInvalidKey);
        } else if (err.code === 'QUOTA_EXCEEDED') {
          setErrorMsg(t.settingsErrorQuota);
        } else if (err.code === 'RATE_LIMIT') {
          setErrorMsg(t.rateLimitError);
        } else {
          setErrorMsg(`${err.message} — ${t.photoBlurryError}`);
        }
      } else {
        setErrorMsg(t.photoBlurryError);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const tokens = parseJapaneseIngredientsText(manualText);
    if (tokens.length === 0) {
      setErrorMsg(t.photoBlurryError);
      return;
    }

    setErrorMsg(null);
    setLoading(true);
    try {
      const unmatched = tokens.filter((ja) => !matchIngredientAgainstRules({ ja }));
      const translationMap = new Map<string, { ja: string; en: string; ar: string }>();

      if (
        unmatched.length > 0 &&
        (typeof navigator === 'undefined' || navigator.onLine !== false)
      ) {
        try {
          const translated = await translateIngredientsWithAI(unmatched);
          for (const item of translated) {
            translationMap.set(item.ja, item);
          }
        } catch {
          // Graceful offline/quota fallback
        }
      }

      const inputs = tokens.map((ja) => translationMap.get(ja) ?? { ja });

      await finalizeAndEmit({
        name_ja: productNameJa.trim() || (lang === 'ar' ? 'فحص يدوي' : 'Manual Check'),
        name_en: productNameJa.trim() || 'Manual Ingredient Check',
        manufacturer: manufacturer.trim(),
        source: 'user_photo',
        inputs,
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => {
              stopLiveCamera();
              onBack();
            }}
            className="min-h-[44px] min-w-[44px] rounded-xl border border-slate-200 bg-white flex items-center justify-center hover:bg-slate-50 transition-colors"
            aria-label={t.backBtn}
          >
            <BackIcon className="w-5 h-5 text-slate-700" aria-hidden="true" />
          </button>
          <h1 className="text-xl font-bold text-slate-900">{t.photoScreenTitle}</h1>
        </div>

        {onOpenSettings && (
          <TrialCounterBadge lang={lang} onOpenSettings={onOpenSettings} compact />
        )}
      </div>

      {/* Segmented Mode Switch */}
      <div className="grid grid-cols-2 gap-1.5 p-1.5 bg-slate-100 rounded-2xl border border-slate-200">
        <button
          type="button"
          onClick={() => {
            setMode('photo');
            setErrorMsg(null);
          }}
          className={`min-h-[44px] rounded-xl px-4 py-2 text-sm font-semibold transition-all flex items-center justify-center gap-2 whitespace-nowrap ${
            mode === 'photo'
              ? 'bg-white text-slate-900 shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Camera className="w-4 h-4" aria-hidden="true" />
          <span>{t.photoTabLabel}</span>
        </button>
        <button
          type="button"
          onClick={() => {
            stopLiveCamera();
            setMode('manual');
            setErrorMsg(null);
          }}
          className={`min-h-[44px] rounded-xl px-4 py-2 text-sm font-semibold transition-all flex items-center justify-center gap-2 whitespace-nowrap ${
            mode === 'manual'
              ? 'bg-white text-slate-900 shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <FileText className="w-4 h-4" aria-hidden="true" />
          <span>{t.manualTabLabel}</span>
        </button>
      </div>

      {mode === 'photo' ? (
        <div className="rounded-3xl bg-white border border-slate-200 p-5 sm:p-6 space-y-5">
          <div className="space-y-1">
            <p className="text-sm text-slate-700 leading-relaxed">{t.photoInstructions}</p>
            <p className="text-xs text-teal-800 font-semibold">{t.max3PhotosHint}</p>
          </div>

          <div>
            <label
              htmlFor="photo-barcode-input"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              {t.barcodeOptionalLabel}
            </label>
            <input
              id="photo-barcode-input"
              type="text"
              inputMode="numeric"
              value={barcode}
              onChange={(e) => setBarcode(e.target.value)}
              placeholder={t.barcodeInputPlaceholder}
              className="w-full min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-300 bg-slate-50/50 text-sm font-mono-code focus:bg-white focus:border-teal-700 focus:outline-none"
            />
          </div>

          {/* Hidden File Inputs: 1) Take photo with capture="environment", 2) Gallery WITHOUT capture */}
          <input
            ref={takePhotoInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={handleFilesSelected}
            className="hidden"
            aria-label={t.takePhotoBtn}
          />
          <input
            ref={galleryInputRef}
            type="file"
            accept="image/*"
            multiple
            onChange={handleFilesSelected}
            className="hidden"
            aria-label={t.chooseGalleryBtn}
          />

          {/* Two Separate Primary Buttons + Live Camera Button */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <button
              type="button"
              disabled={loading || photos.length >= 3}
              onClick={() => takePhotoInputRef.current?.click()}
              className="min-h-[54px] px-4 py-3 rounded-2xl bg-teal-700 text-white text-sm font-bold hover:bg-teal-800 disabled:opacity-50 transition-colors flex items-center justify-center gap-2 shadow-sm"
            >
              <Camera className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{t.takePhotoBtn}</span>
            </button>

            <button
              type="button"
              disabled={loading || photos.length >= 3}
              onClick={() => galleryInputRef.current?.click()}
              className="min-h-[54px] px-4 py-3 rounded-2xl bg-slate-900 text-white text-sm font-bold hover:bg-slate-800 disabled:opacity-50 transition-colors flex items-center justify-center gap-2 shadow-sm"
            >
              <ImageIcon className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{t.chooseGalleryBtn}</span>
            </button>

            {!liveCameraOpen ? (
              <button
                type="button"
                disabled={loading || photos.length >= 3}
                onClick={() => void startLiveCamera()}
                className="min-h-[54px] px-4 py-3 rounded-2xl bg-teal-50 border border-teal-200 text-teal-900 text-sm font-bold hover:bg-teal-100 disabled:opacity-50 transition-colors flex items-center justify-center gap-2"
              >
                <Video className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{t.liveCameraBtn}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={stopLiveCamera}
                className="min-h-[54px] px-4 py-3 rounded-2xl bg-rose-600 text-white text-sm font-bold hover:bg-rose-700 transition-colors flex items-center justify-center gap-2"
              >
                <CameraOff className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{t.stopLiveCameraBtn}</span>
              </button>
            )}
          </div>

          {cameraError && (
            <div className="rounded-2xl bg-amber-50 border border-amber-200 p-4 text-xs text-amber-950 flex items-start gap-2.5 leading-relaxed">
              <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{cameraError}</span>
            </div>
          )}

          {/* Live Camera Video Preview + Capture */}
          {liveCameraOpen && (
            <div className="rounded-2xl overflow-hidden bg-slate-950 border border-slate-800 space-y-3 p-3">
              <video
                ref={videoRef}
                playsInline
                muted
                className="w-full max-h-[360px] object-contain rounded-xl bg-black"
              />
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={handleCaptureFrame}
                  className="min-h-[48px] flex-1 px-5 py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-bold hover:bg-emerald-700 transition-colors flex items-center justify-center gap-2"
                >
                  <Camera className="w-4 h-4" aria-hidden="true" />
                  <span>{t.captureBtn}</span>
                </button>
                <button
                  type="button"
                  onClick={stopLiveCamera}
                  className="min-h-[48px] px-5 py-2.5 rounded-xl bg-slate-800 text-white text-sm font-semibold hover:bg-slate-700 transition-colors"
                >
                  {t.stopLiveCameraBtn}
                </button>
              </div>
            </div>
          )}

          {/* Selected / Captured Photos (up to 3) */}
          {photos.length > 0 && (
            <div className="space-y-4 pt-2 border-t border-slate-100">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-700">
                  {t.photosAddedCount} {photos.length} / 3
                </span>
                <button
                  type="button"
                  disabled={loading}
                  onClick={handleRetakeLast}
                  className="min-h-[36px] px-3 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-800 inline-flex items-center gap-1.5"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{t.retakeBtn}</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {photos.map((photo, idx) => (
                  <div
                    key={photo.id}
                    className="relative rounded-2xl overflow-hidden border border-slate-200 bg-slate-100 aspect-[4/3] flex items-center justify-center"
                  >
                    <img
                      src={photo.base64}
                      alt={`Product photo ${idx + 1}`}
                      className="w-full h-full object-contain"
                    />
                    <span className="absolute top-2 start-2 px-2 py-0.5 rounded-md bg-slate-900/80 text-white text-[11px] font-bold">
                      #{idx + 1}
                    </span>
                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => handleRemovePhoto(photo.id)}
                      aria-label={`${t.removePhotoBtn} #${idx + 1}`}
                      className="absolute top-2 end-2 min-h-[32px] min-w-[32px] rounded-lg bg-rose-600 text-white flex items-center justify-center hover:bg-rose-700 shadow"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                ))}
              </div>

              <button
                type="button"
                disabled={loading}
                onClick={() => void handleAnalyzePhotos()}
                className="min-h-[52px] w-full px-6 py-3 rounded-2xl bg-teal-700 text-white text-base font-bold hover:bg-teal-800 disabled:opacity-60 transition-colors flex items-center justify-center gap-2 shadow-sm"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />
                    <span>{t.analyzingPhoto}</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-5 h-5" aria-hidden="true" />
                    <span>{t.analyzeSelectedPhotosBtn}</span>
                  </>
                )}
              </button>
            </div>
          )}
        </div>
      ) : (
        <form
          onSubmit={handleManualSubmit}
          className="rounded-3xl bg-white border border-slate-200 p-6 space-y-4"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="manual-product-name"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                {t.productNameLabel}
              </label>
              <input
                id="manual-product-name"
                type="text"
                value={productNameJa}
                onChange={(e) => setProductNameJa(e.target.value)}
                placeholder="例: カントリーマアム"
                className="w-full min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-300 bg-slate-50/50 text-sm font-jp focus:bg-white focus:border-teal-700 focus:outline-none"
              />
            </div>
            <div>
              <label
                htmlFor="manual-manufacturer"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                {t.manufacturerLabel}
              </label>
              <input
                id="manual-manufacturer"
                type="text"
                value={manufacturer}
                onChange={(e) => setManufacturer(e.target.value)}
                placeholder="例: 株式会社不二家"
                className="w-full min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-300 bg-slate-50/50 text-sm font-jp focus:bg-white focus:border-teal-700 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="manual-barcode-input"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              {t.barcodeOptionalLabel}
            </label>
            <input
              id="manual-barcode-input"
              type="text"
              inputMode="numeric"
              value={barcode}
              onChange={(e) => setBarcode(e.target.value)}
              placeholder={t.barcodeInputPlaceholder}
              className="w-full min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-300 bg-slate-50/50 text-sm font-mono-code focus:bg-white focus:border-teal-700 focus:outline-none"
            />
          </div>

          <div className="rounded-xl bg-teal-50 border border-teal-200 p-4 space-y-2 text-xs text-slate-700 leading-relaxed">
            <p className="text-sm font-bold text-teal-900">{t.pasteGuideTitle}</p>
            <ol className="list-decimal ps-5 space-y-1">
              <li>{t.pasteGuideStep1}</li>
              <li>{t.pasteGuideStep2}</li>
              <li>{t.pasteGuideStep3}</li>
            </ol>
            <p className="font-semibold text-amber-900">{t.pasteGuideCheck}</p>
          </div>

          <div>
            <label
              htmlFor="manual-ingredients-textarea"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              {t.manualTextareaLabel}
            </label>
            <textarea
              id="manual-ingredients-textarea"
              rows={5}
              value={manualText}
              onChange={(e) => setManualText(e.target.value)}
              placeholder="原材料名：小麦粉、砂糖、植物油脂、ショートニング、乳化剤(大豆由来)、香料"
              className="w-full p-4 rounded-xl border border-slate-300 bg-slate-50/50 text-sm font-jp leading-relaxed focus:bg-white focus:border-teal-700 focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={loading || !manualText.trim()}
            className="min-h-[48px] w-full px-6 py-3 rounded-xl bg-teal-700 text-white text-sm font-semibold hover:bg-teal-800 disabled:opacity-45 disabled:cursor-not-allowed transition-colors flex items-center justify-center gap-2"
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                <span>{t.analyzingPhoto}</span>
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" aria-hidden="true" />
                <span>{t.analyzeManualBtn}</span>
              </>
            )}
          </button>
        </form>
      )}

      {errorMsg && (
        <div className="rounded-2xl bg-rose-50 border border-rose-200 p-4 space-y-3">
          <div className="flex items-start gap-2.5 text-sm text-rose-900">
            <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{errorMsg}</span>
          </div>
          {mode === 'photo' && (
            <button
              type="button"
              onClick={() => {
                stopLiveCamera();
                setMode('manual');
                setErrorMsg(null);
              }}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-white border border-rose-300 text-xs font-semibold text-rose-900 hover:bg-rose-100 transition-colors"
            >
              {t.manualTabLabel}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
