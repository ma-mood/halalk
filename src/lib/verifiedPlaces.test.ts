import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { HalalPlace } from '../types/halal';
import {
  buildVerifiedPlaceFields,
  emptyFormInput,
  parseVerifiedPlace,
  sortForHome,
  sortVerifiedFirst,
  toFormInput,
  toMapPlaces,
  type VerifiedPlace,
} from './verifiedPlaces';

function place(overrides: Partial<VerifiedPlace> = {}): VerifiedPlace {
  return {
    id: 'p1',
    name: 'Halal Ramen Tokyo',
    type: 'restaurant',
    address: 'Asakusa',
    lat: 35.71,
    lng: 139.79,
    description: '',
    active: true,
    createdAt: '2026-12-01T00:00:00.000Z',
    ...overrides,
  };
}

test('verified places: a valid form becomes trimmed fields with rounded coordinates', () => {
  const res = buildVerifiedPlaceFields({
    ...emptyFormInput(),
    name: '  Halal Ramen  ',
    lat: '35.7100001234',
    lng: ' 139.79 ',
    link: 'https://example.com/menu',
    phone: '+81 3-1234-5678',
  });
  assert.equal(res.ok, true);
  if (!res.ok) return;
  assert.equal(res.fields.name, 'Halal Ramen');
  assert.equal(res.fields.lat, 35.71);
  assert.equal(res.fields.lng, 139.79);
  assert.equal(res.fields.link, 'https://example.com/menu');
  assert.equal(res.fields.phone, '+81 3-1234-5678');
});

test('verified places: empty optional link/phone are left out (not empty strings)', () => {
  const res = buildVerifiedPlaceFields({ ...emptyFormInput(), name: 'A', lat: '1', lng: '2' });
  assert.equal(res.ok, true);
  if (!res.ok) return;
  assert.equal('link' in res.fields, false);
  assert.equal('phone' in res.fields, false);
});

test('verified places: rejects missing name, bad coords, bad link and bad phone', () => {
  const base = { ...emptyFormInput(), name: 'A', lat: '1', lng: '2' };
  const err = (input: typeof base) => {
    const r = buildVerifiedPlaceFields(input);
    return r.ok ? null : r.error;
  };
  assert.equal(err({ ...base, name: '   ' }), 'name_required');
  assert.equal(err({ ...base, lat: '', lng: '' }), 'coords_required');
  assert.equal(err({ ...base, lat: '91' }), 'bad_coords');
  assert.equal(err({ ...base, lng: 'abc' }), 'bad_coords');
  assert.equal(err({ ...base, lng: '' }), 'bad_coords');
  assert.equal(err({ ...base, link: 'javascript:alert(1)' }), 'bad_link');
  assert.equal(err({ ...base, phone: 'call me' }), 'bad_phone');
  assert.equal(err({ ...base, name: 'x'.repeat(201) }), 'name_too_long');
});

test('verified places: an announcement may have no location', () => {
  const res = buildVerifiedPlaceFields({ ...emptyFormInput(), name: 'Eid prayer times', type: 'announcement' });
  assert.equal(res.ok, true);
  if (!res.ok) return;
  assert.equal(res.fields.lat, null);
  assert.equal(res.fields.lng, null);
});

test('verified places: form round-trip keeps the values', () => {
  const p = place({ link: 'https://a.jp', phone: '03-1111' });
  const res = buildVerifiedPlaceFields(toFormInput(p));
  assert.equal(res.ok, true);
  if (!res.ok) return;
  assert.deepEqual(res.fields, {
    name: p.name,
    type: p.type,
    address: p.address,
    lat: p.lat,
    lng: p.lng,
    description: p.description,
    active: true,
    link: 'https://a.jp',
    phone: '03-1111',
  });
});

test('verified places: parse ignores unknown types and half coordinates', () => {
  assert.equal(parseVerifiedPlace('x', { name: 'A', type: 'casino' }, ''), null);
  assert.equal(parseVerifiedPlace('x', { name: '', type: 'restaurant' }, ''), null);
  const p = parseVerifiedPlace('x', { name: 'A', type: 'restaurant', lat: 1, active: true }, '');
  assert.equal(p?.lat, null);
  assert.equal(p?.lng, null);
  assert.equal(p?.active, true);
});

test('verified places: home shows active only, announcements first, newest first', () => {
  const list = sortForHome([
    place({ id: 'old', createdAt: '2026-01-01' }),
    place({ id: 'hidden', active: false, createdAt: '2026-12-31' }),
    place({ id: 'new', createdAt: '2026-06-01' }),
    place({ id: 'ann', type: 'announcement', lat: null, lng: null, createdAt: '2025-01-01' }),
  ]);
  assert.deepEqual(list.map((p) => p.id), ['ann', 'new', 'old']);
});

test('verified places: map gets active located places only, hotel maps to hotel type', () => {
  const map = toMapPlaces([
    place({ id: 'r' }),
    place({ id: 'h', type: 'halal_hotel' }),
    place({ id: 'off', active: false }),
    place({ id: 'ann', type: 'announcement' }),
  ]);
  assert.deepEqual(map.map((p) => p.id), ['halalk-r', 'halalk-h']);
  assert.equal(map[1].type, 'hotel');
  assert.equal(map[0].source, 'halalk');
});

test('verified places: map list puts Halalk places before nearer OpenStreetMap places', () => {
  const mk = (id: string, source: HalalPlace['source']) => ({ ...toMapPlaces([place({ id })])[0], id, source });
  const sorted = sortVerifiedFirst([
    { place: mk('osm-near', 'osm'), distanceKm: 0.1 },
    { place: mk('halalk-far', 'halalk'), distanceKm: 5 },
    { place: mk('halalk-near', 'halalk'), distanceKm: 1 },
    { place: mk('user-mid', 'user'), distanceKm: 0.5 },
  ]);
  assert.deepEqual(sorted.map((s) => s.place.id), ['halalk-near', 'halalk-far', 'osm-near', 'user-mid']);
});
