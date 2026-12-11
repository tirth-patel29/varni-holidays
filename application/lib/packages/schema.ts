import { z } from 'zod';

export const PACKAGE_CATEGORIES = [
  'Pilgrimage Tours',
  'Holiday Package',
  'Honeymoon Packages',
  'Family Holidays',
  'Adventure Tours',
  'International Holidays',
  'Beach & Islands',
  'Hill Stations',
  'Corporate Travel Packages',
] as const;

export const PRICING_MODES = [
  'PER_PERSON',
  'TWIN_SHARING',
  'GROUP',
  'STARTING_PRICE',
  'CUSTOM_QUOTE',
  'ENQUIRY_ONLY',
] as const;

export type PricingMode = (typeof PRICING_MODES)[number];

export function slugifyPackageTitle(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

export function sanitizeText(input: unknown): string {
  if (input === null || input === undefined) return '';
  return String(input)
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
    .replace(/<[^>]*on\w+\s*=[^>]*>/gi, '')
    .trim();
}

export function sanitizeStringArray(arr: unknown): string[] {
  if (!Array.isArray(arr)) return [];
  return arr
    .map((item) => sanitizeText(item))
    .filter((item) => item.length > 0);
}

export const MediaItemSchema = z.object({
  url: z.string().trim().min(1),
  caption: z.string().optional().default(''),
  isCover: z.boolean().optional().default(false),
  category: z.string().optional().default('GALLERY'),
  sortOrder: z.number().int().optional().default(0),
});

export const ItineraryDaySchema = z.object({
  id: z.string().optional(),
  dayNumber: z.number().int().min(1),
  title: z.string().trim().default(''),
  startLocation: z.string().optional().default(''),
  destination: z.string().optional().default(''),
  description: z.string().optional().default(''),
  activities: z.array(z.string()).optional().default([]),
  sightseeing: z.array(z.string()).optional().default([]),
  mealsIncluded: z.string().optional().default(''),
  stayDestination: z.string().optional().default(''),
  overnightStay: z.string().optional().default(''),
  accommodationInfo: z.string().optional().default(''),
  travelDistance: z.string().optional().default(''),
  travelTime: z.string().optional().default(''),
  images: z.array(z.string()).optional().default([]),
  isArrivalDay: z.boolean().optional().default(false),
  isDepartureDay: z.boolean().optional().default(false),
});

export const AccommodationSchema = z.object({
  id: z.string().optional(),
  hotelName: z.string().trim().default(''),
  destination: z.string().trim().default(''),
  starRating: z.string().optional().default(''),
  roomType: z.string().optional().default(''),
  nightsCount: z.number().int().min(0).default(1),
  mealPlan: z.string().optional().default(''),
  upgradeOptions: z.string().optional().default(''),
  notes: z.string().optional().default(''),
  sortOrder: z.number().int().optional().default(0),
});

export const PackageVariantSchema = z.object({
  id: z.string().optional(),
  name: z.string().trim().min(1, 'Variant name is required'),
  code: z.string().trim().optional().default(''),
  sortOrder: z.number().int().optional().default(0),
  isDefault: z.boolean().optional().default(false),
  isActive: z.boolean().optional().default(true),
  pricingMode: z.enum(PRICING_MODES).default('PER_PERSON'),
  currency: z.string().default('INR'),
  adultPrice: z.number().nonnegative().nullable().optional(),
  childPrice: z.number().nonnegative().nullable().optional(),
  infantPrice: z.number().nonnegative().nullable().optional(),
  twinSharingPrice: z.number().nonnegative().nullable().optional(),
  singleSupplement: z.number().nonnegative().nullable().optional(),
  groupPrice: z.number().nonnegative().nullable().optional(),
  startingPrice: z.number().nonnegative().nullable().optional(),
  taxPercent: z.number().nonnegative().max(100).nullable().optional(),
  additionalCharges: z.number().nonnegative().nullable().optional(),
  hotelCategory: z.string().optional().default(''),
  hotelNames: z.array(z.string()).optional().default([]),
  roomType: z.string().optional().default(''),
  accommodationNotes: z.string().optional().default(''),
  transportType: z.string().optional().default(''),
  mealPlan: z.string().optional().default(''),
  inclusions: z.array(z.string()).optional().default([]),
  exclusions: z.array(z.string()).optional().default([]),
  additionalServices: z.array(z.string()).optional().default([]),
  upgradeOptions: z.array(z.string()).optional().default([]),
  optionalAddOnsJson: z.any().optional(),
  seasonalPricesJson: z.any().optional(),
  itineraryOverridesJson: z.any().optional(),
  variantImages: z.array(z.string()).optional().default([]),
  departureAvailabilityNote: z.string().optional().default(''),
  notes: z.string().optional().default(''),
});

export const TOUR_TYPES = ['GROUP', 'PERSONAL', 'BOTH'] as const;
export type TourType = (typeof TOUR_TYPES)[number];

export const OCCUPANCY_TYPES = [
  'FOUR_SHARING',
  'TRIPLE_SHARING',
  'DOUBLE_SHARING',
  'SINGLE_OCCUPANCY',
] as const;
export type OccupancyType = (typeof OCCUPANCY_TYPES)[number];

export const FaqItemSchema = z.object({
  question: z.string().trim().min(1),
  answer: z.string().trim().min(1),
});

export const PackageDepartureSchema = z.object({
  id: z.string().optional(),
  departureType: z.enum(['FIXED', 'FLEXIBLE']).default('FLEXIBLE'),
  departureDate: z.string().nullable().optional(),
  returnDate: z.string().nullable().optional(),
  departureCity: z.string().optional().default(''),
  label: z.string().optional().default(''),
  totalSeats: z.number().int().nonnegative().nullable().optional(),
  availableSeats: z.number().int().nonnegative().nullable().optional(),
  priceOverride: z.number().nonnegative().nullable().optional(),
  fourSharingPrice: z.number().nonnegative().nullable().optional(),
  tripleSharingPrice: z.number().nonnegative().nullable().optional(),
  doubleSharingPrice: z.number().nonnegative().nullable().optional(),
  singleOccupancyPrice: z.number().nonnegative().nullable().optional(),
  status: z.enum(['AVAILABLE', 'LIMITED', 'SOLD_OUT', 'ON_REQUEST']).default('ON_REQUEST'),
  notes: z.string().optional().default(''),
  isActive: z.boolean().optional().default(true),
});

export const TransportSummarySchema = z.object({
  transportType: z.string().optional().default(''),
  vehicleCategory: z.string().optional().default(''),
  pickupLocation: z.string().optional().default(''),
  dropLocation: z.string().optional().default(''),
  transfersIncluded: z.boolean().optional().default(true),
  isPrivate: z.boolean().optional().default(true),
  notes: z.string().optional().default(''),
});

export const MealPlanSummarySchema = z.object({
  breakfast: z.boolean().optional().default(false),
  lunch: z.boolean().optional().default(false),
  dinner: z.boolean().optional().default(false),
  allMeals: z.boolean().optional().default(false),
  customArrangements: z.string().optional().default(''),
});

export const PoliciesSchema = z.object({
  cancellationPolicy: z.string().optional().default(''),
  paymentPolicy: z.string().optional().default(''),
  termsAndConditions: z.string().optional().default(''),
  importantTravelInfo: z.string().optional().default(''),
});

export const SeoSchema = z.object({
  metaTitle: z.string().optional().default(''),
  metaDescription: z.string().optional().default(''),
  socialImageUrl: z.string().optional().default(''),
});

export const PackageDraftInputSchema = z.object({
  id: z.string().optional(),
  title: z.string().trim().min(2, 'Package title is required (min 2 characters)'),
  slug: z.string().trim().optional().default(''),
  destination: z.string().trim().optional().default(''),
  country: z.string().optional().default('India'),
  stateOrRegion: z.string().optional().default(''),
  region: z.string().optional().default(''),
  locations: z.array(z.string()).optional().default([]),
  category: z.string().optional().default('Holiday Package'),
  durationDays: z.number().int().min(1, 'Duration must be at least 1 day'),
  durationNights: z.number().int().min(0, 'Nights cannot be negative'),
  pickupLocation: z.string().optional().default(''),
  dropLocation: z.string().optional().default(''),
  shortDescription: z.string().optional().default(''),
  overview: z.string().optional().default(''),
  highlights: z.array(z.string()).optional().default([]),
  bestTravelSeason: z.string().optional().default(''),
  suitableFor: z.array(z.string()).optional().default([]),
  difficultyLevel: z.string().optional().default(''),
  heroImageUrl: z.string().optional().default(''),
  galleryImages: z.array(z.string()).optional().default([]),
  mediaGallery: z.array(MediaItemSchema).optional().default([]),
  brochureUrl: z.string().optional().default(''),
  brochureName: z.string().optional().default(''),
  inclusions: z.array(z.string()).optional().default([]),
  exclusions: z.array(z.string()).optional().default([]),
  importantNotes: z.array(z.string()).optional().default([]),
  isEnquiryOnly: z.boolean().optional().default(false),
  currency: z.string().optional().default('INR'),
  startingPrice: z.number().nonnegative().nullable().optional(),
  originalPrice: z.number().nonnegative().nullable().optional(),
  offerLabel: z.string().optional().default(''),
  featured: z.boolean().optional().default(false),
  tourType: z.enum(TOUR_TYPES).optional().default('PERSONAL'),
  departureCities: z.array(z.string()).optional().default([]),
  destinationId: z.string().nullable().optional(),
  faqs: z.array(FaqItemSchema).optional().default([]),
  transportSummary: TransportSummarySchema.optional().default({}),
  mealPlanSummary: MealPlanSummarySchema.optional().default({}),
  policies: PoliciesSchema.optional().default({}),
  seo: SeoSchema.optional().default({}),
  itineraries: z.array(ItineraryDaySchema).optional().default([]),
  accommodations: z.array(AccommodationSchema).optional().default([]),
  variants: z.array(PackageVariantSchema).optional().default([]),
  departures: z.array(PackageDepartureSchema).optional().default([]),
});

export type PackageDraftInput = z.infer<typeof PackageDraftInputSchema>;

export function getVariantDisplayPrice(variant: {
  pricingMode?: string | null;
  adultPrice?: number | null;
  twinSharingPrice?: number | null;
  groupPrice?: number | null;
  startingPrice?: number | null;
}): number | null {
  if (!variant) return null;
  if (variant.pricingMode === 'ENQUIRY_ONLY' || variant.pricingMode === 'CUSTOM_QUOTE') {
    return null;
  }
  const candidates = [
    variant.startingPrice,
    variant.twinSharingPrice,
    variant.adultPrice,
    variant.groupPrice,
  ];
  for (const c of candidates) {
    if (typeof c === 'number' && c > 0) return c;
  }
  return null;
}

export function validateForPublish(pkg: {
  title: string;
  slug: string;
  destination: string;
  durationDays: number;
  durationNights: number;
  overview: string;
  isEnquiryOnly: boolean;
  itineraries: Array<{ title: string }>;
  variants: Array<{
    isActive: boolean;
    pricingMode: string;
    adultPrice?: number | null;
    twinSharingPrice?: number | null;
    groupPrice?: number | null;
    startingPrice?: number | null;
  }>;
}): string[] {
  const errors: string[] = [];
  if (!pkg.title || pkg.title.trim().length < 3) errors.push('Package title must be at least 3 characters.');
  if (!pkg.slug || pkg.slug.trim().length < 3) errors.push('URL slug is required.');
  if (!pkg.destination || pkg.destination.trim().length < 2) errors.push('Destination is required.');
  if (!pkg.durationDays || pkg.durationDays < 1) errors.push('Duration days must be at least 1.');
  if (pkg.durationNights < 0) errors.push('Duration nights cannot be negative.');
  if (!pkg.overview || pkg.overview.trim().length < 10) {
    errors.push('Full package description/overview (min 10 characters) is required before publishing.');
  }
  if (!pkg.itineraries || pkg.itineraries.length === 0) {
    errors.push('At least 1 itinerary day is required before publishing.');
  }

  const activeVariants = (pkg.variants || []).filter((v) => v.isActive !== false);
  if (!pkg.isEnquiryOnly) {
    if (activeVariants.length === 0) {
      errors.push('Add at least one active package variant with pricing, or enable Enquiry-Only mode.');
    } else {
      const hasValidPrice = activeVariants.some((v) => {
        if (v.pricingMode === 'ENQUIRY_ONLY' || v.pricingMode === 'CUSTOM_QUOTE') return true;
        return (getVariantDisplayPrice(v) || 0) > 0;
      });
      if (!hasValidPrice) {
        errors.push('At least one active variant must have a valid price greater than 0 (or be set to Custom Quote / Enquiry-Only).');
      }
    }
  }

  return errors;
}
