import { useEffect, useState } from 'react';
import { Maximize2, Volume2, X } from 'lucide-react';
import { getCopy } from '../lib/i18n';
import {
  PHRASE_CATEGORIES,
  getPhrasesByCategory,
  type Phrase,
  type PhraseCategoryId,
} from '../data/phrases';
import type { Language } from '../types/halal';

interface PhraseGuideViewProps {
  lang: Language;
}

/** True only when the device can actually speak Japanese (works offline on most phones). */
function useJapaneseVoiceAvailable(): boolean {
  const [available, setAvailable] = useState(false);
  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const check = () => {
      const voices = window.speechSynthesis.getVoices();
      setAvailable(voices.some((v) => v.lang.toLowerCase().startsWith('ja')));
    };
    check();
    window.speechSynthesis.addEventListener('voiceschanged', check);
    return () => window.speechSynthesis.removeEventListener('voiceschanged', check);
  }, []);
  return available;
}

function speakJapanese(text: string) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = 'ja-JP';
  utterance.rate = 0.85;
  const voice = window.speechSynthesis
    .getVoices()
    .find((v) => v.lang.toLowerCase().startsWith('ja'));
  if (voice) utterance.voice = voice;
  window.speechSynthesis.speak(utterance);
}

export function PhraseGuideView({ lang }: PhraseGuideViewProps) {
  const t = getCopy(lang);
  const [category, setCategory] = useState<PhraseCategoryId>('basics');
  const [shown, setShown] = useState<Phrase | null>(null);
  const canSpeak = useJapaneseVoiceAvailable();
  const phrases = getPhrasesByCategory(category);

  return (
    <div className="space-y-4">
      <p className="text-xs sm:text-sm text-slate-600">{t.phrasesIntro}</p>

      <div className="flex flex-wrap gap-2" role="tablist" aria-label={t.subTabPhrases}>
        {PHRASE_CATEGORIES.map((c) => (
          <button
            key={c.id}
            type="button"
            role="tab"
            aria-selected={category === c.id}
            onClick={() => setCategory(c.id)}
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
        {phrases.map((p) => (
          <li
            key={p.id}
            className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm space-y-2"
          >
            <p className="text-sm font-bold text-slate-900">{lang === 'ar' ? p.ar : p.en}</p>
            <p lang="ja" dir="ltr" className="text-lg sm:text-xl font-bold text-emerald-800 leading-relaxed">
              {p.ja}
            </p>
            <p dir="ltr" className="text-xs text-slate-500 italic">
              {p.romaji}
            </p>
            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShown(p)}
                className="min-h-[40px] px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-bold flex items-center gap-1.5 hover:bg-emerald-700"
              >
                <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
                {t.phraseShowStaff}
              </button>
              {canSpeak && (
                <button
                  type="button"
                  onClick={() => speakJapanese(p.ja)}
                  className="min-h-[40px] px-3 py-1.5 rounded-xl bg-slate-100 text-slate-800 text-xs font-bold flex items-center gap-1.5 hover:bg-slate-200"
                >
                  <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                  {t.phraseSpeak}
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>

      {shown && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t.phraseShowStaff}
          className="fixed inset-0 z-50 bg-white flex flex-col items-center justify-center p-6 text-center"
        >
          <button
            type="button"
            onClick={() => setShown(null)}
            aria-label={t.phraseClose}
            className="absolute top-4 end-4 min-h-[44px] min-w-[44px] rounded-full bg-slate-100 flex items-center justify-center hover:bg-slate-200"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
          <p lang="ja" dir="ltr" className="text-3xl sm:text-5xl font-extrabold text-slate-900 leading-snug max-w-3xl">
            {shown.ja}
          </p>
          <p className="mt-6 text-sm text-slate-500">{lang === 'ar' ? shown.ar : shown.en}</p>
        </div>
      )}
    </div>
  );
}
