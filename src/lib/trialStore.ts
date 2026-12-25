import crypto from 'node:crypto';

export const LIFETIME_TRIAL_LIMIT = 5;
export const IP_DAILY_TRIAL_LIMIT = 3;
export const DEFAULT_DAILY_TRIAL_CAP = 100;

/**
 * Free AI scans paid from the owner's Gemini key. OFF unless the server sets
 * FREE_TRIAL_ENABLED=true, so nothing is billed to the owner by default.
 * Users can still scan with their own free Gemini key (called from the app).
 */
export function parseFreeTrialEnabled(raw: string | undefined): boolean {
  return (raw || '').trim().toLowerCase() === 'true';
}

export function parseDailyTrialCap(raw: string | undefined): number {
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0) return DEFAULT_DAILY_TRIAL_CAP;
  return Math.floor(n);
}

export function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}

export function getUtcDayKey(nowMs: number = Date.now()): string {
  return new Date(nowMs).toISOString().slice(0, 10);
}

export type TrialRejectionReason =
  | 'TRIAL_EXHAUSTED'
  | 'IP_DAILY_CAP_REACHED'
  | 'DAILY_CAP_REACHED';

export interface TrialStatusSnapshot {
  limit: number;
  used: number;
  remaining: number;
  ipDailyUsed: number;
  ipDailyLimit: number;
  globalDailyUsed: number;
  globalDailyCap: number;
  dailyCapReached: boolean;
  ipCapReached: boolean;
  trialExhausted: boolean;
}

export interface TrialConsumeResult {
  allowed: boolean;
  reason?: TrialRejectionReason;
  status: TrialStatusSnapshot;
  nextUidCount: number;
  rollback: () => void;
}

export interface TrialEnforcerOptions {
  lifetimeLimit?: number;
  ipDailyLimit?: number;
  dailyTrialCap?: number;
}

/**
 * In-memory authoritative coordinator for lifetime device trial counts (paired with
 * Firestore `trial_usage/{uidHash}`), per-IP daily limits (3/day), and global
 * daily cap (`DAILY_TRIAL_CAP`, default 100).
 */
export function createTrialEnforcer(options?: TrialEnforcerOptions) {
  const lifetimeLimit = options?.lifetimeLimit ?? LIFETIME_TRIAL_LIMIT;
  const ipDailyLimit = options?.ipDailyLimit ?? IP_DAILY_TRIAL_LIMIT;
  const dailyTrialCap = options?.dailyTrialCap ?? DEFAULT_DAILY_TRIAL_CAP;

  const uidCounts = new Map<string, number>();
  const ipDailyCounts = new Map<string, number>();
  const globalDailyCounts = new Map<string, number>();

  function getIpKey(ipHash: string, dayKey: string): string {
    return `${dayKey}:${ipHash}`;
  }

  function pruneOldDays(currentDayKey: string) {
    for (const k of globalDailyCounts.keys()) {
      if (k !== currentDayKey) globalDailyCounts.delete(k);
    }
    for (const k of ipDailyCounts.keys()) {
      if (!k.startsWith(`${currentDayKey}:`)) ipDailyCounts.delete(k);
    }
  }

  function getStatus(params: {
    uidHash: string;
    ipHash: string;
    persistedUidCount?: number;
    nowMs?: number;
  }): TrialStatusSnapshot {
    const dayKey = getUtcDayKey(params.nowMs);
    const localUidCount = uidCounts.get(params.uidHash) ?? 0;
    const used = Math.max(localUidCount, params.persistedUidCount ?? 0);
    if (used > localUidCount) {
      uidCounts.set(params.uidHash, used);
    }

    const ipDailyUsed = ipDailyCounts.get(getIpKey(params.ipHash, dayKey)) ?? 0;
    const globalDailyUsed = globalDailyCounts.get(dayKey) ?? 0;

    return {
      limit: lifetimeLimit,
      used,
      remaining: Math.max(0, lifetimeLimit - used),
      ipDailyUsed,
      ipDailyLimit,
      globalDailyUsed,
      globalDailyCap: dailyTrialCap,
      dailyCapReached: globalDailyUsed >= dailyTrialCap,
      ipCapReached: ipDailyUsed >= ipDailyLimit,
      trialExhausted: used >= lifetimeLimit,
    };
  }

  function tryConsume(params: {
    uidHash: string;
    ipHash: string;
    persistedUidCount?: number;
    nowMs?: number;
  }): TrialConsumeResult {
    const dayKey = getUtcDayKey(params.nowMs);
    pruneOldDays(dayKey);

    const statusBefore = getStatus(params);

    if (statusBefore.trialExhausted) {
      return {
        allowed: false,
        reason: 'TRIAL_EXHAUSTED',
        status: statusBefore,
        nextUidCount: statusBefore.used,
        rollback: () => {},
      };
    }

    if (statusBefore.ipCapReached) {
      return {
        allowed: false,
        reason: 'IP_DAILY_CAP_REACHED',
        status: statusBefore,
        nextUidCount: statusBefore.used,
        rollback: () => {},
      };
    }

    if (statusBefore.dailyCapReached) {
      return {
        allowed: false,
        reason: 'DAILY_CAP_REACHED',
        status: statusBefore,
        nextUidCount: statusBefore.used,
        rollback: () => {},
      };
    }

    const ipKey = getIpKey(params.ipHash, dayKey);
    const prevUid = statusBefore.used;
    const prevIp = statusBefore.ipDailyUsed;
    const prevGlobal = statusBefore.globalDailyUsed;

    const nextUidCount = prevUid + 1;
    uidCounts.set(params.uidHash, nextUidCount);
    ipDailyCounts.set(ipKey, prevIp + 1);
    globalDailyCounts.set(dayKey, prevGlobal + 1);

    let rolledBack = false;
    const rollback = () => {
      if (rolledBack) return;
      rolledBack = true;
      uidCounts.set(params.uidHash, Math.max(0, (uidCounts.get(params.uidHash) ?? 1) - 1));
      ipDailyCounts.set(ipKey, Math.max(0, (ipDailyCounts.get(ipKey) ?? 1) - 1));
      globalDailyCounts.set(dayKey, Math.max(0, (globalDailyCounts.get(dayKey) ?? 1) - 1));
    };

    return {
      allowed: true,
      status: getStatus({ ...params, persistedUidCount: nextUidCount }),
      nextUidCount,
      rollback,
    };
  }

  return {
    getStatus,
    tryConsume,
    clear() {
      uidCounts.clear();
      ipDailyCounts.clear();
      globalDailyCounts.clear();
    },
  };
}
