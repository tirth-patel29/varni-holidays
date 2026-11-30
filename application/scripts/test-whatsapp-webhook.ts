import crypto from 'crypto';
import assert from 'assert';
import { prisma } from '../lib/prisma';
import {
  extractMetaMessageContent,
  getWebhookVerifyToken,
  parseWhatsAppPhoneIdentity,
  processWhatsAppWebhookPayload,
  verifyMetaWebhookSignature,
} from '../lib/whatsapp/webhook-handler';
import { GET as webhookGet, POST as webhookPost } from '../app/api/webhooks/whatsapp/route';
import { NextRequest } from 'next/server';

async function main() {
  console.log('====================================================');
  console.log('META WHATSAPP WEBHOOK VERIFICATION TEST SUITE');
  console.log('====================================================\n');

  const testPrefix = `wamid.TEST_${Date.now()}`;
  const createdConversationIds: string[] = [];
  const createdCustomerIds: string[] = [];
  const createdLeadIds: string[] = [];
  const createdEventIds: string[] = [];

  try {
    // 1. Test GET verification handshake
    console.log('[1] Testing GET /api/webhooks/whatsapp verification handshake...');
    const verifyToken = getWebhookVerifyToken();
    const okReq = new NextRequest(
      `http://localhost/api/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=${encodeURIComponent(verifyToken)}&hub.challenge=1158201444`
    );
    const okRes = await webhookGet(okReq);
    assert.strictEqual(okRes.status, 200, 'Expected 200 for valid verify token');
    assert.strictEqual(await okRes.text(), '1158201444', 'Expected exact challenge echo');

    const badReq = new NextRequest(
      'http://localhost/api/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=wrong_token&hub.challenge=1234'
    );
    const badRes = await webhookGet(badReq);
    assert.strictEqual(badRes.status, 403, 'Expected 403 for invalid verify token');
    console.log('✓ Handshake GET verification passed');

    // 2. Test constant-time HMAC signature verification
    console.log('[2] Testing X-Hub-Signature-256 HMAC verification...');
    const sampleRaw = JSON.stringify({ object: 'whatsapp_business_account', entry: [] });
    const secret = 'test_app_secret_xyz';
    const validSig = 'sha256=' + crypto.createHmac('sha256', secret).update(sampleRaw, 'utf8').digest('hex');

    assert.strictEqual(verifyMetaWebhookSignature(sampleRaw, validSig, secret).valid, true);
    assert.strictEqual(verifyMetaWebhookSignature(sampleRaw, 'sha256=deadbeef', secret).valid, false);
    assert.strictEqual(verifyMetaWebhookSignature(sampleRaw, null, secret).valid, false);
    console.log('✓ Constant-time HMAC verification passed');

    // 3. Test Phone & BSUID Identity Parsing
    console.log('[3] Testing international phone & BSUID parsing...');
    const inPhone = parseWhatsAppPhoneIdentity('919898012345');
    assert.strictEqual(inPhone?.countryCode, '+91');
    assert.strictEqual(inPhone?.localNumber, '9898012345');
    assert.strictEqual(inPhone?.normalizedPhone, '+919898012345');

    const usPhone = parseWhatsAppPhoneIdentity('16505551234');
    assert.strictEqual(usPhone?.countryCode, '+1');
    assert.strictEqual(usPhone?.localNumber, '6505551234');
    assert.strictEqual(usPhone?.normalizedPhone, '+16505551234');

    const bsuidAsPhone = parseWhatsAppPhoneIdentity('US.13491208655302741918');
    assert.strictEqual(bsuidAsPhone, null, 'BSUID must NOT be parsed as phone digits');
    console.log('✓ Phone & BSUID parsing passed');

    // 4. Test Meta docs message extraction (text, interactive, location, media)
    console.log('[4] Testing Meta message type extraction...');
    const locExtract = extractMetaMessageContent({
      id: 'm1',
      timestamp: '1749416383',
      type: 'location',
      location: { latitude: 22.5645, longitude: 72.9289, name: 'Varni Holidays Anand' },
    });
    assert(locExtract.textContent.includes('22.5645'), 'Location coordinates extracted');

    const listExtract = extractMetaMessageContent({
      id: 'm2',
      timestamp: '1749416383',
      type: 'interactive',
      interactive: {
        type: 'list_reply',
        list_reply: { id: 'pkg_kerala', title: 'Kerala 6N/7D', description: 'Munnar + Alleppey' },
      },
    });
    assert(listExtract.textContent.includes('Kerala 6N/7D'), 'Interactive list title extracted');
    console.log('✓ Message extraction passed');

    // 5. Test full Meta Webhook Payload with Phone + BSUID + Idempotency Retry
    console.log('[5] Testing full Meta Webhook ingestion & duplicate retry...');
    const phoneMsgId = `${testPrefix}_MSG1`;
    const testPhone = '16505559988';
    const testBsuid = `US.TEST_${Date.now()}`;
    createdEventIds.push(`msg:${phoneMsgId}`);

    const metaPayload = {
      object: 'whatsapp_business_account',
      entry: [
        {
          id: '102290129340398',
          changes: [
            {
              field: 'messages',
              value: {
                messaging_product: 'whatsapp',
                metadata: {
                  display_phone_number: '916357050505',
                  phone_number_id: '106540352242922',
                },
                contacts: [
                  {
                    profile: { name: 'Webhook Test Traveler' },
                    wa_id: testPhone,
                    user_id: testBsuid,
                  },
                ],
                messages: [
                  {
                    from: testPhone,
                    from_user_id: testBsuid,
                    id: phoneMsgId,
                    timestamp: '1749416383',
                    type: 'text',
                    text: { body: 'Interested in Kerala package for 4 adults' },
                  },
                ],
              },
            },
          ],
        },
      ],
    };

    const res1 = await processWhatsAppWebhookPayload(metaPayload);
    assert.strictEqual(res1.messagesProcessed, 1, 'Should process 1 inbound message');
    assert.strictEqual(res1.duplicatesSkipped, 0);

    const conv1 = await prisma.inboxConversation.findFirst({
      where: { senderIdentity: testPhone },
      include: { messages: true, customer: true, lead: true },
    });
    assert(conv1, 'Conversation must exist');
    assert.strictEqual((conv1.metadata as any)?.bsuid, testBsuid);
    assert.strictEqual(conv1.customer?.country || 'India', 'India');
    assert.strictEqual(conv1.customer?.phoneCountryCode, '+1');
    assert.strictEqual(conv1.customer?.phoneNumber, '6505559988');
    assert(conv1.leadId, 'Lead should be linked');
    createdConversationIds.push(conv1.id);
    if (conv1.customerId) createdCustomerIds.push(conv1.customerId);
    if (conv1.leadId) createdLeadIds.push(conv1.leadId);

    // Retry same payload -> idempotency check
    const resRetry = await processWhatsAppWebhookPayload(metaPayload);
    assert.strictEqual(resRetry.messagesProcessed, 0, 'Duplicate retry must not insert message');
    assert.strictEqual(resRetry.duplicatesSkipped, 1, 'Duplicate retry must increment duplicatesSkipped');
    console.log('✓ Meta message + BSUID + retry idempotency passed');

    // 6. Test Username-only BSUID payload (no `from` or `wa_id`)
    console.log('[6] Testing Username-only BSUID payload (no phone fields)...');
    const bsuidMsgId = `${testPrefix}_BSUID_ONLY`;
    const bsuidOnlyId = `US.USERNAME_ONLY_${Date.now()}`;
    createdEventIds.push(`msg:${bsuidMsgId}`);

    const bsuidPayload = {
      object: 'whatsapp_business_account',
      entry: [
        {
          id: '102290129340398',
          changes: [
            {
              field: 'messages',
              value: {
                messaging_product: 'whatsapp',
                metadata: { display_phone_number: '916357050505', phone_number_id: '106540352242922' },
                contacts: [{ profile: { name: 'Username Traveler' }, user_id: bsuidOnlyId }],
                messages: [
                  {
                    from_user_id: bsuidOnlyId,
                    id: bsuidMsgId,
                    timestamp: '1749416400',
                    type: 'text',
                    text: { body: 'Hi, checking Dubai visa fees via username' },
                  },
                ],
              },
            },
          ],
        },
      ],
    };

    const resBsuid = await processWhatsAppWebhookPayload(bsuidPayload);
    assert.strictEqual(resBsuid.messagesProcessed, 1);
    const convBsuid = await prisma.inboxConversation.findFirst({
      where: { senderIdentity: bsuidOnlyId },
    });
    assert(convBsuid, 'Username BSUID conversation must be created');
    assert.strictEqual(convBsuid.customerId, null, 'Must not fabricate Customer without a phone number');
    assert.strictEqual((convBsuid.metadata as any)?.isUsernameUser, true);
    createdConversationIds.push(convBsuid.id);
    console.log('✓ Username-only BSUID handling passed');

    // 7. Test Delivery Status Updates + System/Echo Events + POST route handler
    console.log('[7] Testing Status Updates, Calls, and HTTP POST route handler...');
    const statusTimestamp = '1749416500';
    createdEventIds.push(`status:${phoneMsgId}:delivered:${statusTimestamp}`);
    const statusPostReq = new NextRequest('http://localhost/api/webhooks/whatsapp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        object: 'whatsapp_business_account',
        entry: [
          {
            id: '102290129340398',
            changes: [
              {
                field: 'messages',
                value: {
                  messaging_product: 'whatsapp',
                  statuses: [
                    {
                      id: phoneMsgId,
                      status: 'delivered',
                      timestamp: statusTimestamp,
                      recipient_id: testPhone,
                    },
                  ],
                },
              },
            ],
          },
        ],
      }),
    });

    const postRes = await webhookPost(statusPostReq);
    assert.strictEqual(postRes.status, 200);
    const postJson = await postRes.json();
    assert.strictEqual(postJson.statusesProcessed, 1);

    const updatedInboxMsg = await prisma.inboxMessage.findUnique({
      where: { providerMessageId: phoneMsgId },
    });
    assert.strictEqual(updatedInboxMsg?.status, 'DELIVERED', 'Message status should update to DELIVERED');
    console.log('✓ Status update & POST route handler passed');

    console.log('\n====================================================');
    console.log('ALL WHATSAPP WEBHOOK TESTS PASSED SUCCESSFULLY!');
    console.log('====================================================');
  } finally {
    // Strict cleanup: delete ONLY the temporary test artifacts created by this script
    console.log('\nCleaning up temporary webhook test records...');
    if (createdConversationIds.length > 0) {
      await prisma.inboxMessage.deleteMany({ where: { conversationId: { in: createdConversationIds } } });
      await prisma.inboxConversation.deleteMany({ where: { id: { in: createdConversationIds } } });
    }
    if (createdLeadIds.length > 0) {
      await prisma.lead.deleteMany({ where: { id: { in: createdLeadIds } } });
    }
    if (createdCustomerIds.length > 0) {
      await prisma.customer.deleteMany({ where: { id: { in: createdCustomerIds } } });
    }
    if (createdEventIds.length > 0) {
      await prisma.whatsAppWebhookEvent.deleteMany({ where: { metaEventId: { in: createdEventIds } } });
    }
    console.log('Cleanup complete.');
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error('TEST FAILED:', err);
  process.exit(1);
});
