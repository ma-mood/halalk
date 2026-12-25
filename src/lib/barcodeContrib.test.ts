import test from 'node:test';
import assert from 'node:assert/strict';
import { buildBarcodeVariants } from './barcodeContrib.ts';

test('buildBarcodeVariants handles EAN-13 to UPC-A leading zero conversion', () => {
  assert.deepEqual(buildBarcodeVariants('0012345678905'), [
    '0012345678905',
    '012345678905',
  ]);
  assert.deepEqual(buildBarcodeVariants('012345678905'), [
    '012345678905',
    '0012345678905',
  ]);
});

test('buildBarcodeVariants preserves Japanese JAN codes starting with 45 or 49', () => {
  assert.deepEqual(buildBarcodeVariants(' 4901305212456 '), ['4901305212456']);
});
