import { randomUUID } from 'node:crypto';
import prisma from '@/lib/prisma';

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetAt: Date;
  retryAfterSeconds: number;
}

export interface RateLimitOptions {
  failClosed?: boolean;
}

/**
 * Atomic PostgreSQL-Backed Rate Limiter for Varni Holidays.
 * Uses a single INSERT ... ON CONFLICT DO UPDATE statement to eliminate TOCTOU races
 * and minimize PgBouncer round-trips under serverless concurrency.
 */
export async function checkRateLimit(
  key: string,
  maxAttempts: number,
  windowSeconds: number,
  options?: RateLimitOptions
): Promise<RateLimitResult> {
  const now = new Date();
  const expiresAt = new Date(now.getTime() + windowSeconds * 1000);
  const failClosed = options?.failClosed ?? true;

  try {
    const rows = await prisma.$queryRaw<Array<{ count: number; expiresAt: Date }>>`
      INSERT INTO "rate_limit_records" ("id", "key", "count", "firstAttemptAt", "expiresAt")
      VALUES (${randomUUID()}, ${key}, 1, ${now}, ${expiresAt})
      ON CONFLICT ("key") DO UPDATE SET
        "count" = CASE
          WHEN "rate_limit_records"."expiresAt" < ${now} THEN 1
          ELSE "rate_limit_records"."count" + 1
        END,
        "firstAttemptAt" = CASE
          WHEN "rate_limit_records"."expiresAt" < ${now} THEN ${now}
          ELSE "rate_limit_records"."firstAttemptAt"
        END,
        "expiresAt" = CASE
          WHEN "rate_limit_records"."expiresAt" < ${now} THEN ${expiresAt}
          ELSE "rate_limit_records"."expiresAt"
        END
      RETURNING "count", "expiresAt"
    `;

    const record = rows[0];
    if (!record) {
      throw new Error('Rate limit upsert returned no record.');
    }

    // Opportunistic expired-row cleanup (approx 2% of requests)
    if (Math.random() < 0.02) {
      await prisma.rateLimitRecord.deleteMany({
        where: { expiresAt: { lt: now } },
      }).catch(() => {});
    }

    const currentCount = Number(record.count);
    const resetAt = new Date(record.expiresAt);
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((resetAt.getTime() - now.getTime()) / 1000)
    );

    if (currentCount > maxAttempts) {
      return {
        allowed: false,
        remaining: 0,
        resetAt,
        retryAfterSeconds,
      };
    }

    return {
      allowed: true,
      remaining: Math.max(0, maxAttempts - currentCount),
      resetAt,
      retryAfterSeconds: 0,
    };
  } catch (err: any) {
    console.error('[RateLimit Check Error]:', err?.code || err?.name || 'Error');
    if (failClosed) {
      return {
        allowed: false,
        remaining: 0,
        resetAt: expiresAt,
        retryAfterSeconds: 15,
      };
    }
    return {
      allowed: true,
      remaining: 1,
      resetAt: expiresAt,
      retryAfterSeconds: 0,
    };
  }
}

export async function resetRateLimit(key: string): Promise<void> {
  try {
    await prisma.rateLimitRecord.delete({ where: { key } }).catch(() => {});
  } catch {}
}
