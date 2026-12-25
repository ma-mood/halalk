/**
 * Admin-managed "Verified by Halalk" places and announcements (pure logic, no Firebase).
 * Stored in the Firestore collection `verifiedPlaces`: public read (active only),
 * admin-only write. See firestore.rules.
 */
import type { HalalPlace, HalalPlaceType } from '../types/halal';

export const VERIFIED_PLACES_COLLECTION = 'verifiedPlaces';

export type VerifiedPlaceType = 'restaurant' | 'prayer_room' | 'halal_hotel' | 'announcement';

export const VERIFIED_PLACE_TYPES: VerifiedPlaceType[] = [
  'restaurant',
  'prayer_room',
  'halal_hotel',
  'announcement',
];

export const VERIFIED_PLACE_LIMITS = {
  name: 200,
  address: 300,
  description: 1000,
  link: 500,
  phone: 40,
} as const;

export interface VerifiedPlace {
  id: string;
  name: string;
  type: VerifiedPlaceType;
  address: string;
  /** null only for announcements without a location. */
  lat: number | null;
  lng: number | null;
  description: string;
  link?: string;
  phone?: string;
  active: boolean;
  createdAt: string;
}

/** What the admin form edits (strings straight from the inputs). */
export interface VerifiedPlaceFormInput {
  name: string;
  type: VerifiedPlaceType;
  address: string;
  lat: string;
  lng: string;
  description: string;
  link: string;
  phone: string;
  active: boolean;
}

export type VerifiedPlaceValidationError =
  | 'name_required'
  | 'name_too_long'
  | 'bad_type'
  | 'address_too_long'
  | 'description_too_long'
  | 'coords_required'
  | 'bad_coords'
  | 'bad_link'
  | 'bad_phone';

/** The document fields the client writes (timestamps added by the service). */
export interface VerifiedPlaceFields {
  name: string;
  type: VerifiedPlaceType;
  address: string;
  lat: number | null;
  lng: number | null;
  description: string;
  link?: string;
  phone?: string;
  active: boolean;
}

function parseCoord(raw: string): number | null | 'bad' {
  const s = raw.trim();
  if (!s) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : 'bad';
}

/**
 * Validates and normalises the admin form. Mirrors the Firestore rules so the
 * admin sees a clear message instead of a "permission denied".
 */
export function buildVerifiedPlaceFields(
  input: VerifiedPlaceFormInput
): { ok: true; fields: VerifiedPlaceFields } | { ok: false; error: VerifiedPlaceValidationError } {
  const name = input.name.trim();
  if (!name) return { ok: false, error: 'name_required' };
  if (name.length > VERIFIED_PLACE_LIMITS.name) return { ok: false, error: 'name_too_long' };
  if (!VERIFIED_PLACE_TYPES.includes(input.type)) return { ok: false, error: 'bad_type' };

  const address = input.address.trim();
  if (address.length > VERIFIED_PLACE_LIMITS.address) return { ok: false, error: 'address_too_long' };
  const description = input.description.trim();
  if (description.length > VERIFIED_PLACE_LIMITS.description) {
    return { ok: false, error: 'description_too_long' };
  }

  const lat = parseCoord(input.lat);
  const lng = parseCoord(input.lng);
  if (lat === 'bad' || lng === 'bad') return { ok: false, error: 'bad_coords' };
  if ((lat === null) !== (lng === null)) return { ok: false, error: 'bad_coords' };
  if (lat === null || lng === null) {
    if (input.type !== 'announcement') return { ok: false, error: 'coords_required' };
  } else if (lat < -90 || lat > 90 || lng < -180 || lng > 180) {
    return { ok: false, error: 'bad_coords' };
  }

  const link = input.link.trim();
  if (link && (link.length > VERIFIED_PLACE_LIMITS.link || !/^https?:\/\/\S+$/i.test(link))) {
    return { ok: false, error: 'bad_link' };
  }
  const phone = input.phone.trim();
  if (phone && (phone.length > VERIFIED_PLACE_LIMITS.phone || !/^[0-9+() -]+$/.test(phone))) {
    return { ok: false, error: 'bad_phone' };
  }

  const fields: VerifiedPlaceFields = {
    name,
    type: input.type,
    address,
    lat: lat === null ? null : Number(lat.toFixed(6)),
    lng: lng === null ? null : Number(lng.toFixed(6)),
    description,
    active: input.active,
  };
  if (link) fields.link = link;
  if (phone) fields.phone = phone;
  return { ok: true, fields };
}

/** Pre-fills the admin form from a saved entry. */
export function toFormInput(place: VerifiedPlace): VerifiedPlaceFormInput {
  return {
    name: place.name,
    type: place.type,
    address: place.address,
    lat: place.lat === null ? '' : String(place.lat),
    lng: place.lng === null ? '' : String(place.lng),
    description: place.description,
    link: place.link ?? '',
    phone: place.phone ?? '',
    active: place.active,
  };
}

export function emptyFormInput(): VerifiedPlaceFormInput {
  return {
    name: '',
    type: 'restaurant',
    address: '',
    lat: '',
    lng: '',
    description: '',
    link: '',
    phone: '',
    active: true,
  };
}

/** Reads a Firestore document (already converted to plain values) defensively. */
export function parseVerifiedPlace(id: string, d: Record<string, unknown>, createdAt: string): VerifiedPlace | null {
  const type = d.type as VerifiedPlaceType;
  if (!VERIFIED_PLACE_TYPES.includes(type)) return null;
  const name = typeof d.name === 'string' ? d.name : '';
  if (!name) return null;
  const lat = typeof d.lat === 'number' && Number.isFinite(d.lat) ? d.lat : null;
  const lng = typeof d.lng === 'number' && Number.isFinite(d.lng) ? d.lng : null;
  return {
    id,
    name,
    type,
    address: typeof d.address === 'string' ? d.address : '',
    lat: lat !== null && lng !== null ? lat : null,
    lng: lat !== null && lng !== null ? lng : null,
    description: typeof d.description === 'string' ? d.description : '',
    link: typeof d.link === 'string' && d.link ? d.link : undefined,
    phone: typeof d.phone === 'string' && d.phone ? d.phone : undefined,
    active: d.active === true,
    createdAt,
  };
}

/** Home page order: announcements first, then newest first. Hidden entries dropped. */
export function sortForHome(places: VerifiedPlace[]): VerifiedPlace[] {
  return places
    .filter((p) => p.active)
    .slice()
    .sort((a, b) => {
      const aa = a.type === 'announcement' ? 0 : 1;
      const bb = b.type === 'announcement' ? 0 : 1;
      if (aa !== bb) return aa - bb;
      return b.createdAt.localeCompare(a.createdAt);
    });
}

const MAP_TYPE: Record<Exclude<VerifiedPlaceType, 'announcement'>, HalalPlaceType> = {
  restaurant: 'restaurant',
  prayer_room: 'prayer_room',
  halal_hotel: 'hotel',
};

/**
 * Converts active entries with a location into map places with source "halalk".
 * Announcements without a location are skipped (they only show on the home page).
 */
export function toMapPlaces(places: VerifiedPlace[]): HalalPlace[] {
  const out: HalalPlace[] = [];
  for (const p of places) {
    if (!p.active || p.type === 'announcement' || p.lat === null || p.lng === null) continue;
    out.push({
      id: `halalk-${p.id}`,
      name_ja: p.name,
      name_en: p.name,
      name_ar: p.name,
      type: MAP_TYPE[p.type],
      lat: p.lat,
      lng: p.lng,
      address: p.address,
      halal_level: 'certified',
      notes: p.description,
      source: 'halalk',
      verified_count: 0,
      report_count: 0,
      status: 'verified',
      last_verified: p.createdAt,
      created_at: p.createdAt,
      link: p.link,
      phone: p.phone,
    });
  }
  return out;
}

/** Map list order: "Verified by Halalk" first, then everything else; nearest first inside each group. */
export function sortVerifiedFirst<T extends { place: HalalPlace; distanceKm: number }>(items: T[]): T[] {
  return items.slice().sort((a, b) => {
    const av = a.place.source === 'halalk' ? 0 : 1;
    const bv = b.place.source === 'halalk' ? 0 : 1;
    if (av !== bv) return av - bv;
    return a.distanceKm - b.distanceKm;
  });
}
