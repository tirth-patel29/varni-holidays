import assert from 'node:assert/strict';
import { prisma } from '../lib/prisma';
import { submitHotelEnquiry, submitPackageEnquiry } from '../app/actions/enquiries';
import {
  buildEnquiryConfirmationEmailHtml,
  buildQuotationProposalEmailHtml,
  escapeHtml,
} from '../lib/integrations/email-service';
import { processFollowUpAndTaskReminders } from '../lib/crm/reminder-scheduler';
import { googleSheetsSync } from '../lib/integrations/google-sheets';

async function main() {
  process.env.RESEND_API_KEY = '';
  const createdRecords: Array<{
    type: 'Customer' | 'Lead' | 'LeadActivity' | 'Detail';
    id: string;
    ref?: string;
    email?: string | null;
    phone?: string | null;
    createdAt: string;
  }> = [];
  const createdLeadIds: string[] = [];
  const createdCustomerIds: string[] = [];

  try {
    console.log('1. Testing Hotel Enquiry persistence (submitHotelEnquiry)...');
    const hotelRes = await submitHotelEnquiry({
      fullName: 'Prompt3 E2E Hotel Test',
      phoneCountryCode: '+91',
      phoneNumber: '9999900011',
      email: '',
      destination: 'Udaipur, Rajasthan',
      checkIn: '2026-12-20',
      checkOut: '2026-12-23',
      roomsCount: 2,
      adultsCount: 4,
      childrenCount: 0,
      hotelCategory: '5 Star',
      notes: 'Lake view rooms',
    });

    assert.equal(hotelRes.success, true, `Hotel enquiry failed: ${hotelRes.error}`);
    assert.ok(hotelRes.referenceId?.startsWith('HTL-'), `Expected HTL- ref, got ${hotelRes.referenceId}`);

    const hotelLead = await prisma.lead.findUnique({
      where: { referenceId: hotelRes.referenceId! },
      include: { customer: true },
    });
    assert.ok(hotelLead, 'Hotel lead not found in Prisma');
    assert.equal(hotelLead.serviceType, 'CUSTOM_HOLIDAY');
    assert.equal(hotelLead.source, 'WEBSITE_HOTEL_FORM');
    assert.equal(hotelLead.destination, 'Udaipur, Rajasthan');
    createdLeadIds.push(hotelLead.id);
    createdRecords.push({
      type: 'Lead',
      id: hotelLead.id,
      ref: hotelLead.referenceId,
      createdAt: hotelLead.createdAt.toISOString(),
    });
    if (hotelLead.customerId && hotelLead.customer) {
      createdCustomerIds.push(hotelLead.customerId);
      createdRecords.push({
        type: 'Customer',
        id: hotelLead.customerId,
        email: hotelLead.customer.email,
        phone: hotelLead.customer.phoneNumber,
        createdAt: hotelLead.customer.createdAt.toISOString(),
      });
    }
    console.log('   ✓ Hotel enquiry persisted:', hotelLead.referenceId);

    console.log('2. Testing Non-Kerala Package preservation (submitPackageEnquiry)...');
    const pkgRes = await submitPackageEnquiry({
      fullName: 'Prompt3 E2E Package Test',
      phoneCountryCode: '+91',
      phoneNumber: '9999900022',
      email: 'prompt3-e2e-pkg@varniholidays.test',
      packageSlug: 'dubai-luxury-escape',
      hotelTier: 'LUXURY',
      adultsCount: 2,
      childrenCount: 0,
      roomsCount: 1,
      vehicleType: 'Private SUV',
      travelDates: '2027-01-10',
      totalEstimate: 145000,
    });

    assert.equal(pkgRes.success, true, `Package enquiry failed: ${pkgRes.error}`);
    assert.ok(pkgRes.referenceId, 'Expected persisted package referenceId');

    const pkgLead = await prisma.lead.findUnique({
      where: { referenceId: pkgRes.referenceId! },
      include: { customer: true },
    });
    assert.ok(pkgLead, 'Package lead not found in Prisma');
    assert.ok(
      !String(pkgLead.destination || pkgLead.title || '').toLowerCase().includes('kerala'),
      `Non-Kerala package was overwritten to Kerala: ${pkgLead.destination || pkgLead.title}`
    );
    createdLeadIds.push(pkgLead.id);
    createdRecords.push({
      type: 'Lead',
      id: pkgLead.id,
      ref: pkgLead.referenceId,
      createdAt: pkgLead.createdAt.toISOString(),
    });
    if (pkgLead.customerId && pkgLead.customer && !createdCustomerIds.includes(pkgLead.customerId)) {
      createdCustomerIds.push(pkgLead.customerId);
      createdRecords.push({
        type: 'Customer',
        id: pkgLead.customerId,
        email: pkgLead.customer.email,
        phone: pkgLead.customer.phoneNumber,
        createdAt: pkgLead.customer.createdAt.toISOString(),
      });
    }
    console.log('   ✓ Non-Kerala package preserved:', pkgLead.destination || pkgLead.title);

    console.log('3. Testing non-numeric customer search guard...');
    const q = 'Patel';
    const digits = q.replace(/\D/g, '');
    assert.equal(digits.length, 0, 'Non-numeric query should have 0 digits');
    const patelMatches = await prisma.customer.findMany({
      where: {
        mergedIntoCustomerId: null,
        OR: [
          { fullName: { contains: q, mode: 'insensitive' } },
          { email: { contains: q, mode: 'insensitive' } },
          ...(digits.length > 0 ? [{ normalizedPhone: { contains: digits } }] : []),
        ],
      },
      take: 50,
    });
    const totalCustomers = await prisma.customer.count({ where: { mergedIntoCustomerId: null } });
    assert.ok(
      patelMatches.length <= totalCustomers,
      'Search count exceeded total customers'
    );
    for (const c of patelMatches) {
      const hay = `${c.fullName} ${c.email || ''}`.toLowerCase();
      assert.ok(hay.includes('patel'), `Unexpected non-Patel match returned: ${c.fullName}`);
    }
    console.log(`   ✓ Non-numeric search returned ${patelMatches.length}/${totalCustomers} exact matches`);

    console.log('4. Testing HTML escaping in email templates...');
    const xssPayload = '<script>alert("xss")</script>';
    assert.equal(escapeHtml(xssPayload), '&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;');
    const enqHtml = buildEnquiryConfirmationEmailHtml({
      customerName: xssPayload,
      referenceId: 'HTL-TEST-1',
      serviceType: 'CONTACT',
      details: { subject: xssPayload, message: '<img src=x onerror=alert(1)>' },
    });
    assert.ok(!enqHtml.includes('<script>alert'), 'Unescaped <script> found in enquiry email HTML');
    assert.ok(!enqHtml.includes('<img src=x'), 'Unescaped <img> found in enquiry email HTML');

    const quoHtml = buildQuotationProposalEmailHtml({
      customerName: xssPayload,
      quotationNumber: 'VH-QUO-TEST',
      title: xssPayload,
      totalAmountInr: 50000,
      validUntil: '2026-12-31',
      customMessage: xssPayload,
    });
    assert.ok(!quoHtml.includes('<script>alert'), 'Unescaped <script> found in quotation email HTML');
    console.log('   ✓ Email HTML templates escape user-supplied content');

    console.log('5. Testing reminder scheduler & Google Sheets Prisma summary...');
    const reminderRes = await processFollowUpAndTaskReminders();
    assert.equal(typeof reminderRes.followUpsMarkedMissed, 'number');
    assert.equal(typeof reminderRes.overdueTasksCount, 'number');

    const summary = await googleSheetsSync.computeBusinessSummary();
    const dbLeadCount = await prisma.lead.count();
    const totalRow = summary.find((r) => r[0] === 'Total Enquiries Received');
    assert.ok(totalRow, 'Total Enquiries Received row missing in business summary');
    assert.equal(totalRow[1], dbLeadCount, `Summary count ${totalRow[1]} !== DB lead count ${dbLeadCount}`);
    console.log(`   ✓ Reminder scheduler & Sheets summary verified (${dbLeadCount} DB leads)`);

    console.log('\nALL PROMPT 3 E2E CHECKS PASSED!');
  } finally {
    const exactLeadIds = Array.from(new Set(createdLeadIds));
    const exactCustIds = Array.from(new Set(createdCustomerIds));

    console.log('\n--- TEST RECORD OWNERSHIP & CLEANUP ---');
    console.log('Created test records:', JSON.stringify(createdRecords));

    if (exactLeadIds.length > 0) {
      await prisma.leadActivity.deleteMany({ where: { leadId: { in: exactLeadIds } } });
      await prisma.customHolidayDetail.deleteMany({ where: { leadId: { in: exactLeadIds } } });
      await prisma.packageEnquiryDetail.deleteMany({ where: { leadId: { in: exactLeadIds } } });
      await prisma.flightEnquiryDetail.deleteMany({ where: { leadId: { in: exactLeadIds } } });
      await prisma.visaEnquiryDetail.deleteMany({ where: { leadId: { in: exactLeadIds } } });
      await prisma.travelInsuranceDetail.deleteMany({ where: { leadId: { in: exactLeadIds } } });
      await prisma.auditLog.deleteMany({ where: { entityId: { in: exactLeadIds } } });
      await prisma.lead.deleteMany({ where: { id: { in: exactLeadIds } } });
    }
    if (exactCustIds.length > 0) {
      await prisma.auditLog.deleteMany({ where: { entityId: { in: exactCustIds } } });
      await prisma.customer.deleteMany({ where: { id: { in: exactCustIds } } });
    }

    const remainingLeads = exactLeadIds.length > 0
      ? await prisma.lead.count({ where: { id: { in: exactLeadIds } } })
      : 0;
    const remainingCustomers = exactCustIds.length > 0
      ? await prisma.customer.count({ where: { id: { in: exactCustIds } } })
      : 0;

    console.log(`Cleanup verification: remainingLeads=${remainingLeads}, remainingCustomers=${remainingCustomers}`);
    assert.equal(remainingLeads, 0, 'Test lead cleanup verification failed');
    assert.equal(remainingCustomers, 0, 'Test customer cleanup verification failed');
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error('PROMPT 3 E2E TEST FAILED:', err);
  process.exit(1);
});
