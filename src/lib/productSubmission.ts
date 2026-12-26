/**
 * Products sent by users for review (pure logic, no Firebase).
 * Stored as "pending" in `productSubmissions`, readable by the admin only.
 * A user never sends a verdict: the admin sets it when approving, and only
 * then is the product written to the public `products` collection.
 */
import { REPORT_PHOTO_MAX_CHARS, REPORT_PHOTO_PREFIX } from './reportValidation';
import type { VerdictType } from '../types/halal';

export const PRODUCT_SUBMISSIONS_COLLECTION = 'productSubmissions';
export const PRODUCT_RATE_LIMITS_COLLECTION = 'productSubmissionRateLimits';

export const PRODUCT_SUBMISSION_LIMITS = { name: 200, ingredients: 3000 } as const;

export interface ProductSubmissionInput {
  barcode: string;
  name: string;
  ingredientsText: string;
  /** JPEG data URL of the ingredients label, or ''. */
  photo: string;
}

export interface ProductSubmission extends ProductSubmissionInput {
  id: string;
  createdAt: string;
}

export type ProductSubmissionError = 'bad_barcode' | 'name_required' | 'too_long' | 'bad_photo' | 'empty';

/** 8, 12, 13 or 14 digits; for 12 to 14 the last digit must match, which catches typing mistakes. */
export function isValidProductBarcode(code: string): boolean {
  if (!/^([0-9]{8}|[0-9]{12,14})$/.test(code)) return false;
  if (code.length === 8) return true;
  const digits = [...code].map(Number);
  const check = digits.pop()!;
  const sum = digits.reverse().reduce((acc, d, i) => acc + d * (i % 2 === 0 ? 3 : 1), 0);
  return (10 - (sum % 10)) % 10 === check;
}

/** Mirrors the Firestore rules so the user gets a clear message. */
export function buildProductSubmission(
  input: ProductSubmissionInput
): { ok: true; fields: ProductSubmissionInput } | { ok: false; error: ProductSubmissionError } {
  const barcode = input.barcode.normalize('NFKC').replace(/[\s-]+/g, '');
  if (!isValidProductBarcode(barcode)) return { ok: false, error: 'bad_barcode' };
  const name = input.name.trim();
  if (!name) return { ok: false, error: 'name_required' };
  const ingredientsText = input.ingredientsText.trim();
  if (name.length > PRODUCT_SUBMISSION_LIMITS.name || ingredientsText.length > PRODUCT_SUBMISSION_LIMITS.ingredients) {
    return { ok: false, error: 'too_long' };
  }
  const { photo } = input;
  if (photo && !isSafePhoto(photo)) return { ok: false, error: 'bad_photo' };
  if (!photo && !ingredientsText) return { ok: false, error: 'empty' };
  return { ok: true, fields: { barcode, name, ingredientsText, photo } };
}

function isSafePhoto(photo: string): boolean {
  return (
    photo.length <= REPORT_PHOTO_MAX_CHARS &&
    photo.startsWith(REPORT_PHOTO_PREFIX) &&
    /^[A-Za-z0-9+/=]+$/.test(photo.slice(REPORT_PHOTO_PREFIX.length))
  );
}

export function parseProductSubmission(
  id: string,
  d: Record<string, unknown>,
  createdAt: string
): ProductSubmission | null {
  if (typeof d.barcode !== 'string' || typeof d.name !== 'string') return null;
  return {
    id,
    barcode: d.barcode,
    name: d.name,
    ingredientsText: typeof d.ingredients_text === 'string' ? d.ingredients_text : '',
    photo: typeof d.photo === 'string' && isSafePhoto(d.photo) ? d.photo : '',
    createdAt,
  };
}

const STRICTNESS: Record<VerdictType, number> = {
  halal: 0,
  suspicious_low: 1,
  unknown: 1,
  suspicious_high: 2,
  haram: 3,
};

/** True when the admin is about to publish something milder than the automatic check found. */
export function isSofterVerdict(chosen: VerdictType, automatic: VerdictType): boolean {
  return STRICTNESS[chosen] < STRICTNESS[automatic];
}
