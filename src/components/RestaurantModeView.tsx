import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Camera,
  Check,
  CheckCircle2,
  Clock,
  Languages,
  Loader2,
  MessageSquare,
  RotateCcw,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import { getCopy, isRtl } from '../lib/i18n';
import {
  RESTAURANT_CONCERNS,
  STAFF_CARD_JAPANESE,
  buildStaffCardAnswers,
  clearRestaurantVisits,
  evaluateRestaurantAnswers,
  getRestaurantVisits,
  saveRestaurantVisit,
  type StaffCardSubmissionMode,
} from '../lib/restaurantMode';
import {
  ClientApiError,
  analyzeMenuPhoto,
  isTrialBlockedCode,
} from '../services/geminiClient';
import type {
  Language,
  MenuDishAnalysis,
  RestaurantConcernId,
  RestaurantVisitRecord,
  StaffAnswer,
} from '../types/halal';
import { DisclaimerBanner } from './DisclaimerBanner';

interface RestaurantModeViewProps {
  lang: Language;
  initialDishName?: string;
  initialRestaurantName?: string;
  onTrialExhausted?: (reason?: string) => void;
  onBack: () => void;
}

const ALL_CONCERN_IDS: RestaurantConcernId[] = RESTAURANT_CONCERNS.map((c) => c.id);

async function compressMenuImage(file: File): Promise<{ base64: string; mimeType: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image'));
    reader.onload = () => {
      const dataUrl = reader.result as string;
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image'));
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
          resolve({ base64: dataUrl, mimeType: 'image/jpeg' });
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve({ base64: canvas.toDataURL('image/jpeg', 0.85), mimeType: 'image/jpeg' });
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
}

export function RestaurantModeView({
  lang,
  initialDishName = '',
  initialRestaurantName = '',
  onTrialExhausted,
  onBack,
}: RestaurantModeViewProps) {
  const t = getCopy(lang);
  const BackIcon = isRtl(lang) ? ArrowRight : ArrowLeft;
  const menuPhotoRef = useRef<HTMLInputElement | null>(null);

  const [screen, setScreen] = useState<'setup' | 'staff_card' | 'summary'>('setup');
  const [selectedConcerns, setSelectedConcerns] = useState<RestaurantConcernId[]>(ALL_CONCERN_IDS);
  const [restaurantName, setRestaurantName] = useState(initialRestaurantName);
  const [dishName, setDishName] = useState(initialDishName);

  const [extractingDishes, setExtractingDishes] = useState(false);
  const [extractedDishes, setExtractedDishes] = useState<MenuDishAnalysis[]>([]);
  const [extractError, setExtractError] = useState<string | null>(null);

  const [answers, setAnswers] = useState<Partial<Record<RestaurantConcernId, StaffAnswer>>>({});
  const [pickingForbidden, setPickingForbidden] = useState(false);
  const [pickedForbidden, setPickedForbidden] = useState<RestaurantConcernId[]>([]);
  const [meatAnswer, setMeatAnswer] = useState<StaffAnswer>('unanswered');
  const [showDetailedModal, setShowDetailedModal] = useState(false);
  const [showEnglishCard, setShowEnglishCard] = useState(false);
  const [wakeLockActive, setWakeLockActive] = useState(false);

  const [visits, setVisits] = useState<RestaurantVisitRecord[]>(() => getRestaurantVisits());
  const [activeVisit, setActiveVisit] = useState<RestaurantVisitRecord | null>(null);

  useEffect(() => {
    if (initialDishName) setDishName(initialDishName);
  }, [initialDishName]);

  useEffect(() => {
    if (initialRestaurantName) setRestaurantName(initialRestaurantName);
  }, [initialRestaurantName]);

  // Screen Wake Lock API while Screen 2 (Staff Card) is active
  useEffect(() => {
    if (screen !== 'staff_card') {
      setWakeLockActive(false);
      return;
    }

    let released = false;
    let sentinel: { release: () => Promise<void> } | null = null;

    const requestLock = async () => {
      try {
        const nav = navigator as Navigator & {
          wakeLock?: { request: (type: 'screen') => Promise<{ release: () => Promise<void> }> };
        };
        if (nav.wakeLock) {
          sentinel = await nav.wakeLock.request('screen');
          if (!released) {
            setWakeLockActive(true);
          } else {
            await sentinel.release();
          }
        }
      } catch {
        setWakeLockActive(false);
      }
    };

    void requestLock();

    return () => {
      released = true;
      setWakeLockActive(false);
      if (sentinel) {
        void sentinel.release().catch(() => {});
      }
    };
  }, [screen]);

  const toggleConcern = (id: RestaurantConcernId) => {
    setSelectedConcerns((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleExtractMenuPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setExtractingDishes(true);
    setExtractError(null);
    setExtractedDishes([]);
    try {
      const { base64, mimeType } = await compressMenuImage(file);
      const res = await analyzeMenuPhoto(base64, mimeType);
      if (!res.dishes || res.dishes.length === 0) {
        setExtractError(t.menuBlurryError);
        return;
      }
      setExtractedDishes(res.dishes);
    } catch (err) {
      if (err instanceof ClientApiError) {
        if (isTrialBlockedCode(err.code)) {
          onTrialExhausted?.(err.code);
        } else if (err.code === 'INVALID_KEY') {
          setExtractError(t.settingsErrorInvalidKey);
        } else if (err.code === 'QUOTA_EXCEEDED') {
          setExtractError(t.settingsErrorQuota);
        } else if (err.code === 'RATE_LIMIT') {
          setExtractError(t.rateLimitError);
        } else if (err.code === 'OFFLINE' || err.code === 'NETWORK_ERROR') {
          setExtractError(t.networkError);
        } else {
          setExtractError(t.menuBlurryError);
        }
      } else {
        setExtractError(t.menuBlurryError);
      }
    } finally {
      setExtractingDishes(false);
    }
  };

  const handleOpenStaffCard = () => {
    if (selectedConcerns.length === 0) return;
    setAnswers({});
    setPickingForbidden(false);
    setPickedForbidden([]);
    setMeatAnswer('unanswered');
    setShowDetailedModal(false);
    setScreen('staff_card');
  };

  const togglePickedForbidden = (id: RestaurantConcernId) => {
    setPickedForbidden((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleFinalizeStaffCard = (mode: StaffCardSubmissionMode) => {
    const computedAnswers = buildStaffCardAnswers({
      selectedConcerns,
      mode,
      pickedForbidden,
      meatAnswer,
    });
    setAnswers(computedAnswers);

    const evaluation = evaluateRestaurantAnswers(selectedConcerns, computedAnswers);
    const visit: RestaurantVisitRecord = {
      id: `visit_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      restaurantName: restaurantName.trim() || (lang === 'ar' ? 'مطعم في اليابان' : 'Restaurant in Japan'),
      dishName: dishName.trim(),
      visitedAt: new Date().toISOString(),
      selectedConcerns: [...selectedConcerns],
      answers: { ...computedAnswers },
      outcome: evaluation.outcome,
      forbiddenConcerns: evaluation.forbiddenConcerns,
    };
    const updatedVisits = saveRestaurantVisit(visit);
    setVisits(updatedVisits);
    setActiveVisit(visit);
    setPickingForbidden(false);
    setShowDetailedModal(false);
    setScreen('summary');
  };

  const activeConcerns = RESTAURANT_CONCERNS.filter((c) =>
    selectedConcerns.includes(c.id)
  );
  const prohibitionConcerns = activeConcerns.filter((c) => !c.isMeatQuestion);
  const meatConcern = activeConcerns.find((c) => c.isMeatQuestion);

  // =========================================================================
  // SCREEN 2: VISUAL KEYWORD-ONLY FULL-SCREEN JAPANESE STAFF CARD
  // =========================================================================
  if (screen === 'staff_card') {
    return (
      <div
        dir="ltr"
        role="dialog"
        aria-modal="true"
        aria-label={STAFF_CARD_JAPANESE.headline}
        className="fixed inset-0 z-50 bg-white text-black flex flex-col overflow-y-auto"
      >
        {/* Compact Top Utility Bar */}
        <div className="shrink-0 flex items-center justify-between gap-2 px-3 sm:px-6 py-1.5 sm:py-2 border-b border-black/15 bg-white sticky top-0 z-10">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-[11px] sm:text-xs font-extrabold tracking-wide uppercase text-teal-800 whitespace-nowrap">
              حلالك Halalk
            </span>
            {wakeLockActive && (
              <span className="hidden sm:inline-block text-[11px] font-semibold px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-900 whitespace-nowrap">
                {t.restWakeLockActive}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowDetailedModal(true)}
              data-testid="staff-card-details-btn"
              className="min-h-[34px] sm:min-h-[38px] px-2.5 sm:px-3 py-1 rounded-xl border border-black/25 bg-slate-100 hover:bg-slate-200 font-jp text-xs sm:text-sm font-bold text-black inline-flex items-center gap-1"
            >
              <span>{STAFF_CARD_JAPANESE.detailedBtn}</span>
            </button>

            <button
              type="button"
              onClick={() => setShowEnglishCard((prev) => !prev)}
              aria-pressed={showEnglishCard}
              data-testid="staff-card-english-toggle"
              className={`min-h-[34px] sm:min-h-[38px] px-2.5 py-1 rounded-xl border text-xs font-semibold inline-flex items-center gap-1 transition-colors ${
                showEnglishCard
                  ? 'bg-black text-white border-black'
                  : 'bg-slate-100 text-slate-800 border-slate-300 hover:bg-slate-200'
              }`}
            >
              <Languages className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">{t.restToggleEnglish}</span>
              <span className="sm:hidden">EN</span>
            </button>

            <button
              type="button"
              onClick={() => setScreen('setup')}
              aria-label={t.backBtn}
              className="min-h-[34px] min-w-[34px] sm:min-h-[38px] sm:min-w-[38px] rounded-xl bg-black text-white flex items-center justify-center hover:bg-slate-800"
            >
              <X className="w-4 h-4 sm:w-5 sm:h-5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Main Screen-Filling Visual Card Content */}
        <div className="flex-1 w-full max-w-6xl mx-auto px-3 sm:px-6 py-2 landscape:py-1 sm:py-3 flex flex-col justify-between gap-2 landscape:gap-1 sm:gap-3">
          {/* Top Line Only + Optional Dish Name */}
          <header className="text-center space-y-1 landscape:space-y-0.5 shrink-0">
            <div className="flex flex-col landscape:flex-row landscape:items-center landscape:justify-center landscape:gap-3">
              <h1
                data-testid="staff-card-headline"
                className="font-jp font-black text-black tracking-tight leading-tight text-[clamp(1.25rem,min(4.7vw,4.2vh),2.75rem)]"
              >
                {STAFF_CARD_JAPANESE.headline}
              </h1>

              {dishName.trim() && (
                <div className="inline-block rounded-xl border-2 border-black bg-slate-50 px-3 py-0.5 mt-1 landscape:mt-0">
                  <span className="font-jp font-black text-black text-[clamp(0.92rem,min(3.1vw,3.4vh),1.55rem)]">
                    {STAFF_CARD_JAPANESE.dishPrefix}
                    {dishName.trim()}
                  </span>
                  {showEnglishCard && (
                    <span className="ml-2 text-xs text-slate-600 font-sans">
                      ({dishName.trim()})
                    </span>
                  )}
                </div>
              )}
            </div>
            {showEnglishCard && (
              <p className="text-xs sm:text-sm font-semibold text-slate-600">
                {STAFF_CARD_JAPANESE.headlineEn}
              </p>
            )}

            {pickingForbidden && (
              <div
                data-testid="staff-card-picking-banner"
                className="rounded-xl bg-red-600 text-white px-3 py-1 font-jp font-black text-[clamp(0.88rem,min(3vw,3.2vh),1.25rem)] shadow-sm"
              >
                {STAFF_CARD_JAPANESE.pickingPrompt}
                {showEnglishCard && (
                  <span className="block font-sans text-xs font-semibold opacity-90">
                    {STAFF_CARD_JAPANESE.pickingPromptEn}
                  </span>
                )}
              </div>
            )}
          </header>

          {/* Grid of Big Prohibition Tiles: 2 cols portrait, 3 cols landscape */}
          {prohibitionConcerns.length > 0 && (
            <div
              data-testid="staff-card-tiles-grid"
              className="grid grid-cols-2 landscape:grid-cols-3 sm:grid-cols-3 gap-2 landscape:gap-1.5 sm:gap-3 flex-1 items-stretch"
            >
              {prohibitionConcerns.map((concern) => {
                const isPicked = pickedForbidden.includes(concern.id);
                const tileContent = (
                  <>
                    {pickingForbidden && (
                      <span
                        aria-hidden="true"
                        className={`absolute top-1.5 right-1.5 w-6 h-6 sm:w-7 sm:h-7 rounded-full flex items-center justify-center border-2 ${
                          isPicked
                            ? 'bg-white text-red-700 border-white shadow'
                            : 'bg-white/90 text-slate-300 border-slate-300'
                        }`}
                      >
                        <Check className="w-4 h-4 stroke-[3]" />
                      </span>
                    )}

                    {/* Emoji Pictogram with Red Circle-Slash Overlay */}
                    <div className="relative inline-flex items-center justify-center my-0.5 landscape:my-0 select-none">
                      <span
                        aria-hidden="true"
                        className="leading-none text-[clamp(1.65rem,min(8vw,7.6vh),4.5rem)]"
                      >
                        {concern.emoji}
                      </span>
                      <svg
                        viewBox="0 0 64 64"
                        aria-hidden="true"
                        className={`pointer-events-none absolute inset-0 w-full h-full scale-110 ${
                          pickingForbidden && isPicked ? 'opacity-95' : 'opacity-85'
                        }`}
                      >
                        <circle
                          cx="32"
                          cy="32"
                          r="27"
                          fill="none"
                          stroke={pickingForbidden && isPicked ? '#ffffff' : '#dc2626'}
                          strokeWidth="5"
                        />
                        <line
                          x1="13"
                          y1="13"
                          x2="51"
                          y2="51"
                          stroke={pickingForbidden && isPicked ? '#ffffff' : '#dc2626'}
                          strokeWidth="5"
                          strokeLinecap="round"
                        />
                      </svg>
                    </div>

                    {/* Big Japanese Keyword + Tiny English Below */}
                    <div className="space-y-0.5 landscape:space-y-0 text-center w-full">
                      <div className="font-jp font-black leading-tight text-[clamp(0.95rem,min(3.8vw,4.1vh),2.1rem)]">
                        {concern.keywordJa === '肉・骨のだし/エキス' ? (
                          <>
                            <span className="whitespace-nowrap">肉・骨のだし</span>
                            <span className="whitespace-nowrap">/エキス</span>
                          </>
                        ) : (
                          concern.keywordJa
                        )}
                      </div>
                      {concern.subKeywordJa && (
                        <div
                          className={`font-jp font-bold leading-snug text-[clamp(0.62rem,min(2.1vw,2.2vh),1.05rem)] ${
                            pickingForbidden && isPicked ? 'text-red-100' : 'text-black/80'
                          }`}
                        >
                          {concern.subKeywordJa}
                        </div>
                      )}
                      <div
                        className={`font-sans font-semibold leading-tight text-[clamp(0.58rem,min(1.75vw,1.9vh),0.88rem)] ${
                          pickingForbidden && isPicked
                            ? 'text-red-100'
                            : showEnglishCard
                            ? 'text-slate-700'
                            : 'text-slate-500'
                        }`}
                      >
                        {concern.tinyEn}
                      </div>
                    </div>
                  </>
                );

                if (pickingForbidden) {
                  return (
                    <button
                      key={concern.id}
                      type="button"
                      data-testid={`staff-tile-${concern.id}`}
                      aria-pressed={isPicked}
                      onClick={() => togglePickedForbidden(concern.id)}
                      className={`relative rounded-2xl border-[3px] px-2 py-2 landscape:py-1 sm:px-3.5 sm:py-2.5 flex flex-col items-center justify-center gap-1 landscape:gap-0.5 cursor-pointer ${
                        isPicked
                          ? 'bg-red-600 text-white border-red-800 shadow-lg'
                          : 'bg-white text-black border-black/35 hover:border-red-500 hover:bg-red-50/40'
                      }`}
                    >
                      {tileContent}
                    </button>
                  );
                }

                return (
                  <div
                    key={concern.id}
                    data-testid={`staff-tile-${concern.id}`}
                    className="relative rounded-2xl border-[3px] border-black/25 bg-white text-black px-2 py-2 landscape:py-1 sm:px-3.5 sm:py-2.5 flex flex-col items-center justify-center gap-1 landscape:gap-0.5 shadow-xs"
                  >
                    {tileContent}
                  </div>
                );
              })}
            </div>
          )}

          {/* Optional Halal Meat Question (only shown if selected in Screen 1) */}
          {meatConcern && (
            <section
              data-testid="staff-card-meat-section"
              className="shrink-0 rounded-2xl border-2 border-black/25 bg-slate-50 px-3 py-1.5 landscape:py-1 sm:px-4 sm:py-2 flex flex-col sm:flex-row landscape:flex-row sm:items-center landscape:items-center sm:justify-between landscape:justify-between gap-1.5"
            >
              <div className="text-center sm:text-left landscape:text-left">
                <div className="font-jp font-black text-black text-[clamp(0.95rem,3.5vw,1.35rem)] landscape:text-[clamp(0.85rem,1.75vw,1.2rem)]">
                  {STAFF_CARD_JAPANESE.meatQuestion}
                </div>
                {showEnglishCard && (
                  <div className="text-[11px] font-semibold text-slate-600">
                    {STAFF_CARD_JAPANESE.meatQuestionEn}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-3 gap-1.5 sm:gap-2 shrink-0">
                <button
                  type="button"
                  data-testid="meat-answer-safe"
                  aria-pressed={meatAnswer === 'safe'}
                  onClick={() =>
                    setMeatAnswer((prev) => (prev === 'safe' ? 'unanswered' : 'safe'))
                  }
                  className={`min-h-[40px] landscape:min-h-[34px] px-3 sm:px-4 py-1 rounded-xl border-2 font-jp font-black text-[clamp(0.85rem,2.7vw,1.05rem)] landscape:text-[clamp(0.8rem,1.5vw,1rem)] flex flex-col items-center justify-center ${
                    meatAnswer === 'safe'
                      ? 'bg-emerald-600 text-white border-emerald-800 shadow'
                      : 'bg-white text-emerald-950 border-emerald-500 hover:bg-emerald-50'
                  }`}
                >
                  <span>{STAFF_CARD_JAPANESE.buttonsMeat.safe}</span>
                  {showEnglishCard && (
                    <span className="font-sans text-[10px] font-semibold opacity-85">
                      {STAFF_CARD_JAPANESE.buttonsMeat.safeEn}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  data-testid="meat-answer-forbidden"
                  aria-pressed={meatAnswer === 'forbidden'}
                  onClick={() =>
                    setMeatAnswer((prev) => (prev === 'forbidden' ? 'unanswered' : 'forbidden'))
                  }
                  className={`min-h-[40px] landscape:min-h-[34px] px-3 sm:px-4 py-1 rounded-xl border-2 font-jp font-black text-[clamp(0.85rem,2.7vw,1.05rem)] landscape:text-[clamp(0.8rem,1.5vw,1rem)] flex flex-col items-center justify-center ${
                    meatAnswer === 'forbidden'
                      ? 'bg-red-600 text-white border-red-800 shadow'
                      : 'bg-white text-red-950 border-red-500 hover:bg-red-50'
                  }`}
                >
                  <span>{STAFF_CARD_JAPANESE.buttonsMeat.forbidden}</span>
                  {showEnglishCard && (
                    <span className="font-sans text-[10px] font-semibold opacity-85">
                      {STAFF_CARD_JAPANESE.buttonsMeat.forbiddenEn}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  data-testid="meat-answer-uncertain"
                  aria-pressed={meatAnswer === 'uncertain'}
                  onClick={() =>
                    setMeatAnswer((prev) => (prev === 'uncertain' ? 'unanswered' : 'uncertain'))
                  }
                  className={`min-h-[40px] landscape:min-h-[34px] px-3 sm:px-4 py-1 rounded-xl border-2 font-jp font-black text-[clamp(0.85rem,2.7vw,1.05rem)] landscape:text-[clamp(0.8rem,1.5vw,1rem)] flex flex-col items-center justify-center ${
                    meatAnswer === 'uncertain'
                      ? 'bg-amber-400 text-black border-amber-700 shadow'
                      : 'bg-white text-amber-950 border-amber-500 hover:bg-amber-50'
                  }`}
                >
                  <span>{STAFF_CARD_JAPANESE.buttonsMeat.uncertain}</span>
                  {showEnglishCard && (
                    <span className="font-sans text-[10px] font-semibold opacity-85">
                      {STAFF_CARD_JAPANESE.buttonsMeat.uncertainEn}
                    </span>
                  )}
                </button>
              </div>
            </section>
          )}

          {/* Bottom Cue + One-Tap Answer Buttons */}
          <footer className="shrink-0 space-y-1.5 landscape:space-y-1 pt-0.5">
            <div className="text-center font-jp font-bold text-slate-700 text-[clamp(0.82rem,2.7vw,1.1rem)] landscape:text-[clamp(0.75rem,1.35vw,0.95rem)]">
              <span>{STAFF_CARD_JAPANESE.bottomPlease}</span>
              {showEnglishCard && (
                <span className="ml-2 font-sans text-xs font-medium text-slate-500">
                  ({STAFF_CARD_JAPANESE.bottomPleaseEn})
                </span>
              )}
            </div>

            {prohibitionConcerns.length === 0 ? (
              <div className="flex justify-center">
                <button
                  type="button"
                  data-testid="staff-done-btn"
                  onClick={() => handleFinalizeStaffCard('meat_only')}
                  className="min-h-[54px] landscape:min-h-[44px] w-full max-w-md px-6 py-2 rounded-2xl bg-black hover:bg-slate-800 text-white font-jp font-black text-[clamp(1.05rem,3.8vw,1.5rem)] transition-colors flex flex-col items-center justify-center shadow-md"
                >
                  <span>{STAFF_CARD_JAPANESE.answerDone}</span>
                  {showEnglishCard && (
                    <span className="font-sans text-xs font-semibold opacity-80">
                      {STAFF_CARD_JAPANESE.answerDoneEn}
                    </span>
                  )}
                </button>
              </div>
            ) : pickingForbidden ? (
              <div className="flex items-stretch gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setPickingForbidden(false);
                    setPickedForbidden([]);
                  }}
                  className="min-h-[54px] landscape:min-h-[44px] px-4 sm:px-6 rounded-2xl border-2 border-slate-300 bg-slate-100 hover:bg-slate-200 text-black font-jp font-extrabold text-[clamp(0.88rem,2.9vw,1.1rem)]"
                >
                  {STAFF_CARD_JAPANESE.answerBackToChoices}
                </button>
                <button
                  type="button"
                  data-testid="staff-done-btn"
                  onClick={() => handleFinalizeStaffCard('picked_forbidden')}
                  className="min-h-[54px] landscape:min-h-[44px] flex-1 px-6 py-2 rounded-2xl bg-black hover:bg-slate-800 text-white font-jp font-black text-[clamp(1.1rem,4vw,1.65rem)] landscape:text-[clamp(0.98rem,2.1vw,1.35rem)] transition-colors flex flex-col items-center justify-center shadow-md"
                >
                  <span>{STAFF_CARD_JAPANESE.answerDone}</span>
                  {showEnglishCard && (
                    <span className="font-sans text-xs font-semibold opacity-80">
                      {STAFF_CARD_JAPANESE.answerDoneEn}
                    </span>
                  )}
                </button>
              </div>
            ) : (
              <div className="space-y-1.5 landscape:flex landscape:items-stretch landscape:gap-2 landscape:space-y-0">
                <div className="grid grid-cols-1 sm:grid-cols-2 landscape:grid-cols-2 gap-2 landscape:flex-1">
                  <button
                    type="button"
                    data-testid="staff-all-safe-btn"
                    onClick={() => handleFinalizeStaffCard('all_safe')}
                    className="min-h-[54px] landscape:min-h-[44px] px-3 py-2 landscape:py-1 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white border-2 border-emerald-800 font-jp font-black text-[clamp(0.98rem,3.7vw,1.45rem)] landscape:text-[clamp(0.85rem,1.75vw,1.25rem)] transition-colors flex flex-col items-center justify-center shadow-md"
                  >
                    <span>{STAFF_CARD_JAPANESE.answerAllSafe}</span>
                    {showEnglishCard && (
                      <span className="font-sans text-[11px] font-semibold opacity-90">
                        {STAFF_CARD_JAPANESE.answerAllSafeEn}
                      </span>
                    )}
                  </button>

                  <button
                    type="button"
                    data-testid="staff-some-used-btn"
                    onClick={() => {
                      setPickedForbidden([]);
                      setPickingForbidden(true);
                    }}
                    className="min-h-[54px] landscape:min-h-[44px] px-3 py-2 landscape:py-1 rounded-2xl bg-red-600 hover:bg-red-700 text-white border-2 border-red-800 font-jp font-black text-[clamp(0.98rem,3.7vw,1.45rem)] landscape:text-[clamp(0.85rem,1.75vw,1.25rem)] transition-colors flex flex-col items-center justify-center shadow-md"
                  >
                    <span>{STAFF_CARD_JAPANESE.answerSomeUsed}</span>
                    {showEnglishCard && (
                      <span className="font-sans text-[11px] font-semibold opacity-90">
                        {STAFF_CARD_JAPANESE.answerSomeUsedEn}
                      </span>
                    )}
                  </button>
                </div>

                <div className="flex justify-center">
                  <button
                    type="button"
                    data-testid="staff-check-later-btn"
                    onClick={() => handleFinalizeStaffCard('check_later')}
                    className="min-h-[40px] landscape:min-h-[44px] px-5 landscape:px-4 py-1 rounded-xl landscape:rounded-2xl bg-amber-300 hover:bg-amber-400 text-black border-2 border-amber-500 font-jp font-extrabold text-[clamp(0.82rem,2.7vw,1.02rem)] landscape:text-[clamp(0.78rem,1.4vw,0.98rem)] transition-colors inline-flex flex-col items-center justify-center whitespace-nowrap"
                  >
                    <span>{STAFF_CARD_JAPANESE.answerCheckLater}</span>
                    {showEnglishCard && (
                      <span className="font-sans text-[10px] font-semibold text-amber-950">
                        {STAFF_CARD_JAPANESE.answerCheckLaterEn}
                      </span>
                    )}
                  </button>
                </div>
              </div>
            )}
          </footer>
        </div>

        {/* Detailed Polite Explanation Modal (詳しい説明) */}
        {showDetailedModal && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label={STAFF_CARD_JAPANESE.detailedBtn}
            data-testid="staff-card-details-modal"
            className="fixed inset-0 z-60 bg-black/60 flex items-center justify-center p-4"
            onClick={() => setShowDetailedModal(false)}
          >
            <div
              className="bg-white text-black rounded-3xl max-w-xl w-full max-h-[88vh] overflow-y-auto p-5 sm:p-7 space-y-4 shadow-2xl border-2 border-black"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3 border-b border-black/15 pb-3">
                <div>
                  <h2 className="font-jp text-2xl sm:text-3xl font-black text-black">
                    {STAFF_CARD_JAPANESE.title}
                  </h2>
                  {showEnglishCard && (
                    <p className="text-xs text-slate-600 mt-0.5">{STAFF_CARD_JAPANESE.titleEn}</p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setShowDetailedModal(false)}
                  aria-label={STAFF_CARD_JAPANESE.detailedClose}
                  className="min-h-[38px] min-w-[38px] rounded-xl bg-black text-white flex items-center justify-center hover:bg-slate-800 shrink-0"
                >
                  <X className="w-5 h-5" aria-hidden="true" />
                </button>
              </div>

              <p className="font-jp text-base sm:text-lg font-bold text-black leading-relaxed">
                {STAFF_CARD_JAPANESE.intro}
              </p>
              {showEnglishCard && (
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                  {STAFF_CARD_JAPANESE.introEn}
                </p>
              )}

              <ul className="space-y-2 border-t border-b border-black/10 py-3">
                {activeConcerns.map((c, idx) => (
                  <li key={c.id} className="font-jp text-sm sm:text-base font-bold text-black">
                    <span>
                      {idx + 1}. {c.japanese}
                    </span>
                    {showEnglishCard && (
                      <span className="block font-sans text-xs font-normal text-slate-600">
                        {c.englishTranslation}
                      </span>
                    )}
                  </li>
                ))}
              </ul>

              <div className="space-y-1">
                <p className="font-jp text-base font-bold text-black">
                  {STAFF_CARD_JAPANESE.closing}
                </p>
                {showEnglishCard && (
                  <p className="text-xs text-slate-600">{STAFF_CARD_JAPANESE.closingEn}</p>
                )}
              </div>

              <button
                type="button"
                onClick={() => setShowDetailedModal(false)}
                className="min-h-[46px] w-full rounded-2xl bg-black text-white font-jp font-extrabold text-base hover:bg-slate-800 transition-colors"
              >
                {STAFF_CARD_JAPANESE.detailedClose}
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }

  // =========================================================================
  // SCREEN 3: EVALUATION SUMMARY IN USER'S LANGUAGE
  // =========================================================================
  if (screen === 'summary' && activeVisit) {
    const evaluation = evaluateRestaurantAnswers(
      activeVisit.selectedConcerns,
      activeVisit.answers
    );

    const summaryStyle =
      evaluation.outcome === 'safe_all'
        ? {
            cls: 'bg-emerald-600 text-white border-emerald-700',
            title: t.restSummarySafeTitle,
            Icon: CheckCircle2,
          }
        : evaluation.outcome === 'forbidden_found'
        ? {
            cls: 'bg-rose-600 text-white border-rose-700',
            title: t.restSummaryForbiddenTitle,
            Icon: XCircle,
          }
        : {
            cls: 'bg-amber-400 text-slate-950 border-amber-500',
            title: t.restSummaryUncertainTitle,
            Icon: AlertTriangle,
          };

    const SummaryIcon = summaryStyle.Icon;

    return (
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setScreen('staff_card')}
            className="min-h-[44px] min-w-[44px] rounded-xl border border-slate-200 bg-white flex items-center justify-center hover:bg-slate-50 transition-colors"
            aria-label={t.backBtn}
          >
            <BackIcon className="w-5 h-5 text-slate-700" aria-hidden="true" />
          </button>
          <h1 className="text-xl font-bold text-slate-900">{t.restTitle}</h1>
        </div>

        {/* Colored Verdict Banner */}
        <section
          data-testid="restaurant-summary-banner"
          data-outcome={evaluation.outcome}
          className={`rounded-3xl border p-6 sm:p-8 shadow-sm space-y-3 ${summaryStyle.cls}`}
        >
          <div className="flex items-center gap-3">
            <SummaryIcon className="w-8 h-8 shrink-0" aria-hidden="true" />
            <h2 className="text-xl sm:text-2xl font-extrabold">{summaryStyle.title}</h2>
          </div>
          {(activeVisit.restaurantName || activeVisit.dishName) && (
            <div className="pt-2 border-t border-current/20 text-sm opacity-95 space-y-0.5">
              {activeVisit.restaurantName && (
                <div className="font-bold">{activeVisit.restaurantName}</div>
              )}
              {activeVisit.dishName && <div className="font-jp">{activeVisit.dishName}</div>}
            </div>
          )}
        </section>

        {/* Forbidden items list if any */}
        {evaluation.forbiddenConcerns.length > 0 && (
          <section className="rounded-3xl bg-rose-50 border border-rose-200 p-5 space-y-3">
            <h3 className="text-sm font-bold text-rose-950">{t.restForbiddenItemsLabel}</h3>
            <ul className="space-y-2">
              {evaluation.forbiddenConcerns.map((id) => {
                const c = RESTAURANT_CONCERNS.find((item) => item.id === id);
                if (!c) return null;
                return (
                  <li
                    key={id}
                    className="rounded-xl bg-white border border-rose-200 px-4 py-2.5 text-sm font-bold text-rose-900 flex items-center justify-between gap-3"
                  >
                    <span>{lang === 'ar' ? c.short_ar : c.short_en}</span>
                    <span className="font-jp text-xs text-rose-700">
                      {c.isMeatQuestion
                        ? STAFF_CARD_JAPANESE.buttonsMeat.forbidden
                        : STAFF_CARD_JAPANESE.buttonsStandard.forbidden}
                    </span>
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        {/* Uncertain / Unanswered items list if any */}
        {evaluation.uncertainConcerns.length > 0 && (
          <section className="rounded-3xl bg-amber-50 border border-amber-200 p-5 space-y-3">
            <h3 className="text-sm font-bold text-amber-950">{t.restUncertainItemsLabel}</h3>
            <ul className="space-y-2">
              {evaluation.uncertainConcerns.map((id) => {
                const c = RESTAURANT_CONCERNS.find((item) => item.id === id);
                if (!c) return null;
                return (
                  <li
                    key={id}
                    className="rounded-xl bg-white border border-amber-200 px-4 py-2.5 text-sm font-semibold text-amber-950"
                  >
                    {lang === 'ar' ? c.short_ar : c.short_en}
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        {/* Important Politeness Tip */}
        <section className="rounded-2xl bg-slate-900 text-white p-5 space-y-1.5">
          <div className="flex items-start gap-2.5 text-sm leading-relaxed">
            <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" aria-hidden="true" />
            <p>{t.restPolitenessTip}</p>
          </div>
        </section>

        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => {
              setScreen('setup');
              setAnswers({});
            }}
            className="min-h-[48px] flex-1 px-5 py-3 rounded-2xl bg-teal-700 text-white text-sm font-bold hover:bg-teal-800 transition-colors flex items-center justify-center gap-2"
          >
            <RotateCcw className="w-4 h-4" aria-hidden="true" />
            <span>{t.restSaveAndResetBtn}</span>
          </button>
          <button
            type="button"
            onClick={onBack}
            className="min-h-[48px] px-5 py-3 rounded-2xl border border-slate-300 bg-white text-slate-800 text-sm font-semibold hover:bg-slate-50 transition-colors"
          >
            {t.backBtn}
          </button>
        </div>

        <DisclaimerBanner lang={lang} />
      </div>
    );
  }

  // =========================================================================
  // SCREEN 1: CHOOSE CONCERNS + DISH NAME / MENU PHOTO EXTRACTOR + HISTORY
  // =========================================================================
  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          className="min-h-[44px] min-w-[44px] rounded-xl border border-slate-200 bg-white flex items-center justify-center hover:bg-slate-50 transition-colors"
          aria-label={t.backBtn}
        >
          <BackIcon className="w-5 h-5 text-slate-700" aria-hidden="true" />
        </button>
        <div>
          <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <MessageSquare className="w-5 h-5 text-teal-700" aria-hidden="true" />
            <span>{t.restTitle}</span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 mt-0.5">{t.restSubtitle}</p>
        </div>
      </div>

      {/* Concern Chips (all 7 selected by default) */}
      <section className="rounded-3xl bg-white border border-slate-200 p-5 sm:p-6 space-y-4">
        <h2 className="text-sm font-bold text-slate-900">{t.restConcernsTitle}</h2>
        <div className="grid grid-cols-1 gap-2.5">
          {RESTAURANT_CONCERNS.map((concern) => {
            const active = selectedConcerns.includes(concern.id);
            return (
              <button
                key={concern.id}
                type="button"
                aria-pressed={active}
                onClick={() => toggleConcern(concern.id)}
                className={`min-h-[50px] w-full px-4 py-3 rounded-2xl border text-start transition-all flex items-center justify-between gap-3 ${
                  active
                    ? 'bg-teal-50 border-teal-600 text-teal-950 font-bold'
                    : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                }`}
              >
                <span className="text-xs sm:text-sm leading-snug">
                  {concern.number}. {lang === 'ar' ? concern.label_ar : concern.label_en}
                </span>
                <span
                  className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 ${
                    active ? 'bg-teal-700 text-white' : 'bg-white border border-slate-300'
                  }`}
                >
                  {active && <Check className="w-4 h-4" aria-hidden="true" />}
                </span>
              </button>
            );
          })}
        </div>

        {/* Optional Restaurant & Dish inputs + Menu photo extractor */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-slate-100">
          <div>
            <label
              htmlFor="rest-name-input"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              {t.restRestaurantLabel}
            </label>
            <input
              id="rest-name-input"
              type="text"
              value={restaurantName}
              onChange={(e) => setRestaurantName(e.target.value)}
              placeholder={t.restRestaurantPlaceholder}
              className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 bg-slate-50/60 text-sm focus:bg-white focus:border-teal-700 focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="rest-dish-input"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              {t.restDishLabel}
            </label>
            <input
              id="rest-dish-input"
              type="text"
              value={dishName}
              onChange={(e) => setDishName(e.target.value)}
              placeholder={t.restDishPlaceholder}
              className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 bg-slate-50/60 text-sm font-jp focus:bg-white focus:border-teal-700 focus:outline-none"
            />
          </div>
        </div>

        {/* Optional: Photograph Menu to Extract Dish Names */}
        <div className="space-y-3">
          <input
            ref={menuPhotoRef}
            type="file"
            accept="image/*"
            onChange={handleExtractMenuPhoto}
            className="hidden"
            aria-label={t.restExtractMenuBtn}
          />
          <button
            type="button"
            disabled={extractingDishes}
            onClick={() => menuPhotoRef.current?.click()}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-amber-50 border border-amber-200 text-amber-950 text-xs sm:text-sm font-bold hover:bg-amber-100 transition-colors inline-flex items-center gap-2"
          >
            {extractingDishes ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                <span>{t.restExtractingDishes}</span>
              </>
            ) : (
              <>
                <Camera className="w-4 h-4" aria-hidden="true" />
                <span>{t.restExtractMenuBtn}</span>
              </>
            )}
          </button>

          {extractError && (
            <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-900 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{extractError}</span>
            </div>
          )}

          {extractedDishes.length > 0 && (
            <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 space-y-2.5">
              <div className="text-xs font-bold text-slate-700">{t.restPickExtractedDish}</div>
              <div className="flex flex-wrap gap-2">
                {extractedDishes.map((dish, idx) => (
                  <button
                    key={`${dish.name_ja}-${idx}`}
                    type="button"
                    onClick={() => setDishName(dish.name_ja || dish.name_en)}
                    className={`min-h-[40px] px-3 py-1.5 rounded-xl border text-xs font-bold transition-colors text-start ${
                      dishName === dish.name_ja
                        ? 'bg-teal-700 text-white border-teal-800'
                        : 'bg-white text-slate-900 border-slate-300 hover:border-teal-500'
                    }`}
                  >
                    <span className="font-jp">{dish.name_ja}</span>
                    {dish.name_en && (
                      <span className="opacity-75 font-sans"> · {dish.name_en}</span>
                    )}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        <button
          type="button"
          disabled={selectedConcerns.length === 0}
          onClick={handleOpenStaffCard}
          className="min-h-[54px] w-full px-6 py-3.5 rounded-2xl bg-slate-900 text-white text-base font-bold hover:bg-slate-800 disabled:opacity-45 transition-colors flex items-center justify-center gap-2.5 shadow-sm"
        >
          <MessageSquare className="w-5 h-5" aria-hidden="true" />
          <span>{t.restOpenCardBtn}</span>
        </button>
      </section>

      {/* Visit History */}
      <section className="rounded-3xl bg-white border border-slate-200 p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Clock className="w-5 h-5 text-slate-500" aria-hidden="true" />
            <h2 className="text-base font-bold text-slate-900">{t.restVisitHistoryTitle}</h2>
          </div>
          {visits.length > 0 && (
            <button
              type="button"
              onClick={() => {
                clearRestaurantVisits();
                setVisits([]);
              }}
              className="min-h-[36px] px-3 py-1 rounded-lg text-xs font-semibold text-slate-600 hover:text-rose-700 hover:bg-rose-50 inline-flex items-center gap-1.5"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{t.clearHistory}</span>
            </button>
          )}
        </div>

        {visits.length === 0 ? (
          <p className="text-xs sm:text-sm text-slate-500 text-center py-3">{t.restNoVisits}</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {visits.map((v) => {
              const badge =
                v.outcome === 'safe_all'
                  ? {
                      cls: 'bg-emerald-50 text-emerald-800 border-emerald-200',
                      label: lang === 'ar' ? 'خالي من المحرمات' : 'Staff OK',
                    }
                  : v.outcome === 'forbidden_found'
                  ? {
                      cls: 'bg-rose-50 text-rose-800 border-rose-200',
                      label: lang === 'ar' ? 'يحتوي محرماً' : 'Forbidden',
                    }
                  : {
                      cls: 'bg-amber-50 text-amber-900 border-amber-200',
                      label: lang === 'ar' ? 'غير مؤكد' : 'Not confirmed',
                    };

              return (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => {
                    setActiveVisit(v);
                    setScreen('summary');
                  }}
                  className="w-full py-3 px-2 flex items-center justify-between gap-3 hover:bg-slate-50 rounded-xl text-start transition-colors"
                >
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="text-sm font-bold text-slate-900 truncate">
                      {v.restaurantName}
                      {v.dishName ? ` · ${v.dishName}` : ''}
                    </div>
                    <div className="text-xs text-slate-500">
                      {new Date(v.visitedAt).toLocaleDateString(
                        lang === 'ar' ? 'ar-EG' : 'en-US',
                        { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }
                      )}
                    </div>
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded-lg border text-xs font-bold whitespace-nowrap ${badge.cls}`}
                  >
                    {badge.label}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
