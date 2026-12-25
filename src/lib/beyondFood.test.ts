import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  BEYOND_FOOD_CATEGORIES,
  BEYOND_FOOD_ITEMS,
  getBeyondFoodByCategory,
} from '../data/beyondFood';

const JAPANESE_CHARS = /[぀-ヿ一-鿿]/;
const ARABIC_CHARS = /[؀-ۿ]/;
const RULINGS = new Set(['haram', 'differ', 'conditional']);

test('beyond-food ids are unique', () => {
  const ids = BEYOND_FOOD_ITEMS.map((i) => i.id);
  assert.equal(new Set(ids).size, ids.length);
});

test('every beyond-food item has Japanese, romaji, Arabic and English text and a known ruling', () => {
  for (const i of BEYOND_FOOD_ITEMS) {
    assert.match(i.ja, JAPANESE_CHARS, `${i.id}: ja must contain Japanese`);
    assert.ok(i.romaji.trim().length > 0, `${i.id}: romaji missing`);
    assert.doesNotMatch(i.romaji, JAPANESE_CHARS, `${i.id}: romaji must be Latin`);
    assert.ok(RULINGS.has(i.ruling), `${i.id}: unknown ruling`);
    for (const field of ['title', 'why'] as const) {
      assert.match(i.ar[field], ARABIC_CHARS, `${i.id}: ar.${field} must be Arabic`);
      assert.ok(i.en[field].trim().length > 0, `${i.id}: en.${field} missing`);
    }
    // Scholarly notes come in both languages or neither.
    assert.equal(Boolean(i.ar.scholars), Boolean(i.en.scholars), `${i.id}: scholars text in one language only`);
    for (const alt of i.alternatives) {
      assert.match(alt.ar, ARABIC_CHARS, `${i.id}: alternative ar must be Arabic`);
      assert.ok(alt.en.trim().length > 0, `${i.id}: alternative en missing`);
      if (alt.ja) assert.match(alt.ja, JAPANESE_CHARS, `${i.id}: alternative ja must contain Japanese`);
    }
  }
});

test('"scholars differ" items always explain the views', () => {
  for (const i of BEYOND_FOOD_ITEMS.filter((x) => x.ruling === 'differ')) {
    assert.ok(i.ar.scholars && i.en.scholars, `${i.id}: differ needs scholars text`);
  }
});

test('every item belongs to a known category and every category has items', () => {
  const known = new Set(BEYOND_FOOD_CATEGORIES.map((c) => c.id));
  for (const i of BEYOND_FOOD_ITEMS) assert.ok(known.has(i.category), `${i.id}: unknown category`);
  for (const c of BEYOND_FOOD_CATEGORIES) {
    assert.ok(getBeyondFoodByCategory(c.id).length > 0, `${c.id}: no items`);
  }
});

test('the topics the owner asked for are present', () => {
  const ids = new Set(BEYOND_FOOD_ITEMS.map((i) => i.id));
  for (const id of ['pachinko', 'race_betting', 'lottery', 'fukubukuro', 'konbini_job']) {
    assert.ok(ids.has(id), `missing ${id}`);
  }
});
