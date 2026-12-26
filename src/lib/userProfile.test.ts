import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  cleanEmail,
  PRIVACY_POLICY_VERSION,
  authErrorKind,
  buildProfileFields,
  isValidEmail,
  profilesToCsv,
  validateAccountForm,
  type UserProfile,
} from './userProfile';

test('accounts: email and password checks', () => {
  assert.equal(isValidEmail('a@b.co'), true);
  assert.equal(isValidEmail('not-an-email'), false);
  assert.equal(validateAccountForm({ mode: 'signup', email: 'a@b.co', password: '1234567' }), 'password_short');
  assert.equal(validateAccountForm({ mode: 'signup', email: 'a@b.co', password: '12345678' }), null);
  assert.equal(validateAccountForm({ mode: 'signin', email: 'a@b.co', password: 'x' }), null);
  assert.equal(validateAccountForm({ mode: 'signin', email: 'bad', password: 'x' }), 'email_invalid');
  assert.equal(
    validateAccountForm({ mode: 'signup', email: 'a@b.co', password: '12345678', displayName: 'x'.repeat(81) }),
    'name_too_long'
  );
});

test('accounts: consent is only true when explicitly given', () => {
  const off = buildProfileFields({ displayName: ' Sara ', email: ' A@B.co ', updatesConsent: false });
  assert.deepEqual(off, { displayName: 'Sara', email: 'a@b.co', updatesConsent: false, privacyPolicyVersion: PRIVACY_POLICY_VERSION });
  const truthy = buildProfileFields({ displayName: '', email: 'a@b.co', updatesConsent: 'yes' as unknown as boolean });
  assert.equal(truthy.updatesConsent, false);
});

test('accounts: Firebase error codes map to friendly kinds', () => {
  assert.equal(authErrorKind('auth/email-already-in-use'), 'email_in_use');
  assert.equal(authErrorKind('auth/credential-already-in-use'), 'email_in_use');
  assert.equal(authErrorKind('auth/invalid-credential'), 'wrong_credentials');
  assert.equal(authErrorKind('auth/popup-closed-by-user'), 'popup_closed');
  assert.equal(authErrorKind('auth/requires-recent-login'), 'recent_login');
  assert.equal(authErrorKind('auth/operation-not-allowed'), 'provider_disabled');
  assert.equal(authErrorKind('auth/something-else'), 'unknown');
});

test('accounts: CSV export lists opted-in users only and neutralises formulas', () => {
  const p = (email: string, consent: boolean, name = ''): UserProfile => ({
    uid: email,
    displayName: name,
    email,
    emailVerified: true,
    updatesConsent: consent,
    consentUpdatedAt: '2026-12-08T00:00:00.000Z',
    privacyPolicyVersion: PRIVACY_POLICY_VERSION,
    createdAt: '',
  });
  const csv = profilesToCsv([p('a@b.co', true, 'Sara "A"'), p('no@b.co', false), p('c@d.co', true, '=HYPERLINK("x")')]);
  const lines = csv.trim().split('\r\n');
  assert.equal(lines.length, 3);
  assert.equal(lines[0], 'email,email_verified,display_name,consent_updated_at,privacy_policy_version');
  assert.ok(lines[1].includes('"Sara ""A"""'));
  assert.ok(!csv.includes('no@b.co'));
  assert.ok(lines[2].includes(`"'=HYPERLINK(""x"")"`));
});

test('sign-in email: hidden marks and spaces are dropped', () => {
  assert.equal(cleanEmail('\u200fa@b.co\u200e '), 'a@b.co');
  assert.equal(authErrorKind('auth/too-many-requests'), 'too_many');
});
