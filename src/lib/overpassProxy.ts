/**
 * Server-side Overpass (OpenStreetMap) proxy with a shared cache.
 *
 * Why: the OSM Overpass usage policy counts every request an app's users make
 * as the app's own usage. Sending all phones through one server means one
 * shared 24-hour cache per area, an identifying User-Agent, and a pause on a
 * server that is busy or down, instead of thousands of devices hitting the public
 * servers directly. Data is OpenStreetMap (ODbL): keep the attribution visible.
 */
import {
  buildOverpassQuery,
  classifyOsmElement,
  clampSearchRadiusMeters,
  type OverpassElement,
} from './halalMapLogic.ts';
import type { HalalPlace } from '../types/halal.ts';

export interface OverpassProxyOptions {
  endpoints: string[];
  userAgent: string;
  fetchImpl?: typeof fetch;
  now?: () => number;
  ttlMs?: number;
  maxEntries?: number;
  /**
   * Pause after an endpoint fails (busy, timeout, error). Doubles on each
   * consecutive failure up to maxCooldownMs (exponential backoff, as the
   * Overpass servers ask) and resets after a success.
   */
  cooldownMs?: number;
  maxCooldownMs?: number;
  timeoutMs?: number;
}

export type OverpassProxyError = 'bad_request' | 'upstream_unavailable';

export interface OverpassProxyResult {
  places: HalalPlace[];
  cached: boolean;
  fetchedAt: number;
}

export interface ParsedAreaRequest {
  lat: number;
  lng: number;
  radius: number;
  key: string;
}

/**
 * Validates and snaps a request to a ~1 km grid so nearby users share cache
 * entries. Returns null for anything that is not a sane coordinate.
 */
export function parseAreaRequest(latRaw: unknown, lngRaw: unknown, radiusRaw: unknown): ParsedAreaRequest | null {
  const lat = Number(latRaw);
  const lng = Number(lngRaw);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
  const radiusNum = radiusRaw === undefined || radiusRaw === '' ? undefined : Number(radiusRaw);
  const radius = Math.round(clampSearchRadiusMeters(radiusNum) / 500) * 500;
  const snappedLat = Math.round(lat * 100) / 100;
  const snappedLng = Math.round(lng * 100) / 100;
  return {
    lat: snappedLat,
    lng: snappedLng,
    radius,
    key: `${snappedLat.toFixed(2)},${snappedLng.toFixed(2)},${radius}`,
  };
}

export function createOverpassProxy(options: OverpassProxyOptions) {
  const fetchImpl = options.fetchImpl ?? fetch;
  const now = options.now ?? Date.now;
  const ttlMs = options.ttlMs ?? 24 * 60 * 60 * 1000;
  const maxEntries = options.maxEntries ?? 500;
  const cooldownMs = options.cooldownMs ?? 30_000;
  const maxCooldownMs = options.maxCooldownMs ?? 10 * 60_000;
  const timeoutMs = options.timeoutMs ?? 30_000;

  const cache = new Map<string, { places: HalalPlace[]; fetchedAt: number }>();
  const inflight = new Map<string, Promise<OverpassProxyResult>>();
  const cooldownUntil = new Map<string, number>();
  const failStreak = new Map<string, number>();
  let upstreamCalls = 0;

  function remember(key: string, places: HalalPlace[], fetchedAt: number) {
    cache.delete(key);
    cache.set(key, { places, fetchedAt });
    while (cache.size > maxEntries) {
      const oldest = cache.keys().next().value;
      if (oldest === undefined) break;
      cache.delete(oldest);
    }
  }

  async function fetchUpstream(area: ParsedAreaRequest): Promise<HalalPlace[]> {
    const body = `data=${encodeURIComponent(buildOverpassQuery(area.lat, area.lng, area.radius))}`;
    let lastError: unknown = null;
    for (const endpoint of options.endpoints) {
      if ((cooldownUntil.get(endpoint) ?? 0) > now()) continue;
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        upstreamCalls += 1;
        const res = await fetchImpl(endpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
            'User-Agent': options.userAgent,
            Accept: 'application/json',
          },
          body,
          signal: controller.signal,
        });
        if (!res.ok) throw new Error(`Overpass ${res.status}`);
        const data = (await res.json()) as { elements?: OverpassElement[] };
        const deduped = new Map<string, HalalPlace>();
        for (const el of data.elements ?? []) {
          const place = classifyOsmElement(el);
          if (place && !deduped.has(place.id)) deduped.set(place.id, place);
        }
        failStreak.delete(endpoint);
        return Array.from(deduped.values());
      } catch (err) {
        // Timeouts, network errors and busy replies all pause this endpoint, so
        // the next request goes straight to a mirror that works.
        const streak = (failStreak.get(endpoint) ?? 0) + 1;
        failStreak.set(endpoint, streak);
        cooldownUntil.set(endpoint, now() + Math.min(maxCooldownMs, cooldownMs * 2 ** (streak - 1)));
        lastError = err;
      } finally {
        clearTimeout(timer);
      }
    }
    throw lastError instanceof Error ? lastError : new Error('No Overpass endpoint available');
  }

  async function getPlaces(area: ParsedAreaRequest): Promise<OverpassProxyResult> {
    const hit = cache.get(area.key);
    if (hit && now() - hit.fetchedAt < ttlMs) {
      return { places: hit.places, cached: true, fetchedAt: hit.fetchedAt };
    }
    const pending = inflight.get(area.key);
    if (pending) return pending;

    const job = (async () => {
      try {
        const places = await fetchUpstream(area);
        const fetchedAt = now();
        remember(area.key, places, fetchedAt);
        return { places, cached: false, fetchedAt };
      } catch (err) {
        // Serve stale data rather than nothing when upstream is down.
        if (hit) return { places: hit.places, cached: true, fetchedAt: hit.fetchedAt };
        throw err;
      } finally {
        inflight.delete(area.key);
      }
    })();
    inflight.set(area.key, job);
    return job;
  }

  return {
    getPlaces,
    stats: () => ({ entries: cache.size, upstreamCalls }),
  };
}
