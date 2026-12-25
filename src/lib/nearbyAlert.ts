/**
 * "New halal place near you" (pure logic). In-app only: on app open we compare
 * verified places created since the last visit with the user's position.
 */
import { calculateDistanceKm } from './halalMapLogic';
import type { VerifiedPlace } from './verifiedPlaces';

export const NEARBY_RADIUS_KM = 10;

export function findNewNearbyPlaces(
  places: VerifiedPlace[],
  sinceIso: string,
  here: { lat: number; lng: number },
  radiusKm = NEARBY_RADIUS_KM
): VerifiedPlace[] {
  return places
    .filter(
      (p) =>
        p.active &&
        p.type !== 'announcement' &&
        p.lat !== null &&
        p.lng !== null &&
        p.createdAt > sinceIso &&
        calculateDistanceKm(here.lat, here.lng, p.lat, p.lng) <= radiusKm
    )
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export interface NearbyAlertState {
  enabled: boolean;
  /** ISO time of the last check; empty = never checked (first run shows nothing). */
  lastVisit: string;
}

export function parseNearbyAlertState(raw: string | null): NearbyAlertState {
  try {
    const v = raw ? (JSON.parse(raw) as Partial<NearbyAlertState>) : {};
    return { enabled: v.enabled !== false, lastVisit: typeof v.lastVisit === 'string' ? v.lastVisit : '' };
  } catch {
    return { enabled: true, lastVisit: '' };
  }
}
