import { useState } from 'react';
import { ChevronDown, Info } from 'lucide-react';
import { getCopy } from '../lib/i18n';
import {
  BEYOND_FOOD_CATEGORIES,
  getBeyondFoodByCategory,
  type BeyondFoodCategoryId,
  type BeyondFoodRuling,
} from '../data/beyondFood';
import type { Language } from '../types/halal';

interface BeyondFoodViewProps {
  lang: Language;
}

const RULING_STYLE: Record<BeyondFoodRuling, string> = {
  haram: 'bg-rose-50 text-rose-800 border-rose-200',
  differ: 'bg-amber-50 text-amber-900 border-amber-200',
  conditional: 'bg-sky-50 text-sky-900 border-sky-200',
};

/** Educational list of non-food things in Japan that may be haram, with halal alternatives. */
export function BeyondFoodView({ lang }: BeyondFoodViewProps) {
  const t = getCopy(lang);
  const [category, setCategory] = useState<BeyondFoodCategoryId>('gambling');
  const [openId, setOpenId] = useState<string | null>(null);
  const items = getBeyondFoodByCategory(category);
  const rulingLabel: Record<BeyondFoodRuling, string> = {
    haram: t.beyondFoodRulingHaram,
    differ: t.beyondFoodRulingDiffer,
    conditional: t.beyondFoodRulingConditional,
  };

  return (
    <div className="space-y-4">
      <p className="text-xs sm:text-sm text-slate-600">{t.beyondFoodIntro}</p>
      <p className="text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-xl p-3 flex gap-2">
        <Info className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
        <span>{t.beyondFoodDisclaimer}</span>
      </p>

      <div className="flex flex-wrap gap-2" role="tablist" aria-label={t.subTabBeyondFood}>
        {BEYOND_FOOD_CATEGORIES.map((c) => (
          <button
            key={c.id}
            type="button"
            role="tab"
            aria-selected={category === c.id}
            onClick={() => {
              setCategory(c.id);
              setOpenId(null);
            }}
            className={`min-h-[40px] px-3 py-1.5 rounded-full text-xs sm:text-sm font-bold border transition-colors ${
              category === c.id
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-700 border-slate-200 hover:border-slate-400'
            }`}
          >
            <span aria-hidden="true">{c.emoji}</span> {lang === 'ar' ? c.ar : c.en}
          </button>
        ))}
      </div>

      <ul className="space-y-3">
        {items.map((item) => {
          const text = lang === 'ar' ? item.ar : item.en;
          const open = openId === item.id;
          return (
            <li key={item.id} className="bg-white rounded-2xl border border-slate-200 shadow-sm">
              <button
                type="button"
                aria-expanded={open}
                onClick={() => setOpenId(open ? null : item.id)}
                className="w-full text-start p-4 flex items-start gap-3"
              >
                <div className="flex-1 space-y-1.5">
                  <span
                    className={`inline-block px-2 py-0.5 rounded-full border text-[11px] font-bold ${RULING_STYLE[item.ruling]}`}
                  >
                    {rulingLabel[item.ruling]}
                  </span>
                  <p className="text-sm font-bold text-slate-900">{text.title}</p>
                  <p lang="ja" dir="ltr" className="text-base sm:text-lg font-bold text-emerald-800 leading-relaxed">
                    {item.ja}
                  </p>
                  <p dir="ltr" className="text-xs text-slate-500 italic">
                    {item.romaji}
                  </p>
                </div>
                <ChevronDown
                  className={`w-5 h-5 shrink-0 text-slate-400 mt-1 transition-transform ${open ? 'rotate-180' : ''}`}
                  aria-hidden="true"
                />
              </button>

              {open && (
                <div className="px-4 pb-4 space-y-3 text-sm text-slate-700 leading-relaxed">
                  <p>{text.why}</p>
                  {text.scholars && (
                    <div className="space-y-1">
                      <p className="text-xs font-bold text-slate-900">{t.beyondFoodScholars}</p>
                      <p>{text.scholars}</p>
                    </div>
                  )}
                  {item.alternatives.length > 0 && (
                    <div className="space-y-1.5 bg-emerald-50 border border-emerald-200 rounded-xl p-3">
                      <p className="text-xs font-bold text-emerald-900">{t.beyondFoodAlternatives}</p>
                      <ul className="space-y-1.5">
                        {item.alternatives.map((alt, i) => (
                          <li key={i} className="text-emerald-950">
                            {alt.ja && (
                              <span lang="ja" dir="ltr" className="block font-bold text-emerald-800">
                                {alt.ja}
                              </span>
                            )}
                            <span>{lang === 'ar' ? alt.ar : alt.en}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
