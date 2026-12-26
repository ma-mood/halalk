import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildProductSubmission,
  isSofterVerdict,
  isValidProductBarcode,
  parseProductSubmission,
} from './productSubmission';

const JPEG = 'data:image/jpeg;base64,AAAA';
const base = { barcode: '4901234567894', name: ' クッキー ', ingredientsText: '小麦粉、砂糖', photo: '' };
const err = (o: Partial<typeof base>) => {
  const r = buildProductSubmission({ ...base, ...o });
  return r.ok ? null : r.error;
};

test('product submission: barcode check digit catches typing mistakes', () => {
  assert.equal(isValidProductBarcode('4901234567894'), true);
  assert.equal(isValidProductBarcode('4901234567895'), false);
  assert.equal(isValidProductBarcode('036000291452'), true); // UPC-A
  assert.equal(isValidProductBarcode('49123456'), true);
  assert.equal(isValidProductBarcode('49012345678'), false);
});

test('product submission: trims, and accepts full-width digits and spaces', () => {
  const r = buildProductSubmission({ ...base, barcode: '4901234 567894' });
  assert.equal(r.ok, true);
  if (r.ok) assert.deepEqual([r.fields.barcode, r.fields.name], ['4901234567894', 'クッキー']);
});

test('product submission: needs a name, and a photo or the ingredients', () => {
  assert.equal(err({}), null);
  assert.equal(err({ ingredientsText: '', photo: JPEG }), null);
  assert.equal(err({ ingredientsText: ' ' }), 'empty');
  assert.equal(err({ name: ' ' }), 'name_required');
  assert.equal(err({ barcode: 'abc' }), 'bad_barcode');
  assert.equal(err({ photo: 'data:image/svg+xml;base64,AAAA' }), 'bad_photo');
  assert.equal(err({ ingredientsText: 'x'.repeat(3001) }), 'too_long');
});

test('product submission: an unsafe stored photo is dropped when read', () => {
  const p = parseProductSubmission('x', { barcode: '49123456', name: 'A', photo: 'https://evil.example/x.png' }, '');
  assert.equal(p?.photo, '');
  assert.equal(parseProductSubmission('x', { name: 'A' }, ''), null);
});

test('product submission: warns only when the chosen verdict is milder', () => {
  assert.equal(isSofterVerdict('halal', 'haram'), true);
  assert.equal(isSofterVerdict('haram', 'halal'), false);
  assert.equal(isSofterVerdict('suspicious_low', 'suspicious_low'), false);
});
