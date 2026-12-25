import { buildBarcodeVariants } from '../lib/barcodeContrib';

export interface OpenFoodFactsProduct {
  found: boolean;
  barcode: string;
  name_ja: string;
  name_en: string;
  manufacturer: string;
  ingredientsText: string;
  hasIngredients: boolean;
  halalLabelDetected: boolean;
}

const OFF_HOSTS = [
  'https://world.openfoodfacts.org',
  'https://jp.openfoodfacts.org',
];

async function querySingleOffEndpoint(
  host: string,
  barcode: string
): Promise<OpenFoodFactsProduct | null> {
  const url = `${host}/api/v2/product/${encodeURIComponent(barcode)}.json`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7500);

  let response: Response;
  try {
    response = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }

  if (response.status === 404) {
    return null;
  }

  if (!response.ok) {
    throw new Error(`Open Food Facts returned status ${response.status}`);
  }

  const data = (await response.json()) as {
    status?: number;
    product?: Record<string, unknown>;
  };

  if (data.status !== 1 || !data.product) {
    return null;
  }

  const p = data.product;
  const name_ja =
    (typeof p.product_name_ja === 'string' && p.product_name_ja) ||
    (typeof p.product_name === 'string' && p.product_name) ||
    '';
  const name_en =
    (typeof p.product_name_en === 'string' && p.product_name_en) ||
    (typeof p.product_name === 'string' && p.product_name) ||
    '';
  const manufacturer =
    (typeof p.brands === 'string' && p.brands) ||
    (typeof p.manufacturing_places === 'string' && p.manufacturing_places) ||
    '';

  let ingredientsText =
    (typeof p.ingredients_text_ja === 'string' && p.ingredients_text_ja) ||
    (typeof p.ingredients_text === 'string' && p.ingredients_text) ||
    (typeof p.ingredients_text_en === 'string' && p.ingredients_text_en) ||
    '';

  if (!ingredientsText && Array.isArray(p.ingredients)) {
    const texts = (p.ingredients as Array<{ text?: string }>)
      .map((item) => item.text?.trim())
      .filter((t): t is string => Boolean(t));
    if (texts.length > 0) {
      ingredientsText = texts.join('、');
    }
  }

  const labels = typeof p.labels === 'string' ? p.labels.toLowerCase() : '';
  const labelsTags = Array.isArray(p.labels_tags)
    ? (p.labels_tags as string[]).join(' ').toLowerCase()
    : '';
  const halalLabelDetected = labels.includes('halal') || labelsTags.includes('halal');

  return {
    found: true,
    barcode,
    name_ja,
    name_en,
    manufacturer,
    ingredientsText: ingredientsText.trim(),
    hasIngredients: ingredientsText.trim().length > 0,
    halalLabelDetected,
  };
}

/**
 * Queries Open Food Facts across:
 * 1. Exact barcode & EAN-13 <-> UPC-A leading-zero variants
 * 2. Both world.openfoodfacts.org and jp.openfoodfacts.org
 */
export async function fetchOpenFoodFactsProduct(
  barcode: string
): Promise<OpenFoodFactsProduct> {
  const cleanBarcode = barcode.replace(/\s+/g, '').trim();
  const variants = buildBarcodeVariants(cleanBarcode);

  let metadataFallback: OpenFoodFactsProduct | null = null;
  let lastError: unknown = null;
  let anySucceeded = false;

  for (const variant of variants) {
    for (const host of OFF_HOSTS) {
      try {
        const res = await querySingleOffEndpoint(host, variant);
        anySucceeded = true;
        if (res) {
          if (res.hasIngredients) {
            return { ...res, barcode: cleanBarcode };
          }
          if (!metadataFallback) {
            metadataFallback = { ...res, barcode: cleanBarcode };
          }
        }
      } catch (err) {
        lastError = err;
      }
    }
  }

  if (metadataFallback) {
    return metadataFallback;
  }

  if (!anySucceeded && lastError) {
    throw lastError instanceof Error
      ? lastError
      : new Error('Failed to reach Open Food Facts');
  }

  return {
    found: false,
    barcode: cleanBarcode,
    name_ja: '',
    name_en: '',
    manufacturer: '',
    ingredientsText: '',
    hasIngredients: false,
    halalLabelDetected: false,
  };
}
