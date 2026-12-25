import { findNewNearbyPlaces, parseNearbyAlertState, type NearbyAlertState } from '../lib/nearbyAlert';
import type { VerifiedPlace } from '../lib/verifiedPlaces';
import { isLocationAlreadyGranted, requestLocation } from './deviceLocation';
import { fetchActiveVerifiedPlaces } from './verifiedPlaces';

const KEY = 'halalk_nearby_alert_v1';

export function loadNearbyAlertState(): NearbyAlertState {
  try {
    return parseNearbyAlertState(localStorage.getItem(KEY));
  } catch {
    return { enabled: true, lastVisit: '' };
  }
}

function saveState(state: NearbyAlertState) {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    // Ignore storage errors
  }
}

export function setNearbyAlertEnabled(enabled: boolean) {
  saveState({ ...loadNearbyAlertState(), enabled });
}

/**
 * Runs once when the app opens. Never asks for location permission: if it is
 * not already granted, it does nothing. The first run only records the visit.
 */
export async function checkNewNearbyPlaces(): Promise<VerifiedPlace[]> {
  const state = loadNearbyAlertState();
  if (!state.enabled) return [];
  const since = state.lastVisit;
  saveState({ ...state, lastVisit: new Date().toISOString() });
  if (!since) return [];
  if (!(await isLocationAlreadyGranted())) return [];
  const here = await requestLocation();
  if (!here) return [];
  const places = await fetchActiveVerifiedPlaces();
  return findNewNearbyPlaces(places, since, here);
}
