/**
 * Validation for user reports (label photo + reason + note). Mirrors the
 * limits enforced by `isValidReport` in firestore.rules, so the user sees a
 * clear message instead of a silent permission error.
 */

export const REPORT_REASONS = ['wrong_verdict', 'ingredients_changed', 'halal_logo', 'other'] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];

export const REPORT_NOTE_MAX = 500;
/** Firestore documents are capped at 1 MiB; keep the photo well under it. */
export const REPORT_PHOTO_MAX_CHARS = 900_000;
export const REPORT_PHOTO_PREFIX = 'data:image/jpeg;base64,';

export type ReportValidationError = 'bad_barcode' | 'bad_reason' | 'note_too_long' | 'photo_too_large' | 'photo_bad_format' | 'empty';

export interface ReportInput {
  barcode: string;
  reason: string;
  note: string;
  photo: string;
}

export function validateReportInput(input: ReportInput): ReportValidationError | null {
  if (!/^[a-zA-Z0-9_-]{4,64}$/.test(input.barcode)) return 'bad_barcode';
  if (!(REPORT_REASONS as readonly string[]).includes(input.reason)) return 'bad_reason';
  if (input.note.length > REPORT_NOTE_MAX) return 'note_too_long';
  if (input.photo) {
    if (input.photo.length > REPORT_PHOTO_MAX_CHARS) return 'photo_too_large';
    if (!input.photo.startsWith(REPORT_PHOTO_PREFIX) || !/^[A-Za-z0-9+/=]+$/.test(input.photo.slice(REPORT_PHOTO_PREFIX.length))) {
      return 'photo_bad_format';
    }
  }
  if (!input.photo && !input.note.trim()) return 'empty';
  return null;
}
