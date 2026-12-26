import {
  EmailAuthProvider,
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  deleteUser,
  linkWithCredential,
  linkWithPopup,
  sendEmailVerification,
  signInWithCredential,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  updateProfile,
  type User,
} from 'firebase/auth';
import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { auth, db, googleProvider } from '../firebase';
import {
  USER_PROFILES_COLLECTION,
  cleanEmail, authErrorKind,
  buildProfileFields,
  type AuthErrorKind,
  type UserProfile,
} from '../lib/userProfile';

export type AccountResult = { ok: true } | { ok: false; error: AuthErrorKind };

function errorCode(err: unknown): string {
  return typeof err === 'object' && err !== null && 'code' in err ? String((err as { code: unknown }).code) : '';
}

function fail(err: unknown): AccountResult {
  console.warn('Account action failed:', errorCode(err) || err);
  return { ok: false, error: authErrorKind(errorCode(err)) };
}

function toIso(value: unknown): string {
  return value instanceof Timestamp ? value.toDate().toISOString() : '';
}

/** A real account = signed in with email/password or Google (not the silent anonymous session). */
export function isRealAccount(user: User | null): user is User {
  return Boolean(user && !user.isAnonymous && user.email);
}

/** Creates the profile doc if missing; refreshes the token first so the rules see the email. */
async function ensureProfile(user: User, displayName: string, updatesConsent: boolean): Promise<void> {
  await user.getIdToken(true);
  const ref = doc(db, USER_PROFILES_COLLECTION, user.uid);
  const snap = await getDoc(ref);
  if (snap.exists()) return;
  await setDoc(ref, {
    uid: user.uid,
    ...buildProfileFields({ displayName, email: user.email ?? '', updatesConsent }),
    emailVerified: user.emailVerified === true,
    consentUpdatedAt: serverTimestamp(),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
}

/**
 * Email sign-up. If the visitor already has the silent anonymous session, it is
 * upgraded (linked) so their uid, reports and suggestions stay theirs.
 */
export async function signUpWithEmail(input: {
  displayName: string;
  email: string;
  password: string;
  updatesConsent: boolean;
}): Promise<AccountResult> {
  try {
    const email = input.email.trim();
    const current = auth.currentUser;
    let user: User;
    if (current?.isAnonymous) {
      user = (await linkWithCredential(current, EmailAuthProvider.credential(email, input.password))).user;
    } else {
      user = (await createUserWithEmailAndPassword(auth, email, input.password)).user;
    }
    if (input.displayName.trim()) await updateProfile(user, { displayName: input.displayName.trim() });
    void sendEmailVerification(user).catch(() => {});
    await ensureProfile(user, input.displayName, input.updatesConsent);
    return { ok: true };
  } catch (err) {
    return fail(err);
  }
}

export async function signInWithEmail(email: string, password: string): Promise<AccountResult> {
  try {
    await signInWithEmailAndPassword(auth, cleanEmail(email), password);
    return { ok: true };
  } catch (err) {
    return fail(err);
  }
}

/** Emails a link to choose a new password. Firebase does not say whether the address exists. */
export async function sendPasswordReset(email: string, lang: string): Promise<AccountResult> {
  try {
    auth.languageCode = lang;
    await sendPasswordResetEmail(auth, cleanEmail(email), { url: window.location.href });
    return { ok: true };
  } catch (err) {
    return fail(err);
  }
}

/**
 * Google sign-in (as already configured). Links the anonymous session when
 * possible; if that Google account already exists, signs into it instead.
 * The consent box only applies when a new profile is created.
 */
export async function continueWithGoogle(updatesConsent: boolean): Promise<AccountResult> {
  try {
    const current = auth.currentUser;
    let user: User;
    if (current?.isAnonymous) {
      try {
        user = (await linkWithPopup(current, googleProvider)).user;
      } catch (err) {
        if (!errorCode(err).includes('credential-already-in-use')) throw err;
        const cred = GoogleAuthProvider.credentialFromError(err as never);
        if (!cred) throw err;
        user = (await signInWithCredential(auth, cred)).user;
      }
    } else {
      user = (await signInWithPopup(auth, googleProvider)).user;
    }
    await ensureProfile(user, user.displayName ?? '', updatesConsent);
    return { ok: true };
  } catch (err) {
    return fail(err);
  }
}

export async function loadMyProfile(user: User): Promise<UserProfile | null> {
  const snap = await getDoc(doc(db, USER_PROFILES_COLLECTION, user.uid));
  if (!snap.exists()) return null;
  const d = snap.data();
  return {
    uid: user.uid,
    displayName: String(d.displayName ?? ''),
    email: String(d.email ?? ''),
    emailVerified: d.emailVerified === true,
    updatesConsent: d.updatesConsent === true,
    consentUpdatedAt: toIso(d.consentUpdatedAt),
    privacyPolicyVersion: String(d.privacyPolicyVersion ?? ''),
    createdAt: toIso(d.createdAt),
  };
}

/** Turns the updates consent on or off (creates the profile if an older Google login has none). */
export async function setUpdatesConsent(user: User, consent: boolean): Promise<AccountResult> {
  try {
    await user.reload();
    await user.getIdToken(true);
    const ref = doc(db, USER_PROFILES_COLLECTION, user.uid);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await ensureProfile(user, user.displayName ?? '', consent);
      return { ok: true };
    }
    await updateDoc(ref, {
      updatesConsent: consent,
      consentUpdatedAt: serverTimestamp(),
      emailVerified: user.emailVerified === true,
      email: (user.email ?? '').toLowerCase(),
      updatedAt: serverTimestamp(),
    });
    return { ok: true };
  } catch (err) {
    return fail(err);
  }
}

/**
 * Deletes the profile and the login. Firebase asks for a recent sign-in before
 * deleting; then we return 'recent_login' and the user signs in again first.
 * Reports and suggestions already sent stay (they hold no email).
 */
export async function deleteMyAccount(user: User): Promise<AccountResult> {
  const lastSignIn = Date.parse(user.metadata.lastSignInTime ?? '');
  if (!Number.isFinite(lastSignIn) || Date.now() - lastSignIn > 4 * 60 * 1000) {
    // Ask for a fresh sign-in before deleting anything, so nothing is half-deleted.
    return { ok: false, error: 'recent_login' };
  }
  try {
    await deleteDoc(doc(db, USER_PROFILES_COLLECTION, user.uid));
    await deleteUser(user);
    return { ok: true };
  } catch (err) {
    return fail(err);
  }
}

/** Admin only: users who opted in to updates (the rules refuse anyone else). */
export async function listOptedInProfiles(): Promise<UserProfile[]> {
  const snap = await getDocs(
    query(collection(db, USER_PROFILES_COLLECTION), where('updatesConsent', '==', true), limit(5000))
  );
  return snap.docs.map((s) => {
    const d = s.data();
    return {
      uid: s.id,
      displayName: String(d.displayName ?? ''),
      email: String(d.email ?? ''),
      emailVerified: d.emailVerified === true,
      updatesConsent: d.updatesConsent === true,
      consentUpdatedAt: toIso(d.consentUpdatedAt),
      privacyPolicyVersion: String(d.privacyPolicyVersion ?? ''),
      createdAt: toIso(d.createdAt),
    };
  });
}
