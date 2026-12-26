/**
 * Security tests for firestore.rules — product verdict protection.
 * Needs Java 11+ (Firestore emulator). Run: npm run test:rules
 */
import { after, before, beforeEach, test } from 'node:test';
import fs from 'node:fs';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  Timestamp,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';

const BARCODE = '4901234567894';
let env: RulesTestEnvironment;

function productDoc(overrides: Record<string, unknown> = {}) {
  return {
    barcode: BARCODE,
    name_ja: 'テスト',
    name_en: 'Test',
    manufacturer: 'Maker',
    ingredients: [{ ja: '豚肉', en: 'pork', ar: 'لحم خنزير', status: 'haram' }],
    verdict: 'haram',
    verdict_details: ['contains pork'],
    source: 'openfoodfacts',
    verified_count: 0,
    report_count: 0,
    last_verified: Timestamp.fromDate(new Date('2026-01-01')),
    created_at: Timestamp.fromDate(new Date('2026-01-01')),
    status: 'unverified',
    createdByUid: 'adminUid',
    ...overrides,
  };
}

// A regular signed-in Google user (verified email, no admin claim)
const regular = () =>
  env.authenticatedContext('regularUid', { email: 'u@example.com', email_verified: true }).firestore();
const anonymous = () =>
  env.authenticatedContext('anonUid', { firebase: { sign_in_provider: 'anonymous' } }).firestore();
const admin = () =>
  env.authenticatedContext('adminUid', { email: 'a@example.com', email_verified: true, admin: true }).firestore();

before(async () => {
  env = await initializeTestEnvironment({
    projectId: 'halalk-rules-test',
    firestore: { rules: fs.readFileSync('firestore.rules', 'utf8') },
  });
});

after(async () => {
  await env.cleanup();
});

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), 'products', BARCODE), productDoc());
  });
});

test('regular user CANNOT flip a haram product to halal', async () => {
  await assertFails(
    updateDoc(doc(regular(), 'products', BARCODE), {
      verdict: 'halal',
      verdict_details: [],
      ingredients: [],
      verified_count: 0,
      report_count: 0,
      status: 'unverified',
      last_verified: serverTimestamp(),
    })
  );
  // Double-check the stored value is untouched
  let stored: unknown;
  await env.withSecurityRulesDisabled(async (ctx) => {
    stored = (await getDoc(doc(ctx.firestore(), 'products', BARCODE))).data()?.verdict;
  });
  if (stored !== 'haram') throw new Error(`verdict changed to ${String(stored)}`);
});

test('regular user CANNOT create a new product with any verdict', async () => {
  await assertFails(
    setDoc(
      doc(regular(), 'products', '4909999999999'),
      productDoc({
        barcode: '4909999999999',
        verdict: 'halal',
        createdByUid: 'regularUid',
        created_at: serverTimestamp(),
        last_verified: serverTimestamp(),
      })
    )
  );
});

test('anonymous user CANNOT change a verdict', async () => {
  await assertFails(updateDoc(doc(anonymous(), 'products', BARCODE), { verdict: 'halal' }));
});

test('regular user CANNOT sneak a verdict change into a confirm vote', async () => {
  const db = regular();
  const batch = writeBatch(db);
  batch.set(doc(db, 'products', BARCODE, 'votes', 'regularUid'), {
    uid: 'regularUid',
    voteType: 'confirm',
    createdAt: serverTimestamp(),
  });
  batch.update(doc(db, 'products', BARCODE), {
    verified_count: 1,
    status: 'unverified',
    verdict: 'halal',
    last_verified: serverTimestamp(),
  });
  await assertFails(batch.commit());
});

test('regular user CAN confirm once, but NOT twice', async () => {
  const db = regular();
  const vote = () => {
    const b = writeBatch(db);
    b.set(doc(db, 'products', BARCODE, 'votes', 'regularUid'), {
      uid: 'regularUid',
      voteType: 'confirm',
      createdAt: serverTimestamp(),
    });
    return b;
  };
  const first = vote();
  first.update(doc(db, 'products', BARCODE), {
    verified_count: 1,
    status: 'unverified',
    last_verified: serverTimestamp(),
  });
  await assertSucceeds(first.commit());

  const second = vote();
  second.update(doc(db, 'products', BARCODE), {
    verified_count: 2,
    status: 'unverified',
    last_verified: serverTimestamp(),
  });
  await assertFails(second.commit());
});

test('regular user CANNOT bump the confirm counter without a vote doc', async () => {
  await assertFails(
    updateDoc(doc(regular(), 'products', BARCODE), {
      verified_count: 1,
      status: 'unverified',
      last_verified: serverTimestamp(),
    })
  );
});

test('admin CAN create a product', async () => {
  await assertSucceeds(
    setDoc(
      doc(admin(), 'products', '4908888888888'),
      productDoc({
        barcode: '4908888888888',
        created_at: serverTimestamp(),
        last_verified: serverTimestamp(),
      })
    )
  );
});

test('admin CAN refresh a verdict', async () => {
  await assertSucceeds(
    updateDoc(doc(admin(), 'products', BARCODE), {
      verdict: 'suspicious_high',
      verdict_details: ['re-checked'],
      verified_count: 0,
      report_count: 0,
      status: 'unverified',
      last_verified: serverTimestamp(),
    })
  );
});

test('anyone can still read a product (barcode lookup keeps working)', async () => {
  await assertSucceeds(getDoc(doc(env.unauthenticatedContext().firestore(), 'products', BARCODE)));
});

test('nobody can delete a product', async () => {
  const { deleteDoc } = await import('firebase/firestore');
  await assertFails(deleteDoc(doc(admin(), 'products', BARCODE)));
});

// ---------------------------------------------------------------------------
// Reports with a label photo (reviewed by admins)
// ---------------------------------------------------------------------------
const PHOTO = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD';

function reportDoc(uid: string, overrides: Record<string, unknown> = {}) {
  return {
    barcode: BARCODE,
    reason: 'wrong_verdict',
    note: 'The label lists pork extract',
    photo: PHOTO,
    product_verdict: 'halal',
    reporterUid: uid,
    status: 'open',
    created_at: serverTimestamp(),
    ...overrides,
  };
}

function fileReport(
  db: ReturnType<typeof regular>,
  uid: string,
  overrides: Record<string, unknown> = {},
  submissionCount = 1
) {
  const b = writeBatch(db);
  b.set(doc(db, 'reportRateLimits', uid), {
    uid,
    submissionCount,
    lastSubmittedAt: serverTimestamp(),
  });
  b.set(doc(db, 'reports', `${uid}_${submissionCount}`), reportDoc(uid, overrides));
  return b.commit();
}

async function seedReport(id = 'report0001', uid = 'regularUid') {
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), 'reports', id), {
      ...reportDoc(uid),
      created_at: Timestamp.fromDate(new Date('2026-01-01')),
    });
  });
}

test('reports: anonymous user CAN file a report with a photo', async () => {
  await assertSucceeds(fileReport(anonymous(), 'anonUid'));
});

test('reports: CANNOT file a second report within a minute', async () => {
  const db = regular();
  await assertSucceeds(fileReport(db, 'regularUid'));
  await assertFails(fileReport(db, 'regularUid', {}, 2));
});

test('reports: CANNOT file without bumping the rate limit, or for someone else', async () => {
  await assertFails(setDoc(doc(regular(), 'reports', 'report0001'), reportDoc('regularUid')));
  await assertFails(fileReport(regular(), 'regularUid', { reporterUid: 'otherUid' }));
});

test('reports: CANNOT file one that is already accepted, or with a non-JPEG photo', async () => {
  await assertFails(fileReport(regular(), 'regularUid', { status: 'accepted' }));
  await assertFails(
    fileReport(regular(), 'regularUid', { photo: 'data:text/html;base64,PHNjcmlwdD4=' })
  );
});

test('reports: unauthenticated visitor CANNOT file a report', async () => {
  const db = env.unauthenticatedContext().firestore();
  await assertFails(setDoc(doc(db, 'reports', 'report0001'), reportDoc('nobody')));
});

test('reports: a report CANNOT change the product verdict', async () => {
  await assertSucceeds(fileReport(regular(), 'regularUid'));
  let stored: unknown;
  await env.withSecurityRulesDisabled(async (ctx) => {
    stored = (await getDoc(doc(ctx.firestore(), 'products', BARCODE))).data()?.verdict;
  });
  if (stored !== 'haram') throw new Error(`verdict changed to ${String(stored)}`);
});

test('reports: reporter can read own report, other users cannot, admin can list', async () => {
  await seedReport();
  const { collection, getDocs } = await import('firebase/firestore');
  await assertSucceeds(getDoc(doc(regular(), 'reports', 'report0001')));
  await assertFails(getDoc(doc(anonymous(), 'reports', 'report0001')));
  await assertFails(getDocs(collection(regular(), 'reports')));
  await assertSucceeds(getDocs(collection(admin(), 'reports')));
});

test('reports: regular user CANNOT review (accept) a report', async () => {
  await seedReport();
  await assertFails(
    updateDoc(doc(regular(), 'reports', 'report0001'), {
      status: 'accepted',
      admin_note: '',
      reviewedByUid: 'regularUid',
      reviewed_at: serverTimestamp(),
    })
  );
});

test('reports: admin CAN review, but CANNOT rewrite the report content', async () => {
  await seedReport();
  await assertFails(
    updateDoc(doc(admin(), 'reports', 'report0001'), {
      status: 'accepted',
      admin_note: 'ok',
      reviewedByUid: 'adminUid',
      reviewed_at: serverTimestamp(),
      note: 'changed by admin',
    })
  );
  await assertSucceeds(
    updateDoc(doc(admin(), 'reports', 'report0001'), {
      status: 'accepted',
      admin_note: 'Fixed the product verdict',
      reviewedByUid: 'adminUid',
      reviewed_at: serverTimestamp(),
    })
  );
});

test('reports: a realistic 600 KB photo is accepted, a 1 MB one is refused', async () => {
  const big = 'data:image/jpeg;base64,' + 'A'.repeat(600_000);
  await assertSucceeds(fileReport(regular(), 'regularUid', { photo: big }));
  const tooBig = 'data:image/jpeg;base64,' + 'A'.repeat(950_000);
  await assertFails(fileReport(anonymous(), 'anonUid', { photo: tooBig }));
});

test('trial usage: counts up to 5 free AI scans, never a 6th', async () => {
  const crypto = await import('node:crypto');
  const uidHash = crypto.createHash('sha256').update('regularUid').digest('hex');
  const db = regular();
  const ref = doc(db, 'trial_usage', uidHash);
  await assertSucceeds(setDoc(ref, { uidHash, count: 1 }));
  for (let c = 2; c <= 5; c++) await assertSucceeds(updateDoc(ref, { count: c }));
  await assertFails(updateDoc(ref, { count: 6 }));
});

// ---------------------------------------------------------------------------
// "Verified by Halalk" places & announcements (admin-managed)
// ---------------------------------------------------------------------------
function verifiedPlaceDoc(uid: string, overrides: Record<string, unknown> = {}) {
  return {
    name: 'Halal Ramen Asakusa',
    type: 'restaurant',
    address: 'Taito, Tokyo',
    lat: 35.71,
    lng: 139.79,
    description: 'Certified by JMA',
    link: 'https://example.com',
    phone: '+81 3-1234-5678',
    active: true,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    createdByUid: uid,
    ...overrides,
  };
}

async function seedVerifiedPlace(id: string, overrides: Record<string, unknown> = {}) {
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), 'verifiedPlaces', id), {
      ...verifiedPlaceDoc('adminUid', overrides),
      createdAt: Timestamp.fromDate(new Date('2026-01-01')),
      updatedAt: Timestamp.fromDate(new Date('2026-01-01')),
    });
  });
}

test('verified places: admin CAN add a place and an announcement without location', async () => {
  await assertSucceeds(setDoc(doc(admin(), 'verifiedPlaces', 'place0001'), verifiedPlaceDoc('adminUid')));
  await assertSucceeds(
    setDoc(
      doc(admin(), 'verifiedPlaces', 'place0002'),
      verifiedPlaceDoc('adminUid', { type: 'announcement', lat: null, lng: null })
    )
  );
});

test('verified places: regular, anonymous and signed-out users CANNOT add or edit', async () => {
  await assertFails(setDoc(doc(regular(), 'verifiedPlaces', 'place0001'), verifiedPlaceDoc('regularUid')));
  await assertFails(setDoc(doc(anonymous(), 'verifiedPlaces', 'place0001'), verifiedPlaceDoc('anonUid')));
  await assertFails(
    setDoc(doc(env.unauthenticatedContext().firestore(), 'verifiedPlaces', 'place0001'), verifiedPlaceDoc('x'))
  );
  await seedVerifiedPlace('place0009');
  await assertFails(
    updateDoc(doc(regular(), 'verifiedPlaces', 'place0009'), { name: 'Hacked', updatedAt: serverTimestamp() })
  );
  await assertFails(deleteDocFor(regular(), 'place0009'));
});

test('verified places: CANNOT store a bad type, a place without location, or a javascript: link', async () => {
  const db = admin();
  await assertFails(setDoc(doc(db, 'verifiedPlaces', 'place0001'), verifiedPlaceDoc('adminUid', { type: 'casino' })));
  await assertFails(
    setDoc(doc(db, 'verifiedPlaces', 'place0002'), verifiedPlaceDoc('adminUid', { lat: null, lng: null }))
  );
  await assertFails(
    setDoc(doc(db, 'verifiedPlaces', 'place0003'), verifiedPlaceDoc('adminUid', { link: 'javascript:alert(1)' }))
  );
  await assertFails(
    setDoc(doc(db, 'verifiedPlaces', 'place0004'), verifiedPlaceDoc('adminUid', { extra: 'field' }))
  );
});

test('verified places: anyone reads active entries; hidden ones only the admin', async () => {
  const { collection, getDocs, query, where } = await import('firebase/firestore');
  await seedVerifiedPlace('place0001');
  await seedVerifiedPlace('place0002', { active: false });
  const visitor = env.unauthenticatedContext().firestore();
  await assertSucceeds(getDoc(doc(visitor, 'verifiedPlaces', 'place0001')));
  await assertFails(getDoc(doc(visitor, 'verifiedPlaces', 'place0002')));
  await assertSucceeds(getDocs(query(collection(visitor, 'verifiedPlaces'), where('active', '==', true))));
  await assertFails(getDocs(collection(visitor, 'verifiedPlaces')));
  await assertSucceeds(getDocs(collection(admin(), 'verifiedPlaces')));
});

test('verified places: admin CAN edit and hide, but CANNOT change createdAt or the creator', async () => {
  await seedVerifiedPlace('place0001');
  const ref = doc(admin(), 'verifiedPlaces', 'place0001');
  await assertSucceeds(updateDoc(ref, { active: false, name: 'Renamed', updatedAt: serverTimestamp() }));
  await assertFails(updateDoc(ref, { createdAt: serverTimestamp(), updatedAt: serverTimestamp() }));
  await assertFails(updateDoc(ref, { createdByUid: 'someoneElse', updatedAt: serverTimestamp() }));
});

async function deleteDocFor(db: ReturnType<typeof regular>, id: string) {
  const { deleteDoc } = await import('firebase/firestore');
  return deleteDoc(doc(db, 'verifiedPlaces', id));
}

// ---------------------------------------------------------------------------
// Place suggestions from users (pending until an admin approves)
// ---------------------------------------------------------------------------
function suggestionDoc(uid: string, overrides: Record<string, unknown> = {}) {
  return {
    name: 'Halal Curry Shinjuku',
    type: 'restaurant',
    address: 'Shinjuku, Tokyo',
    lat: 35.69,
    lng: 139.7,
    note: 'Owner is Muslim',
    suggestedByUid: uid,
    status: 'pending',
    createdAt: serverTimestamp(),
    ...overrides,
  };
}

function suggest(
  db: ReturnType<typeof regular>,
  uid: string,
  overrides: Record<string, unknown> = {},
  submissionCount = 1
) {
  const b = writeBatch(db);
  b.set(doc(db, 'suggestionRateLimits', uid), { uid, submissionCount, lastSubmittedAt: serverTimestamp() });
  b.set(doc(db, 'placeSuggestions', `${uid}_${submissionCount}`), suggestionDoc(uid, overrides));
  return b.commit();
}

async function seedSuggestion(id = 'sugg0001', overrides: Record<string, unknown> = {}) {
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), 'placeSuggestions', id), {
      ...suggestionDoc('regularUid', overrides),
      createdAt: Timestamp.fromDate(new Date('2026-01-01')),
    });
  });
}

test('suggestions: anonymous and signed-in users CAN suggest; signed-out visitors cannot', async () => {
  await assertSucceeds(suggest(anonymous(), 'anonUid'));
  await assertSucceeds(suggest(regular(), 'regularUid'));
  const visitor = env.unauthenticatedContext().firestore();
  await assertFails(setDoc(doc(visitor, 'placeSuggestions', 'sugg0003'), suggestionDoc('nobody')));
});

test('suggestions: CANNOT skip the rate limit, send two in a minute, or pose as someone else', async () => {
  await assertFails(setDoc(doc(regular(), 'placeSuggestions', 'sugg0001'), suggestionDoc('regularUid')));
  const db = regular();
  await assertSucceeds(suggest(db, 'regularUid'));
  await assertFails(suggest(db, 'regularUid', {}, 2));
  await assertFails(suggest(anonymous(), 'anonUid', { suggestedByUid: 'regularUid' }));
});

test('suggestions: CANNOT self-approve, add extra fields, or skip the location', async () => {
  await assertFails(suggest(regular(), 'regularUid', { status: 'approved' }));
  await assertFails(suggest(regular(), 'regularUid', { active: true }));
  await assertFails(suggest(regular(), 'regularUid', { lat: null, lng: null }));
  await assertFails(suggest(regular(), 'regularUid', { type: 'announcement' }));
});

test('suggestions: only the admin can read them (not even the person who sent it)', async () => {
  const { collection, getDocs } = await import('firebase/firestore');
  await seedSuggestion();
  await assertFails(getDoc(doc(regular(), 'placeSuggestions', 'sugg0001')));
  await assertFails(getDocs(collection(regular(), 'placeSuggestions')));
  await assertFails(getDocs(collection(env.unauthenticatedContext().firestore(), 'placeSuggestions')));
  await assertSucceeds(getDocs(collection(admin(), 'placeSuggestions')));
});

test('suggestions: a regular user CANNOT approve or reject', async () => {
  await seedSuggestion();
  await assertFails(
    updateDoc(doc(regular(), 'placeSuggestions', 'sugg0001'), {
      status: 'rejected',
      reviewedByUid: 'regularUid',
      reviewedAt: serverTimestamp(),
    })
  );
});

test('suggestions: admin approves by copying into verifiedPlaces in one batch; approve without the copy fails', async () => {
  await seedSuggestion();
  const db = admin();
  await assertFails(
    updateDoc(doc(db, 'placeSuggestions', 'sugg0001'), {
      status: 'approved',
      approvedPlaceId: 'place0001',
      reviewedByUid: 'adminUid',
      reviewedAt: serverTimestamp(),
    })
  );
  const b = writeBatch(db);
  b.set(doc(db, 'verifiedPlaces', 'place0001'), verifiedPlaceDoc('adminUid'));
  b.update(doc(db, 'placeSuggestions', 'sugg0001'), {
    status: 'approved',
    approvedPlaceId: 'place0001',
    reviewedByUid: 'adminUid',
    reviewedAt: serverTimestamp(),
  });
  await assertSucceeds(b.commit());
  // Once reviewed it cannot be flipped again.
  await assertFails(
    updateDoc(doc(db, 'placeSuggestions', 'sugg0001'), {
      status: 'rejected',
      reviewedByUid: 'adminUid',
      reviewedAt: serverTimestamp(),
    })
  );
});

test('suggestions: admin CAN reject, but CANNOT rewrite what the user sent', async () => {
  await seedSuggestion();
  const ref = doc(admin(), 'placeSuggestions', 'sugg0001');
  await assertFails(
    updateDoc(ref, { status: 'rejected', name: 'Changed', reviewedByUid: 'adminUid', reviewedAt: serverTimestamp() })
  );
  await assertSucceeds(updateDoc(ref, { status: 'rejected', reviewedByUid: 'adminUid', reviewedAt: serverTimestamp() }));
});

// ---------------------------------------------------------------------------
// Optional accounts: userProfiles (owner-only; admin reads opted-in only)
// ---------------------------------------------------------------------------
const member = (uid = 'memberUid', email = 'Member@Example.com', verified = false) =>
  env
    .authenticatedContext(uid, { email, email_verified: verified, firebase: { sign_in_provider: 'password' } })
    .firestore();

function profileDoc(uid: string, overrides: Record<string, unknown> = {}) {
  return {
    uid,
    displayName: 'Sara',
    email: 'member@example.com',
    emailVerified: false,
    updatesConsent: false,
    consentUpdatedAt: serverTimestamp(),
    privacyPolicyVersion: '2026-12-08-draft',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    ...overrides,
  };
}

async function seedProfile(uid: string, overrides: Record<string, unknown> = {}) {
  const old = Timestamp.fromDate(new Date('2026-01-01'));
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), 'userProfiles', uid), {
      ...profileDoc(uid, overrides),
      consentUpdatedAt: old,
      createdAt: old,
      updatedAt: old,
    });
  });
}

test('profiles: a signed-up user CAN create their own profile (consent off or on)', async () => {
  await assertSucceeds(setDoc(doc(member(), 'userProfiles', 'memberUid'), profileDoc('memberUid')));
  await assertSucceeds(
    setDoc(
      doc(member('m2', 'm2@example.com'), 'userProfiles', 'm2'),
      profileDoc('m2', { email: 'm2@example.com', updatesConsent: true })
    )
  );
});

test('profiles: anonymous users and other accounts CANNOT create or read someone else’s profile', async () => {
  await assertFails(setDoc(doc(anonymous(), 'userProfiles', 'anonUid'), profileDoc('anonUid')));
  await assertFails(setDoc(doc(member('otherUid', 'member@example.com'), 'userProfiles', 'memberUid'), profileDoc('memberUid')));
  await seedProfile('memberUid');
  await assertSucceeds(getDoc(doc(member(), 'userProfiles', 'memberUid')));
  await assertFails(getDoc(doc(member('otherUid', 'o@example.com'), 'userProfiles', 'memberUid')));
  await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), 'userProfiles', 'memberUid')));
});

test('profiles: CANNOT use another email, fake email verification, or add fields', async () => {
  const db = member();
  await assertFails(setDoc(doc(db, 'userProfiles', 'memberUid'), profileDoc('memberUid', { email: 'victim@example.com' })));
  await assertFails(setDoc(doc(db, 'userProfiles', 'memberUid'), profileDoc('memberUid', { emailVerified: true })));
  await assertFails(setDoc(doc(db, 'userProfiles', 'memberUid'), profileDoc('memberUid', { admin: true })));
});

test('profiles: changing consent must stamp the time; createdAt is fixed', async () => {
  await seedProfile('memberUid');
  const ref = doc(member(), 'userProfiles', 'memberUid');
  await assertFails(updateDoc(ref, { updatesConsent: true, updatedAt: serverTimestamp() }));
  await assertSucceeds(
    updateDoc(ref, { updatesConsent: true, consentUpdatedAt: serverTimestamp(), updatedAt: serverTimestamp() })
  );
  await assertFails(updateDoc(ref, { createdAt: serverTimestamp(), updatedAt: serverTimestamp() }));
});

test('profiles: admin CAN list opted-in users only, and CANNOT edit profiles', async () => {
  const { collection, getDocs, query, where } = await import('firebase/firestore');
  await seedProfile('memberUid', { updatesConsent: true });
  await seedProfile('quietUid', { updatesConsent: false });
  const a = admin();
  await assertSucceeds(getDocs(query(collection(a, 'userProfiles'), where('updatesConsent', '==', true))));
  await assertFails(getDocs(collection(a, 'userProfiles')));
  await assertFails(getDoc(doc(a, 'userProfiles', 'quietUid')));
  await assertFails(updateDoc(doc(a, 'userProfiles', 'memberUid'), { updatesConsent: false }));
  await assertFails(getDocs(query(collection(member(), 'userProfiles'), where('updatesConsent', '==', true))));
});

test('profiles: the owner CAN delete their profile, nobody else can', async () => {
  const { deleteDoc } = await import('firebase/firestore');
  await seedProfile('memberUid');
  await assertFails(deleteDoc(doc(member('otherUid', 'o@example.com'), 'userProfiles', 'memberUid')));
  await assertSucceeds(deleteDoc(doc(member(), 'userProfiles', 'memberUid')));
});

// ---------------------------------------------------------------------------
// Star ratings for verified places
// ---------------------------------------------------------------------------
function rate(
  db: ReturnType<typeof regular>,
  uid: string,
  placeId: string,
  stars: number,
  comment = '',
  opts: { status?: string; submissionCount?: number; id?: string; createdAt?: unknown } = {}
) {
  const b = writeBatch(db);
  b.set(doc(db, 'ratingRateLimits', uid), {
    uid,
    submissionCount: opts.submissionCount ?? 1,
    lastSubmittedAt: serverTimestamp(),
  });
  b.set(doc(db, 'placeRatings', opts.id ?? `${placeId}__${uid}`), {
    placeId,
    uid,
    stars,
    comment,
    status: opts.status ?? (comment ? 'pending' : 'approved'),
    createdAt: opts.createdAt ?? serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return b.commit();
}

test('ratings: anonymous user CAN rate a verified place; stars-only is approved at once', async () => {
  await seedVerifiedPlace('place0001');
  await assertSucceeds(rate(anonymous(), 'anonUid', 'place0001', 5));
  const visitor = env.unauthenticatedContext().firestore();
  await assertSucceeds(getDoc(doc(visitor, 'placeRatings', 'place0001__anonUid')));
});

test('ratings: a comment must wait as pending and is hidden from the public', async () => {
  await seedVerifiedPlace('place0001');
  await assertFails(rate(regular(), 'regularUid', 'place0001', 4, 'Great', { status: 'approved' }));
  await assertSucceeds(rate(regular(), 'regularUid', 'place0001', 4, 'Great'));
  await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), 'placeRatings', 'place0001__regularUid')));
  await assertSucceeds(getDoc(doc(regular(), 'placeRatings', 'place0001__regularUid')));
});

test('ratings: one per user per place, valid stars, active places only, rate limited', async () => {
  await seedVerifiedPlace('place0001');
  await seedVerifiedPlace('place0002', { active: false });
  await assertFails(rate(regular(), 'regularUid', 'place0001', 5, '', { id: 'place0001__someoneElse' }));
  await assertFails(rate(regular(), 'regularUid', 'place0001', 6));
  await assertFails(rate(regular(), 'regularUid', 'place0002', 5));
  await assertFails(rate(env.unauthenticatedContext().firestore(), 'nobody', 'place0001', 5));
  const db = regular();
  await assertSucceeds(rate(db, 'regularUid', 'place0001', 5));
  // Changing it again within 30 s is refused by the rate limit.
  await assertFails(rate(db, 'regularUid', 'place0001', 3, '', { submissionCount: 2 }));
});

test('ratings: admin CAN approve or reject a pending comment; users CANNOT approve their own', async () => {
  await seedVerifiedPlace('place0001');
  await assertSucceeds(rate(regular(), 'regularUid', 'place0001', 2, 'Not halal anymore?'));
  await assertFails(
    updateDoc(doc(regular(), 'placeRatings', 'place0001__regularUid'), { status: 'approved', reviewedAt: serverTimestamp() })
  );
  await assertFails(
    updateDoc(doc(admin(), 'placeRatings', 'place0001__regularUid'), { comment: 'edited', status: 'approved', reviewedAt: serverTimestamp() })
  );
  await assertSucceeds(
    updateDoc(doc(admin(), 'placeRatings', 'place0001__regularUid'), { status: 'approved', reviewedAt: serverTimestamp() })
  );
});

test('ratings: public list must ask for approved ratings only; admin lists pending', async () => {
  const { collection, getDocs, query, where } = await import('firebase/firestore');
  await seedVerifiedPlace('place0001');
  await assertSucceeds(rate(regular(), 'regularUid', 'place0001', 4, 'Nice'));
  const visitor = env.unauthenticatedContext().firestore();
  await assertSucceeds(
    getDocs(query(collection(visitor, 'placeRatings'), where('placeId', '==', 'place0001'), where('status', '==', 'approved')))
  );
  await assertFails(getDocs(query(collection(visitor, 'placeRatings'), where('placeId', '==', 'place0001'))));
  await assertSucceeds(getDocs(query(collection(admin(), 'placeRatings'), where('status', '==', 'pending'))));
});

test('ratings: owner can read own missing rating slot without error', async () => {
  await seedVerifiedPlace('place0001');
  await assertSucceeds(getDoc(doc(regular(), 'placeRatings', 'place0001__regularUid')));
});

// ---------------------------------------------------------------------------
// "Contact us" messages
// ---------------------------------------------------------------------------
type RulesDb = ReturnType<typeof anonymous>;
function sendMessage(db: RulesDb, uid: string, count = 1, overrides: Record<string, unknown> = {}) {
  const b = writeBatch(db);
  b.set(doc(db, 'messageRateLimits', uid), { uid, submissionCount: count, lastSubmittedAt: serverTimestamp() });
  b.set(doc(db, 'messages', `${uid}_${count}`), {
    text: 'hello', senderUid: uid, status: 'open', created_at: serverTimestamp(), ...overrides,
  });
  return b.commit();
}
const closing = (reply: string) => ({ status: 'closed', reply, reviewed_at: serverTimestamp() });

test('messages: anonymous sender CAN send and read their own; others CANNOT read it', async () => {
  await assertSucceeds(sendMessage(anonymous(), 'anonUid'));
  await assertSucceeds(getDoc(doc(anonymous(), 'messages', 'anonUid_1')));
  await assertFails(getDoc(doc(regular(), 'messages', 'anonUid_1')));
  await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), 'messages', 'anonUid_1')));
});

test('messages: rate limited, no forged sender, reply, status or oversized text', async () => {
  await assertFails(sendMessage(anonymous(), 'anonUid', 1, { senderUid: 'regularUid' }));
  await assertFails(sendMessage(anonymous(), 'anonUid', 1, { reply: 'fake' }));
  await assertFails(sendMessage(anonymous(), 'anonUid', 1, { status: 'closed' }));
  await assertFails(sendMessage(anonymous(), 'anonUid', 1, { text: 'x'.repeat(1001) }));
  await assertSucceeds(sendMessage(anonymous(), 'anonUid'));
  await assertFails(sendMessage(anonymous(), 'anonUid', 2));
});

test('messages: only the admin CAN reply, and cannot change the text', async () => {
  await assertSucceeds(sendMessage(anonymous(), 'anonUid'));
  await assertFails(updateDoc(doc(anonymous(), 'messages', 'anonUid_1'), closing('fake')));
  await assertFails(updateDoc(doc(admin(), 'messages', 'anonUid_1'), { ...closing('ok'), text: 'changed' }));
  await assertSucceeds(updateDoc(doc(admin(), 'messages', 'anonUid_1'), closing('ok')));
});

// ---------------------------------------------------------------------------
// Community places: only the admin verifies
// ---------------------------------------------------------------------------
test('places: confirmations CANNOT verify a place; only the admin can', async () => {
  await env.withSecurityRulesDisabled(async (ctx) => {
    const now = Timestamp.fromDate(new Date('2026-01-01'));
    await setDoc(doc(ctx.firestore(), 'places', 'plc_1'), {
      id: 'plc_1', name_ja: 'x', name_en: '', name_ar: '', type: 'restaurant', lat: 35, lng: 139,
      address: '', halal_level: 'certified', notes: '', source: 'user', verified_count: 5, report_count: 0,
      status: 'unverified', last_verified: now, created_at: now, createdByUid: 'someone',
    });
  });
  const vote = (extra: Record<string, unknown>) => {
    const db = anonymous();
    const b = writeBatch(db);
    b.set(doc(db, 'places', 'plc_1', 'votes', 'anonUid'), { uid: 'anonUid', voteType: 'confirm', createdAt: serverTimestamp() });
    b.update(doc(db, 'places', 'plc_1'), { verified_count: 6, last_verified: serverTimestamp(), ...extra });
    return b.commit();
  };
  await assertFails(vote({ status: 'verified' }));
  await assertSucceeds(vote({}));
  const status = { status: 'verified', last_verified: serverTimestamp() };
  await assertFails(updateDoc(doc(anonymous(), 'places', 'plc_1'), status));
  await assertFails(updateDoc(doc(regular(), 'places', 'plc_1'), status));
  await assertSucceeds(updateDoc(doc(admin(), 'places', 'plc_1'), status));
});

test('rate limits: one batch CANNOT carry several messages, reports or suggestions', async () => {
  const cases = [
    ['messageRateLimits', 'messages', { text: 'x', senderUid: 'anonUid', status: 'open', created_at: serverTimestamp() }],
    ['reportRateLimits', 'reports', reportDoc('anonUid')],
    ['suggestionRateLimits', 'placeSuggestions', suggestionDoc('anonUid')],
  ] as const;
  for (const [limits, name, data] of cases) {
    const db = anonymous();
    const b = writeBatch(db);
    b.set(doc(db, limits, 'anonUid'), { uid: 'anonUid', submissionCount: 1, lastSubmittedAt: serverTimestamp() });
    b.set(doc(db, name, 'anonUid_1'), data);
    b.set(doc(db, name, 'anonUid_2'), data);
    await assertFails(b.commit());
  }
});

test('suggestions: a map link alone is accepted, but only from Google or Apple Maps', async () => {
  const only = (mapLink: unknown) => ({ lat: null, lng: null, mapLink });
  await assertFails(suggest(anonymous(), 'anonUid', only('https://evil.example/maps')));
  await assertFails(suggest(anonymous(), 'anonUid', only('https://google.com.evil.example/maps/x')));
  await assertFails(suggest(anonymous(), 'anonUid', only('javascript:alert(1)//https://maps.app.goo.gl/x')));
  await assertFails(suggest(anonymous(), 'anonUid', only('https://maps.app.goo.gl/x y')));
  await assertFails(suggest(anonymous(), 'anonUid', only(`https://maps.app.goo.gl/${'x'.repeat(500)}`)));
  await assertFails(suggest(anonymous(), 'anonUid', { lat: null, mapLink: 'https://maps.app.goo.gl/abc' }));
  await assertSucceeds(suggest(anonymous(), 'anonUid', only('https://maps.app.goo.gl/SFuKCoL5QbTWrVQB6?g_st=ic')));
  await assertSucceeds(suggest(regular(), 'regularUid', only('https://maps.apple/p/abcDEF')));
  // Approving still needs a real location: a public place cannot be saved without one.
  const a = admin();
  const b = writeBatch(a);
  b.set(doc(a, 'verifiedPlaces', 'fromlink1'), {
    name: 'A', type: 'restaurant', address: '', lat: null, lng: null, description: '', active: true,
    createdByUid: 'adminUid', createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
  });
  await assertFails(b.commit());
});

// ---------------------------------------------------------------------------
// Products sent by users (private until the admin sets the verdict)
// ---------------------------------------------------------------------------
const NEW_BARCODE = '4900000000009';

function submissionDoc(uid: string, overrides: Record<string, unknown> = {}) {
  return {
    barcode: NEW_BARCODE,
    name: 'クッキー',
    ingredients_text: '小麦粉、砂糖',
    photo: 'data:image/jpeg;base64,AAAA',
    submittedByUid: uid,
    status: 'pending',
    created_at: serverTimestamp(),
    ...overrides,
  };
}

function sendProduct(
  db: ReturnType<typeof regular>,
  uid: string,
  overrides: Record<string, unknown> = {},
  submissionCount = 1
) {
  const b = writeBatch(db);
  b.set(doc(db, 'productSubmissionRateLimits', uid), { uid, submissionCount, lastSubmittedAt: serverTimestamp() });
  b.set(doc(db, 'productSubmissions', `${uid}_${submissionCount}`), submissionDoc(uid, overrides));
  return b.commit();
}

function reviewProduct(
  db: ReturnType<typeof regular>,
  uid: string,
  status: string,
  opts: { publish?: boolean; photo?: string; extra?: Record<string, unknown> } = {}
) {
  const b = writeBatch(db);
  if (opts.publish) {
    b.set(doc(db, 'products', NEW_BARCODE), productDoc({
      barcode: NEW_BARCODE, verdict: 'halal', source: 'user_photo', admin_reviewed: true, createdByUid: uid,
      created_at: serverTimestamp(), last_verified: serverTimestamp(),
    }));
  }
  b.update(doc(db, 'productSubmissions', 'anonUid_1'), {
    status, photo: opts.photo ?? '', reviewedByUid: uid, reviewed_at: serverTimestamp(), ...opts.extra,
  });
  return b.commit();
}

test('products from users: anyone CAN send one, and nothing becomes public', async () => {
  await assertSucceeds(sendProduct(anonymous(), 'anonUid'));
  const visitor = env.unauthenticatedContext().firestore();
  const snap = await assertSucceeds(getDoc(doc(visitor, 'products', NEW_BARCODE)));
  if (snap.exists()) throw new Error('the product leaked to the public list');
  await assertFails(setDoc(doc(visitor, 'productSubmissions', 'nobody_1'), submissionDoc('nobody')));
});

test('products from users: CANNOT send a verdict, approve themselves, or pose as someone else', async () => {
  await assertFails(sendProduct(anonymous(), 'anonUid', { verdict: 'halal' }));
  await assertFails(sendProduct(anonymous(), 'anonUid', { status: 'approved' }));
  await assertFails(sendProduct(anonymous(), 'anonUid', { submittedByUid: 'regularUid' }));
  await assertFails(sendProduct(anonymous(), 'anonUid', { reviewedByUid: 'anonUid' }));
  await assertSucceeds(sendProduct(anonymous(), 'anonUid'));
  await assertFails(reviewProduct(anonymous(), 'anonUid', 'approved', { publish: true }));
  await assertFails(reviewProduct(regular(), 'regularUid', 'approved', { publish: true }));
  await assertFails(reviewProduct(regular(), 'regularUid', 'rejected'));
});

test('products from users: bad barcode, photo or size, empty, or already public are refused', async () => {
  const bad = [
    { barcode: 'abc12345' },
    { barcode: BARCODE }, // already in products
    { photo: 'data:image/svg+xml;base64,AAAA' },
    { photo: 'https://evil.example/x.jpg' },
    { photo: 'data:image/jpeg;base64,' + 'A'.repeat(900_000) },
    { name: '' },
    { ingredients_text: 'x'.repeat(3001) },
    { photo: '', ingredients_text: '' },
  ];
  for (const o of bad) await assertFails(sendProduct(anonymous(), 'anonUid', o));
  await assertSucceeds(sendProduct(anonymous(), 'anonUid', { photo: 'data:image/jpeg;base64,' + 'A'.repeat(600_000) }));
});

test('products from users: one per minute, one per batch', async () => {
  const db = anonymous();
  await assertFails(setDoc(doc(db, 'productSubmissions', 'anonUid_1'), submissionDoc('anonUid')));
  const b = writeBatch(db);
  b.set(doc(db, 'productSubmissionRateLimits', 'anonUid'), { uid: 'anonUid', submissionCount: 1, lastSubmittedAt: serverTimestamp() });
  b.set(doc(db, 'productSubmissions', 'anonUid_1'), submissionDoc('anonUid'));
  b.set(doc(db, 'productSubmissions', 'anonUid_2'), submissionDoc('anonUid'));
  await assertFails(b.commit());
  await assertSucceeds(sendProduct(db, 'anonUid'));
  await assertFails(sendProduct(db, 'anonUid', {}, 2));
});

test('products from users: only the admin can read them', async () => {
  const { collection, getDocs } = await import('firebase/firestore');
  await assertSucceeds(sendProduct(anonymous(), 'anonUid'));
  await assertFails(getDoc(doc(anonymous(), 'productSubmissions', 'anonUid_1')));
  await assertFails(getDocs(collection(regular(), 'productSubmissions')));
  await assertSucceeds(getDocs(collection(admin(), 'productSubmissions')));
});

test('products from users: admin approves and publishes together; the photo must go; content is fixed', async () => {
  await assertSucceeds(sendProduct(anonymous(), 'anonUid'));
  await assertFails(reviewProduct(admin(), 'adminUid', 'approved')); // no public product
  await assertFails(reviewProduct(admin(), 'adminUid', 'approved', { publish: true, photo: 'data:image/jpeg;base64,AAAA' }));
  await assertFails(reviewProduct(admin(), 'adminUid', 'approved', { publish: true, extra: { name: 'changed' } }));
  await assertSucceeds(reviewProduct(admin(), 'adminUid', 'approved', { publish: true }));
  await assertFails(reviewProduct(admin(), 'adminUid', 'rejected')); // already reviewed
  // The reviewed badge and verdict stay out of reach for everyone else.
  const ref = doc(regular(), 'products', NEW_BARCODE);
  await assertFails(updateDoc(ref, { admin_reviewed: false, last_verified: serverTimestamp() }));
  await assertFails(updateDoc(ref, { verdict: 'haram', last_verified: serverTimestamp() }));
});

test('products from users: admin CAN reject, and nothing is published', async () => {
  await assertSucceeds(sendProduct(anonymous(), 'anonUid'));
  await assertSucceeds(reviewProduct(admin(), 'adminUid', 'rejected'));
  const snap = await getDoc(doc(admin(), 'products', NEW_BARCODE));
  if (snap.exists()) throw new Error('a rejected product was published');
});
