import type { Request, Response, NextFunction } from 'express';
import { and, eq, sql } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { usageCounters } from '../db/schema.ts';

/**
 * Storage contract for daily counters.
 * Production uses PostgresDailyCounterStore with a single atomic conditional upsert.
 */
export interface DailyCounterStore {
  getCount(bucketKey: string, dateKey: string): Promise<number>;
  /** Atomically increments the counter only when count < limit; returns new count or null if limit reached. */
  incrementIfBelowLimit(bucketKey: string, dateKey: string, limit: number): Promise<number | null>;
  /** Best-effort decrement used only if a subsequent quota bucket rejects the same request. */
  decrement(bucketKey: string, dateKey: string): Promise<void>;
}

export class InMemoryDailyCounterStore implements DailyCounterStore {
  private readonly counts = new Map<string, number>();

  private key(bucketKey: string, dateKey: string): string {
    return `${dateKey}::${bucketKey}`;
  }

  async getCount(bucketKey: string, dateKey: string): Promise<number> {
    return this.counts.get(this.key(bucketKey, dateKey)) ?? 0;
  }

  async incrementIfBelowLimit(bucketKey: string, dateKey: string, limit: number): Promise<number | null> {
    const k = this.key(bucketKey, dateKey);
    const current = this.counts.get(k) ?? 0;
    if (current >= limit) return null;
    const next = current + 1;
    this.counts.set(k, next);
    if (this.counts.size > 10_000) {
      const prefix = `${dateKey}::`;
      for (const existingKey of this.counts.keys()) {
        if (!existingKey.startsWith(prefix)) {
          this.counts.delete(existingKey);
        }
      }
    }
    return next;
  }

  async decrement(bucketKey: string, dateKey: string): Promise<void> {
    const k = this.key(bucketKey, dateKey);
    const current = this.counts.get(k) ?? 0;
    if (current > 0) this.counts.set(k, current - 1);
  }
}

export class PostgresDailyCounterStore implements DailyCounterStore {
  async getCount(bucketKey: string, dateKey: string): Promise<number> {
    const [row] = await db
      .select({ count: usageCounters.count })
      .from(usageCounters)
      .where(and(eq(usageCounters.bucketKey, bucketKey), eq(usageCounters.windowDate, dateKey)))
      .limit(1);
    return row?.count ?? 0;
  }

  async incrementIfBelowLimit(bucketKey: string, dateKey: string, limit: number): Promise<number | null> {
    // Single atomic upsert: inserts count=1 if absent, or increments only when count < limit.
    const rows = await db
      .insert(usageCounters)
      .values({
        bucketKey,
        windowDate: dateKey,
        count: 1,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: [usageCounters.bucketKey, usageCounters.windowDate],
        set: {
          count: sql`${usageCounters.count} + 1`,
          updatedAt: sql`NOW()`,
        },
        setWhere: sql`${usageCounters.count} < ${limit}`,
      })
      .returning({ count: usageCounters.count });

    if (rows.length === 0) {
      return null;
    }
    return rows[0].count;
  }

  async decrement(bucketKey: string, dateKey: string): Promise<void> {
    await db
      .update(usageCounters)
      .set({
        count: sql`GREATEST(${usageCounters.count} - 1, 0)`,
        updatedAt: sql`NOW()`,
      })
      .where(and(eq(usageCounters.bucketKey, bucketKey), eq(usageCounters.windowDate, dateKey)));
  }
}

export interface SlidingWindowResult {
  allowed: boolean;
  retryAfterSeconds: number;
  currentCount: number;
  limit: number;
}

export class SlidingWindowLimiter {
  private readonly hits = new Map<string, number[]>();

  check(key: string, limit: number, windowMs: number, now = Date.now()): SlidingWindowResult {
    const existing = (this.hits.get(key) ?? []).filter((t) => now - t < windowMs);
    if (existing.length >= limit) {
      const oldest = existing[0] ?? now;
      const retryAfterSeconds = Math.max(1, Math.ceil((windowMs - (now - oldest)) / 1000));
      this.hits.set(key, existing);
      return { allowed: false, retryAfterSeconds, currentCount: existing.length, limit };
    }
    existing.push(now);
    this.hits.set(key, existing);
    if (this.hits.size > 10_000) this.hits.clear();
    return { allowed: true, retryAfterSeconds: 0, currentCount: existing.length, limit };
  }
}

export interface FairUseConfig {
  aiPerMinutePerUser: number;
  aiPerDayPerUser: number;
  aiPerDayPerOrg: number;
  aiGlobalDailyCap: number;
  scanCooldownMsPerRepo: number;
  scanPerHourPerOrg: number;
  scanPerDayPerOrg: number;
  demoScanPerMinutePerUser: number;
}

function parsePositiveInt(raw: string | undefined, fallback: number): number {
  const n = Number.parseInt(String(raw ?? '').trim(), 10);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

export function loadFairUseConfig(): FairUseConfig {
  return {
    aiPerMinutePerUser: parsePositiveInt(process.env.AI_RATE_PER_MINUTE, 15),
    aiPerDayPerUser: parsePositiveInt(process.env.AI_DAILY_PER_USER, 100),
    aiPerDayPerOrg: parsePositiveInt(process.env.AI_DAILY_PER_ORG, 250),
    aiGlobalDailyCap: parsePositiveInt(process.env.AI_GLOBAL_DAILY_CAP, 500),
    scanCooldownMsPerRepo: parsePositiveInt(process.env.SCAN_REPO_COOLDOWN_SEC, 120) * 1000,
    scanPerHourPerOrg: parsePositiveInt(process.env.SCAN_HOURLY_PER_ORG, 10),
    scanPerDayPerOrg: parsePositiveInt(process.env.SCAN_DAILY_PER_ORG, 30),
    demoScanPerMinutePerUser: parsePositiveInt(process.env.DEMO_SCAN_PER_MINUTE, 5),
  };
}

export function utcDateKey(now = new Date()): string {
  return now.toISOString().slice(0, 10); // YYYY-MM-DD (UTC)
}

export function secondsUntilUtcMidnight(now = new Date()): number {
  const nextMidnight = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1);
  return Math.max(60, Math.ceil((nextMidnight - now.getTime()) / 1000));
}

export interface RateCheckOutcome {
  allowed: boolean;
  reason?: string;
  retryAfterSeconds: number;
  scope?: 'minute' | 'user_daily' | 'org_daily' | 'global_daily' | 'repo_cooldown' | 'org_hourly';
}

export class FairUseRateLimiter {
  private readonly sliding = new SlidingWindowLimiter();
  private readonly dailyStore: DailyCounterStore;

  constructor(dailyStore: DailyCounterStore = new PostgresDailyCounterStore()) {
    this.dailyStore = dailyStore;
  }

  async consumeAiQuota(
    identity: { userId?: number | null; orgId?: number | null; ip?: string },
    config = loadFairUseConfig(),
    now = new Date()
  ): Promise<RateCheckOutcome> {
    const dateKey = utcDateKey(now);
    const retryTomorrow = secondsUntilUtcMidnight(now);
    const userBucket = identity.userId ? `user:${identity.userId}` : `ip:${identity.ip || 'unknown'}`;

    // 1. Per-minute burst guard (user-scoped when signed in, IP otherwise)
    const minuteRes = this.sliding.check(`ai:min:${userBucket}`, config.aiPerMinutePerUser, 60_000, now.getTime());
    if (!minuteRes.allowed) {
      return {
        allowed: false,
        scope: 'minute',
        retryAfterSeconds: minuteRes.retryAfterSeconds,
        reason: `Too many AI requests. Please wait ${minuteRes.retryAfterSeconds}s and try again.`,
      };
    }

    // Atomic conditional upserts in order from narrowest to broadest; roll back if a later bucket blocks.
    const incremented: string[] = [];
    const rollback = async () => {
      for (const b of incremented) {
        await this.dailyStore.decrement(b, dateKey).catch(() => undefined);
      }
    };

    // 2. Per-user daily cap (or IP if anonymous)
    const userNext = await this.dailyStore.incrementIfBelowLimit(`ai:${userBucket}`, dateKey, config.aiPerDayPerUser);
    if (userNext === null) {
      return {
        allowed: false,
        scope: 'user_daily',
        retryAfterSeconds: retryTomorrow,
        reason: `You reached your daily AI fair-use limit (${config.aiPerDayPerUser}/day). It resets at 00:00 UTC.`,
      };
    }
    incremented.push(`ai:${userBucket}`);

    // 3. Per-organisation daily cap when in a workspace
    if (identity.orgId) {
      const orgBucket = `ai:org:${identity.orgId}`;
      const orgNext = await this.dailyStore.incrementIfBelowLimit(orgBucket, dateKey, config.aiPerDayPerOrg);
      if (orgNext === null) {
        await rollback();
        return {
          allowed: false,
          scope: 'org_daily',
          retryAfterSeconds: retryTomorrow,
          reason: `Your workspace reached its daily AI fair-use limit (${config.aiPerDayPerOrg}/day). It resets at 00:00 UTC.`,
        };
      }
      incremented.push(orgBucket);
    }

    // 4. Global daily AI cap across the entire app (bounds total cost)
    const globalNext = await this.dailyStore.incrementIfBelowLimit('ai:global', dateKey, config.aiGlobalDailyCap);
    if (globalNext === null) {
      await rollback();
      return {
        allowed: false,
        scope: 'global_daily',
        retryAfterSeconds: retryTomorrow,
        reason: 'Daily AI fair-use capacity for Commonly has been reached. Try again tomorrow (UTC).',
      };
    }

    return { allowed: true, retryAfterSeconds: 0 };
  }

  async consumeScanQuota(
    identity: { userId: number; orgId: number; repositoryId: number; isDemo: boolean },
    config = loadFairUseConfig(),
    now = new Date()
  ): Promise<RateCheckOutcome> {
    if (identity.isDemo) {
      const demoRes = this.sliding.check(
        `scan:demo:u:${identity.userId}`,
        config.demoScanPerMinutePerUser,
        60_000,
        now.getTime()
      );
      if (!demoRes.allowed) {
        return {
          allowed: false,
          scope: 'minute',
          retryAfterSeconds: demoRes.retryAfterSeconds,
          reason: `Too many demo scans. Please wait ${demoRes.retryAfterSeconds}s.`,
        };
      }
      return { allowed: true, retryAfterSeconds: 0 };
    }

    const dateKey = utcDateKey(now);
    const retryTomorrow = secondsUntilUtcMidnight(now);

    const repoCooldown = this.sliding.check(
      `scan:repo:${identity.orgId}:${identity.repositoryId}`,
      1,
      config.scanCooldownMsPerRepo,
      now.getTime()
    );
    if (!repoCooldown.allowed) {
      return {
        allowed: false,
        scope: 'repo_cooldown',
        retryAfterSeconds: repoCooldown.retryAfterSeconds,
        reason: `This repository was scanned moments ago. Please wait ${repoCooldown.retryAfterSeconds}s before rescanning.`,
      };
    }

    const hourlyRes = this.sliding.check(
      `scan:hr:org:${identity.orgId}`,
      config.scanPerHourPerOrg,
      3_600_000,
      now.getTime()
    );
    if (!hourlyRes.allowed) {
      return {
        allowed: false,
        scope: 'org_hourly',
        retryAfterSeconds: hourlyRes.retryAfterSeconds,
        reason: `Workspace scan limit reached (${config.scanPerHourPerOrg}/hour). Please retry shortly.`,
      };
    }

    const orgDayNext = await this.dailyStore.incrementIfBelowLimit(
      `scan:org:${identity.orgId}`,
      dateKey,
      config.scanPerDayPerOrg
    );
    if (orgDayNext === null) {
      return {
        allowed: false,
        scope: 'org_daily',
        retryAfterSeconds: retryTomorrow,
        reason: `Workspace daily scan limit reached (${config.scanPerDayPerOrg}/day). It resets at 00:00 UTC.`,
      };
    }

    return { allowed: true, retryAfterSeconds: 0 };
  }
}

export const defaultFairUseLimiter = new FairUseRateLimiter();

export function createAiQuotaMiddleware(limiter: FairUseRateLimiter = defaultFairUseLimiter) {
  return async (
    req: Request & { authContext?: { userId: number }; orgContext?: { orgId: number } },
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const outcome = await limiter.consumeAiQuota({
        userId: req.authContext?.userId ?? null,
        orgId: req.orgContext?.orgId ?? null,
        ip: req.ip || 'unknown',
      });
      if (!outcome.allowed) {
        res.setHeader('Retry-After', String(outcome.retryAfterSeconds));
        res.status(429).json({
          error: outcome.reason || 'AI fair-use limit reached. Please try again later.',
          limitScope: outcome.scope,
        });
        return;
      }
      next();
    } catch {
      next();
    }
  };
}
