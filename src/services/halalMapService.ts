import {
  Timestamp,
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { MAP_CONFIG } from '../config/mapConfig';
import { db, ensureAnonymousOrSignedInUser } from '../firebase';
import {
  buildOverpassQuery,
  clampSearchRadiusMeters,
  classifyOsmElement,
  isOpenNow,
  type OverpassElement,
} from '../lib/halalMapLogic';
import type {
  HalalLevel,
  HalalPlace,
  HalalPlaceType,
} from '../types/halal';

export { isOpenNow };

const OVERPASS_CACHE_KEY = 'halalk_overpass_cache_v2';
const LOCAL_PLACES_KEY = 'halalk_local_places_v1';
const LOCAL_VOTES_KEY = 'halalk_local_place_votes_v1';
const LOCAL_OSM_STATS_KEY = 'halalk_osm_place_stats_v1';

let lastNominatimCallAt = 0;
let activeOverpassController: AbortController | null = null;

export interface NominatimSearchResult {
  displayName: string;
  lat: number;
  lng: number;
}

export async function searchNominatimPlaces(
  queryText: string,
  externalSignal?: AbortSignal
): Promise<NominatimSearchResult[]> {
  const q = queryText.trim();
  if (!q) return [];

  const now = Date.now();
  const waitMs = MAP_CONFIG.nominatimMinIntervalMs - (now - lastNominatimCallAt);
  if (waitMs > 0) {
    await new Promise((r) => setTimeout(r, waitMs));
  }
  if (externalSignal?.aborted) return [];
  lastNominatimCallAt = Date.now();

  const params = new URLSearchParams({
    q,
    format: 'json',
    limit: '6',
    'accept-language': 'en,ar,ja',
  });

  const controller = new AbortController();
  const onExternalAbort = () => controller.abort();
  externalSignal?.addEventListener('abort', onExternalAbort);
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(`${MAP_CONFIG.nominatimEndpoint}?${params.toString()}`, {
      headers: {
        Accept: 'application/json',
      },
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`Nominatim returned ${res.status}`);
    }
    const items = (await res.json()) as Array<{
      display_name?: string;
      lat?: string;
      lon?: string;
    }>;
    return items
      .map((item) => ({
        displayName: item.display_name || q,
        lat: Number(item.lat),
        lng: Number(item.lon),
      }))
      .filter((item) => Number.isFinite(item.lat) && Number.isFinite(item.lng));
  } finally {
    clearTimeout(timer);
    externalSignal?.removeEventListener('abort', onExternalAbort);
  }
}

interface OverpassCacheBucket {
  fetchedAt: number;
  places: HalalPlace[];
}

function readOverpassCache(): Record<string, OverpassCacheBucket> {
  try {
    const raw = localStorage.getItem(OVERPASS_CACHE_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Record<string, OverpassCacheBucket>;
  } catch {
    return {};
  }
}

function writeOverpassCache(cache: Record<string, OverpassCacheBucket>) {
  try {
    // Keep up to 12 most recent area buckets
    const entries = Object.entries(cache)
      .sort((a, b) => b[1].fetchedAt - a[1].fetchedAt)
      .slice(0, 12);
    localStorage.setItem(OVERPASS_CACHE_KEY, JSON.stringify(Object.fromEntries(entries)));
  } catch {
    // Ignore storage quota errors
  }
}

const API_BASE_URL = ((import.meta.env.VITE_API_BASE_URL as string | undefined) || '').replace(/\/+$/, '');

/**
 * Preferred path: our own server, which shares one cached OpenStreetMap query
 * per area between all users (OSM fair-use policy). Returns null on any
 * failure so the caller can fall back to calling Overpass directly.
 */
async function fetchPlacesViaServer(
  lat: number,
  lng: number,
  radius: number,
  signal: AbortSignal
): Promise<HalalPlace[] | null> {
  const timeoutController = new AbortController();
  const onOuterAbort = () => timeoutController.abort();
  signal.addEventListener('abort', onOuterAbort);
  const timer = setTimeout(() => timeoutController.abort(), 20000);
  try {
    const qs = new URLSearchParams({ lat: lat.toFixed(5), lng: lng.toFixed(5), r: String(radius) });
    const res = await fetch(`${API_BASE_URL}/api/halal-places?${qs.toString()}`, {
      headers: { Accept: 'application/json' },
      signal: timeoutController.signal,
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { places?: unknown };
    return Array.isArray(data.places) ? (data.places as HalalPlace[]) : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
    signal.removeEventListener('abort', onOuterAbort);
  }
}

export async function fetchOverpassHalalPlaces(params: {
  lat: number;
  lng: number;
  radiusMeters?: number;
  forceRefresh?: boolean;
}): Promise<{ places: HalalPlace[]; fromCache: boolean; aborted?: boolean }> {
  const { lat, lng, forceRefresh = false } = params;
  const radius = clampSearchRadiusMeters(
    params.radiusMeters ?? MAP_CONFIG.overpassRadiusMeters
  );
  const bucketKey = `${lat.toFixed(2)},${lng.toFixed(2)},${Math.round(radius / 500) * 500}`;
  const cache = readOverpassCache();
  const cached = cache[bucketKey];

  if (
    !forceRefresh &&
    cached &&
    Date.now() - cached.fetchedAt < MAP_CONFIG.overpassCacheTtlMs
  ) {
    return { places: applyOsmLocalStats(cached.places), fromCache: true };
  }

  // Enforce one active Overpass request at a time
  if (activeOverpassController) {
    activeOverpassController.abort();
  }
  const requestController = new AbortController();
  activeOverpassController = requestController;

  const overpassQuery = buildOverpassQuery(lat, lng, radius);

  let lastErr: unknown = null;
  try {
    const viaServer = await fetchPlacesViaServer(lat, lng, radius, requestController.signal);
    if (requestController.signal.aborted) {
      return { places: [], fromCache: false, aborted: true };
    }
    if (viaServer) {
      cache[bucketKey] = { fetchedAt: Date.now(), places: viaServer };
      writeOverpassCache(cache);
      return { places: applyOsmLocalStats(viaServer), fromCache: false };
    }

    // Fallback (server unreachable or older server): call Overpass directly.
    for (const endpoint of MAP_CONFIG.overpassEndpoints) {
      if (requestController.signal.aborted) {
        return { places: [], fromCache: false, aborted: true };
      }

      const timeoutController = new AbortController();
      const onOuterAbort = () => timeoutController.abort();
      requestController.signal.addEventListener('abort', onOuterAbort);
      const timer = setTimeout(() => timeoutController.abort(), 16000);

      try {
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
          },
          body: `data=${encodeURIComponent(overpassQuery)}`,
          signal: timeoutController.signal,
        });
        clearTimeout(timer);
        requestController.signal.removeEventListener('abort', onOuterAbort);

        if (!res.ok) {
          throw new Error(`Overpass returned ${res.status}`);
        }
        const data = (await res.json()) as {
          elements?: OverpassElement[];
        };

        const deduped = new Map<string, HalalPlace>();
        for (const el of data.elements ?? []) {
          const mapped = classifyOsmElement(el);
          if (mapped && !deduped.has(mapped.id)) {
            deduped.set(mapped.id, mapped);
          }
        }
        const mappedList = Array.from(deduped.values());

        cache[bucketKey] = {
          fetchedAt: Date.now(),
          places: mappedList,
        };
        writeOverpassCache(cache);
        return { places: applyOsmLocalStats(mappedList), fromCache: false };
      } catch (err) {
        clearTimeout(timer);
        requestController.signal.removeEventListener('abort', onOuterAbort);
        if (requestController.signal.aborted) {
          return { places: [], fromCache: false, aborted: true };
        }
        lastErr = err;
      }
    }
  } finally {
    if (activeOverpassController === requestController) {
      activeOverpassController = null;
    }
  }

  if (cached) {
    return { places: applyOsmLocalStats(cached.places), fromCache: true };
  }

  throw lastErr instanceof Error ? lastErr : new Error('Failed to load Overpass map data');
}

function readLocalPlaces(): HalalPlace[] {
  try {
    const raw = localStorage.getItem(LOCAL_PLACES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as HalalPlace[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLocalPlaces(places: HalalPlace[]) {
  try {
    localStorage.setItem(LOCAL_PLACES_KEY, JSON.stringify(places.slice(0, 100)));
  } catch {
    // Ignore
  }
}

function readLocalVotes(): Record<string, 'confirm' | 'report'> {
  try {
    const raw = localStorage.getItem(LOCAL_VOTES_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Record<string, 'confirm' | 'report'>;
  } catch {
    return {};
  }
}

function writeLocalVote(placeId: string, voteType: 'confirm' | 'report') {
  try {
    const votes = readLocalVotes();
    votes[placeId] = voteType;
    localStorage.setItem(LOCAL_VOTES_KEY, JSON.stringify(votes));
  } catch {
    // Ignore
  }
}

export function getUserVoteForPlace(placeId: string): 'confirm' | 'report' | null {
  return readLocalVotes()[placeId] ?? null;
}

function readOsmStats(): Record<string, { verifiedDelta: number; reportDelta: number }> {
  try {
    const raw = localStorage.getItem(LOCAL_OSM_STATS_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Record<string, { verifiedDelta: number; reportDelta: number }>;
  } catch {
    return {};
  }
}

function applyOsmLocalStats(places: HalalPlace[]): HalalPlace[] {
  const stats = readOsmStats();
  return places.map((p) => {
    const delta = stats[p.id];
    if (!delta) return p;
    const nextVerified = p.verified_count + delta.verifiedDelta;
    return {
      ...p,
      verified_count: nextVerified,
      report_count: p.report_count + delta.reportDelta,
    };
  });
}

function toIsoString(value: unknown): string {
  if (value instanceof Timestamp) return value.toDate().toISOString();
  if (
    value &&
    typeof value === 'object' &&
    'toDate' in value &&
    typeof (value as { toDate: () => Date }).toDate === 'function'
  ) {
    return (value as { toDate: () => Date }).toDate().toISOString();
  }
  if (typeof value === 'string') return value;
  return new Date().toISOString();
}

export async function fetchCommunityPlaces(): Promise<HalalPlace[]> {
  const localPlaces = readLocalPlaces();
  const byId = new Map<string, HalalPlace>();
  for (const p of localPlaces) {
    byId.set(p.id, p);
  }

  try {
    const q = query(
      collection(db, 'places'),
      where('status', 'in', ['verified', 'unverified']),
      limit(150)
    );
    const snap = await getDocs(q);
    snap.forEach((docSnap) => {
      const d = docSnap.data();
      const verifiedCount = Number(d.verified_count ?? 0);
      const place: HalalPlace = {
        id: String(d.id || docSnap.id),
        name_ja: String(d.name_ja || ''),
        name_en: String(d.name_en || ''),
        name_ar: String(d.name_ar || ''),
        type: (d.type as HalalPlaceType) || 'restaurant',
        lat: Number(d.lat),
        lng: Number(d.lng),
        address: String(d.address || ''),
        halal_level: (d.halal_level as HalalLevel) || 'unverified',
        opening_hours: d.opening_hours ? String(d.opening_hours) : undefined,
        notes: String(d.notes || ''),
        photo_url: d.photo_url ? String(d.photo_url) : undefined,
        certificate_photo: d.certificate_photo ? String(d.certificate_photo) : undefined,
        source: 'user',
        verified_count: verifiedCount,
        report_count: Number(d.report_count ?? 0),
        status: d.status === 'verified' ? 'verified' : 'unverified',
        last_verified: toIsoString(d.last_verified),
        created_at: toIsoString(d.created_at),
        createdByUid: d.createdByUid ? String(d.createdByUid) : undefined,
      };
      byId.set(place.id, place);
    });
  } catch {
    // Gracefully fall back to local cache when offline
  }

  return Array.from(byId.values());
}

export interface AddPlaceInput {
  name_ja: string;
  name_en: string;
  name_ar: string;
  type: HalalPlaceType;
  lat: number;
  lng: number;
  address: string;
  halal_level: HalalLevel;
  opening_hours?: string;
  notes: string;
  certificate_photo?: string;
}

export interface AddPlaceResult {
  place: HalalPlace;
  syncedToFirestore: boolean;
  anonymousBlocked: boolean;
  rateLimited?: boolean;
}

export async function addCommunityPlace(
  input: AddPlaceInput
): Promise<AddPlaceResult> {
  const placeId = `plc_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  const nowIso = new Date().toISOString();

  // Always starts unverified; only the admin verifies
  const basePlace: HalalPlace = {
    id: placeId,
    name_ja: input.name_ja.trim().slice(0, 200),
    name_en: input.name_en.trim().slice(0, 200),
    name_ar: input.name_ar.trim().slice(0, 200),
    type: input.type,
    lat: input.lat,
    lng: input.lng,
    address: input.address.trim().slice(0, 300),
    halal_level: input.halal_level,
    ...(input.opening_hours?.trim() ? { opening_hours: input.opening_hours.trim().slice(0, 200) } : {}),
    notes: input.notes.trim().slice(0, 500),
    ...(input.certificate_photo && input.certificate_photo.length <= 145000
      ? { certificate_photo: input.certificate_photo }
      : {}),
    source: 'user',
    verified_count: 0,
    report_count: 0,
    status: 'unverified',
    last_verified: nowIso,
    created_at: nowIso,
  };

  // Save locally immediately
  const existingLocal = readLocalPlaces();
  writeLocalPlaces([basePlace, ...existingLocal]);

  const { user, anonymousBlocked } = await ensureAnonymousOrSignedInUser();
  if (!user) {
    return {
      place: basePlace,
      syncedToFirestore: false,
      anonymousBlocked,
    };
  }

  try {
    const rateRef = doc(db, 'placeRateLimits', user.uid);
    const rateSnap = await getDoc(rateRef);

    let nextSubmissionCount = 1;
    let rateExists = false;
    if (rateSnap.exists()) {
      rateExists = true;
      const data = rateSnap.data();
      nextSubmissionCount = Number(data.submissionCount ?? 0) + 1;
      const lastSub = data.lastSubmittedAt;
      if (lastSub instanceof Timestamp) {
        const elapsedMs = Date.now() - lastSub.toMillis();
        if (elapsedMs < 30_000) {
          return {
            place: basePlace,
            syncedToFirestore: false,
            anonymousBlocked: false,
            rateLimited: true,
          };
        }
      }
    }

    // One place per send: the rules require this ID
    const sharedId = `${user.uid}_${nextSubmissionCount}`;
    const placeRef = doc(db, 'places', sharedId);
    const batch = writeBatch(db);

    const firestorePayload: Record<string, unknown> = {
      id: sharedId,
      name_ja: basePlace.name_ja,
      name_en: basePlace.name_en,
      name_ar: basePlace.name_ar,
      type: basePlace.type,
      lat: basePlace.lat,
      lng: basePlace.lng,
      address: basePlace.address,
      halal_level: basePlace.halal_level,
      notes: basePlace.notes,
      source: 'user',
      verified_count: 0,
      report_count: 0,
      status: 'unverified',
      last_verified: serverTimestamp(),
      created_at: serverTimestamp(),
      createdByUid: user.uid,
    };
    if (basePlace.opening_hours) {
      firestorePayload.opening_hours = basePlace.opening_hours;
    }
    if (basePlace.certificate_photo) {
      firestorePayload.certificate_photo = basePlace.certificate_photo;
    }

    batch.set(placeRef, firestorePayload);
    if (rateExists) {
      batch.update(rateRef, {
        lastSubmittedAt: serverTimestamp(),
        submissionCount: nextSubmissionCount,
      });
    } else {
      batch.set(rateRef, {
        uid: user.uid,
        lastSubmittedAt: serverTimestamp(),
        submissionCount: 1,
      });
    }

    await batch.commit();
    const syncedPlace: HalalPlace = { ...basePlace, id: sharedId, createdByUid: user.uid };
    writeLocalPlaces([syncedPlace, ...existingLocal]);
    return {
      place: syncedPlace,
      syncedToFirestore: true,
      anonymousBlocked: false,
    };
  } catch {
    return {
      place: basePlace,
      syncedToFirestore: false,
      anonymousBlocked: false,
    };
  }
}

/** Admin only (enforced by the rules): mark a user-added place as verified, or undo it. */
export async function setPlaceVerified(place: HalalPlace, verified: boolean): Promise<HalalPlace> {
  const status = verified ? 'verified' : 'unverified';
  await updateDoc(doc(db, 'places', place.id), { status, last_verified: serverTimestamp() });
  return { ...place, status, last_verified: new Date().toISOString() };
}

export async function voteOnPlace(
  place: HalalPlace,
  voteType: 'confirm' | 'report'
): Promise<{
  updated: HalalPlace;
  alreadyVoted: boolean;
  anonymousBlocked: boolean;
}> {
  if (getUserVoteForPlace(place.id)) {
    return { updated: place, alreadyVoted: true, anonymousBlocked: false };
  }

  const nextVerified =
    voteType === 'confirm' ? place.verified_count + 1 : place.verified_count;
  const nextReports =
    voteType === 'report' ? place.report_count + 1 : place.report_count;

  const updated: HalalPlace = {
    ...place,
    verified_count: nextVerified,
    report_count: nextReports,
    last_verified: new Date().toISOString(),
  };

  if (place.source === 'osm') {
    writeLocalVote(place.id, voteType);
    const stats = readOsmStats();
    const cur = stats[place.id] ?? { verifiedDelta: 0, reportDelta: 0 };
    stats[place.id] = {
      verifiedDelta: cur.verifiedDelta + (voteType === 'confirm' ? 1 : 0),
      reportDelta: cur.reportDelta + (voteType === 'report' ? 1 : 0),
    };
    try {
      localStorage.setItem(LOCAL_OSM_STATS_KEY, JSON.stringify(stats));
    } catch {
      // Ignore
    }
    return { updated, alreadyVoted: false, anonymousBlocked: false };
  }

  // User-submitted community place
  const { user, anonymousBlocked } = await ensureAnonymousOrSignedInUser();
  if (!user) {
    writeLocalVote(place.id, voteType);
    const locals = readLocalPlaces().map((p) => (p.id === place.id ? updated : p));
    writeLocalPlaces(locals);
    return { updated, alreadyVoted: false, anonymousBlocked };
  }

  try {
    const voteRef = doc(db, 'places', place.id, 'votes', user.uid);
    const existingVote = await getDoc(voteRef);
    if (existingVote.exists()) {
      writeLocalVote(place.id, voteType);
      return { updated: place, alreadyVoted: true, anonymousBlocked: false };
    }

    const placeRef = doc(db, 'places', place.id);
    const batch = writeBatch(db);
    batch.set(voteRef, {
      uid: user.uid,
      voteType,
      createdAt: serverTimestamp(),
    });
    if (voteType === 'confirm') {
      batch.update(placeRef, {
        verified_count: nextVerified,
        last_verified: serverTimestamp(),
      });
    } else {
      batch.update(placeRef, {
        report_count: nextReports,
        last_verified: serverTimestamp(),
      });
    }
    await batch.commit();
    writeLocalVote(place.id, voteType);
    const locals = readLocalPlaces().map((p) => (p.id === place.id ? updated : p));
    writeLocalPlaces(locals);
    return { updated, alreadyVoted: false, anonymousBlocked: false };
  } catch {
    writeLocalVote(place.id, voteType);
    const locals = readLocalPlaces().map((p) => (p.id === place.id ? updated : p));
    writeLocalPlaces(locals);
    return { updated, alreadyVoted: false, anonymousBlocked: false };
  }
}


