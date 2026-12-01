import assert from 'node:assert/strict';
import { prisma } from '../lib/prisma';
import {
  getPublishedPackageBySlug,
  listPublishedPackages,
  publishPackage,
  savePackageDraft,
  setPackageStatus,
} from '../lib/packages/package-service';
import { submitPackageEnquiry } from '../app/actions/enquiries';
import {
  acceptQuotationByTokenAction,
  selectQuotationOptionByTokenAction,
} from '../app/actions/phase3';
import { createQuotationAccessToken } from '../lib/quotations/access-token';

function makeDays(count: number, prefix: string) {
  return Array.from({ length: count }, (_, idx) => ({
    dayNumber: idx + 1,
    title: `Day ${idx + 1}: ${prefix}`,
    description: `${prefix} day ${idx + 1} itinerary details.`,
    stayDestination: `Stop ${idx + 1}`,
    mealsIncluded: 'Breakfast & Dinner',
  }));
}

async function main() {
  process.env.RESEND_API_KEY = '';

  const createdPackageIds: string[] = [];
  const createdLeadIds: string[] = [];
  const createdCustomerIds: string[] = [];
  const createdQuotationIds: string[] = [];
  const createdBookingIds: string[] = [];
  const log: Array<{ type: string; id: string; label: string; createdAt: string }> = [];

  try {
    const admin = await prisma.user.findFirst({
      where: { isDeleted: false, status: 'ACTIVE' },
      orderBy: { createdAt: 'asc' },
      select: { id: true },
    });
    assert.ok(admin, 'Active admin user required');

    // SCENARIO A: Pilgrimage (Chardham Yatra)
    console.log('1. Scenario A (Pilgrimage — Chardham Yatra)...');
    const chardham = await getPublishedPackageBySlug('chardham-yatra-11n12d');
    assert.ok(chardham, 'Chardham Yatra must be published');
    assert.equal(chardham.durationNights, 11);
    assert.equal(chardham.durationDays, 12);
    assert.equal(chardham.variants.length, 3);
    assert.equal(chardham.variants[0].notes, undefined, 'Private variant notes must be stripped publicly');

    // SCENARIO B: Domestic Holiday (Goa 5N/6D, Flexible)
    console.log('2. Scenario B (Domestic — Goa 5N/6D, Flexible)...');
    const goaDraft = await savePackageDraft(
      {
        title: 'Goa Coastal Retreat 5N/6D',
        slug: `goa-coastal-p3-${Date.now()}`,
        destination: 'Goa, India',
        category: 'Beach & Islands',
        durationDays: 6,
        durationNights: 5,
        overview: '5 Nights / 6 Days domestic Goa holiday with flexible travel dates.',
        itineraries: makeDays(6, 'Goa'),
        variants: [
          { name: 'Standard', pricingMode: 'PER_PERSON', adultPrice: 16500, hotelCategory: '3 Star', transportType: 'AC Sedan', isDefault: true, isActive: true },
          { name: 'Deluxe', pricingMode: 'PER_PERSON', adultPrice: 24500, hotelCategory: '4 Star Resort', transportType: 'Innova Crysta', isDefault: false, isActive: true },
        ],
        departures: [{ departureType: 'FLEXIBLE', label: 'Flexible Dates', status: 'ON_REQUEST', isActive: true }],
      },
      admin.id
    );
    assert.equal(goaDraft.success, true);
    const goaId = goaDraft.package!.id;
    createdPackageIds.push(goaId);
    log.push({ type: 'Package', id: goaId, label: goaDraft.package!.slug, createdAt: goaDraft.package!.createdAt });

    // Draft must NOT appear publicly
    assert.equal(await getPublishedPackageBySlug(goaDraft.package!.slug), null, 'Draft must not be public');
    assert.equal((await listPublishedPackages()).some((p) => p.id === goaId), false);

    // Publish Goa -> must appear publicly
    const goaPub = await publishPackage(goaId, admin.id);
    assert.equal(goaPub.success, true);
    assert.ok(await getPublishedPackageBySlug(goaDraft.package!.slug), 'Published Goa must resolve publicly');

    // Enquiry without email (optional email) & server-side pricing
    const goaEnq = await submitPackageEnquiry({
      fullName: 'Phase3 Goa Guest',
      email: '',
      phoneCountryCode: '+91',
      phoneNumber: '9999966655',
      packageSlug: goaDraft.package!.slug,
      variantName: 'Deluxe',
      adultsCount: 2,
    });
    assert.equal(goaEnq.success, true, `Goa enquiry without email failed: ${goaEnq.error}`);
    const goaLead = await prisma.lead.findUnique({
      where: { referenceId: goaEnq.referenceId! },
      include: { packageDetail: true, customer: true },
    });
    assert.ok(goaLead && goaLead.packageDetail);
    assert.equal(Number(goaLead.packageDetail.quotedUnitPriceInr), 24500, 'Server must compute authoritative variant price');
    createdLeadIds.push(goaLead.id);
    createdCustomerIds.push(goaLead.customerId);
    log.push({ type: 'Lead', id: goaLead.id, label: goaLead.referenceId, createdAt: goaLead.createdAt.toISOString() });
    log.push({ type: 'Customer', id: goaLead.customerId, label: goaLead.customer.phoneNumber, createdAt: goaLead.customer.createdAt.toISOString() });

    // SCENARIO C: Short Holiday (3N/4D, Adventure Tours, Enquiry-Only)
    console.log('3. Scenario C (Short Holiday — 3N/4D Adventure, Enquiry-Only)...');
    const advRes = await savePackageDraft(
      {
        title: 'Rishikesh Rafting & Camp 3N/4D',
        slug: `rishikesh-adv-p3-${Date.now()}`,
        destination: 'Rishikesh, India',
        category: 'Adventure Tours',
        durationDays: 4,
        durationNights: 3,
        isEnquiryOnly: true,
        overview: '3 Nights / 4 Days adventure rafting & riverside camping.',
        itineraries: makeDays(4, 'Rishikesh'),
        variants: [{ name: 'Standard Camp', pricingMode: 'ENQUIRY_ONLY', isDefault: true, isActive: true }],
      },
      admin.id
    );
    assert.equal(advRes.success, true);
    const advId = advRes.package!.id;
    createdPackageIds.push(advId);
    log.push({ type: 'Package', id: advId, label: advRes.package!.slug, createdAt: advRes.package!.createdAt });
    const advPub = await publishPackage(advId, admin.id);
    assert.equal(advPub.success, true);
    const advPublic = await getPublishedPackageBySlug(advRes.package!.slug);
    assert.ok(advPublic && advPublic.startingPrice === null, 'Enquiry-only package must not show fabricated price');

    // Unpublish & Archive lifecycle checks
    console.log('4. Testing Unpublish, Archive, Expired Quotation & Historical Preservation...');
    await setPackageStatus(advId, 'UNPUBLISHED', admin.id);
    assert.equal(await getPublishedPackageBySlug(advRes.package!.slug), null, 'Unpublished package must disappear');

    // Create an expired quotation & verify acceptance is blocked
    const expQuo = await prisma.quotation.create({
      data: {
        quotationReference: `VH-QUO-EXP-${Date.now().toString().slice(-5)}`,
        quotationType: 'PACKAGE',
        leadId: goaLead.id,
        customerId: goaLead.customerId,
        createdByUserId: admin.id,
        packageId: goaId,
        status: 'SENT',
        validUntil: new Date(Date.now() - 86400000), // Expired yesterday
        title: goaDraft.package!.title,
        subtotalAmountInr: 49000,
        totalAmountInr: 49000,
        pricingSnapshotJson: { title: goaDraft.package!.title } as any,
      },
    });
    createdQuotationIds.push(expQuo.id);
    log.push({ type: 'Quotation', id: expQuo.id, label: expQuo.quotationReference, createdAt: expQuo.createdAt.toISOString() });

    const expToken = createQuotationAccessToken(expQuo.id);
    const expAccept = await acceptQuotationByTokenAction(expQuo.id, expToken);
    assert.equal(expAccept.success, false, 'Expired quotation MUST NOT be accepted');
    const expSelect = await selectQuotationOptionByTokenAction(expQuo.id, expToken, 0);
    assert.equal(expSelect.success, false, 'Expired quotation MUST NOT allow option selection');

    // Archive Goa package and confirm historical quotation remains readable in DB
    await setPackageStatus(goaId, 'ARCHIVED', admin.id);
    assert.equal(await getPublishedPackageBySlug(goaDraft.package!.slug), null, 'Archived package must not be public');
    const histQuo = await prisma.quotation.findUnique({ where: { id: expQuo.id } });
    assert.ok(histQuo, 'Archived package must preserve historical quotations');

    console.log('\nALL PHASE 3 E2E TESTS PASSED!');
  } finally {
    console.log('\n--- PHASE 3 TEST DATA OWNERSHIP & CLEANUP ---');
    console.log('Created records:', JSON.stringify(log));

    if (createdBookingIds.length > 0) {
      await prisma.booking.deleteMany({ where: { id: { in: createdBookingIds } } });
    }
    if (createdQuotationIds.length > 0) {
      await prisma.staffTask.deleteMany({ where: { quotationId: { in: createdQuotationIds } } });
      await prisma.quotation.deleteMany({ where: { id: { in: createdQuotationIds } } });
    }
    if (createdLeadIds.length > 0) {
      await prisma.followUp.deleteMany({ where: { leadId: { in: createdLeadIds } } });
      await prisma.leadActivity.deleteMany({ where: { leadId: { in: createdLeadIds } } });
      await prisma.packageEnquiryDetail.deleteMany({ where: { leadId: { in: createdLeadIds } } });
      await prisma.auditLog.deleteMany({ where: { entityId: { in: createdLeadIds } } });
      await prisma.lead.deleteMany({ where: { id: { in: createdLeadIds } } });
    }
    if (createdCustomerIds.length > 0) {
      await prisma.auditLog.deleteMany({ where: { entityId: { in: createdCustomerIds } } });
      await prisma.customer.deleteMany({ where: { id: { in: createdCustomerIds } } });
    }
    if (createdPackageIds.length > 0) {
      await prisma.auditLog.deleteMany({ where: { entityId: { in: createdPackageIds } } });
      await prisma.package.deleteMany({ where: { id: { in: createdPackageIds } } });
    }

    const remQuotes = createdQuotationIds.length ? await prisma.quotation.count({ where: { id: { in: createdQuotationIds } } }) : 0;
    const remLeads = createdLeadIds.length ? await prisma.lead.count({ where: { id: { in: createdLeadIds } } }) : 0;
    const remCusts = createdCustomerIds.length ? await prisma.customer.count({ where: { id: { in: createdCustomerIds } } }) : 0;
    const remPkgs = createdPackageIds.length ? await prisma.package.count({ where: { id: { in: createdPackageIds } } }) : 0;

    console.log(`Cleanup verified: quotations=${remQuotes}, leads=${remLeads}, customers=${remCusts}, packages=${remPkgs}`);
    assert.equal(remQuotes + remLeads + remCusts + remPkgs, 0);
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error('PHASE 3 E2E TEST FAILED:', err);
  process.exit(1);
});
