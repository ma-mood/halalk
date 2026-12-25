/**
 * Builds ordered barcode lookup candidates for Open Food Facts:
 * 1. Exact barcode (World + JP)
 * 2. EAN-13 <-> UPC-A variants (with/without leading zero)
 */
export function buildBarcodeVariants(rawBarcode: string): string[] {
  const clean = rawBarcode.replace(/\s+/g, '').trim();
  if (!clean) return [];

  const variants: string[] = [clean];

  // If 13 digits starting with '0' (EAN-13 wrapping UPC-A), try 12-digit UPC-A
  if (/^0\d{12}$/.test(clean)) {
    variants.push(clean.slice(1));
  }
  // If 12 digits (UPC-A), try 13-digit EAN-13 prefixed with '0'
  if (/^\d{12}$/.test(clean)) {
    variants.push(`0${clean}`);
  }
  // If under 12 digits with leading zeros, try stripping leading zeros
  if (clean.length < 12 && /^0+\d{4,}$/.test(clean)) {
    const stripped = clean.replace(/^0+/, '');
    if (stripped.length >= 4 && !variants.includes(stripped)) {
      variants.push(stripped);
    }
  }

  return Array.from(new Set(variants));
}

const CONTRIB_COUNT_KEY = 'halalk_user_contributions_count_v1';

export function getUserContributionsCount(): number {
  try {
    const raw = localStorage.getItem(CONTRIB_COUNT_KEY);
    if (!raw) return 0;
    const n = Number(raw);
    return Number.isFinite(n) && n >= 0 ? Math.floor(n) : 0;
  } catch {
    return 0;
  }
}

export function incrementUserContributionsCount(): number {
  const next = getUserContributionsCount() + 1;
  try {
    localStorage.setItem(CONTRIB_COUNT_KEY, String(next));
  } catch {
    // Ignore storage error
  }
  return next;
}
