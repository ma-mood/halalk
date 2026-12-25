import {
  Timestamp,
  addDoc,
  collection,
  deleteField,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { auth, db } from '../firebase';
import {
  VERIFIED_PLACES_COLLECTION,
  parseVerifiedPlace,
  type VerifiedPlace,
  type VerifiedPlaceFields,
} from '../lib/verifiedPlaces';

const LOCAL_CACHE_KEY = 'halalk_verified_places_v1';

function toIso(value: unknown): string {
  return value instanceof Timestamp ? value.toDate().toISOString() : '';
}

function readCache(): VerifiedPlace[] {
  try {
    const raw = localStorage.getItem(LOCAL_CACHE_KEY);
    const parsed = raw ? (JSON.parse(raw) as VerifiedPlace[]) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeCache(places: VerifiedPlace[]) {
  try {
    localStorage.setItem(LOCAL_CACHE_KEY, JSON.stringify(places));
  } catch {
    // Ignore storage quota errors
  }
}

/** Last list we downloaded, so the home page and map have something offline. */
export function getCachedVerifiedPlaces(): VerifiedPlace[] {
  return readCache();
}

/**
 * Public: active "Verified by Halalk" entries. Falls back to the last saved
 * copy when offline. (The query must filter on active == true: the rules
 * refuse a list that could include hidden entries.)
 */
export async function fetchActiveVerifiedPlaces(): Promise<VerifiedPlace[]> {
  try {
    const snap = await getDocs(
      query(collection(db, VERIFIED_PLACES_COLLECTION), where('active', '==', true), limit(200))
    );
    const places = snap.docs
      .map((d) => parseVerifiedPlace(d.id, d.data(), toIso(d.data().createdAt)))
      .filter((p): p is VerifiedPlace => p !== null);
    writeCache(places);
    return places;
  } catch {
    return readCache();
  }
}

/** Admin only: every entry, hidden ones included, newest first. */
export async function listAllVerifiedPlaces(): Promise<VerifiedPlace[]> {
  const snap = await getDocs(query(collection(db, VERIFIED_PLACES_COLLECTION), limit(500)));
  return snap.docs
    .map((d) => parseVerifiedPlace(d.id, d.data(), toIso(d.data().createdAt)))
    .filter((p): p is VerifiedPlace => p !== null)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** Admin only: create (no id) or replace the editable fields of an entry. */
export async function saveVerifiedPlace(fields: VerifiedPlaceFields, id?: string): Promise<string> {
  const user = auth.currentUser;
  if (!user) throw new Error('not signed in');
  if (id) {
    await updateDoc(doc(db, VERIFIED_PLACES_COLLECTION, id), {
      ...fields,
      // Clearing an optional field in the form removes it from the document.
      link: fields.link ?? deleteField(),
      phone: fields.phone ?? deleteField(),
      updatedAt: serverTimestamp(),
    });
    return id;
  }
  const ref = await addDoc(collection(db, VERIFIED_PLACES_COLLECTION), {
    ...fields,
    createdByUid: user.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return ref.id;
}

/** Admin only: hide or show an entry without deleting it. */
export async function setVerifiedPlaceActive(id: string, active: boolean): Promise<void> {
  await updateDoc(doc(db, VERIFIED_PLACES_COLLECTION, id), { active, updatedAt: serverTimestamp() });
}
