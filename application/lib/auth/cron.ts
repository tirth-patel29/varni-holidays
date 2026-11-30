import crypto from 'crypto';
import { NextRequest } from 'next/server';

/**
 * Verifies cron requests strictly via Authorization: Bearer <CRON_SECRET>
 * or x-cron-secret header. Fails closed if CRON_SECRET is not configured.
 */
export function verifyCronRequest(request: NextRequest): { ok: boolean; status: 401 | 500; error?: string } {
  const cronSecret = process.env.CRON_SECRET;
  if (!cronSecret || cronSecret.trim().length < 16) {
    return {
      ok: false,
      status: 500,
      error: 'CRON_SECRET is not configured.',
    };
  }

  const authHeader = request.headers.get('authorization');
  const headerSecret = request.headers.get('x-cron-secret');

  const candidate = authHeader?.startsWith('Bearer ')
    ? authHeader.slice(7).trim()
    : headerSecret?.trim() || '';

  if (!candidate) {
    return { ok: false, status: 401, error: 'Unauthorized' };
  }

  const candBuf = Buffer.from(candidate, 'utf8');
  const expectedBuf = Buffer.from(cronSecret.trim(), 'utf8');
  if (candBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(candBuf, expectedBuf)) {
    return { ok: false, status: 401, error: 'Unauthorized' };
  }

  return { ok: true, status: 401 };
}
