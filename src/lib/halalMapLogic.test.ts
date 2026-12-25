import test from 'node:test';
import assert from 'node:assert/strict';
import {
  publicHalalLevel,
  GOOGLE_MAPS_SEARCH_GROUPS,
  buildGoogleMapsPinUrl,
  buildGoogleMapsSearchUrl,
  buildOverpassQuery,
  calculateDistanceKm,
  clampSearchRadiusMeters,
  classifyOsmElement,
  formatDistance,
  isOpenNow,
} from './halalMapLogic';

test('buildOverpassQuery includes all 4 requested tag groups, nodes & ways, radius <= 5km, and out center', () => {
  const q = buildOverpassQuery(35.6812, 139.7671, 9000);
  assert.match(q, /around:5000,35\.6812,139\.7671/);
  assert.match(q, /\["diet:halal"~"yes\|only"\]/);
  assert.match(q, /\["name"~"halal\|ハラール\|ハラル\|清真\|حلال",i\]/);
  assert.match(q, /\["name:en"~"halal\|ハラール\|ハラル\|清真\|حلال",i\]/);
  assert.match(q, /\["name:ja"~"halal\|ハラール\|ハラル\|清真\|حلال",i\]/);
  assert.match(q, /restaurant\|fast_food\|cafe\|food_court/);
  assert.match(q, /\["shop"\]/);
  assert.match(q, /\["amenity"="place_of_worship"\]\["religion"="muslim"\]/);
  assert.match(q, /\["amenity"="prayer_room"\]/);
  assert.match(q, /礼拝\|musalla\|prayer\|ムサラ\|مصلى/);
  assert.match(q, /out center;/);
  assert.equal(clampSearchRadiusMeters(12000), 5000);
  assert.equal(clampSearchRadiusMeters(1500), 1500);
});

test('classifyOsmElement sets correct type, osm_badge, and halal_level for each OSM tag pattern', () => {
  const taggedRestaurant = classifyOsmElement({
    type: 'node',
    id: 1,
    lat: 51.5074,
    lon: -0.1278,
    tags: {
      amenity: 'restaurant',
      name: 'London Kebab',
      'diet:halal': 'only',
    },
  });
  assert.equal(taggedRestaurant?.type, 'restaurant');
  assert.equal(taggedRestaurant?.osm_badge, 'tagged_halal');
  assert.equal(taggedRestaurant?.halal_level, 'muslim_friendly');

  const nameOnlyShop = classifyOsmElement({
    type: 'way',
    id: 2,
    center: { lat: 35.69, lon: 139.7 },
    tags: {
      shop: 'supermarket',
      'name:ja': 'ハラル食材店',
    },
  });
  assert.equal(nameOnlyShop?.type, 'store');
  assert.equal(nameOnlyShop?.osm_badge, 'name_match');
  assert.equal(nameOnlyShop?.halal_level, 'unverified');

  const mosque = classifyOsmElement({
    type: 'way',
    id: 3,
    center: { lat: 35.667, lon: 139.676 },
    tags: {
      amenity: 'place_of_worship',
      religion: 'muslim',
      name: 'Tokyo Camii',
    },
  });
  assert.equal(mosque?.type, 'mosque');
  assert.equal(mosque?.osm_badge, 'mosque');

  const prayerRoom = classifyOsmElement({
    type: 'node',
    id: 4,
    lat: 35.771,
    lon: 140.392,
    tags: {
      amenity: 'prayer_room',
      name: 'Airport Musalla 礼拝室',
    },
  });
  assert.equal(prayerRoom?.type, 'prayer_room');
  assert.equal(prayerRoom?.osm_badge, 'prayer_room');

  const worshipPrayerRoom = classifyOsmElement({
    type: 'node',
    id: 5,
    lat: 34.434,
    lon: 135.244,
    tags: {
      amenity: 'place_of_worship',
      name: 'KIX Prayer Room',
    },
  });
  assert.equal(worshipPrayerRoom?.type, 'prayer_room');
  assert.equal(worshipPrayerRoom?.osm_badge, 'prayer_room');
});

test('Google Maps search URLs include @lat,lng,14z when location is known and omit it when unknown', () => {
  const withLoc = buildGoogleMapsSearchUrl('ハラール レストラン', {
    lat: 35.6595,
    lng: 139.7004,
  });
  assert.equal(
    withLoc,
    'https://www.google.com/maps/search/%E3%83%8F%E3%83%A9%E3%83%BC%E3%83%AB%20%E3%83%AC%E3%82%B9%E3%83%88%E3%83%A9%E3%83%B3/@35.6595,139.7004,14z'
  );

  const withoutLoc = buildGoogleMapsSearchUrl('halal grocery', null);
  assert.equal(withoutLoc, 'https://www.google.com/maps/search/halal%20grocery');

  assert.equal(
    buildGoogleMapsPinUrl(3.1415, 101.6869),
    'https://www.google.com/maps/search/?api=1&query=3.1415,101.6869'
  );
});

test('GOOGLE_MAPS_SEARCH_GROUPS matches all 4 categories and requested search terms', () => {
  assert.equal(GOOGLE_MAPS_SEARCH_GROUPS.length, 4);
  const byCategory = Object.fromEntries(
    GOOGLE_MAPS_SEARCH_GROUPS.map((g) => [g.category, g.terms])
  );
  assert.deepEqual(byCategory.restaurant, [
    'halal',
    'ハラール',
    'halal restaurant',
    'ハラール レストラン',
    'ムスリムフレンドリー',
    '清真',
  ]);
  assert.deepEqual(byCategory.store, [
    'halal grocery',
    'ハラール食品',
    'ハラル食材店',
  ]);
  assert.deepEqual(byCategory.mosque, ['モスク', 'mosque', 'masjid']);
  assert.deepEqual(byCategory.prayer_room, ['礼拝所', 'prayer room', 'musalla']);
});

test('calculateDistanceKm and formatDistance sort and format distances accurately', () => {
  const d = calculateDistanceKm(51.5074, -0.1278, 51.5155, -0.1419);
  assert.ok(d > 1.0 && d < 2.0);
  assert.equal(formatDistance(0.42, 'en'), '420 m');
  assert.equal(formatDistance(2.34, 'en'), '2.3 km');
  assert.equal(formatDistance(0.42, 'ar'), '420 م');
});

test('isOpenNow parses 24/7 and standard OSM opening hours', () => {
  assert.equal(isOpenNow('24/7'), true);
  assert.equal(isOpenNow(undefined), null);
  const noonWednesday = new Date(2026, 10, 18, 12, 0); // Wed 12:00
  assert.equal(isOpenNow('Mo-Fr 10:00-20:00', noonWednesday), true);
  assert.equal(isOpenNow('Mo-Fr 14:00-20:00', noonWednesday), false);
});

test('a level claimed on a user-added place is public only after admin verification', () => {
  const claim = { source: 'user', halal_level: 'certified' } as const;
  assert.equal(publicHalalLevel({ ...claim, status: 'unverified' }), 'unverified');
  assert.equal(publicHalalLevel({ ...claim, status: 'verified' }), 'certified');
  assert.equal(publicHalalLevel({ source: 'osm', status: 'unverified', halal_level: 'halal_options' }), 'halal_options');
});
