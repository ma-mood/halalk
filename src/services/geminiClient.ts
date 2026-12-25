import { ensureAnonymousOrSignedInUser } from '../firebase';
import {
  getOrCreateFallbackDeviceId,
  getSavedGeminiKey,
  hasSavedGeminiKey,
} from '../lib/geminiKeyStorage';
import type {
  BarcodeWebSearchResult,
  MenuScanResult,
  OnlineVerificationResult,
  VisionExtractionResult,
} from '../types/halal';
import {
  BrowserGeminiError,
  analyzeLabelWithUserKey,
  analyzeMenuWithUserKey,
  searchBarcodeWebWithUserKey,
  translateIngredientsWithUserKey,
  verifySuspiciousSourceWithUserKey,
} from './geminiBrowserService';

export interface TrialStatusClient {
  limit: number;
  used: number;
  remaining: number;
  dailyCapReached: boolean;
  ipCapReached: boolean;
  trialExhausted: boolean;
  usingOwnKey: boolean;
}

/**
 * Base URL of the backend (server.ts). Empty on the web build, where the page and
 * the API share one origin. The mobile app (Capacitor) has no local server, so its
 * build sets VITE_API_BASE_URL to the hosted backend, e.g. https://api.example.com
 */
const API_BASE_URL = ((import.meta.env.VITE_API_BASE_URL as string | undefined) || '').replace(/\/+$/, '');

function apiUrl(path: string): string {
  return `${API_BASE_URL}${path}`;
}

export const TRIAL_STATUS_CHANGED_EVENT = 'halalk-trial-status-changed';

export class ClientApiError extends Error {
  code: string;
  status: number;
  trial?: Partial<TrialStatusClient>;

  constructor(
    message: string,
    code: string,
    status: number,
    trial?: Partial<TrialStatusClient>
  ) {
    super(message);
    this.code = code;
    this.status = status;
    this.trial = trial;
  }
}

export function isTrialBlockedCode(code: string): boolean {
  return (
    code === 'TRIAL_EXHAUSTED' ||
    code === 'DAILY_CAP_REACHED' ||
    code === 'IP_DAILY_CAP_REACHED'
  );
}

// Matches the server's FREE_TRIAL_ENABLED (off by default: no free scans on the owner's key).
const FREE_TRIAL_ENABLED = import.meta.env.VITE_FREE_TRIAL_ENABLED === 'true';
const DEFAULT_TRIAL_LIMIT = FREE_TRIAL_ENABLED ? 5 : 0;

let cachedTrialStatus: TrialStatusClient = {
  limit: DEFAULT_TRIAL_LIMIT,
  used: 0,
  remaining: DEFAULT_TRIAL_LIMIT,
  dailyCapReached: false,
  ipCapReached: false,
  trialExhausted: !FREE_TRIAL_ENABLED,
  usingOwnKey: hasSavedGeminiKey(),
};

export function getCachedTrialStatus(): TrialStatusClient {
  return {
    ...cachedTrialStatus,
    usingOwnKey: hasSavedGeminiKey(),
  };
}

function setCachedTrialStatus(next: Partial<TrialStatusClient>) {
  cachedTrialStatus = {
    ...cachedTrialStatus,
    ...next,
    usingOwnKey: hasSavedGeminiKey(),
  };
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(TRIAL_STATUS_CHANGED_EVENT));
  }
}

async function buildTrialAuthHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };

  try {
    const { user } = await ensureAnonymousOrSignedInUser();
    if (user) {
      const token = await user.getIdToken();
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
        return headers;
      }
    }
  } catch {
    // Fall back to deterministic device header when anonymous auth is disabled
  }

  headers['X-Device-Id'] = getOrCreateFallbackDeviceId();
  return headers;
}

let pendingRefreshPromise: Promise<TrialStatusClient> | null = null;
let lastTrialFetchAt = 0;
const TRIAL_REFRESH_TTL_MS = 3000;

export async function refreshTrialStatus(force = false): Promise<TrialStatusClient> {
  // Nothing to count when free scans are off: no server call, no anonymous ID.
  if (!FREE_TRIAL_ENABLED && !hasSavedGeminiKey()) return getCachedTrialStatus();

  if (hasSavedGeminiKey()) {
    setCachedTrialStatus({ usingOwnKey: true });
    return getCachedTrialStatus();
  }

  if (!force && lastTrialFetchAt > 0 && Date.now() - lastTrialFetchAt < TRIAL_REFRESH_TTL_MS) {
    return getCachedTrialStatus();
  }

  if (pendingRefreshPromise) {
    return pendingRefreshPromise;
  }

  pendingRefreshPromise = (async () => {
    try {
      const headers = await buildTrialAuthHeaders();
      const res = await fetch(apiUrl('/api/trial-status'), {
        method: 'GET',
        headers,
      });
      if (res.ok) {
        const data = (await res.json()) as Partial<TrialStatusClient>;
        lastTrialFetchAt = Date.now();
        setCachedTrialStatus({
          limit: typeof data.limit === 'number' ? data.limit : 2,
          used: typeof data.used === 'number' ? data.used : 0,
          remaining: typeof data.remaining === 'number' ? data.remaining : 2,
          dailyCapReached: Boolean(data.dailyCapReached),
          ipCapReached: Boolean(data.ipCapReached),
          trialExhausted: Boolean(data.trialExhausted),
        });
      }
    } catch {
      // Offline fallback keeps last known status
    } finally {
      pendingRefreshPromise = null;
    }

    return getCachedTrialStatus();
  })();

  return pendingRefreshPromise;
}

async function postTrialJson<T>(
  url: string,
  body: unknown,
  timeoutMs = 45000
): Promise<T> {
  if (!FREE_TRIAL_ENABLED) {
    throw new ClientApiError('AI analysis needs your own free Gemini key.', 'TRIAL_EXHAUSTED', 402);
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new ClientApiError('No internet connection.', 'OFFLINE', 0);
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const headers = await buildTrialAuthHeaders();
    const response = await fetch(apiUrl(url), {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    const headerRemaining = response.headers.get('X-Trial-Remaining');
    const headerLimit = response.headers.get('X-Trial-Limit');
    if (headerRemaining !== null) {
      const rem = Number(headerRemaining);
      const lim = headerLimit !== null ? Number(headerLimit) : 2;
      if (Number.isFinite(rem) && Number.isFinite(lim)) {
        setCachedTrialStatus({
          limit: lim,
          remaining: Math.max(0, rem),
          used: Math.max(0, lim - rem),
          trialExhausted: rem <= 0,
        });
      }
    }

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const trialInfo =
        data && typeof data.trial === 'object' ? (data.trial as Partial<TrialStatusClient>) : undefined;
      if (trialInfo) {
        setCachedTrialStatus(trialInfo);
      }
      throw new ClientApiError(
        data.error || `Request failed (${response.status})`,
        data.code || (response.status === 429 ? 'RATE_LIMIT' : 'API_ERROR'),
        response.status,
        trialInfo
      );
    }
    return data as T;
  } catch (err) {
    if (err instanceof ClientApiError) throw err;
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new ClientApiError('Request timed out.', 'TIMEOUT', 408);
    }
    throw new ClientApiError('Network request failed.', 'NETWORK_ERROR', 0);
  } finally {
    clearTimeout(timer);
  }
}

function mapBrowserErrorToClientError(err: unknown): never {
  if (err instanceof BrowserGeminiError) {
    throw new ClientApiError(err.message, err.code, err.status);
  }
  if (err instanceof ClientApiError) throw err;
  throw new ClientApiError(
    err instanceof Error ? err.message : 'Request failed.',
    'API_ERROR',
    500
  );
}

export async function analyzeLabelPhoto(
  imagesOrBase64: { base64: string; mimeType: string }[] | string,
  mimeType = 'image/jpeg'
): Promise<VisionExtractionResult> {
  const images = Array.isArray(imagesOrBase64)
    ? imagesOrBase64.slice(0, 3)
    : [{ base64: imagesOrBase64, mimeType }];

  const userKey = getSavedGeminiKey();
  if (userKey) {
    try {
      return await analyzeLabelWithUserKey(userKey, images);
    } catch (err) {
      mapBrowserErrorToClientError(err);
    }
  }

  return postTrialJson<VisionExtractionResult>('/api/analyze-label', { images }, 60000);
}

export async function translateIngredientsWithAI(
  items: string[]
): Promise<{ ja: string; en: string; ar: string }[]> {
  if (items.length === 0) return [];
  const userKey = getSavedGeminiKey();
  // Only translate automatically when the user has their own key so non-AI flows
  // (manual input, Open Food Facts barcode lookup) NEVER consume a free trial.
  if (!userKey) {
    return [];
  }
  try {
    return await translateIngredientsWithUserKey(userKey, items);
  } catch {
    return [];
  }
}

export async function verifySuspiciousSource(params: {
  productNameJa: string;
  manufacturer: string;
  suspiciousIngredients: string[];
}): Promise<OnlineVerificationResult> {
  const userKey = getSavedGeminiKey();
  if (userKey) {
    try {
      return await verifySuspiciousSourceWithUserKey(userKey, params);
    } catch (err) {
      mapBrowserErrorToClientError(err);
    }
  }

  return postTrialJson<OnlineVerificationResult>('/api/verify-source', params, 45000);
}

export async function searchBarcodeWeb(params: {
  barcode: string;
  productNameHint?: string;
}): Promise<BarcodeWebSearchResult> {
  const userKey = getSavedGeminiKey();
  if (userKey) {
    try {
      return await searchBarcodeWebWithUserKey(userKey, params);
    } catch (err) {
      mapBrowserErrorToClientError(err);
    }
  }

  return postTrialJson<BarcodeWebSearchResult>('/api/search-barcode-web', params, 45000);
}

export async function analyzeMenuPhoto(
  imageBase64: string,
  mimeType: string
): Promise<MenuScanResult> {
  const userKey = getSavedGeminiKey();
  if (userKey) {
    try {
      return await analyzeMenuWithUserKey(userKey, imageBase64, mimeType);
    } catch (err) {
      mapBrowserErrorToClientError(err);
    }
  }

  return postTrialJson<MenuScanResult>('/api/analyze-menu', {
    imageBase64,
    mimeType,
  });
}
