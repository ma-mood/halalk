import { BellRing, X } from 'lucide-react';
import { getCopy } from '../lib/i18n';
import type { VerdictChange } from '../lib/favoriteProducts';
import type { Language } from '../types/halal';
import { verdictBadgeStyle } from './HomeView';

interface FavoriteChangesBannerProps {
  lang: Language;
  changes: VerdictChange[];
  onOpen: (barcode: string) => void;
  onDismiss: (change: VerdictChange) => void;
}

/** Alert shown when the verdict of a saved (favourite) product has changed. */
export function FavoriteChangesBanner({ lang, changes, onOpen, onDismiss }: FavoriteChangesBannerProps) {
  const t = getCopy(lang);
  if (changes.length === 0) return null;

  return (
    <section
      role="alert"
      className="mb-6 rounded-2xl bg-amber-50 border border-amber-300 p-4 space-y-3 text-amber-950"
    >
      <div className="flex items-center gap-2 text-sm font-bold">
        <BellRing className="w-5 h-5 text-amber-700 shrink-0" aria-hidden="true" />
        <span>{t.favoriteChangedTitle}</span>
      </div>
      <ul className="space-y-2">
        {changes.map((c) => {
          const from = verdictBadgeStyle(c.from, lang);
          const to = verdictBadgeStyle(c.to, lang);
          const name = lang === 'ar' ? c.name_ja || c.name_en || c.barcode : c.name_en || c.name_ja || c.barcode;
          return (
            <li
              key={c.barcode}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white border border-amber-200 p-3"
            >
              <div className="min-w-0 text-sm space-y-1">
                <div className="font-semibold font-jp truncate">{name}</div>
                <div className="flex items-center gap-1.5 text-xs">
                  <span className={`px-2 py-0.5 rounded-md border line-through ${from.cls}`}>{from.label}</span>
                  <span aria-hidden="true">{lang === 'ar' ? '←' : '→'}</span>
                  <span className={`px-2 py-0.5 rounded-md border font-bold ${to.cls}`}>{to.label}</span>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onOpen(c.barcode)}
                  className="min-h-[40px] px-3 py-1.5 rounded-xl bg-amber-700 text-white text-xs font-bold hover:bg-amber-800"
                >
                  {t.favoriteChangedOpen}
                </button>
                <button
                  type="button"
                  onClick={() => onDismiss(c)}
                  aria-label={t.favoriteChangedDismiss}
                  className="min-h-[40px] min-w-[40px] rounded-xl bg-amber-100 flex items-center justify-center hover:bg-amber-200"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
