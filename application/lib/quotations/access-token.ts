import crypto from 'crypto';

function getQuotationTokenSecret(): string {
  const secret =
    process.env.QUOTATION_ACCESS_SECRET ||
    process.env.BETTER_AUTH_SECRET ||
    process.env.TOTP_ENCRYPTION_KEY;

  if (!secret || secret.trim().length < 16) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error(
        'Security configuration error: BETTER_AUTH_SECRET or QUOTATION_ACCESS_SECRET must be configured in production.'
      );
    }
    throw new Error('Missing BETTER_AUTH_SECRET / QUOTATION_ACCESS_SECRET.');
  }

  return secret;
}

/**
 * Generates an unguessable HMAC-SHA256 access token bound to a specific quotation ID.
 */
export function createQuotationAccessToken(quotationId: string): string {
  const secret = getQuotationTokenSecret();
  return crypto
    .createHmac('sha256', secret)
    .update(`quotation-pdf:${quotationId}`)
    .digest('hex');
}

/**
 * Constant-time verification of a quotation public access token.
 */
export function verifyQuotationAccessToken(
  quotationId: string,
  providedToken: string | null | undefined
): boolean {
  if (!quotationId || !providedToken || typeof providedToken !== 'string') {
    return false;
  }
  try {
    const expected = createQuotationAccessToken(quotationId);
    const providedBuf = Buffer.from(providedToken.trim(), 'utf8');
    const expectedBuf = Buffer.from(expected, 'utf8');
    if (providedBuf.length !== expectedBuf.length) {
      return false;
    }
    return crypto.timingSafeEqual(providedBuf, expectedBuf);
  } catch {
    return false;
  }
}
