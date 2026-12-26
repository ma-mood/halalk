import {
  Timestamp,
  collection,
  deleteField,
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
  PRODUCT_RATE_LIMITS_COLLECTION,
  PRODUCT_SUBMISSIONS_COLLECTION,
  buildProductSubmission,
  parseProductSubmission,
  type ProductSubmission,
  type ProductSubmissionError,
  type ProductSubmissionInput,
} from '../lib/productSubmission';
import type { JudgmentResult, VerdictType } from '../types/halal';
import { sanitizeProductForFirestore } from './productCache';

export type SubmitProductResult =
  | { ok: true; id: string }
  | { ok: false; error: ProductSubmissionError | 'already_listed' | 'rate_limited' | 'no_session' | 'failed' };

/** Sends a product as "pending". One per user per minute (enforced by the rules too). */
export async function submitProduct(input: ProductSubmissionInput): Promise<SubmitProductResult> {
  const built = buildProductSubmission(input);
  if (!built.ok) return { ok: false, error: built.error };
  const { fields } = built;

  try {
    // Checked before creating an anonymous ID; the rules check it again.
    if ((await getDoc(doc(db, 'products', fields.barcode))).exists()) {
      return { ok: false, error: 'already_listed' };
    }
    const { user } = await ensureAnonymousOrSignedInUser();
    if (!user) return { ok: false, error: 'no_session' };

    const rateRef = doc(db, PRODUCT_RATE_LIMITS_COLLECTION, user.uid);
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
    const ref = doc(db, PRODUCT_SUBMISSIONS_COLLECTION, `${user.uid}_${nextCount}`); // one per send, required by the rules
    const batch = writeBatch(db);
    batch.set(rateRef, { uid: user.uid, submissionCount: nextCount, lastSubmittedAt: serverTimestamp() });
    batch.set(ref, {
      barcode: fields.barcode,
      name: fields.name,
      ingredients_text: fields.ingredientsText,
      photo: fields.photo,
      submittedByUid: user.uid,
      status: 'pending',
      created_at: serverTimestamp(),
    });
    await batch.commit();
    return { ok: true, id: ref.id };
  } catch (error) {
    console.warn('Product not sent:', error);
    return { ok: false, error: 'failed' };
  }
}

/** Admin only: products waiting for review, newest first. Photos are large, so a few at a time. */
export async function listPendingProducts(max = 20): Promise<ProductSubmission[]> {
  const snap = await getDocs(
    query(collection(db, PRODUCT_SUBMISSIONS_COLLECTION), where('status', '==', 'pending'), limit(max))
  );
  return snap.docs
    .map((d) => {
      const at = d.data().created_at;
      return parseProductSubmission(d.id, d.data(), at instanceof Timestamp ? at.toDate().toISOString() : '');
    })
    .filter((p): p is ProductSubmission => p !== null)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** What a review writes on the submission. The photo is erased: it is no longer needed. */
function reviewFields(uid: string, status: 'approved' | 'rejected') {
  return { status, photo: '', reviewedByUid: uid, reviewed_at: serverTimestamp() };
}

/** Admin only: publishes the product with the admin's verdict and closes the submission, in one batch. */
export async function approveProduct(
  submission: ProductSubmission,
  params: { name: string; judgment: JudgmentResult; verdict: VerdictType }
): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('not signed in');
  const { judgment } = params;
  const productRef = doc(db, 'products', submission.barcode);
  const { createdByUid, barcode, ...content } = sanitizeProductForFirestore(
    {
      barcode: submission.barcode,
      name_ja: params.name,
      name_en: '',
      manufacturer: '',
      ingredients: judgment.ingredients,
      allergen_notices: judgment.allergen_notices,
      verdict: params.verdict,
      verdict_details: judgment.verdict_details,
      source: 'user_photo',
      verified_count: 0,
      report_count: 0,
      status: 'unverified',
      halal_logo_detected: false,
      halal_logo_text: '',
    },
    user.uid
  );
  const exists = (await getDoc(productRef)).exists();
  const batch = writeBatch(db);
  if (exists) {
    batch.update(productRef, {
      ...content,
      allergen_notices: content.allergen_notices ?? deleteField(),
      admin_reviewed: true,
      last_verified: serverTimestamp(),
    });
  } else {
    batch.set(productRef, {
      ...content,
      barcode,
      createdByUid,
      admin_reviewed: true,
      created_at: serverTimestamp(),
      last_verified: serverTimestamp(),
    });
  }
  batch.update(doc(db, PRODUCT_SUBMISSIONS_COLLECTION, submission.id), reviewFields(user.uid, 'approved'));
  await batch.commit();
}

/** Admin only: reject (nothing becomes public). */
export async function rejectProduct(id: string): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('not signed in');
  await updateDoc(doc(db, PRODUCT_SUBMISSIONS_COLLECTION, id), reviewFields(user.uid, 'rejected'));
}
