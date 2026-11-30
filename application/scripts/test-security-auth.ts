/**
 * Authorization & Security Regression Tests (Prompt 1)
 * Verifies fail-closed authentication, RBAC, API route protection,
 * cron/webhook verification, quotation PDF tokens, and crypto safety.
 * Does NOT modify or delete any existing CRM/customer/booking records.
 */

import assert from 'node:assert/strict';
import crypto from 'crypto';
import { NextRequest } from 'next/server';
import prisma from '../lib/prisma';
import { validateSessionToken, hasPermission } from '../lib/auth/rbac';
import { verifyPassword, hashPassword, encryptAtRest, decryptAtRest } from '../lib/auth/crypto';
import { verifyCronRequest } from '../lib/auth/cron';
import { verifyMetaWebhookSignature, getWebhookVerifyToken } from '../lib/whatsapp/webhook-handler';
import { createQuotationAccessToken, verifyQuotationAccessToken } from '../lib/quotations/access-token';
import { getStaffUserContext } from '../app/actions/crm-unified';
import { getStaffUser } from '../app/actions/flight-holds';
import {
  getBookingsAction,
  getQuotationDetailsAction as getPhase3QuotationDetails,
} from '../app/actions/phase3';
import {
  getQuotationsDashboardAction,
  createQuotationAction,
} from '../app/actions/quotations';
import { getVisaDashboardAction } from '../app/actions/visa';
import { getGoogleSheetsStatusAction } from '../app/actions/google-sheets';
import { GET as getCrmBookings } from '../app/api/crm/bookings/route';
import { GET as getCrmCommunications } from '../app/api/crm/communications/route';
import { GET as getQuotationPdf } from '../app/api/quotations/[id]/pdf/route';
import { GET as getCronFlightHolds } from '../app/api/cron/flight-hold-reminders/route';
import { GET as getCronMonthlyReport } from '../app/api/cron/monthly-lead-report/route';
import { getLeadsFiltered, getInboxConversationsList } from '../lib/crm/unified-crm-service';

async function main() {
  console.log('1. Testing Unauthenticated Server Action Rejections (No SUPER_ADMIN fallback)...');
  await assert.rejects(() => getStaffUserContext(), /Authentication required/i);
  await assert.rejects(() => getStaffUser(), /Authentication required/i);

  const p3Bookings = await getBookingsAction();
  assert.equal(p3Bookings.success, false);

  const p3Quote = await getPhase3QuotationDetails('VH-QUO-202611-0001');
  assert.equal(p3Quote.success, false);

  const quoDash = await getQuotationsDashboardAction();
  assert.equal(quoDash.success, false);

  const quoCreate = await createQuotationAction({
    quotationType: 'FLIGHT',
    customerName: 'Unauth',
    customerPhone: '9999999999',
    actorId: 'usr-neel-patel-superadmin',
    title: 'Test',
    adultsCount: 1,
    childrenCount: 0,
    roomsCount: 1,
    pricing: {
      basePriceInr: 0,
      adultsCount: 1,
      childrenCount: 0,
      roomsCount: 1,
      discountType: 'FIXED',
      discountValue: 0,
      taxPercent: 0,
    },
  });
  assert.equal(quoCreate.success, false);

  const visaDash = await getVisaDashboardAction();
  assert.equal(visaDash.success, false);

  const gsStatus = await getGoogleSheetsStatusAction();
  assert.equal(gsStatus.config.status, 'ERROR');
  assert.equal(gsStatus.isLive, false);

  console.log('2. Testing Session Validation (Invalid/Expired/Disabled)...');
  assert.equal(await validateSessionToken('non-existent-dummy-token'), null);

  // Test expired session rejection if any expired session exists, or verify logic via temporary session for active user
  const activeUser = await prisma.user.findFirst({ where: { isDeleted: false, status: 'ACTIVE' } });
  if (activeUser) {
    const expiredToken = `test-exp-${crypto.randomBytes(16).toString('hex')}`;
    const validToken = `test-val-${crypto.randomBytes(16).toString('hex')}`;
    await prisma.session.createMany({
      data: [
        {
          userId: activeUser.id,
          token: expiredToken,
          expiresAt: new Date(Date.now() - 60_000),
          ipAddress: '127.0.0.1',
        },
        {
          userId: activeUser.id,
          token: validToken,
          expiresAt: new Date(Date.now() + 60_000),
          ipAddress: '127.0.0.1',
        },
      ],
    });
    try {
      assert.equal(await validateSessionToken(expiredToken), null, 'Expired session must be rejected');
      const validSession = await validateSessionToken(validToken);
      assert.ok(validSession, 'Active non-expired session must be accepted');
      assert.equal(validSession.id, activeUser.id);
    } finally {
      await prisma.session.deleteMany({ where: { token: { in: [expiredToken, validToken] } } });
    }
  }

  console.log('3. Testing RBAC Least-Privilege Permission Helper...');
  assert.equal(hasPermission(['leads.view', 'quotations.view'], 'settings.manage'), false);
  assert.equal(hasPermission(['leads.view', 'quotations.view'], 'leads.view'), true);
  assert.equal(hasPermission(['*'], 'settings.manage'), true);

  console.log('4. Testing Unauthenticated API Routes (/api/crm/* and /api/quotations/[id]/pdf)...');
  const resBookings = await getCrmBookings();
  assert.equal(resBookings.status, 401);

  const resComms = await getCrmCommunications();
  assert.equal(resComms.status, 401);

  const reqPdfNoToken = new NextRequest('http://localhost/api/quotations/VH-QUO-202611-0001/pdf');
  const resPdfNoToken = await getQuotationPdf(reqPdfNoToken, {
    params: Promise.resolve({ id: 'VH-QUO-202611-0001' }),
  });
  assert.equal(resPdfNoToken.status, 401);

  const reqPdfBadToken = new NextRequest('http://localhost/api/quotations/VH-QUO-202611-0001/pdf?token=badtoken');
  const resPdfBadToken = await getQuotationPdf(reqPdfBadToken, {
    params: Promise.resolve({ id: 'VH-QUO-202611-0001' }),
  });
  assert.equal(resPdfBadToken.status, 401);

  // Valid HMAC token verification
  const qToken = createQuotationAccessToken('quo-test-123');
  assert.equal(verifyQuotationAccessToken('quo-test-123', qToken), true);
  assert.equal(verifyQuotationAccessToken('quo-test-999', qToken), false);

  console.log('5. Testing Cron Routes Fail-Closed & Header-Only Auth...');
  const prevCronSecret = process.env.CRON_SECRET;
  try {
    delete process.env.CRON_SECRET;
    const reqNoSecret = new NextRequest('http://localhost/api/cron/flight-hold-reminders');
    assert.equal(verifyCronRequest(reqNoSecret).ok, false);
    const resCronUnset = await getCronFlightHolds(reqNoSecret);
    assert.equal(resCronUnset.status, 500);

    const resMonthlyUnset = await getCronMonthlyReport(new NextRequest('http://localhost/api/cron/monthly-lead-report'));
    assert.equal(resMonthlyUnset.status, 500);

    process.env.CRON_SECRET = 'test_cron_secret_at_least_16_chars';
    const reqQuerySecret = new NextRequest('http://localhost/api/cron/flight-hold-reminders?secret=test_cron_secret_at_least_16_chars');
    assert.equal(verifyCronRequest(reqQuerySecret).ok, false, 'Query-string secret must be rejected');

    const reqHeaderSecret = new NextRequest('http://localhost/api/cron/flight-hold-reminders', {
      headers: { authorization: 'Bearer test_cron_secret_at_least_16_chars' },
    });
    assert.equal(verifyCronRequest(reqHeaderSecret).ok, true, 'Bearer header secret must succeed');
  } finally {
    if (prevCronSecret !== undefined) process.env.CRON_SECRET = prevCronSecret;
    else delete process.env.CRON_SECRET;
  }

  console.log('6. Testing WhatsApp Webhook Fail-Closed Verification...');
  assert.equal(verifyMetaWebhookSignature('{"test":1}', null, undefined).valid, false);
  assert.equal(verifyMetaWebhookSignature('{"test":1}', 'sha256=deadbeef', 'my_secret').valid, false);
  const validSig = `sha256=${crypto.createHmac('sha256', 'my_secret').update('{"test":1}', 'utf8').digest('hex')}`;
  assert.equal(verifyMetaWebhookSignature('{"test":1}', validSig, 'my_secret').valid, true);
  if (!process.env.WHATSAPP_VERIFY_TOKEN && !process.env.META_WEBHOOK_VERIFY_TOKEN) {
    assert.equal(getWebhookVerifyToken(), undefined, 'Verify token must not fall back to hardcoded string');
  }

  console.log('7. Testing Crypto Safety (timingSafeEqual length mismatch & AES-256-GCM)...');
  const hashed = await hashPassword('StrongPass@2026!');
  assert.equal(await verifyPassword('StrongPass@2026!', hashed), true);
  assert.equal(await verifyPassword('WrongPass@2026!', hashed), false);
  assert.equal(await verifyPassword('StrongPass@2026!', 'scrypt:abc:short'), false);
  assert.equal(await verifyPassword('StrongPass@2026!', 'non-scrypt-legacy-hash'), false);
  const cipher = encryptAtRest('JBSWY3DPEHPK3PXP');
  assert.equal(decryptAtRest(cipher), 'JBSWY3DPEHPK3PXP');

  console.log('8. Testing SALES_EXECUTIVE Isolation With Search Filters...');
  const fakeSalesExec = {
    id: 'non-existent-sales-exec-id',
    fullName: 'Sales Exec',
    email: 'exec@varniholidays.com',
    role: 'SALES_EXECUTIVE',
  };
  const leadsResult = await getLeadsFiltered({ search: 'a' }, fakeSalesExec);
  assert.ok(
    leadsResult.every((l: any) => l.assignedUserId === null || l.assignedUserId === fakeSalesExec.id),
    'SALES_EXECUTIVE must never see leads assigned to other staff even with search filter'
  );
  const inboxResult = await getInboxConversationsList({ search: 'a' }, fakeSalesExec);
  assert.ok(
    inboxResult.every((c: any) => c.assignedUserId === null || c.assignedUserId === fakeSalesExec.id),
    'SALES_EXECUTIVE must never see inbox conversations assigned to other staff even with search filter'
  );

  console.log('ALL SECURITY & AUTHORIZATION REGRESSION TESTS PASSED!');
}

main()
  .catch((err) => {
    console.error('SECURITY TEST FAILED:', err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
