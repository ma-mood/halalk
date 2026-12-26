/**
 * Optional accounts (pure logic, no Firebase).
 * Profile doc: `userProfiles/{uid}`, readable/writable by its owner only; the
 * admin can list profiles that opted in to updates (for a CSV export).
 */

export const USER_PROFILES_COLLECTION = 'userProfiles';

/** Bump when the privacy policy text changes, so we know what each user agreed to. */
export const PRIVACY_POLICY_VERSION = '2026-12-26.2';

export const PROFILE_LIMITS = { displayName: 80, email: 254 } as const;
export const PASSWORD_MIN_LENGTH = 8;

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  emailVerified: boolean;
  updatesConsent: boolean;
  consentUpdatedAt: string;
  privacyPolicyVersion: string;
  createdAt: string;
}

export type AccountFormError =
  | 'email_invalid'
  | 'password_short'
  | 'name_too_long';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Drops spaces and the invisible marks that Arabic keyboards and copy-paste add. */
export function cleanEmail(raw: string): string {
  return raw.replace(/[\s\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g, '');
}

export function isValidEmail(email: string): boolean {
  const e = cleanEmail(email);
  return e.length <= PROFILE_LIMITS.email && EMAIL_RE.test(e);
}

/** Checks the sign-up / sign-in form before calling Firebase. */
export function validateAccountForm(input: {
  mode: 'signup' | 'signin';
  email: string;
  password: string;
  displayName?: string;
}): AccountFormError | null {
  if (!isValidEmail(input.email)) return 'email_invalid';
  if (input.mode === 'signup') {
    if (input.password.length < PASSWORD_MIN_LENGTH) return 'password_short';
    if ((input.displayName ?? '').trim().length > PROFILE_LIMITS.displayName) return 'name_too_long';
  } else if (!input.password) {
    return 'password_short';
  }
  return null;
}

/** Fields written on profile creation (timestamps added by the service). */
export function buildProfileFields(input: { displayName: string; email: string; updatesConsent: boolean }) {
  return {
    displayName: input.displayName.trim().slice(0, PROFILE_LIMITS.displayName),
    email: input.email.trim().toLowerCase(),
    updatesConsent: input.updatesConsent === true,
    privacyPolicyVersion: PRIVACY_POLICY_VERSION,
  };
}

export type AuthErrorKind =
  | 'email_in_use'
  | 'wrong_credentials'
  | 'weak_password'
  | 'popup_closed'
  | 'recent_login'
  | 'provider_disabled'
  | 'network'
  | 'too_many'
  | 'unknown';

/** Maps Firebase Auth error codes to a short message kind. */
export function authErrorKind(code: string): AuthErrorKind {
  if (code.includes('email-already-in-use') || code.includes('credential-already-in-use')) return 'email_in_use';
  if (
    code.includes('wrong-password') ||
    code.includes('invalid-credential') ||
    code.includes('user-not-found') ||
    code.includes('invalid-login-credentials')
  ) {
    return 'wrong_credentials';
  }
  if (code.includes('weak-password')) return 'weak_password';
  if (code.includes('popup-closed') || code.includes('cancelled-popup') || code.includes('popup-blocked')) {
    return 'popup_closed';
  }
  if (code.includes('requires-recent-login')) return 'recent_login';
  if (code.includes('operation-not-allowed') || code.includes('admin-restricted')) return 'provider_disabled';
  if (code.includes('too-many-requests')) return 'too_many';
  if (code.includes('network')) return 'network';
  return 'unknown';
}

function csvCell(value: string): string {
  // Neutralise spreadsheet formulas and quote every cell.
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return `"${safe.replace(/"/g, '""')}"`;
}

/** CSV of users who opted in to updates (admin export). Others are skipped even if passed in. */
export function profilesToCsv(profiles: UserProfile[]): string {
  const header = ['email', 'email_verified', 'display_name', 'consent_updated_at', 'privacy_policy_version'];
  const rows = profiles
    .filter((p) => p.updatesConsent)
    .map((p) => [p.email, p.emailVerified ? 'yes' : 'no', p.displayName, p.consentUpdatedAt, p.privacyPolicyVersion].map(csvCell).join(','));
  return [header.join(','), ...rows].join('\r\n') + '\r\n';
}
