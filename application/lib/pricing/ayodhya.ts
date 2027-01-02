export const AYODHYA_PACKAGE_SLUG = 'ayodhya-varanasi-3n4d';
export const AYODHYA_TRIP_ID = '5204904';

export interface AyodhyaPricingTier {
  adultsCount: number;
  vehicleType: string;
  ratePerPersonInr: number;
  roomsNote: string;
}

export const AYODHYA_PRICING_TIERS: AyodhyaPricingTier[] = [
  { adultsCount: 2, vehicleType: 'AC Sedan Car', ratePerPersonInr: 23600, roomsNote: '1–2 AC Rooms (Twin Sharing)' },
  { adultsCount: 4, vehicleType: 'AC Innova Car', ratePerPersonInr: 21000, roomsNote: '2 AC Rooms (Twin Sharing)' },
  { adultsCount: 6, vehicleType: 'AC Innova Car', ratePerPersonInr: 19200, roomsNote: '3 AC Rooms (Twin Sharing)' },
  { adultsCount: 8, vehicleType: 'AC Tempo Traveller', ratePerPersonInr: 18600, roomsNote: '4 AC Rooms (Twin Sharing)' },
];

export const AYODHYA_HOTELS = [
  {
    nights: 'Night 1',
    sourceDateLabel: '28 Dec (Year Configurable)',
    city: 'Ayodhya',
    hotelName: 'Krinoscco.Ira by Orchid / Similar',
    category: '4 Star',
    mealPlan: 'MAP (Dinner + Breakfast)',
    roomType: 'AC Standard Room',
  },
  {
    nights: 'Nights 2 & 3',
    sourceDateLabel: '29–30 Dec (Year Configurable)',
    city: 'Varanasi',
    hotelName: 'Castillo / The Fern / Similar',
    category: '4 Star',
    mealPlan: 'MAP (Dinner + Breakfast)',
    roomType: 'AC Deluxe Room',
  },
];

export const AYODHYA_ITINERARY = [
  {
    day: 1,
    sourceLabel: 'Day 1 (Source: Mon, 28 Dec)',
    title: 'Ayodhya — Arrival & Local Sightseeing',
    city: 'Ayodhya',
    meals: 'Dinner',
    description:
      'Arrive in Ayodhya and check in to your 4-star hotel (Krinoscco.Ira by Orchid or similar). Proceed for local Ayodhya temple and Sarayu riverfront sightseeing as per schedule.',
    highlights: ['Shri Ram Janmbhoomi Mandir', 'Hanuman Garhi', 'Sarayu River Ghats'],
  },
  {
    day: 2,
    sourceLabel: 'Day 2 (Source: Tue, 29 Dec)',
    title: 'Ayodhya to Varanasi via Chhapaiya & Prayagraj',
    city: 'Chhapaiya • Prayagraj • Varanasi',
    meals: 'Breakfast & Dinner',
    description:
      'After breakfast, depart Ayodhya by private AC vehicle towards Varanasi via sacred Chhapaiya (birthplace of Bhagwan Swaminarayan) and Prayagraj (Triveni Sangam). Arrive in Varanasi and check in to your 4-star hotel.',
    highlights: ['Chhapaiya Temple', 'Prayagraj Triveni Sangam', 'Evening Varanasi Arrival'],
  },
  {
    day: 3,
    sourceLabel: 'Day 3 (Source: Wed, 30 Dec)',
    title: 'Varanasi — Local Sightseeing & Ganga Aarti',
    city: 'Varanasi',
    meals: 'Breakfast & Dinner',
    description:
      'Full day of Varanasi local sightseeing including Kashi Vishwanath Corridor, historic ghats, and evening Ganga Aarti at Dashashwamedh Ghat.',
    highlights: ['Kashi Vishwanath Temple', 'Dashashwamedh Ghat', 'Evening Ganga Aarti'],
  },
  {
    day: 4,
    sourceLabel: 'Day 4 (Source: Thu, 31 Dec)',
    title: 'Varanasi — Sightseeing & Departure',
    city: 'Varanasi',
    meals: 'Breakfast',
    description:
      'After breakfast, complete remaining local sightseeing in Varanasi followed by drop-off for your onward departure.',
    highlights: ['Morning Varanasi Darshan', 'Departure Transfer'],
  },
];

export const AYODHYA_INCLUSIONS = [
  '1 Night accommodation in Ayodhya (4 Star, Krinoscco.Ira by Orchid / Similar)',
  '2 Nights accommodation in Varanasi (4 Star, Castillo / The Fern / Similar)',
  'MAP Meal Plan (Daily Breakfast & Dinner as per hotel schedule)',
  'Private AC transportation as per passenger tier (Sedan / Innova / Tempo Traveller)',
  'Ayodhya local sightseeing, Chhapaiya & Prayagraj en-route transfers, and Varanasi sightseeing',
];

export const AYODHYA_EXCLUSIONS = [
  'Airfare, train fare, or travel insurance from your origin city',
  'Lunch, personal expenses, tips, laundry, and room service orders',
  'Monument/temple VIP darshan tickets, boating charges, and optional activities',
  'Any services or meals not explicitly mentioned in Inclusions',
];

export const AYODHYA_NOTES = [
  'Source reference Trip ID: 5204904 (3 Nights / 4 Days • Ayodhya 1N + Varanasi 2N).',
  'Published source rates apply strictly to 2, 4, 6, or 8 adult configurations in INR; other group sizes or child/extra-bed requests require a custom quotation.',
  'Source itinerary dates (28–31 Dec) do not specify a calendar year; select your preferred travel date for live availability confirmation.',
  'Source document accommodation column notes 2 AC rooms; twin-sharing room allocation is confirmed at quotation time based on final passenger count.',
];

export interface AyodhyaQuotationInput {
  adultsCount?: number;
  childrenCount?: number;
  childAges?: number[];
  travelDate?: string;
}

export interface AyodhyaQuotationResult {
  packageSlug: string;
  tripId: string;
  adultsCount: number;
  childrenCount: number;
  childAges: number[];
  currency: 'INR';
  bookingType: 'PERSONAL' | 'GROUP';
  priceAvailable: boolean;
  requiresManualConfirmation: boolean;
  matchedTier: AyodhyaPricingTier | null;
  vehicleType: string;
  pricePerPersonInr: number | null;
  estimatedTotalInr: number | null;
  travelDate: string | null;
  confirmationReason: string | null;
}

export function calculateAyodhyaQuotation(input: AyodhyaQuotationInput): AyodhyaQuotationResult {
  const adultsCount = Math.max(1, Math.min(40, Math.trunc(Number(input.adultsCount) || 2)));
  const childrenCount = Math.max(0, Math.min(20, Math.trunc(Number(input.childrenCount) || 0)));
  const childAges = Array.isArray(input.childAges) ? input.childAges : [];
  const bookingType: 'PERSONAL' | 'GROUP' = adultsCount + childrenCount >= 11 ? 'GROUP' : 'PERSONAL';

  const matchedTier = AYODHYA_PRICING_TIERS.find((t) => t.adultsCount === adultsCount) || null;
  const hasChildren = childrenCount > 0;

  if (!matchedTier || hasChildren) {
    const reason = !matchedTier
      ? `Source tariff covers 2, 4, 6, or 8 adults only (${adultsCount} adults requires a custom quotation).`
      : 'Child / extra-bed pricing is confirmed via custom quotation from our Uttar Pradesh desk.';
    return {
      packageSlug: AYODHYA_PACKAGE_SLUG,
      tripId: AYODHYA_TRIP_ID,
      adultsCount,
      childrenCount,
      childAges,
      currency: 'INR',
      bookingType,
      priceAvailable: false,
      requiresManualConfirmation: true,
      matchedTier: null,
      vehicleType:
        adultsCount <= 3 ? 'AC Sedan Car' : adultsCount <= 6 ? 'AC Innova Car' : 'AC Tempo Traveller',
      pricePerPersonInr: null,
      estimatedTotalInr: null,
      travelDate: input.travelDate || null,
      confirmationReason: reason,
    };
  }

  return {
    packageSlug: AYODHYA_PACKAGE_SLUG,
    tripId: AYODHYA_TRIP_ID,
    adultsCount,
    childrenCount,
    childAges,
    currency: 'INR',
    bookingType,
    priceAvailable: true,
    requiresManualConfirmation: false,
    matchedTier,
    vehicleType: matchedTier.vehicleType,
    pricePerPersonInr: matchedTier.ratePerPersonInr,
    estimatedTotalInr: matchedTier.ratePerPersonInr * adultsCount,
    travelDate: input.travelDate || null,
    confirmationReason: null,
  };
}
