import assert from 'node:assert/strict';
import test from 'node:test';
import { classifyGeminiError } from './geminiPrompts.ts';
import {
  createTrialEnforcer,
  parseDailyTrialCap,
  sha256Hex,
} from './trialStore.ts';

test('sha256Hex produces deterministic 64-char hex digest without leaking uid', () => {
  const hash1 = sha256Hex('anon-uid-123');
  const hash2 = sha256Hex('anon-uid-123');
  assert.equal(hash1, hash2);
  assert.equal(hash1.length, 64);
  assert.match(hash1, /^[a-f0-9]{64}$/);
  assert.equal(hash1.includes('anon-uid-123'), false);
});

test('trial enforcer grants exactly 2 lifetime trials per uidHash even across days', () => {
  const enforcer = createTrialEnforcer({
    lifetimeLimit: 2,
    ipDailyLimit: 3,
    dailyTrialCap: 100,
  });

  const uidHash = sha256Hex('device-1');
  const ipHashDay1 = sha256Hex('1.2.3.4');
  const day1 = Date.UTC(2026, 4, 1, 10, 0, 0);
  const day2 = Date.UTC(2026, 4, 2, 10, 0, 0);

  const r1 = enforcer.tryConsume({ uidHash, ipHash: ipHashDay1, nowMs: day1 });
  assert.equal(r1.allowed, true);
  assert.equal(r1.status.remaining, 1);
  assert.equal(r1.nextUidCount, 1);

  const r2 = enforcer.tryConsume({ uidHash, ipHash: ipHashDay1, nowMs: day2 });
  assert.equal(r2.allowed, true);
  assert.equal(r2.status.remaining, 0);
  assert.equal(r2.nextUidCount, 2);

  // 3rd lifetime attempt must fail even on a new day and different IP
  const r3 = enforcer.tryConsume({
    uidHash,
    ipHash: sha256Hex('9.8.7.6'),
    nowMs: day2,
  });
  assert.equal(r3.allowed, false);
  assert.equal(r3.reason, 'TRIAL_EXHAUSTED');
});

test('trial enforcer enforces persisted Firestore count on fresh server instance', () => {
  const enforcer = createTrialEnforcer({ lifetimeLimit: 2 });
  const uidHash = sha256Hex('device-persisted');
  const ipHash = sha256Hex('5.5.5.5');

  const status = enforcer.getStatus({
    uidHash,
    ipHash,
    persistedUidCount: 2,
  });
  assert.equal(status.remaining, 0);
  assert.equal(status.trialExhausted, true);

  const blocked = enforcer.tryConsume({
    uidHash,
    ipHash,
    persistedUidCount: 2,
  });
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.reason, 'TRIAL_EXHAUSTED');
});

test('trial enforcer enforces per-IP limit of 3 trial actions per day', () => {
  const enforcer = createTrialEnforcer({
    lifetimeLimit: 2,
    ipDailyLimit: 3,
    dailyTrialCap: 100,
  });
  const sharedIp = sha256Hex('203.0.113.10');
  const day1 = Date.UTC(2026, 4, 1, 12, 0, 0);
  const day2 = Date.UTC(2026, 4, 2, 12, 0, 0);

  // Three different UIDs from the same IP succeed today
  assert.equal(
    enforcer.tryConsume({ uidHash: sha256Hex('u1'), ipHash: sharedIp, nowMs: day1 }).allowed,
    true
  );
  assert.equal(
    enforcer.tryConsume({ uidHash: sha256Hex('u2'), ipHash: sharedIp, nowMs: day1 }).allowed,
    true
  );
  assert.equal(
    enforcer.tryConsume({ uidHash: sha256Hex('u3'), ipHash: sharedIp, nowMs: day1 }).allowed,
    true
  );

  // 4th attempt from same IP today is blocked
  const fourth = enforcer.tryConsume({
    uidHash: sha256Hex('u4'),
    ipHash: sharedIp,
    nowMs: day1,
  });
  assert.equal(fourth.allowed, false);
  assert.equal(fourth.reason, 'IP_DAILY_CAP_REACHED');

  // Next day resets per-IP daily limit
  const nextDay = enforcer.tryConsume({
    uidHash: sha256Hex('u4'),
    ipHash: sharedIp,
    nowMs: day2,
  });
  assert.equal(nextDay.allowed, true);
});

test('trial enforcer enforces global DAILY_TRIAL_CAP and supports rollback on server failure', () => {
  const enforcer = createTrialEnforcer({
    lifetimeLimit: 2,
    ipDailyLimit: 3,
    dailyTrialCap: 2,
  });
  const day1 = Date.UTC(2026, 4, 3, 8, 0, 0);

  const a1 = enforcer.tryConsume({
    uidHash: sha256Hex('g1'),
    ipHash: sha256Hex('10.0.0.1'),
    nowMs: day1,
  });
  assert.equal(a1.allowed, true);

  // Rollback restores count
  a1.rollback();
  assert.equal(
    enforcer.getStatus({ uidHash: sha256Hex('g1'), ipHash: sha256Hex('10.0.0.1'), nowMs: day1 })
      .remaining,
    2
  );

  assert.equal(
    enforcer.tryConsume({
      uidHash: sha256Hex('g1'),
      ipHash: sha256Hex('10.0.0.1'),
      nowMs: day1,
    }).allowed,
    true
  );
  assert.equal(
    enforcer.tryConsume({
      uidHash: sha256Hex('g2'),
      ipHash: sha256Hex('10.0.0.2'),
      nowMs: day1,
    }).allowed,
    true
  );

  const capped = enforcer.tryConsume({
    uidHash: sha256Hex('g3'),
    ipHash: sha256Hex('10.0.0.3'),
    nowMs: day1,
  });
  assert.equal(capped.allowed, false);
  assert.equal(capped.reason, 'DAILY_CAP_REACHED');
});

test('parseDailyTrialCap defaults to 100 and accepts valid numbers', () => {
  assert.equal(parseDailyTrialCap(undefined), 100);
  assert.equal(parseDailyTrialCap('abc'), 100);
  assert.equal(parseDailyTrialCap('250'), 250);
  assert.equal(parseDailyTrialCap('0'), 0);
});

test('classifyGeminiError detects invalid key, quota exceeded, network error, and redacts keys', () => {
  const invalid = classifyGeminiError(
    new Error('400 INVALID_ARGUMENT: API key not valid for AIzaSyABCDEFGHIJKLMNOPQRSTUVWXYZ12345')
  );
  assert.equal(invalid.code, 'INVALID_KEY');
  assert.equal(invalid.message.includes('AIza'), false);

  const quota = classifyGeminiError(new Error('429 RESOURCE_EXHAUSTED: Quota exceeded'));
  assert.equal(quota.code, 'QUOTA_EXCEEDED');

  const net = classifyGeminiError(new Error('TypeError: Failed to fetch'));
  assert.equal(net.code, 'NETWORK_ERROR');
});

test('free trial on the owner key is off unless explicitly enabled', async () => {
  const { parseFreeTrialEnabled } = await import('./trialStore.ts');
  assert.equal(parseFreeTrialEnabled(undefined), false);
  assert.equal(parseFreeTrialEnabled(''), false);
  assert.equal(parseFreeTrialEnabled('false'), false);
  assert.equal(parseFreeTrialEnabled('yes'), false);
  assert.equal(parseFreeTrialEnabled('true'), true);
  assert.equal(parseFreeTrialEnabled(' TRUE '), true);
});
