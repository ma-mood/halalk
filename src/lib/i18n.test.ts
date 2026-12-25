import { test } from 'node:test';
import assert from 'node:assert/strict';
import { COPY, EXTRA_COPY, getCopy, isRtl, LANGUAGES, type CopyKey } from './i18n';
import { PRIVACY_POLICY } from '../data/privacyPolicy';

const enKeys = Object.keys(COPY.en).sort() as CopyKey[];
const placeholders = (s: string) => (s.match(/\{[a-zA-Z]+\}/g) ?? []).sort().join(',');

test('i18n: Arabic has exactly the English keys', () => {
  assert.deepEqual(Object.keys(COPY.ar).sort(), enKeys);
});

test('i18n: every extra language has every key, no unknown keys, same placeholders', () => {
  for (const [lang, copy] of Object.entries(EXTRA_COPY)) {
    const keys = Object.keys(copy);
    const missing = enKeys.filter((k) => !(k in copy));
    const unknown = keys.filter((k) => !(k in COPY.en));
    assert.deepEqual(missing, [], `${lang} is missing keys`);
    assert.deepEqual(unknown, [], `${lang} has unknown keys`);
    for (const k of enKeys) {
      const value = copy[k];
      assert.ok(typeof value === 'string' && value.trim().length > 0, `${lang}.${k} is empty`);
      assert.equal(placeholders(value), placeholders(COPY.en[k]), `${lang}.${k} placeholders differ`);
    }
  }
});

test('i18n: a missing key falls back to English', () => {
  for (const { code } of LANGUAGES) {
    const t = getCopy(code);
    for (const k of enKeys) assert.equal(typeof t[k], 'string', `${code}.${k}`);
  }
});

test('i18n: the picker lists every language and RTL is Arabic-script only', () => {
  const codes = LANGUAGES.map((l) => l.code);
  for (const lang of Object.keys(EXTRA_COPY)) assert.ok(codes.includes(lang as never), lang);
  assert.equal(isRtl('ar'), true);
  assert.equal(isRtl('en'), false);
  assert.equal(isRtl('ur'), true);
});

test('privacy policy: every language has the same sections and stays a draft', () => {
  const en = PRIVACY_POLICY.en;
  for (const { code } of LANGUAGES) {
    const p = PRIVACY_POLICY[code];
    assert.ok(p, code);
    assert.equal(p.sections.length, en.sections.length, `${code} section count`);
    p.sections.forEach((s, i) => assert.equal(s.body.length, en.sections[i].body.length, `${code} section ${i}`));
    assert.ok(p.updatedNote.length > 0, `${code} draft note`);
  }
});
