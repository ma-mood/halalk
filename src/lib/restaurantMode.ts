import type {
  RestaurantConcernId,
  RestaurantSummaryOutcome,
  RestaurantVisitRecord,
  StaffAnswer,
} from '../types/halal';

export interface ConcernDefinition {
  id: RestaurantConcernId;
  number: number;
  optional?: boolean;
  label_ar: string;
  label_en: string;
  short_ar: string;
  short_en: string;
  japanese: string;
  englishTranslation: string;
  emoji: string;
  keywordJa: string;
  subKeywordJa?: string;
  tinyEn: string;
  isMeatQuestion?: boolean;
}

export const RESTAURANT_CONCERNS: ConcernDefinition[] = [
  {
    id: 'pork',
    number: 1,
    label_ar: 'لحم الخنزير ومشتقاته (تونكوتسو، مستخلص الخنزير، بيكون، هام، سجق)',
    label_en: 'Pork and pork-derived (tonkotsu, pork extract, bacon, ham, sausage)',
    short_ar: 'الخنزير ومشتقاته',
    short_en: 'Pork & pork-derived',
    japanese: '豚肉、および豚由来のもの（豚骨スープ、豚エキス、ベーコン、ハム、ソーセージなど）',
    englishTranslation: 'Pork and pork-derived ingredients (tonkotsu broth, pork extract, bacon, ham, sausage, etc.)',
    emoji: '🐖',
    keywordJa: '豚',
    subKeywordJa: '(ポーク・豚骨・ベーコン・ハム)',
    tinyEn: 'Pork / Tonkotsu / Bacon / Ham',
  },
  {
    id: 'lard',
    number: 2,
    label_ar: 'شحم الخنزير (لارد / ラード)',
    label_en: 'Lard (pork fat)',
    short_ar: 'شحم الخنزير (لارد)',
    short_en: 'Lard (pork fat)',
    japanese: 'ラード（豚の脂）',
    englishTranslation: 'Lard (pork fat)',
    emoji: '🧈',
    keywordJa: 'ラード',
    tinyEn: 'Lard (pork fat)',
  },
  {
    id: 'alcohol',
    number: 3,
    label_ar: 'الكحول (ساكي، ساكي الطهي، ميرين، نبيذ، بيرة — يشمل التوابل)',
    label_en: 'Alcohol (sake, cooking sake, mirin, wine, beer; includes alcohol used in seasonings)',
    short_ar: 'الكحول (ساكي / ميرين)',
    short_en: 'Alcohol (sake / mirin)',
    japanese: 'アルコール（日本酒、料理酒、みりん、ワイン、ビールなど。調味料に含まれるものも含みます）',
    englishTranslation: 'Alcohol (sake, cooking sake, mirin, wine, beer, etc., including alcohol in seasonings)',
    emoji: '🍶',
    keywordJa: 'お酒・みりん',
    tinyEn: 'Alcohol / Sake / Mirin',
  },
  {
    id: 'gelatin',
    number: 4,
    label_ar: 'الجيلاتين (ゼラチン)',
    label_en: 'Gelatin',
    short_ar: 'الجيلاتين',
    short_en: 'Gelatin',
    japanese: 'ゼラチン',
    englishTranslation: 'Gelatin',
    emoji: '🍮',
    keywordJa: 'ゼラチン',
    tinyEn: 'Gelatin',
  },
  {
    id: 'animal_stock',
    number: 5,
    label_ar: 'مرق حيواني / بويون / كونسوميه / مستخلص لحم',
    label_en: 'Animal-derived stock / bouillon / consomme / meat extract',
    short_ar: 'مرق / مستخلص حيواني',
    short_en: 'Animal stock / meat extract',
    japanese: '動物由来のだし・ブイヨン・コンソメ・肉エキス',
    englishTranslation: 'Animal-derived dashi stock, bouillon, consomme, or meat extract',
    emoji: '🍲',
    keywordJa: '肉・骨のだし/エキス',
    tinyEn: 'Meat & bone stock / extract',
  },
  {
    id: 'cross_contact',
    number: 6,
    label_ar: 'التلوث المتبادل (نفس الزيت أو الشواية أو الأدوات المستخدمة للخنزير أو الكحول)',
    label_en: 'Cross-contact (same oil, grill or utensils used for pork or alcohol)',
    short_ar: 'نفس الزيت أو الشواية',
    short_en: 'Same oil / grill / utensils',
    japanese: '豚肉やアルコールを調理した同じ油・鉄板・調理器具の使用',
    englishTranslation: 'Use of the same cooking oil, grill, or utensils used for pork or alcohol',
    emoji: '🍳',
    keywordJa: '同じ油・鉄板',
    tinyEn: 'Same oil / grill',
  },
  {
    id: 'halal_meat',
    number: 7,
    optional: true,
    isMeatQuestion: true,
    label_ar: 'اختياري: هل اللحم حاصل على شهادة حلال؟',
    label_en: 'Optional: Is the meat halal-certified?',
    short_ar: 'هل اللحم حلال؟',
    short_en: 'Halal-certified meat?',
    japanese: 'お肉はハラール認証（イスラム法に沿った処理）のものですか？',
    englishTranslation: 'Is the meat halal-certified (prepared according to Islamic law)?',
    emoji: '☪',
    keywordJa: 'お肉はハラール？',
    tinyEn: 'Is the meat halal?',
  },
];

export const STAFF_CARD_JAPANESE = {
  headline: '私はムスリムです。食べられません ↓',
  headlineEn: 'I am Muslim. I cannot eat these:',
  detailedBtn: '詳しい説明',
  detailedBtnEn: 'Detailed explanation',
  detailedClose: '閉じる',
  detailedCloseEn: 'Close',
  dishPrefix: '料理名：',
  bottomPlease: '🙏 お願いします',
  bottomPleaseEn: 'Thank you for checking',
  answerAllSafe: 'どれも使っていません ✅',
  answerAllSafeEn: 'None of these are used',
  answerSomeUsed: '使っているものがあります ⚠️',
  answerSomeUsedEn: 'Some of these are used',
  answerCheckLater: '確認します',
  answerCheckLaterEn: 'I will check',
  answerDone: '完了',
  answerDoneEn: 'Done',
  answerBackToChoices: '戻る',
  pickingPrompt: '使っているものをタップ →「完了」',
  pickingPromptEn: 'Tap items that ARE used, then tap Done',
  meatQuestion: 'お肉はハラール？ ☪',
  meatQuestionEn: 'Is the meat halal?',
  title: 'ご協力のお願い',
  titleEn: 'Request for Your Kind Assistance',
  intro:
    '私はイスラム教徒（ムスリム）です。宗教上の理由で、下記のものは食べることができません。この料理（お店）で使われていないか、教えていただけますか？',
  introEn:
    'I am Muslim. For religious reasons, I cannot eat the items below. Could you please let me know whether they are used in this dish (or restaurant)?',
  closing: 'お手数をおかけしますが、よろしくお願いいたします。',
  closingEn: 'Thank you very much for your help and understanding.',
  buttonsStandard: {
    safe: '使っていません',
    safeEn: 'Not used',
    forbidden: '使っています',
    forbiddenEn: 'Used',
    uncertain: '確認が必要です',
    uncertainEn: 'Needs checking',
  },
  buttonsMeat: {
    safe: 'ハラール',
    safeEn: 'Halal',
    forbidden: '違う',
    forbiddenEn: 'Not halal',
    uncertain: '不明',
    uncertainEn: 'Unknown',
  },
} as const;

export type StaffCardSubmissionMode =
  | 'all_safe'
  | 'picked_forbidden'
  | 'check_later'
  | 'meat_only';

export function buildStaffCardAnswers(params: {
  selectedConcerns: RestaurantConcernId[];
  mode: StaffCardSubmissionMode;
  pickedForbidden?: RestaurantConcernId[];
  meatAnswer?: StaffAnswer;
}): Partial<Record<RestaurantConcernId, StaffAnswer>> {
  const { selectedConcerns, mode, pickedForbidden = [], meatAnswer = 'unanswered' } = params;
  const result: Partial<Record<RestaurantConcernId, StaffAnswer>> = {};
  const pickedSet = new Set(pickedForbidden);
  const nonMeatIds = selectedConcerns.filter((id) => id !== 'halal_meat');

  if (mode === 'all_safe') {
    for (const id of nonMeatIds) {
      result[id] = 'safe';
    }
  } else if (mode === 'check_later') {
    for (const id of nonMeatIds) {
      result[id] = 'uncertain';
    }
  } else if (mode === 'picked_forbidden') {
    const hasAnyPicked = nonMeatIds.some((id) => pickedSet.has(id));
    for (const id of nonMeatIds) {
      if (pickedSet.has(id)) {
        result[id] = 'forbidden';
      } else {
        result[id] = hasAnyPicked ? 'safe' : 'unanswered';
      }
    }
  }

  if (selectedConcerns.includes('halal_meat')) {
    result.halal_meat = meatAnswer;
  }

  return result;
}

export function evaluateRestaurantAnswers(
  selectedConcerns: RestaurantConcernId[],
  answers: Partial<Record<RestaurantConcernId, StaffAnswer>>
): {
  outcome: RestaurantSummaryOutcome;
  forbiddenConcerns: RestaurantConcernId[];
  uncertainConcerns: RestaurantConcernId[];
  safeConcerns: RestaurantConcernId[];
} {
  const forbiddenConcerns: RestaurantConcernId[] = [];
  const uncertainConcerns: RestaurantConcernId[] = [];
  const safeConcerns: RestaurantConcernId[] = [];

  for (const id of selectedConcerns) {
    const ans = answers[id] ?? 'unanswered';
    if (ans === 'forbidden') {
      forbiddenConcerns.push(id);
    } else if (ans === 'safe') {
      safeConcerns.push(id);
    } else {
      uncertainConcerns.push(id);
    }
  }

  let outcome: RestaurantSummaryOutcome;
  if (forbiddenConcerns.length > 0) {
    outcome = 'forbidden_found';
  } else if (selectedConcerns.length > 0 && uncertainConcerns.length === 0) {
    outcome = 'safe_all';
  } else {
    outcome = 'not_confirmed';
  }

  return {
    outcome,
    forbiddenConcerns,
    uncertainConcerns,
    safeConcerns,
  };
}

const VISIT_HISTORY_KEY = 'halalk_restaurant_visits_v1';

export function getRestaurantVisits(): RestaurantVisitRecord[] {
  try {
    const raw = localStorage.getItem(VISIT_HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as RestaurantVisitRecord[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveRestaurantVisit(visit: RestaurantVisitRecord): RestaurantVisitRecord[] {
  const current = getRestaurantVisits();
  const updated = [visit, ...current].slice(0, 40);
  try {
    localStorage.setItem(VISIT_HISTORY_KEY, JSON.stringify(updated));
  } catch {
    // Ignore quota error
  }
  return updated;
}

export function clearRestaurantVisits(): void {
  try {
    localStorage.removeItem(VISIT_HISTORY_KEY);
  } catch {
    // Ignore
  }
}
