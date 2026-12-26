import rulesSeed from '../data/rules.json';
import type {
  CacheStatus,
  EvaluatedIngredient,
  ExtractedIngredientInput,
  JudgmentResult,
  RuleEntry,
  RuleStatus,
  VerdictType,
} from '../types/halal';

export const RULES_TABLE: RuleEntry[] = rulesSeed as RuleEntry[];

const SEVERITY_RANK: Record<RuleStatus, number> = {
  haram: 4,
  suspicious_high: 3,
  suspicious_low: 2,
  halal: 1,
};

/**
 * Compound false-positive & staple exceptions masked longest-first so shorter
 * haram/suspicious terms (e.g. 酒 inside 酒石酸, ソーセージ inside 魚肉ソーセージ,
 * アルコール inside ノンアルコール, ビール/ワイン inside ノンアルコールビール/ワイン,
 * みりん inside みりん風調味料) do not misfire.
 */
interface CompoundOverride {
  term: string;
  level: RuleStatus;
  en: string;
  ar: string;
  reason_ar: string;
  reason_en: string;
}

const COMPOUND_OVERRIDES: CompoundOverride[] = [
  {
    term: 'レシチン(大豆)',
    level: 'halal',
    en: 'Soy lecithin',
    ar: 'ليسيثين الصويا',
    reason_ar: 'مستحلب نباتي صريح مستخلص من فول الصويا.',
    reason_en: 'Soy lecithin is explicitly plant-based.',
  },
  {
    term: 'レシチン(大豆由来)',
    level: 'halal',
    en: 'Soy lecithin',
    ar: 'ليسيثين الصويا',
    reason_ar: 'مستحلب نباتي صريح مستخلص من فول الصويا.',
    reason_en: 'Soy lecithin is explicitly plant-based.',
  },
  {
    term: '乳化剤(大豆由来)',
    level: 'halal',
    en: 'Emulsifier (Soy-derived)',
    ar: 'مستحلب (مشتق من الصويا)',
    reason_ar: 'مستحلب نباتي صريح مشتق من فول الصويا.',
    reason_en: 'Emulsifier explicitly derived from soybeans.',
  },
  {
    term: 'ノンアルコールビール',
    level: 'suspicious_low',
    en: 'Non-alcoholic beer',
    ar: 'بيرة خالية من الكحول',
    reason_ar: 'مشروب خالٍ من الكحول وقد يحتوي أثراً ضئيلاً جداً — يُنصح بالتحقق.',
    reason_en: 'Non-alcoholic beer-taste drink; may contain trace alcohol, verify.',
  },
  {
    term: 'ノンアルコールワイン',
    level: 'suspicious_low',
    en: 'Non-alcoholic wine',
    ar: 'نبيذ خالٍ من الكحول',
    reason_ar: 'مشروب منزوع الكحول وقد يحتوي أثراً ضئيلاً جداً — يُنصح بالتحقق.',
    reason_en: 'Non-alcoholic wine; may contain trace alcohol, verify.',
  },
];

/**
 * Neutral Japanese words/phrases masked out before rule scanning so substrings
 * inside them never falsely trigger a rule (e.g. だし inside ただし/但し,
 * ホルモン inside ホルモンバランス, 内臓 inside 内臓脂肪).
 */
const NEUTRAL_TERMS: string[] = [
  'ブラックペッパー',
  'ブラックココア',
  'ブラック',
  '内臓脂肪',
  'ホルモンバランス',
  'ただし',
  '但し',
];

/**
 * Neutral origin/qualifier phrases ignored during unmatched coverage calculation.
 */
const COVERAGE_COUNTRY_CODES = ['USA', 'US', 'EU'];

const COVERAGE_NEUTRAL_WORDS = [
  '国内製造',
  '国内産',
  '外国製造',
  '外国産',
  'オーストラリア産',
  'ニュージーランド産',
  'インドネシア産',
  'アルゼンチン産',
  'フィリピン産',
  'マレーシア産',
  'デンマーク産',
  'ウクライナ産',
  'スウェーデン産',
  'ノルウェー産',
  'ポーランド産',
  'アメリカ産',
  'フランス産',
  'イタリア産',
  'イギリス産',
  'オランダ産',
  'ベルギー産',
  'ベトナム産',
  'ブラジル産',
  'メキシコ産',
  'スペイン産',
  'ドイツ産',
  'カナダ産',
  'スイス産',
  'ロシア産',
  'トルコ産',
  'インド産',
  '米国産',
  '豪州産',
  '日本産',
  '中国産',
  '韓国産',
  '台湾産',
  'タイ産',
  'チリ産',
  'オーストラリア',
  'ニュージーランド',
  'インドネシア',
  'アルゼンチン',
  'フィリピン',
  'マレーシア',
  'デンマーク',
  'ウクライナ',
  'スウェーデン',
  'ノルウェー',
  'ポーランド',
  'アメリカ',
  'フランス',
  'イタリア',
  'イギリス',
  'オランダ',
  'ベルギー',
  'ベトナム',
  'ブラジル',
  'メキシコ',
  'スペイン',
  'ドイツ',
  'カナダ',
  'スイス',
  'ロシア',
  'トルコ',
  'インド',
  '米国',
  '豪州',
  '日本',
  '中国',
  '韓国',
  '台湾',
  'タイ',
  'チリ',
  '英国',
  '国産',
  '由来',
  '使用',
  '入り',
  '等',
  '産',
].sort((a, b) => b.length - a.length);

/**
 * Normalize every input using Unicode NFKC (converting full-width （豚由来） to (豚由来),
 * full-width ASCII, half-width katakana, etc.), strip all whitespace, and uppercase ASCII.
 */
export function normalizeForMatching(input: string): string {
  return input.normalize('NFKC').replace(/\s+/g, '').toUpperCase();
}

/**
 * Normalize text for rule matching while preserving whitespace boundaries between
 * Latin alphanumeric words (so "Contains EPA" retains word boundaries) and compacting
 * hyphenated E-numbers such as "E-471" -> "E471".
 */
function normalizeMatchTarget(input: string): string {
  return input
    .normalize('NFKC')
    .toUpperCase()
    .replace(/E-(\d+)/g, 'E$1')
    .replace(/(?<![A-Z0-9])\s+|\s+(?![A-Z0-9])/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Normalize text for UI search comparisons (NFKC + collapse whitespace + lowercase).
 */
export function normalizeText(input: string): string {
  return input.normalize('NFKC').replace(/\s+/g, ' ').trim().toLowerCase();
}

function isAsciiAlnum(ch: string | undefined): boolean {
  return Boolean(ch && /^[A-Z0-9]$/.test(ch));
}

/**
 * Finds `needle` inside `haystack` enforcing whole-token boundaries (?<![A-Z0-9]) and (?![A-Z0-9])
 * whenever the leading or trailing character of `needle` is ASCII alphanumeric.
 */
function findTermMatchIndex(haystack: string, needle: string, startFrom = 0): number {
  if (!needle) return -1;
  const checkLeft = isAsciiAlnum(needle[0]);
  const checkRight = isAsciiAlnum(needle[needle.length - 1]);

  let pos = startFrom;
  while (pos <= haystack.length - needle.length) {
    const idx = haystack.indexOf(needle, pos);
    if (idx === -1) return -1;

    const leftOk = !checkLeft || idx === 0 || !isAsciiAlnum(haystack[idx - 1]);
    const rightPos = idx + needle.length;
    const rightOk = !checkRight || rightPos >= haystack.length || !isAsciiAlnum(haystack[rightPos]);

    if (leftOk && rightOk) {
      return idx;
    }
    pos = idx + 1;
  }
  return -1;
}

/**
 * Text copied from a label photo keeps the label's line wraps, which can cut a word in two
 * (ゼラ / チン). When the text has its own separators, a line break is a wrap and is joined;
 * otherwise each line is one ingredient.
 */
function joinWrappedLines(text: string): string {
  const lines = text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  if (!/[、,]/.test(text)) return lines.join('、');
  return lines.reduce((joined, line) =>
    /[a-z]$/i.test(joined) && /^[a-z]/i.test(line) ? `${joined} ${line}` : joined + line
  );
}

/**
 * Split raw Japanese ingredient label text (原材料名) into individual entries,
 * preserving parenthetical notes such as 乳化剤(大豆由来) or 調味料(アミノ酸等).
 */
export function parseJapaneseIngredientsText(rawText: string): string[] {
  if (!rawText || !rawText.trim()) return [];

  let cleaned = rawText
    .normalize('NFKC')
    .replace(/^原材料名\s*[:：]?\s*/i, '')
    .replace(/^原材料\s*[:：]?\s*/i, '')
    .trim();
  cleaned = joinWrappedLines(cleaned);

  cleaned = cleaned.replace(/[。]+$/g, '').trim();

  const result: string[] = [];
  let current = '';
  let depthParen = 0;
  let depthBracket = 0;

  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i];
    if (ch === '(') {
      depthParen++;
      current += ch;
    } else if (ch === ')') {
      depthParen = Math.max(0, depthParen - 1);
      current += ch;
    } else if (ch === '[' || ch === '【' || ch === '<' || ch === '〈') {
      depthBracket++;
      current += ch;
    } else if (ch === ']' || ch === '】' || ch === '>' || ch === '〉') {
      depthBracket = Math.max(0, depthBracket - 1);
      current += ch;
    } else if (
      depthParen === 0 &&
      depthBracket === 0 &&
      (ch === '、' || ch === ',' || ch === '/')
    ) {
      const token = current.trim();
      if (token) result.push(token);
      current = '';
    } else {
      current += ch;
    }
  }

  const last = current.trim();
  if (last) result.push(last);

  return result.filter((item) => item.replace(/[・\s.。]/g, '').length > 0);
}

/**
 * Returns true if a token represents an allergen/notice block such as
 * "(一部に小麦・乳成分・豚肉・ゼラチンを含む)", "一部に小麦・豚肉・ゼラチンを含む", or "〈小麦・大豆を含む〉".
 */
export function isAllergenNoticeToken(raw: string): boolean {
  const norm = raw.normalize('NFKC').trim();
  if (!norm) return false;
  if (/^[(\[【<〈]?\s*(?:原材料の)?一部に.*$/.test(norm)) return true;
  if (/^[(\[【<〈]?\s*(?:本品に含まれる)?アレルギー物質\s*[:：]?.*$/.test(norm)) return true;
  if (/^[(\[【<〈]?\s*アレルゲン\s*[:：]?.*$/.test(norm)) return true;
  if (/^[(\[【<〈][^()\[\]【】<>〈〉]+を含む[)\]】>〉]$/.test(norm)) return true;
  if (/^[^()\[\]【】<>〈〉]+を含む$/.test(norm)) return true;
  return false;
}

/**
 * Parses an allergen/notice string like "(一部に小麦・乳成分・豚肉・ゼラチンを含む)"
 * or "〈小麦・豚肉を含む〉" into individual items split by ・ / 、 / ,.
 */
export function parseAllergenNoticeText(raw: string): string[] {
  let s = raw.normalize('NFKC').trim();
  if (!s) return [];

  // Strip outer wrapping brackets repeatedly if whole string is wrapped
  for (let i = 0; i < 3; i++) {
    const wrapped = s.match(/^[(\[【<〈](.*)[)\]】>〉]$/);
    if (wrapped) {
      s = wrapped[1].trim();
    } else {
      break;
    }
  }

  s = s
    .replace(/^(?:原材料の)?一部に\s*/i, '')
    .replace(/^(?:本品に含まれる)?アレルギー物質\s*[:：]?\s*/i, '')
    .replace(/^アレルゲン\s*[:：]?\s*/i, '')
    .replace(/(?:を含みます|が含まれています|を含む)\s*$/i, '')
    .replace(/等\s*$/i, '')
    .trim();

  if (!s) return [];

  return s
    .split(/[・、,\/／\n]+/)
    .map((part) => part.trim())
    .filter((part) => part.replace(/[・\s.。()[\]【】<>〈〉]/g, '').length > 0);
}

export type ScanTerm =
  | {
      kind: 'neutral';
      normalizedTerm: string;
    }
  | {
      kind: 'override';
      normalizedTerm: string;
      override: CompoundOverride;
    }
  | {
      kind: 'rule';
      normalizedTerm: string;
      rule: RuleEntry;
    };

const KIND_PRIORITY: Record<ScanTerm['kind'], number> = {
  neutral: 3,
  override: 2,
  rule: 1,
};

const SORTED_TERMS_CACHE = new WeakMap<RuleEntry[], ScanTerm[]>();

export function buildSortedTerms(rules: RuleEntry[]): ScanTerm[] {
  const cached = SORTED_TERMS_CACHE.get(rules);
  if (cached) return cached;

  const terms: ScanTerm[] = [];

  for (const neutral of NEUTRAL_TERMS) {
    const normalizedTerm = normalizeMatchTarget(neutral);
    if (normalizedTerm.length > 0) {
      terms.push({ kind: 'neutral', normalizedTerm });
    }
  }

  for (const ov of COMPOUND_OVERRIDES) {
    const normalizedTerm = normalizeMatchTarget(ov.term);
    if (normalizedTerm.length > 0) {
      terms.push({ kind: 'override', normalizedTerm, override: ov });
    }
  }

  const seenTerms = new Set(terms.map((t) => t.normalizedTerm));

  for (const rule of rules) {
    const rawTerms = [rule.ja, ...(rule.aliases ?? [])];
    for (const raw of rawTerms) {
      const normalizedTerm = normalizeMatchTarget(raw);
      if (normalizedTerm.length > 0 && !seenTerms.has(normalizedTerm)) {
        terms.push({ kind: 'rule', normalizedTerm, rule });
      }
    }
  }

  // Sort longest first; break ties by neutral > override > rule
  terms.sort((a, b) => {
    const lenDiff = b.normalizedTerm.length - a.normalizedTerm.length;
    if (lenDiff !== 0) return lenDiff;
    return KIND_PRIORITY[b.kind] - KIND_PRIORITY[a.kind];
  });

  SORTED_TERMS_CACHE.set(rules, terms);
  return terms;
}

/**
 * Computes meaningful unmatched character count after removing masked chars (\u0000),
 * parentheses, punctuation, digits, percentages, country names, and neutral qualifiers.
 * Each unmatched CJK kanji counts as 2 meaningful units (e.g. 骨 in 骨カルシウム),
 * while kana/ASCII characters count as 1 unit.
 */
function computeMeaningfulRemainingWeight(masked: string): number {
  let rem = masked.replace(/\u0000/g, '').normalize('NFKC').toUpperCase();

  for (const code of COVERAGE_COUNTRY_CODES) {
    rem = rem.replace(new RegExp(`(?<![A-Z0-9])${code}(?![A-Z0-9])`, 'g'), '');
  }

  for (const word of COVERAGE_NEUTRAL_WORDS) {
    const normWord = normalizeForMatching(word);
    if (normWord) {
      rem = rem.split(normWord).join('');
    }
  }

  rem = rem
    .replace(/[()[\]{}【】<>〈〉《》「」『』%％0-9\s]/g, '')
    .replace(/[\p{P}\p{S}]/gu, '');

  let weight = 0;
  for (const ch of rem) {
    if (/[\u4e00-\u9faf\u3400-\u4dbf]/.test(ch)) {
      weight += 2;
    } else {
      weight += 1;
    }
  }
  return weight;
}

export interface ScanMatchResult {
  status: RuleStatus | 'unknown';
  primaryRule?: RuleEntry;
  primaryOverride?: CompoundOverride;
  matchedRules: RuleEntry[];
  matchType: 'rule_scan' | 'override' | 'en_fallback';
  reason_en?: string;
  reason_ar?: string;
}

/**
 * Longest-first scan with character masking:
 * 1. Normalize input with NFKC (supporting hyphenated E-codes like E-471 -> E471).
 * 2. Scan neutral terms, overrides, and all rule terms sorted longest-first with
 *    whole-token boundaries on Latin/digit terms (?<![A-Z0-9])TERM(?![A-Z0-9]).
 * 3. Mask matched characters (\u0000) so shorter terms cannot match inside them.
 * 4. Ingredient status = the most severe among all matched rules/overrides.
 * 5. Coverage check: if best matched status is "halal" and >= 2 meaningful characters
 *    remain unmatched, downgrade status to "unknown" ("Partially recognized, please verify").
 */
export function matchIngredientAgainstRules(
  ingredient: ExtractedIngredientInput,
  rules: RuleEntry[] = RULES_TABLE
): ScanMatchResult | null {
  const sortedTerms = buildSortedTerms(rules);
  const rawPrimary = (ingredient.ja || '').trim();
  const normInput = normalizeMatchTarget(rawPrimary);

  const matchedRules: RuleEntry[] = [];
  const matchedOverrides: CompoundOverride[] = [];
  let masked = normInput;

  if (normInput) {
    for (const entry of sortedTerms) {
      const needle = entry.normalizedTerm;
      let idx = findTermMatchIndex(masked, needle);
      if (idx === -1) continue;

      if (entry.kind === 'rule') {
        if (!matchedRules.some((r) => r.id === entry.rule.id)) {
          matchedRules.push(entry.rule);
        }
      } else if (entry.kind === 'override') {
        matchedOverrides.push(entry.override);
      }

      const maskStr = '\u0000'.repeat(needle.length);
      while (idx !== -1) {
        masked = masked.slice(0, idx) + maskStr + masked.slice(idx + needle.length);
        idx = findTermMatchIndex(masked, needle, idx + needle.length);
      }
    }
  }

  // Also check English text if primary Japanese text yielded no match
  if (matchedRules.length === 0 && matchedOverrides.length === 0 && ingredient.en) {
    let enMasked = normalizeMatchTarget(ingredient.en);
    for (const entry of sortedTerms) {
      const needle = entry.normalizedTerm;
      let idx = findTermMatchIndex(enMasked, needle);
      if (idx === -1) continue;

      if (entry.kind === 'rule') {
        if (!matchedRules.some((r) => r.id === entry.rule.id)) {
          matchedRules.push(entry.rule);
        }
      } else if (entry.kind === 'override') {
        matchedOverrides.push(entry.override);
      }

      const maskStr = '\u0000'.repeat(needle.length);
      while (idx !== -1) {
        enMasked = enMasked.slice(0, idx) + maskStr + enMasked.slice(idx + needle.length);
        idx = findTermMatchIndex(enMasked, needle, idx + needle.length);
      }
    }

    if (matchedRules.length > 0) {
      let bestEnRule = matchedRules[0];
      for (const r of matchedRules) {
        if (SEVERITY_RANK[r.level] > SEVERITY_RANK[bestEnRule.level]) {
          bestEnRule = r;
        }
      }
      if (bestEnRule.level === 'halal' && computeMeaningfulRemainingWeight(enMasked) >= 2) {
        return {
          status: 'unknown',
          primaryRule: bestEnRule,
          matchedRules,
          matchType: 'en_fallback',
          reason_en: 'Partially recognized, please verify',
          reason_ar: 'تم التعرف جزئياً فقط — يُرجى التحقق',
        };
      }
      return {
        status: bestEnRule.level,
        primaryRule: bestEnRule,
        matchedRules,
        matchType: 'en_fallback',
      };
    }

    const enTarget = normalizeMatchTarget(ingredient.en);
    const exactEnRule = rules.find((r) => normalizeMatchTarget(r.en) === enTarget);
    if (exactEnRule) {
      return {
        status: exactEnRule.level,
        primaryRule: exactEnRule,
        matchedRules: [exactEnRule],
        matchType: 'en_fallback',
      };
    }
  }

  if (matchedRules.length === 0 && matchedOverrides.length === 0) {
    return null;
  }

  // Determine the most severe status across all matched rules and overrides
  let bestRank = 0;
  let bestStatus: RuleStatus = 'halal';
  let primaryRule: RuleEntry | undefined;
  let primaryOverride: CompoundOverride | undefined;

  for (const r of matchedRules) {
    const rank = SEVERITY_RANK[r.level];
    if (rank > bestRank) {
      bestRank = rank;
      bestStatus = r.level;
      primaryRule = r;
      primaryOverride = undefined;
    }
  }

  for (const ov of matchedOverrides) {
    const rank = SEVERITY_RANK[ov.level];
    if (rank > bestRank) {
      bestRank = rank;
      bestStatus = ov.level;
      primaryOverride = ov;
      primaryRule = undefined;
    }
  }

  // Coverage check: only applies when best matched status is 'halal'
  if (bestStatus === 'halal') {
    const remainingWeight = computeMeaningfulRemainingWeight(masked);
    if (remainingWeight >= 2) {
      return {
        status: 'unknown',
        primaryRule,
        primaryOverride,
        matchedRules,
        matchType: primaryRule ? 'rule_scan' : 'override',
        reason_en: 'Partially recognized, please verify',
        reason_ar: 'تم التعرف جزئياً فقط — يُرجى التحقق',
      };
    }
  }

  return {
    status: bestStatus,
    primaryRule,
    primaryOverride,
    matchedRules,
    matchType: primaryRule ? 'rule_scan' : 'override',
  };
}

function evaluateSingleItem(
  item: ExtractedIngredientInput,
  rules: RuleEntry[]
): EvaluatedIngredient {
  const matched = matchIngredientAgainstRules(item, rules);
  if (matched?.status === 'unknown') {
    return {
      ja: item.ja.trim(),
      en: item.en?.trim() || item.ja.trim(),
      ar: item.ar?.trim() || item.ja.trim(),
      status: 'unknown',
      matchType: matched.matchType,
      ...(matched.primaryRule ? { ruleId: matched.primaryRule.id } : {}),
      matchedRuleIds: matched.matchedRules.map((r) => r.id),
      reason_ar: matched.reason_ar || 'تم التعرف جزئياً فقط — يُرجى التحقق',
      reason_en: matched.reason_en || 'Partially recognized, please verify',
    };
  }

  if (matched?.primaryRule) {
    const rule = matched.primaryRule;
    return {
      ja: item.ja.trim(),
      en: item.en?.trim() || rule.en,
      ar: item.ar?.trim() || rule.ar,
      status: matched.status,
      matchType: matched.matchType,
      ruleId: rule.id,
      matchedRuleIds: matched.matchedRules.map((r) => r.id),
      reason_ar: rule.reason_ar,
      reason_en: rule.reason_en,
    };
  }

  if (matched?.primaryOverride) {
    const ov = matched.primaryOverride;
    return {
      ja: item.ja.trim(),
      en: item.en?.trim() || ov.en,
      ar: item.ar?.trim() || ov.ar,
      status: matched.status,
      matchType: 'override',
      matchedRuleIds: matched.matchedRules.map((r) => r.id),
      reason_ar: ov.reason_ar,
      reason_en: ov.reason_en,
    };
  }

  return {
    ja: item.ja.trim(),
    en: item.en?.trim() || item.ja.trim(),
    ar: item.ar?.trim() || item.ja.trim(),
    status: 'unknown',
    matchType: 'none',
    reason_ar: 'مكون غير مدرج في قاعدة القواعد المحلية — يحتاج إلى تحقق يدوي.',
    reason_en: 'Not matched in the local rules table — requires manual verification.',
  };
}

/**
 * Evaluate a list of extracted ingredients (and optional allergens/notice strings)
 * deterministically against src/data/rules.json without any AI decision-making.
 */
export function evaluateIngredients(
  inputs: ExtractedIngredientInput[],
  options?: {
    halalLogoDetected?: boolean;
    halalLogoText?: string;
    alcoholMentioned?: boolean;
    allergensJa?: string[];
    rules?: RuleEntry[];
  }
): JudgmentResult {
  const rules = options?.rules ?? RULES_TABLE;
  const halalLogoDetected = Boolean(options?.halalLogoDetected);
  const halalLogoText = options?.halalLogoText?.trim() || '';

  const regularInputs: ExtractedIngredientInput[] = [];
  const rawNoticeStrings: string[] = [];

  for (const item of inputs) {
    const jaTrim = item.ja?.trim() || '';
    const enTrim = item.en?.trim() || '';
    if (!jaTrim && !enTrim) continue;

    if (jaTrim && isAllergenNoticeToken(jaTrim)) {
      rawNoticeStrings.push(jaTrim);
    } else {
      regularInputs.push(item);
    }
  }

  if (Array.isArray(options?.allergensJa)) {
    for (const allergenText of options.allergensJa) {
      if (typeof allergenText === 'string' && allergenText.trim()) {
        rawNoticeStrings.push(allergenText.trim());
      }
    }
  }

  const parsedNoticeTokens: string[] = [];
  const seenNotices = new Set<string>();
  for (const rawNotice of rawNoticeStrings) {
    const items = parseAllergenNoticeText(rawNotice);
    const candidates = items.length > 0 ? items : [rawNotice];
    for (const tok of candidates) {
      const key = normalizeForMatching(tok);
      if (key && !seenNotices.has(key)) {
        seenNotices.add(key);
        parsedNoticeTokens.push(tok);
      }
    }
  }

  const evaluated: EvaluatedIngredient[] = regularInputs.map((item) =>
    evaluateSingleItem(item, rules)
  );
  const allergenNotices: EvaluatedIngredient[] = parsedNoticeTokens.map((tok) =>
    evaluateSingleItem({ ja: tok }, rules)
  );

  const allItems = [...evaluated, ...allergenNotices];

  const counts = {
    haram: allItems.filter((i) => i.status === 'haram').length,
    suspicious_high: allItems.filter((i) => i.status === 'suspicious_high').length,
    suspicious_low: allItems.filter((i) => i.status === 'suspicious_low').length,
    unknown: allItems.filter((i) => i.status === 'unknown').length,
    halal: allItems.filter((i) => i.status === 'halal').length,
  };

  let verdict: VerdictType;
  if (allItems.length === 0) {
    verdict = 'unknown';
  } else if (counts.haram > 0) {
    verdict = 'haram';
  } else if (counts.suspicious_high > 0 || Boolean(options?.alcoholMentioned)) {
    verdict = 'suspicious_high';
  } else if (counts.suspicious_low > 0 || counts.unknown > 0) {
    verdict = 'suspicious_low';
  } else {
    verdict = 'halal';
  }

  const verdict_details: string[] = [];
  if (allItems.length === 0) {
    verdict_details.push('Could not read ingredients.');
  } else {
    for (const ing of allItems) {
      if (ing.status !== 'halal') {
        verdict_details.push(`${ing.ja} (${ing.status})`);
      }
    }
    if (options?.alcoholMentioned && verdict === 'suspicious_high' && counts.suspicious_high === 0) {
      verdict_details.push('Alcohol mentioned on label (requires verification).');
    }
    if (verdict === 'halal') {
      verdict_details.push('All matched ingredients are halal.');
    }
  }

  return {
    verdict,
    verdict_details,
    ingredients: evaluated,
    allergen_notices: allergenNotices,
    halalLogoNote: halalLogoDetected,
    halalLogoText,
    counts,
  };
}

export function isCacheEntryStale(lastVerifiedIso: string, now: Date = new Date()): boolean {
  const verifiedDate = new Date(lastVerifiedIso);
  if (Number.isNaN(verifiedDate.getTime())) return true;
  const twelveMonthsAgo = new Date(now);
  twelveMonthsAgo.setFullYear(twelveMonthsAgo.getFullYear() - 1);
  return verifiedDate < twelveMonthsAgo;
}

export function computeCacheStatus(verifiedCount: number): CacheStatus {
  return verifiedCount >= 3 ? 'verified' : 'unverified';
}
