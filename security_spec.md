# Security Specification: حلالك Halalk Firestore Rules

## 1. Data Invariants
1. **Product Barcode Integrity**: Document ID `{barcode}` in `/products/{barcode}` must match `data.barcode` and satisfy `^[a-zA-Z0-9_\-]+$` with length `4..64`.
2. **Product Write Auth**: Only accounts with the `admin: true` custom claim may create `/products/{barcode}` or change its verdict or ingredients. Users with a verified email may only add one confirm or report vote (counters only). No client may delete `/products/{barcode}`.
3. **Place Integrity & Bounds**: Document ID `{placeId}` in `/places/{placeId}` must match `data.id`, `lat` in `-90..90`, `lng` in `-180..180`, valid `type` and `halal_level`, and bounded strings (`photo_url` / `certificate_photo` capped at 150,000 bytes).
4. **Place Unverified Start & Admin-Only Verification**: New user places must start with `verified_count == 0`, `report_count == 0`, `status == 'unverified'`, and `createdByUid == request.auth.uid`. Votes only move the counters; only an admin may change `status`.
5. **Duplicate Vote Prevention**: Updating `verified_count` or `report_count` on `/places/{placeId}` requires an atomic batch creating `/places/{placeId}/votes/{request.auth.uid}` (which must not previously exist) and checking `existsAfter`/`getAfter`.
6. **Submission Rate Limit**: Creating `/places/{placeId}` requires an atomic write to `/placeRateLimits/{request.auth.uid}` enforcing a cooldown (`>= 30s`) between submissions per user. The document ID must be `{uid}_{submissionCount}`, so one batch cannot carry several documents. Messages, reports and suggestions follow the same pattern (60s).
7. **Temporal Integrity**: `created_at` on create and `last_verified` on create/update must equal `request.time`.
8. **User Product Submissions**: `/productSubmissions/{uid}_{submissionCount}` accepts no verdict, is readable by admins only, and is refused when the barcode is already public. Approval requires the public product to exist after the same batch, and every review erases the photo.
9. **Map Links in Suggestions**: `mapLink` must be a Google Maps or Apple Maps `https` address (max 500 characters). `lat`/`lng` may be null only when it is present.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated Product Create**: Anonymous caller tries `create` on `/products/4901305212456` -> `PERMISSION_DENIED`.
2. **Unverified Email Product Write**: Signed-in user with `email_verified: false` tries `create` -> `PERMISSION_DENIED`.
3. **ID Poisoning**: Caller tries `get` or `create` on `/places/../../admin` or 500-char ID -> `PERMISSION_DENIED`.
4. **Coordinate Out of Range**: Caller submits place with `lat: 250` -> `PERMISSION_DENIED`.
5. **Identity Spoofing**: Caller sets `createdByUid: "other_user_uid"` on place create -> `PERMISSION_DENIED`.
6. **Shadow / Ghost Field Injection**: Payload includes extra key `isAdmin: true` -> `PERMISSION_DENIED` (`hasOnly`).
7. **Status Shortcutting on Create**: Caller creates place directly with `status: "verified"` and `verified_count: 5` -> `PERMISSION_DENIED`.
8. **Duplicate Vote Bypass**: Caller tries to increment `verified_count` on `/places/{placeId}` without creating `/places/{placeId}/votes/{uid}`, or votes twice -> `PERMISSION_DENIED`.
9. **Rate Limit Bypass**: Caller submits two places within 5 seconds without updating `/placeRateLimits/{uid}` -> `PERMISSION_DENIED`.
10. **Immutable Field Tampering**: Update attempts to change `created_at`, `id`, or `createdByUid` -> `PERMISSION_DENIED`.
11. **Oversized Photo Payload**: Caller injects 900KB base64 string into `certificate_photo` -> `PERMISSION_DENIED`.
12. **Unauthorized Delete**: Any client attempts `delete` on `/products/*`, `/places/*`, or `/places/*/votes/*` -> `PERMISSION_DENIED`.
