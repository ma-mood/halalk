import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

interface FirebaseAppletConfig {
  projectId: string;
  firestoreDatabaseId: string;
}

const GOOGLE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

let cachedConfig: FirebaseAppletConfig | null = null;

export function getFirebaseServerConfig(): FirebaseAppletConfig {
  if (cachedConfig) return cachedConfig;
  const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
  const raw = JSON.parse(fs.readFileSync(configPath, 'utf8')) as FirebaseAppletConfig;
  cachedConfig = {
    projectId: raw.projectId,
    firestoreDatabaseId: raw.firestoreDatabaseId || '(default)',
  };
  return cachedConfig;
}

let cachedCerts: Record<string, string> = {};
let certsExpiresAt = 0;

async function getGooglePublicCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (certsExpiresAt > now && Object.keys(cachedCerts).length > 0) {
    return cachedCerts;
  }

  const res = await fetch(GOOGLE_CERTS_URL);
  if (!res.ok) {
    throw new Error(`Failed to fetch Google x509 certs: ${res.status}`);
  }
  const cacheControl = res.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const ttlMs = maxAgeMatch ? Math.max(60, Number(maxAgeMatch[1])) * 1000 : 3600_000;
  cachedCerts = (await res.json()) as Record<string, string>;
  certsExpiresAt = now + ttlMs;
  return cachedCerts;
}

function decodeBase64Url(segment: string): Buffer {
  const padded = segment.replace(/-/g, '+').replace(/_/g, '/');
  const mod = padded.length % 4;
  const pad = mod === 0 ? '' : '='.repeat(4 - mod);
  return Buffer.from(padded + pad, 'base64');
}

export interface VerifiedFirebaseToken {
  uid: string;
  isAnonymous: boolean;
}

/**
 * Verifies a Firebase Auth ID token using Google's public x509 certificates
 * (RS256 signature + iss/aud/exp/sub claims). Requires zero GCP IAM permissions.
 */
export async function verifyFirebaseIdToken(
  idToken: string
): Promise<VerifiedFirebaseToken | null> {
  const parts = idToken.split('.');
  if (parts.length !== 3) return null;

  const [headerB64, payloadB64, sigB64] = parts;
  let header: { alg?: string; kid?: string };
  let payload: {
    iss?: string;
    aud?: string;
    sub?: string;
    exp?: number;
    iat?: number;
    firebase?: { sign_in_provider?: string };
  };

  try {
    header = JSON.parse(decodeBase64Url(headerB64).toString('utf8'));
    payload = JSON.parse(decodeBase64Url(payloadB64).toString('utf8'));
  } catch {
    return null;
  }

  if (header.alg !== 'RS256' || !header.kid) return null;

  const { projectId } = getFirebaseServerConfig();
  const nowSec = Math.floor(Date.now() / 1000);
  if (
    payload.aud !== projectId ||
    payload.iss !== `https://securetoken.google.com/${projectId}` ||
    typeof payload.sub !== 'string' ||
    !payload.sub ||
    payload.sub.length > 128 ||
    typeof payload.exp !== 'number' ||
    payload.exp <= nowSec ||
    typeof payload.iat !== 'number' ||
    payload.iat > nowSec + 300
  ) {
    return null;
  }

  try {
    const certs = await getGooglePublicCerts();
    const cert = certs[header.kid];
    if (!cert) return null;

    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(`${headerB64}.${payloadB64}`);
    verifier.end();

    const sigBuf = decodeBase64Url(sigB64);
    if (!verifier.verify(cert, sigBuf)) return null;

    return {
      uid: payload.sub,
      isAnonymous: payload.firebase?.sign_in_provider === 'anonymous',
    };
  } catch {
    return null;
  }
}

/**
 * Reads `trial_usage/{uidHash}` via Firestore REST API using the user's own
 * verified Firebase ID token, governed strictly by `firestore.rules`.
 */
export async function readTrialCountFromFirestore(
  uidHash: string,
  idToken: string
): Promise<number | undefined> {
  try {
    const { projectId, firestoreDatabaseId } = getFirebaseServerConfig();
    const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      projectId
    )}/databases/${encodeURIComponent(
      firestoreDatabaseId
    )}/documents/trial_usage/${encodeURIComponent(uidHash)}`;

    const res = await fetch(url, {
      method: 'GET',
      headers: { Authorization: `Bearer ${idToken}` },
    });

    if (res.status === 404) return 0;
    if (!res.ok) return undefined;

    const doc = (await res.json()) as {
      fields?: { count?: { integerValue?: string } };
    };
    const rawCount = doc.fields?.count?.integerValue;
    const parsed = rawCount !== undefined ? Number(rawCount) : 0;
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
  } catch {
    return undefined;
  }
}

/**
 * Writes ONLY `{ uidHash, count }` to `trial_usage/{uidHash}` via Firestore REST API
 * using the caller's verified Firebase ID token.
 */
export async function writeTrialCountToFirestore(
  uidHash: string,
  count: number,
  idToken: string
): Promise<boolean> {
  try {
    const { projectId, firestoreDatabaseId } = getFirebaseServerConfig();
    const base = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      projectId
    )}/databases/${encodeURIComponent(
      firestoreDatabaseId
    )}/documents/trial_usage/${encodeURIComponent(uidHash)}`;

    const body = JSON.stringify({
      fields: {
        uidHash: { stringValue: uidHash },
        count: { integerValue: String(count) },
      },
    });

    const res = await fetch(base, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${idToken}`,
        'Content-Type': 'application/json',
      },
      body,
    });
    return res.ok;
  } catch {
    return false;
  }
}
