import { test } from 'node:test';
import assert from 'node:assert/strict';
import { JAPAN_HALAL_CERTIFIERS, identifyHalalCertifier } from './halalCertifiers';

test('identifies each certifier by English name', () => {
  for (const c of JAPAN_HALAL_CERTIFIERS) {
    assert.equal(identifyHalalCertifier(`Certified by ${c.name_en}`)?.id, c.id);
  }
});

test('identifies certifiers by Japanese name', () => {
  assert.equal(identifyHalalCertifier('宗教法人 日本ムスリム協会 認証')?.id, 'jma');
  assert.equal(identifyHalalCertifier('NPO法人日本ハラール協会')?.id, 'jha');
  assert.equal(identifyHalalCertifier('NPO法人 日本アジアハラール協会')?.id, 'naha');
  assert.equal(identifyHalalCertifier('ジャパンイスラミックトラスト')?.id, 'jit');
});

test('identifies by abbreviation as a whole word only', () => {
  assert.equal(identifyHalalCertifier('HALAL JIT')?.id, 'jit');
  assert.equal(identifyHalalCertifier('HALAL MPJA certified')?.id, 'mpja');
  assert.equal(identifyHalalCertifier('jitter bug'), null);
});

test('full-width letters are normalized', () => {
  assert.equal(identifyHalalCertifier('ＨＡＬＡＬ　ＪＭＡ')?.id, 'jma');
});

test('Nippon Asia Halal Association is not confused with Japan Halal Association', () => {
  assert.equal(identifyHalalCertifier('Nippon Asia Halal Association')?.id, 'naha');
});

test('Naha city address alone does not match a certifier', () => {
  assert.equal(identifyHalalCertifier('沖縄県 Naha city'), null);
});

test('unknown or empty text gives null', () => {
  assert.equal(identifyHalalCertifier('HALAL'), null);
  assert.equal(identifyHalalCertifier('Open Food Facts Halal Label'), null);
  assert.equal(identifyHalalCertifier('', undefined, null), null);
});
