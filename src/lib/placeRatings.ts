/**
 * Star ratings for "Verified by Halalk" places (pure logic, no Firebase).
 * One rating per user per place (doc id = `${placeId}__${uid}`).
 * Stars-only ratings count right away; a rating with a comment waits for the
 * admin (status "pending") and neither its stars nor its comment show until approved.
 */

export const PLACE_RATINGS_COLLECTION = 'placeRatings';
export const RATING_RATE_LIMITS_COLLECTION = 'ratingRateLimits';
export const RATING_COMMENT_MAX = 280;

export type RatingStatus = 'approved' | 'pending' | 'rejected';

export interface PlaceRating {
  id: string;
  placeId: string;
  uid: string;
  stars: number;
  comment: string;
  status: RatingStatus;
  createdAt: string;
}

export function ratingDocId(placeId: string, uid: string): string {
  return `${placeId}__${uid}`;
}

export type RatingValidationError = 'bad_stars' | 'comment_too_long';

export function buildRatingFields(
  stars: number,
  comment: string
): { ok: true; fields: { stars: number; comment: string; status: RatingStatus } } | { ok: false; error: RatingValidationError } {
  if (!Number.isInteger(stars) || stars < 1 || stars > 5) return { ok: false, error: 'bad_stars' };
  const c = comment.trim();
  if (c.length > RATING_COMMENT_MAX) return { ok: false, error: 'comment_too_long' };
  return { ok: true, fields: { stars, comment: c, status: c ? 'pending' : 'approved' } };
}

/** Average of approved ratings only, rounded to one decimal. */
export function summarizeRatings(ratings: PlaceRating[]): { average: number; count: number } {
  const ok = ratings.filter((r) => r.status === 'approved' && r.stars >= 1 && r.stars <= 5);
  if (ok.length === 0) return { average: 0, count: 0 };
  const sum = ok.reduce((acc, r) => acc + r.stars, 0);
  return { average: Math.round((sum / ok.length) * 10) / 10, count: ok.length };
}

/** Approved ratings that have a comment, newest first. */
export function visibleComments(ratings: PlaceRating[], max = 5): PlaceRating[] {
  return ratings
    .filter((r) => r.status === 'approved' && r.comment)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, max);
}

export function parsePlaceRating(id: string, d: Record<string, unknown>, createdAt: string): PlaceRating | null {
  const stars = typeof d.stars === 'number' ? d.stars : NaN;
  if (!Number.isInteger(stars) || stars < 1 || stars > 5) return null;
  const status = d.status === 'approved' || d.status === 'rejected' ? d.status : 'pending';
  return {
    id,
    placeId: typeof d.placeId === 'string' ? d.placeId : '',
    uid: typeof d.uid === 'string' ? d.uid : '',
    stars,
    comment: typeof d.comment === 'string' ? d.comment : '',
    status,
    createdAt,
  };
}
