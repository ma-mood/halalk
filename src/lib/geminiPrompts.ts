import { Type } from '@google/genai';
import type {
  BarcodeWebSearchResult,
  MenuScanResult,
  OnlineVerificationResult,
  OnlineVerificationSource,
  VisionExtractionResult,
} from '../types/halal.ts';

export const FLASH_MODEL = 'gemini-4-hydrogen';

export const LABEL_EXTRACTION_PROMPT = `You are a Japanese food label OCR and translation specialist.
You may receive 1 to 3 photos of the SAME Japanese food product (for example: front of pack, ingredient label 原材料名, and/or barcode). Combine information across ALL photos accurately.
Extract the product information and the FULL ingredient list (原材料名).
Rules:
1. NEVER decide or guess halal/haram status. Only extract, split, and translate accurately.
2. Split compound ingredients into separate array items, and expand/preserve parenthetical source notes inside brackets!
   For example: "乳化剤(大豆由来)" and "調味料(アミノ酸等)" MUST be separate entries keeping the bracket note intact.
3. Translate each ingredient accurately into English ("en") and Arabic ("ar") while keeping the exact Japanese text in "ja".
4. Also extract product_name_ja, product_name_en, manufacturer (製造者 or 販売者), allergens_ja (from アレルゲン/一部に...を含む), whether a halal certification logo is visible (halal_logo_detected, halal_logo_text; in halal_logo_text copy the certifying organization's name exactly as printed, e.g. 日本ムスリム協会 / Japan Muslim Association, if it is readable), and whether alcohol (酒精/アルコール/みりん/酒/洋酒) is mentioned (alcohol_mentioned).
5. If the images are too blurry, unreadable, or do not show food ingredients, return an empty ingredients array and confidence <= 0.2.`;

export const LABEL_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    product_name_ja: { type: Type.STRING },
    product_name_en: { type: Type.STRING },
    manufacturer: { type: Type.STRING },
    ingredients: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          ja: { type: Type.STRING },
          en: { type: Type.STRING },
          ar: { type: Type.STRING },
        },
        required: ['ja', 'en', 'ar'],
      },
    },
    allergens_ja: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
    halal_logo_detected: { type: Type.BOOLEAN },
    halal_logo_text: { type: Type.STRING },
    alcohol_mentioned: { type: Type.BOOLEAN },
    confidence: { type: Type.NUMBER },
  },
  required: [
    'product_name_ja',
    'product_name_en',
    'manufacturer',
    'ingredients',
    'allergens_ja',
    'halal_logo_detected',
    'halal_logo_text',
    'alcohol_mentioned',
    'confidence',
  ],
};

export function normalizeLabelExtractionResult(rawText: string): VisionExtractionResult {
  const parsed = JSON.parse((rawText || '{}').trim()) as Partial<VisionExtractionResult>;
  return {
    product_name_ja: parsed.product_name_ja || '',
    product_name_en: parsed.product_name_en || '',
    manufacturer: parsed.manufacturer || '',
    ingredients: Array.isArray(parsed.ingredients) ? parsed.ingredients : [],
    allergens_ja: Array.isArray(parsed.allergens_ja) ? parsed.allergens_ja : [],
    halal_logo_detected: Boolean(parsed.halal_logo_detected),
    halal_logo_text: parsed.halal_logo_text || '',
    alcohol_mentioned: Boolean(parsed.alcohol_mentioned),
    confidence: typeof parsed.confidence === 'number' ? parsed.confidence : 0,
  };
}

export const TRANSLATE_RESPONSE_SCHEMA = {
  type: Type.ARRAY,
  items: {
    type: Type.OBJECT,
    properties: {
      ja: { type: Type.STRING },
      en: { type: Type.STRING },
      ar: { type: Type.STRING },
    },
    required: ['ja', 'en', 'ar'],
  },
};

export function buildTranslatePrompt(items: string[]): string {
  return `Translate each Japanese food ingredient below into English ("en") and Arabic ("ar"), preserving the exact input string in "ja". Do NOT judge halal status.
Input list:
${JSON.stringify(items)}`;
}

export function buildVerifySourcePrompt(params: {
  productNameJa: string;
  manufacturer: string;
  suspiciousIngredients: string[];
}): { prompt: string; queriesUsed: string[] } {
  const product = params.productNameJa.trim() || '食品';
  const maker = params.manufacturer.trim();
  const suspiciousList = params.suspiciousIngredients.join('、');

  const query1 = `${product} ${maker} 原材料 動物由来 豚 牛`.trim();
  const query2 = maker
    ? `${maker} お客様相談室 動物由来原料`
    : `${product} 原材料 動物由来 植物由来 問い合わせ`;

  const prompt = `You are a bilingual Japanese/English/Arabic food ingredient researcher.
Search the web in JAPANESE using queries like:
1) "${query1}"
2) "${query2}"

Focus on the official manufacturer website, FAQ (お客様相談室 / よくあるご質問), or allergen disclosures for:
- Product: ${product}
- Manufacturer: ${maker || 'Unknown'}
- Suspicious ingredients to clarify: ${suspiciousList}

Determine whether the manufacturer publicly discloses if these suspicious ingredients (such as emulsifiers 乳化剤, shortening ショートニング, flavorings, amino acids, etc.) are plant-derived (植物由来), animal-derived (動物由来 / 豚 / 牛), mixed, or not publicly disclosed.

Respond ONLY with a valid JSON object (no markdown fences) with these exact keys:
{
  "summary_ar": "ملخص واضح ومختصر بالعربية عما ورد في مصادر الشركة الرسمية",
  "summary_en": "Clear concise English summary of what the official manufacturer sources state",
  "origin_assessment": "plant" | "animal" | "mixed" | "unclear",
  "confidence": "high" | "medium" | "low"
}`;

  return { prompt, queriesUsed: [query1, query2] };
}

export function extractGroundingSources(
  candidates:
    | Array<{
        groundingMetadata?: {
          groundingChunks?: Array<{ web?: { uri?: string; title?: string } }>;
        };
      }>
    | undefined
): OnlineVerificationSource[] {
  const chunks = candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
  const sources: OnlineVerificationSource[] = [];
  const seenUrls = new Set<string>();

  for (const chunk of chunks) {
    const web = chunk.web;
    if (web?.uri && !seenUrls.has(web.uri)) {
      seenUrls.add(web.uri);
      sources.push({
        title: web.title || web.uri,
        uri: web.uri,
      });
    }
  }
  return sources;
}

export function normalizeVerifySourceResponse(
  rawText: string,
  sources: OnlineVerificationSource[],
  queriesUsed: string[]
): OnlineVerificationResult {
  let parsed: Partial<OnlineVerificationResult> = {};
  try {
    const jsonMatch = rawText.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      parsed = JSON.parse(jsonMatch[0]) as Partial<OnlineVerificationResult>;
    }
  } catch {
    // Fallback below
  }

  return {
    summary_ar:
      parsed.summary_ar ||
      (rawText
        ? `ملخص البحث: ${rawText.slice(0, 320)}`
        : 'لم يتم العثور على تصريح رسمي واضح من الشركة عبر البحث. يُرجى التواصل مع خدمة عملاء الشركة.'),
    summary_en:
      parsed.summary_en ||
      (rawText
        ? rawText.slice(0, 320)
        : 'No explicit official disclosure was found online. Please contact the manufacturer directly.'),
    origin_assessment:
      parsed.origin_assessment === 'plant' ||
      parsed.origin_assessment === 'animal' ||
      parsed.origin_assessment === 'mixed'
        ? parsed.origin_assessment
        : 'unclear',
    confidence:
      parsed.confidence === 'high' || parsed.confidence === 'medium'
        ? parsed.confidence
        : 'low',
    sources,
    queries_used: queriesUsed,
  };
}

export const MENU_SCAN_PROMPT = `You are a Japanese restaurant menu translator and halal dietary risk analyzer.
Inspect this photo of a Japanese restaurant menu or sign. Extract each dish or menu item and:
1. Provide exact Japanese name ("name_ja"), accurate English translation ("name_en"), accurate Arabic translation ("name_ar"), and any Japanese ingredients/description visible ("description_ja").
2. Flag whether the dish likely contains:
   - Pork (contains_pork: 豚肉, とんかつ, チャーシュー, 豚骨, ベーコン, ハム, ソーセージ, 角煮, 生姜焼き, etc.)
   - Alcohol (contains_alcohol: 酒, 清酒, みりん, 料理酒, ワイン, ビール, ハイボール, 酎ハイ, 洋酒, ブランデー, teriyaki/nikujaga/oden broths that commonly use sake/mirin)
   - Lard (contains_lard: ラード, 豚脂, fried dishes like tonkotsu ramen, gyoza, karaage/tempura/katsu when lard is typical)
3. Set "flagged_terms_ja" to the specific Japanese words on the menu or culinary components that triggered the flag (e.g. ["豚骨", "チャーシュー", "ラード"] or ["みりん", "料理酒"]).
4. Set "risk":
   - "haram_likely" if pork, pork broth, bacon/ham/chashu, or alcoholic drinks are explicitly present or standard.
   - "caution_alcohol_lard" if cooking alcohol (sake/mirin), unspecified dashi/soup, or possible lard/meat broth may be used.
   - "likely_safe" if the item appears vegetarian, plain rice, sashimi/grilled fish without mirin glaze, green tea, etc. (still note staff verification in note_ar/note_en).
5. Provide brief helpful explanations in "note_ar" and "note_en".
6. If the image is unreadable or not a menu, return dishes: [] and confidence <= 0.2.`;

export const MENU_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    menu_title: { type: Type.STRING },
    dishes: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          name_ja: { type: Type.STRING },
          name_en: { type: Type.STRING },
          name_ar: { type: Type.STRING },
          description_ja: { type: Type.STRING },
          risk: {
            type: Type.STRING,
            enum: ['haram_likely', 'caution_alcohol_lard', 'likely_safe'],
          },
          contains_pork: { type: Type.BOOLEAN },
          contains_alcohol: { type: Type.BOOLEAN },
          contains_lard: { type: Type.BOOLEAN },
          flagged_terms_ja: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          note_ar: { type: Type.STRING },
          note_en: { type: Type.STRING },
        },
        required: [
          'name_ja',
          'name_en',
          'name_ar',
          'description_ja',
          'risk',
          'contains_pork',
          'contains_alcohol',
          'contains_lard',
          'flagged_terms_ja',
          'note_ar',
          'note_en',
        ],
      },
    },
    confidence: { type: Type.NUMBER },
  },
  required: ['menu_title', 'dishes', 'confidence'],
};

export function normalizeMenuScanResult(rawText: string): MenuScanResult {
  const parsed = JSON.parse((rawText || '{}').trim()) as Partial<MenuScanResult>;
  return {
    menu_title: parsed.menu_title || '',
    dishes: Array.isArray(parsed.dishes) ? parsed.dishes : [],
    confidence: typeof parsed.confidence === 'number' ? parsed.confidence : 0,
  };
}

export function buildBarcodeWebPrompt(params: {
  barcode: string;
  productNameHint?: string;
}): { prompt: string; cleanBarcode: string; hint: string } {
  const cleanBarcode = params.barcode.replace(/\s+/g, '').trim();
  const hint = (params.productNameHint || '').trim();

  const prompt = `You are a Japanese food product researcher.
Search the web for this barcode (JAN / EAN-13): "${cleanBarcode}"${hint ? ` and product name hint "${hint}"` : ''}.
Use queries such as:
- "${cleanBarcode} 原材料名"
- "${cleanBarcode} JANコード"
${hint ? `- "${hint} 原材料名"` : ''}

Extract the official or retailer-listed product name, manufacturer, and the FULL Japanese ingredient list (原材料名) if found online.
Rules:
1. NEVER decide or judge halal/haram status.
2. Only return ingredients_ja if you actually found an ingredient list for this product online; otherwise set found: false and ingredients_ja: [].
3. Split compound ingredients into separate Japanese strings keeping parenthetical origin notes, e.g. "乳化剤(大豆由来)".

Respond ONLY with valid JSON (no markdown fences):
{
  "found": true | false,
  "product_name_ja": "",
  "product_name_en": "",
  "manufacturer": "",
  "ingredients_ja": ["..."],
  "summary_ar": "ملخص مختصر بالعربية عن المنتج والمصدر الذي وُجدت فيه المكونات",
  "summary_en": "Brief English summary of the product and source where ingredients were found"
}`;

  return { prompt, cleanBarcode, hint };
}

export function normalizeBarcodeWebResponse(
  rawText: string,
  sources: OnlineVerificationSource[],
  hint: string
): BarcodeWebSearchResult {
  let parsed: Partial<BarcodeWebSearchResult> = {};
  try {
    const jsonMatch = rawText.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      parsed = JSON.parse(jsonMatch[0]) as Partial<BarcodeWebSearchResult>;
    }
  } catch {
    // Fallback below
  }

  const ingredientsJa = Array.isArray(parsed.ingredients_ja)
    ? parsed.ingredients_ja.filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
    : [];

  return {
    found: Boolean(parsed.found) && ingredientsJa.length > 0,
    product_name_ja: typeof parsed.product_name_ja === 'string' ? parsed.product_name_ja : hint,
    product_name_en: typeof parsed.product_name_en === 'string' ? parsed.product_name_en : '',
    manufacturer: typeof parsed.manufacturer === 'string' ? parsed.manufacturer : '',
    ingredients_ja: ingredientsJa,
    summary_ar:
      typeof parsed.summary_ar === 'string' && parsed.summary_ar
        ? parsed.summary_ar
        : ingredientsJa.length > 0
        ? 'تم العثور على قائمة مكونات محتملة لهذا الباركود عبر البحث. يرجى مراجعتها وتأكيدها قبل الحفظ.'
        : 'لم يتم العثور على قائمة مكونات موثوقة لهذا الباركود عبر البحث. يُنصح بتصوير الملصق مباشرة.',
    summary_en:
      typeof parsed.summary_en === 'string' && parsed.summary_en
        ? parsed.summary_en
        : ingredientsJa.length > 0
        ? 'Possible ingredient list found via web search. Please verify and confirm before saving.'
        : 'Could not find a reliable ingredient list for this barcode online. Photographing the label is recommended.',
    sources,
  };
}

export type GeminiClassifiedCode =
  | 'API_KEY_MISSING'
  | 'INVALID_KEY'
  | 'QUOTA_EXCEEDED'
  | 'RATE_LIMIT'
  | 'NETWORK_ERROR'
  | 'UPSTREAM_ERROR';

export interface ClassifiedGeminiError {
  code: GeminiClassifiedCode;
  statusCode: number;
  message: string;
}

function redactKeys(text: string): string {
  return text
    .replace(/AIza[0-9A-Za-z_-]{16,}/g, '[REDACTED_KEY]')
    .replace(/([?&]key=)[^&\s"']+/gi, '$1[REDACTED]');
}

export function classifyGeminiError(error: unknown): ClassifiedGeminiError {
  const rawMsg = error instanceof Error ? error.message : String(error ?? '');
  const msg = redactKeys(rawMsg);
  const lower = msg.toLowerCase();

  if (msg.includes('GEMINI_API_KEY_MISSING')) {
    return {
      code: 'API_KEY_MISSING',
      statusCode: 503,
      message: 'Server Gemini API key is not configured.',
    };
  }

  if (
    msg.includes('API_KEY_INVALID') ||
    lower.includes('api key not valid') ||
    lower.includes('invalid api key') ||
    msg.includes('PERMISSION_DENIED') ||
    msg.includes('403') ||
    (msg.includes('400') && lower.includes('key'))
  ) {
    return {
      code: 'INVALID_KEY',
      statusCode: 400,
      message: 'The Gemini API key appears invalid or lacks permission.',
    };
  }

  if (msg.includes('RESOURCE_EXHAUSTED') || lower.includes('quota')) {
    return {
      code: 'QUOTA_EXCEEDED',
      statusCode: 429,
      message: 'Gemini API quota exceeded for this key.',
    };
  }

  if (msg.includes('429') || lower.includes('rate limit') || lower.includes('too many requests')) {
    return {
      code: 'RATE_LIMIT',
      statusCode: 429,
      message: 'Gemini API rate limit reached. Please wait a moment and try again.',
    };
  }

  if (
    lower.includes('failed to fetch') ||
    lower.includes('networkerror') ||
    lower.includes('network error') ||
    lower.includes('enotfound') ||
    lower.includes('econnrefused') ||
    lower.includes('etimedout') ||
    lower.includes('offline')
  ) {
    return {
      code: 'NETWORK_ERROR',
      statusCode: 503,
      message: 'Network error while contacting Gemini API.',
    };
  }

  return {
    code: 'UPSTREAM_ERROR',
    statusCode: 500,
    message: msg || 'Gemini request failed.',
  };
}
