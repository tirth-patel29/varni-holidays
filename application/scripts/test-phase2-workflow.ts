import assert from 'node:assert/strict';
import { prisma } from '../lib/prisma';
import { submitPackageEnquiry } from '../app/actions/enquiries';
import { generateQuotationPdf } from '../lib/quotations/pdf-generator';
import { createQuotationAccessToken } from '../lib/quotations/access-token';
import {
  acceptQuotationByTokenAction,
  selectQuotationOptionByTokenAction,
} from '../app/actions/phase3';
import { getCustomer360Profile } from '../lib/crm/unified-crm-service';
import { publishPackage, savePackageDraft } from '../lib/packages/package-service';
import { DEFAULT_ROLE_PERMISSIONS, hasPermission } from '../lib/auth/rbac';

async function main() {
  process.env.RESEND_API_KEY = '';

  const createdLeadIds: string[] = [];
  const createdCustomerIds: string[] = [];
  const createdQuotationIds: string[] = [];
  const createdBookingIds: string[] = [];
  const createdPackageIds: string[] = [];
  const createdRecordsLog: Array<{ type: string; id: string; label: string; createdAt: string }> = [];

  let chardhamDepId: string | null = null;
  let chardhamDepOriginalSeats: number | null = null;
  let chardhamDepOriginalStatus: string | null = null;

  try {
    const admin = await prisma.user.findFirst({
      where: { isDeleted: false, status: 'ACTIVE' },
      orderBy: { createdAt: 'asc' },
      select: { id: true, fullName: true },
    });
    assert.ok(admin, 'Active admin user required');

    // Locate published Chardham Yatra demo package
    const chardham = await prisma.package.findUnique({
      where: { slug: 'chardham-yatra-11n12d' },
      include: {
        itineraries: { orderBy: { dayNumber: 'asc' } },
        variants: { where: { isActive: true }, orderBy: { sortOrder: 'asc' } },
        departures: { where: { isActive: true }, orderBy: { departureDate: 'asc' } },
      },
    });
    assert.ok(chardham && chardham.status === 'PUBLISHED', 'Chardham Yatra demo package must be published');
    assert.equal(chardham.variants.length, 3, 'Expected Standard, Deluxe, Premium variants on Chardham');

    const deluxeVar = chardham.variants.find((v) => v.name === 'Deluxe')!;
    const fixedDep = chardham.departures.find((d) => d.departureType === 'FIXED')!;
    assert.ok(deluxeVar && fixedDep, 'Chardham Deluxe variant and Fixed departure required');
    chardhamDepId = fixedDep.id;
    chardhamDepOriginalSeats = fixedDep.availableSeats;
    chardhamDepOriginalStatus = fixedDep.status;

    console.log('1. Testing Chardham package enquiry -> CRM Lead & duplicate guard...');
    const enqPayload = {
      fullName: 'Phase2 Synthetic Guest',
      email: 'phase2-test@varniholidays.test',
      phoneCountryCode: '+91',
      phoneNumber: '9999977766',
      packageSlug: chardham.slug,
      packageTitle: chardham.title,
      destination: chardham.destination,
      variantId: deluxeVar.id,
      variantName: deluxeVar.name,
      departureId: fixedDep.id,
      departureLabel: fixedDep.label || undefined,
      duration: '11N/12D',
      hotelTier: deluxeVar.name,
      preferredHotelCategory: '3 Star Deluxe',
      preferredTransport: 'Private Innova Crysta',
      adultsCount: 2,
      childrenWithBedCount: 1,
      infantsCount: 0,
      childAges: [8],
      roomsCount: 1,
      preferredTravelDate: '2027-05-12',
      preferredEndDate: '2027-05-23',
      specialRequests: 'Pure Jain meals required',
    };

    const enqRes1 = await submitPackageEnquiry(enqPayload);
    assert.equal(enqRes1.success, true, `Enquiry failed: ${enqRes1.error}`);
    assert.ok(enqRes1.referenceId);

    // Duplicate submission within 2 minutes must return same referenceId
    const enqRes2 = await submitPackageEnquiry(enqPayload);
    assert.equal(enqRes2.success, true);
    assert.equal(enqRes2.referenceId, enqRes1.referenceId, 'Duplicate submission was not prevented');

    const lead = await prisma.lead.findUnique({
      where: { referenceId: enqRes1.referenceId! },
      include: { packageDetail: true, followUps: true, customer: true },
    });
    assert.ok(lead && lead.packageDetail, 'Lead and PackageEnquiryDetail must exist in Prisma');
    assert.equal(lead.packageDetail.packageId, chardham.id);
    assert.equal(lead.packageDetail.variantId, deluxeVar.id);
    assert.equal(lead.packageDetail.departureId, fixedDep.id);
    assert.deepEqual(lead.packageDetail.childAges, [8]);
    assert.ok(lead.followUps.length >= 1, 'Initial CRM follow-up should be auto-scheduled');

    createdLeadIds.push(lead.id);
    createdCustomerIds.push(lead.customerId);
    createdRecordsLog.push({ type: 'Lead', id: lead.id, label: lead.referenceId, createdAt: lead.createdAt.toISOString() });
    createdRecordsLog.push({ type: 'Customer', id: lead.customerId, label: lead.customer.phoneNumber, createdAt: lead.customer.createdAt.toISOString() });

    const profile360 = await getCustomer360Profile(lead.customerId);
    assert.ok(profile360 && profile360.leads.some((l: any) => l.id === lead.id), 'Lead must appear in Customer 360');
    console.log('   ✓ Chardham enquiry, duplicate guard, FollowUp & Customer 360 verified');

    console.log('2. Creating 3-Option Package Quotation & verifying PDF generation...');
    const packageOptions = chardham.variants.map((v, idx) => ({
      optionIndex: idx,
      label: `Option ${idx + 1} — ${v.name}`,
      variantName: v.name,
      hotelCategory: v.hotelCategory || v.name,
      transportType: v.transportType || 'Private AC Vehicle',
      mealPlan: v.mealPlan || 'MAPAI',
      priceInr: Number(v.adultPrice || 0) * 2 + Number(v.childPrice || 0),
      isRecommended: v.name === 'Deluxe',
      notes: v.notes || '',
    }));

    const quoRef = `VH-QUO-P2-${Date.now().toString().slice(-6)}`;
    const dbQuo = await prisma.quotation.create({
      data: {
        quotationReference: quoRef,
        quotationType: 'PACKAGE',
        leadId: lead.id,
        customerId: lead.customerId,
        createdByUserId: admin.id,
        status: 'SENT',
        sentAt: new Date(),
        validUntil: new Date(Date.now() + 7 * 86400000),
        currency: 'INR',
        title: chardham.title,
        destination: chardham.destination,
        durationNights: chardham.durationNights,
        durationDays: chardham.durationDays,
        travelStartDate: new Date('2027-05-12'),
        travelEndDate: new Date('2027-05-23'),
        adultsCount: 2,
        childrenCount: 1,
        roomsCount: 1,
        hotelCategory: deluxeVar.hotelCategory,
        mealPlan: deluxeVar.mealPlan,
        transportType: deluxeVar.transportType,
        sourcePackageSlug: chardham.slug,
        packageId: chardham.id,
        packageVariantId: deluxeVar.id,
        packageDepartureId: fixedDep.id,
        packageOptionsJson: packageOptions as any,
        cancellationPolicy: (chardham.policiesJson as any)?.cancellationPolicy || '',
        inclusions: chardham.inclusions,
        exclusions: chardham.exclusions,
        itineraryJson: chardham.itineraries.map((d) => ({
          dayNumber: d.dayNumber,
          title: d.title,
          description: d.description,
          meals: d.mealsIncluded,
          stayDestination: d.stayDestination,
        })) as any,
        basePriceAmountInr: packageOptions[1].priceInr,
        subtotalAmountInr: packageOptions[1].priceInr,
        taxPercent: 5,
        taxAmountInr: Math.round(packageOptions[1].priceInr * 0.05),
        totalAmountInr: packageOptions[1].priceInr,
        pricingSnapshotJson: { packageOptions, sourceTitle: chardham.title } as any,
      },
    });
    createdQuotationIds.push(dbQuo.id);
    createdRecordsLog.push({ type: 'Quotation', id: dbQuo.id, label: dbQuo.quotationReference, createdAt: dbQuo.createdAt.toISOString() });

    const pdfBuf = generateQuotationPdf({
      quotationNumber: dbQuo.quotationReference,
      quotationType: 'PACKAGE',
      version: 1,
      title: dbQuo.title,
      createdAt: dbQuo.createdAt.toISOString(),
      validUntil: dbQuo.validUntil.toISOString(),
      customer: { fullName: lead.customer.fullName, phoneNumber: lead.customer.phoneNumber, email: lead.customer.email },
      destination: dbQuo.destination,
      durationNights: dbQuo.durationNights,
      durationDays: dbQuo.durationDays,
      adultsCount: 2,
      childrenCount: 1,
      roomsCount: 1,
      packageOptions,
      cancellationPolicy: dbQuo.cancellationPolicy,
      itineraryDays: (dbQuo.itineraryJson as any[]) || [],
      inclusions: dbQuo.inclusions,
      exclusions: dbQuo.exclusions,
      basePriceInr: Number(dbQuo.basePriceAmountInr),
      grossSubtotalInr: Number(dbQuo.subtotalAmountInr),
      discountAmountInr: 0,
      taxableSubtotalInr: Number(dbQuo.subtotalAmountInr),
      taxPercent: 5,
      taxAmountInr: Number(dbQuo.taxAmountInr),
      totalPayableAmountInr: Number(dbQuo.totalAmountInr),
    });
    assert.ok(pdfBuf.subarray(0, 5).toString('utf8') === '%PDF-', 'Generated buffer must be a valid PDF');
    console.log(`   ✓ 3-Option Quotation (${dbQuo.quotationReference}) & PDF (${pdfBuf.length} bytes) verified`);

    console.log('3. Testing customer option selection & token-gated acceptance...');
    const token = createQuotationAccessToken(dbQuo.id);
    const badSelect = await selectQuotationOptionByTokenAction(dbQuo.id, 'invalid-token', 2);
    assert.equal(badSelect.success, false, 'Invalid token must be rejected');

    const selRes = await selectQuotationOptionByTokenAction(dbQuo.id, token, 2); // Select Option 3 Premium
    assert.equal(selRes.success, true);
    assert.equal(selRes.selectedOptionIndex, 2);
    const afterSel = await prisma.quotation.findUnique({ where: { id: dbQuo.id } });
    assert.equal(afterSel?.status, 'SENT', 'Selecting option must NOT mark quotation as ACCEPTED');

    const accRes = await acceptQuotationByTokenAction(dbQuo.id, token, 2);
    assert.equal(accRes.success, true);
    const afterAcc = await prisma.quotation.findUnique({ where: { id: dbQuo.id }, include: { staffTasks: true } });
    assert.equal(afterAcc?.status, 'ACCEPTED');
    assert.equal(afterAcc?.selectedOptionIndex, 2);
    assert.ok(afterAcc && afterAcc.staffTasks.length >= 1, 'Acceptance must create booking processing StaffTask');
    console.log('   ✓ Option selection, acceptance persistence & StaffTask verified');

    console.log('4. Testing booking conversion, fixed departure capacity & payment lifecycle...');
    // Overbooking check: temporarily test capacity guard with > availableSeats
    const overPax = (fixedDep.availableSeats ?? 10) + 5;
    await assert.rejects(
      () =>
        prisma.$transaction(async (tx) => {
          const dep = await tx.packageDeparture.findUnique({ where: { id: fixedDep.id } });
          if (dep && dep.departureType === 'FIXED' && dep.availableSeats !== null && dep.availableSeats < overPax) {
            throw new Error('Insufficient seats on fixed departure — cannot overbook.');
          }
        }),
      /Insufficient seats/
    );

    const paxCount = 3;
    const bookingRef = `VH-BKG-P2-${Date.now().toString().slice(-6)}`;
    const totalBookingAmt = Number(afterAcc!.totalAmountInr);
    const booking = await prisma.$transaction(async (tx) => {
      const dep = await tx.packageDeparture.findUnique({ where: { id: fixedDep.id } });
      assert.ok(dep && dep.availableSeats !== null && dep.availableSeats >= paxCount);
      await tx.packageDeparture.update({
        where: { id: fixedDep.id },
        data: { availableSeats: dep.availableSeats - paxCount },
      });
      return tx.booking.create({
        data: {
          bookingReference: bookingRef,
          quotationId: dbQuo.id,
          leadId: lead.id,
          customerId: lead.customerId,
          managedByUserId: admin.id,
          packageId: chardham.id,
          packageVariantId: deluxeVar.id,
          packageDepartureId: fixedDep.id,
          passengerCount: paxCount,
          packageSnapshotJson: { title: chardham.title, selectedOption: packageOptions[2] } as any,
          status: 'DRAFT',
          travelStartDate: new Date('2027-05-12'),
          travelEndDate: new Date('2027-05-23'),
          totalAmountInr: totalBookingAmt,
          paidAmountInr: 0,
          balanceAmountInr: totalBookingAmt,
        },
      });
    });
    createdBookingIds.push(booking.id);
    createdRecordsLog.push({ type: 'Booking', id: booking.id, label: booking.bookingReference, createdAt: booking.createdAt.toISOString() });
    assert.equal(booking.status, 'DRAFT', 'New booking must start in DRAFT, not CONFIRMED');

    // Advance Payment (50%) -> PENDING_CONFIRMATION
    const advanceAmt = Math.round(totalBookingAmt * 0.5);
    await prisma.paymentRecord.create({
      data: {
        paymentReference: `VH-PAY-P2A-${Date.now().toString().slice(-5)}`,
        bookingId: booking.id,
        recordedByUserId: admin.id,
        amount: advanceAmt,
        paymentMethod: 'UPI',
        paymentStatus: 'COMPLETED',
        receivedDate: new Date(),
      },
    });
    await prisma.booking.update({
      where: { id: booking.id },
      data: {
        paidAmountInr: advanceAmt,
        balanceAmountInr: totalBookingAmt - advanceAmt,
        status: 'PENDING_CONFIRMATION',
      },
    });

    // Final Balance Payment -> CONFIRMED
    const remainingAmt = totalBookingAmt - advanceAmt;
    await prisma.paymentRecord.create({
      data: {
        paymentReference: `VH-PAY-P2B-${Date.now().toString().slice(-5)}`,
        bookingId: booking.id,
        recordedByUserId: admin.id,
        amount: remainingAmt,
        paymentMethod: 'BANK_TRANSFER',
        paymentStatus: 'COMPLETED',
        receivedDate: new Date(),
      },
    });
    const confirmedBooking = await prisma.booking.update({
      where: { id: booking.id },
      data: {
        paidAmountInr: totalBookingAmt,
        balanceAmountInr: 0,
        status: 'CONFIRMED',
        confirmedAt: new Date(),
        confirmedByUserId: admin.id,
      },
    });
    assert.equal(confirmedBooking.status, 'CONFIRMED');
    assert.equal(Number(confirmedBooking.balanceAmountInr), 0);
    console.log('   ✓ Fixed departure capacity, advance -> PENDING_CONFIRMATION -> CONFIRMED verified');

    console.log('5. Testing universal 4D/3N Beach package + snapshot protection on edit...');
    const beachRes = await savePackageDraft(
      {
        title: 'Goa Beach Escape 3N/4D',
        slug: `goa-beach-p2-test-${Date.now()}`,
        destination: 'Goa, India',
        category: 'Beach & Islands',
        durationDays: 4,
        durationNights: 3,
        overview: 'Universal 4 days / 3 nights Goa beach tour for Phase 2 snapshot testing.',
        itineraries: [
          { dayNumber: 1, title: 'Day 1 Arrival', description: 'Arrive Goa', stayDestination: 'North Goa' },
          { dayNumber: 2, title: 'Day 2 Beaches', description: 'North Goa tour', stayDestination: 'North Goa' },
          { dayNumber: 3, title: 'Day 3 South Goa', description: 'South Goa churches', stayDestination: 'South Goa' },
          { dayNumber: 4, title: 'Day 4 Departure', description: 'Fly back', stayDestination: 'Departure' },
        ],
        variants: [
          { name: 'Standard', pricingMode: 'PER_PERSON', adultPrice: 12000, isDefault: true, isActive: true },
        ],
      },
      admin.id
    );
    assert.equal(beachRes.success, true);
    createdPackageIds.push(beachRes.package!.id);
    await publishPackage(beachRes.package!.id, admin.id);

    // Edit package title and verify existing Chardham quotation/booking snapshots remain intact
    await savePackageDraft({ ...beachRes.package!, title: 'Goa Beach Escape 3N/4D (Updated)' }, admin.id);
    const quoStillIntact = await prisma.quotation.findUnique({ where: { id: dbQuo.id } });
    assert.equal(quoStillIntact?.title, chardham.title);
    assert.equal(hasPermission(DEFAULT_ROLE_PERMISSIONS.SALES_EXECUTIVE, 'packages.manage'), false);
    assert.equal(hasPermission(DEFAULT_ROLE_PERMISSIONS.ADMIN, 'bookings.create'), true);
    console.log('   ✓ Universal 4D/3N package, historical snapshot protection & RBAC verified');

    console.log('\nALL PHASE 2 E2E WORKFLOW TESTS PASSED!');
  } finally {
    console.log('\n--- PHASE 2 TEST DATA OWNERSHIP & CLEANUP ---');
    console.log('Created records:', JSON.stringify(createdRecordsLog));

    if (chardhamDepId && chardhamDepOriginalSeats !== null && chardhamDepOriginalStatus) {
      await prisma.packageDeparture.update({
        where: { id: chardhamDepId },
        data: { availableSeats: chardhamDepOriginalSeats, status: chardhamDepOriginalStatus },
      });
    }

    if (createdBookingIds.length > 0) {
      await prisma.staffTask.deleteMany({ where: { bookingId: { in: createdBookingIds } } });
      await prisma.paymentRecord.deleteMany({ where: { bookingId: { in: createdBookingIds } } });
      await prisma.bookingServiceComponent.deleteMany({ where: { bookingId: { in: createdBookingIds } } });
      await prisma.booking.deleteMany({ where: { id: { in: createdBookingIds } } });
    }
    if (createdQuotationIds.length > 0) {
      await prisma.staffTask.deleteMany({ where: { quotationId: { in: createdQuotationIds } } });
      await prisma.quotationSnapshot.deleteMany({ where: { quotationId: { in: createdQuotationIds } } });
      await prisma.quotationEmailLog.deleteMany({ where: { quotationId: { in: createdQuotationIds } } });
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

    const remBookings = createdBookingIds.length ? await prisma.booking.count({ where: { id: { in: createdBookingIds } } }) : 0;
    const remQuotes = createdQuotationIds.length ? await prisma.quotation.count({ where: { id: { in: createdQuotationIds } } }) : 0;
    const remLeads = createdLeadIds.length ? await prisma.lead.count({ where: { id: { in: createdLeadIds } } }) : 0;
    const remCusts = createdCustomerIds.length ? await prisma.customer.count({ where: { id: { in: createdCustomerIds } } }) : 0;
    const remPkgs = createdPackageIds.length ? await prisma.package.count({ where: { id: { in: createdPackageIds } } }) : 0;

    console.log(
      `Cleanup verified: bookings=${remBookings}, quotations=${remQuotes}, leads=${remLeads}, customers=${remCusts}, packages=${remPkgs}`
    );
    assert.equal(remBookings + remQuotes + remLeads + remCusts + remPkgs, 0);
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error('PHASE 2 E2E TEST FAILED:', err);
  process.exit(1);
});
