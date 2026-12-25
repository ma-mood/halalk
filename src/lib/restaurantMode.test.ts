import test from 'node:test';
import assert from 'node:assert/strict';
import {
  RESTAURANT_CONCERNS,
  STAFF_CARD_JAPANESE,
  buildStaffCardAnswers,
  evaluateRestaurantAnswers,
} from './restaurantMode.ts';

test('RESTAURANT_CONCERNS includes 6 visual prohibition tiles plus optional halal_meat', () => {
  assert.equal(RESTAURANT_CONCERNS.length, 7);
  const tiles = RESTAURANT_CONCERNS.filter((c) => !c.isMeatQuestion);
  assert.equal(tiles.length, 6);
  assert.deepEqual(
    tiles.map((t) => `${t.emoji} ${t.keywordJa}`),
    [
      '🐖 豚',
      '🧈 ラード',
      '🍶 お酒・みりん',
      '🍮 ゼラチン',
      '🍲 肉・骨のだし/エキス',
      '🍳 同じ油・鉄板',
    ]
  );
  assert.equal(tiles[0].subKeywordJa, '(ポーク・豚骨・ベーコン・ハム)');
  assert.equal(RESTAURANT_CONCERNS[6].id, 'halal_meat');
  assert.equal(RESTAURANT_CONCERNS[6].optional, true);
});

test('STAFF_CARD_JAPANESE uses visual keyword-only copy and never contains はい or いいえ', () => {
  assert.equal(STAFF_CARD_JAPANESE.headline, '私はムスリムです。食べられません ↓');
  assert.equal(STAFF_CARD_JAPANESE.detailedBtn, '詳しい説明');
  assert.equal(STAFF_CARD_JAPANESE.bottomPlease, '🙏 お願いします');
  assert.equal(STAFF_CARD_JAPANESE.answerAllSafe, 'どれも使っていません ✅');
  assert.equal(STAFF_CARD_JAPANESE.answerSomeUsed, '使っているものがあります ⚠️');
  assert.equal(STAFF_CARD_JAPANESE.answerCheckLater, '確認します');
  assert.equal(STAFF_CARD_JAPANESE.answerDone, '完了');
  assert.equal(STAFF_CARD_JAPANESE.meatQuestion, 'お肉はハラール？ ☪');
  assert.deepEqual(
    [
      STAFF_CARD_JAPANESE.buttonsMeat.safe,
      STAFF_CARD_JAPANESE.buttonsMeat.forbidden,
      STAFF_CARD_JAPANESE.buttonsMeat.uncertain,
    ],
    ['ハラール', '違う', '不明']
  );

  const allStrings: string[] = [
    ...Object.values(STAFF_CARD_JAPANESE).flatMap((v) =>
      typeof v === 'string' ? [v] : Object.values(v)
    ),
    ...RESTAURANT_CONCERNS.flatMap((c) => [c.keywordJa, c.subKeywordJa ?? '', c.japanese]),
  ];

  for (const s of allStrings) {
    assert.equal(s.includes('はい'), false, `Unexpected はい in: ${s}`);
    assert.equal(s.includes('いいえ'), false, `Unexpected いいえ in: ${s}`);
  }
});

test('buildStaffCardAnswers + evaluateRestaurantAnswers handles all_safe, picked_forbidden, check_later, and meat', () => {
  const allIds = RESTAURANT_CONCERNS.map((c) => c.id);

  // 1. None used + Halal meat -> safe_all
  const safeAnswers = buildStaffCardAnswers({
    selectedConcerns: allIds,
    mode: 'all_safe',
    meatAnswer: 'safe',
  });
  assert.equal(evaluateRestaurantAnswers(allIds, safeAnswers).outcome, 'safe_all');

  // 2. None used + Meat not halal -> forbidden_found
  const meatBadAnswers = buildStaffCardAnswers({
    selectedConcerns: allIds,
    mode: 'all_safe',
    meatAnswer: 'forbidden',
  });
  const meatBadEval = evaluateRestaurantAnswers(allIds, meatBadAnswers);
  assert.equal(meatBadEval.outcome, 'forbidden_found');
  assert.deepEqual(meatBadEval.forbiddenConcerns, ['halal_meat']);

  // 3. Some used + picked pork & alcohol + 完了 -> forbidden_found
  const pickedAnswers = buildStaffCardAnswers({
    selectedConcerns: allIds,
    mode: 'picked_forbidden',
    pickedForbidden: ['pork', 'alcohol'],
    meatAnswer: 'safe',
  });
  const pickedEval = evaluateRestaurantAnswers(allIds, pickedAnswers);
  assert.equal(pickedEval.outcome, 'forbidden_found');
  assert.deepEqual(pickedEval.forbiddenConcerns, ['pork', 'alcohol']);

  // 4. Some used + nothing picked + 完了 -> not_confirmed (never falsely safe_all)
  const emptyPicked = buildStaffCardAnswers({
    selectedConcerns: ['pork', 'lard'],
    mode: 'picked_forbidden',
    pickedForbidden: [],
  });
  assert.equal(evaluateRestaurantAnswers(['pork', 'lard'], emptyPicked).outcome, 'not_confirmed');

  // 5. Check later -> not_confirmed
  const checkLater = buildStaffCardAnswers({
    selectedConcerns: ['pork', 'lard'],
    mode: 'check_later',
  });
  assert.equal(evaluateRestaurantAnswers(['pork', 'lard'], checkLater).outcome, 'not_confirmed');
});
