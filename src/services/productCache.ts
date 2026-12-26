import {
  Timestamp,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import { computeCacheStatus, isCacheEntryStale } from '../lib/judge';
import type { CachedProduct, ScanHistoryItem } from '../types/halal';

const LOCAL_PRODUCTS_KEY = 'hcj_products_cache_v1';
const LOCAL_HISTORY_KEY = 'hcj_scan_history_v1';
const LOCAL_FAVORITES_KEY = 'hcj_favorites_v1';

function readLocalMap(): Record<string, CachedProduct> {
  try {
    const raw = localStorage.getItem(LOCAL_PRODUCTS_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Record<string, CachedProduct>;
  } catch {
    return {};
  }
}

function writeLocalMap(map: Record<string, CachedProduct>) {
  try {
    localStorage.setItem(LOCAL_PRODUCTS_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota issues
  }
}

function toIsoString(value: unknown): string {
  if (value instanceof Timestamp) {
    return value.toDate().toISOString();
  }
  if (value && typeof value === 'object' && 'toDate' in value && typeof (value as { toDate: () => Date }).toDate === 'function') {
    return (value as { toDate: () => Date }).toDate().toISOString();
  }
  if (typeof value === 'string') return value;
  return new Date().toISOString();
}

export function sanitizeProductForFirestore(
  product: Omit<CachedProduct, 'created_at' | 'last_verified' | 'storageBackend'>,
  uid: string
) {
  return {
    barcode: product.barcode.slice(0, 64),
    name_ja: (product.name_ja || '').slice(0, 200),
    name_en: (product.name_en || '').slice(0, 200),
    manufacturer: (product.manufacturer || '').slice(0, 200),
    ingredients: product.ingredients.slice(0, 100).map((ing) => ({
      ja: ing.ja.slice(0, 200),
      en: ing.en.slice(0, 200),
      ar: ing.ar.slice(0, 200),
      status: ing.status,
      matchType: ing.matchType,
      ...(ing.ruleId ? { ruleId: ing.ruleId } : {}),
      reason_ar: ing.reason_ar.slice(0, 300),
      reason_en: ing.reason_en.slice(0, 300),
    })),
    ...(product.allergen_notices && product.allergen_notices.length > 0
      ? {
          allergen_notices: product.allergen_notices.slice(0, 50).map((ing) => ({
            ja: ing.ja.slice(0, 200),
            en: ing.en.slice(0, 200),
            ar: ing.ar.slice(0, 200),
            status: ing.status,
            matchType: ing.matchType,
            ...(ing.ruleId ? { ruleId: ing.ruleId } : {}),
            reason_ar: ing.reason_ar.slice(0, 300),
            reason_en: ing.reason_en.slice(0, 300),
          })),
        }
      : {}),
    verdict: product.verdict,
    verdict_details: product.verdict_details.slice(0, 50).map((d) => d.slice(0, 200)),
    source: product.source,
    verified_count: Math.max(0, Math.min(1, Math.floor(product.verified_count))),
    report_count: 0,
    status: 'unverified' as const,
    halal_logo_detected: Boolean(product.halal_logo_detected),
    halal_logo_text: (product.halal_logo_text || '').slice(0, 200),
    createdByUid: uid,
  };
}

/**
 * SECURITY: only accounts with the `admin` custom claim may write product verdicts
 * to the shared Firestore cache (enforced by firestore.rules). Everyone else keeps
 * their result in the local cache only.
 */
async function currentUserIsAdmin(): Promise<boolean> {
  const user = auth.currentUser;
  if (!user) return false;
  try {
    const token = await user.getIdTokenResult();
    return token.claims.admin === true;
  } catch {
    return false;
  }
}

function isValidBarcodeId(barcode: string): boolean {
  return /^[a-zA-Z0-9_-]{4,64}$/.test(barcode);
}

export interface CacheLookupResult {
  product: CachedProduct | null;
  isStale: boolean;
}

/**
 * Always checks Firestore cache first (when barcode is valid), falling back to local cache.
 */
export async function getCachedProduct(barcode: string): Promise<CacheLookupResult> {
  const clean = barcode.trim();
  if (!isValidBarcodeId(clean)) {
    return { product: null, isStale: false };
  }

  // 1. Check Firestore community cache
  try {
    const docRef = doc(db, 'products', clean);
    const snap = await getDoc(docRef);
    if (snap.exists()) {
      const data = snap.data();
      const normalized: CachedProduct = {
        barcode: String(data.barcode || clean),
        name_ja: String(data.name_ja || ''),
        name_en: String(data.name_en || ''),
        manufacturer: String(data.manufacturer || ''),
        ingredients: Array.isArray(data.ingredients) ? data.ingredients : [],
        allergen_notices: Array.isArray(data.allergen_notices) ? data.allergen_notices : [],
        verdict: data.verdict,
        verdict_details: Array.isArray(data.verdict_details) ? data.verdict_details : [],
        source: data.source || 'openfoodfacts',
        verified_count: Number(data.verified_count ?? 0),
        report_count: Number(data.report_count ?? 0),
        last_verified: toIsoString(data.last_verified),
        created_at: toIsoString(data.created_at),
        status: computeCacheStatus(Number(data.verified_count ?? 0)),
        halal_logo_detected: Boolean(data.halal_logo_detected),
        halal_logo_text: data.halal_logo_text ? String(data.halal_logo_text) : '',
        admin_reviewed: data.admin_reviewed === true,
        createdByUid: data.createdByUid ? String(data.createdByUid) : undefined,
        storageBackend: 'firestore',
      };
      // Sync local mirror
      const local = readLocalMap();
      local[clean] = normalized;
      writeLocalMap(local);
      return {
        product: normalized,
        isStale: isCacheEntryStale(normalized.last_verified),
      };
    }
  } catch (err) {
    // If offline or transient error, fall back cleanly to local cache while logging non-offline permission errors
    if (err instanceof Error && err.message.toLowerCase().includes('permission')) {
      handleFirestoreError(err, OperationType.GET, `products/${clean}`);
    }
  }

  // 2. Local browser cache fallback
  const localMap = readLocalMap();
  const localEntry = localMap[clean];
  if (localEntry) {
    return {
      product: { ...localEntry, storageBackend: localEntry.storageBackend || 'local' },
      isStale: isCacheEntryStale(localEntry.last_verified),
    };
  }

  return { product: null, isStale: false };
}

export async function saveCachedProduct(
  productInput: Omit<CachedProduct, 'created_at' | 'last_verified' | 'storageBackend' | 'status'>
): Promise<CachedProduct> {
  const clean = productInput.barcode.trim();
  const nowIso = new Date().toISOString();
  const localRecord: CachedProduct = {
    ...productInput,
    barcode: clean,
    verified_count: productInput.verified_count ?? 0,
    report_count: productInput.report_count ?? 0,
    status: computeCacheStatus(productInput.verified_count ?? 0),
    created_at: nowIso,
    last_verified: nowIso,
    storageBackend: 'local',
  };

  // Save locally first for instant availability
  const localMap = readLocalMap();
  localMap[clean] = localRecord;
  writeLocalMap(localMap);

  const user = auth.currentUser;
  if (user && isValidBarcodeId(clean) && (await currentUserIsAdmin())) {
    const path = `products/${clean}`;
    const docRef = doc(db, 'products', clean);
    try {
      const existingSnap = await getDoc(docRef);
      const payload = sanitizeProductForFirestore(
        {
          ...localRecord,
          status: 'unverified',
        },
        user.uid
      );

      if (!existingSnap.exists()) {
        await setDoc(docRef, {
          ...payload,
          created_at: serverTimestamp(),
          last_verified: serverTimestamp(),
        });
      } else {
        // Re-verify refresh action (keeps created_at, barcode, createdByUid immutable)
        await updateDoc(docRef, {
          name_ja: payload.name_ja,
          name_en: payload.name_en,
          manufacturer: payload.manufacturer,
          ingredients: payload.ingredients,
          ...(payload.allergen_notices ? { allergen_notices: payload.allergen_notices } : {}),
          verdict: payload.verdict,
          verdict_details: payload.verdict_details,
          source: payload.source,
          verified_count: payload.verified_count,
          report_count: 0,
          status: 'unverified',
          halal_logo_detected: payload.halal_logo_detected,
          halal_logo_text: payload.halal_logo_text,
          // An automatic result replaces the reviewed one, so the badge must go too.
          ...(existingSnap.data().admin_reviewed ? { admin_reviewed: false } : {}),
          last_verified: serverTimestamp(),
        });
      }
      localRecord.storageBackend = 'firestore';
      localRecord.createdByUid = user.uid;
      localMap[clean] = localRecord;
      writeLocalMap(localMap);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  }

  return localRecord;
}

export async function confirmCachedProduct(barcode: string): Promise<CachedProduct | null> {
  const clean = barcode.trim();
  const { product } = await getCachedProduct(clean);
  if (!product) return null;

  const nextCount = product.verified_count + 1;
  const nextStatus = computeCacheStatus(nextCount);
  const nowIso = new Date().toISOString();

  const updatedLocal: CachedProduct = {
    ...product,
    verified_count: nextCount,
    status: nextStatus,
    last_verified: nowIso,
  };

  const localMap = readLocalMap();
  localMap[clean] = updatedLocal;
  writeLocalMap(localMap);

  const user = auth.currentUser;
  if (user && user.emailVerified && product.storageBackend === 'firestore' && isValidBarcodeId(clean)) {
    const path = `products/${clean}`;
    try {
      // One vote per user: the vote doc and the counter change must land together.
      const batch = writeBatch(db);
      batch.set(doc(db, 'products', clean, 'votes', user.uid), {
        uid: user.uid,
        voteType: 'confirm',
        createdAt: serverTimestamp(),
      });
      batch.update(doc(db, 'products', clean), {
        verified_count: nextCount,
        status: nextStatus,
        last_verified: serverTimestamp(),
      });
      await batch.commit();
    } catch (error) {
      // A repeat vote is rejected by the rules; keep the local result and move on.
      console.warn(`Community confirm not synced for ${path}:`, error);
    }
  }

  return updatedLocal;
}

export async function reportCachedProductIncorrect(barcode: string): Promise<CachedProduct | null> {
  const clean = barcode.trim();
  const { product } = await getCachedProduct(clean);
  if (!product) return null;

  const nextReports = (product.report_count ?? 0) + 1;
  const nowIso = new Date().toISOString();

  const updatedLocal: CachedProduct = {
    ...product,
    report_count: nextReports,
    last_verified: nowIso,
  };

  const localMap = readLocalMap();
  localMap[clean] = updatedLocal;
  writeLocalMap(localMap);

  const user = auth.currentUser;
  if (user && user.emailVerified && product.storageBackend === 'firestore' && isValidBarcodeId(clean)) {
    const path = `products/${clean}`;
    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'products', clean, 'votes', user.uid), {
        uid: user.uid,
        voteType: 'report',
        createdAt: serverTimestamp(),
      });
      batch.update(doc(db, 'products', clean), {
        report_count: nextReports,
        last_verified: serverTimestamp(),
      });
      await batch.commit();
    } catch (error) {
      console.warn(`Community report not synced for ${path}:`, error);
    }
  }

  return updatedLocal;
}

export function getScanHistory(): ScanHistoryItem[] {
  try {
    const raw = localStorage.getItem(LOCAL_HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as ScanHistoryItem[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function addScanHistoryItem(item: ScanHistoryItem): ScanHistoryItem[] {
  const current = getScanHistory();
  const filtered = current.filter(
    (entry) => !(item.barcode && entry.barcode === item.barcode && entry.name_ja === item.name_ja)
  );
  const updated = [item, ...filtered].slice(0, 30);
  try {
    localStorage.setItem(LOCAL_HISTORY_KEY, JSON.stringify(updated));
  } catch {
    // Ignore storage quota errors
  }
  return updated;
}

export function clearScanHistory(): void {
  try {
    localStorage.removeItem(LOCAL_HISTORY_KEY);
  } catch {
    // Ignore
  }
}

export function getFavoriteRuleIds(): string[] {
  try {
    const raw = localStorage.getItem(LOCAL_FAVORITES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as string[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function toggleFavoriteRuleId(ruleId: string): string[] {
  const current = getFavoriteRuleIds();
  const exists = current.includes(ruleId);
  const updated = exists ? current.filter((id) => id !== ruleId) : [...current, ruleId];
  try {
    localStorage.setItem(LOCAL_FAVORITES_KEY, JSON.stringify(updated));
  } catch {
    // Ignore
  }
  return updated;
}
