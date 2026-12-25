import type {
  HalalLevel,
  HalalPlace,
  HalalPlaceType,
  Language,
  OsmPlaceBadge,
} from '../types/halal';

export const OVERPASS_MAX_RADIUS_METERS = 5000;
export const OVERPASS_MIN_ZOOM = 12;

export interface OverpassElement {
  type: string;
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
}

const HALAL_NAME_REGEX = 'halal|ハラール|ハラル|清真|حلال';
const PRAYER_NAME_REGEX = '礼拝|musalla|prayer|ムサラ|مصلى';
const FOOD_AMENITY_REGEX = '^(restaurant|fast_food|cafe|food_court)$';

/**
 * The halal level to show the public. A level claimed by whoever added the place
 * (e.g. "certified") counts only after the admin has verified that place.
 */
export function publicHalalLevel(place: Pick<HalalPlace, 'source' | 'status' | 'halal_level'>): HalalLevel {
  return place.source === 'user' && place.status !== 'verified' ? 'unverified' : place.halal_level;
}

/**
 * Clamp requested search radius up to 5 km (5000 m).
 */
export function clampSearchRadiusMeters(radiusMeters?: number): number {
  if (typeof radiusMeters !== 'number' || !Number.isFinite(radiusMeters)) {
    return OVERPASS_MAX_RADIUS_METERS;
  }
  return Math.max(500, Math.min(OVERPASS_MAX_RADIUS_METERS, Math.round(radiusMeters)));
}

/**
 * Compute an appropriate search radius (in meters, capped at 5 km) based on map zoom.
 */
export function radiusMetersForZoom(zoom: number): number {
  if (zoom >= 15) return 2000;
  if (zoom >= 14) return 3500;
  return OVERPASS_MAX_RADIUS_METERS;
}

/**
 * Build Overpass QL query around (lat, lng) for:
 * 1. Halal-tagged places: ["diet:halal"~"yes|only"]
 * 2. Case-insensitive name/name:en/name:ja matches on food amenities or shops
 * 3. Mosques: ["amenity"="place_of_worship"]["religion"="muslim"]
 * 4. Prayer rooms: ["amenity"="prayer_room"] and place_of_worship matching prayer keywords
 */
export function buildOverpassQuery(
  lat: number,
  lng: number,
  radiusMeters = OVERPASS_MAX_RADIUS_METERS
): string {
  const r = clampSearchRadiusMeters(radiusMeters);
  const cLat = Number(lat.toFixed(6));
  const cLng = Number(lng.toFixed(6));

  // Performance: fetch the area's amenities/shops once into set `.a`, then
  // filter that set in memory. The old form repeated a radius search with a
  // name regex 24 times and timed out (>60 s) on busy mirrors for 3-5 km in
  // Tokyo; this form returns the same places in ~5-7 s.
  const a = `around:${r},${cLat},${cLng}`;
  return `[out:json][timeout:25];
(nwr(${a})[amenity]; nwr(${a})[shop];)->.a;
(
  nwr(${a})["diet:halal"~"yes|only"];
  nwr.a["amenity"~"${FOOD_AMENITY_REGEX}"]["name"~"${HALAL_NAME_REGEX}",i];
  nwr.a["amenity"~"${FOOD_AMENITY_REGEX}"]["name:en"~"${HALAL_NAME_REGEX}",i];
  nwr.a["amenity"~"${FOOD_AMENITY_REGEX}"]["name:ja"~"${HALAL_NAME_REGEX}",i];
  nwr.a["shop"]["name"~"${HALAL_NAME_REGEX}",i];
  nwr.a["shop"]["name:en"~"${HALAL_NAME_REGEX}",i];
  nwr.a["shop"]["name:ja"~"${HALAL_NAME_REGEX}",i];
  nwr.a["amenity"="place_of_worship"]["religion"="muslim"];
  nwr.a["amenity"="prayer_room"];
  nwr.a["amenity"="place_of_worship"]["name"~"${PRAYER_NAME_REGEX}",i];
  nwr.a["amenity"="place_of_worship"]["name:en"~"${PRAYER_NAME_REGEX}",i];
  nwr.a["amenity"="place_of_worship"]["name:ja"~"${PRAYER_NAME_REGEX}",i];
);
out center;`;
}

/**
 * Classify an OSM Overpass element into our 4 place types and OSM badge.
 */
export function classifyOsmElement(el: OverpassElement): HalalPlace | null {
  const lat = el.lat ?? el.center?.lat;
  const lng = el.lon ?? el.center?.lon;
  if (typeof lat !== 'number' || typeof lng !== 'number') return null;
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;

  const tags = el.tags ?? {};
  const combinedNames = `${tags.name || ''} ${tags['name:en'] || ''} ${tags['name:ja'] || ''} ${tags['name:ar'] || ''}`;
  const isPrayerName = new RegExp(PRAYER_NAME_REGEX, 'i').test(combinedNames);
  const isMosqueName = /mosque|masjid|camii|モスク|مسجد|清真寺/i.test(combinedNames);
  const isMuslimWorship =
    (tags.amenity === 'place_of_worship' && tags.religion === 'muslim') ||
    tags.building === 'mosque';
  const isExplicitPrayerRoom =
    tags.amenity === 'prayer_room' ||
    (tags.amenity === 'place_of_worship' && isPrayerName && !isMosqueName);

  let type: HalalPlaceType = 'restaurant';
  if (isExplicitPrayerRoom || (isMuslimWorship && isPrayerName && !isMosqueName)) {
    type = 'prayer_room';
  } else if (isMuslimWorship) {
    type = 'mosque';
  } else if (
    Boolean(tags.shop) ||
    tags.amenity === 'marketplace' ||
    tags.supermarket === 'yes'
  ) {
    type = 'store';
  }

  const dietHalalRaw = (tags['diet:halal'] || '').trim().toLowerCase();
  const hasDietHalalTag = dietHalalRaw === 'yes' || dietHalalRaw === 'only';

  let osmBadge: OsmPlaceBadge;
  if (type === 'mosque') {
    osmBadge = 'mosque';
  } else if (type === 'prayer_room') {
    osmBadge = 'prayer_room';
  } else if (hasDietHalalTag) {
    osmBadge = 'tagged_halal';
  } else {
    osmBadge = 'name_match';
  }

  let halalLevel: HalalLevel = 'unverified';
  if (type === 'mosque' || type === 'prayer_room') {
    halalLevel = 'muslim_friendly';
  } else if (
    tags['halal:certification'] ||
    tags['certification'] ||
    tags['diet:halal:certification']
  ) {
    halalLevel = 'certified';
  } else if (dietHalalRaw === 'only') {
    halalLevel = 'muslim_friendly';
  } else if (dietHalalRaw === 'yes') {
    halalLevel = 'halal_options';
  } else {
    halalLevel = 'unverified';
  }

  const namePrimary = tags.name || tags['name:en'] || tags['name:ja'] || tags['int_name'] || '';
  const nameJa = tags['name:ja'] || namePrimary;
  const nameEn = tags['name:en'] || tags['int_name'] || tags.name || nameJa;
  const nameAr = tags['name:ar'] || '';

  const addressParts = [
    tags['addr:full'],
    tags['addr:housenumber'] && tags['addr:street']
      ? `${tags['addr:street']} ${tags['addr:housenumber']}`
      : tags['addr:street'],
    tags['addr:suburb'],
    tags['addr:city'],
    tags['addr:country'],
  ].filter(Boolean);
  const address = addressParts.join(', ');

  const notesParts: string[] = [];
  if (tags.cuisine) notesParts.push(`Cuisine: ${tags.cuisine}`);
  if (tags.shop && tags.shop !== 'yes') notesParts.push(`Shop: ${tags.shop}`);
  if (tags['diet:halal']) notesParts.push(`OSM diet:halal=${tags['diet:halal']}`);
  if (tags.website) notesParts.push(tags.website);
  if (tags.description) notesParts.push(tags.description);

  const nowIso = new Date().toISOString();
  const isWorship = type === 'mosque' || type === 'prayer_room';

  return {
    id: `osm_${el.type}_${el.id}`,
    name_ja: nameJa,
    name_en: nameEn || nameJa,
    name_ar: nameAr,
    type,
    lat,
    lng,
    address,
    halal_level: halalLevel,
    osm_badge: osmBadge,
    opening_hours: tags.opening_hours || undefined,
    notes: notesParts.join(' · '),
    source: 'osm',
    verified_count: isWorship ? 3 : hasDietHalalTag ? 1 : 0,
    report_count: 0,
    status: isWorship ? 'verified' : 'unverified',
    last_verified: nowIso,
    created_at: nowIso,
  };
}

/**
 * Compute great-circle Haversine distance in kilometers between two coordinates.
 */
export function calculateDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export function formatDistance(km: number, lang: Language): string {
  if (!Number.isFinite(km) || km < 0) return '';
  if (km < 1) {
    const meters = Math.round(km * 1000);
    return lang === 'ar' ? `${meters} م` : `${meters} m`;
  }
  const rounded = km < 10 ? km.toFixed(1) : Math.round(km).toString();
  return lang === 'ar' ? `${rounded} كم` : `${rounded} km`;
}

export interface GoogleMapsSearchGroup {
  category: HalalPlaceType;
  terms: string[];
}

export const GOOGLE_MAPS_SEARCH_GROUPS: GoogleMapsSearchGroup[] = [
  {
    category: 'restaurant',
    terms: [
      'halal',
      'ハラール',
      'halal restaurant',
      'ハラール レストラン',
      'ムスリムフレンドリー',
      '清真',
    ],
  },
  {
    category: 'store',
    terms: ['halal grocery', 'ハラール食品', 'ハラル食材店'],
  },
  {
    category: 'mosque',
    terms: ['モスク', 'mosque', 'masjid'],
  },
  {
    category: 'prayer_room',
    terms: ['礼拝所', 'prayer room', 'musalla'],
  },
];

export function buildGoogleMapsSearchUrl(
  term: string,
  coords?: { lat: number; lng: number } | null
): string {
  const encoded = encodeURIComponent(term);
  if (
    coords &&
    Number.isFinite(coords.lat) &&
    Number.isFinite(coords.lng)
  ) {
    return `https://www.google.com/maps/search/${encoded}/@${coords.lat},${coords.lng},14z`;
  }
  return `https://www.google.com/maps/search/${encoded}`;
}

export function buildGoogleMapsPinUrl(lat: number, lng: number): string {
  return `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;
}

const DAY_INDEX: Record<string, number> = {
  Su: 0,
  Mo: 1,
  Tu: 2,
  We: 3,
  Th: 4,
  Fr: 5,
  Sa: 6,
};

function parseMinutes(hhmm: string): number | null {
  const m = hhmm.match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h < 0 || h > 29 || min < 0 || min > 59) return null;
  return h * 60 + min;
}

/**
 * Lightweight parser for common OSM opening_hours strings (e.g. "24/7", "11:00-22:00", "Mo-Fr 10:00-20:00").
 * Returns true if open now, false if closed now, or null if hours are unavailable or unparseable.
 */
export function isOpenNow(openingHours?: string, now = new Date()): boolean | null {
  if (!openingHours) return null;
  const trimmed = openingHours.trim();
  if (!trimmed) return null;
  if (trimmed === '24/7') return true;

  const currentDay = now.getDay();
  const currentMin = now.getHours() * 60 + now.getMinutes();

  const rules = trimmed
    .split(';')
    .map((s) => s.trim())
    .filter(Boolean);
  let matchedAnyTimeRange = false;

  for (const rule of rules) {
    if (/off|closed/i.test(rule)) continue;
    const dayRangeMatch = rule.match(
      /^(Mo|Tu|We|Th|Fr|Sa|Su)(?:-(Mo|Tu|We|Th|Fr|Sa|Su))?\s+(.+)$/i
    );
    let timePart = rule;

    if (dayRangeMatch) {
      const startDayKey = dayRangeMatch[1].slice(0, 2);
      const endDayKey = (dayRangeMatch[2] || dayRangeMatch[1]).slice(0, 2);
      const sDay = DAY_INDEX[startDayKey[0].toUpperCase() + startDayKey[1].toLowerCase()];
      const eDay = DAY_INDEX[endDayKey[0].toUpperCase() + endDayKey[1].toLowerCase()];
      if (sDay !== undefined && eDay !== undefined) {
        const inDay =
          sDay <= eDay
            ? currentDay >= sDay && currentDay <= eDay
            : currentDay >= sDay || currentDay <= eDay;
        if (!inDay) continue;
        timePart = dayRangeMatch[3];
      }
    }

    const intervals = timePart.split(',').map((t) => t.trim());
    for (const iv of intervals) {
      const m = iv.match(/(\d{1,2}:\d{2})\s*-\s*(\d{1,2}:\d{2})/);
      if (!m) continue;
      const start = parseMinutes(m[1]);
      const end = parseMinutes(m[2]);
      if (start === null || end === null) continue;
      matchedAnyTimeRange = true;
      if (end > start) {
        if (currentMin >= start && currentMin <= end) return true;
      } else {
        if (currentMin >= start || currentMin <= end) return true;
      }
    }
  }

  return matchedAnyTimeRange ? false : null;
}
