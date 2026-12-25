import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_IMAGE_BYTES,
  createIpRateLimiter,
  redactApiKeys,
  validateImagePayload,
} from './serverSecurity';

test('validateImagePayload accepts valid JPEG/PNG data URLs under 4 MB', () => {
  const smallBytes = Buffer.alloc(128, 0xab).toString('base64');
  const res = validateImagePayload(`data:image/jpeg;base64,${smallBytes}`, 'image/jpeg');
  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.mimeType, 'image/jpeg');
    assert.equal(res.byteLength, 128);
  }
});

test('validateImagePayload rejects non-image MIME types', () => {
  const sample = Buffer.from('<svg></svg>').toString('base64');
  const svgRes = validateImagePayload(`data:image/svg+xml;base64,${sample}`);
  assert.equal(svgRes.ok, false);
  if (!svgRes.ok) {
    assert.equal(svgRes.statusCode, 400);
    assert.equal(svgRes.code, 'UNSUPPORTED_MIME_TYPE');
  }

  const pdfRes = validateImagePayload(Buffer.from('%PDF-1.4').toString('base64'), 'application/pdf');
  assert.equal(pdfRes.ok, false);
  if (!pdfRes.ok) {
    assert.equal(pdfRes.statusCode, 400);
    assert.equal(pdfRes.code, 'UNSUPPORTED_MIME_TYPE');
  }
});

test('validateImagePayload rejects images larger than 4 MB', () => {
  const oversized = Buffer.alloc(MAX_IMAGE_BYTES + 10, 0x01).toString('base64');
  const res = validateImagePayload(oversized, 'image/png');
  assert.equal(res.ok, false);
  if (!res.ok) {
    assert.equal(res.statusCode, 413);
    assert.equal(res.code, 'IMAGE_TOO_LARGE');
  }
});

test('createIpRateLimiter enforces per-IP limits and resets after window', () => {
  const limiter = createIpRateLimiter({ windowMs: 60_000, maxRequests: 3 });
  const t0 = 1_000_000;

  assert.equal(limiter.check('1.2.3.4', t0).allowed, true);
  assert.equal(limiter.check('1.2.3.4', t0 + 100).allowed, true);
  assert.equal(limiter.check('1.2.3.4', t0 + 200).allowed, true);

  const blocked = limiter.check('1.2.3.4', t0 + 300);
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.remaining, 0);

  // Different IP is unaffected
  assert.equal(limiter.check('5.6.7.8', t0 + 300).allowed, true);

  // Window expires -> allowed again
  assert.equal(limiter.check('1.2.3.4', t0 + 60_001).allowed, true);
});

test('redactApiKeys strips Google API keys from error messages', () => {
  const leaked = 'Request failed for https://example.com?key=AIzaSyDummySecretValue1234567890';
  const safe = redactApiKeys(leaked);
  assert.equal(safe.includes('AIzaSyDummySecretValue1234567890'), false);
  assert.equal(safe.includes('[REDACTED'), true);
});
