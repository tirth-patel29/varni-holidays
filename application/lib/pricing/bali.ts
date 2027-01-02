// Authoritative Bali Air-Inclusive Series — Package Matrix
// Source: docs/VarniHolidays_Bali_Package_Matrix.docx
// Ex-Ahmedabad (AMD → Bali → AMD) | January – March 2027 Departures

import {
  deriveBookingType,
  deriveCurrencyForCategory,
  normalizeCustomerCategory,
  type BookingType,
  type CustomerCategory,
  type PackageCurrency,
} from '@/lib/packages/classification';

export type FloatingBreakfastStatus =
  | 'INCLUDED'
  | 'NOT_INCLUDED'
  | 'NOT_LISTED'
  | 'CONFIRM_WITH_OPS';

export type BaliRoomType = 'DELUXE_ROOM' | 'PRIVATE_POOL_VILLA';
export type BaliSecondLocation = 'Jimbaran' | 'Ubud';

export interface BaliHotelStay {
  location: 'Kuta' | 'Jimbaran' | 'Ubud';
  nights: number;
  hotelName: string;
  roomCategory: string;
  roomType: BaliRoomType;
  imageUrl?: string;
}

export interface BaliHotelOption {
  id: string;
  packageId: string;
  optionCode: string;
  optionNumber: 1 | 2 | 3;
  name: string;
  pricePerPersonInr: number;
  kutaStay: BaliHotelStay;
  secondStay: BaliHotelStay;
  secondLocation: BaliSecondLocation;
  hasPrivatePoolVilla: boolean;
  floatingBreakfastStatus: FloatingBreakfastStatus;
  floatingBreakfastLabel: string;
}

export interface BaliItineraryDay {
  dayNumber: number;
  title: string;
  description: string;
  stayLocation: string;
  meals: string;
  highlights: string[];
}

export interface BaliItinerary {
  packageId: string;
  durationNights: 6 | 7;
  durationDays: 7 | 8;
  days: BaliItineraryDay[];
}

export interface BaliInclusion {
  standardInclusions: string[];
  packageHighlights: string[];
  importantNotes: string[];
}

export interface BaliDepartureDateOption {
  isoDate: string;
  displayLabel: string;
}

export interface BaliDeparture {
  id: string;
  packageNumber: 1 | 2 | 3 | 4 | 5;
  title: string;
  monthYear: string;
  departureDatesDisplay: string;
  departureDates: BaliDepartureDateOption[];
  durationNights: 6 | 7;
  durationDays: 7 | 8;
  durationLabel: '6 Nights / 7 Days' | '7 Nights / 8 Days';
  durationCode: '6N/7D' | '7N/8D';
  sector: 'AMD → Bali → AMD';
  departureCity: 'Ahmedabad (AMD)';
  airline: string;
  airlineCode: 'VJ' | 'SQ';
  isB2BOnly: boolean;
  b2bLabel?: string;
  startingPriceInr: number;
  inclusions: BaliInclusion;
  itinerary: BaliItinerary;
  hotelOptions: BaliHotelOption[];
}

export type BaliOccupancyType =
  | 'FOUR_SHARING'
  | 'TRIPLE_SHARING'
  | 'DOUBLE_SHARING'
  | 'SINGLE_OCCUPANCY';

export interface BaliMonthCard {
  monthKey: '2027-01' | '2027-02' | '2027-03';
  monthYear: 'January 2027' | 'February 2027' | 'March 2027';
  shortLabel: string;
  tagline: string;
  imageUrl: string;
  imageAlt: string;
  departureDatesCount: number;
  startingPriceInr: number;
  departures: Array<{
    packageId: string;
    packageNumber: number;
    isoDate: string;
    displayLabel: string;
    durationCode: '6N/7D' | '7N/8D';
    durationLabel: '6 Nights / 7 Days' | '7 Nights / 8 Days';
    airline: string;
    sector: 'AMD → Bali → AMD';
    hotelOptionsCount: number;
    startingPriceInr: number;
  }>;
}

export type BaliTripStyle = 'SOLO_PERSONAL' | 'PRIVATE_PERSONAL' | 'GROUP';
export type BaliDepartureMode = 'FIXED_GROUP' | 'PRIVATE_FLEXIBLE';

export interface BaliQuotationInput {
  packageId?: string;
  hotelOptionId?: string;
  departureDate?: string;
  departureMode?: BaliDepartureMode;
  customerCategory?: CustomerCategory | string;
  adultsCount?: number;
  childrenCount?: number;
  infantsCount?: number;
  childAges?: number[];
  infantAges?: number[];
  roomsCount?: number;
  occupancyType?: BaliOccupancyType;
  allowB2B?: boolean;
  usdToInrRate?: number | null;
}

export interface BaliQuotation {
  packageSlug: 'bali-air-inclusive-group-tour';
  packageId: string;
  hotelOptionId: string;
  departure: BaliDeparture;
  hotelOption: BaliHotelOption;
  selectedDepartureDate: string;
  selectedDepartureDateDisplay: string;
  customerCategory: CustomerCategory;
  currency: PackageCurrency;
  bookingType: BookingType;
  baliTripStyle: BaliTripStyle;
  departureMode: BaliDepartureMode;
  isSolo: boolean;
  hasUnconfirmedSoloSupplement: boolean;
  priceAvailable: boolean;
  hasUnpublishedCategoryPricing: boolean;
  adultsCount: number;
  childrenCount: number;
  infantsCount: number;
  childAges: number[];
  infantAges: number[];
  roomsCount: number;
  occupancyType: BaliOccupancyType;
  pricePerPersonInr: number;
  adultEstimatedTotalInr: number;
  estimatedTotalInr: number;
  pricePerPersonUsd: number | null;
  adultEstimatedTotalUsd: number | null;
  estimatedTotalUsd: number | null;
  isUsdConversion: boolean;
  appliedExchangeRate: number | null;
  hasChildrenRequiringQuote: boolean;
  hasInfantsRequiringQuote: boolean;
  pricingDisclaimer: string;
  summaryNotes: string[];
}

export const BALI_PACKAGE_SLUG = 'bali-air-inclusive-group-tour' as const;
export const DEFAULT_BALI_PACKAGE_ID = 'bali-pkg-4';
export const DEFAULT_BALI_OPTION_ID = 'bali-pkg4-opt1';

const STANDARD_INCLUSIONS_6N = [
  '6 Nights accommodation as per selected hotel option (or similar)',
  'Return airfare Ex-Ahmedabad (AMD → Bali → AMD, non-refundable)',
  'Private airport & inter-hotel transfers and tours',
  'Entrance fees as per itinerary',
  'Garland welcome on arrival',
  'Daily mineral water on tours',
];

const STANDARD_INCLUSIONS_7N = [
  '7 Nights accommodation as per selected hotel option (or similar)',
  'Return airfare Ex-Ahmedabad (AMD → Bali → AMD, non-refundable)',
  'Private airport & inter-hotel transfers and tours',
  'Entrance fees as per itinerary',
  'Garland welcome on arrival',
  'Daily mineral water on tours',
];

export const BALI_GLOBAL_NOTES: string[] = [
  'All hotel stays include "or similar" qualification, subject to availability at the time of booking.',
  'Return airfare across all 5 packages is strictly non-refundable.',
  'Complimentary floating breakfast is specifically applicable at Private Pool Villa stays; for Option 1 in Packages 4 & 5 (Deluxe Room stays without a villa), confirm eligibility with operations before quoting.',
  'West Nusa Penida tour lunch (Packages 2, 3 & 5) excludes applicable taxes as stated on the respective flyers.',
];

export const BALI_DEPARTURES: BaliDeparture[] = [
  {
    id: 'bali-pkg-1',
    packageNumber: 1,
    title: 'Package 1 — Jan 2027 (6N/7D)',
    monthYear: 'January 2027',
    departureDatesDisplay: '11th, 16th & 24th Jan 2027',
    departureDates: [
      { isoDate: '2027-01-11', displayLabel: '11 Jan 2027' },
      { isoDate: '2027-01-16', displayLabel: '16 Jan 2027' },
      { isoDate: '2027-01-24', displayLabel: '24 Jan 2027' },
    ],
    durationNights: 6,
    durationDays: 7,
    durationLabel: '6 Nights / 7 Days',
    durationCode: '6N/7D',
    sector: 'AMD → Bali → AMD',
    departureCity: 'Ahmedabad (AMD)',
    airline: 'Vietjet Airline (VJ)',
    airlineCode: 'VJ',
    isB2BOnly: false,
    startingPriceInr: 75599,
    inclusions: {
      standardInclusions: STANDARD_INCLUSIONS_6N,
      packageHighlights: [
        '1 Complimentary floating breakfast at villa',
        'The Wheel Bali (1 Spin)',
        'The Love Beach',
        'Stay at Private Pool Villa',
      ],
      importantNotes: [
        'All hotel stays are "or similar" subject to availability at the time of booking.',
        'Return airfare is non-refundable.',
      ],
    },
    itinerary: {
      packageId: 'bali-pkg-1',
      durationNights: 6,
      durationDays: 7,
      days: [
        {
          dayNumber: 1,
          title: 'Arrival in Bali — Garland Welcome & Private Transfer',
          description:
            'Arrive at Bali airport from Ahmedabad. Receive a traditional garland welcome and private transfer to your Kuta hotel for check-in.',
          stayLocation: 'Kuta',
          meals: 'As per flight schedule',
          highlights: ['Garland welcome', 'Private airport transfer'],
        },
        {
          dayNumber: 2,
          title: 'Water Sports, The Wheel Bali & Uluwatu Temple (PVT)',
          description:
            'Full-day Water Sports including Jet Ski and Banana Boat, The Wheel Bali (1 Spin), and private tour to Uluwatu Temple.',
          stayLocation: 'Kuta',
          meals: 'Breakfast',
          highlights: ['Jet Ski & Banana Boat', 'The Wheel Bali (1 Spin)', 'Uluwatu Temple'],
        },
        {
          dayNumber: 3,
          title: 'Free Day for Leisure',
          description:
            'Enjoy a full day at leisure in Kuta to explore nearby beaches, shopping streets, or optional activities.',
          stayLocation: 'Kuta',
          meals: 'Breakfast',
          highlights: ['Free day at leisure'],
        },
        {
          dayNumber: 4,
          title: 'Ulun Danu Temple, Tanah Lot Sunset & The Love Beach (PVT)',
          description:
            'Full-day private tour covering Ulun Danu Temple, Tanah Lot sunset tour, and The Love Beach.',
          stayLocation: 'Kuta',
          meals: 'Breakfast',
          highlights: ['Ulun Danu Temple', 'Tanah Lot Sunset', 'The Love Beach'],
        },
        {
          dayNumber: 5,
          title: 'Ubud Tour & Inter-Hotel Transfer to Villa (PVT)',
          description:
            'Check out from Kuta; enjoy the Ubud Tour (Coffee Plantation, My Swing, Art Market) followed by private check-in at your Jimbaran or Ubud Private Pool Villa.',
          stayLocation: 'Jimbaran / Ubud',
          meals: 'Breakfast',
          highlights: ['Coffee Plantation', 'My Swing', 'Ubud Art Market', 'Villa Check-in'],
        },
        {
          dayNumber: 6,
          title: 'Free Day for Leisure at Private Pool Villa',
          description:
            'Relax at your Private Pool Villa and enjoy 1 complimentary floating breakfast at the villa.',
          stayLocation: 'Jimbaran / Ubud',
          meals: 'Breakfast + 1 Complimentary Floating Breakfast',
          highlights: ['Complimentary Floating Breakfast', 'Private Pool Villa leisure'],
        },
        {
          dayNumber: 7,
          title: 'Departure Transfer from Bali (PVT)',
          description:
            'Check out from your villa and take a private transfer to Bali airport for your return flight to Ahmedabad.',
          stayLocation: 'Departure',
          meals: 'Breakfast',
          highlights: ['Private airport transfer'],
        },
      ],
    },
    hotelOptions: [
      {
        id: 'bali-pkg1-opt1',
        packageId: 'bali-pkg-1',
        optionCode: 'PKG1-OPT1',
        optionNumber: 1,
        name: 'Option 1 — Golden Tulip Kuta + Royal Tulip Jimbaran Pool Villa',
        pricePerPersonInr: 75599,
        kutaStay: {
          location: 'Kuta',
          nights: 4,
          hotelName: 'Golden Tulip or similar',
          roomCategory: 'Deluxe Room',
          roomType: 'DELUXE_ROOM',
        },
        secondStay: {
          location: 'Jimbaran',
          nights: 2,
          hotelName: 'Royal Tulip Jimbaran or similar',
          roomCategory: '1 BR Private Pool Villa',
          roomType: 'PRIVATE_POOL_VILLA',
        },
        secondLocation: 'Jimbaran',
        hasPrivatePoolVilla: true,
        floatingBreakfastStatus: 'INCLUDED',
        floatingBreakfastLabel: '1 Complimentary floating breakfast at villa',
      },
      {
        id: 'bali-pkg1-opt2',
        packageId: 'bali-pkg-1',
        optionCode: 'PKG1-OPT2',
        optionNumber: 2,
        name: 'Option 2 — Anathera Kuta + Kampung Villa Ubud Pool Villa',
        pricePerPersonInr: 78300,
        kutaStay: {
          location: 'Kuta',
          nights: 4,
          hotelName: 'Anathera Kuta or similar',
          roomCategory: 'Deluxe Room, No Balcony',
          roomType: 'DELUXE_ROOM',
        },
        secondStay: {
          location: 'Ubud',
          nights: 2,
          hotelName: 'Kampung Villa Ubud or similar',
          roomCategory: '1 BR Private Pool Villa',
          roomType: 'PRIVATE_POOL_VILLA',
        },
        secondLocation: 'Ubud',
        hasPrivatePoolVilla: true,
        floatingBreakfastStatus: 'INCLUDED',
        floatingBreakfastLabel: '1 Complimentary floating breakfast at villa',
      },
    ],
  },

  {
    id: 'bali-pkg-2',
    packageNumber: 2,
    title: 'Package 2 — Feb 2027 (7N/8D) [B2B ONLY]',
    monthYear: 'February 2027',
    departureDatesDisplay: '3rd & 8th Feb 2027',
    departureDates: [
      { isoDate: '2027-02-03', displayLabel: '3 Feb 2027' },
      { isoDate: '2027-02-08', displayLabel: '8 Feb 2027' },
    ],
    durationNights: 7,
    durationDays: 8,
    durationLabel: '7 Nights / 8 Days',
    durationCode: '7N/8D',
    sector: 'AMD → Bali → AMD',
    departureCity: 'Ahmedabad (AMD)',
    airline: 'Vietjet (VJ)',
    airlineCode: 'VJ',
    isB2BOnly: true,
    b2bLabel: 'B2B ONLY',
    startingPriceInr: 78300,
    inclusions: {
      standardInclusions: STANDARD_INCLUSIONS_7N,
      packageHighlights: [
        '1 Complimentary floating breakfast during villa stay (Options 2 & 3 only)',
        'The Wheel Bali (1 Spin)',
        'West Nusa Penida Tour with local snack lunch (taxes excluded)',
      ],
      importantNotes: [
        'Marked B2B Only — this departure is handled as a B2B trade quotation request.',
        'Floating breakfast is included in Options 2 & 3 only (not included in Option 1).',
        'West Nusa Penida tour local snack lunch excludes applicable taxes.',
        'All hotel stays are "or similar" subject to availability; return airfare is non-refundable.',
      ],
    },
    itinerary: {
      packageId: 'bali-pkg-2',
      durationNights: 7,
      durationDays: 8,
      days: [
        {
          dayNumber: 1,
          title: 'Arrival in Bali — Garland Welcome & Private Transfer',
          description:
            'Arrive at Bali airport from Ahmedabad. Receive garland welcome and private hotel transfer to Kuta.',
          stayLocation: 'Kuta',
          meals: 'As per flight schedule',
          highlights: ['Garland welcome', 'Private airport transfer'],
        },
        {
          dayNumber: 2,
          title: 'Water Sports, The Wheel Bali & Uluwatu Tour (PVT)',
          description:
            'Full-day Water Sports (Jet Ski, Banana Boat), The Wheel Bali (1 Spin), and private Uluwatu Tour.',
          stayLocation: 'Kuta',
          meals: 'Breakfast',
          highlights: ['Jet Ski & Banana Boat', 'The Wheel Bali (1 Spin)', 'Uluwatu Tour'],
        },
        {
          dayNumber: 3,
          title: 'Free Day for Leisure',
          description: 'Full day free for leisure in Kuta.',
          stayLocation: 'Kuta',
          meals: 'Breakfast',
          highlights: ['Free day at leisure'],
        },
        {
          dayNumber: 4,
          title: 'Full-Day West Nusa Penida Tour',
          description:
            'Full-day West Nusa Penida island excursion with local snack lunch (applicable taxes excluded).',
          stayLocation: 'Kuta',
          meals: 'Breakfast + Local snack lunch (taxes excluded)',
          highlights: ['West Nusa Penida Tour', 'Local snack lunch'],
        },
        {
          dayNumber: 5,
          title: 'Full-Day Ubud Tour & Inter-Hotel Transfer (PVT)',
          description:
            'Full-day Ubud Tour (Coffee Plantation, My Swing, Art Market) and private inter-hotel transfer to Jimbaran or Ubud.',
          stayLocation: 'Jimbaran / Ubud',
          meals: 'Breakfast',
          highlights: ['Coffee Plantation', 'My Swing', 'Ubud Art Market', 'Inter-hotel transfer'],
        },
        {
          dayNumber: 6,
          title: 'Ulun Danu Temple & Tanah Lot Sunset Tour (PVT)',
          description:
            'Full-day private tour to Ulun Danu Temple and Tanah Lot sunset viewpoint.',
          stayLocation: 'Jimbaran / Ubud',
          meals: 'Breakfast',
          highlights: ['Ulun Danu Temple', 'Tanah Lot Sunset'],
        },
        {
          dayNumber: 7,
          title: 'Free Day for Leisure',
          description:
            'Relax at your Jimbaran resort or Ubud/Jimbaran villa. Complimentary floating breakfast applies on Options 2 & 3.',
          stayLocation: 'Jimbaran / Ubud',
          meals: 'Breakfast (Floating Breakfast on Options 2 & 3)',
          highlights: ['Free day at leisure'],
        },
        {
          dayNumber: 8,
          title: 'Departure Transfer from Bali (PVT)',
          description:
            'Check out and take your private departure transfer to Bali airport for your return flight to Ahmedabad.',
          stayLocation: 'Departure',
          meals: 'Breakfast',
          highlights: ['Private airport transfer'],
        },
      ],
    },
    hotelOptions: [
      {
        id: 'bali-pkg2-opt1',
        packageId: 'bali-pkg-2',
        optionCode: 'PKG2-OPT1',
        optionNumber: 1,
        name: 'Option 1 — Golden Tulip Kuta + Royal Tulip Jimbaran Deluxe',
        pricePerPersonInr: 78300,
        kutaStay: {
          location: 'Kuta',
          nights: 4,
          hotelName: 'Golden Tulip or similar',
          roomCategory: 'Deluxe Room',
          roomType: 'DELUXE_ROOM',
        },
        secondStay: {
          location: 'Jimbaran',
          nights: 3,
          hotelName: 'Royal Tulip Jimbaran or similar',
          roomCategory: 'Deluxe Room',
          roomType: 'DELUXE_ROOM',
        },
        secondLocation: 'Jimbaran',
        hasPrivatePoolVilla: false,
        floatingBreakfastStatus: 'NOT_INCLUDED',
        floatingBreakfastLabel: 'Floating breakfast not included',
      },
      {
        id: 'bali-pkg2-opt2',
        packageId: 'bali-pkg-2',
        optionCode: 'PKG2-OPT2',
        optionNumber: 2,
        name: 'Option 2 — Golden Tulip Kuta + Royal Tulip Jimbaran Pool Villa',
        pricePerPersonInr: 81000,
        kutaStay: {
          location: 'Kuta',
          nights: 4,
          hotelName: 'Golden Tulip or similar',
          roomCategory: 'Deluxe Room',
          roomType: 'DELUXE_ROOM',
        },
        secondStay: {
          location: 'Jimbaran',
          nights: 3,
          hotelName: 'Royal Tulip Jimbaran or similar',
          roomCategory: '1 BR Private Pool Villa',
          roomType: 'PRIVATE_POOL_VILLA',
        },
        secondLocation: 'Jimbaran',
        hasPrivatePoolVilla: true,
        floatingBreakfastStatus: 'INCLUDED',
        floatingBreakfastLabel: '1 Complimentary floating breakfast during villa stay',
      },
      {
        id: 'bali-pkg2-opt3',
        packageId: 'bali-pkg-2',
        optionCode: 'PKG2-OPT3',
        optionNumber: 3,
        name: 'Option 3 — Anathera Kuta + Kampung Villa Ubud Pool Villa',
        pricePerPersonInr: 84780,
        kutaStay: {
          location: 'Kuta',
          nights: 4,
          hotelName: 'Anathera Kuta or similar',
          roomCategory: 'Deluxe Room, No Balcony',
          roomType: 'DELUXE_ROOM',
        },
        secondStay: {
          location: 'Ubud',
          nights: 3,
          hotelName: 'Kampung Villa Ubud or similar',
          roomCategory: '1 BR Private Pool Villa',
          roomType: 'PRIVATE_POOL_VILLA',
        },
        secondLocation: 'Ubud',
        hasPrivatePoolVilla: true,
        floatingBreakfastStatus: 'INCLUDED',
        floatingBreakfastLabel: '1 Complimentary floating breakfast during villa stay',
      },
    ],
  },

  {
    id: 'bali-pkg-3',
    packageNumber: 3,
    title: 'Package 3 — Feb 2027 Singapore Airlines (6N/7D)',
    monthYear: 'February 2027',
    departureDatesDisplay: '24th Feb 2027',
    departureDates: [{ isoDate: '2027-02-24', displayLabel: '24 Feb 2027' }],
    durationNights: 6,
    durationDays: 7,
    durationLabel: '6 Nights / 7 Days',
    durationCode: '6N/7D',
    sector: 'AMD → Bali → AMD',
    departureCity: 'Ahmedabad (AMD)',
    airline: 'Singapore Airlines (SQ)',
    airlineCode: 'SQ',
    isB2BOnly: false,
    startingPriceInr: 78300,
    inclusions: {
      standardInclusions: STANDARD_INCLUSIONS_6N,
      packageHighlights: [
        'Singapore Airlines (SQ) return airfare Ex-Ahmedabad',
        'Full-day West Nusa Penida tour with local set-menu lunch (taxes excluded)',
        'Private Pool Villa stay in Ubud or Jimbaran',
      ],
      importantNotes: [
        'Floating breakfast and The Wheel Bali are not listed for this departure.',
        'West Nusa Penida local set-menu lunch excludes applicable taxes.',
        'All hotel stays are "or similar" subject to availability; return airfare is non-refundable.',
      ],
    },
    itinerary: {
      packageId: 'bali-pkg-3',
      durationNights: 6,
      durationDays: 7,
      days: [
        {
          dayNumber: 1,
          title: 'Arrival in Bali — Garland Welcome & Private Transfer',
          description:
            'Arrive in Bali via Singapore Airlines from Ahmedabad. Receive garland welcome and private transfer to your Kuta hotel.',
          stayLocation: 'Kuta',
          meals: 'As per flight schedule',
          highlights: ['Singapore Airlines (SQ)', 'Garland welcome', 'Private transfer'],
        },
        {
          dayNumber: 2,
          title: 'Water Sports & Uluwatu Temple',
          description:
            'Full-day Water Sports (Jet Ski, Banana Boat) and scenic Uluwatu Temple tour.',
          stayLocation: 'Kuta',
          meals: 'Breakfast',
          highlights: ['Jet Ski & Banana Boat', 'Uluwatu Temple'],
        },
        {
          dayNumber: 3,
          title: 'Free Day for Leisure',
          description: 'Enjoy a relaxed day at leisure in Kuta.',
          stayLocation: 'Kuta',
          meals: 'Breakfast',
          highlights: ['Free day at leisure'],
        },
        {
          dayNumber: 4,
          title: 'Full-Day West Nusa Penida Tour with Set-Menu Lunch',
          description:
            'Full-day West Nusa Penida tour with local set-menu lunch (applicable taxes excluded).',
          stayLocation: 'Kuta',
          meals: 'Breakfast + Local set-menu lunch (taxes excluded)',
          highlights: ['West Nusa Penida Tour', 'Local set-menu lunch'],
        },
        {
          dayNumber: 5,
          title: 'Full-Day Ubud Tour & Private Inter-Hotel Transfer',
          description:
            'Full-day Ubud Tour (Coffee Plantation, My Swing, Art Market) and private inter-hotel transfer to your Ubud or Jimbaran villa.',
          stayLocation: 'Ubud / Jimbaran',
          meals: 'Breakfast',
          highlights: ['Coffee Plantation', 'My Swing', 'Ubud Art Market', 'Inter-hotel transfer'],
        },
        {
          dayNumber: 6,
          title: 'Free Day for Leisure',
          description: 'Relax and enjoy your Private Pool Villa in Ubud or Jimbaran at leisure.',
          stayLocation: 'Ubud / Jimbaran',
          meals: 'Breakfast',
          highlights: ['Pool Villa leisure'],
        },
        {
          dayNumber: 7,
          title: 'Private Departure Transfer from Bali',
          description:
            'Check out and take your private departure transfer to Bali airport for your return Singapore Airlines flight to Ahmedabad.',
          stayLocation: 'Departure',
          meals: 'Breakfast',
          highlights: ['Private airport transfer'],
        },
      ],
    },
    hotelOptions: [
      {
        id: 'bali-pkg3-opt1',
        packageId: 'bali-pkg-3',
        optionCode: 'PKG3-OPT1',
        optionNumber: 1,
        name: 'Option 1 — Anathera Resort Kuta + Samakhya / Temuku Villas Ubud',
        pricePerPersonInr: 78300,
        kutaStay: {
          location: 'Kuta',
          nights: 4,
          hotelName: 'Anathera Resort Kuta or similar',
          roomCategory: 'Deluxe Room, Non-Balcony',
          roomType: 'DELUXE_ROOM',
        },
        secondStay: {
          location: 'Ubud',
          nights: 2,
          hotelName: 'Samakhya Villa / Temuku Villas Ubud or similar',
          roomCategory: '1-BR Pool Villa',
          roomType: 'PRIVATE_POOL_VILLA',
        },
        secondLocation: 'Ubud',
        hasPrivatePoolVilla: true,
        floatingBreakfastStatus: 'NOT_LISTED',
        floatingBreakfastLabel: 'Floating breakfast not listed',
      },
      {
        id: 'bali-pkg3-opt2',
        packageId: 'bali-pkg-3',
        optionCode: 'PKG3-OPT2',
        optionNumber: 2,
        name: 'Option 2 — Golden Tulip Kuta + Royal Tulip Jimbaran Pool Villa',
        pricePerPersonInr: 82620,
        kutaStay: {
          location: 'Kuta',
          nights: 4,
          hotelName: 'Golden Tulip or similar',
          roomCategory: 'Deluxe Room',
          roomType: 'DELUXE_ROOM',
        },
        secondStay: {
          location: 'Jimbaran',
          nights: 2,
          hotelName: 'Royal Tulip or similar',
          roomCategory: '1-BR Pool Villa',
          roomType: 'PRIVATE_POOL_VILLA',
        },
        secondLocation: 'Jimbaran',
        hasPrivatePoolVilla: true,
        floatingBreakfastStatus: 'NOT_LISTED',
        floatingBreakfastLabel: 'Floating breakfast not listed',
      },
    ],
  },

  {
    id: 'bali-pkg-4',
    packageNumber: 4,
    title: 'Package 4 — Mar 2027 Value Series (6N/7D)',
    monthYear: 'March 2027',
    departureDatesDisplay: '17th March 2027',
    departureDates: [{ isoDate: '2027-03-17', displayLabel: '17 Mar 2027' }],
    durationNights: 6,
    durationDays: 7,
    durationLabel: '6 Nights / 7 Days',
    durationCode: '6N/7D',
    sector: 'AMD → Bali → AMD',
    departureCity: 'Ahmedabad (AMD)',
    airline: 'VietJet Air (VJ)',
    airlineCode: 'VJ',
    isB2BOnly: false,
    startingPriceInr: 59999,
    inclusions: {
      standardInclusions: STANDARD_INCLUSIONS_6N,
      packageHighlights: [
        '1 Complimentary floating breakfast at the villa (Options 2 & 3; confirm Option 1 with operations)',
        'The Wheel Bali (1 Spin)',
        'The Love Beach',
      ],
      importantNotes: [
        'For Option 1 (Deluxe Room stays without a villa), floating breakfast eligibility must be confirmed with operations before quoting.',
        'All hotel stays are "or similar" subject to availability; return airfare is non-refundable.',
      ],
    },
    itinerary: {
      packageId: 'bali-pkg-4',
      durationNights: 6,
      durationDays: 7,
      days: [
        {
          dayNumber: 1,
          title: 'Arrival in Bali — Garland Welcome & Hotel Transfer',
          description:
            'Arrive in Bali from Ahmedabad; receive a garland welcome and private hotel transfer to Kuta.',
          stayLocation: 'Kuta',
          meals: 'As per flight schedule',
          highlights: ['Garland welcome', 'Private hotel transfer'],
        },
        {
          dayNumber: 2,
          title: 'Water Sports, The Wheel Bali & Uluwatu Temple',
          description:
            'Enjoy Water Sports (Jet Ski, Banana Boat), The Wheel Bali (1 Spin), and Uluwatu Temple visit.',
          stayLocation: 'Kuta',
          meals: 'Breakfast',
          highlights: ['Jet Ski & Banana Boat', 'The Wheel Bali (1 Spin)', 'Uluwatu Temple'],
        },
        {
          dayNumber: 3,
          title: 'Free Day for Leisure',
          description: 'Enjoy a free day for leisure in Kuta.',
          stayLocation: 'Kuta',
          meals: 'Breakfast',
          highlights: ['Free day at leisure'],
        },
        {
          dayNumber: 4,
          title: 'Ulun Danu Temple, Tanah Lot Sunset & The Love Beach',
          description:
            'Full-day tour of Ulun Danu Temple, Tanah Lot sunset viewpoint, and The Love Beach.',
          stayLocation: 'Kuta',
          meals: 'Breakfast',
          highlights: ['Ulun Danu Temple', 'Tanah Lot Sunset', 'The Love Beach'],
        },
        {
          dayNumber: 5,
          title: 'Ubud Tour & Second Hotel / Villa Check-In',
          description:
            'Ubud Tour (Coffee Plantation, My Swing, Art Market), followed by check-in at your Jimbaran or Ubud property.',
          stayLocation: 'Jimbaran / Ubud',
          meals: 'Breakfast',
          highlights: ['Coffee Plantation', 'My Swing', 'Ubud Art Market', 'Hotel/Villa Check-in'],
        },
        {
          dayNumber: 6,
          title: 'Free Day for Leisure',
          description:
            'Enjoy a free leisure day at your Jimbaran resort or Ubud/Jimbaran villa. Complimentary floating breakfast is included on Villa options (Options 2 & 3).',
          stayLocation: 'Jimbaran / Ubud',
          meals: 'Breakfast (Floating Breakfast on Options 2 & 3)',
          highlights: ['Leisure day', 'Floating breakfast on Villa options'],
        },
        {
          dayNumber: 7,
          title: 'Departure Transfer from Bali',
          description:
            'Check out and take your private departure transfer to Bali airport for your return flight to Ahmedabad.',
          stayLocation: 'Departure',
          meals: 'Breakfast',
          highlights: ['Private airport transfer'],
        },
      ],
    },
    hotelOptions: [
      {
        id: 'bali-pkg4-opt1',
        packageId: 'bali-pkg-4',
        optionCode: 'PKG4-OPT1',
        optionNumber: 1,
        name: 'Option 1 — Golden Tulip Kuta + Royal Tulip Jimbaran Deluxe',
        pricePerPersonInr: 59999,
        kutaStay: {
          location: 'Kuta',
          nights: 4,
          hotelName: 'Golden Tulip or similar',
          roomCategory: 'Deluxe Room',
          roomType: 'DELUXE_ROOM',
        },
        secondStay: {
          location: 'Jimbaran',
          nights: 2,
          hotelName: 'Royal Tulip Jimbaran or similar',
          roomCategory: 'Deluxe Room',
          roomType: 'DELUXE_ROOM',
        },
        secondLocation: 'Jimbaran',
        hasPrivatePoolVilla: false,
        floatingBreakfastStatus: 'CONFIRM_WITH_OPS',
        floatingBreakfastLabel: 'Confirm floating breakfast eligibility with operations',
      },
      {
        id: 'bali-pkg4-opt2',
        packageId: 'bali-pkg-4',
        optionCode: 'PKG4-OPT2',
        optionNumber: 2,
        name: 'Option 2 — Golden Tulip Kuta + Royal Tulip Jimbaran Pool Villa',
        pricePerPersonInr: 64799,
        kutaStay: {
          location: 'Kuta',
          nights: 4,
          hotelName: 'Golden Tulip or similar',
          roomCategory: 'Deluxe Room',
          roomType: 'DELUXE_ROOM',
        },
        secondStay: {
          location: 'Jimbaran',
          nights: 2,
          hotelName: 'Royal Tulip Jimbaran or similar',
          roomCategory: '1 BR Private Pool Villa',
          roomType: 'PRIVATE_POOL_VILLA',
        },
        secondLocation: 'Jimbaran',
        hasPrivatePoolVilla: true,
        floatingBreakfastStatus: 'INCLUDED',
        floatingBreakfastLabel: '1 Complimentary floating breakfast at the villa',
      },
      {
        id: 'bali-pkg4-opt3',
        packageId: 'bali-pkg-4',
        optionCode: 'PKG4-OPT3',
        optionNumber: 3,
        name: 'Option 3 — Anathera Kuta + Kampung Villa Ubud Pool Villa',
        pricePerPersonInr: 67500,
        kutaStay: {
          location: 'Kuta',
          nights: 4,
          hotelName: 'Anathera Kuta or similar',
          roomCategory: 'Deluxe, No Balcony',
          roomType: 'DELUXE_ROOM',
        },
        secondStay: {
          location: 'Ubud',
          nights: 2,
          hotelName: 'Kampung Villa Ubud or similar',
          roomCategory: '1 BR Private Pool Villa',
          roomType: 'PRIVATE_POOL_VILLA',
        },
        secondLocation: 'Ubud',
        hasPrivatePoolVilla: true,
        floatingBreakfastStatus: 'INCLUDED',
        floatingBreakfastLabel: '1 Complimentary floating breakfast at the villa',
      },
    ],
  },

  {
    id: 'bali-pkg-5',
    packageNumber: 5,
    title: 'Package 5 — Mar 2027 Extended Series (7N/8D)',
    monthYear: 'March 2027',
    departureDatesDisplay: '22nd & 24th March 2027',
    departureDates: [
      { isoDate: '2027-03-22', displayLabel: '22 Mar 2027' },
      { isoDate: '2027-03-24', displayLabel: '24 Mar 2027' },
    ],
    durationNights: 7,
    durationDays: 8,
    durationLabel: '7 Nights / 8 Days',
    durationCode: '7N/8D',
    sector: 'AMD → Bali → AMD',
    departureCity: 'Ahmedabad (AMD)',
    airline: 'VietJet Air (VJ)',
    airlineCode: 'VJ',
    isB2BOnly: false,
    startingPriceInr: 70799,
    inclusions: {
      standardInclusions: STANDARD_INCLUSIONS_7N,
      packageHighlights: [
        '1 Complimentary floating breakfast at the villa (Options 2 & 3; confirm Option 1 with operations)',
        'The Wheel Bali (1 Spin)',
        'West Nusa Penida Tour with local snack lunch (taxes excluded)',
      ],
      importantNotes: [
        'For Option 1 (Deluxe Room stays without a villa), floating breakfast eligibility must be confirmed with operations before quoting.',
        'West Nusa Penida tour local snack lunch excludes applicable taxes.',
        'All hotel stays are "or similar" subject to availability; return airfare is non-refundable.',
      ],
    },
    itinerary: {
      packageId: 'bali-pkg-5',
      durationNights: 7,
      durationDays: 8,
      days: [
        {
          dayNumber: 1,
          title: 'Arrival in Bali — Garland Welcome & Hotel Transfer',
          description:
            'Arrive in Bali from Ahmedabad; receive garland welcome and private hotel transfer to Kuta.',
          stayLocation: 'Kuta',
          meals: 'As per flight schedule',
          highlights: ['Garland welcome', 'Private hotel transfer'],
        },
        {
          dayNumber: 2,
          title: 'Water Sports, The Wheel Bali & Uluwatu Temple',
          description:
            'Water Sports (Jet Ski, Banana Boat), The Wheel Bali (1 Spin), and Uluwatu Temple tour.',
          stayLocation: 'Kuta',
          meals: 'Breakfast',
          highlights: ['Jet Ski & Banana Boat', 'The Wheel Bali (1 Spin)', 'Uluwatu Temple'],
        },
        {
          dayNumber: 3,
          title: 'Free Day for Leisure',
          description: 'Full day free for leisure in Kuta.',
          stayLocation: 'Kuta',
          meals: 'Breakfast',
          highlights: ['Free day at leisure'],
        },
        {
          dayNumber: 4,
          title: 'Full-Day West Nusa Penida Tour',
          description:
            'Full-day West Nusa Penida tour with local snack lunch (applicable taxes excluded).',
          stayLocation: 'Kuta',
          meals: 'Breakfast + Local snack lunch (taxes excluded)',
          highlights: ['West Nusa Penida Tour', 'Local snack lunch'],
        },
        {
          dayNumber: 5,
          title: 'Ubud Tour & Second Hotel Check-In',
          description:
            'Ubud Tour (Coffee Plantation, My Swing, Art Market), then check in at your Jimbaran or Ubud property.',
          stayLocation: 'Jimbaran / Ubud',
          meals: 'Breakfast',
          highlights: ['Coffee Plantation', 'My Swing', 'Ubud Art Market', 'Hotel/Villa Check-in'],
        },
        {
          dayNumber: 6,
          title: 'Ulun Danu Temple & Tanah Lot Sunset',
          description: 'Full-day Ulun Danu Temple and Tanah Lot sunset tour.',
          stayLocation: 'Jimbaran / Ubud',
          meals: 'Breakfast',
          highlights: ['Ulun Danu Temple', 'Tanah Lot Sunset'],
        },
        {
          dayNumber: 7,
          title: 'Free Day for Leisure',
          description:
            'Relax at your resort or villa. Complimentary floating breakfast is included on Villa options (Options 2 & 3).',
          stayLocation: 'Jimbaran / Ubud',
          meals: 'Breakfast (Floating Breakfast on Options 2 & 3)',
          highlights: ['Leisure day', 'Floating breakfast on Villa options'],
        },
        {
          dayNumber: 8,
          title: 'Departure Transfer from Bali',
          description:
            'Check out and take your private departure transfer to Bali airport for your return flight to Ahmedabad.',
          stayLocation: 'Departure',
          meals: 'Breakfast',
          highlights: ['Private airport transfer'],
        },
      ],
    },
    hotelOptions: [
      {
        id: 'bali-pkg5-opt1',
        packageId: 'bali-pkg-5',
        optionCode: 'PKG5-OPT1',
        optionNumber: 1,
        name: 'Option 1 — Golden Tulip Kuta + Royal Tulip Jimbaran Deluxe',
        pricePerPersonInr: 70799,
        kutaStay: {
          location: 'Kuta',
          nights: 4,
          hotelName: 'Golden Tulip or similar',
          roomCategory: 'Deluxe Room',
          roomType: 'DELUXE_ROOM',
        },
        secondStay: {
          location: 'Jimbaran',
          nights: 3,
          hotelName: 'Royal Tulip Jimbaran or similar',
          roomCategory: 'Deluxe Room',
          roomType: 'DELUXE_ROOM',
        },
        secondLocation: 'Jimbaran',
        hasPrivatePoolVilla: false,
        floatingBreakfastStatus: 'CONFIRM_WITH_OPS',
        floatingBreakfastLabel: 'Confirm floating breakfast eligibility with operations',
      },
      {
        id: 'bali-pkg5-opt2',
        packageId: 'bali-pkg-5',
        optionCode: 'PKG5-OPT2',
        optionNumber: 2,
        name: 'Option 2 — Golden Tulip Kuta + Royal Tulip Jimbaran Pool Villa',
        pricePerPersonInr: 72900,
        kutaStay: {
          location: 'Kuta',
          nights: 4,
          hotelName: 'Golden Tulip or similar',
          roomCategory: 'Deluxe Room',
          roomType: 'DELUXE_ROOM',
        },
        secondStay: {
          location: 'Jimbaran',
          nights: 3,
          hotelName: 'Royal Tulip Jimbaran or similar',
          roomCategory: '1 BR Private Pool Villa',
          roomType: 'PRIVATE_POOL_VILLA',
        },
        secondLocation: 'Jimbaran',
        hasPrivatePoolVilla: true,
        floatingBreakfastStatus: 'INCLUDED',
        floatingBreakfastLabel: '1 Complimentary floating breakfast at the villa',
      },
      {
        id: 'bali-pkg5-opt3',
        packageId: 'bali-pkg-5',
        optionCode: 'PKG5-OPT3',
        optionNumber: 3,
        name: 'Option 3 — Anathera Kuta + Kampung Villa Ubud Pool Villa',
        pricePerPersonInr: 75599,
        kutaStay: {
          location: 'Kuta',
          nights: 4,
          hotelName: 'Anathera Kuta or similar',
          roomCategory: 'Deluxe, No Balcony',
          roomType: 'DELUXE_ROOM',
        },
        secondStay: {
          location: 'Ubud',
          nights: 3,
          hotelName: 'Kampung Villa Ubud or similar',
          roomCategory: '1 BR Private Pool Villa',
          roomType: 'PRIVATE_POOL_VILLA',
        },
        secondLocation: 'Ubud',
        hasPrivatePoolVilla: true,
        floatingBreakfastStatus: 'INCLUDED',
        floatingBreakfastLabel: '1 Complimentary floating breakfast at the villa',
      },
    ],
  },
];

export function getBaliHotelStayImage(stay: BaliHotelStay): {
  src: string;
  alt: string;
} {
  if (stay.imageUrl) return { src: stay.imageUrl, alt: `${stay.hotelName} (${stay.roomCategory})` };
  const name = stay.hotelName.toLowerCase();
  if (name.includes('golden tulip')) {
    return {
      src: '/images/packages/bali/hotels/golden-tulip-kuta.jpg',
      alt: 'Golden Tulip Jineng Resort Bali, Kuta',
    };
  }
  if (name.includes('anathera')) {
    return {
      src: '/images/packages/bali/hotels/anathera-kuta.jpg',
      alt: 'Anathera Resort Kuta Deluxe Room',
    };
  }
  if (name.includes('royal tulip')) {
    return stay.roomType === 'PRIVATE_POOL_VILLA'
      ? {
          src: '/images/packages/bali/hotels/royal-tulip-villa.jpg',
          alt: 'Royal Tulip Springhill Resort Jimbaran — 1 BR Private Pool Villa',
        }
      : {
          src: '/images/packages/bali/hotels/royal-tulip-deluxe.jpg',
          alt: 'Royal Tulip Springhill Resort Jimbaran — Deluxe Room',
        };
  }
  if (name.includes('kampung')) {
    return {
      src: '/images/packages/bali/hotels/kampung-villa-ubud.jpg',
      alt: 'The Kampung Ubud Villa — 1 BR Private Pool Villa',
    };
  }
  return {
    src: '/images/packages/bali/hotels/temuku-villas-ubud.jpg',
    alt: 'Temuku Villas / Samakhya Villa Ubud — 1 BR Pool Villa',
  };
}

export const BALI_PUBLIC_DEPARTURES: BaliDeparture[] = BALI_DEPARTURES.filter(
  (d) => !d.isB2BOnly
);

const MONTH_META: Array<{
  monthKey: '2027-01' | '2027-02' | '2027-03';
  monthYear: 'January 2027' | 'February 2027' | 'March 2027';
  shortLabel: string;
  tagline: string;
  imageUrl: string;
  imageAlt: string;
}> = [
  {
    monthKey: '2027-01',
    monthYear: 'January 2027',
    shortLabel: 'Jan 2027',
    tagline: 'Ubud Rice Terraces & Private Pool Villas',
    imageUrl: '/images/packages/bali/bali-tegalalang-ubud.jpg',
    imageAlt: 'Tegalalang Rice Terraces in Ubud, Bali',
  },
  {
    monthKey: '2027-02',
    monthYear: 'February 2027',
    shortLabel: 'Feb 2027',
    tagline: 'Singapore Airlines & West Nusa Penida',
    imageUrl: '/images/packages/bali/bali-nusa-penida.jpg',
    imageAlt: 'Kelingking Beach at Nusa Penida, Bali',
  },
  {
    monthKey: '2027-03',
    monthYear: 'March 2027',
    shortLabel: 'Mar 2027',
    tagline: 'Best-Value 6N/7D & Extended 7N/8D Series',
    imageUrl: '/images/packages/bali/bali-tanah-lot.jpg',
    imageAlt: 'Tanah Lot sea temple at sunset in Bali',
  },
];

export const BALI_MONTH_CARDS: BaliMonthCard[] = MONTH_META.map((meta) => {
  const flatDepartures = BALI_PUBLIC_DEPARTURES.flatMap((pkg) =>
    pkg.departureDates
      .filter((dt) => dt.isoDate.startsWith(meta.monthKey))
      .map((dt) => ({
        packageId: pkg.id,
        packageNumber: pkg.packageNumber,
        isoDate: dt.isoDate,
        displayLabel: dt.displayLabel,
        durationCode: pkg.durationCode,
        durationLabel: pkg.durationLabel,
        airline: pkg.airline,
        sector: pkg.sector,
        hotelOptionsCount: pkg.hotelOptions.length,
        startingPriceInr: pkg.startingPriceInr,
      }))
  );
  const startingPriceInr =
    flatDepartures.length > 0
      ? Math.min(...flatDepartures.map((d) => d.startingPriceInr))
      : 0;
  return {
    ...meta,
    departureDatesCount: flatDepartures.length,
    startingPriceInr,
    departures: flatDepartures,
  };
});

export function formatBaliInr(amount: number): string {
  return `₹${Math.round(amount).toLocaleString('en-IN')}`;
}

export function formatBaliUsd(amount: number): string {
  return `$${Math.round(amount).toLocaleString('en-US')} USD`;
}

export function getBaliDepartureById(packageId?: string, allowB2B = false): BaliDeparture {
  const pool = allowB2B ? BALI_DEPARTURES : BALI_PUBLIC_DEPARTURES;
  return (
    pool.find((d) => d.id === packageId) ||
    pool.find((d) => d.id === DEFAULT_BALI_PACKAGE_ID) ||
    pool[0]
  );
}

export function getBaliHotelOptionById(
  packageId?: string,
  hotelOptionId?: string,
  allowB2B = false
): { departure: BaliDeparture; hotelOption: BaliHotelOption } {
  const departure = getBaliDepartureById(packageId, allowB2B);
  const hotelOption =
    departure.hotelOptions.find((o) => o.id === hotelOptionId) ||
    departure.hotelOptions[0];
  return { departure, hotelOption };
}

export function findBaliSelectionByOptionId(
  hotelOptionId?: string,
  allowB2B = false
): { departure: BaliDeparture; hotelOption: BaliHotelOption } | null {
  if (!hotelOptionId) return null;
  const pool = allowB2B ? BALI_DEPARTURES : BALI_PUBLIC_DEPARTURES;
  for (const dep of pool) {
    const match = dep.hotelOptions.find((o) => o.id === hotelOptionId);
    if (match) return { departure: dep, hotelOption: match };
  }
  return null;
}

export function calculateBaliQuotation(input: BaliQuotationInput): BaliQuotation {
  const allowB2B = Boolean(input.allowB2B);
  const byOption = findBaliSelectionByOptionId(input.hotelOptionId, allowB2B);
  const { departure, hotelOption } =
    byOption && (!input.packageId || byOption.departure.id === input.packageId)
      ? byOption
      : getBaliHotelOptionById(input.packageId, input.hotelOptionId, allowB2B);

  const customerCategory: CustomerCategory =
    normalizeCustomerCategory(input.customerCategory) || 'INDIAN_RESIDENT';
  const currency = deriveCurrencyForCategory(customerCategory);

  const adultsCount = Math.max(1, Math.min(40, Math.floor(input.adultsCount ?? 2)));
  const bookingType: BookingType = deriveBookingType(adultsCount);
  const isSolo = adultsCount === 1;
  const baliTripStyle: BaliTripStyle =
    bookingType === 'GROUP' ? 'GROUP' : isSolo ? 'SOLO_PERSONAL' : 'PRIVATE_PERSONAL';
  const departureMode: BaliDepartureMode =
    bookingType === 'GROUP'
      ? 'FIXED_GROUP'
      : input.departureMode === 'PRIVATE_FLEXIBLE'
      ? 'PRIVATE_FLEXIBLE'
      : 'FIXED_GROUP';
  const childrenCount = Math.max(0, Math.min(10, Math.floor(input.childrenCount ?? 0)));
  const infantsCount = Math.max(0, Math.min(5, Math.floor(input.infantsCount ?? 0)));
  const childAges = (input.childAges || [])
    .slice(0, childrenCount)
    .map((a) => Math.max(2, Math.min(11, Math.floor(a))));
  const infantAges = (input.infantAges || [])
    .slice(0, infantsCount)
    .map((a) => Math.max(0, Math.min(1, Math.floor(a))));
  const roomsCount = Math.max(
    1,
    Math.min(20, Math.floor(input.roomsCount ?? (isSolo ? 1 : Math.ceil(adultsCount / 2))))
  );
  const occupancyType: BaliOccupancyType = isSolo
    ? 'SINGLE_OCCUPANCY'
    : input.occupancyType || 'DOUBLE_SHARING';

  const matchedDate =
    departure.departureDates.find((d) => d.isoDate === input.departureDate) ||
    departure.departureDates[0];
  const isCustomFlexibleDate =
    departureMode === 'PRIVATE_FLEXIBLE' &&
    Boolean(input.departureDate && /^\d{4}-\d{2}-\d{2}$/.test(input.departureDate));

  const validUsdRate =
    typeof input.usdToInrRate === 'number' && Number.isFinite(input.usdToInrRate) && input.usdToInrRate > 0
      ? input.usdToInrRate
      : null;

  const isUsdConversion = customerCategory === 'NRI' && validUsdRate !== null;
  const hasUnpublishedCategoryPricing = customerCategory === 'NRI' && !isUsdConversion;
  const priceAvailable = !hasUnpublishedCategoryPricing;

  const pricePerPersonInr = hotelOption.pricePerPersonInr;
  const adultEstimatedTotalInr = pricePerPersonInr * adultsCount;
  const estimatedTotalInr = adultEstimatedTotalInr;

  const pricePerPersonUsd = isUsdConversion
    ? Math.round(pricePerPersonInr / validUsdRate + Number.EPSILON)
    : null;
  const adultEstimatedTotalUsd =
    pricePerPersonUsd !== null ? pricePerPersonUsd * adultsCount : null;
  const estimatedTotalUsd = adultEstimatedTotalUsd;

  const hasChildrenRequiringQuote = childrenCount > 0;
  const hasInfantsRequiringQuote = infantsCount > 0;
  const hasUnconfirmedSoloSupplement = isSolo;

  const summaryNotes: string[] = [];
  if (isUsdConversion && validUsdRate) {
    summaryNotes.push(
      `USD estimate converted from INR tariff using live rate ₹${validUsdRate}/USD (subject to final confirmation).`
    );
  } else if (hasUnpublishedCategoryPricing) {
    summaryNotes.push(
      'NRI (USD) pricing is temporarily unavailable. Submit your enquiry for a confirmed USD quotation.'
    );
  }
  if (hasUnconfirmedSoloSupplement) {
    summaryNotes.push(
      'Solo traveller (1 adult, 1 room): listed twin-sharing rate is shown as base reference; single-room supplement requires confirmation from operations.'
    );
  }
  if (departureMode === 'PRIVATE_FLEXIBLE') {
    summaryNotes.push(
      'Private / Personal Bali Trip: flexible travel dates & private transfers will be confirmed by our Bali specialist.'
    );
  }
  if (departure.isB2BOnly) {
    summaryNotes.push('B2B Only Departure — rates & allocation confirmed for trade partners.');
  }
  if (hasChildrenRequiringQuote) {
    summaryNotes.push(
      `${childrenCount} ${childrenCount === 1 ? 'child' : 'children'} (2–11 yrs) selected — child pricing requires a confirmed quotation from our operations desk.`
    );
  }
  if (hasInfantsRequiringQuote) {
    summaryNotes.push(
      `${infantsCount} ${infantsCount === 1 ? 'infant' : 'infants'} (below 2 yrs) selected — infant airline & tax charges require a confirmed quotation.`
    );
  }
  if (hotelOption.floatingBreakfastStatus === 'CONFIRM_WITH_OPS') {
    summaryNotes.push(
      'Floating breakfast eligibility for Deluxe Room stays must be confirmed with operations.'
    );
  }

  return {
    packageSlug: BALI_PACKAGE_SLUG,
    packageId: departure.id,
    hotelOptionId: hotelOption.id,
    departure,
    hotelOption,
    selectedDepartureDate: isCustomFlexibleDate ? input.departureDate! : matchedDate.isoDate,
    selectedDepartureDateDisplay: isCustomFlexibleDate
      ? `${input.departureDate} (Flexible Private Date)`
      : matchedDate.displayLabel,
    customerCategory,
    currency,
    bookingType,
    baliTripStyle,
    departureMode,
    isSolo,
    hasUnconfirmedSoloSupplement,
    priceAvailable,
    hasUnpublishedCategoryPricing,
    adultsCount,
    childrenCount,
    infantsCount,
    childAges,
    infantAges,
    roomsCount,
    occupancyType,
    pricePerPersonInr,
    adultEstimatedTotalInr,
    estimatedTotalInr,
    pricePerPersonUsd,
    adultEstimatedTotalUsd,
    estimatedTotalUsd,
    isUsdConversion,
    appliedExchangeRate: isUsdConversion ? validUsdRate : null,
    hasChildrenRequiringQuote,
    hasInfantsRequiringQuote,
    pricingDisclaimer: !priceAvailable
      ? 'Price on Request (USD) — Confirmed quotation required'
      : isUsdConversion && validUsdRate
      ? `Converted @ ₹${validUsdRate}/USD • Subject to confirmation`
      : hasUnconfirmedSoloSupplement
      ? 'Base reference only — Solo single-room supplement requires confirmation'
      : 'Final quotation subject to confirmation',
    summaryNotes,
  };
}
