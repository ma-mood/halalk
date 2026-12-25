import { useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Camera,
  CheckCircle2,
  FileText,
  ImagePlus,
  Loader2,
  Sparkles,
  UtensilsCrossed,
  XCircle,
} from 'lucide-react';
import { getCopy, isRtl } from '../lib/i18n';
import { evaluateIngredients, normalizeText } from '../lib/judge';
import {
  ClientApiError,
  analyzeMenuPhoto,
  isTrialBlockedCode,
} from '../services/geminiClient';
import type {
  Language,
  MenuDishAnalysis,
  MenuScanResult,
} from '../types/halal';
import { DisclaimerBanner } from './DisclaimerBanner';
import { TrialCounterBadge } from './TrialCounterBadge';

interface MenuScannerViewProps {
  lang: Language;
  onBack: () => void;
  onTrialExhausted?: (reason?: string) => void;
  onOpenSettings?: () => void;
}

const SAMPLE_MENU_TEXT = `とんこつラーメン (濃厚豚骨スープ・チャーシュー入り)
豚カツ定食 (豚ロース)
照り焼きチキン定食 (醤油・みりん・料理酒)
鶏の唐揚げ (ラード使用の場合あり)
枝豆 (塩ゆで)`;

async function compressMenuImage(file: File): Promise<{ base64: string; mimeType: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.onload = () => {
      const dataUrl = reader.result as string;
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file'));
      img.onload = () => {
        const maxDim = 1600;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const scale = maxDim / Math.max(width, height);
          width = Math.round(width * scale);
          height = Math.round(height * scale);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve({ base64: dataUrl, mimeType: file.type || 'image/jpeg' });
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const compressed = canvas.toDataURL('image/jpeg', 0.85);
        resolve({ base64: compressed, mimeType: 'image/jpeg' });
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
}

const PORK_KEYWORDS = [
  '豚',
  'ポーク',
  'とんこつ',
  'トンコツ',
  'チャーシュー',
  '焼豚',
  '煮豚',
  '角煮',
  'ベーコン',
  'ハム',
  'ソーセージ',
  'ウインナー',
  'とんかつ',
  'トンカツ',
  '豚カツ',
  '生姜焼き',
  '豚汁',
  'カツ丼',
];

const ALCOHOL_KEYWORDS = [
  '酒',
  '清酒',
  '日本酒',
  'みりん',
  '本みりん',
  '料理酒',
  'ワイン',
  'ビール',
  'ハイボール',
  '酎ハイ',
  'サワー',
  '焼酎',
  '梅酒',
  '照り焼き',
  'テリヤキ',
  '肉じゃが',
  'おでん',
  'すき焼き',
];

const LARD_KEYWORDS = ['ラード', '豚脂', '豚油', 'ラーメン', '餃子', 'ギョーザ', 'チャーハン', '炒飯', '唐揚げ', '天ぷら'];

const DISH_TRANSLATIONS: Record<string, { en: string; ar: string }> = {
  とんこつラーメン: { en: 'Tonkotsu Ramen', ar: 'رامن تونكوتسو (مرق عظام الخنزير)' },
  豚カツ定食: { en: 'Pork Cutlet (Tonkatsu) Set', ar: 'وجبة تونكاتسو (شريحة لحم خنزير مقلية)' },
  照り焼きチキン定食: { en: 'Teriyaki Chicken Set', ar: 'وجبة دجاج تيرياكي' },
  鶏の唐揚げ: { en: 'Fried Chicken (Karaage)', ar: 'دجاج مقلي (كارآغي)' },
  枝豆: { en: 'Boiled Edamame', ar: 'إدامامي مسلوق (فول صويا بالملح)' },
};

function analyzeMenuTextLocally(rawText: string): MenuScanResult {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const dishes: MenuDishAnalysis[] = lines.map((line) => {
    const norm = normalizeText(line);
    const baseName = line.replace(/[（(][^）)]*[）)]/g, '').trim();

    const porkMatches = PORK_KEYWORDS.filter((k) => norm.includes(normalizeText(k)));
    const alcoholMatches = ALCOHOL_KEYWORDS.filter((k) => norm.includes(normalizeText(k)));
    const lardMatches = LARD_KEYWORDS.filter((k) => norm.includes(normalizeText(k)));

    // Also evaluate via rules.json
    const ruleJudgment = evaluateIngredients([{ ja: line }]);
    const matchedRule = ruleJudgment.ingredients[0];

    const containsPork = porkMatches.length > 0 || matchedRule?.ruleId === 'pork' || matchedRule?.ruleId === 'pork_bone' || matchedRule?.ruleId === 'chashu';
    const containsAlcohol = alcoholMatches.length > 0 || matchedRule?.ruleId === 'sake' || matchedRule?.ruleId === 'mirin' || matchedRule?.ruleId === 'wine';
    const containsLard = lardMatches.length > 0 || matchedRule?.ruleId === 'lard';

    const flagged = Array.from(new Set([...porkMatches, ...alcoholMatches, ...lardMatches]));

    let risk: MenuDishAnalysis['risk'] = 'likely_safe';
    if (containsPork || (containsAlcohol && (norm.includes('ビール') || norm.includes('酒') || norm.includes('ワイン')))) {
      risk = 'haram_likely';
    } else if (containsAlcohol || containsLard || matchedRule?.status === 'haram' || matchedRule?.status === 'suspicious_high') {
      risk = 'caution_alcohol_lard';
    }

    const knownTrans = DISH_TRANSLATIONS[baseName];

    return {
      name_ja: baseName || line,
      name_en: knownTrans?.en || baseName || line,
      name_ar: knownTrans?.ar || baseName || line,
      description_ja: line !== baseName ? line : '',
      risk,
      contains_pork: containsPork,
      contains_alcohol: containsAlcohol,
      contains_lard: containsLard,
      flagged_terms_ja: flagged,
      note_ar:
        risk === 'haram_likely'
          ? 'يُحتمل احتواؤه على لحم خنزير أو مرق خنزير أو كحول — تجنّب هذا الطبق.'
          : risk === 'caution_alcohol_lard'
          ? 'قد يُستخدم في تحضيره كحول طهي (ساكي/ميرين) أو شحم خنزير (لارد) في القلي.'
          : 'يبدو طبقاً نباتياً أو خفيف المخاطر؛ اسأل الموظف عن نوع الزيت والمرق.',
      note_en:
        risk === 'haram_likely'
          ? 'Likely contains pork, pork broth, or alcohol — avoid this dish.'
          : risk === 'caution_alcohol_lard'
          ? 'May be cooked with sake/mirin alcohol or fried using pork lard.'
          : 'Appears plant-based or lower risk; confirm cooking oil and broth with staff.',
    };
  });

  return {
    menu_title: '',
    dishes,
    confidence: 1,
  };
}

export function MenuScannerView({
  lang,
  onBack,
  onTrialExhausted,
  onOpenSettings,
}: MenuScannerViewProps) {
  const t = getCopy(lang);
  const BackIcon = isRtl(lang) ? ArrowRight : ArrowLeft;
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [mode, setMode] = useState<'photo' | 'text'>('photo');
  const [menuText, setMenuText] = useState('');
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [result, setResult] = useState<MenuScanResult | null>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setErrorMsg(null);
    setResult(null);
    setLoading(true);
    try {
      const { base64, mimeType } = await compressMenuImage(file);
      setPreviewUrl(base64);
      const scanned = await analyzeMenuPhoto(base64, mimeType);
      if (!scanned.dishes || scanned.dishes.length === 0 || scanned.confidence < 0.25) {
        setErrorMsg(t.menuBlurryError);
        return;
      }
      setResult(scanned);
    } catch (err) {
      if (err instanceof ClientApiError) {
        if (isTrialBlockedCode(err.code)) {
          onTrialExhausted?.(err.code);
        } else if (err.code === 'INVALID_KEY') {
          setErrorMsg(t.settingsErrorInvalidKey);
        } else if (err.code === 'QUOTA_EXCEEDED') {
          setErrorMsg(t.settingsErrorQuota);
        } else if (err.code === 'RATE_LIMIT') {
          setErrorMsg(t.rateLimitError);
        } else if (err.code === 'OFFLINE' || err.code === 'NETWORK_ERROR') {
          setErrorMsg(t.networkError);
        } else {
          setErrorMsg(t.menuBlurryError);
        }
      } else {
        setErrorMsg(t.menuBlurryError);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleTextAnalyze = (e: React.FormEvent) => {
    e.preventDefault();
    if (!menuText.trim()) return;
    setErrorMsg(null);
    setResult(analyzeMenuTextLocally(menuText));
  };

  const handleLoadSample = () => {
    setMode('text');
    setMenuText(SAMPLE_MENU_TEXT);
    setErrorMsg(null);
    setResult(analyzeMenuTextLocally(SAMPLE_MENU_TEXT));
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="min-h-[44px] min-w-[44px] rounded-xl border border-slate-200 bg-white flex items-center justify-center hover:bg-slate-50 transition-colors shrink-0"
            aria-label={t.backBtn}
          >
            <BackIcon className="w-5 h-5 text-slate-700" aria-hidden="true" />
          </button>
          <div>
            <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
              <UtensilsCrossed className="w-5 h-5 text-teal-700" aria-hidden="true" />
              <span>{t.menuTitle}</span>
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 mt-0.5">{t.menuSubtitle}</p>
          </div>
        </div>

        {onOpenSettings && (
          <TrialCounterBadge lang={lang} onOpenSettings={onOpenSettings} compact />
        )}
      </div>

      {/* Mode tabs + sample button */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="grid grid-cols-2 gap-1.5 p-1.5 bg-slate-100 rounded-2xl border border-slate-200 flex-1 max-w-md">
          <button
            type="button"
            onClick={() => {
              setMode('photo');
              setErrorMsg(null);
            }}
            className={`min-h-[44px] rounded-xl px-4 py-2 text-xs sm:text-sm font-semibold transition-all flex items-center justify-center gap-2 ${
              mode === 'photo'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Camera className="w-4 h-4" aria-hidden="true" />
            <span>{t.menuPhotoTab}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('text');
              setErrorMsg(null);
            }}
            className={`min-h-[44px] rounded-xl px-4 py-2 text-xs sm:text-sm font-semibold transition-all flex items-center justify-center gap-2 ${
              mode === 'text'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <FileText className="w-4 h-4" aria-hidden="true" />
            <span>{t.menuTextTab}</span>
          </button>
        </div>

        <button
          type="button"
          onClick={handleLoadSample}
          className="min-h-[44px] px-4 py-2 rounded-xl bg-teal-50 border border-teal-200 text-teal-900 text-xs font-bold hover:bg-teal-100 transition-colors whitespace-nowrap"
        >
          {t.menuSampleBtn}
        </button>
      </div>

      {mode === 'photo' ? (
        <div className="rounded-3xl bg-white border border-slate-200 p-6 space-y-4">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={handleFileChange}
            className="hidden"
            aria-label={t.menuUploadPhoto}
          />
          <button
            type="button"
            disabled={loading}
            onClick={() => fileInputRef.current?.click()}
            className="w-full min-h-[160px] rounded-2xl border-2 border-dashed border-teal-600/40 bg-teal-50/40 hover:bg-teal-50/80 transition-colors p-6 flex flex-col items-center justify-center gap-3 text-center disabled:opacity-60"
          >
            {loading ? (
              <>
                <Loader2 className="w-8 h-8 text-teal-700 animate-spin" aria-hidden="true" />
                <span className="text-sm font-semibold text-teal-900">{t.analyzingMenu}</span>
              </>
            ) : (
              <>
                <div className="w-14 h-14 rounded-2xl bg-teal-700 text-white flex items-center justify-center shadow-sm">
                  <ImagePlus className="w-7 h-7" aria-hidden="true" />
                </div>
                <span className="text-base font-bold text-slate-900">{t.menuUploadPhoto}</span>
              </>
            )}
          </button>

          {previewUrl && (
            <div className="rounded-2xl overflow-hidden border border-slate-200 max-h-64 bg-slate-100 flex items-center justify-center">
              <img
                src={previewUrl}
                alt="Menu preview"
                className="max-h-64 w-auto object-contain"
              />
            </div>
          )}
        </div>
      ) : (
        <form
          onSubmit={handleTextAnalyze}
          className="rounded-3xl bg-white border border-slate-200 p-6 space-y-4"
        >
          <textarea
            rows={5}
            value={menuText}
            onChange={(e) => setMenuText(e.target.value)}
            placeholder={t.menuTextPlaceholder}
            aria-label={t.menuTextTab}
            className="w-full p-4 rounded-xl border border-slate-300 bg-slate-50/50 text-sm font-jp leading-relaxed focus:bg-white focus:border-teal-700 focus:outline-none"
          />
          <button
            type="submit"
            disabled={!menuText.trim()}
            className="min-h-[48px] w-full px-6 py-3 rounded-xl bg-teal-700 text-white text-sm font-semibold hover:bg-teal-800 disabled:opacity-45 transition-colors flex items-center justify-center gap-2"
          >
            <Sparkles className="w-4 h-4" aria-hidden="true" />
            <span>{t.analyzeMenuTextBtn}</span>
          </button>
        </form>
      )}

      {errorMsg && (
        <div className="rounded-2xl bg-rose-50 border border-rose-200 p-4 flex items-start gap-2.5 text-sm text-rose-900">
          <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{errorMsg}</span>
        </div>
      )}

      {result && result.dishes.length > 0 && (
        <section className="space-y-4">
          {result.menu_title && (
            <h2 className="text-base font-bold text-slate-900">{result.menu_title}</h2>
          )}
          <div className="space-y-3">
            {result.dishes.map((dish, idx) => {
              const style =
                dish.risk === 'haram_likely'
                  ? {
                      card: 'bg-rose-50 border-rose-300',
                      badge: 'bg-rose-600 text-white',
                      label: t.menuRiskHaram,
                      Icon: XCircle,
                    }
                  : dish.risk === 'caution_alcohol_lard'
                  ? {
                      card: 'bg-amber-50 border-amber-300',
                      badge: 'bg-amber-500 text-slate-950',
                      label: t.menuRiskCaution,
                      Icon: AlertTriangle,
                    }
                  : {
                      card: 'bg-emerald-50/70 border-emerald-200',
                      badge: 'bg-emerald-700 text-white',
                      label: t.menuRiskSafe,
                      Icon: CheckCircle2,
                    };
              const RiskIcon = style.Icon;

              return (
                <article
                  key={`${dish.name_ja}-${idx}`}
                  className={`rounded-2xl border p-5 space-y-3 ${style.card}`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                    <div className="space-y-1 min-w-0">
                      <h3 className="font-jp text-xl font-bold text-slate-900">
                        {dish.name_ja}
                      </h3>
                      <div className="text-sm font-semibold text-slate-800">
                        {dish.name_en}
                      </div>
                      <div
                        dir="rtl"
                        className={`text-sm font-bold text-slate-900 ${
                          isRtl(lang) ? 'text-right' : 'text-left'
                        }`}
                      >
                        {dish.name_ar}
                      </div>
                      {dish.description_ja && (
                        <div className="font-jp text-xs text-slate-600 pt-0.5">
                          {dish.description_ja}
                        </div>
                      )}
                    </div>

                    <span
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 self-start ${style.badge}`}
                    >
                      <RiskIcon className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{style.label}</span>
                    </span>
                  </div>

                  {/* Specific Pork / Alcohol / Lard Flags */}
                  {(dish.contains_pork || dish.contains_alcohol || dish.contains_lard || dish.flagged_terms_ja.length > 0) && (
                    <div className="flex flex-wrap items-center gap-2">
                      {dish.contains_pork && (
                        <span className="px-2.5 py-1 rounded-lg bg-rose-600 text-white text-xs font-bold">
                          {t.menuPorkFlag}
                        </span>
                      )}
                      {dish.contains_alcohol && (
                        <span className="px-2.5 py-1 rounded-lg bg-amber-600 text-white text-xs font-bold">
                          {t.menuAlcoholFlag}
                        </span>
                      )}
                      {dish.contains_lard && (
                        <span className="px-2.5 py-1 rounded-lg bg-orange-700 text-white text-xs font-bold">
                          {t.menuLardFlag}
                        </span>
                      )}
                      {dish.flagged_terms_ja.length > 0 && (
                        <span className="font-jp text-xs font-semibold text-slate-800 bg-white/80 border border-black/10 px-2.5 py-1 rounded-lg">
                          {dish.flagged_terms_ja.join(' · ')}
                        </span>
                      )}
                    </div>
                  )}

                  <p className="text-xs sm:text-sm text-slate-800 bg-white/75 rounded-xl px-3.5 py-2.5 border border-black/5">
                    {lang === 'ar' ? dish.note_ar : dish.note_en}
                  </p>
                </article>
              );
            })}
          </div>
        </section>
      )}

      <DisclaimerBanner lang={lang} />
    </div>
  );
}
