import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PHRASES, PHRASE_CATEGORIES, getPhrasesByCategory } from '../data/phrases';

const JAPANESE_CHARS = /[぀-ヿ一-鿿]/;
const ARABIC_CHARS = /[؀-ۿ]/;

test('phrase ids are unique', () => {
  const ids = PHRASES.map((p) => p.id);
  assert.equal(new Set(ids).size, ids.length);
});

test('every phrase has Japanese, romaji, Arabic and English text', () => {
  for (const p of PHRASES) {
    assert.match(p.ja, JAPANESE_CHARS, `${p.id}: ja must contain Japanese`);
    assert.ok(p.romaji.trim().length > 0, `${p.id}: romaji missing`);
    assert.doesNotMatch(p.romaji, JAPANESE_CHARS, `${p.id}: romaji must be Latin`);
    assert.match(p.ar, ARABIC_CHARS, `${p.id}: ar must contain Arabic`);
    assert.ok(p.en.trim().length > 0, `${p.id}: en missing`);
  }
});

test('every phrase belongs to a known category and every category has phrases', () => {
  const known = new Set(PHRASE_CATEGORIES.map((c) => c.id));
  for (const p of PHRASES) assert.ok(known.has(p.category), `${p.id}: unknown category`);
  for (const c of PHRASE_CATEGORIES) {
    assert.ok(getPhrasesByCategory(c.id).length > 0, `${c.id}: no phrases`);
  }
});

test('core halal questions are present', () => {
  const ids = new Set(PHRASES.map((p) => p.id));
  for (const id of ['i_am_muslim', 'has_pork', 'has_alcohol', 'prayer_room']) {
    assert.ok(ids.has(id), `missing ${id}`);
  }
});
