import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MESSAGE_MAX, validateMessage } from './contactMessage';

test('contact message: empty or blank text is refused', () => {
  assert.equal(validateMessage(''), 'empty');
  assert.equal(validateMessage('  \n '), 'empty');
});

test('contact message: the length limit applies to the trimmed text', () => {
  assert.equal(validateMessage('x'.repeat(MESSAGE_MAX)), null);
  assert.equal(validateMessage(` ${'x'.repeat(MESSAGE_MAX)} `), null);
  assert.equal(validateMessage('x'.repeat(MESSAGE_MAX + 1)), 'too_long');
});
