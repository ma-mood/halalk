/** Last known location, kept on this device only (prayer times, qibla, nearby alert). */
const KEY = 'halalk_last_location_v1';

export interface SavedLocation {
  lat: number;
  lng: number;
  savedAt: string;
}

export function getSavedLocation(): SavedLocation | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const v = JSON.parse(raw) as SavedLocation;
    return Number.isFinite(v.lat) && Number.isFinite(v.lng) ? v : null;
  } catch {
    return null;
  }
}

function save(lat: number, lng: number): SavedLocation {
  const v = { lat: Number(lat.toFixed(4)), lng: Number(lng.toFixed(4)), savedAt: new Date().toISOString() };
  try {
    localStorage.setItem(KEY, JSON.stringify(v));
  } catch {
    // Ignore storage errors
  }
  return v;
}

/** Asks the browser for the location (may show the permission prompt). */
export function requestLocation(): Promise<SavedLocation | null> {
  return new Promise((resolve) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) return resolve(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve(save(pos.coords.latitude, pos.coords.longitude)),
      () => resolve(null),
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 10 * 60 * 1000 }
    );
  });
}

/** True only when location permission was already granted (never prompts). */
export async function isLocationAlreadyGranted(): Promise<boolean> {
  try {
    if (!navigator.permissions?.query) return false;
    const status = await navigator.permissions.query({ name: 'geolocation' as PermissionName });
    return status.state === 'granted';
  } catch {
    return false;
  }
}
