import test from 'node:test';
import assert from 'node:assert/strict';
import {
  RULES_TABLE,
  buildSortedTerms,
  computeCacheStatus,
  evaluateIngredients,
  isCacheEntryStale,
  matchIngredientAgainstRules,
  normalizeForMatching,
  parseJapaneseIngredientsText,
} from './judge';

test('src/data/rules.json applies all corrections and typo fixes', () => {
  const meat = RULES_TABLE.find((r) => r.id === 'meat_nonhalal');
  assert.equal(meat?.ja, '牛肉');
  assert.deepEqual(meat?.aliases, ['鶏肉', 'チキン', 'ビーフ']);

  const sake = RULES_TABLE.find((r) => r.id === 'sake');
  assert.equal(sake?.aliases.includes('酒粕'), false);
  assert.equal(sake?.aliases.includes('酒精'), false);

  const wine = RULES_TABLE.find((r) => r.id === 'wine');
  assert.equal(wine?.aliases.includes('ワイン酢'), false);

  const gelatin = RULES_TABLE.find((r) => r.id === 'gelatin');
  assert.deepEqual(gelatin?.aliases, []);

  const animalFat = RULES_TABLE.find((r) => r.id === 'animal_fat');
  assert.equal(animalFat?.aliases.includes('食用油脂'), false);

  const shortening = RULES_TABLE.find((r) => r.id === 'shortening');
  assert.equal(shortening?.aliases.includes('食用油脂'), true);

  // Requirement 1 & 7 rules.json fixes
  const capsule = RULES_TABLE.find((r) => r.id === 'capsule');
  assert.equal(capsule?.aliases.includes('ゼラチンカプセル'), true);
  assert.equal(capsule?.aliases.some((a) => a.includes('ل')), false);

  const seafoodFish = RULES_TABLE.find((r) => r.id === 'seafood_fish');
  assert.equal(seafoodFish?.reason_ar.includes('الكامابوكو'), true);
  assert.equal(seafoodFish?.reason_ar.includes('boko'), false);

  const shellac = RULES_TABLE.find((r) => r.id === 'shellac');
  assert.equal(shellac?.aliases.includes('ラック'), false);
  assert.equal(shellac?.aliases.includes('ラック色素'), true);
});

test('NFKC normalization and space stripping handle full-width Japanese text', () => {
  assert.equal(normalizeForMatching('ゼラチン（ 豚由来 ）'), 'ゼラチン(豚由来)');
  assert.equal(normalizeForMatching('Ｅ４７１'), 'E471');
});

test('requested matching unit tests pass with longest-first masking', () => {
  assert.equal(matchIngredientAgainstRules({ ja: '酒石酸' })?.status, 'suspicious_low');
  assert.equal(matchIngredientAgainstRules({ ja: '牛乳' })?.status, 'halal');
  assert.equal(matchIngredientAgainstRules({ ja: '魚肉ソーセージ' })?.status, 'halal');
  assert.equal(matchIngredientAgainstRules({ ja: 'ノンアルコール' })?.status, 'suspicious_low');
  assert.equal(matchIngredientAgainstRules({ ja: 'ゼラチン(豚由来)' })?.status, 'haram');
  assert.equal(matchIngredientAgainstRules({ ja: 'ゼラチン（豚由来）' })?.status, 'haram');
  assert.equal(matchIngredientAgainstRules({ ja: 'みりん風調味料' })?.status, 'suspicious_low');
  assert.equal(matchIngredientAgainstRules({ ja: '本みりん' })?.status, 'haram');
  assert.equal(matchIngredientAgainstRules({ ja: '豚肉(米国産)' })?.status, 'haram');
  assert.equal(matchIngredientAgainstRules({ ja: '植物油脂' })?.status, 'halal');
});

test('coverage check marks partially matched halal ingredients as unknown without affecting higher severities', () => {
  const milkChoc = matchIngredientAgainstRules({ ja: 'ミルクチョコレート' });
  assert.equal(milkChoc?.status, 'unknown');
  assert.equal(milkChoc?.reason_en, 'Partially recognized, please verify');

  const boneCal = matchIngredientAgainstRules({ ja: '骨カルシウム' });
  assert.equal(boneCal?.status, 'unknown');
  assert.equal(boneCal?.reason_en, 'Partially recognized, please verify');

  assert.equal(matchIngredientAgainstRules({ ja: '卵' })?.status, 'halal');
  assert.equal(matchIngredientAgainstRules({ ja: '植物油脂' })?.status, 'halal');
  assert.equal(matchIngredientAgainstRules({ ja: '植物油脂(国内製造)' })?.status, 'halal');
  assert.equal(matchIngredientAgainstRules({ ja: '小麦(米国産、国産)' })?.status, 'halal');

  // Higher severities are never downgraded by coverage check
  assert.equal(matchIngredientAgainstRules({ ja: '豚肉チョコレート' })?.status, 'haram');
  assert.equal(matchIngredientAgainstRules({ ja: 'ゼラチンチョコレート' })?.status, 'suspicious_high');
});

test('Latin-script terms and E-numbers match only as whole tokens (including English fallback)', () => {
  assert.equal(matchIngredientAgainstRules({ ja: 'PREPARATION' }), null);
  assert.equal(matchIngredientAgainstRules({ ja: '', en: 'PREPARATION' }), null);
  assert.equal(matchIngredientAgainstRules({ ja: '', en: 'Food preparation' }), null);

  assert.equal(matchIngredientAgainstRules({ ja: 'E1200' }), null);
  assert.equal(matchIngredientAgainstRules({ ja: '', en: 'E1200' }), null);
  assert.equal(matchIngredientAgainstRules({ ja: 'E-1200' }), null);

  const e471Ja = matchIngredientAgainstRules({ ja: 'E-471' });
  assert.equal(e471Ja?.status, 'suspicious_low');
  assert.equal(e471Ja?.primaryRule?.id, 'emulsifier');

  const e471En = matchIngredientAgainstRules({ ja: '', en: 'Emulsifier (E-471)' });
  assert.equal(e471En?.status, 'suspicious_low');
  assert.equal(e471En?.primaryRule?.id, 'emulsifier');
  assert.equal(e471En?.matchType, 'en_fallback');
});

test('neutral terms and non-alcohol beer/wine override guards prevent false positives', () => {
  for (const term of [
    'ブラック',
    'ブラックペッパー',
    'ブラックココア',
    '内臓脂肪',
    'ただし',
    '但し',
    'ホルモンバランス',
  ]) {
    assert.equal(matchIngredientAgainstRules({ ja: term }), null, `Expected null for ${term}`);
  }

  assert.equal(matchIngredientAgainstRules({ ja: 'ノンアルコールビール' })?.status, 'suspicious_low');
  assert.equal(matchIngredientAgainstRules({ ja: 'ノンアルコールワイン' })?.status, 'suspicious_low');
});

test('allergen and bracket notice sections are parsed, separated, and affect verdict', () => {
  const tokens = parseJapaneseIngredientsText(
    '小麦粉、砂糖、(一部に小麦・乳成分・豚肉・ゼラチンを含む)'
  );
  const res = evaluateIngredients(tokens.map((ja) => ({ ja })));
  assert.equal(res.verdict, 'haram');
  assert.equal(res.ingredients.length, 2);
  assert.equal(res.allergen_notices.length, 4);
  assert.equal(res.allergen_notices.find((n) => n.ja === '豚肉')?.status, 'haram');
  assert.equal(res.allergen_notices.find((n) => n.ja === 'ゼラチン')?.status, 'suspicious_high');

  const directNotice = evaluateIngredients([{ ja: '一部に小麦・豚肉・ゼラチンを含む' }]);
  assert.equal(directNotice.verdict, 'haram');
  assert.equal(directNotice.allergen_notices.length, 3);

  const angleNotice = evaluateIngredients([{ ja: '〈小麦・大豆を含む〉' }]);
  assert.equal(angleNotice.verdict, 'halal');
  assert.equal(angleNotice.allergen_notices.length, 2);

  const visionAllergen = evaluateIngredients([{ ja: '植物油脂' }], {
    allergensJa: ['豚肉'],
  });
  assert.equal(visionAllergen.verdict, 'haram');
  assert.equal(visionAllergen.allergen_notices[0]?.status, 'haram');
});

test('alcoholMentioned escalates non-empty ingredient lists to at least suspicious_high and zero ingredients yields unknown', () => {
  const emptyRes = evaluateIngredients([]);
  assert.equal(emptyRes.verdict, 'unknown');

  const emptyWithAlc = evaluateIngredients([], { alcoholMentioned: true });
  assert.equal(emptyWithAlc.verdict, 'unknown');

  const halalWithAlc = evaluateIngredients([{ ja: '植物油脂' }], { alcoholMentioned: true });
  assert.equal(halalWithAlc.verdict, 'suspicious_high');

  const haramWithAlc = evaluateIngredients([{ ja: '豚肉' }], { alcoholMentioned: true });
  assert.equal(haramWithAlc.verdict, 'haram');
});

test('buildSortedTerms is memoized per rules array reference', () => {
  const first = buildSortedTerms(RULES_TABLE);
  const second = buildSortedTerms(RULES_TABLE);
  assert.equal(first, second);
});

test('additional rule corrections and merged rules work accurately', () => {
  assert.equal(RULES_TABLE.length, 75);
  assert.equal(matchIngredientAgainstRules({ ja: '酒精' })?.status, 'suspicious_high');
  assert.equal(matchIngredientAgainstRules({ ja: '食用油脂' })?.status, 'suspicious_low');
  assert.equal(matchIngredientAgainstRules({ ja: 'ワイン酢' })?.status, 'suspicious_low');
  assert.equal(matchIngredientAgainstRules({ ja: '鶏卵' })?.status, 'halal');
  assert.equal(matchIngredientAgainstRules({ ja: '豚骨スープ' })?.status, 'haram');
  assert.equal(matchIngredientAgainstRules({ ja: '酒粕' })?.status, 'suspicious_high');
  assert.equal(matchIngredientAgainstRules({ ja: '魚ゼラチン' })?.status, 'halal');
  assert.equal(matchIngredientAgainstRules({ ja: '乳化剤 E471' })?.status, 'suspicious_low');
  assert.equal(matchIngredientAgainstRules({ ja: '着色料(E120)' })?.status, 'suspicious_high');
  assert.equal(matchIngredientAgainstRules({ ja: '謎の植物抽出物XYZ' }), null);
});

test('parseJapaneseIngredientsText splits compound ingredients while preserving parentheses', () => {
  const input = '原材料名：植物油脂、乳化剤（大豆由来）、調味料(アミノ酸等)、ゼラチン（豚由来）';
  const parsed = parseJapaneseIngredientsText(input);
  assert.deepEqual(parsed, [
    '植物油脂',
    '乳化剤(大豆由来)',
    '調味料(アミノ酸等)',
    'ゼラチン(豚由来)',
  ]);
});

test('evaluateIngredients applies deterministic verdict hierarchy', () => {
  const haramRes = evaluateIngredients([
    { ja: '植物油脂' },
    { ja: 'ゼラチン(豚由来)' },
  ]);
  assert.equal(haramRes.verdict, 'haram');
  assert.equal(haramRes.counts.haram, 1);

  const highSuspRes = evaluateIngredients([
    { ja: '植物油脂' },
    { ja: 'ゼラチン' },
    { ja: '乳化剤' },
  ]);
  assert.equal(highSuspRes.verdict, 'suspicious_high');

  const lowSuspRes = evaluateIngredients([
    { ja: '植物油脂' },
    { ja: '食用油脂' },
  ]);
  assert.equal(lowSuspRes.verdict, 'suspicious_low');

  const unknownRes = evaluateIngredients([
    { ja: '植物油脂' },
    { ja: '未知の成分' },
  ]);
  assert.equal(unknownRes.verdict, 'suspicious_low');
  assert.equal(unknownRes.counts.unknown, 1);

  const halalRes = evaluateIngredients([
    { ja: '植物油脂' },
    { ja: '酵母エキス' },
    { ja: '牛乳' },
  ]);
  assert.equal(halalRes.verdict, 'halal');
  assert.equal(halalRes.counts.halal, 3);
});

test('cache staleness (>12 months) and verified status (>=3) work accurately', () => {
  const now = new Date('2026-11-22T00:00:00Z');
  assert.equal(isCacheEntryStale('2025-11-20T00:00:00Z', now), true);
  assert.equal(isCacheEntryStale('2025-11-25T00:00:00Z', now), false);

  assert.equal(computeCacheStatus(0), 'unverified');
  assert.equal(computeCacheStatus(2), 'unverified');
  assert.equal(computeCacheStatus(3), 'verified');
});

test('text copied from a photo: a word cut by a line wrap is still recognised', () => {
  assert.deepEqual(parseJapaneseIngredientsText('原材料名：砂糖、ゼラ\nチン、食塩'), ['砂糖', 'ゼラチン', '食塩']);
  assert.deepEqual(parseJapaneseIngredientsText('砂糖、\r\nゼラチン'), ['砂糖', 'ゼラチン']);
  assert.deepEqual(parseJapaneseIngredientsText('砂糖\nゼラチン\n食塩'), ['砂糖', 'ゼラチン', '食塩']);
});

test('text copied from a photo: a lost separator never makes the verdict milder', () => {
  const rank = { halal: 0, suspicious_low: 1, suspicious_high: 2, haram: 3 } as Record<string, number>;
  const verdictOf = (text: string) =>
    rank[evaluateIngredients(parseJapaneseIngredientsText(text).map((ja) => ({ ja }))).verdict];
  const failures: string[] = [];
  for (const rule of RULES_TABLE) {
    for (const term of [rule.ja, ...(rule.aliases ?? [])]) {
      for (const [a, b] of [['食塩', term], [term, '食塩'], ['大豆', term], [term, '小麦粉']]) {
        if (verdictOf(`水、${a}\n${b}、水`) < verdictOf(`水、${a}、${b}、水`)) failures.push(`${a}|${b}`);
      }
    }
  }
  assert.deepEqual(failures, []);
});
