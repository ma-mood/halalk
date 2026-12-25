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
  PLACE_RATINGS_COLLECTION,
  RATING_RATE_LIMITS_COLLECTION,
  buildRatingFields,
  parsePlaceRating,
  ratingDocId,
  type PlaceRating,
  type RatingValidationError,
} from '../lib/placeRatings';

function toIso(value: unknown): string {
  return value instanceof Timestamp ? value.toDate().toISOString() : '';
}

function parseAll(docs: { id: string; data: () => Record<string, unknown> }[]): PlaceRating[] {
  return docs
    .map((d) => parsePlaceRating(d.id, d.data(), toIso(d.data().createdAt)))
    .filter((r): r is PlaceRating => r !== null);
}

/** Public: approved ratings of one verified place. */
export async function fetchApprovedRatings(placeId: string): Promise<PlaceRating[]> {
  const snap = await getDocs(
    query(
      collection(db, PLACE_RATINGS_COLLECTION),
      where('placeId', '==', placeId),
      where('status', '==', 'approved'),
      limit(300)
    )
  );
  return parseAll(snap.docs);
}

/** The current user's own rating for a place (null if none or no session yet). */
export async function fetchMyRating(placeId: string): Promise<PlaceRating | null> {
  // Looking at a place must not create an anonymous ID; only sending a rating does.
  await auth.authStateReady();
  const user = auth.currentUser;
  if (!user) return null;
  const snap = await getDoc(doc(db, PLACE_RATINGS_COLLECTION, ratingDocId(placeId, user.uid)));
  if (!snap.exists()) return null;
  return parsePlaceRating(snap.id, snap.data(), toIso(snap.data().createdAt));
}

export type SubmitRatingResult =
  | { ok: true; rating: PlaceRating }
  | { ok: false; error: RatingValidationError | 'rate_limited' | 'no_session' | 'failed' };

/** Creates or replaces the user's rating (one per place). At most one change per 30 s. */
export async function submitRating(placeId: string, stars: number, comment: string): Promise<SubmitRatingResult> {
  const built = buildRatingFields(stars, comment);
  if (!built.ok) return { ok: false, error: built.error };
  const { user } = await ensureAnonymousOrSignedInUser();
  if (!user) return { ok: false, error: 'no_session' };
  try {
    const rateRef = doc(db, RATING_RATE_LIMITS_COLLECTION, user.uid);
    const rateSnap = await getDoc(rateRef);
    let nextCount = 1;
    if (rateSnap.exists()) {
      const data = rateSnap.data();
      nextCount = Number(data.submissionCount ?? 0) + 1;
      const last = data.lastSubmittedAt;
      if (last instanceof Timestamp && Date.now() - last.toMillis() < 30_000) {
        return { ok: false, error: 'rate_limited' };
      }
    }
    const ref = doc(db, PLACE_RATINGS_COLLECTION, ratingDocId(placeId, user.uid));
    const existing = await getDoc(ref);
    const batch = writeBatch(db);
    batch.set(rateRef, { uid: user.uid, submissionCount: nextCount, lastSubmittedAt: serverTimestamp() });
    batch.set(ref, {
      placeId,
      uid: user.uid,
      ...built.fields,
      createdAt: existing.exists() ? existing.data().createdAt : serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    return {
      ok: true,
      rating: { id: ref.id, placeId, uid: user.uid, ...built.fields, createdAt: new Date().toISOString() },
    };
  } catch (error) {
    console.warn('Rating not saved:', error);
    return { ok: false, error: 'failed' };
  }
}

/** Admin only: ratings with a comment waiting for review. */
export async function listPendingRatings(): Promise<PlaceRating[]> {
  const snap = await getDocs(
    query(collection(db, PLACE_RATINGS_COLLECTION), where('status', '==', 'pending'), limit(200))
  );
  return parseAll(snap.docs).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** Admin only. */
export async function reviewRating(id: string, status: 'approved' | 'rejected'): Promise<void> {
  await updateDoc(doc(db, PLACE_RATINGS_COLLECTION, id), { status, reviewedAt: serverTimestamp() });
}
