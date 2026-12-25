/**
 * Central map tile provider & fair-use API configuration.
 * Keep OSM tile URL in one place so providers can be swapped easily while respecting OSM tile usage policy.
 */
export const MAP_CONFIG = {
  tileUrl: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
  tileAttribution:
    '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
  maxZoom: 19,
  worldCenter: { lat: 20, lng: 0 },
  worldZoom: 2,
  focusedZoom: 14,
  minOverpassZoom: 12,
  overpassEndpoints: [
    'https://overpass-api.de/api/interpreter',
    'https://overpass.kumi.systems/api/interpreter',
  ],
  nominatimEndpoint: 'https://nominatim.openstreetmap.org/search',
  nominatimMinIntervalMs: 1100, // Respect max 1 req/sec policy
  overpassCacheTtlMs: 24 * 60 * 60 * 1000, // 24 hours area cache
  overpassRadiusMeters: 5000, // Max 5 km radius
} as const;
