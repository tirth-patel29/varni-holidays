import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 12;
const AUTH_TAG_LENGTH = 16;

function getEncryptionKey(): Buffer {
  const secret =
    process.env.TRAVEL_DOC_ENCRYPTION_KEY ||
    process.env.TOTP_ENCRYPTION_KEY ||
    process.env.BETTER_AUTH_SECRET ||
    '';

  if (!secret || secret.length < 16) {
    throw new Error('Missing encryption key (TRAVEL_DOC_ENCRYPTION_KEY / TOTP_ENCRYPTION_KEY) for Travel Wallet.');
  }
  return createHash('sha256').update(secret).digest();
}

export function encryptSensitiveText(plainText: string): string {
  const key = getEncryptionKey();
  const iv = randomBytes(IV_LENGTH);
  const cipher = createCipheriv(ALGORITHM, key, iv, { authTagLength: AUTH_TAG_LENGTH });
  const encrypted = Buffer.concat([cipher.update(plainText, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted.toString('hex')}`;
}

export function decryptSensitiveText(payload: string | null | undefined): string | null {
  if (!payload) return null;
  const parts = payload.split(':');
  if (parts.length !== 3) return null;
  try {
    const key = getEncryptionKey();
    const iv = Buffer.from(parts[0], 'hex');
    const authTag = Buffer.from(parts[1], 'hex');
    const encrypted = Buffer.from(parts[2], 'hex');
    const decipher = createDecipheriv(ALGORITHM, key, iv, { authTagLength: AUTH_TAG_LENGTH });
    decipher.setAuthTag(authTag);
    return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString('utf8');
  } catch {
    return null;
  }
}

export function maskDocumentNumber(value: string | null | undefined): string {
  const cleaned = (value || '').trim();
  if (!cleaned) return '—';
  if (cleaned.length <= 4) return '••••';
  return `${'•'.repeat(Math.max(4, cleaned.length - 4))}${cleaned.slice(-4)}`;
}

export function maskPhoneNumber(countryCode?: string | null, phone?: string | null): string {
  const digits = (phone || '').replace(/\D/g, '');
  if (!digits) return '—';
  const tail = digits.slice(-4);
  const cc = (countryCode || '').trim();
  return `${cc ? cc + ' ' : ''}••••••${tail}`;
}

export function maskEmailAddress(email?: string | null): string {
  const cleaned = (email || '').trim();
  if (!cleaned || !cleaned.includes('@')) return '—';
  const [local, domain] = cleaned.split('@');
  if (!local) return `•••@${domain}`;
  const visible = local.slice(0, 2);
  return `${visible}${'•'.repeat(Math.max(2, local.length - 2))}@${domain}`;
}

export const MAX_TRAVEL_DOC_BYTES = 10 * 1024 * 1024; // 10 MB

export function validateTravelDocumentMagicBytes(
  buf: Buffer
): { valid: true; mimeType: 'image/png' | 'image/jpeg' | 'application/pdf'; ext: 'png' | 'jpg' | 'pdf' } | { valid: false; error: string } {
  if (!buf || buf.length < 8) {
    return { valid: false, error: 'Uploaded file is empty or corrupted.' };
  }
  if (buf.length > MAX_TRAVEL_DOC_BYTES) {
    return { valid: false, error: 'File exceeds maximum allowed size of 10 MB.' };
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return { valid: true, mimeType: 'image/png', ext: 'png' };
  }

  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { valid: true, mimeType: 'image/jpeg', ext: 'jpg' };
  }

  // PDF: %PDF-
  if (buf.subarray(0, 5).toString('ascii') === '%PDF-') {
    return { valid: true, mimeType: 'application/pdf', ext: 'pdf' };
  }

  return { valid: false, error: 'Unsupported file format. Only valid PNG, JPG, and PDF files are accepted.' };
}
