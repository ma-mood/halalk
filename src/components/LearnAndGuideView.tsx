import { useState } from 'react';
import { BookOpen, FileCheck2, GraduationCap, MessageSquareText, ShieldAlert } from 'lucide-react';
import { getCopy } from '../lib/i18n';
import type { Language } from '../types/halal';
import { EducationalGuideView, QuickReferenceContent } from './EducationalGuideView';
import { LearnView } from './LearnView';
import { PhraseGuideView } from './PhraseGuideView';
import { BeyondFoodView } from './BeyondFoodView';

export type LearnGuideSubTab = 'ingredients' | 'lessons' | 'quick_ref' | 'phrases' | 'beyond_food';

interface LearnAndGuideViewProps {
  lang: Language;
  favorites: string[];
  onToggleFavorite: (ruleId: string) => void;
  initialSubTab?: LearnGuideSubTab;
}

export function LearnAndGuideView({
  lang,
  favorites,
  onToggleFavorite,
  initialSubTab = 'ingredients',
}: LearnAndGuideViewProps) {
  const t = getCopy(lang);
  const [subTab, setSubTab] = useState<LearnGuideSubTab>(initialSubTab);

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900">
          {t.learnGuideTitle}
        </h1>
        <p className="text-xs sm:text-sm text-slate-600">{t.learnGuideSubtitle}</p>
      </div>

      {/* 5 Segmented Sub-tabs: Ingredients | Lessons | Quick reference | Phrases | Beyond food */}
      <div
        role="tablist"
        aria-label={t.learnGuideTitle}
        className="grid grid-cols-2 sm:grid-cols-5 gap-1 sm:gap-1.5 p-1 sm:p-1.5 bg-slate-100 rounded-2xl border border-slate-200 max-w-3xl no-print"
      >
        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'ingredients'}
          onClick={() => setSubTab('ingredients')}
          className={`min-h-[44px] rounded-xl px-1.5 sm:px-3 py-1.5 sm:py-2 text-[11px] sm:text-sm font-bold leading-tight text-center transition-all flex items-center justify-center gap-1 sm:gap-1.5 ${
            subTab === 'ingredients'
              ? 'bg-white text-slate-900 shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <BookOpen className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" aria-hidden="true" />
          <span>{t.subTabIngredients}</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'lessons'}
          onClick={() => setSubTab('lessons')}
          className={`min-h-[44px] rounded-xl px-1.5 sm:px-3 py-1.5 sm:py-2 text-[11px] sm:text-sm font-bold leading-tight text-center transition-all flex items-center justify-center gap-1 sm:gap-1.5 ${
            subTab === 'lessons'
              ? 'bg-white text-slate-900 shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <GraduationCap className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" aria-hidden="true" />
          <span>{t.subTabLessons}</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'quick_ref'}
          onClick={() => setSubTab('quick_ref')}
          className={`min-h-[44px] rounded-xl px-1.5 sm:px-3 py-1.5 sm:py-2 text-[11px] sm:text-sm font-bold leading-tight text-center transition-all flex items-center justify-center gap-1 sm:gap-1.5 ${
            subTab === 'quick_ref'
              ? 'bg-white text-slate-900 shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <FileCheck2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" aria-hidden="true" />
          <span>{t.subTabQuickRef}</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'phrases'}
          onClick={() => setSubTab('phrases')}
          className={`min-h-[44px] rounded-xl px-1.5 sm:px-3 py-1.5 sm:py-2 text-[11px] sm:text-sm font-bold leading-tight text-center transition-all flex items-center justify-center gap-1 sm:gap-1.5 ${
            subTab === 'phrases'
              ? 'bg-white text-slate-900 shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <MessageSquareText className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" aria-hidden="true" />
          <span>{t.subTabPhrases}</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'beyond_food'}
          onClick={() => setSubTab('beyond_food')}
          className={`col-span-2 sm:col-span-1 min-h-[44px] rounded-xl px-1.5 sm:px-3 py-1.5 sm:py-2 text-[11px] sm:text-sm font-bold leading-tight text-center transition-all flex items-center justify-center gap-1 sm:gap-1.5 ${
            subTab === 'beyond_food'
              ? 'bg-white text-slate-900 shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <ShieldAlert className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" aria-hidden="true" />
          <span>{t.subTabBeyondFood}</span>
        </button>
      </div>

      {subTab === 'ingredients' ? (
        <EducationalGuideView
          lang={lang}
          favorites={favorites}
          onToggleFavorite={onToggleFavorite}
          embedded
        />
      ) : subTab === 'lessons' ? (
        <LearnView lang={lang} embedded />
      ) : subTab === 'phrases' ? (
        <PhraseGuideView lang={lang} />
      ) : subTab === 'beyond_food' ? (
        <BeyondFoodView lang={lang} />
      ) : (
        <QuickReferenceContent lang={lang} />
      )}
    </div>
  );
}
