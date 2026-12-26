import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSuggestionFields,
  emptySuggestionInput,
  isSameAsVerified,
  parsePlaceSuggestion,
  suggestionToVerifiedFields,
  type PlaceSuggestion,
} from './placeSuggestions';
import { buildVerifiedPlaceFields, toFormInput } from './verifiedPlaces';

const base = { ...emptySuggestionInput(), name: ' Masjid prayer room ', type: 'prayer_room' as const, lat: '35.1', lng: '139.2' };

function suggestion(overrides: Partial<PlaceSuggestion> = {}): PlaceSuggestion {
  return {
    id: 's1',
    name: 'Halal Curry',
    type: 'restaurant',
    address: 'Shinjuku',
    lat: 35.69,
    lng: 139.7,
    note: 'Owner is Muslim',
    suggestedByUid: 'u1',
    status: 'pending',
    createdAt: '2026-12-01',
    ...overrides,
  };
}

test('suggestions: a valid form is trimmed and keeps the location', () => {
  const r = buildSuggestionFields(base);
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.deepEqual(r.fields, { name: 'Masjid prayer room', type: 'prayer_room', address: '', lat: 35.1, lng: 139.2, note: '' });
});

test('suggestions: location is required and must be valid; announcements are not allowed', () => {
  const err = (input: typeof base) => {
    const r = buildSuggestionFields(input);
    return r.ok ? null : r.error;
  };
  assert.equal(err({ ...base, lat: '' }), 'coords_required');
  assert.equal(err({ ...base, lng: '200' }), 'bad_coords');
  assert.equal(err({ ...base, name: '' }), 'name_required');
  assert.equal(err({ ...base, note: 'x'.repeat(501) }), 'note_too_long');
  assert.equal(err({ ...base, type: 'announcement' as never }), 'bad_type');
});

test('suggestions: parse rejects unknown types and missing coordinates', () => {
  assert.equal(parsePlaceSuggestion('x', { name: 'A', type: 'announcement', lat: 1, lng: 2 }, ''), null);
  assert.equal(parsePlaceSuggestion('x', { name: 'A', type: 'restaurant' }, ''), null);
  assert.equal(parsePlaceSuggestion('x', { name: 'A', type: 'restaurant', lat: 1, lng: 2 }, '')?.status, 'pending');
});

test('suggestions: approving produces a valid, visible verified place with the note as description', () => {
  const fields = suggestionToVerifiedFields(suggestion());
  assert.equal(fields.active, true);
  assert.equal(fields.description, 'Owner is Muslim');
  // The copied fields pass the same checks as the admin form.
  const again = buildVerifiedPlaceFields(
    toFormInput({ ...fields, id: 'v', createdAt: '', lat: fields.lat, lng: fields.lng })
  );
  assert.equal(again.ok, true);
});

test('suggestions: duplicate check matches same name nearby, ignores far or different places', () => {
  const v = { id: 'v', name: 'halal curry', type: 'restaurant' as const, address: '', lat: 35.6901, lng: 139.7001, description: '', active: true, createdAt: '' };
  assert.equal(isSameAsVerified(suggestion(), v), true);
  assert.equal(isSameAsVerified(suggestion(), { ...v, lat: 35.8 }), false);
  assert.equal(isSameAsVerified(suggestion(), { ...v, name: 'Other' }), false);
});

test('suggestions: a short map link is enough, and unsafe links are dropped', () => {
  const link = 'https://maps.app.goo.gl/SFuKCoL5QbTWrVQB6';
  const r = buildSuggestionFields({ ...base, lat: '', lng: '', mapLink: link });
  assert.equal(r.ok, true);
  if (r.ok) assert.deepEqual([r.fields.lat, r.fields.lng, r.fields.mapLink], [null, null, link]);
  assert.equal(buildSuggestionFields({ ...base, lat: '', lng: '', mapLink: 'https://evil.example/' }).ok, false);

  const stored = { name: 'A', type: 'restaurant', lat: null, lng: null };
  assert.equal(parsePlaceSuggestion('x', { ...stored, mapLink: link }, '')?.mapLink, link);
  assert.equal(parsePlaceSuggestion('x', { ...stored, mapLink: 'javascript:alert(1)' }, ''), null);
});
