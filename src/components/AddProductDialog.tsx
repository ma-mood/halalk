import { useRef, useState } from 'react';
import { Camera, Loader2, Send, X } from 'lucide-react';
import { getCopy } from '../lib/i18n';
import { PRODUCT_SUBMISSION_LIMITS, type ProductSubmissionInput } from '../lib/productSubmission';
import { submitProduct } from '../services/productSubmissions';
import { compressPhotoToJpegDataUrl } from '../services/reports';
import type { Language } from '../types/halal';

const inputCls =
  'w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 focus:border-teal-700 focus:outline-none';

/** Lets any user send a product. It stays private until the admin checks it and sets the verdict. */
export function AddProductDialog({
  lang,
  initial,
  onClose,
  onSent,
}: {
  lang: Language;
  initial?: Partial<ProductSubmissionInput>;
  onClose: () => void;
  onSent: () => void;
}) {
  const t = getCopy(lang);
  const fileRef = useRef<HTMLInputElement>(null);
  const [form, setForm] = useState<ProductSubmissionInput>({
    barcode: '',
    name: '',
    ingredientsText: '',
    photo: '',
    ...initial,
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const set = (key: keyof ProductSubmissionInput, value: string) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  const handlePhoto = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    setBusy(true);
    try {
      set('photo', await compressPhotoToJpegDataUrl(file));
    } catch {
      setError(t.reportErrorPhoto);
    } finally {
      setBusy(false);
    }
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const res = await submitProduct(form);
    setBusy(false);
    if (res.ok) {
      onSent();
      return;
    }
    switch (res.error) {
      case 'bad_barcode':
        setError(t.productErrBarcode);
        break;
      case 'name_required':
      case 'too_long':
        setError(t.productErrName);
        break;
      case 'empty':
        setError(t.productErrEmpty);
        break;
      case 'bad_photo':
        setError(t.reportErrorPhoto);
        break;
      case 'already_listed':
        setError(t.productErrListed);
        break;
      case 'rate_limited':
        setError(t.productErrRate);
        break;
      default:
        setError(t.reportErrorFailed);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-product-title"
      className="fixed inset-0 z-50 bg-slate-900/50 flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <form
        onSubmit={submit}
        className="w-full sm:max-w-md max-h-[92vh] overflow-y-auto bg-white rounded-t-3xl sm:rounded-3xl p-5 space-y-3"
      >
        <div className="flex items-center justify-between gap-3">
          <h2 id="add-product-title" className="text-base font-extrabold text-slate-900">
            {t.productAddTitle}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.closeBtn}
            className="min-h-[40px] min-w-[40px] rounded-xl bg-slate-100 flex items-center justify-center hover:bg-slate-200"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
        <p className="text-xs text-slate-600">{t.productAddHint}</p>

        <label className="block space-y-1">
          <span className="text-xs font-bold text-slate-700">{t.productAddBarcode}</span>
          <input
            className={`${inputCls} font-mono-code`}
            dir="ltr"
            inputMode="numeric"
            value={form.barcode}
            maxLength={20}
            onChange={(e) => set('barcode', e.target.value)}
          />
        </label>
        <label className="block space-y-1">
          <span className="text-xs font-bold text-slate-700">{t.productAddName}</span>
          <input
            className={`${inputCls} font-jp`}
            value={form.name}
            maxLength={PRODUCT_SUBMISSION_LIMITS.name}
            onChange={(e) => set('name', e.target.value)}
          />
        </label>

        <div className="space-y-2">
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => void handlePhoto(e.target.files?.[0])}
          />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            disabled={busy}
            className="w-full min-h-[48px] rounded-2xl border-2 border-dashed border-slate-300 text-sm font-semibold text-slate-700 flex items-center justify-center gap-2 hover:bg-slate-50 disabled:opacity-50"
          >
            <Camera className="w-4 h-4" aria-hidden="true" />
            {form.photo ? t.reportPhotoChange : t.reportPhotoAdd}
          </button>
          {form.photo && (
            <img
              src={form.photo}
              alt={t.reportPhotoAdd}
              className="w-full max-h-56 object-contain rounded-xl border border-slate-200"
            />
          )}
          <p className="text-[11px] text-slate-500">{t.reportPhotoPrivacy}</p>
        </div>

        <label className="block space-y-1">
          <span className="text-xs font-bold text-slate-700">{t.productAddIngredients}</span>
          <textarea
            className={`${inputCls} min-h-[72px] font-jp`}
            value={form.ingredientsText}
            maxLength={PRODUCT_SUBMISSION_LIMITS.ingredients}
            onChange={(e) => set('ingredientsText', e.target.value)}
          />
        </label>

        {error && (
          <p role="alert" className="text-xs font-semibold text-rose-800">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={busy}
          className="w-full min-h-[48px] rounded-xl bg-teal-700 text-white text-sm font-bold hover:bg-teal-800 disabled:opacity-50 flex items-center justify-center gap-2"
        >
          {busy ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : <Send className="w-4 h-4" aria-hidden="true" />}
          {t.productAddSend}
        </button>
      </form>
    </div>
  );
}
