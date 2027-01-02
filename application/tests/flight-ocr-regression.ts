import assert from 'node:assert/strict';
import path from 'node:path';
import { createWorker } from 'tesseract.js';
import {
  normalizeFlightDate,
  parseDateAndTimeFromCell,
  parseTsvWords,
  parseFlightItineraryFromOcrData,
} from '@/lib/ocr/flight-itinerary-ocr';
import { normalizeFlightQuotationDetails } from '@/lib/quotations/flight-quotation-server';

async function run() {
  // 1. Unit assertions across date formats & separate date/time lines
  assert.equal(normalizeFlightDate('Mon, 25 Jan 2027'), '2027-01-25');
  assert.equal(normalizeFlightDate('Tues, 26 Jan 2027'), '2027-01-26');
  assert.equal(normalizeFlightDate('25/01/2027'), '2027-01-25');
  assert.equal(normalizeFlightDate('2027-01-25'), '2027-01-25');
  assert.deepEqual(parseDateAndTimeFromCell('Ahmedabad (Terminal : 1)\nMon, 25 Jan 2027\n19:30'), {
    date: '2027-01-25',
    time: '19:30',
  });

  // 2. Real Tesseract OCR regression test on supplied American Airlines screenshot (both raw & preprocessed)
  const fixtures = [
    path.resolve(__dirname, 'fixtures/aa-2segment-itinerary.png'),
    path.resolve(__dirname, 'fixtures/aa-2segment-itinerary-preprocessed.png'),
  ];
  const worker = await createWorker('eng');
  try {
    for (const fixturePath of fixtures) {
      const res = await worker.recognize(fixturePath, {}, { tsv: true, text: true });
      const rawText = res?.data?.text || '';
      const words = parseTsvWords(res?.data?.tsv || '');
      const options = parseFlightItineraryFromOcrData(rawText, words);

      assert.ok(options.length >= 1, `Expected at least 1 flight option for ${path.basename(fixturePath)}`);
      const opt = options[0];
      assert.equal(opt.segments.length, 2, `Expected 2 flight segments for ${path.basename(fixturePath)}`);

      const [seg1, seg2] = opt.segments;

      // Segment 1: Ahmedabad -> Delhi
      assert.equal(seg1.originIata, 'AMD');
      assert.equal(seg1.destinationIata, 'DEL');
      assert.equal(seg1.departureDate, '2027-01-25');
      assert.equal(seg1.departureTime, '19:30');
      assert.equal(seg1.arrivalDate, '2027-01-25');
      assert.equal(seg1.arrivalTime, '21:05');

      // Segment 2: Delhi -> New York JFK (midnight crossing to 26 Jan 2027)
      assert.equal(seg2.originIata, 'DEL');
      assert.equal(seg2.destinationIata, 'JFK');
      assert.equal(seg2.departureDate, '2027-01-25');
      assert.equal(seg2.departureTime, '23:55');
      assert.equal(seg2.arrivalDate, '2027-01-26');
      assert.equal(seg2.arrivalTime, '06:10');

      // Ensure NO date missing-field warning is raised
      const dateWarnings = opt.uncertainFields.filter((f) => /date/i.test(f));
      assert.deepEqual(dateWarnings, [], `Unexpected date warnings: ${dateWarnings.join(', ')}`);

      // 3. Verify quotation server normalization / persistence mapping preserves all 4 dates
      const normalizedPayload = normalizeFlightQuotationDetails({
        tripType: opt.tripType,
        quotationDate: '2027-01-02',
        currency: opt.currency,
        adultsCount: 1,
        childrenCount: 0,
        infantsCount: 0,
        options: [
          {
            id: 'opt-1',
            optionLabel: 'Option 1 (American Airlines)',
            isRecommended: true,
            tripType: opt.tripType,
            segments: opt.segments,
            pricing: {
              pricingBasis: 'PER_PASSENGER',
              adultsCount: 1,
              childrenCount: 0,
              infantsCount: 0,
              baseFarePerPax: opt.totalFare || 79919,
              adultFarePerPax: opt.totalFare || 79919,
              childFarePerPax: 0,
              infantFarePerPax: 0,
              adultFareTotal: opt.totalFare || 79919,
              childFareTotal: 0,
              infantFareTotal: 0,
              passengerFareSubtotalInr: opt.totalFare || 79919,
              taxesAndFees: 0,
              additionalCharges: 0,
              discountType: 'FIXED',
              discountValue: 0,
              discountInr: 0,
              subtotalInr: opt.totalFare || 79919,
              totalAmountInr: opt.totalFare || 79919,
            },
          },
        ],
      });

      const savedSegs = normalizedPayload.flightDetails.options[0].segments;
      assert.equal(savedSegs[0].departureDate, '2027-01-25');
      assert.equal(savedSegs[0].departureTime, '19:30');
      assert.equal(savedSegs[0].arrivalDate, '2027-01-25');
      assert.equal(savedSegs[0].arrivalTime, '21:05');
      assert.equal(savedSegs[1].departureDate, '2027-01-25');
      assert.equal(savedSegs[1].departureTime, '23:55');
      assert.equal(savedSegs[1].arrivalDate, '2027-01-26');
      assert.equal(savedSegs[1].arrivalTime, '06:10');
    }

    console.log('FLIGHT OCR REGRESSION TEST PASSED: All 4 dates & server persistence verified across raw & preprocessed fixtures!');
  } finally {
    await worker.terminate();
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
