export const MAX_IMAGE_BYTES = 4 * 1024 * 1024; // 4 MB

export const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/heic',
  'image/heif',
]);

export interface ImageValidationSuccess {
  ok: true;
  mimeType: string;
  cleanBase64: string;
  byteLength: number;
}

export interface ImageValidationError {
  ok: false;
  statusCode: number;
  code: 'BAD_REQUEST' | 'UNSUPPORTED_MIME_TYPE' | 'IMAGE_TOO_LARGE';
  error: string;
}

export type ImageValidationResult = ImageValidationSuccess | ImageValidationError;

/**
 * Validates an uploaded/captured base64 image payload:
 * - Ensures MIME type (from explicit mimeType or data URL header) is in the image allowlist
 * - Ensures decoded payload size does not exceed 4 MB
 */
export function validateImagePayload(
  rawInput: unknown,
  explicitMimeType?: unknown
): ImageValidationResult {
  if (typeof rawInput !== 'string' || !rawInput.trim()) {
    return {
      ok: false,
      statusCode: 400,
      code: 'BAD_REQUEST',
      error: 'Missing image payload.',
    };
  }

  let dataUrlMime = '';
  let base64Body = rawInput.trim();

  const dataUrlMatch = base64Body.match(/^data:([^;]+);base64,(.*)$/is);
  if (dataUrlMatch) {
    dataUrlMime = dataUrlMatch[1].trim().toLowerCase();
    base64Body = dataUrlMatch[2];
  } else if (base64Body.startsWith('data:')) {
    return {
      ok: false,
      statusCode: 400,
      code: 'UNSUPPORTED_MIME_TYPE',
      error: 'Unsupported data URL format. Only base64 image payloads are allowed.',
    };
  }

  const requestedMime =
    typeof explicitMimeType === 'string' ? explicitMimeType.trim().toLowerCase() : '';

  if (dataUrlMime && !ALLOWED_IMAGE_MIME_TYPES.has(dataUrlMime)) {
    return {
      ok: false,
      statusCode: 400,
      code: 'UNSUPPORTED_MIME_TYPE',
      error: `Unsupported image MIME type: ${dataUrlMime}.`,
    };
  }

  const effectiveMime = requestedMime || dataUrlMime;
  if (!effectiveMime || !ALLOWED_IMAGE_MIME_TYPES.has(effectiveMime)) {
    return {
      ok: false,
      statusCode: 400,
      code: 'UNSUPPORTED_MIME_TYPE',
      error: `Unsupported MIME type: ${effectiveMime || 'unknown'}. Only JPEG, PNG, WebP, GIF, and HEIC images are allowed.`,
    };
  }

  const cleanBase64 = base64Body.replace(/\s+/g, '');
  if (!cleanBase64 || cleanBase64.length % 4 === 1 || !/^[A-Za-z0-9+/]+={0,2}$/.test(cleanBase64)) {
    return {
      ok: false,
      statusCode: 400,
      code: 'BAD_REQUEST',
      error: 'Invalid base64 image encoding.',
    };
  }

  const padding = cleanBase64.endsWith('==') ? 2 : cleanBase64.endsWith('=') ? 1 : 0;
  const byteLength = Math.floor((cleanBase64.length * 3) / 4) - padding;

  if (byteLength <= 0) {
    return {
      ok: false,
      statusCode: 400,
      code: 'BAD_REQUEST',
      error: 'Empty image payload.',
    };
  }

  if (byteLength > MAX_IMAGE_BYTES) {
    return {
      ok: false,
      statusCode: 413,
      code: 'IMAGE_TOO_LARGE',
      error: 'Image exceeds maximum allowed size of 4 MB.',
    };
  }

  return {
    ok: true,
    mimeType: effectiveMime === 'image/jpg' ? 'image/jpeg' : effectiveMime,
    cleanBase64,
    byteLength,
  };
}

export interface RateLimitEntry {
  count: number;
  resetAt: number;
}

export interface RateLimitDecision {
  allowed: boolean;
  limit: number;
  remaining: number;
  retryAfterSeconds: number;
}

export function createIpRateLimiter(options?: {
  windowMs?: number;
  maxRequests?: number;
  maxTrackedIps?: number;
}) {
  const windowMs = options?.windowMs ?? 60_000;
  const maxRequests = options?.maxRequests ?? 20;
  const maxTrackedIps = options?.maxTrackedIps ?? 2000;
  const store = new Map<string, RateLimitEntry>();

  function pruneExpired(now: number) {
    for (const [key, entry] of store.entries()) {
      if (entry.resetAt <= now) {
        store.delete(key);
      }
    }
    while (store.size > maxTrackedIps) {
      const oldestKey = store.keys().next().value;
      if (oldestKey === undefined) break;
      store.delete(oldestKey);
    }
  }

  return {
    check(ip: string, now: number = Date.now()): RateLimitDecision {
      const key = ip.trim() || 'unknown';
      if (store.size > maxTrackedIps) {
        pruneExpired(now);
      }

      const existing = store.get(key);
      if (!existing || existing.resetAt <= now) {
        store.set(key, { count: 1, resetAt: now + windowMs });
        return {
          allowed: true,
          limit: maxRequests,
          remaining: Math.max(0, maxRequests - 1),
          retryAfterSeconds: Math.ceil(windowMs / 1000),
        };
      }

      if (existing.count >= maxRequests) {
        return {
          allowed: false,
          limit: maxRequests,
          remaining: 0,
          retryAfterSeconds: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
        };
      }

      existing.count += 1;
      return {
        allowed: true,
        limit: maxRequests,
        remaining: Math.max(0, maxRequests - existing.count),
        retryAfterSeconds: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
      };
    },
    clear() {
      store.clear();
    },
  };
}

/**
 * Redacts potential API key strings before logging any message.
 */
export function redactApiKeys(text: string): string {
  return text
    .replace(/AIza[0-9A-Za-z_-]{16,}/g, '[REDACTED_KEY]')
    .replace(/([?&]key=)[^&\s"']+/gi, '$1[REDACTED]');
}
