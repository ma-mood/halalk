import {
  Timestamp,
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, ensureAnonymousOrSignedInUser } from '../firebase';
import {
  REPORT_PHOTO_MAX_CHARS,
  type ReportReason,
  type ReportValidationError,
  validateReportInput,
} from '../lib/reportValidation';
import type { VerdictType } from '../types/halal';

export interface ProductReport {
  id: string;
  barcode: string;
  reason: ReportReason;
  note: string;
  photo: string;
  product_verdict: VerdictType;
  reporterUid: string;
  status: 'open' | 'accepted' | 'rejected';
  created_at: string;
  admin_note?: string;
}

export type SubmitReportResult =
  | { ok: true; id: string }
  | { ok: false; error: ReportValidationError | 'rate_limited' | 'no_session' | 'failed' };

/**
 * Shrinks a photo to a JPEG data URL small enough for a Firestore document.
 * Starts at 1280px / quality 0.7 and steps down until it fits.
 */
export async function compressPhotoToJpegDataUrl(file: Blob): Promise<string> {
  const bitmap = await createImageBitmap(file);
  try {
    for (const [maxSide, quality] of [
      [1280, 0.7],
      [1024, 0.6],
      [800, 0.55],
      [640, 0.5],
    ] as const) {
      const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const ctx = canvas.getContext('2d');
      if (!ctx) break;
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL('image/jpeg', quality);
      if (dataUrl.length <= REPORT_PHOTO_MAX_CHARS) return dataUrl;
    }
  } finally {
    bitmap.close();
  }
  throw new Error('photo_too_large');
}

/** Files a report. One report per user per minute (enforced by the rules too). */
export async function submitProductReport(params: {
  barcode: string;
  reason: ReportReason;
  note: string;
  photo: string;
  productVerdict: VerdictType;
}): Promise<SubmitReportResult> {
  const input = {
    barcode: params.barcode.trim(),
    reason: params.reason,
    note: params.note.trim(),
    photo: params.photo,
  };
  const invalid = validateReportInput(input);
  if (invalid) return { ok: false, error: invalid };

  const { user } = await ensureAnonymousOrSignedInUser();
  if (!user) return { ok: false, error: 'no_session' };

  try {
    const rateRef = doc(db, 'reportRateLimits', user.uid);
    const rateSnap = await getDoc(rateRef);
    let nextCount = 1;
    if (rateSnap.exists()) {
      const data = rateSnap.data();
      nextCount = Number(data.submissionCount ?? 0) + 1;
      const last = data.lastSubmittedAt;
      if (last instanceof Timestamp && Date.now() - last.toMillis() < 60_000) {
        return { ok: false, error: 'rate_limited' };
      }
    }

    const reportRef = doc(db, 'reports', `${user.uid}_${nextCount}`); // one per send, required by the rules
    const batch = writeBatch(db);
    batch.set(rateRef, { uid: user.uid, submissionCount: nextCount, lastSubmittedAt: serverTimestamp() });
    batch.set(reportRef, {
      barcode: input.barcode,
      reason: input.reason,
      note: input.note,
      photo: input.photo,
      product_verdict: params.productVerdict,
      reporterUid: user.uid,
      status: 'open',
      created_at: serverTimestamp(),
    });
    await batch.commit();
    return { ok: true, id: reportRef.id };
  } catch (error) {
    console.warn('Report not sent:', error);
    return { ok: false, error: 'failed' };
  }
}

/** True when the signed-in account carries the `admin: true` custom claim. */
export async function isCurrentUserAdmin(): Promise<boolean> {
  const user = auth.currentUser;
  if (!user || user.isAnonymous) return false;
  try {
    const token = await user.getIdTokenResult();
    return token.claims.admin === true;
  } catch {
    return false;
  }
}

function toIso(value: unknown): string {
  return value instanceof Timestamp ? value.toDate().toISOString() : '';
}

/** Admin only: open reports, newest first (sorted here to avoid a composite index). */
export async function listOpenReports(max = 50): Promise<ProductReport[]> {
  const snap = await getDocs(query(collection(db, 'reports'), where('status', '==', 'open'), limit(max)));
  return snap.docs
    .map((d) => {
      const data = d.data();
      return {
        id: d.id,
        barcode: String(data.barcode ?? ''),
        reason: data.reason as ReportReason,
        note: String(data.note ?? ''),
        photo: String(data.photo ?? ''),
        product_verdict: data.product_verdict as VerdictType,
        reporterUid: String(data.reporterUid ?? ''),
        status: data.status,
        created_at: toIso(data.created_at),
      } satisfies ProductReport;
    })
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
}

/** Admin only: mark a report as accepted or rejected. */
export async function reviewReport(
  reportId: string,
  status: 'accepted' | 'rejected',
  adminNote = ''
): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('not signed in');
  await updateDoc(doc(db, 'reports', reportId), {
    status,
    admin_note: adminNote.slice(0, 500),
    reviewedByUid: user.uid,
    reviewed_at: serverTimestamp(),
  });
}
