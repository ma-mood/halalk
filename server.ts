import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  readTrialCountFromFirestore,
  verifyFirebaseIdToken,
  writeTrialCountToFirestore,
} from './src/lib/firebaseTokenVerifier.ts';
import {
  createIpRateLimiter,
  redactApiKeys,
  validateImagePayload,
} from './src/lib/serverSecurity.ts';
import { createOverpassProxy, parseAreaRequest } from './src/lib/overpassProxy.ts';
import { MAP_CONFIG } from './src/config/mapConfig.ts';
import {
  IP_DAILY_TRIAL_LIMIT,
  LIFETIME_TRIAL_LIMIT,
  createTrialEnforcer,
  parseDailyTrialCap,
  parseFreeTrialEnabled,
  sha256Hex,
} from './src/lib/trialStore.ts';
import {
  GeminiServiceError,
  analyzeIngredientLabelImage,
  analyzeMenuPhoto,
  searchBarcodeIngredientsWeb,
  translateJapaneseIngredients,
  verifySuspiciousSourceOnline,
} from './src/services/geminiServerService.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

const apiRateLimiter = createIpRateLimiter({
  windowMs: 60_000,
  maxRequests: 25,
});

// Map data: one shared, cached OpenStreetMap Overpass client for all users,
// with its own per-IP limit so map browsing never eats into the AI limit.
const mapRateLimiter = createIpRateLimiter({
  windowMs: 60_000,
  maxRequests: 30,
});
const overpassProxy = createOverpassProxy({
  endpoints: [...MAP_CONFIG.overpassEndpoints],
  userAgent: `Halalk/1.0 (halal food and prayer map; ${process.env.OVERPASS_CONTACT || 'contact not set'})`,
});

const freeTrialEnabled = parseFreeTrialEnabled(process.env.FREE_TRIAL_ENABLED);
const DISABLED_TRIAL_STATUS = {
  limit: 0,
  used: 0,
  remaining: 0,
  dailyCapReached: false,
  ipCapReached: false,
  trialExhausted: true,
};

const dailyTrialCap = parseDailyTrialCap(process.env.DAILY_TRIAL_CAP);
const trialEnforcer = createTrialEnforcer({
  lifetimeLimit: LIFETIME_TRIAL_LIMIT,
  ipDailyLimit: IP_DAILY_TRIAL_LIMIT,
  dailyTrialCap,
});

function getClientIp(req: express.Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim();
  }
  if (Array.isArray(forwarded) && forwarded.length > 0) {
    return forwarded[0].trim();
  }
  return req.ip || req.socket.remoteAddress || 'unknown';
}

interface CallerIdentity {
  uidHash: string;
  ipHash: string;
  idToken?: string;
}

async function resolveCallerIdentity(req: express.Request): Promise<CallerIdentity | null> {
  const ipHash = sha256Hex(`ip:${getClientIp(req)}`);
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    const idToken = authHeader.slice(7).trim();
    if (idToken) {
      const verified = await verifyFirebaseIdToken(idToken);
      if (verified) {
        return {
          uidHash: sha256Hex(verified.uid),
          ipHash,
          idToken,
        };
      }
    }
  }

  const deviceHeader = req.headers['x-device-id'];
  if (typeof deviceHeader === 'string' && deviceHeader.trim().length >= 8) {
    return {
      uidHash: sha256Hex(`device:${deviceHeader.trim().slice(0, 128)}`),
      ipHash,
    };
  }

  return null;
}

async function runWithTrialEnforcement<T>(
  req: express.Request,
  res: express.Response,
  action: () => Promise<T>
): Promise<T | null> {
  // Free scans on the owner's key are switched off: ask for the user's own key.
  if (!freeTrialEnabled) {
    res.setHeader('X-Trial-Remaining', '0');
    res.status(402).json({
      error: 'AI analysis needs your own free Gemini key.',
      code: 'TRIAL_EXHAUSTED',
      trial: DISABLED_TRIAL_STATUS,
    });
    return null;
  }

  const identity = await resolveCallerIdentity(req);
  if (!identity) {
    res.status(401).json({
      error: 'Anonymous session required for free trial.',
      code: 'AUTH_REQUIRED',
    });
    return null;
  }

  const persistedCount = identity.idToken
    ? await readTrialCountFromFirestore(identity.uidHash, identity.idToken)
    : undefined;

  const decision = trialEnforcer.tryConsume({
    uidHash: identity.uidHash,
    ipHash: identity.ipHash,
    persistedUidCount: persistedCount,
  });

  if (!decision.allowed) {
    res.setHeader('X-Trial-Remaining', String(decision.status.remaining));
    res.status(402).json({
      error:
        decision.reason === 'DAILY_CAP_REACHED'
          ? 'Daily free trial cap reached. Please use your own free Gemini key.'
          : decision.reason === 'IP_DAILY_CAP_REACHED'
          ? 'Daily trial limit reached for this network. Please use your own free Gemini key.'
          : 'Free trial limit reached (5 of 5 used). Please use your own free Gemini key.',
      code: decision.reason || 'TRIAL_EXHAUSTED',
      trial: {
        limit: decision.status.limit,
        used: decision.status.used,
        remaining: decision.status.remaining,
        dailyCapReached: decision.status.dailyCapReached,
        ipCapReached: decision.status.ipCapReached,
        trialExhausted: decision.status.trialExhausted,
      },
    });
    return null;
  }

  try {
    const result = await action();
    if (identity.idToken) {
      void writeTrialCountToFirestore(
        identity.uidHash,
        decision.nextUidCount,
        identity.idToken
      );
    }
    res.setHeader('X-Trial-Remaining', String(decision.status.remaining));
    res.setHeader('X-Trial-Limit', String(decision.status.limit));
    return result;
  } catch (err) {
    // Do not charge a trial if server Gemini config or upstream failed unexpectedly
    decision.rollback();
    throw err;
  }
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);

  // CORS for the mobile app only. The web build is same-origin and needs none.
  // Capacitor serves the app from these origins; add more via ALLOWED_ORIGINS
  // (comma-separated) if needed.
  const allowedOrigins = new Set([
    'capacitor://localhost',
    'https://localhost',
    'http://localhost',
    ...(process.env.ALLOWED_ORIGINS || '')
      .split(',')
      .map((o) => o.trim())
      .filter(Boolean),
  ]);
  app.use('/api', (req, res, next) => {
    const origin = req.headers.origin;
    if (typeof origin === 'string' && allowedOrigins.has(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Device-Id');
      res.setHeader('Access-Control-Expose-Headers', 'X-Trial-Remaining, X-Trial-Limit, Retry-After');
      res.setHeader('Access-Control-Max-Age', '600');
    }
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  // Halal places & prayer spaces from OpenStreetMap (ODbL), via the shared cache.
  // Registered before the general /api limiter on purpose (it has its own).
  app.get('/api/halal-places', async (req, res) => {
    const decision = mapRateLimiter.check(getClientIp(req));
    if (!decision.allowed) {
      res.setHeader('Retry-After', String(decision.retryAfterSeconds));
      res.status(429).json({ error: 'Too many map requests.', code: 'RATE_LIMIT' });
      return;
    }
    const area = parseAreaRequest(req.query.lat, req.query.lng, req.query.r);
    if (!area) {
      res.status(400).json({ error: 'Invalid lat/lng.', code: 'BAD_REQUEST' });
      return;
    }
    try {
      const result = await overpassProxy.getPlaces(area);
      res.setHeader('Cache-Control', 'public, max-age=3600');
      res.json({
        places: result.places,
        cached: result.cached,
        fetchedAt: new Date(result.fetchedAt).toISOString(),
        attribution: 'Data © OpenStreetMap contributors, ODbL',
      });
    } catch {
      res.status(503).json({ error: 'Map data is temporarily unavailable.', code: 'UPSTREAM' });
    }
  });

  // Limit JSON body to accommodate up to 3x 4MB base64-encoded images
  app.use(express.json({ limit: '18mb' }));

  // Per-IP rate limit on all /api/* routes
  app.use('/api', (req, res, next) => {
    const decision = apiRateLimiter.check(getClientIp(req));
    res.setHeader('X-RateLimit-Limit', String(decision.limit));
    res.setHeader('X-RateLimit-Remaining', String(decision.remaining));
    if (!decision.allowed) {
      res.setHeader('Retry-After', String(decision.retryAfterSeconds));
      res.status(429).json({
        error: 'Too many requests. Please wait a minute before trying again.',
        code: 'RATE_LIMIT',
      });
      return;
    }
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/api/trial-status', async (req, res) => {
    if (!freeTrialEnabled) {
      res.json(DISABLED_TRIAL_STATUS);
      return;
    }
    try {
      const identity = await resolveCallerIdentity(req);
      if (!identity) {
        res.json({
          limit: LIFETIME_TRIAL_LIMIT,
          used: 0,
          remaining: LIFETIME_TRIAL_LIMIT,
          dailyCapReached: false,
          ipCapReached: false,
          trialExhausted: false,
        });
        return;
      }

      const persistedUidCount = identity.idToken
        ? await readTrialCountFromFirestore(identity.uidHash, identity.idToken)
        : undefined;

      const status = trialEnforcer.getStatus({
        uidHash: identity.uidHash,
        ipHash: identity.ipHash,
        persistedUidCount,
      });

      res.json({
        limit: status.limit,
        used: status.used,
        remaining: status.remaining,
        dailyCapReached: status.dailyCapReached,
        ipCapReached: status.ipCapReached,
        trialExhausted: status.trialExhausted,
      });
    } catch {
      res.json({
        limit: LIFETIME_TRIAL_LIMIT,
        used: 0,
        remaining: LIFETIME_TRIAL_LIMIT,
        dailyCapReached: false,
        ipCapReached: false,
        trialExhausted: false,
      });
    }
  });

  app.post('/api/analyze-label', async (req, res) => {
    try {
      const { images, imageBase64, mimeType } = req.body ?? {};
      const rawItems: { base64: unknown; mimeType?: unknown }[] = [];

      if (Array.isArray(images) && images.length > 0) {
        for (const item of images.slice(0, 3)) {
          if (item && typeof item === 'object') {
            const candidate = item as { base64?: unknown; mimeType?: unknown };
            rawItems.push({ base64: candidate.base64, mimeType: candidate.mimeType });
          }
        }
      } else if (imageBase64 !== undefined) {
        rawItems.push({ base64: imageBase64, mimeType });
      }

      if (rawItems.length === 0) {
        res.status(400).json({ error: 'Missing image payload.', code: 'BAD_REQUEST' });
        return;
      }

      const validatedImages: { base64: string; mimeType: string }[] = [];
      for (const item of rawItems) {
        const checked = validateImagePayload(item.base64, item.mimeType);
        if (!checked.ok) {
          res.status(checked.statusCode).json({ error: checked.error, code: checked.code });
          return;
        }
        validatedImages.push({
          base64: checked.cleanBase64,
          mimeType: checked.mimeType,
        });
      }

      const result = await runWithTrialEnforcement(req, res, () =>
        analyzeIngredientLabelImage(validatedImages)
      );
      if (result !== null) {
        res.json(result);
      }
    } catch (error) {
      if (error instanceof GeminiServiceError) {
        res.status(error.statusCode).json({ error: error.message, code: error.code });
        return;
      }
      res.status(500).json({ error: 'Failed to analyze label image.', code: 'INTERNAL_ERROR' });
    }
  });

  app.post('/api/analyze-menu', async (req, res) => {
    try {
      const { imageBase64, mimeType } = req.body ?? {};
      const checked = validateImagePayload(imageBase64, mimeType);
      if (!checked.ok) {
        res.status(checked.statusCode).json({ error: checked.error, code: checked.code });
        return;
      }
      const result = await runWithTrialEnforcement(req, res, () =>
        analyzeMenuPhoto(checked.cleanBase64, checked.mimeType)
      );
      if (result !== null) {
        res.json(result);
      }
    } catch (error) {
      if (error instanceof GeminiServiceError) {
        res.status(error.statusCode).json({ error: error.message, code: error.code });
        return;
      }
      res.status(500).json({ error: 'Failed to analyze menu image.', code: 'INTERNAL_ERROR' });
    }
  });

  app.post('/api/translate-ingredients', async (req, res) => {
    try {
      const { items } = req.body ?? {};
      if (!Array.isArray(items) || items.length === 0) {
        res.status(400).json({ error: 'items array is required.', code: 'BAD_REQUEST' });
        return;
      }
      const safeItems = items
        .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
        .slice(0, 80);

      const translated = await runWithTrialEnforcement(req, res, () =>
        translateJapaneseIngredients(safeItems)
      );
      if (translated !== null) {
        res.json({ ingredients: translated });
      }
    } catch (error) {
      if (error instanceof GeminiServiceError) {
        res.status(error.statusCode).json({ error: error.message, code: error.code });
        return;
      }
      res.status(500).json({ error: 'Failed to translate ingredients.', code: 'INTERNAL_ERROR' });
    }
  });

  app.post('/api/verify-source', async (req, res) => {
    try {
      const { productNameJa, manufacturer, suspiciousIngredients } = req.body ?? {};
      if (!Array.isArray(suspiciousIngredients) || suspiciousIngredients.length === 0) {
        res.status(400).json({
          error: 'suspiciousIngredients array is required.',
          code: 'BAD_REQUEST',
        });
        return;
      }
      const result = await runWithTrialEnforcement(req, res, () =>
        verifySuspiciousSourceOnline({
          productNameJa: typeof productNameJa === 'string' ? productNameJa : '',
          manufacturer: typeof manufacturer === 'string' ? manufacturer : '',
          suspiciousIngredients: suspiciousIngredients.filter(
            (x): x is string => typeof x === 'string' && x.trim().length > 0
          ),
        })
      );
      if (result !== null) {
        res.json(result);
      }
    } catch (error) {
      if (error instanceof GeminiServiceError) {
        res.status(error.statusCode).json({ error: error.message, code: error.code });
        return;
      }
      res.status(500).json({ error: 'Failed to verify source online.', code: 'INTERNAL_ERROR' });
    }
  });

  app.post('/api/search-barcode-web', async (req, res) => {
    try {
      const { barcode, productNameHint } = req.body ?? {};
      if (!barcode || typeof barcode !== 'string' || !barcode.trim()) {
        res.status(400).json({ error: 'barcode is required.', code: 'BAD_REQUEST' });
        return;
      }
      const result = await runWithTrialEnforcement(req, res, () =>
        searchBarcodeIngredientsWeb({
          barcode: barcode.trim(),
          productNameHint: typeof productNameHint === 'string' ? productNameHint : '',
        })
      );
      if (result !== null) {
        res.json(result);
      }
    } catch (error) {
      if (error instanceof GeminiServiceError) {
        res.status(error.statusCode).json({ error: error.message, code: error.code });
        return;
      }
      res.status(500).json({ error: 'Failed to search barcode online.', code: 'INTERNAL_ERROR' });
    }
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`حلالك Halalk listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  const safeMsg = err instanceof Error ? redactApiKeys(err.message) : 'Unknown startup error';
  console.error('Failed to start server:', safeMsg);
  process.exit(1);
});
