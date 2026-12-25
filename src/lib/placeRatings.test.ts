import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildRatingFields,
  parsePlaceRating,
  ratingDocId,
  summarizeRatings,
  visibleComments,
  type PlaceRating,
} from './placeRatings';

const r = (o: Partial<PlaceRating>): PlaceRating => ({
  id: 'x',
  placeId: 'p',
  uid: 'u',
  stars: 5,
  comment: '',
  status: 'approved',
  createdAt: '2026-12-01',
  ...o,
});

test('ratings: stars must be 1-5; a comment makes the rating wait for review', () => {
  assert.deepEqual(buildRatingFields(4, '  '), { ok: true, fields: { stars: 4, comment: '', status: 'approved' } });
  assert.deepEqual(buildRatingFields(5, ' Great ramen '), { ok: true, fields: { stars: 5, comment: 'Great ramen', status: 'pending' } });
  assert.deepEqual(buildRatingFields(0, ''), { ok: false, error: 'bad_stars' });
  assert.deepEqual(buildRatingFields(3.5, ''), { ok: false, error: 'bad_stars' });
  assert.deepEqual(buildRatingFields(3, 'x'.repeat(281)), { ok: false, error: 'comment_too_long' });
});

test('ratings: average counts approved ratings only', () => {
  const s = summarizeRatings([r({ stars: 5 }), r({ stars: 4 }), r({ stars: 1, status: 'pending' }), r({ stars: 1, status: 'rejected' })]);
  assert.deepEqual(s, { average: 4.5, count: 2 });
  assert.deepEqual(summarizeRatings([]), { average: 0, count: 0 });
});

test('ratings: only approved comments are shown, newest first', () => {
  const list = visibleComments([
    r({ id: 'a', comment: 'old', createdAt: '2026-01-01' }),
    r({ id: 'b', comment: 'new', createdAt: '2026-06-01' }),
    r({ id: 'c', comment: 'hidden', status: 'pending' }),
    r({ id: 'd', comment: '' }),
  ]);
  assert.deepEqual(list.map((x) => x.id), ['b', 'a']);
});

test('ratings: doc id ties one rating to one user and one place; parse drops bad stars', () => {
  assert.equal(ratingDocId('place1', 'uid1'), 'place1__uid1');
  assert.equal(parsePlaceRating('x', { stars: 9 }, ''), null);
  assert.equal(parsePlaceRating('x', { stars: 3, status: 'weird' }, '')?.status, 'pending');
});
