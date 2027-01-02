import assert from 'node:assert/strict';
import { calculateAyodhyaQuotation } from '@/lib/pricing/ayodhya';
import {
  ANDAMAN_HOTEL_CATEGORIES,
  ANDAMAN_ITINERARIES,
  ANDAMAN_PRICING_MATRIX,
  calculateAndamanQuotation,
} from '@/lib/pricing/andaman';

// 1. Ayodhya 4 source tiers + unsupported counts
const a2 = calculateAyodhyaQuotation({ adultsCount: 2 });
assert.equal(a2.priceAvailable, true);
assert.equal(a2.pricePerPersonInr, 23600);
assert.equal(a2.estimatedTotalInr, 47200);
assert.equal(a2.vehicleType, 'AC Sedan Car');

const a4 = calculateAyodhyaQuotation({ adultsCount: 4 });
assert.equal(a4.pricePerPersonInr, 21000);
assert.equal(a4.estimatedTotalInr, 84000);
assert.equal(a4.vehicleType, 'AC Innova Car');

const a6 = calculateAyodhyaQuotation({ adultsCount: 6 });
assert.equal(a6.pricePerPersonInr, 19200);
assert.equal(a6.estimatedTotalInr, 115200);

const a8 = calculateAyodhyaQuotation({ adultsCount: 8 });
assert.equal(a8.pricePerPersonInr, 18600);
assert.equal(a8.estimatedTotalInr, 148800);
assert.equal(a8.vehicleType, 'AC Tempo Traveller');

for (const unsupported of [1, 3, 5, 7, 9]) {
  const au = calculateAyodhyaQuotation({ adultsCount: unsupported });
  assert.equal(au.priceAvailable, false);
  assert.equal(au.requiresManualConfirmation, true);
}

const aWithChild = calculateAyodhyaQuotation({ adultsCount: 2, childrenCount: 1, childAges: [7] });
assert.equal(aWithChild.priceAvailable, false);
assert.equal(aWithChild.requiresManualConfirmation, true);

// 2. Andaman 5 x 6 = 30 cells matrix validation
let cellsChecked = 0;
for (const it of ANDAMAN_ITINERARIES) {
  for (const cat of ANDAMAN_HOTEL_CATEGORIES) {
    const expected = ANDAMAN_PRICING_MATRIX[it.id][cat.categoryId];

    const q2 = calculateAndamanQuotation({
      itineraryId: it.id,
      hotelCategoryId: cat.categoryId,
      adultsCount: 2,
      travelDate: '2026-11-15',
    });
    assert.equal(q2.priceAvailable, true);
    assert.equal(q2.estimatedTotalInr, expected.pax2Sedan * 2);

    const q4 = calculateAndamanQuotation({
      itineraryId: it.id,
      hotelCategoryId: cat.categoryId,
      adultsCount: 4,
      travelDate: '2026-11-15',
    });
    assert.equal(q4.estimatedTotalInr, expected.pax4Xylo * 4);

    const q6 = calculateAndamanQuotation({
      itineraryId: it.id,
      hotelCategoryId: cat.categoryId,
      adultsCount: 6,
      travelDate: '2026-11-15',
    });
    assert.equal(q6.estimatedTotalInr, expected.pax6Xylo * 6);

    const qChild = calculateAndamanQuotation({
      itineraryId: it.id,
      hotelCategoryId: cat.categoryId,
      adultsCount: 2,
      childrenWithBedCount: 1,
      childrenNoBedCount: 1,
      infantsCount: 1,
      travelDate: '2027-02-10',
    });
    assert.equal(
      qChild.estimatedTotalInr,
      expected.pax2Sedan * 2 + expected.exChildWithBed + expected.exChildWithoutBed + expected.childBelow5
    );
    cellsChecked++;
  }
}
assert.equal(cellsChecked, 30);

// 3. Andaman Blackout, Validity & Max-7-Pax Restriction
const qBlackout = calculateAndamanQuotation({
  itineraryId: 'pkg-1',
  hotelCategoryId: 'DELUXE',
  adultsCount: 2,
  travelDate: '2026-12-20',
});
assert.equal(qBlackout.isBlackoutDate, true);
assert.equal(qBlackout.priceAvailable, false);

const qOutside = calculateAndamanQuotation({
  itineraryId: 'pkg-1',
  hotelCategoryId: 'DELUXE',
  adultsCount: 2,
  travelDate: '2027-04-15',
});
assert.equal(qOutside.isOutsideValidity, true);
assert.equal(qOutside.priceAvailable, false);

const qOver7 = calculateAndamanQuotation({
  itineraryId: 'pkg-5',
  hotelCategoryId: 'LUXURY',
  adultsCount: 8,
  travelDate: '2027-02-10',
});
assert.equal(qOver7.exceedsMaxPaxLimit, true);
assert.equal(qOver7.priceAvailable, false);

console.log('AYODHYA & ANDAMAN PRICING MATRIX VERIFICATION PASSED (4 Ayodhya tiers + 30 Andaman cells + restrictions)!');
