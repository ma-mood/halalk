import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findNewNearbyPlaces, parseNearbyAlertState } from './nearbyAlert';
import type { VerifiedPlace } from './verifiedPlaces';

const TOKYO = { lat: 35.6812, lng: 139.7671 }; // Tokyo station
const p = (o: Partial<VerifiedPlace>): VerifiedPlace => ({
  id: 'x',
  name: 'x',
  type: 'restaurant',
  address: '',
  lat: 35.7101, // Asakusa, about 4 km away
  lng: 139.7967,
  description: '',
  active: true,
  createdAt: '2026-12-05T00:00:00.000Z',
  ...o,
});

test('nearby alert: only new, active, located places within 10 km', () => {
  const list = findNewNearbyPlaces(
    [
      p({ id: 'new-near' }),
      p({ id: 'old-near', createdAt: '2026-11-01T00:00:00.000Z' }),
      p({ id: 'new-osaka', lat: 34.7025, lng: 135.4959 }),
      p({ id: 'hidden', active: false }),
      p({ id: 'announcement', type: 'announcement' }),
      p({ id: 'yokohama', lat: 35.4437, lng: 139.638 }), // ~28 km
    ],
    '2026-12-01T00:00:00.000Z',
    TOKYO
  );
  assert.deepEqual(list.map((x) => x.id), ['new-near']);
});

test('nearby alert: on by default, remembers the off switch', () => {
  assert.deepEqual(parseNearbyAlertState(null), { enabled: true, lastVisit: '' });
  assert.deepEqual(parseNearbyAlertState('{"enabled":false,"lastVisit":"2026"}'), { enabled: false, lastVisit: '2026' });
  assert.deepEqual(parseNearbyAlertState('not json'), { enabled: true, lastVisit: '' });
});
