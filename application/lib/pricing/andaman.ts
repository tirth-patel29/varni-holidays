export const ANDAMAN_PACKAGE_SLUG = 'andaman-winter-island-escape';
export const ANDAMAN_VALIDITY_START = '2026-10-01';
export const ANDAMAN_VALIDITY_END = '2027-03-31';
export const ANDAMAN_BLACKOUT_START = '2026-12-15';
export const ANDAMAN_BLACKOUT_END = '2027-01-10';
export const ANDAMAN_DEFAULT_MAX_PAX = 7;

export type AndamanItineraryId = 'pkg-1' | 'pkg-2' | 'pkg-3' | 'pkg-4' | 'pkg-5';

export type AndamanHotelCategoryId =
  | 'BUDGET'
  | 'STANDARD'
  | 'DELUXE'
  | 'SUPER_DELUXE'
  | 'PREMIUM'
  | 'LUXURY';

export interface AndamanItineraryVariation {
  id: AndamanItineraryId;
  code: string;
  title: string;
  durationNights: number;
  durationDays: number;
  durationLabel: string;
  nightsSplit: string;
  includesNeilIsland: boolean;
  portBlairNightsFirst: number;
  havelockNights: number;
  neilNights: number;
  portBlairNightsLast: number;
  days: Array<{
    day: number;
    title: string;
    location: string;
    meals: string;
    description: string;
  }>;
}

export interface AndamanCategoryHotels {
  categoryId: AndamanHotelCategoryId;
  categoryLabel: string;
  packageNumberLabel: string;
  portBlairHotel: string;
  havelockHotel: string;
  neilHotel: string;
}

export interface AndamanRateRow {
  pax2Sedan: number;
  pax4Xylo: number;
  pax6Xylo: number;
  exAdultWithBed: number;
  exChildWithBed: number;
  exChildWithoutBed: number;
  childBelow5: number;
  sourceFlag?: string;
}

export const ANDAMAN_HOTEL_CATEGORIES: AndamanCategoryHotels[] = [
  {
    categoryId: 'BUDGET',
    categoryLabel: 'Budget',
    packageNumberLabel: 'Package – 1',
    portBlairHotel: 'Hotel Runway Inn / Similar',
    havelockHotel: 'Heaven Garden / Similar',
    neilHotel: 'Save Green Resort / Similar',
  },
  {
    categoryId: 'STANDARD',
    categoryLabel: 'Standard',
    packageNumberLabel: 'Package – 2',
    portBlairHotel: 'AT Villa / Similar',
    havelockHotel: 'NK Eco Resort / Similar',
    neilHotel: 'Laxmi Continental Resort / Similar',
  },
  {
    categoryId: 'DELUXE',
    categoryLabel: 'Deluxe',
    packageNumberLabel: 'Package – 3',
    portBlairHotel: 'TGS Emerald or TSG Grand / Similar',
    havelockHotel: 'TSG Blue / Similar',
    neilHotel: 'TSG Aura / Similar',
  },
  {
    categoryId: 'SUPER_DELUXE',
    categoryLabel: 'Super Deluxe',
    packageNumberLabel: 'Package – 4',
    portBlairHotel: 'Peerless Resort / Similar',
    havelockHotel: 'Lemon Grass Resort / Similar',
    neilHotel: 'Reef Valley Resort / Similar',
  },
  {
    categoryId: 'PREMIUM',
    categoryLabel: 'Premium',
    packageNumberLabel: 'Package – 5',
    portBlairHotel: 'Heritage MNR / Similar',
    havelockHotel: 'Haywizz Havelock Resort / Similar',
    neilHotel: 'Coral Garden Resort / Similar',
  },
  {
    categoryId: 'LUXURY',
    categoryLabel: 'Luxury',
    packageNumberLabel: 'Package – 6',
    portBlairHotel: 'Mansha Palace / Similar',
    havelockHotel: 'Aquays Inn Beach Resort / Similar',
    neilHotel: 'Aquays Inn Beach Resort / Similar',
  },
];

export const ANDAMAN_ITINERARIES: AndamanItineraryVariation[] = [
  {
    id: 'pkg-1',
    code: 'Package 01',
    title: 'Port Blair & Havelock Express',
    durationNights: 4,
    durationDays: 5,
    durationLabel: '4 Nights / 5 Days',
    nightsSplit: '2N Port Blair + 1N Havelock + 1N Port Blair',
    includesNeilIsland: false,
    portBlairNightsFirst: 2,
    havelockNights: 1,
    neilNights: 0,
    portBlairNightsLast: 1,
    days: [
      {
        day: 1,
        title: 'Arrival at Port Blair • Cellular Jail & Sound & Light Show',
        location: 'Port Blair',
        meals: 'Dinner (MAPAI)',
        description:
          'Arrive at Port Blair airport and transfer to your hotel. Visit historic Cellular Jail and attend the evening Sound & Light Show (subject to weather & timing).',
      },
      {
        day: 2,
        title: 'Ross Island & North Bay Island Day Excursion',
        location: 'Port Blair • Ross Island • North Bay',
        meals: 'Breakfast & Dinner (MAPAI)',
        description:
          'Full-day sharing boat excursion to Ross Island (Netaji Subhash Chandra Bose Island) and North Bay Coral Island.',
      },
      {
        day: 3,
        title: 'Port Blair to Havelock Island • Radhanagar Beach',
        location: 'Havelock Island (Swaraj Dweep)',
        meals: 'Breakfast & Dinner (MAPAI)',
        description:
          'Board the private/sharing ferry (or Govt ferry fallback) to Havelock Island. Afternoon visit to world-famous Radhanagar Beach.',
      },
      {
        day: 4,
        title: 'Havelock Morning Leisure • Return Ferry to Port Blair',
        location: 'Havelock • Port Blair',
        meals: 'Breakfast & Dinner (MAPAI)',
        description:
          'Morning at leisure in Havelock (optional Elephant Beach speedboat at direct cost), followed by return ferry to Port Blair.',
      },
      {
        day: 5,
        title: 'Port Blair Airport Departure',
        location: 'Port Blair',
        meals: 'Breakfast (MAPAI)',
        description: 'Check out by 09:00 hrs and transfer to Port Blair Airport for your onward flight.',
      },
    ],
  },
  {
    id: 'pkg-2',
    code: 'Package 02',
    title: 'Port Blair, Havelock & Neil Island Loop',
    durationNights: 4,
    durationDays: 5,
    durationLabel: '4 Nights / 5 Days',
    nightsSplit: '1N Port Blair + 1N Havelock + 1N Neil Island + 1N Port Blair',
    includesNeilIsland: true,
    portBlairNightsFirst: 1,
    havelockNights: 1,
    neilNights: 1,
    portBlairNightsLast: 1,
    days: [
      {
        day: 1,
        title: 'Port Blair Arrival • Cellular Jail & Local Sightseeing',
        location: 'Port Blair',
        meals: 'Dinner (MAPAI)',
        description: 'Arrive at Port Blair airport, transfer to hotel, and visit Cellular Jail.',
      },
      {
        day: 2,
        title: 'Ferry to Havelock Island • Radhanagar Beach',
        location: 'Havelock Island',
        meals: 'Breakfast & Dinner (MAPAI)',
        description: 'Morning ferry to Havelock Island; afternoon sunset visit to Radhanagar Beach.',
      },
      {
        day: 3,
        title: 'Havelock to Neil Island • Bharatpur & Laxmanpur',
        location: 'Neil Island (Shaheed Dweep)',
        meals: 'Breakfast & Dinner (MAPAI)',
        description:
          'Transfer by ferry from Havelock to Neil Island (subject to weather/ferry schedule) and visit Bharatpur & Laxmanpur beaches.',
      },
      {
        day: 4,
        title: 'Neil Island to Port Blair • Ross & North Bay / City',
        location: 'Neil Island • Port Blair',
        meals: 'Breakfast & Dinner (MAPAI)',
        description: 'Return ferry to Port Blair and afternoon island/harbour sightseeing.',
      },
      {
        day: 5,
        title: 'Port Blair Departure',
        location: 'Port Blair',
        meals: 'Breakfast (MAPAI)',
        description: 'Morning check-out and transfer to Port Blair Airport.',
      },
    ],
  },
  {
    id: 'pkg-3',
    code: 'Package 03',
    title: 'Port Blair & 2N Havelock Explorer',
    durationNights: 5,
    durationDays: 6,
    durationLabel: '5 Nights / 6 Days',
    nightsSplit: '2N Port Blair + 2N Havelock + 1N Port Blair',
    includesNeilIsland: false,
    portBlairNightsFirst: 2,
    havelockNights: 2,
    neilNights: 0,
    portBlairNightsLast: 1,
    days: [
      {
        day: 1,
        title: 'Port Blair Arrival • Cellular Jail',
        location: 'Port Blair',
        meals: 'Dinner (MAPAI)',
        description: 'Arrive in Port Blair, hotel check-in, and Cellular Jail visit.',
      },
      {
        day: 2,
        title: 'Ross Island & North Bay Island Excursion',
        location: 'Port Blair • Ross Island • North Bay',
        meals: 'Breakfast & Dinner (MAPAI)',
        description: 'Full-day sharing boat excursion to Ross Island and North Bay Island.',
      },
      {
        day: 3,
        title: 'Port Blair to Havelock Island • Radhanagar Beach',
        location: 'Havelock Island',
        meals: 'Breakfast & Dinner (MAPAI)',
        description: 'Ferry transfer to Havelock Island and evening visit to Radhanagar Beach.',
      },
      {
        day: 4,
        title: 'Havelock Island • Kalapathar / Optional Elephant Beach',
        location: 'Havelock Island',
        meals: 'Breakfast & Dinner (MAPAI)',
        description:
          'Full day in Havelock: visit Kalapathar Beach or opt for Elephant Beach speedboat & water sports (direct cost).',
      },
      {
        day: 5,
        title: 'Havelock to Port Blair • Local Leisure',
        location: 'Havelock • Port Blair',
        meals: 'Breakfast & Dinner (MAPAI)',
        description: 'Return ferry to Port Blair and evening at leisure.',
      },
      {
        day: 6,
        title: 'Port Blair Departure',
        location: 'Port Blair',
        meals: 'Breakfast (MAPAI)',
        description: 'Check out by 09:00 hrs and airport drop.',
      },
    ],
  },
  {
    id: 'pkg-4',
    code: 'Package 04',
    title: 'Andaman Classic Trio (Havelock 2N + Neil 1N)',
    durationNights: 5,
    durationDays: 6,
    durationLabel: '5 Nights / 6 Days',
    nightsSplit: '1N Port Blair + 2N Havelock + 1N Neil Island + 1N Port Blair',
    includesNeilIsland: true,
    portBlairNightsFirst: 1,
    havelockNights: 2,
    neilNights: 1,
    portBlairNightsLast: 1,
    days: [
      {
        day: 1,
        title: 'Port Blair Arrival • Cellular Jail',
        location: 'Port Blair',
        meals: 'Dinner (MAPAI)',
        description: 'Arrive at Port Blair airport and visit Cellular Jail.',
      },
      {
        day: 2,
        title: 'Port Blair to Havelock Island • Radhanagar Beach',
        location: 'Havelock Island',
        meals: 'Breakfast & Dinner (MAPAI)',
        description: 'Morning ferry to Havelock Island and Radhanagar Beach visit.',
      },
      {
        day: 3,
        title: 'Havelock Island • Kalapathar / Optional Elephant Beach',
        location: 'Havelock Island',
        meals: 'Breakfast & Dinner (MAPAI)',
        description: 'Explore Havelock beaches and optional water activities at Elephant Beach.',
      },
      {
        day: 4,
        title: 'Havelock to Neil Island • Bharatpur & Natural Bridge',
        location: 'Neil Island',
        meals: 'Breakfast & Dinner (MAPAI)',
        description: 'Ferry to Neil Island and sightseeing at Bharatpur Beach, Natural Bridge, and Laxmanpur.',
      },
      {
        day: 5,
        title: 'Neil Island to Port Blair • Ross & North Bay / Harbour',
        location: 'Port Blair',
        meals: 'Breakfast & Dinner (MAPAI)',
        description: 'Return ferry to Port Blair and afternoon sightseeing.',
      },
      {
        day: 6,
        title: 'Port Blair Departure',
        location: 'Port Blair',
        meals: 'Breakfast (MAPAI)',
        description: 'Morning check-out and transfer to Port Blair Airport.',
      },
    ],
  },
  {
    id: 'pkg-5',
    code: 'Package 05',
    title: 'Grand Andaman Island Experience',
    durationNights: 6,
    durationDays: 7,
    durationLabel: '6 Nights / 7 Days',
    nightsSplit: '2N Port Blair + 2N Havelock + 1N Neil Island + 1N Port Blair',
    includesNeilIsland: true,
    portBlairNightsFirst: 2,
    havelockNights: 2,
    neilNights: 1,
    portBlairNightsLast: 1,
    days: [
      {
        day: 1,
        title: 'Port Blair Arrival • Cellular Jail & Light Show',
        location: 'Port Blair',
        meals: 'Dinner (MAPAI)',
        description: 'Arrive in Port Blair, check in, and visit Cellular Jail.',
      },
      {
        day: 2,
        title: 'Ross Island & North Bay Island Day Trip',
        location: 'Port Blair • Ross Island • North Bay',
        meals: 'Breakfast & Dinner (MAPAI)',
        description: 'Sharing boat excursion to Ross Island and North Bay Island.',
      },
      {
        day: 3,
        title: 'Port Blair to Havelock Island • Radhanagar Beach',
        location: 'Havelock Island',
        meals: 'Breakfast & Dinner (MAPAI)',
        description: 'Morning ferry to Havelock and afternoon at Radhanagar Beach.',
      },
      {
        day: 4,
        title: 'Havelock Island • Kalapathar & Optional Elephant Beach',
        location: 'Havelock Island',
        meals: 'Breakfast & Dinner (MAPAI)',
        description: 'Full day on Havelock Island with optional Elephant Beach speedboat excursion.',
      },
      {
        day: 5,
        title: 'Havelock to Neil Island • Bharatpur & Laxmanpur',
        location: 'Neil Island',
        meals: 'Breakfast & Dinner (MAPAI)',
        description: 'Ferry to Neil Island and sightseeing across Bharatpur, Natural Bridge, and Laxmanpur.',
      },
      {
        day: 6,
        title: 'Neil Island to Port Blair • Evening Shopping',
        location: 'Port Blair',
        meals: 'Breakfast & Dinner (MAPAI)',
        description: 'Return ferry to Port Blair and evening leisure at Aberdeen Bazaar.',
      },
      {
        day: 7,
        title: 'Port Blair Airport Departure',
        location: 'Port Blair',
        meals: 'Breakfast (MAPAI)',
        description: 'Check out by 09:00 hrs and airport drop.',
      },
    ],
  },
];

// Exact 5 x 6 Pricing Matrix from Travel-E (Andaman Winter Ready Packages) V6.docx
export const ANDAMAN_PRICING_MATRIX: Record<
  AndamanItineraryId,
  Record<AndamanHotelCategoryId, AndamanRateRow>
> = {
  'pkg-1': {
    BUDGET: { pax2Sedan: 20500, pax4Xylo: 18900, pax6Xylo: 18600, exAdultWithBed: 14600, exChildWithBed: 14600, exChildWithoutBed: 13400, childBelow5: 7500 },
    STANDARD: { pax2Sedan: 21700, pax4Xylo: 20200, pax6Xylo: 19800, exAdultWithBed: 14800, exChildWithBed: 14800, exChildWithoutBed: 13700, childBelow5: 7500 },
    DELUXE: { pax2Sedan: 24400, pax4Xylo: 22900, pax6Xylo: 22500, exAdultWithBed: 17900, exChildWithBed: 17900, exChildWithoutBed: 16600, childBelow5: 7500 },
    SUPER_DELUXE: { pax2Sedan: 24900, pax4Xylo: 23300, pax6Xylo: 22900, exAdultWithBed: 19300, exChildWithBed: 19300, exChildWithoutBed: 18200, childBelow5: 7500 },
    PREMIUM: { pax2Sedan: 27100, pax4Xylo: 25600, pax6Xylo: 25200, exAdultWithBed: 21000, exChildWithBed: 21000, exChildWithoutBed: 19400, childBelow5: 7500 },
    LUXURY: { pax2Sedan: 30900, pax4Xylo: 29400, pax6Xylo: 29000, exAdultWithBed: 21900, exChildWithBed: 21900, exChildWithoutBed: 19600, childBelow5: 7500 },
  },
  'pkg-2': {
    BUDGET: { pax2Sedan: 21000, pax4Xylo: 18900, pax6Xylo: 18600, exAdultWithBed: 14600, exChildWithBed: 14600, exChildWithoutBed: 13500, childBelow5: 7500 },
    STANDARD: {
      pax2Sedan: 22400,
      pax4Xylo: 20300,
      pax6Xylo: 17900,
      exAdultWithBed: 14800,
      exChildWithBed: 14800,
      exChildWithoutBed: 13700,
      childBelow5: 7500,
      sourceFlag: 'Source DOCX lists 6 Pax Standard at ₹17,900 (verify with ops before confirming)',
    },
    DELUXE: { pax2Sedan: 26900, pax4Xylo: 24900, pax6Xylo: 24600, exAdultWithBed: 17900, exChildWithBed: 17900, exChildWithoutBed: 16800, childBelow5: 7500 },
    SUPER_DELUXE: { pax2Sedan: 26300, pax4Xylo: 24200, pax6Xylo: 23900, exAdultWithBed: 15900, exChildWithBed: 15900, exChildWithoutBed: 14800, childBelow5: 7500 },
    PREMIUM: { pax2Sedan: 27400, pax4Xylo: 25200, pax6Xylo: 24900, exAdultWithBed: 19900, exChildWithBed: 19900, exChildWithoutBed: 18800, childBelow5: 7500 },
    LUXURY: { pax2Sedan: 31400, pax4Xylo: 29300, pax6Xylo: 28900, exAdultWithBed: 21800, exChildWithBed: 21800, exChildWithoutBed: 19400, childBelow5: 7500 },
  },
  'pkg-3': {
    BUDGET: { pax2Sedan: 24200, pax4Xylo: 22100, pax6Xylo: 21800, exAdultWithBed: 16300, exChildWithBed: 16300, exChildWithoutBed: 14600, childBelow5: 7700 },
    STANDARD: { pax2Sedan: 25800, pax4Xylo: 23600, pax6Xylo: 23300, exAdultWithBed: 16800, exChildWithBed: 16800, exChildWithoutBed: 15100, childBelow5: 7700 },
    DELUXE: { pax2Sedan: 30400, pax4Xylo: 28300, pax6Xylo: 28000, exAdultWithBed: 22600, exChildWithBed: 22600, exChildWithoutBed: 20900, childBelow5: 7700 },
    SUPER_DELUXE: { pax2Sedan: 29200, pax4Xylo: 26900, pax6Xylo: 26700, exAdultWithBed: 22700, exChildWithBed: 22700, exChildWithoutBed: 21100, childBelow5: 7700 },
    PREMIUM: { pax2Sedan: 32100, pax4Xylo: 29900, pax6Xylo: 29600, exAdultWithBed: 23900, exChildWithBed: 23900, exChildWithoutBed: 21600, childBelow5: 7700 },
    LUXURY: {
      pax2Sedan: 37300,
      pax4Xylo: 31200,
      pax6Xylo: 34900,
      exAdultWithBed: 25400,
      exChildWithBed: 25400,
      exChildWithoutBed: 23200,
      childBelow5: 7700,
      sourceFlag: 'Source DOCX lists 4 Pax Luxury at ₹31,200 (verify with ops before confirming)',
    },
  },
  'pkg-4': {
    BUDGET: { pax2Sedan: 25800, pax4Xylo: 23500, pax6Xylo: 23200, exAdultWithBed: 17300, exChildWithBed: 17300, exChildWithoutBed: 15600, childBelow5: 8600 },
    STANDARD: { pax2Sedan: 27600, pax4Xylo: 25300, pax6Xylo: 24900, exAdultWithBed: 17600, exChildWithBed: 17600, exChildWithoutBed: 15900, childBelow5: 8600 },
    DELUXE: { pax2Sedan: 33200, pax4Xylo: 30900, pax6Xylo: 30600, exAdultWithBed: 24700, exChildWithBed: 24700, exChildWithoutBed: 22500, childBelow5: 8600 },
    SUPER_DELUXE: { pax2Sedan: 30900, pax4Xylo: 28700, pax6Xylo: 28400, exAdultWithBed: 23300, exChildWithBed: 23300, exChildWithoutBed: 21000, childBelow5: 8600 },
    PREMIUM: { pax2Sedan: 33200, pax4Xylo: 30900, pax6Xylo: 30600, exAdultWithBed: 24400, exChildWithBed: 24400, exChildWithoutBed: 22600, childBelow5: 8600 },
    LUXURY: { pax2Sedan: 39200, pax4Xylo: 36900, pax6Xylo: 36600, exAdultWithBed: 27400, exChildWithBed: 27400, exChildWithoutBed: 24600, childBelow5: 8600 },
  },
  'pkg-5': {
    BUDGET: { pax2Sedan: 29700, pax4Xylo: 27400, pax6Xylo: 27100, exAdultWithBed: 20100, exChildWithBed: 20100, exChildWithoutBed: 18400, childBelow5: 9700 },
    STANDARD: { pax2Sedan: 31700, pax4Xylo: 29500, pax6Xylo: 29100, exAdultWithBed: 20400, exChildWithBed: 20400, exChildWithoutBed: 18800, childBelow5: 9700 },
    DELUXE: { pax2Sedan: 37900, pax4Xylo: 35600, pax6Xylo: 35200, exAdultWithBed: 25500, exChildWithBed: 25500, exChildWithoutBed: 23300, childBelow5: 9700 },
    SUPER_DELUXE: { pax2Sedan: 36200, pax4Xylo: 33900, pax6Xylo: 33600, exAdultWithBed: 27600, exChildWithBed: 27600, exChildWithoutBed: 25300, childBelow5: 9700 },
    PREMIUM: {
      pax2Sedan: 38900,
      pax4Xylo: 36600,
      pax6Xylo: 36600,
      exAdultWithBed: 28900,
      exChildWithBed: 28900,
      exChildWithoutBed: 26600,
      childBelow5: 9700,
      sourceFlag: 'Source DOCX lists 4 Pax and 6 Pax Premium both at ₹36,600',
    },
    LUXURY: { pax2Sedan: 45600, pax4Xylo: 43400, pax6Xylo: 43000, exAdultWithBed: 31900, exChildWithBed: 31900, exChildWithoutBed: 28300, childBelow5: 9700 },
  },
};

export const ANDAMAN_INCLUSIONS = [
  'Accommodation on twin-sharing basis in the MAPAI meal plan (Breakfast & Dinner)',
  'All transfers and sightseeing arrangements by AC Sedan / AC Xylo (or similar) on point-to-point basis as per itinerary',
  'Driver allowance, toll, parking fees, and applicable government taxes',
  'Port Blair–Havelock–Neil Island–Port Blair transfers by Private (Sharing) Ferry (Government ferry fallback if private ferry is unavailable due to limited seats)',
  'Day trip to Ross Island and North Bay Island by sharing boat',
];

export const ANDAMAN_EXCLUSIONS = [
  'Any services or meals not explicitly mentioned in the Inclusions section',
  'Personal expenses such as room service, special orders, laundry, tips, telephone, and beverages',
  'Entry tickets / entrance fees at sightseeing monuments & optional activities',
  'Airfare, train, bus, or cruise fare from/to your originating city',
  'Elephant Beach speedboat ticket, Undersea Walk (Sea Walking), game fishing, snorkelling, and water sports',
  'Extra excursions or emergency medical/hospitalization expenses',
];

export const ANDAMAN_NOTES = [
  'Validity: 1 October 2026 to 31 March 2027. Blackout period: 15 December 2026 to 10 January 2027 (rates not valid during blackout dates).',
  'Source booking restriction: Rates are not valid for more than 7 persons in one booking (8+ passengers require custom group confirmation).',
  'Hotel check-in 12:00 hrs & check-out 09:00 hrs in Andaman & Nicobar. Extra mattress system is followed instead of extra cot beds.',
  'Ferry & Weather: Private/sharing ferry schedules and Neil Island transfers are subject to weather and availability; Govt ferry or alternative sightseeing applies in adverse weather.',
  'Permits: Foreign nationals and PIO/OCI cardholders must register on arrival at Port Blair Airport (valid Indian visa / RAP for 30 days).',
  'Connectivity & Amenities: Primary mobile networks in Andaman are BSNL, Airtel, and Vodafone. Many Havelock resorts serve meals in the main restaurant without room service/intercom.',
  'Payment Terms: 50% advance booking amount before cut-off date and balance prior to arrival.',
];

export interface AndamanQuotationInput {
  itineraryId?: string;
  hotelCategoryId?: string;
  adultsCount?: number;
  childrenWithBedCount?: number;
  childrenNoBedCount?: number;
  infantsCount?: number;
  childAges?: number[];
  travelDate?: string;
  maxPaxLimit?: number;
}

export interface AndamanQuotationResult {
  packageSlug: string;
  itinerary: AndamanItineraryVariation;
  hotelCategory: AndamanCategoryHotels;
  rateRow: AndamanRateRow;
  adultsCount: number;
  childrenCount: number;
  infantsCount: number;
  totalPax: number;
  roomsCount: number;
  vehicleLabel: string;
  currency: 'INR';
  bookingType: 'PERSONAL' | 'GROUP';
  priceAvailable: boolean;
  requiresManualConfirmation: boolean;
  exceedsMaxPaxLimit: boolean;
  isBlackoutDate: boolean;
  isOutsideValidity: boolean;
  baseAdultTierRateInr: number | null;
  adultsTotalInr: number;
  childrenTotalInr: number;
  estimatedTotalInr: number | null;
  effectivePerPersonInr: number | null;
  travelDate: string | null;
  confirmationReasons: string[];
}

export function isAndamanBlackoutDate(isoDate?: string | null): boolean {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return false;
  return isoDate >= ANDAMAN_BLACKOUT_START && isoDate <= ANDAMAN_BLACKOUT_END;
}

export function isAndamanOutsideValidity(isoDate?: string | null): boolean {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return false;
  return isoDate < ANDAMAN_VALIDITY_START || isoDate > ANDAMAN_VALIDITY_END;
}

export function calculateAndamanQuotation(
  input: AndamanQuotationInput,
  matrixOverride?: Partial<Record<AndamanItineraryId, Partial<Record<AndamanHotelCategoryId, AndamanRateRow>>>>
): AndamanQuotationResult {
  const itinerary =
    ANDAMAN_ITINERARIES.find((i) => i.id === input.itineraryId) || ANDAMAN_ITINERARIES[0];
  const hotelCategory =
    ANDAMAN_HOTEL_CATEGORIES.find((c) => c.categoryId === input.hotelCategoryId) ||
    ANDAMAN_HOTEL_CATEGORIES[2]; // Default Deluxe

  const rateRow =
    matrixOverride?.[itinerary.id]?.[hotelCategory.categoryId] ||
    ANDAMAN_PRICING_MATRIX[itinerary.id][hotelCategory.categoryId];

  const adultsCount = Math.max(1, Math.min(40, Math.trunc(Number(input.adultsCount) || 2)));
  const cwb = Math.max(0, Math.min(10, Math.trunc(Number(input.childrenWithBedCount) || 0)));
  const cnb = Math.max(0, Math.min(10, Math.trunc(Number(input.childrenNoBedCount) || 0)));
  const infantsCount = Math.max(0, Math.min(10, Math.trunc(Number(input.infantsCount) || 0)));
  const childrenCount = cwb + cnb;
  const totalPax = adultsCount + childrenCount + infantsCount;
  const maxPaxLimit = Math.max(1, Number(input.maxPaxLimit) || ANDAMAN_DEFAULT_MAX_PAX);

  const exceedsMaxPaxLimit = totalPax > maxPaxLimit;
  const isBlackoutDate = isAndamanBlackoutDate(input.travelDate);
  const isOutsideValidity = isAndamanOutsideValidity(input.travelDate);
  const bookingType: 'PERSONAL' | 'GROUP' = totalPax > maxPaxLimit ? 'GROUP' : 'PERSONAL';

  const confirmationReasons: string[] = [];
  if (rateRow.sourceFlag) confirmationReasons.push(rateRow.sourceFlag);
  if (exceedsMaxPaxLimit) {
    confirmationReasons.push(
      `Source rates are valid for up to ${maxPaxLimit} persons per booking (${totalPax} selected — custom group quotation required).`
    );
  }
  if (isBlackoutDate) {
    confirmationReasons.push(
      `Selected date (${input.travelDate}) falls in the blackout period (${ANDAMAN_BLACKOUT_START} to ${ANDAMAN_BLACKOUT_END}).`
    );
  }
  if (isOutsideValidity) {
    confirmationReasons.push(
      `Selected date (${input.travelDate}) is outside source validity (${ANDAMAN_VALIDITY_START} to ${ANDAMAN_VALIDITY_END}).`
    );
  }
  if (adultsCount === 1) {
    confirmationReasons.push('Solo traveller (1 adult) requires custom single-occupancy confirmation.');
  }

  let roomsCount = 1;
  let vehicleLabel = 'AC Sedan';
  let baseAdultTierRateInr: number | null = null;
  let adultsTotalInr = 0;

  if (adultsCount >= 2 && !exceedsMaxPaxLimit) {
    if (adultsCount === 2 || adultsCount === 3) {
      roomsCount = 1;
      vehicleLabel = 'AC Sedan';
      baseAdultTierRateInr = rateRow.pax2Sedan;
      adultsTotalInr = 2 * rateRow.pax2Sedan + (adultsCount === 3 ? rateRow.exAdultWithBed : 0);
    } else if (adultsCount === 4 || adultsCount === 5) {
      roomsCount = 2;
      vehicleLabel = 'AC Xylo / Similar';
      baseAdultTierRateInr = rateRow.pax4Xylo;
      adultsTotalInr = 4 * rateRow.pax4Xylo + (adultsCount === 5 ? rateRow.exAdultWithBed : 0);
    } else {
      roomsCount = 3;
      vehicleLabel = 'AC Xylo / Similar';
      baseAdultTierRateInr = rateRow.pax6Xylo;
      adultsTotalInr = 6 * rateRow.pax6Xylo + (adultsCount - 6) * rateRow.exAdultWithBed;
    }
  } else {
    roomsCount = Math.max(1, Math.ceil(adultsCount / 2));
    vehicleLabel = adultsCount >= 4 ? 'AC Xylo / Similar' : 'AC Sedan';
  }

  const childrenTotalInr =
    cwb * rateRow.exChildWithBed +
    cnb * rateRow.exChildWithoutBed +
    infantsCount * rateRow.childBelow5;

  const priceAvailable =
    adultsCount >= 2 && !exceedsMaxPaxLimit && !isBlackoutDate && !isOutsideValidity;

  const estimatedTotalInr = priceAvailable ? adultsTotalInr + childrenTotalInr : null;
  const effectivePerPersonInr =
    estimatedTotalInr !== null && adultsCount > 0 ? Math.round(adultsTotalInr / adultsCount) : null;

  return {
    packageSlug: ANDAMAN_PACKAGE_SLUG,
    itinerary,
    hotelCategory,
    rateRow,
    adultsCount,
    childrenCount,
    infantsCount,
    totalPax,
    roomsCount,
    vehicleLabel,
    currency: 'INR',
    bookingType,
    priceAvailable,
    requiresManualConfirmation: !priceAvailable || Boolean(rateRow.sourceFlag),
    exceedsMaxPaxLimit,
    isBlackoutDate,
    isOutsideValidity,
    baseAdultTierRateInr,
    adultsTotalInr,
    childrenTotalInr,
    estimatedTotalInr,
    effectivePerPersonInr,
    travelDate: input.travelDate || null,
    confirmationReasons,
  };
}
