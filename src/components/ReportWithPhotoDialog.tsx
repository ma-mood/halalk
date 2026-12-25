import { useRef, useState } from 'react';
import { Camera, Loader2, Send, X } from 'lucide-react';
import { getCopy } from '../lib/i18n';
import { REPORT_NOTE_MAX, REPORT_REASONS, type ReportReason } from '../lib/reportValidation';
import { compressPhotoToJpegDataUrl, submitProductReport } from '../services/reports';
import type { Language, VerdictType } from '../types/halal';

interface ReportWithPhotoDialogProps {
  lang: Language;
  barcode: string;
  productVerdict: VerdictType;
  onClose: () => void;
  onSent: () => void;
}

export function ReportWithPhotoDialog({
  lang,
  barcode,
  productVerdict,
  onClose,
  onSent,
}: ReportWithPhotoDialogProps) {
  const t = getCopy(lang);
  const fileRef = useRef<HTMLInputElement>(null);
  const [reason, setReason] = useState<ReportReason>('wrong_verdict');
  const [note, setNote] = useState('');
  const [photo, setPhoto] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reasonLabel: Record<ReportReason, string> = {
    wrong_verdict: t.reportReasonWrongVerdict,
    ingredients_changed: t.reportReasonIngredientsChanged,
    halal_logo: t.reportReasonHalalLogo,
    other: t.reportReasonOther,
  };

  const handlePhoto = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    setBusy(true);
    try {
      setPhoto(await compressPhotoToJpegDataUrl(file));
    } catch {
      setError(t.reportErrorPhoto);
    } finally {
      setBusy(false);
    }
  };

  const handleSubmit = async () => {
    setBusy(true);
    setError(null);
    const res = await submitProductReport({ barcode, reason, note, photo, productVerdict });
    setBusy(false);
    if (res.ok) {
      onSent();
      return;
    }
    setError(
      res.error === 'rate_limited'
        ? t.reportErrorRateLimited
        : res.error === 'empty'
          ? t.reportErrorEmpty
          : res.error === 'photo_too_large' || res.error === 'photo_bad_format'
            ? t.reportErrorPhoto
            : t.reportErrorFailed
    );
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="report-dialog-title"
      className="fixed inset-0 z-50 bg-slate-900/50 flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <div className="w-full sm:max-w-md max-h-[92vh] overflow-y-auto bg-white rounded-t-3xl sm:rounded-3xl p-5 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <h2 id="report-dialog-title" className="text-base font-bold text-slate-900">
            {t.reportDialogTitle}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.phraseClose}
            className="min-h-[40px] min-w-[40px] rounded-full bg-slate-100 flex items-center justify-center hover:bg-slate-200"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <p className="text-xs text-slate-600">{t.reportDialogIntro}</p>

        <fieldset className="space-y-2">
          <legend className="text-xs font-bold text-slate-800 mb-1">{t.reportReasonLabel}</legend>
          {REPORT_REASONS.map((r) => (
            <label key={r} className="flex items-center gap-2 text-sm text-slate-800 min-h-[36px]">
              <input
                type="radio"
                name="report-reason"
                value={r}
                checked={reason === r}
                onChange={() => setReason(r)}
              />
              {reasonLabel[r]}
            </label>
          ))}
        </fieldset>

        <div className="space-y-2">
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            capture="environment"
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
            {photo ? t.reportPhotoChange : t.reportPhotoAdd}
          </button>
          {photo && (
            <img src={photo} alt={t.reportPhotoAdd} className="w-full max-h-56 object-contain rounded-xl border border-slate-200" />
          )}
          <p className="text-[11px] text-slate-500">{t.reportPhotoPrivacy}</p>
        </div>

        <label className="block space-y-1">
          <span className="text-xs font-bold text-slate-800">{t.reportNoteLabel}</span>
          <textarea
            value={note}
            maxLength={REPORT_NOTE_MAX}
            onChange={(e) => setNote(e.target.value)}
            rows={3}
            className="w-full rounded-xl border border-slate-300 p-3 text-sm focus:border-teal-700 focus:outline-none"
          />
        </label>

        {error && (
          <div role="alert" className="text-xs font-semibold text-rose-800 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2">
            {error}
          </div>
        )}

        <button
          type="button"
          onClick={() => void handleSubmit()}
          disabled={busy}
          className="w-full min-h-[48px] rounded-2xl bg-teal-700 text-white text-sm font-bold flex items-center justify-center gap-2 hover:bg-teal-800 disabled:opacity-50"
        >
          {busy ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : <Send className="w-4 h-4" aria-hidden="true" />}
          {t.reportSend}
        </button>
      </div>
    </div>
  );
}
