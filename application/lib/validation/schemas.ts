import { z } from "zod";

const requiredDateString = (label: string) =>
  z
    .string()
    .trim()
    .min(1, `${label} is required`)
    .max(40)
    .refine((v) => !Number.isNaN(Date.parse(v)), `Invalid ${label.toLowerCase()}`);

const optionalDateString = z
  .string()
  .trim()
  .max(40)
  .optional()
  .or(z.literal(""))
  .refine((v) => !v || !Number.isNaN(Date.parse(v)), "Invalid date format");

export const FlightEnquirySchema = z.object({
  fullName: z.string().trim().min(2, "Full name must be at least 2 characters").max(100),
  email: z
    .string({ required_error: "Please enter your email address." })
    .min(1, "Please enter your email address.")
    .max(160)
    .email("Please enter a valid email address.")
    .trim(),
  phoneCountryCode: z.string().trim().min(1, "Country code is required").max(10),
  phoneNumber: z.string().trim().min(5, "Phone number is required").max(25),
  tripType: z.enum(["ONE_WAY", "ROUND_TRIP", "MULTI_CITY"]),
  originAirport: z.string().trim().min(2, "Origin airport/city is required").max(100),
  destinationAirport: z.string().trim().min(2, "Destination airport/city is required").max(100),
  departureDate: requiredDateString("Departure date"),
  returnDate: optionalDateString,
  departureFlexibilityDays: z.number().int().min(0).max(99).optional().default(0),
  returnFlexibilityDays: z.number().int().min(0).max(99).optional().default(0),
  adultsCount: z.number().int().min(1, "At least 1 adult passenger required").max(99, "Maximum 99 adult passengers"),
  childrenCount: z.number().int().min(0).max(9).default(0),
  infantsCount: z.number().int().min(0).max(4).default(0),
  cabinClass: z.enum(["ECONOMY", "PREMIUM_ECONOMY", "BUSINESS", "FIRST"]).default("ECONOMY"),
  mealPreferenceCode: z.string().optional().default("NO_PREFERENCE"),
  mealPreferenceDescription: z.string().optional().default("No special meal preference"),
  wheelchairAssistanceCode: z.string().optional().default("NO_ASSISTANCE"),
  wheelchairAssistanceDescription: z.string().optional().default("No Assistance"),
  specialRequirements: z.string().max(2000).optional(),
  segments: z
    .array(
      z.object({
        segmentOrder: z.number().int().min(1).optional(),
        originAirport: z.string().min(2),
        destinationAirport: z.string().min(2),
        departureDate: z.string().min(1),
      })
    )
    .optional(),
  whatsappConsent: z.boolean().optional().default(false),
});

export const PackageEnquirySchema = z.object({
  fullName: z.string().min(2, "Full name must be at least 2 characters").max(100),
  email: z
    .string({ required_error: "Please enter your email address." })
    .min(1, "Please enter your email address.")
    .email("Please enter a valid email address.")
    .trim(),
  phoneCountryCode: z.string().min(1, "Country code is required"),
  phoneNumber: z.string().min(5, "Phone number is required"),
  packageSlug: z.string().trim().min(1).max(160).default("kerala-6n7d-winter"),
  packageTitle: z.string().trim().max(200).optional(),
  destination: z.string().trim().max(200).optional(),
  variantId: z.string().trim().max(100).optional(),
  variantName: z.string().trim().max(100).optional(),
  departureId: z.string().trim().max(100).optional(),
  departureLabel: z.string().trim().max(160).optional(),
  duration: z.string().trim().max(40).default("6N/7D"),
  hotelTier: z.string().trim().max(80).default("DELUXE"),
  preferredHotelCategory: z.string().trim().max(100).optional(),
  preferredTransport: z.string().trim().max(100).optional(),
  configCode: z.string().trim().max(40).optional(),
  adultsCount: z.number().int().min(1).max(40).default(2),
  childrenWithBedCount: z.number().int().min(0).max(10).default(0),
  childrenNoBedCount: z.number().int().min(0).max(10).default(0),
  infantsCount: z.number().int().min(0).max(5).default(0),
  childAges: z.array(z.number().int().min(0).max(17)).max(20).optional(),
  roomsCount: z.number().int().min(1).max(10).default(1),
  preferredTravelDate: optionalDateString,
  preferredEndDate: optionalDateString,
  departureCity: z.string().trim().max(120).optional(),
  occupancyType: z
    .enum(["FOUR_SHARING", "TRIPLE_SHARING", "DOUBLE_SHARING", "SINGLE_OCCUPANCY"])
    .optional(),
  enquirySource: z.string().trim().max(80).optional(),
  packageNameSnapshot: z.string().trim().max(200).optional(),
  selectedUnitPrice: z.number().nonnegative().optional(),
  baliPackageId: z.string().trim().max(80).optional(),
  baliOptionId: z.string().trim().max(80).optional(),
  kailashCategoryId: z.string().trim().max(60).optional(),
  kailashVariantSlug: z.string().trim().max(100).optional(),
  kailashDepartureCode: z.string().trim().max(40).optional(),
  kailashTierType: z.enum(["SIC", "EXCLUSIVE"]).optional(),
  kailashSingleRoomSupplement: z.boolean().optional(),
  kailashHotSpringSupplement: z.boolean().optional(),
  kailashNriForeignSupplement: z.boolean().optional(),
  kailashJourneySessionKey: z.string().trim().max(120).optional(),
  customerCategory: z.enum(["INDIAN_RESIDENT", "NRI"]).optional(),
  bookingType: z.enum(["PERSONAL", "GROUP"]).optional(),
  currency: z.enum(["INR", "USD"]).optional(),
  airline: z.string().trim().max(120).optional(),
  selectedHotelsSummary: z.string().trim().max(300).optional(),
  includeHouseboatUpgrade: z.boolean().default(false),
  includeMealPlan: z.boolean().default(false),
  includeAthirapillyTrip: z.boolean().default(false),
  includeKanyakumariTrip: z.boolean().default(false),
  specialRequests: z.string().max(500).optional(),
  whatsappConsent: z.boolean().optional().default(false),
});

export const VisaEnquirySchema = z.object({
  fullName: z.string().min(2, "Full name must be at least 2 characters").max(100),
  email: z
    .string({ required_error: "Please enter your email address." })
    .min(1, "Please enter your email address.")
    .email("Please enter a valid email address.")
    .trim(),
  phoneCountryCode: z.string().min(1, "Country code is required"),
  phoneNumber: z.string().min(5, "Phone number is required"),
  destinationCountry: z.string().min(1, "Destination country is required"),
  otherCountryName: z.string().optional().or(z.literal("")),
  visaCategory: z.enum(["TOURIST", "BUSINESS", "TRANSIT"]).default("TOURIST"),
  visaType: z.string().optional().or(z.literal("")),
  travelPurpose: z.string().max(300).optional(),
  applicantNationality: z.string().min(2).default("Indian"),
  residenceCountry: z.string().min(2).default("India"),
  plannedTravelDate: optionalDateString,
  stayDurationDays: z.number().int().min(1).max(365).optional().nullable(),
  applicantCount: z.number().int().min(1).max(20).default(1),
  specialCircumstances: z.string().max(500).optional(),
  whatsappConsent: z.boolean().optional().default(false),
}).refine((data) => {
  if (data.destinationCountry === "Other") {
    return !!data.otherCountryName && data.otherCountryName.trim().length >= 2;
  }
  return true;
}, {
  message: "Please enter the destination country name",
  path: ["otherCountryName"],
});

export const TravelInsuranceEnquirySchema = z.object({
  fullName: z.string().min(2, "Full name must be at least 2 characters").max(100),
  email: z
    .string({ required_error: "Please enter your email address." })
    .min(1, "Please enter your email address.")
    .email("Please enter a valid email address.")
    .trim(),
  phoneCountryCode: z.string().min(1, "Country code is required").default("+91"),
  phoneNumber: z.string().min(5, "Phone number is required"),
  travelDate: requiredDateString("Travel date"),
  destinationCountry: z.string().trim().min(2, "Destination country is required").max(100),
  dateOfBirth: requiredDateString("Date of birth"),
  hasPreExistingDisease: z.boolean().default(false),
  preExistingDiseaseDetails: z.string().max(2000).optional().or(z.literal("")),
  consentGiven: z.boolean().default(false),
  whatsappConsent: z.boolean().optional().default(false),
}).refine((data) => {
  if (data.hasPreExistingDisease) {
    return !!data.preExistingDiseaseDetails && data.preExistingDiseaseDetails.trim().length > 0;
  }
  return true;
}, {
  message: "Please specify your pre-existing disease or medical condition details",
  path: ["preExistingDiseaseDetails"],
}).refine((data) => {
  if (data.hasPreExistingDisease) {
    return data.consentGiven === true;
  }
  return true;
}, {
  message: "Explicit consent is required to process sensitive medical information",
  path: ["consentGiven"],
});

export type TravelInsuranceEnquiryData = z.infer<typeof TravelInsuranceEnquirySchema>;

export const CustomHolidayEnquirySchema = z.object({
  fullName: z.string().min(2, "Full name must be at least 2 characters").max(100),
  email: z
    .string({ required_error: "Please enter your email address." })
    .min(1, "Please enter your email address.")
    .email("Please enter a valid email address.")
    .trim(),
  phoneCountryCode: z.string().min(1, "Country code is required").default("+91"),
  phoneNumber: z.string().min(5, "Phone number is required"),
  departureDate: optionalDateString,
  returnDate: optionalDateString,
  flexibleDates: z.boolean().default(false),
  preferredMonth: z.string().trim().max(60).optional(),
  destinations: z.string().trim().min(2, "Please specify your destination(s)").max(300),
  adultsCount: z.number().int().min(1, "At least 1 adult required").max(50).default(2),
  childrenCount: z.number().int().min(0).max(20).default(0),
  childAges: z.array(z.number().int().min(0).max(17)).max(20).optional(),
  infantsCount: z.number().int().min(0).max(10).default(0),
  mealPlan: z.enum(["CPAI", "MAP", "APAI", "EP"]).default("CPAI"),
  hotelCategory: z.enum(["THREE_STAR", "FOUR_STAR", "FIVE_STAR", "FLEXIBLE"]).default("FOUR_STAR"),
  transferPreference: z.enum(["SHARING", "PRIVATE", "RECOMMEND"]).default("PRIVATE"),
  budgetAmount: z.number().nonnegative().nullable().optional(),
  budgetBasis: z.enum(["TOTAL", "PER_PERSON", "FLEXIBLE"]).optional(),
  budgetCurrency: z.string().trim().max(10).default("INR"),
  activities: z.array(z.string().trim().max(100)).max(20).optional(),
  specialRequirements: z.string().max(1000).optional().or(z.literal("")),
  needVisa: z.boolean().default(false),
  needFlights: z.boolean().default(false),
  needInsurance: z.boolean().default(false),
  whatsappConsent: z.boolean().optional().default(false),
}).refine((data) => {
  if (!data.flexibleDates && (!data.departureDate || !data.returnDate)) {
    return false;
  }
  return true;
}, {
  message: "Please select departure and return dates or choose flexible dates",
  path: ["departureDate"],
}).refine((data) => {
  if (data.departureDate && data.returnDate) {
    return new Date(data.returnDate) >= new Date(data.departureDate);
  }
  return true;
}, {
  message: "Return date must be on or after departure date",
  path: ["returnDate"],
});

export type CustomHolidayEnquiryData = z.infer<typeof CustomHolidayEnquirySchema>;

export const ContactFormSchema = z.object({
  fullName: z.string().min(2, "Please enter your full name").max(100),
  email: z
    .string({ required_error: "Please enter your email address." })
    .min(1, "Please enter your email address.")
    .email("Please enter a valid email address.")
    .trim(),
  phoneCountryCode: z.string().min(1, "Country code is required"),
  phoneNumber: z.string().min(5, "Phone number is required"),
  subject: z.string().min(2, "Subject is required").max(150),
  message: z.string().min(5, "Message must be at least 5 characters").max(2000),
  whatsappConsent: z.boolean().optional().default(false),
});

export const NewsletterSubscriptionSchema = z.object({
  email: z
    .string({ required_error: "Please enter your email address." })
    .min(1, "Please enter your email address.")
    .email("Please enter a valid email address.")
    .trim()
    .toLowerCase(),
});
