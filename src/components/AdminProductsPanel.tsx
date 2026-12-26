import { useEffect, useState } from 'react';
import { Check, Loader2, PackagePlus, RefreshCw, Sparkles, X } from 'lucide-react';
import { onAuthStateChanged } from 'firebase/auth';
import { auth } from '../firebase';
import { getSavedGeminiKey } from '../lib/geminiKeyStorage';
import { getCopy } from '../lib/i18n';
import { evaluateIngredients, parseJapaneseIngredientsText } from '../lib/judge';
import { isSofterVerdict, type ProductSubmission } from '../lib/productSubmission';
import { analyzeLabelPhoto } from '../services/geminiClient';
import { approveProduct, listPendingProducts, rejectProduct } from '../services/productSubmissions';
import { isCurrentUserAdmin } from '../services/reports';
import type { Language, VerdictType } from '../types/halal';
import { verdictBadgeStyle } from './HomeView';

const inputCls =
  'w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 focus:border-teal-700 focus:outline-none';

const VERDICT_CHOICES: VerdictType[] = ['halal', 'suspicious_low', 'suspicious_high', 'haram'];

/**
 * Admin-only list of products sent by users. Renders nothing for everyone else;
 * the Firestore rules are the real gate.
 */
export function AdminProductsPanel({ lang }: { lang: Language }) {
  const t = getCopy(lang);
  const [isAdmin, setIsAdmin] = useState(false);
  const [items, setItems] = useState<ProductSubmission[]>([]);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);

  const load = async () => {
    setLoading(true);
    setFailed(false);
    try {
      setItems(await listPendingProducts());
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    return onAuthStateChanged(auth, async () => {
      const admin = await isCurrentUserAdmin();
      setIsAdmin(admin);
      if (admin) void load();
    });
  }, []);

  if (!isAdmin) return null;

  return (
    <section className="rounded-3xl bg-white border border-slate-200 p-5 sm:p-6 space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <PackagePlus className="w-5 h-5 text-slate-600" aria-hidden="true" />
          <h2 className="text-base font-bold text-slate-900">
            {t.adminProductsTitle} ({items.length})
          </h2>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          aria-label={t.adminReportsRefresh}
          className="min-h-[40px] min-w-[40px] rounded-xl bg-slate-100 flex items-center justify-center hover:bg-slate-200"
        >
          {loading ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : <RefreshCw className="w-4 h-4" aria-hidden="true" />}
        </button>
      </div>
      <p className="text-xs text-slate-600">{t.adminProductsHint}</p>

      {failed && <p className="text-xs font-semibold text-rose-800">{t.reportErrorFailed}</p>}
      {!loading && items.length === 0 && (
        <p className="text-sm text-slate-500 text-center py-4">{t.adminProductsEmpty}</p>
      )}

      <ul className="space-y-3">
        {items.map((item) => (
          <ReviewCard
            key={item.id}
            lang={lang}
            item={item}
            onDone={() => setItems((prev) => prev.filter((x) => x.id !== item.id))}
          />
        ))}
      </ul>
    </section>
  );
}

function ReviewCard({
  lang,
  item,
  onDone,
}: {
  lang: Language;
  item: ProductSubmission;
  onDone: () => void;
}) {
  const t = getCopy(lang);
  const [name, setName] = useState(item.name);
  const [ingredients, setIngredients] = useState(item.ingredientsText);
  const [verdict, setVerdict] = useState<VerdictType | ''>('');
  const [busy, setBusy] = useState(false);
  const [reading, setReading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const judgment = evaluateIngredients(parseJapaneseIngredientsText(ingredients).map((ja) => ({ ja })));
  const hasIngredients = judgment.ingredients.length > 0;
  const auto = verdictBadgeStyle(judgment.verdict, lang);

  const readPhoto = async () => {
    setReading(true);
    setError(null);
    try {
      const res = await analyzeLabelPhoto([{ base64: item.photo, mimeType: 'image/jpeg' }]);
      const parts = [...(res.ingredients ?? []).map((i) => i.ja), ...(res.allergens_ja ?? [])].filter(Boolean);
      if (parts.length === 0) setError(t.photoBlurryError);
      else setIngredients(parts.join('、'));
    } catch {
      setError(t.photoBlurryError);
    } finally {
      setReading(false);
    }
  };

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await action();
      onDone();
    } catch {
      setError(t.reportErrorFailed);
      setBusy(false);
    }
  };

  return (
    <li className="rounded-2xl border border-slate-200 p-4 space-y-3">
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="font-mono-code font-bold">{item.barcode}</span>
        <span className="text-slate-500">
          {item.createdAt && new Date(item.createdAt).toLocaleString(lang === 'ar' ? 'ar-EG' : 'en-US')}
        </span>
      </div>

      {item.photo && (
        <img src={item.photo} alt={item.barcode} className="w-full max-h-96 object-contain rounded-xl border border-slate-200" />
      )}
      {item.photo && getSavedGeminiKey() && (
        <button
          type="button"
          disabled={reading}
          onClick={() => void readPhoto()}
          className="min-h-[40px] px-3 rounded-xl bg-white border border-slate-300 text-xs font-bold text-slate-800 inline-flex items-center gap-1.5 hover:bg-slate-50 disabled:opacity-50"
        >
          {reading ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : <Sparkles className="w-4 h-4" aria-hidden="true" />}
          {t.adminProductReadPhoto}
        </button>
      )}

      <label className="block space-y-1">
        <span className="text-xs font-bold text-slate-700">{t.productAddName}</span>
        <input className={`${inputCls} font-jp`} value={name} maxLength={200} onChange={(e) => setName(e.target.value)} />
      </label>
      <label className="block space-y-1">
        <span className="text-xs font-bold text-slate-700">{t.adminProductIngredients}</span>
        <textarea
          className={`${inputCls} min-h-[80px] font-jp`}
          value={ingredients}
          maxLength={3000}
          onChange={(e) => setIngredients(e.target.value)}
        />
      </label>

      {hasIngredients ? (
        <div className="space-y-1.5">
          <p className="text-xs font-bold text-slate-700 flex flex-wrap items-center gap-2">
            {t.adminProductAuto}
            <span className={`px-2 py-0.5 rounded-md border ${auto.cls}`}>{auto.label}</span>
          </p>
          <ul className="flex flex-wrap gap-1.5">
            {[...judgment.ingredients, ...judgment.allergen_notices]
              .filter((i) => i.status !== 'halal')
              .map((i, idx) => (
                <li
                  key={`${i.ja}-${idx}`}
                  className={`px-2 py-0.5 rounded-md border text-[11px] font-jp ${verdictBadgeStyle(i.status, lang).cls}`}
                >
                  {i.ja}
                </li>
              ))}
          </ul>
        </div>
      ) : (
        <p className="text-xs font-semibold text-amber-800">{t.adminProductNeedIngredients}</p>
      )}

      <label className="block space-y-1">
        <span className="text-xs font-bold text-slate-700">{t.adminProductVerdict}</span>
        <select className={inputCls} value={verdict} onChange={(e) => setVerdict(e.target.value as VerdictType | '')}>
          <option value="">{t.adminProductChoose}</option>
          {VERDICT_CHOICES.map((v) => (
            <option key={v} value={v}>
              {verdictBadgeStyle(v, lang).label}
            </option>
          ))}
        </select>
      </label>
      {verdict && hasIngredients && isSofterVerdict(verdict, judgment.verdict) && (
        <p className="text-xs font-semibold text-amber-800">{t.adminProductSofter}</p>
      )}
      {error && <p className="text-xs font-semibold text-rose-800">{error}</p>}

      <div className="flex gap-2 pt-1">
        <button
          type="button"
          disabled={busy || !verdict || !hasIngredients || !name.trim()}
          onClick={() =>
            void run(() => approveProduct(item, { name: name.trim(), judgment, verdict: verdict as VerdictType }))
          }
          className="flex-1 min-h-[44px] rounded-xl bg-emerald-600 text-white text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-emerald-700 disabled:opacity-50"
        >
          <Check className="w-4 h-4" aria-hidden="true" />
          {t.adminSuggestionApprove}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => void run(() => rejectProduct(item.id))}
          className="flex-1 min-h-[44px] rounded-xl bg-slate-100 text-slate-800 text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-slate-200 disabled:opacity-50"
        >
          <X className="w-4 h-4" aria-hidden="true" />
          {t.adminSuggestionReject}
        </button>
      </div>
    </li>
  );
}
