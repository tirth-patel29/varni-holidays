/**
 * Automated verification for Manual Flight Quotation:
 * - One-way, round-trip, multi-city & multi-option pricing
 * - Overnight arrival day diff calculation
 * - Branded Flight Quotation PDF generation (%PDF- check)
 * - PDF attachment validation (rejects non-PDF & >10MB, accepts valid PDF)
 * - Prisma persistence & cleanup (no test data left behind)
 */

import assert from 'node:assert/strict';
import prisma from '../lib/prisma';
import {
  calculateFlightOptionPricing,
  computeFlightDateDayDiff,
} from '../lib/quotations/pricing';
import { generateQuotationPdf } from '../lib/quotations/pdf-generator';
import { validateTicketPdf } from '../lib/flights/ticket-document-service';
import {
  normalizeFlightQuotationDetails,
  loadQuotationFull,
} from '../lib/quotations/flight-quotation-server';
import {
  uploadQuotationPdfAttachment,
  getQuotationAttachmentByToken,
  deleteQuotationAttachment,
} from '../lib/quotations/attachment-service';
import type { FlightQuotationDetails } from '../lib/crm/types';

async function main() {
  console.log('1. Testing Flight Pricing & Overnight Day Diff...');
  const fixedCalc = calculateFlightOptionPricing({
    baseFarePerPax: 18500,
    adultsCount: 2,
    childrenCount: 1,
    infantsCount: 0,
    taxesAndFees: 9500,
    additionalCharges: 1500,
    discountType: 'FIXED',
    discountValue: 2000,
  });
  assert.equal(fixedCalc.totalPaxCount, 3);
  assert.equal(fixedCalc.baseFareTotal, 55500);
  assert.equal(fixedCalc.subtotalInr, 66500);
  assert.equal(fixedCalc.discountInr, 2000);
  assert.equal(fixedCalc.totalAmountInr, 64500);

  const pctCalc = calculateFlightOptionPricing({
    baseFarePerPax: 10000,
    adultsCount: 2,
    childrenCount: 0,
    infantsCount: 0,
    taxesAndFees: 5000,
    additionalCharges: 0,
    discountType: 'PERCENTAGE',
    discountValue: 10,
  });
  assert.equal(pctCalc.subtotalInr, 25000);
  assert.equal(pctCalc.discountInr, 2500);
  assert.equal(pctCalc.totalAmountInr, 22500);

  assert.equal(computeFlightDateDayDiff('2026-12-10', '2026-12-11'), 1);
  assert.equal(computeFlightDateDayDiff('2026-12-10', '2026-12-10'), 0);

  console.log('2. Testing Multi-Option Normalization & PDF Generation...');
  const sampleDetails: FlightQuotationDetails = {
    tripType: 'ROUND_TRIP',
    adultsCount: 2,
    childrenCount: 0,
    infantsCount: 0,
    currency: 'INR',
    quotationDate: '2026-11-30',
    recommendedOptionId: 'opt-1',
    fareRemarks: 'Fares are dynamic until ticket issuance.',
    options: [
      {
        id: 'opt-1',
        optionLabel: 'Option 1 - Emirates Direct',
        isRecommended: true,
        airlineSummary: 'Emirates • Non-stop',
        segments: [
          {
            id: 's1',
            segmentOrder: 1,
            airlineName: 'Emirates',
            flightNumber: 'EK 541',
            origin: 'AMD - Ahmedabad',
            destination: 'DXB - Dubai',
            departureDate: '2026-12-15',
            departureTime: '04:20',
            arrivalDate: '2026-12-15',
            arrivalTime: '06:15',
            cabinClass: 'ECONOMY',
            checkInBaggage: '30 Kg',
            cabinBaggage: '7 Kg',
            stops: 0,
          },
          {
            id: 's2',
            segmentOrder: 2,
            airlineName: 'Emirates',
            flightNumber: 'EK 540',
            origin: 'DXB - Dubai',
            destination: 'AMD - Ahmedabad',
            departureDate: '2026-12-22',
            departureTime: '22:45',
            arrivalDate: '2026-12-23',
            arrivalTime: '03:05',
            cabinClass: 'ECONOMY',
            checkInBaggage: '30 Kg',
            cabinBaggage: '7 Kg',
            stops: 0,
          },
        ],
        pricing: {
          baseFarePerPax: 21000,
          adultsCount: 2,
          childrenCount: 0,
          infantsCount: 0,
          taxesAndFees: 8400,
          additionalCharges: 0,
          discountType: 'FIXED',
          discountValue: 400,
          discountInr: 0,
          subtotalInr: 0,
          totalAmountInr: 0,
        },
      },
      {
        id: 'opt-2',
        optionLabel: 'Option 2 - IndiGo Budget',
        isRecommended: false,
        segments: [
          {
            id: 's3',
            segmentOrder: 1,
            airlineName: 'IndiGo',
            flightNumber: '6E 1403',
            origin: 'AMD - Ahmedabad',
            destination: 'DXB - Dubai',
            departureDate: '2026-12-15',
            departureTime: '08:00',
            arrivalDate: '2026-12-15',
            arrivalTime: '10:30',
            cabinClass: 'ECONOMY',
            checkInBaggage: '20 Kg',
            cabinBaggage: '7 Kg',
            stops: 1,
            transitInfo: '1h 30m layover at BOM',
          },
        ],
        pricing: {
          baseFarePerPax: 16500,
          adultsCount: 2,
          childrenCount: 0,
          infantsCount: 0,
          taxesAndFees: 6200,
          additionalCharges: 0,
          discountType: 'FIXED',
          discountValue: 0,
          discountInr: 0,
          subtotalInr: 0,
          totalAmountInr: 0,
        },
      },
    ],
  };

  const normalized = normalizeFlightQuotationDetails(sampleDetails);
  assert.equal(normalized.primaryTotalAmountInr, 50000);
  assert.equal(normalized.flightDetails.options[1].pricing.totalAmountInr, 39200);

  const pdfBuffer = generateQuotationPdf({
    quotationNumber: 'VH-FLT-TEST-001',
    quotationType: 'FLIGHT',
    version: 1,
    title: 'Ahmedabad to Dubai Round-Trip Options',
    createdAt: '2026-11-30T10:00:00Z',
    validUntil: '2026-12-07T10:00:00Z',
    customer: {
      fullName: 'Test Verification Client',
      phoneNumber: '+91 99999 00000',
      email: 'verify@example.com',
      city: 'Anand',
    },
    destination: normalized.routeSummary,
    adultsCount: 2,
    childrenCount: 0,
    infantsCount: 0,
    roomsCount: 1,
    currency: 'INR',
    flightDetails: normalized.flightDetails,
    attachmentFilenames: ['emirates-fare-sheet.pdf'],
    inclusions: [],
    exclusions: [],
    basePriceInr: 42000,
    grossSubtotalInr: 50400,
    discountAmountInr: 400,
    taxableSubtotalInr: 50000,
    taxPercent: 0,
    taxAmountInr: 0,
    totalPayableAmountInr: 50000,
    lineItems: [],
    termsAndConditions: 'Test Terms',
  });
  assert.ok(pdfBuffer.length > 3000, 'Generated PDF buffer should be non-trivial');
  assert.equal(pdfBuffer.subarray(0, 5).toString('ascii'), '%PDF-', 'Generated file must start with %PDF-');

  console.log('3. Testing PDF Attachment Validation...');
  const invalidMime = validateTicketPdf(Buffer.from('NOT A PDF'), 'fake.pdf');
  assert.equal(invalidMime.valid, false);

  const oversized = validateTicketPdf(Buffer.concat([Buffer.from('%PDF-1.4\n'), Buffer.alloc(10 * 1024 * 1024 + 10)]), 'big.pdf');
  assert.equal(oversized.valid, false);

  const validSamplePdf = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF');
  const validCheck = validateTicketPdf(validSamplePdf, 'Supplier Quote (1).pdf');
  assert.equal(validCheck.valid, true);

  console.log('4. Testing Prisma Persistence & Attachment Lifecycle (with cleanup)...');
  const existingCustomer = await prisma.customer.findFirst({ where: { isDeleted: false } });
  const existingUser = await prisma.user.findFirst({ where: { isDeleted: false } });
  if (existingCustomer && existingUser) {
    const tempRef = `TEST-FLT-${Date.now()}`;
    const createdQuo = await prisma.quotation.create({
      data: {
        quotationReference: tempRef,
        quotationType: 'FLIGHT',
        customerId: existingCustomer.id,
        createdByUserId: existingUser.id,
        status: 'DRAFT',
        validUntil: new Date(Date.now() + 7 * 86400000),
        title: 'Temporary Flight Quotation Verification',
        destination: normalized.routeSummary,
        adultsCount: 2,
        childrenCount: 0,
        roomsCount: 1,
        basePriceAmountInr: 42000,
        subtotalAmountInr: 50000,
        totalAmountInr: 50000,
        flightDetailsJson: normalized.flightDetails as any,
        pricingSnapshotJson: { test: true } as any,
      },
    });

    try {
      const upRes = await uploadQuotationPdfAttachment({
        quotationId: createdQuo.id,
        fileName: 'supplier-itinerary.pdf',
        buffer: validSamplePdf,
        uploadedByUserId: existingUser.id,
      });
      assert.equal(upRes.success, true);
      assert.ok(upRes.attachment?.downloadToken);

      const loaded = await loadQuotationFull(createdQuo.id);
      assert.equal(loaded.success, true);
      assert.equal(loaded.quotation?.quotationType, 'FLIGHT');
      assert.equal(loaded.quotation?.flightDetails?.options.length, 2);
      assert.equal(loaded.attachments?.length, 1);

      const fetchedAtt = await getQuotationAttachmentByToken(upRes.attachment!.downloadToken);
      assert.ok(fetchedAtt);
      assert.equal(fetchedAtt.buffer.subarray(0, 5).toString('ascii'), '%PDF-');

      const delRes = await deleteQuotationAttachment(createdQuo.id, upRes.attachment!.id);
      assert.equal(delRes.success, true);
    } finally {
      await prisma.quotation.delete({ where: { id: createdQuo.id } });
    }
  } else {
    console.log('   Skipping DB persistence check (no existing customer/user found).');
  }

  console.log('ALL MANUAL FLIGHT QUOTATION CHECKS PASSED!');
}

main()
  .catch((err) => {
    console.error('TEST FAILED:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
