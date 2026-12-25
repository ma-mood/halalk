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
  PLACE_SUGGESTIONS_COLLECTION,
  SUGGESTION_RATE_LIMITS_COLLECTION,
  buildSuggestionFields,
  parsePlaceSuggestion,
  suggestionToVerifiedFields,
  type PlaceSuggestion,
  type SuggestionFormInput,
  type SuggestionValidationError,
} from '../lib/placeSuggestions';
import { VERIFIED_PLACES_COLLECTION } from '../lib/verifiedPlaces';

export type SubmitSuggestionResult =
  | { ok: true; id: string }
  | { ok: false; error: SuggestionValidationError | 'rate_limited' | 'no_session' | 'failed' };

function toIso(value: unknown): string {
  return value instanceof Timestamp ? value.toDate().toISOString() : '';
}

/** Sends a suggestion as "pending". One per user per minute (enforced by the rules too). */
export async function submitPlaceSuggestion(input: SuggestionFormInput): Promise<SubmitSuggestionResult> {
  const built = buildSuggestionFields(input);
  if (!built.ok) return { ok: false, error: built.error };

  const { user } = await ensureAnonymousOrSignedInUser();
  if (!user) return { ok: false, error: 'no_session' };

  try {
    const rateRef = doc(db, SUGGESTION_RATE_LIMITS_COLLECTION, user.uid);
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
    const ref = doc(db, PLACE_SUGGESTIONS_COLLECTION, `${user.uid}_${nextCount}`); // one per send, required by the rules
    const batch = writeBatch(db);
    batch.set(rateRef, { uid: user.uid, submissionCount: nextCount, lastSubmittedAt: serverTimestamp() });
    batch.set(ref, {
      ...built.fields,
      suggestedByUid: user.uid,
      status: 'pending',
      createdAt: serverTimestamp(),
    });
    await batch.commit();
    return { ok: true, id: ref.id };
  } catch (error) {
    console.warn('Suggestion not sent:', error);
    return { ok: false, error: 'failed' };
  }
}

/** Admin only: pending suggestions, newest first. */
export async function listPendingSuggestions(max = 100): Promise<PlaceSuggestion[]> {
  const snap = await getDocs(
    query(collection(db, PLACE_SUGGESTIONS_COLLECTION), where('status', '==', 'pending'), limit(max))
  );
  return snap.docs
    .map((d) => parsePlaceSuggestion(d.id, d.data(), toIso(d.data().createdAt)))
    .filter((s): s is PlaceSuggestion => s !== null)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** Admin only: copy into verifiedPlaces and mark approved, in one batch. Returns the new place id. */
export async function approveSuggestion(s: PlaceSuggestion): Promise<string> {
  const user = auth.currentUser;
  if (!user) throw new Error('not signed in');
  const placeRef = doc(collection(db, VERIFIED_PLACES_COLLECTION));
  const batch = writeBatch(db);
  batch.set(placeRef, {
    ...suggestionToVerifiedFields(s),
    createdByUid: user.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, PLACE_SUGGESTIONS_COLLECTION, s.id), {
    status: 'approved',
    approvedPlaceId: placeRef.id,
    reviewedByUid: user.uid,
    reviewedAt: serverTimestamp(),
  });
  await batch.commit();
  return placeRef.id;
}

/** Admin only: reject (nothing becomes public). */
export async function rejectSuggestion(id: string): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('not signed in');
  await updateDoc(doc(db, PLACE_SUGGESTIONS_COLLECTION, id), {
    status: 'rejected',
    reviewedByUid: user.uid,
    reviewedAt: serverTimestamp(),
  });
}
