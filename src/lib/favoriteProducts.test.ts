import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  FAVORITE_PRODUCTS_KEY,
  detectVerdictChanges,
  isFavoriteProduct,
  loadFavoriteProducts,
  markVerdictSeen,
  saveFavoriteProducts,
  toggleFavoriteProduct,
} from './favoriteProducts';

function memoryStore() {
  const data = new Map<string, string>();
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    data,
  };
}

const cola = { barcode: '4901234567894', name_ja: 'コーラ', name_en: 'Cola', verdict: 'halal' as const };
const gummy = { barcode: '4909876543210', name_ja: 'グミ', name_en: 'Gummy', verdict: 'suspicious_high' as const };

test('toggle adds then removes a product, newest first', () => {
  let list = toggleFavoriteProduct([], cola);
  list = toggleFavoriteProduct(list, gummy);
  assert.deepEqual(list.map((f) => f.barcode), [gummy.barcode, cola.barcode]);
  assert.equal(list[1].seenVerdict, 'halal');
  list = toggleFavoriteProduct(list, cola);
  assert.deepEqual(list.map((f) => f.barcode), [gummy.barcode]);
  assert.equal(isFavoriteProduct(list, cola.barcode), false);
  assert.equal(isFavoriteProduct(list, gummy.barcode), true);
});

test('products without a barcode cannot be favourited', () => {
  assert.deepEqual(toggleFavoriteProduct([], { ...cola, barcode: '' }), []);
  assert.equal(isFavoriteProduct([], undefined), false);
});

test('detects a verdict change and ignores unchanged or missing products', () => {
  const list = toggleFavoriteProduct(toggleFavoriteProduct([], cola), gummy);
  const changes = detectVerdictChanges(list, {
    [cola.barcode]: 'haram', // changed
    // gummy missing (offline / not found)
  });
  assert.deepEqual(changes, [
    { barcode: cola.barcode, name_ja: 'コーラ', name_en: 'Cola', from: 'halal', to: 'haram' },
  ]);
  assert.deepEqual(detectVerdictChanges(list, { [cola.barcode]: 'halal' }), []);
});

test('marking a verdict as seen clears the change', () => {
  let list = toggleFavoriteProduct([], cola);
  list = markVerdictSeen(list, cola.barcode, 'haram');
  assert.equal(list[0].seenVerdict, 'haram');
  assert.deepEqual(detectVerdictChanges(list, { [cola.barcode]: 'haram' }), []);
  // No-op returns the same array
  assert.equal(markVerdictSeen(list, cola.barcode, 'haram'), list);
});

test('save and load round-trip, and bad stored data is ignored', () => {
  const store = memoryStore();
  saveFavoriteProducts(toggleFavoriteProduct([], cola), store);
  assert.equal(loadFavoriteProducts(store)[0].barcode, cola.barcode);

  store.data.set(FAVORITE_PRODUCTS_KEY, '{not json');
  assert.deepEqual(loadFavoriteProducts(store), []);
  store.data.set(FAVORITE_PRODUCTS_KEY, JSON.stringify([{ barcode: '' }, { foo: 1 }]));
  assert.deepEqual(loadFavoriteProducts(store), []);
  assert.deepEqual(loadFavoriteProducts(null), []);
});
