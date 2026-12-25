import { test } from 'node:test';
import assert from 'node:assert/strict';
import { REPORT_PHOTO_MAX_CHARS, REPORT_PHOTO_PREFIX, validateReportInput } from './reportValidation';

const ok = { barcode: '4901234567894', reason: 'wrong_verdict', note: 'label says pork', photo: '' };
const photo = `${REPORT_PHOTO_PREFIX}${'A'.repeat(1000)}`;

test('accepts a note-only report and a photo-only report', () => {
  assert.equal(validateReportInput(ok), null);
  assert.equal(validateReportInput({ ...ok, note: '', photo }), null);
});

test('rejects an empty report', () => {
  assert.equal(validateReportInput({ ...ok, note: '   ', photo: '' }), 'empty');
});

test('rejects bad barcode and unknown reason', () => {
  assert.equal(validateReportInput({ ...ok, barcode: '12' }), 'bad_barcode');
  assert.equal(validateReportInput({ ...ok, barcode: '49/01' }), 'bad_barcode');
  assert.equal(validateReportInput({ ...ok, reason: 'make_it_halal' }), 'bad_reason');
});

test('rejects long notes and oversized or non-JPEG photos', () => {
  assert.equal(validateReportInput({ ...ok, note: 'x'.repeat(501) }), 'note_too_long');
  assert.equal(
    validateReportInput({ ...ok, photo: REPORT_PHOTO_PREFIX + 'A'.repeat(REPORT_PHOTO_MAX_CHARS) }),
    'photo_too_large'
  );
  assert.equal(validateReportInput({ ...ok, photo: 'data:image/png;base64,AAAA' }), 'photo_bad_format');
  assert.equal(validateReportInput({ ...ok, photo: `${REPORT_PHOTO_PREFIX}<script>` }), 'photo_bad_format');
});
