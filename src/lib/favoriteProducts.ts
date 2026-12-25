import type { VerdictType } from '../types/halal';

/**
 * Favourite products (by barcode) and detection of verdict changes.
 * Pure logic plus a small localStorage wrapper; no network here.
 */

export interface FavoriteProduct {
  barcode: string;
  name_ja: string;
  name_en: string;
  /** The verdict the user last saw for this product. */
  seenVerdict: VerdictType;
  savedAt: string;
}

export interface VerdictChange {
  barcode: string;
  name_ja: string;
  name_en: string;
  from: VerdictType;
  to: VerdictType;
}

export const FAVORITE_PRODUCTS_KEY = 'halalk_favorite_products_v1';
const MAX_FAVORITES = 200;

type KeyValueStore = Pick<Storage, 'getItem' | 'setItem'>;

function defaultStore(): KeyValueStore | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

export function loadFavoriteProducts(store: KeyValueStore | null = defaultStore()): FavoriteProduct[] {
  if (!store) return [];
  try {
    const parsed = JSON.parse(store.getItem(FAVORITE_PRODUCTS_KEY) || '[]');
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (f): f is FavoriteProduct =>
        f && typeof f.barcode === 'string' && f.barcode.length > 0 && typeof f.seenVerdict === 'string'
    );
  } catch {
    return [];
  }
}

export function saveFavoriteProducts(
  list: FavoriteProduct[],
  store: KeyValueStore | null = defaultStore()
): FavoriteProduct[] {
  const trimmed = list.slice(0, MAX_FAVORITES);
  try {
    store?.setItem(FAVORITE_PRODUCTS_KEY, JSON.stringify(trimmed));
  } catch {
    // Storage full or blocked: keep the in-memory list.
  }
  return trimmed;
}

export function isFavoriteProduct(list: FavoriteProduct[], barcode: string | undefined): boolean {
  return Boolean(barcode) && list.some((f) => f.barcode === barcode);
}

/** Adds the product if missing, removes it if present. Newest first. */
export function toggleFavoriteProduct(
  list: FavoriteProduct[],
  product: { barcode: string; name_ja: string; name_en: string; verdict: VerdictType },
  now: Date = new Date()
): FavoriteProduct[] {
  if (!product.barcode) return list;
  if (isFavoriteProduct(list, product.barcode)) {
    return list.filter((f) => f.barcode !== product.barcode);
  }
  return [
    {
      barcode: product.barcode,
      name_ja: product.name_ja,
      name_en: product.name_en,
      seenVerdict: product.verdict,
      savedAt: now.toISOString(),
    },
    ...list,
  ];
}

/**
 * Compares the verdicts the user last saw with the latest ones.
 * Products missing from `latest` (not found, offline) are not reported.
 */
export function detectVerdictChanges(
  list: FavoriteProduct[],
  latest: Record<string, VerdictType | undefined>
): VerdictChange[] {
  const changes: VerdictChange[] = [];
  for (const f of list) {
    const now = latest[f.barcode];
    if (now && now !== f.seenVerdict) {
      changes.push({ barcode: f.barcode, name_ja: f.name_ja, name_en: f.name_en, from: f.seenVerdict, to: now });
    }
  }
  return changes;
}

/** Records that the user has now seen `verdict` for this product. */
export function markVerdictSeen(
  list: FavoriteProduct[],
  barcode: string,
  verdict: VerdictType
): FavoriteProduct[] {
  let changed = false;
  const next = list.map((f) => {
    if (f.barcode !== barcode || f.seenVerdict === verdict) return f;
    changed = true;
    return { ...f, seenVerdict: verdict };
  });
  return changed ? next : list;
}
