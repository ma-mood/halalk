import { initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  getAuth,
  signInAnonymously,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  getFirestore,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (
      error instanceof Error &&
      error.message.includes('the client is offline')
    ) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();

export async function signInWithGoogle() {
  return signInWithPopup(auth, googleProvider);
}

export async function signOutUser() {
  return signOut(auth);
}

const ANON_BLOCKED_SESSION_KEY = 'halalk_anon_blocked_v1';
let anonymousBlockedCached = false;
let pendingEnsureUser: Promise<{ user: User | null; anonymousBlocked: boolean }> | null = null;

function isAnonymousBlockedCached(): boolean {
  if (anonymousBlockedCached) return true;
  if (typeof window !== 'undefined') {
    try {
      if (window.sessionStorage.getItem(ANON_BLOCKED_SESSION_KEY) === '1') {
        anonymousBlockedCached = true;
        return true;
      }
    } catch {
      // Ignore storage errors
    }
  }
  return false;
}

function markAnonymousBlocked() {
  anonymousBlockedCached = true;
  if (typeof window !== 'undefined') {
    try {
      window.sessionStorage.setItem(ANON_BLOCKED_SESSION_KEY, '1');
    } catch {
      // Ignore storage errors
    }
  }
}

/**
 * Ensures there is a Firebase Auth session (reusing signed-in Google user or creating an anonymous UID)
 * for duplicate-vote prevention, trial tracking, and rate limiting on community places.
 */
export async function ensureAnonymousOrSignedInUser(): Promise<{
  user: User | null;
  anonymousBlocked: boolean;
}> {
  if (auth.currentUser) {
    return { user: auth.currentUser, anonymousBlocked: false };
  }
  if (isAnonymousBlockedCached()) {
    return { user: null, anonymousBlocked: true };
  }
  if (pendingEnsureUser) {
    return pendingEnsureUser;
  }

  pendingEnsureUser = (async () => {
    try {
      if (auth.currentUser) {
        return { user: auth.currentUser, anonymousBlocked: false };
      }
      const cred = await signInAnonymously(auth);
      return { user: cred.user, anonymousBlocked: false };
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code: unknown }).code)
          : '';
      if (
        code.includes('operation-not-allowed') ||
        code.includes('admin-restricted-operation')
      ) {
        markAnonymousBlocked();
        return { user: null, anonymousBlocked: true };
      }
      return { user: null, anonymousBlocked: false };
    } finally {
      pendingEnsureUser = null;
    }
  })();

  return pendingEnsureUser;
}


