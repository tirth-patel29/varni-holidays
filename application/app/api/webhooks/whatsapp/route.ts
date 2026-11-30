import { NextRequest, NextResponse } from 'next/server';
import {
  getWebhookAppSecret,
  getWebhookVerifyToken,
  processWhatsAppWebhookPayload,
  verifyMetaWebhookSignature,
} from '@/lib/whatsapp/webhook-handler';

export const dynamic = 'force-dynamic';

const MAX_WEBHOOK_BYTES = 4 * 1024 * 1024; // Meta specifies webhook payloads up to 3 MB

/**
 * Meta WhatsApp Webhook Verification Handshake (GET)
 * Echoes `hub.challenge` as plain text 200 OK when `hub.mode=subscribe` and token matches.
 */
export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const mode = searchParams.get('hub.mode');
  const token = searchParams.get('hub.verify_token');
  const challenge = searchParams.get('hub.challenge');

  const verifyToken = getWebhookVerifyToken();
  if (!verifyToken) {
    console.error('[Meta Webhook]: WHATSAPP_VERIFY_TOKEN / META_WEBHOOK_VERIFY_TOKEN is not configured.');
    return new NextResponse('Webhook verification not configured', { status: 500 });
  }

  if (mode === 'subscribe' && token === verifyToken && challenge !== null) {
    console.log('[Meta Webhook]: Verified subscription challenge successfully.');
    return new Response(challenge, {
      status: 200,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    });
  }

  console.warn('[Meta Webhook]: Verification failed. Mode or token mismatch.');
  return new NextResponse('Forbidden', { status: 403 });
}

/**
 * Meta WhatsApp Business Platform Webhook Ingestion (POST)
 * Handles:
 * - Constant-time X-Hub-Signature-256 verification
 * - Batched entries, changes, statuses, messages, echoes, calls, template & account alerts
 * - BSUID (Business-Scoped User ID) & international phone normalization
 * - Idempotency & deduplication across retries
 */
export async function POST(req: NextRequest) {
  try {
    const contentLength = Number(req.headers.get('content-length') || 0);
    if (contentLength > MAX_WEBHOOK_BYTES) {
      return NextResponse.json({ error: 'Webhook payload exceeds size limit' }, { status: 413 });
    }

    const rawBody = await req.text();
    if (Buffer.byteLength(rawBody, 'utf8') > MAX_WEBHOOK_BYTES) {
      return NextResponse.json({ error: 'Webhook payload exceeds size limit' }, { status: 413 });
    }

    const appSecret = getWebhookAppSecret();
    const signatureHeader = req.headers.get('x-hub-signature-256');
    const sigCheck = verifyMetaWebhookSignature(rawBody, signatureHeader, appSecret);

    if (!sigCheck.valid) {
      console.error('[Meta Webhook]: Signature verification failed:', sigCheck.reason);
      return NextResponse.json({ error: sigCheck.reason || 'Invalid webhook signature' }, { status: 401 });
    }

    let payload: any;
    try {
      payload = JSON.parse(rawBody);
    } catch {
      return NextResponse.json({ error: 'Invalid JSON webhook payload' }, { status: 400 });
    }

    const summary = await processWhatsAppWebhookPayload(payload);

    // Always return HTTP 200 OK for valid signed Meta deliveries so retries are not triggered unnecessarily
    return NextResponse.json(summary, { status: 200 });
  } catch (err: any) {
    console.error('[Meta Webhook Processing Error]:', err);
    return NextResponse.json({ error: err?.message || 'Internal processing error' }, { status: 500 });
  }
}
