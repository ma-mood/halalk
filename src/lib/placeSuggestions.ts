/**
 * User place suggestions (pure logic, no Firebase).
 * Stored as "pending" in `placeSuggestions`; only the admin can read them.
 * Approving copies the place into `verifiedPlaces`, so nothing a user sends
 * is public until the admin approves it.
 */
import { isStorableMapLink } from './mapLink';
import type { VerifiedPlace, VerifiedPlaceFields } from './verifiedPlaces';

export const PLACE_SUGGESTIONS_COLLECTION = 'placeSuggestions';
export const SUGGESTION_RATE_LIMITS_COLLECTION = 'suggestionRateLimits';

export type SuggestionPlaceType = 'restaurant' | 'prayer_room' | 'halal_hotel';
export const SUGGESTION_PLACE_TYPES: SuggestionPlaceType[] = ['restaurant', 'prayer_room', 'halal_hotel'];

export const SUGGESTION_LIMITS = { name: 200, address: 300, note: 500 } as const;

export type SuggestionStatus = 'pending' | 'approved' | 'rejected';

export interface PlaceSuggestion {
  id: string;
  name: string;
  type: SuggestionPlaceType;
  address: string;
  /** Null when the person only sent a short map link; the admin sets the spot before approving. */
  lat: number | null;
  lng: number | null;
  mapLink?: string;
  note: string;
  suggestedByUid: string;
  status: SuggestionStatus;
  createdAt: string;
}

export interface SuggestionFormInput {
  name: string;
  type: SuggestionPlaceType;
  address: string;
  lat: string;
  lng: string;
  /** A Google/Apple map link whose location could not be read here. */
  mapLink?: string;
  note: string;
}

export interface SuggestionFields {
  name: string;
  type: SuggestionPlaceType;
  address: string;
  lat: number | null;
  lng: number | null;
  mapLink?: string;
  note: string;
}

export type SuggestionValidationError =
  | 'name_required'
  | 'name_too_long'
  | 'bad_type'
  | 'address_too_long'
  | 'note_too_long'
  | 'coords_required'
  | 'bad_coords';

export function emptySuggestionInput(): SuggestionFormInput {
  return { name: '', type: 'restaurant', address: '', lat: '', lng: '', note: '' };
}

/** Mirrors the Firestore rules so the user gets a clear message. */
export function buildSuggestionFields(
  input: SuggestionFormInput
): { ok: true; fields: SuggestionFields } | { ok: false; error: SuggestionValidationError } {
  const name = input.name.trim();
  if (!name) return { ok: false, error: 'name_required' };
  if (name.length > SUGGESTION_LIMITS.name) return { ok: false, error: 'name_too_long' };
  if (!SUGGESTION_PLACE_TYPES.includes(input.type)) return { ok: false, error: 'bad_type' };
  const address = input.address.trim();
  if (address.length > SUGGESTION_LIMITS.address) return { ok: false, error: 'address_too_long' };
  const note = input.note.trim();
  if (note.length > SUGGESTION_LIMITS.note) return { ok: false, error: 'note_too_long' };

  const latRaw = input.lat.trim();
  const lngRaw = input.lng.trim();
  const mapLink = input.mapLink && isStorableMapLink(input.mapLink) ? input.mapLink : '';
  if (!latRaw || !lngRaw) {
    if (!mapLink) return { ok: false, error: 'coords_required' };
    return { ok: true, fields: { name, type: input.type, address, lat: null, lng: null, mapLink, note } };
  }
  const lat = Number(latRaw);
  const lng = Number(lngRaw);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
    return { ok: false, error: 'bad_coords' };
  }
  return {
    ok: true,
    fields: {
      name,
      type: input.type,
      address,
      lat: Number(lat.toFixed(6)),
      lng: Number(lng.toFixed(6)),
      ...(mapLink ? { mapLink } : {}),
      note,
    },
  };
}

export function parsePlaceSuggestion(
  id: string,
  d: Record<string, unknown>,
  createdAt: string
): PlaceSuggestion | null {
  const type = d.type as SuggestionPlaceType;
  if (!SUGGESTION_PLACE_TYPES.includes(type)) return null;
  if (typeof d.name !== 'string' || !d.name) return null;
  const hasPoint = typeof d.lat === 'number' && typeof d.lng === 'number';
  // Checked again here because the admin opens this link.
  const mapLink = typeof d.mapLink === 'string' && isStorableMapLink(d.mapLink) ? d.mapLink : undefined;
  if (!hasPoint && !mapLink) return null;
  const status = d.status as SuggestionStatus;
  return {
    id,
    name: d.name,
    type,
    address: typeof d.address === 'string' ? d.address : '',
    lat: hasPoint ? (d.lat as number) : null,
    lng: hasPoint ? (d.lng as number) : null,
    mapLink,
    note: typeof d.note === 'string' ? d.note : '',
    suggestedByUid: typeof d.suggestedByUid === 'string' ? d.suggestedByUid : '',
    status: status === 'approved' || status === 'rejected' ? status : 'pending',
    createdAt,
  };
}

/** What approving writes into `verifiedPlaces` (the note becomes the description). */
export function suggestionToVerifiedFields(s: PlaceSuggestion): VerifiedPlaceFields {
  return {
    name: s.name.slice(0, 200),
    type: s.type,
    address: s.address.slice(0, 300),
    lat: s.lat,
    lng: s.lng,
    description: s.note.slice(0, 1000),
    active: true,
  };
}

/** Lets callers tell a place that came from a suggestion apart (kept loose on purpose). */
export function isSameAsVerified(s: PlaceSuggestion, p: VerifiedPlace): boolean {
  return (
    s.name.trim().toLowerCase() === p.name.trim().toLowerCase() &&
    s.lat !== null &&
    s.lng !== null &&
    p.lat !== null &&
    p.lng !== null &&
    Math.abs(s.lat - p.lat) < 0.0005 &&
    Math.abs(s.lng - p.lng) < 0.0005
  );
}
