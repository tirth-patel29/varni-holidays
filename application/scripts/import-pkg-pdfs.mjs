import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

const DESTINATIONS = [
  {
    slug: "uttarakhand-india",
    name: "Uttarakhand",
    country: "India",
    region: "North India",
    isInternational: false,
    description:
      "Sacred Himalayan pilgrimage circuits including Yamunotri, Gangotri, Kedarnath, Badrinath, Haridwar, and Rishikesh.",
    coverImageUrl:
      "https://images.unsplash.com/photo-1626621341517-bbf3d9990a23?auto=format&fit=crop&w=1400&q=80",
    galleryImages: [
      "https://images.unsplash.com/photo-1626621341517-bbf3d9990a23?auto=format&fit=crop&w=1400&q=80",
      "https://images.unsplash.com/photo-1589308078059-be1415eab4c3?auto=format&fit=crop&w=1200&q=80",
    ],
    featured: true,
    isActive: true,
  },
  {
    slug: "odisha-india",
    name: "Odisha",
    country: "India",
    region: "East India",
    isInternational: false,
    description:
      "Ancient Kalinga temple heritage, Puri Jagannath Dham, Konark Sun Temple, Chilika Lake dolphin cruises, and Bhitarkanika mangroves.",
    coverImageUrl:
      "https://images.unsplash.com/photo-1590050752117-238cb0fb12b1?auto=format&fit=crop&w=1400&q=80",
    galleryImages: [
      "https://images.unsplash.com/photo-1590050752117-238cb0fb12b1?auto=format&fit=crop&w=1400&q=80",
      "https://images.unsplash.com/photo-1548013146-72479768bada?auto=format&fit=crop&w=1200&q=80",
    ],
    featured: true,
    isActive: true,
  },
];

const ODISHA_COMMON_INCLUSIONS = [
  "Transportation by fully sanitised & disinfected AC vehicle as per group size (02 Pax: Dzire, 04 Pax: Ertiga, 06 Pax: Innova, 08/10 Pax: Tempo Traveller)",
  "Toll gate fees, parking charges & driver allowances",
  "Double-sharing room accommodation on CP (Breakfast) basis at listed or similar category hotels",
  "Garlanding on arrival at Bhubaneswar Airport",
  "Complimentary 1 litre mineral water bottle per person per day in the vehicle",
];

const ODISHA_COMMON_EXCLUSIONS = [
  "5% GST extra",
  "Air fare / Train fare",
  "Guide / Escort charges",
  "Monument fees / Entrance fees / Boating fees / Activity fees",
  "Any additional meals other than those mentioned in inclusions",
  "Pandit charges at temples for darshan & puja",
];

const ODISHA_COMMON_NOTES = [
  "Child below 5 years stays complimentary; 5 years & above is chargeable",
  "Rooms are subject to availability at the time of booking; otherwise similar category hotels will be provided",
  "Puri check-in 10:00 AM & check-out 08:00 AM (12:00 Noon / 10:00 AM at Hotel Pramod, Hans Coco Palm & Mayfair Resorts); Bhubaneswar check-in 12:00 Noon & check-out 10:00 AM",
  "Rates are valid till 30th September 2026 except peak/blackout dates (Durga Pooja, Diwali, Ratha Yatra, 22 Dec–03 Jan Christmas/New Year, Holi, and city/medical conferences — rates on request)",
  "Any extra cost due to abnormal fuel price hike, natural calamities, landslides, road blockage, or political disturbances is payable directly on the spot",
  "Carry valid government photo ID proof for hotel check-in",
];

const ODISHA_POLICIES = {
  validity: "Valid till 30th September 2026 (excludes peak & blackout dates)",
  blackoutDates:
    "Durga Pooja, Diwali, Ratha Yatra, Christmas–New Year (22 Dec – 03 Jan), Holi, and major city/medical conferences",
  childPolicy: "Child below 5 years complimentary; 5 years and above chargeable",
  checkInOut:
    "Puri: 10:00 AM / 08:00 AM (12:00 Noon / 10:00 AM at select resorts). Bhubaneswar: 12:00 Noon / 10:00 AM",
};

const CHARDHAM_POLICIES = {
  validity: "May 2027 – October 2027",
  childPolicy:
    "Below 5 years complimentary without bed/seat; 5–12 years 50% without extra bed or 70% with extra bed; above 12 years full adult rate",
  bookingPolicy:
    "25% advance at confirmation, 50% at 45 days prior to travel, 100% balance 30 days prior to departure",
  cancellationPolicy:
    "Within 15 days: 100% charge; 15–30 days: 50%; 30–45 days: 25%; 45+ days: ₹2,500 per person administrative fee",
  terms:
    "AC will not operate in hill areas. Kedarnath helicopter, pony, doli, and VIP darshan charges are extra and payable directly. 5% GST extra.",
};

const CHARDHAM_INCLUSIONS = [
  "Twin-sharing accommodation in standard/deluxe category hotels as per selected package",
  "MAP meal plan (Daily Breakfast & Dinner)",
  "Private vehicle transfers & sightseeing as per itinerary (AC in plains, non-AC in hills)",
  "All toll taxes, parking fees, state taxes & driver allowances",
];

const CHARDHAM_EXCLUSIONS = [
  "5% GST extra",
  "Airfare / Train fare",
  "Kedarnath Helicopter tickets, Pony, Doli / Palki & Porter charges",
  "Lunch, snacks, beverages, personal expenses & medical expenses",
  "Entry fees, VIP darshan passes & Pooja samagri",
  "Travel insurance & costs arising from landslides, weather delays, or roadblocks",
];

const CHARDHAM_NOTES = [
  "Package validity: May 2027 – October 2027 (FIT Private Package)",
  "Vehicles: 02/04 Pax by Etios, 06 Pax by Innova, 08/10/12 Pax by Tempo Traveller",
  "AC does not operate on steep Himalayan hill stretches",
  "Mandatory Char Dham Yatra registration & valid photo ID required for all pilgrims",
];

function buildOdishaVariants(rates, hotelsByTier) {
  const tiers = [
    {
      code: "ECONOMY",
      name: "Economy (2★)",
      hotelCategory: "2 Star / Basic Neat & Clean",
      sortOrder: 0,
      isDefault: true,
    },
    {
      code: "STANDARD",
      name: "Standard (3★)",
      hotelCategory: "3 Star Standard",
      sortOrder: 1,
      isDefault: false,
    },
    {
      code: "DELUXE",
      name: "Deluxe (3★ Deluxe)",
      hotelCategory: "3 Star Deluxe",
      sortOrder: 2,
      isDefault: false,
    },
    {
      code: "PREMIUM",
      name: "Premium (4★)",
      hotelCategory: "4 Star Standard",
      sortOrder: 3,
      isDefault: false,
    },
  ];

  return tiers.map((tier) => {
    const r = rates[tier.code];
    const minRate = Math.min(r.pax2, r.pax4, r.pax6, r.pax8, r.pax10);
    return {
      name: tier.name,
      code: tier.code,
      sortOrder: tier.sortOrder,
      isDefault: tier.isDefault,
      isActive: true,
      pricingMode: "PER_PERSON",
      currency: "INR",
      adultPrice: r.pax2,
      childPrice: r.cnb,
      twinSharingPrice: r.pax2,
      singleSupplement: r.srs,
      startingPrice: minRate,
      taxPercent: 5,
      hotelCategory: tier.hotelCategory,
      hotelNames: hotelsByTier[tier.code] || [],
      transportType:
        "AC Private Vehicle (2 Pax Dzire / 4 Pax Ertiga / 6 Pax Innova / 8-10 Pax Tempo Traveller)",
      mealPlan: "CPAI (Room + Breakfast)",
      inclusions: ODISHA_COMMON_INCLUSIONS,
      exclusions: ODISHA_COMMON_EXCLUSIONS,
      seasonalPricesJson: {
        basis: "CPAI Double Sharing Per Person (INR, + 5% GST)",
        paxRates: {
          "2_pax_dzire": r.pax2,
          "4_pax_ertiga": r.pax4,
          "6_pax_innova": r.pax6,
          "8_pax_tempo": r.pax8,
          "10_pax_tempo": r.pax10,
        },
        srs: r.srs,
        extraPerson: r.extra,
        childNoBed: r.cnb,
        validTill: "2026-09-30",
      },
      notes: `2 Pax: ₹${r.pax2.toLocaleString("en-IN")} | 4 Pax: ₹${r.pax4.toLocaleString("en-IN")} | 6 Pax: ₹${r.pax6.toLocaleString("en-IN")} | 8 Pax: ₹${r.pax8.toLocaleString("en-IN")} | 10 Pax: ₹${r.pax10.toLocaleString("en-IN")} | SRS: ₹${r.srs.toLocaleString("en-IN")} | Extra Person: ₹${r.extra.toLocaleString("en-IN")} | CNB: ₹${r.cnb.toLocaleString("en-IN")} (+5% GST)`,
    };
  });
}

const PACKAGES = [
  // 1. Char Dham Ex-Delhi (11N/12D)
  {
    destinationSlug: "uttarakhand-india",
    slug: "chardham-yatra-2027-ex-delhi",
    title: "Chardham Yatra 2027 (Ex-Delhi) — 11N/12D",
    destination: "Char Dham, Uttarakhand",
    region: "North India",
    country: "India",
    stateOrRegion: "Uttarakhand",
    locations: [
      "Delhi",
      "Haridwar",
      "Barkot",
      "Yamunotri",
      "Uttarkashi",
      "Gangotri",
      "Guptkashi",
      "Sonprayag",
      "Kedarnath",
      "Badrinath",
      "Rishikesh",
    ],
    category: "Pilgrimage & Spiritual",
    tourType: "PERSONAL",
    durationNights: 11,
    durationDays: 12,
    pickupLocation: "Delhi (Airport / Railway Station)",
    dropLocation: "Delhi (Airport / Railway Station)",
    departureCities: ["Delhi"],
    shortDescription:
      "Complete 11 Nights / 12 Days private FIT pilgrimage to Yamunotri, Gangotri, Kedarnath & Badrinath starting and ending in Delhi with MAP meals.",
    overview:
      "Embark on the sacred Chardham Yatra 2027 covering Yamunotri, Gangotri, Kedarnath, and Badrinath in a comfortable 11 Nights / 12 Days private FIT itinerary from Delhi. Includes Haridwar Ganga Aarti, Mussoorie Kempty Falls, Kashi Vishwanath Temple at Uttarkashi, Mana Village near Badrinath, and Rishikesh Lakshman Jhula / Ram Jhula.",
    highlights: [
      "Sacred darshan at all four Dhams: Yamunotri, Gangotri, Kedarnath & Badrinath",
      "Har Ki Pauri Ganga Aarti in Haridwar & Rishikesh temple sightseeing",
      "Private vehicle by group size (Etios / Innova / Tempo Traveller)",
      "MAP meal plan (Breakfast & Dinner) included across all 11 nights",
      "Visits to Kempty Falls, Kashi Vishwanath Temple, Devprayag & Mana Village",
    ],
    bestTravelSeason: "May 2027 – October 2027",
    suitableFor: ["Families", "Senior Citizens", "Spiritual Travellers", "Private Groups"],
    difficultyLevel: "Moderate to Challenging (High Altitude)",
    heroImageUrl:
      "https://images.unsplash.com/photo-1626621341517-bbf3d9990a23?auto=format&fit=crop&w=1400&q=80",
    galleryImages: [
      "https://images.unsplash.com/photo-1626621341517-bbf3d9990a23?auto=format&fit=crop&w=1400&q=80",
      "https://images.unsplash.com/photo-1589308078059-be1415eab4c3?auto=format&fit=crop&w=1200&q=80",
    ],
    inclusions: CHARDHAM_INCLUSIONS,
    exclusions: CHARDHAM_EXCLUSIONS,
    importantNotes: CHARDHAM_NOTES,
    currency: "INR",
    startingPrice: 41000,
    mealPlanSummaryJson: { plan: "MAP", details: "Daily Breakfast & Dinner included" },
    transportSummaryJson: {
      modes: ["Etios (2-4 Pax)", "Innova (6 Pax)", "Tempo Traveller (8-12 Pax)"],
      note: "AC operates in plains only; switched off in hill areas",
    },
    policiesJson: CHARDHAM_POLICIES,
    seoJson: {
      sourcePdf: "CHAR DHAM YATRA 2027 _EX - DELHI_.pdf",
      packageType: "FIT Private Package",
    },
    status: "PUBLISHED",
    featured: true,
    variants: [
      {
        name: "Regular (FIT)",
        code: "REGULAR",
        sortOrder: 0,
        isDefault: true,
        isActive: true,
        pricingMode: "PER_PERSON",
        currency: "INR",
        adultPrice: 57000,
        twinSharingPrice: 57000,
        startingPrice: 41000,
        taxPercent: 5,
        hotelCategory: "Standard / Regular",
        hotelNames: [
          "Hotel Shivaye / Ganga Ashirwad (Haridwar)",
          "Hotel Anchal / Shivlinga Resort (Barkot)",
          "Hotel Devlok / Shivaay (Uttarkashi)",
          "Hotel Kedar Valley / Himalayan Comforts (Guptkashi)",
          "Punjab Sindh Awas / Similar (Kedarnath)",
          "Hotel Narayan Palace / Yoga Resort (Badrinath)",
          "Hotel Monal Resort / Shangrila (Rudraprayag/Srinagar)",
        ],
        transportType: "Private Vehicle (Etios / Innova / Tempo Traveller)",
        mealPlan: "MAP (Breakfast & Dinner)",
        inclusions: CHARDHAM_INCLUSIONS,
        exclusions: CHARDHAM_EXCLUSIONS,
        seasonalPricesJson: {
          basis: "MAP Twin Sharing Per Person (INR, + 5% GST)",
          paxRates: {
            "2_pax_etios": 57000,
            "4_pax_etios": 44000,
            "6_pax_innova": 45000,
            "8_pax_tempo": 46000,
            "10_pax_tempo": 43000,
            "12_pax_tempo": 41000,
          },
          validity: "May 2027 – October 2027",
        },
        notes:
          "2 Pax (Etios): ₹57,000 | 4 Pax (Etios): ₹44,000 | 6 Pax (Innova): ₹45,000 | 8 Pax (Tempo): ₹46,000 | 10 Pax (Tempo): ₹43,000 | 12 Pax (Tempo): ₹41,000 (+5% GST)",
      },
      {
        name: "Deluxe (FIT)",
        code: "DELUXE",
        sortOrder: 1,
        isDefault: false,
        isActive: true,
        pricingMode: "PER_PERSON",
        currency: "INR",
        adultPrice: 65000,
        twinSharingPrice: 65000,
        startingPrice: 49000,
        taxPercent: 5,
        hotelCategory: "Deluxe",
        hotelNames: [
          "Hotel Ambrosia / Godwin (Haridwar)",
          "Rigveda Resort / Camp Nirvana (Barkot)",
          "Shiv Parivar Resort / Akash Ganga (Uttarkashi)",
          "Villa Aadhya / Chardham Camp (Guptkashi)",
          "Bikaner House / Similar (Kedarnath)",
          "Sarovar Portico / Badri Ville Resort (Badrinath)",
          "Riverside Resort / Samrat Resort (Rudraprayag/Srinagar)",
        ],
        transportType: "Private Vehicle (Etios / Innova / Tempo Traveller)",
        mealPlan: "MAP (Breakfast & Dinner)",
        inclusions: CHARDHAM_INCLUSIONS,
        exclusions: CHARDHAM_EXCLUSIONS,
        seasonalPricesJson: {
          basis: "MAP Twin Sharing Per Person (INR, + 5% GST)",
          paxRates: {
            "2_pax_etios": 65000,
            "4_pax_etios": 53000,
            "6_pax_innova": 54000,
            "8_pax_tempo": 54000,
            "10_pax_tempo": 52000,
            "12_pax_tempo": 49000,
          },
          validity: "May 2027 – October 2027",
        },
        notes:
          "2 Pax (Etios): ₹65,000 | 4 Pax (Etios): ₹53,000 | 6 Pax (Innova): ₹54,000 | 8 Pax (Tempo): ₹54,000 | 10 Pax (Tempo): ₹52,000 | 12 Pax (Tempo): ₹49,000 (+5% GST)",
      },
    ],
    accommodations: [
      { hotelName: "Hotel Shivaye / Ganga Ashirwad (Reg) | Hotel Ambrosia / Godwin (Dlx)", destination: "Haridwar", nightsCount: 1, mealPlan: "MAP", sortOrder: 0 },
      { hotelName: "Hotel Anchal / Shivlinga Resort (Reg) | Rigveda Resort / Camp Nirvana (Dlx)", destination: "Barkot", nightsCount: 2, mealPlan: "MAP", sortOrder: 1 },
      { hotelName: "Hotel Devlok / Shivaay (Reg) | Shiv Parivar Resort / Akash Ganga (Dlx)", destination: "Uttarkashi", nightsCount: 2, mealPlan: "MAP", sortOrder: 2 },
      { hotelName: "Hotel Kedar Valley / Himalayan Comforts (Reg) | Villa Aadhya / Chardham Camp (Dlx)", destination: "Guptkashi", nightsCount: 2, mealPlan: "MAP", sortOrder: 3 },
      { hotelName: "Punjab Sindh Awas / Similar (Reg) | Bikaner House / Similar (Dlx)", destination: "Kedarnath", nightsCount: 1, mealPlan: "MAP", sortOrder: 4 },
      { hotelName: "Hotel Narayan Palace / Yoga Resort (Reg) | Sarovar Portico / Badri Ville Resort (Dlx)", destination: "Badrinath", nightsCount: 1, mealPlan: "MAP", sortOrder: 5 },
      { hotelName: "Hotel Monal Resort / Shangrila (Reg) | Riverside Resort / Samrat Resort (Dlx)", destination: "Rudraprayag / Srinagar", nightsCount: 2, mealPlan: "MAP", sortOrder: 6 },
    ],
    itineraries: [
      { dayNumber: 1, title: "Delhi – Haridwar (220 km / ~6 hrs)", startLocation: "Delhi", destination: "Haridwar", description: "Pickup from Delhi Airport/Railway Station and drive to Haridwar. Check in to hotel, freshen up, and attend evening Ganga Aarti at Har Ki Pauri. Dinner & overnight stay at Haridwar.", activities: ["Transfer from Delhi", "Har Ki Pauri Ganga Aarti"], sightseeing: ["Har Ki Pauri"], mealsIncluded: "Dinner", stayDestination: "Haridwar", overnightStay: "Haridwar", travelDistance: "220 km", travelTime: "6 hrs", isArrivalDay: true, isDepartureDay: false },
      { dayNumber: 2, title: "Haridwar – Barkot via Mussoorie (205 km / ~7 hrs)", startLocation: "Haridwar", destination: "Barkot", description: "After breakfast, drive to Barkot via Dehradun and Mussoorie. En route visit Kempty Falls. Check in at Barkot hotel for dinner & overnight stay.", activities: ["Scenic mountain drive", "En-route Kempty Falls visit"], sightseeing: ["Kempty Falls", "Mussoorie"], mealsIncluded: "Breakfast & Dinner", stayDestination: "Barkot", overnightStay: "Barkot", travelDistance: "205 km", travelTime: "7 hrs", isArrivalDay: false, isDepartureDay: false },
      { dayNumber: 3, title: "Barkot – Yamunotri – Barkot (36 km drive + 6 km trek each way)", startLocation: "Barkot", destination: "Yamunotri", description: "Early morning drive to Janki Chatti / Phool Chatti and trek 6 km (or pony/doli at own cost) to Yamunotri Temple. Take holy dip in Surya Kund, perform Pooja & Darshan of Maa Yamuna, and return to Barkot.", activities: ["Trek to Yamunotri", "Holy dip at Surya Kund", "Yamunotri Temple Darshan"], sightseeing: ["Yamunotri Temple", "Surya Kund", "Divya Shila"], mealsIncluded: "Breakfast & Dinner", stayDestination: "Barkot", overnightStay: "Barkot", travelDistance: "72 km drive + 12 km trek", travelTime: "Full Day", isArrivalDay: false, isDepartureDay: false },
      { dayNumber: 4, title: "Barkot – Uttarkashi (85 km / ~4 hrs)", startLocation: "Barkot", destination: "Uttarkashi", description: "After breakfast, drive to Uttarkashi. Check in at hotel and visit the famous Kashi Vishwanath Temple & Shakti Temple. Dinner & overnight stay at Uttarkashi.", activities: ["Drive to Uttarkashi", "Temple Darshan"], sightseeing: ["Kashi Vishwanath Temple", "Shakti Temple"], mealsIncluded: "Breakfast & Dinner", stayDestination: "Uttarkashi", overnightStay: "Uttarkashi", travelDistance: "85 km", travelTime: "4 hrs", isArrivalDay: false, isDepartureDay: false },
      { dayNumber: 5, title: "Uttarkashi – Gangotri – Uttarkashi (100 km each way / ~4 hrs)", startLocation: "Uttarkashi", destination: "Gangotri", description: "Early morning drive to Gangotri via Harsil Valley and Bhagirathi River. Take a holy dip in the sacred Bhagirathi, perform Pooja & Darshan at Gangotri Temple, and drive back to Uttarkashi.", activities: ["Drive via Harsil Valley", "Gangotri Temple Darshan"], sightseeing: ["Gangotri Temple", "Harsil Valley", "Bhagirathi River"], mealsIncluded: "Breakfast & Dinner", stayDestination: "Uttarkashi", overnightStay: "Uttarkashi", travelDistance: "200 km round trip", travelTime: "8 hrs", isArrivalDay: false, isDepartureDay: false },
      { dayNumber: 6, title: "Uttarkashi – Guptkashi (220 km / ~8–9 hrs)", startLocation: "Uttarkashi", destination: "Guptkashi", description: "After early breakfast, drive to Guptkashi via Tehri Dam and Mandakini River valley. Visit Ardh Narishwar Temple in the evening if time permits. Overnight stay at Guptkashi.", activities: ["Scenic drive via Tehri Dam"], sightseeing: ["Tehri Lake view", "Ardh Narishwar Temple"], mealsIncluded: "Breakfast & Dinner", stayDestination: "Guptkashi", overnightStay: "Guptkashi", travelDistance: "220 km", travelTime: "8–9 hrs", isArrivalDay: false, isDepartureDay: false },
      { dayNumber: 7, title: "Guptkashi – Sonprayag – Kedarnath (30 km drive + 16 km trek)", startLocation: "Guptkashi", destination: "Kedarnath", description: "Early morning transfer to Sonprayag/Gaurikund and trek 16 km (or helicopter/pony/doli at own cost) to Kedarnath Dham. Attend evening Aarti & Darshan at Shri Kedarnath Temple. Overnight stay at Kedarnath.", activities: ["Trek to Kedarnath Dham", "Evening Aarti & Darshan"], sightseeing: ["Shri Kedarnath Temple", "Adi Shankaracharya Samadhi"], mealsIncluded: "Breakfast & Dinner", stayDestination: "Kedarnath", overnightStay: "Kedarnath", travelDistance: "30 km drive + 16 km trek", travelTime: "Full Day", isArrivalDay: false, isDepartureDay: false },
      { dayNumber: 8, title: "Kedarnath – Sonprayag – Guptkashi", startLocation: "Kedarnath", destination: "Guptkashi", description: "Early morning Maha Abhishek / Darshan at Kedarnath Temple, then trek down to Gaurikund/Sonprayag and transfer back to Guptkashi hotel for rest & overnight stay.", activities: ["Morning Kedarnath Darshan", "Return trek to Sonprayag"], sightseeing: ["Kedarnath Temple"], mealsIncluded: "Breakfast & Dinner", stayDestination: "Guptkashi", overnightStay: "Guptkashi", travelDistance: "16 km trek + 30 km drive", travelTime: "Full Day", isArrivalDay: false, isDepartureDay: false },
      { dayNumber: 9, title: "Guptkashi – Badrinath (190 km / ~7–8 hrs)", startLocation: "Guptkashi", destination: "Badrinath", description: "After breakfast, drive to Badrinath via Joshimath & Vishnuprayag. Take holy bath at Tapt Kund and attend evening Darshan/Aarti at Shri Badrinath Temple. Overnight stay at Badrinath.", activities: ["Tapt Kund holy bath", "Badrinath Temple Darshan"], sightseeing: ["Badrinath Temple", "Tapt Kund", "Joshimath"], mealsIncluded: "Breakfast & Dinner", stayDestination: "Badrinath", overnightStay: "Badrinath", travelDistance: "190 km", travelTime: "7–8 hrs", isArrivalDay: false, isDepartureDay: false },
      { dayNumber: 10, title: "Badrinath – Mana Village – Rudraprayag / Srinagar (160 km / ~6 hrs)", startLocation: "Badrinath", destination: "Rudraprayag / Srinagar", description: "Morning Badrinath Darshan followed by excursion to Mana Village (India's last village), Vyas Gufa, Ganesh Gufa & Bhim Pul. Later drive to Rudraprayag / Srinagar for overnight stay.", activities: ["Mana Village sightseeing", "Drive along Alaknanda River"], sightseeing: ["Mana Village", "Vyas Gufa", "Bhim Pul", "Nandprayag", "Karnaprayag"], mealsIncluded: "Breakfast & Dinner", stayDestination: "Rudraprayag / Srinagar", overnightStay: "Rudraprayag / Srinagar", travelDistance: "160 km", travelTime: "6 hrs", isArrivalDay: false, isDepartureDay: false },
      { dayNumber: 11, title: "Rudraprayag / Srinagar – Rishikesh – Haridwar (160 km / ~5–6 hrs)", startLocation: "Rudraprayag / Srinagar", destination: "Haridwar", description: "Drive to Haridwar via Devprayag (confluence of Alaknanda & Bhagirathi) and Rishikesh. Visit Ram Jhula, Laxman Jhula & Triveni Ghat. Overnight stay at Haridwar.", activities: ["Devprayag Sangam view", "Rishikesh sightseeing"], sightseeing: ["Devprayag", "Ram Jhula", "Laxman Jhula", "Triveni Ghat"], mealsIncluded: "Breakfast & Dinner", stayDestination: "Haridwar", overnightStay: "Haridwar", travelDistance: "160 km", travelTime: "5–6 hrs", isArrivalDay: false, isDepartureDay: false },
      { dayNumber: 12, title: "Haridwar – Delhi Departure (220 km / ~6 hrs)", startLocation: "Haridwar", destination: "Delhi", description: "After breakfast, check out from the hotel and drive back to Delhi. Drop at Delhi Airport or Railway Station for onward journey.", activities: ["Return transfer to Delhi"], sightseeing: [], mealsIncluded: "Breakfast", stayDestination: "Departure", overnightStay: "None", travelDistance: "220 km", travelTime: "6 hrs", isArrivalDay: false, isDepartureDay: true },
    ],
  },

  // 2. Char Dham Ex-Haridwar / Dehradun (9N/10D)
  {
    destinationSlug: "uttarakhand-india",
    slug: "chardham-yatra-2027-ex-haridwar-dehradun",
    title: "Chardham Yatra 2027 (Ex-Haridwar / Dehradun) — 9N/10D",
    destination: "Char Dham, Uttarakhand",
    region: "North India",
    country: "India",
    stateOrRegion: "Uttarakhand",
    locations: [
      "Haridwar",
      "Dehradun",
      "Barkot",
      "Yamunotri",
      "Uttarkashi",
      "Gangotri",
      "Guptkashi",
      "Sonprayag",
      "Kedarnath",
      "Badrinath",
      "Rudraprayag",
      "Rishikesh",
    ],
    category: "Pilgrimage & Spiritual",
    tourType: "PERSONAL",
    durationNights: 9,
    durationDays: 10,
    pickupLocation: "Haridwar / Dehradun",
    dropLocation: "Haridwar / Dehradun",
    departureCities: ["Haridwar", "Dehradun"],
    shortDescription:
      "Focused 9 Nights / 10 Days private FIT Chardham Yatra starting and concluding at Haridwar or Dehradun with MAP meals & private vehicle.",
    overview:
      "Designed for pilgrims arriving directly at Haridwar Railway Station or Dehradun Airport, this 9 Nights / 10 Days private FIT Chardham Yatra covers Yamunotri, Gangotri, Kedarnath, and Badrinath with MAP meals (Breakfast & Dinner) and dedicated mountain-experienced drivers.",
    highlights: [
      "Convenient pickup & drop at Haridwar or Dehradun (saves 2 transit days)",
      "Darshan at Yamunotri, Gangotri, Kedarnath & Badrinath",
      "MAP meal plan (Breakfast & Dinner) for all 9 nights",
      "Private vehicle by group size (Etios / Innova / Tempo Traveller)",
      "Covers Kashi Vishwanath, Tehri Dam, Mana Village & Devprayag Sangam",
    ],
    bestTravelSeason: "May 2027 – October 2027",
    suitableFor: ["Families", "Senior Citizens", "Spiritual Travellers", "Private Groups"],
    difficultyLevel: "Moderate to Challenging (High Altitude)",
    heroImageUrl:
      "https://images.unsplash.com/photo-1589308078059-be1415eab4c3?auto=format&fit=crop&w=1400&q=80",
    galleryImages: [
      "https://images.unsplash.com/photo-1589308078059-be1415eab4c3?auto=format&fit=crop&w=1400&q=80",
      "https://images.unsplash.com/photo-1626621341517-bbf3d9990a23?auto=format&fit=crop&w=1200&q=80",
    ],
    inclusions: CHARDHAM_INCLUSIONS,
    exclusions: CHARDHAM_EXCLUSIONS,
    importantNotes: CHARDHAM_NOTES,
    currency: "INR",
    startingPrice: 34000,
    mealPlanSummaryJson: { plan: "MAP", details: "Daily Breakfast & Dinner included" },
    transportSummaryJson: {
      modes: ["Etios (2-4 Pax)", "Innova (6 Pax)", "Tempo Traveller (8-12 Pax)"],
      note: "AC operates in plains only; switched off in hill areas",
    },
    policiesJson: CHARDHAM_POLICIES,
    seoJson: {
      sourcePdf: "CHAR DHAM YATRA 2027_EX - HARIDWAR-DEHRADUN_.pdf",
      packageType: "FIT Private Package",
    },
    status: "PUBLISHED",
    featured: true,
    variants: [
      {
        name: "Regular (FIT)",
        code: "REGULAR",
        sortOrder: 0,
        isDefault: true,
        isActive: true,
        pricingMode: "PER_PERSON",
        currency: "INR",
        adultPrice: 47000,
        twinSharingPrice: 47000,
        startingPrice: 34000,
        taxPercent: 5,
        hotelCategory: "Standard / Regular",
        hotelNames: [
          "Hotel Anchal / Shivlinga Resort (Barkot)",
          "Hotel Devlok / Shivaay (Uttarkashi)",
          "Hotel Kedar Valley / Himalayan Comforts (Guptkashi)",
          "Punjab Sindh Awas / Similar (Kedarnath)",
          "Hotel Narayan Palace / Yoga Resort (Badrinath)",
          "Hotel Monal Resort / Shangrila (Rudraprayag/Srinagar)",
        ],
        transportType: "Private Vehicle (Etios / Innova / Tempo Traveller)",
        mealPlan: "MAP (Breakfast & Dinner)",
        inclusions: CHARDHAM_INCLUSIONS,
        exclusions: CHARDHAM_EXCLUSIONS,
        seasonalPricesJson: {
          basis: "MAP Twin Sharing Per Person (INR, + 5% GST)",
          paxRates: {
            "2_pax_etios": 47000,
            "4_pax_etios": 37000,
            "6_pax_innova": 38000,
            "8_pax_tempo": 38000,
            "10_pax_tempo": 36000,
            "12_pax_tempo": 34000,
          },
          validity: "May 2027 – October 2027",
        },
        notes:
          "2 Pax (Etios): ₹47,000 | 4 Pax (Etios): ₹37,000 | 6 Pax (Innova): ₹38,000 | 8 Pax (Tempo): ₹38,000 | 10 Pax (Tempo): ₹36,000 | 12 Pax (Tempo): ₹34,000 (+5% GST)",
      },
      {
        name: "Deluxe (FIT)",
        code: "DELUXE",
        sortOrder: 1,
        isDefault: false,
        isActive: true,
        pricingMode: "PER_PERSON",
        currency: "INR",
        adultPrice: 56000,
        twinSharingPrice: 56000,
        startingPrice: 42000,
        taxPercent: 5,
        hotelCategory: "Deluxe",
        hotelNames: [
          "Rigveda Resort / Camp Nirvana (Barkot)",
          "Shiv Parivar Resort / Akash Ganga (Uttarkashi)",
          "Villa Aadhya / Chardham Camp (Guptkashi)",
          "Bikaner House / Similar (Kedarnath)",
          "Sarovar Portico / Badri Ville Resort (Badrinath)",
          "Riverside Resort / Samrat Resort (Rudraprayag/Srinagar)",
        ],
        transportType: "Private Vehicle (Etios / Innova / Tempo Traveller)",
        mealPlan: "MAP (Breakfast & Dinner)",
        inclusions: CHARDHAM_INCLUSIONS,
        exclusions: CHARDHAM_EXCLUSIONS,
        seasonalPricesJson: {
          basis: "MAP Twin Sharing Per Person (INR, + 5% GST)",
          paxRates: {
            "2_pax_etios": 56000,
            "4_pax_etios": 45000,
            "6_pax_innova": 45000,
            "8_pax_tempo": 46000,
            "10_pax_tempo": 44000,
            "12_pax_tempo": 42000,
          },
          validity: "May 2027 – October 2027",
        },
        notes:
          "2 Pax (Etios): ₹56,000 | 4 Pax (Etios): ₹45,000 | 6 Pax (Innova): ₹45,000 | 8 Pax (Tempo): ₹46,000 | 10 Pax (Tempo): ₹44,000 | 12 Pax (Tempo): ₹42,000 (+5% GST)",
      },
    ],
    accommodations: [
      { hotelName: "Hotel Anchal / Shivlinga Resort (Reg) | Rigveda Resort / Camp Nirvana (Dlx)", destination: "Barkot", nightsCount: 2, mealPlan: "MAP", sortOrder: 0 },
      { hotelName: "Hotel Devlok / Shivaay (Reg) | Shiv Parivar Resort / Akash Ganga (Dlx)", destination: "Uttarkashi", nightsCount: 2, mealPlan: "MAP", sortOrder: 1 },
      { hotelName: "Hotel Kedar Valley / Himalayan Comforts (Reg) | Villa Aadhya / Chardham Camp (Dlx)", destination: "Guptkashi", nightsCount: 2, mealPlan: "MAP", sortOrder: 2 },
      { hotelName: "Punjab Sindh Awas / Similar (Reg) | Bikaner House / Similar (Dlx)", destination: "Kedarnath", nightsCount: 1, mealPlan: "MAP", sortOrder: 3 },
      { hotelName: "Hotel Narayan Palace / Yoga Resort (Reg) | Sarovar Portico / Badri Ville Resort (Dlx)", destination: "Badrinath", nightsCount: 1, mealPlan: "MAP", sortOrder: 4 },
      { hotelName: "Hotel Monal Resort / Shangrila (Reg) | Riverside Resort / Samrat Resort (Dlx)", destination: "Rudraprayag / Srinagar", nightsCount: 1, mealPlan: "MAP", sortOrder: 5 },
    ],
    itineraries: [
      { dayNumber: 1, title: "Haridwar / Dehradun – Barkot (185 km / ~6 hrs)", startLocation: "Haridwar / Dehradun", destination: "Barkot", description: "Pickup from Haridwar Railway Station or Dehradun Airport and drive to Barkot via Mussoorie & Kempty Falls. Dinner & overnight stay at Barkot.", activities: ["Transfer to Barkot", "En-route Kempty Falls"], sightseeing: ["Kempty Falls"], mealsIncluded: "Dinner", stayDestination: "Barkot", overnightStay: "Barkot", travelDistance: "185 km", travelTime: "6 hrs", isArrivalDay: true, isDepartureDay: false },
      { dayNumber: 2, title: "Barkot – Yamunotri – Barkot", startLocation: "Barkot", destination: "Yamunotri", description: "Drive to Janki Chatti and trek 6 km each way to Yamunotri Temple. Perform Surya Kund dip, Pooja & Darshan, and return to Barkot.", activities: ["Yamunotri Trek", "Temple Darshan"], sightseeing: ["Yamunotri Temple", "Surya Kund"], mealsIncluded: "Breakfast & Dinner", stayDestination: "Barkot", overnightStay: "Barkot", travelDistance: "72 km drive + 12 km trek", travelTime: "Full Day", isArrivalDay: false, isDepartureDay: false },
      { dayNumber: 3, title: "Barkot – Uttarkashi (85 km / ~4 hrs)", startLocation: "Barkot", destination: "Uttarkashi", description: "Drive to Uttarkashi. Check in and visit Kashi Vishwanath Temple & Shakti Temple. Dinner & overnight stay.", activities: ["Uttarkashi Temple visit"], sightseeing: ["Kashi Vishwanath Temple", "Shakti Temple"], mealsIncluded: "Breakfast & Dinner", stayDestination: "Uttarkashi", overnightStay: "Uttarkashi", travelDistance: "85 km", travelTime: "4 hrs", isArrivalDay: false, isDepartureDay: false },
      { dayNumber: 4, title: "Uttarkashi – Gangotri – Uttarkashi", startLocation: "Uttarkashi", destination: "Gangotri", description: "Excursion to Gangotri Temple via Harsil Valley. Holy dip in Bhagirathi River, Darshan & return to Uttarkashi.", activities: ["Gangotri Darshan"], sightseeing: ["Gangotri Temple", "Harsil Valley"], mealsIncluded: "Breakfast & Dinner", stayDestination: "Uttarkashi", overnightStay: "Uttarkashi", travelDistance: "200 km round trip", travelTime: "8 hrs", isArrivalDay: false, isDepartureDay: false },
      { dayNumber: 5, title: "Uttarkashi – Guptkashi (220 km / ~8–9 hrs)", startLocation: "Uttarkashi", destination: "Guptkashi", description: "Scenic drive to Guptkashi along Tehri Dam and Mandakini valley. Overnight stay at Guptkashi.", activities: ["Drive via Tehri Dam"], sightseeing: ["Tehri Lake view", "Ardh Narishwar Temple"], mealsIncluded: "Breakfast & Dinner", stayDestination: "Guptkashi", overnightStay: "Guptkashi", travelDistance: "220 km", travelTime: "8–9 hrs", isArrivalDay: false, isDepartureDay: false },
      { dayNumber: 6, title: "Guptkashi – Kedarnath", startLocation: "Guptkashi", destination: "Kedarnath", description: "Drive to Sonprayag/Gaurikund and trek 16 km (or helicopter/pony at own cost) to Kedarnath Dham. Evening Aarti & overnight stay at Kedarnath.", activities: ["Kedarnath Trek", "Evening Aarti"], sightseeing: ["Shri Kedarnath Temple"], mealsIncluded: "Breakfast & Dinner", stayDestination: "Kedarnath", overnightStay: "Kedarnath", travelDistance: "30 km drive + 16 km trek", travelTime: "Full Day", isArrivalDay: false, isDepartureDay: false },
      { dayNumber: 7, title: "Kedarnath – Guptkashi", startLocation: "Kedarnath", destination: "Guptkashi", description: "Morning Darshan at Kedarnath Temple, trek down to Sonprayag and drive back to Guptkashi for overnight stay.", activities: ["Morning Darshan", "Return trek"], sightseeing: ["Kedarnath Temple"], mealsIncluded: "Breakfast & Dinner", stayDestination: "Guptkashi", overnightStay: "Guptkashi", travelDistance: "16 km trek + 30 km drive", travelTime: "Full Day", isArrivalDay: false, isDepartureDay: false },
      { dayNumber: 8, title: "Guptkashi – Badrinath (190 km / ~7–8 hrs)", startLocation: "Guptkashi", destination: "Badrinath", description: "Drive to Badrinath via Joshimath. Take Tapt Kund holy bath and attend evening Darshan at Shri Badrinath Temple.", activities: ["Tapt Kund bath", "Badrinath Darshan"], sightseeing: ["Badrinath Temple", "Tapt Kund"], mealsIncluded: "Breakfast & Dinner", stayDestination: "Badrinath", overnightStay: "Badrinath", travelDistance: "190 km", travelTime: "7–8 hrs", isArrivalDay: false, isDepartureDay: false },
      { dayNumber: 9, title: "Badrinath – Mana Village – Rudraprayag / Srinagar", startLocation: "Badrinath", destination: "Rudraprayag / Srinagar", description: "Morning Darshan & Mana Village visit (Vyas Gufa, Bhim Pul), then drive to Rudraprayag/Srinagar for overnight stay.", activities: ["Mana Village excursion"], sightseeing: ["Mana Village", "Vyas Gufa", "Bhim Pul"], mealsIncluded: "Breakfast & Dinner", stayDestination: "Rudraprayag / Srinagar", overnightStay: "Rudraprayag / Srinagar", travelDistance: "160 km", travelTime: "6 hrs", isArrivalDay: false, isDepartureDay: false },
      { dayNumber: 10, title: "Rudraprayag / Srinagar – Haridwar / Dehradun Drop", startLocation: "Rudraprayag / Srinagar", destination: "Haridwar / Dehradun", description: "Drive back via Devprayag & Rishikesh for drop at Haridwar Railway Station or Dehradun Airport.", activities: ["En-route Devprayag & Rishikesh", "Departure Drop"], sightseeing: ["Devprayag Sangam", "Rishikesh"], mealsIncluded: "Breakfast", stayDestination: "Departure", overnightStay: "None", travelDistance: "160 km", travelTime: "5–6 hrs", isArrivalDay: false, isDepartureDay: true },
    ],
  },

  // 3. Glorious Odisha Tour (5N/6D)
  {
    destinationSlug: "odisha-india",
    slug: "glorious-odisha-tour-5n6d",
    title: "Glorious Odisha Tour — 5N/6D",
    destination: "Odisha",
    region: "East India",
    country: "India",
    stateOrRegion: "Odisha",
    locations: [
      "Bhubaneswar",
      "Dhauli",
      "Pipili",
      "Konark",
      "Puri",
      "Chilika Lake",
      "Gopalpur",
      "Chandragiri",
      "Taratarini",
    ],
    category: "Heritage & Pilgrimage",
    tourType: "PERSONAL",
    durationNights: 5,
    durationDays: 6,
    pickupLocation: "Bhubaneswar Airport",
    dropLocation: "Bhubaneswar Airport",
    departureCities: ["Bhubaneswar"],
    shortDescription:
      "5 Nights / 6 Days private Odisha cultural, coastal & temple journey covering Puri, Konark Sun Temple, Chilika Lake, Gopalpur, Chandragiri & Bhubaneswar.",
    overview:
      "Discover the essence of Odisha across 5 Nights / 6 Days: Dhauli Peace Pagoda, Pipili appliqué market, Shree Jagannath Temple in Puri, Irrawaddy dolphin spotting on Chilika Lake at Satapada, Gopalpur-on-Sea, Chandragiri Tibetan settlement, Maa Taratarini Shakti Peeth, Raghurajpur heritage craft village, Konark Sun Temple, and Bhubaneswar's ancient Kalinga temples.",
    highlights: [
      "Morning Darshan at Shree Jagannath Temple, Puri & Golden Beach",
      "Chilika Lake boat cruise at Satapada for Irrawaddy dolphins",
      "Gopalpur-on-Sea, Chandragiri Tibetan Monastery & Maa Taratarini Temple",
      "UNESCO Sun Temple at Konark & Raghurajpur Pattachitra Craft Village",
      "Bhubaneswar temples (Lingaraj, Mukteshwar, Rajarani) & Nandankanan / Khandagiri",
    ],
    bestTravelSeason: "Valid till 30th September 2026 (Excludes Blackout Dates)",
    suitableFor: ["Families", "Couples", "Cultural Travellers", "Pilgrims"],
    difficultyLevel: "Easy",
    heroImageUrl:
      "https://images.unsplash.com/photo-1590050752117-238cb0fb12b1?auto=format&fit=crop&w=1400&q=80",
    galleryImages: [
      "https://images.unsplash.com/photo-1590050752117-238cb0fb12b1?auto=format&fit=crop&w=1400&q=80",
    ],
    inclusions: ODISHA_COMMON_INCLUSIONS,
    exclusions: ODISHA_COMMON_EXCLUSIONS,
    importantNotes: ODISHA_COMMON_NOTES,
    currency: "INR",
    startingPrice: 11500,
    mealPlanSummaryJson: { plan: "CPAI", details: "Room + Daily Breakfast included" },
    transportSummaryJson: {
      modes: ["Dzire (2 Pax)", "Ertiga (4 Pax)", "Innova (6 Pax)", "Tempo Traveller (8-10 Pax)"],
    },
    policiesJson: ODISHA_POLICIES,
    seoJson: {
      sourcePdf: "GLORIOUS ODISHA TOUR (05 NIGHTS 06 DAYS) (1).pdf",
      packageType: "Private CPAI Package",
    },
    status: "PUBLISHED",
    featured: true,
    variants: buildOdishaVariants(
      {
        ECONOMY: { pax2: 18600, pax4: 14500, pax6: 12900, pax8: 12600, pax10: 11500, srs: 7200, extra: 4000, cnb: 2800 },
        STANDARD: { pax2: 21800, pax4: 17500, pax6: 15900, pax8: 15600, pax10: 14600, srs: 9900, extra: 4800, cnb: 3700 },
        DELUXE: { pax2: 24400, pax4: 20200, pax6: 18600, pax8: 18300, pax10: 17300, srs: 13000, extra: 6200, cnb: 5000 },
        PREMIUM: { pax2: 27200, pax4: 23000, pax6: 21300, pax8: 21000, pax10: 20000, srs: 15700, extra: 8800, cnb: 7100 },
      },
      {
        ECONOMY: ["Hotel Bensen (Puri)", "Gopalpur Resort (Gopalpur)", "Orange Hotel (Bhubaneswar)"],
        STANDARD: ["Koshal Hotel (Puri)", "Palm Regal Resort (Gopalpur)", "Saaj Premium (Bhubaneswar)"],
        DELUXE: ["Shakti Horizon (Puri)", "Swosti Palm Beach Resort (Gopalpur)", "Excellency Hotel (Bhubaneswar)"],
        PREMIUM: ["Empires Puri (Puri)", "Zone By Park (Gopalpur)", "Swosti Grand (Bhubaneswar)"],
      }
    ),
    accommodations: [
      { hotelName: "Hotel Bensen (Eco) / Koshal Hotel (Std) / Shakti Horizon (Dlx) / Empires (Prem)", destination: "Puri", nightsCount: 2, mealPlan: "CPAI", sortOrder: 0 },
      { hotelName: "Gopalpur Resort (Eco) / Palm Regal (Std) / Swosti Palm Beach (Dlx) / Zone By Park (Prem)", destination: "Gopalpur", nightsCount: 2, mealPlan: "CPAI", sortOrder: 1 },
      { hotelName: "Orange Hotel (Eco) / Saaj Premium (Std) / Excellency Hotel (Dlx) / Swosti Grand (Prem)", destination: "Bhubaneswar", nightsCount: 1, mealPlan: "CPAI", sortOrder: 2 },
    ],
    itineraries: [
      { dayNumber: 1, title: "Arrival Bhubaneswar – Dhauli – Pipili – Puri", startLocation: "Bhubaneswar", destination: "Puri", description: "Arrival at Bhubaneswar Airport and transfer to Puri via Dhauli Peace Pagoda, Ashokan Rock Edicts & Pipili Applique Market. Evening free on Puri Golden Beach. Overnight stay at Puri.", activities: ["Airport pickup & garlanding", "Golden Beach evening"], sightseeing: ["Dhauli Peace Pagoda", "Pipili Applique Market", "Puri Golden Beach"], mealsIncluded: "None (Check-in)", stayDestination: "Puri", overnightStay: "Puri", isArrivalDay: true, isDepartureDay: false },
      { dayNumber: 2, title: "Puri Darshan – Chilika Lake (Satapada) – Alarnath", startLocation: "Puri", destination: "Puri", description: "Morning darshan at Shree Jagannath Temple (Hindus only inside main premises), Gundicha Temple, Loknath Temple & Narendra Tank. Afternoon excursion to Satapada on Chilika Lake for dolphin boat cruise (own cost) and Alarnath Temple. Overnight stay at Puri.", activities: ["Jagannath Temple Darshan", "Chilika dolphin excursion"], sightseeing: ["Shree Jagannath Temple", "Satapada Chilika Lake", "Alarnath Temple"], mealsIncluded: "Breakfast", stayDestination: "Puri", overnightStay: "Puri", isArrivalDay: false, isDepartureDay: false },
      { dayNumber: 3, title: "Puri – Barkul (Chilika) – Taratarini – Gopalpur", startLocation: "Puri", destination: "Gopalpur", description: "After breakfast, check out and drive to Gopalpur-on-Sea. En route visit Barkul on Chilika Lake (Maa Kalijai Temple boat trip optional) and Maa Taratarini Shakti Peeth Temple. Evening free at Gopalpur beach. Overnight stay at Gopalpur.", activities: ["Drive to Gopalpur", "Beach leisure"], sightseeing: ["Barkul Chilika Lake", "Maa Taratarini Temple", "Gopalpur Beach"], mealsIncluded: "Breakfast", stayDestination: "Gopalpur", overnightStay: "Gopalpur", isArrivalDay: false, isDepartureDay: false },
      { dayNumber: 4, title: "Gopalpur – Chandragiri Tibetan Settlement – Taptapani – Gopalpur", startLocation: "Gopalpur", destination: "Gopalpur", description: "Excursion to Chandragiri Tibetan Settlement (Padmasambhava Mahavihara Monastery) and Taptapani Hot Sulphur Springs. Return to Gopalpur for overnight stay.", activities: ["Chandragiri Monastery visit", "Taptapani Hot Springs"], sightseeing: ["Chandragiri Monastery", "Taptapani Hot Springs"], mealsIncluded: "Breakfast", stayDestination: "Gopalpur", overnightStay: "Gopalpur", isArrivalDay: false, isDepartureDay: false },
      { dayNumber: 5, title: "Gopalpur – Raghurajpur – Konark – Bhubaneswar", startLocation: "Gopalpur", destination: "Bhubaneswar", description: "Drive to Bhubaneswar via Raghurajpur Heritage Craft Village (Pattachitra), Ramachandi Temple, Chandrabhaga Beach, and UNESCO Konark Sun Temple. Check in at Bhubaneswar & evening free for shopping.", activities: ["Craft village tour", "Konark Sun Temple visit"], sightseeing: ["Raghurajpur", "Konark Sun Temple", "Chandrabhaga Beach"], mealsIncluded: "Breakfast", stayDestination: "Bhubaneswar", overnightStay: "Bhubaneswar", isArrivalDay: false, isDepartureDay: false },
      { dayNumber: 6, title: "Bhubaneswar Sightseeing & Departure", startLocation: "Bhubaneswar", destination: "Bhubaneswar Airport", description: "After breakfast, visit Nandankanan Zoological Park (closed Mondays) or Kalabhoomi Craft Museum, Khandagiri & Udayagiri Jain Caves, and Lingaraj, Mukteshwar & Rajarani Temples. Transfer to Bhubaneswar Airport for departure.", activities: ["Temple & heritage tour", "Airport departure transfer"], sightseeing: ["Lingaraj Temple", "Mukteshwar Temple", "Rajarani Temple", "Khandagiri & Udayagiri Caves"], mealsIncluded: "Breakfast", stayDestination: "Departure", overnightStay: "None", isArrivalDay: false, isDepartureDay: true },
    ],
  },

  // 4. Golden Triangle with Chilika Lake Tour (4N/5D)
  {
    destinationSlug: "odisha-india",
    slug: "golden-triangle-with-chilika-lake-4n5d",
    title: "Golden Triangle with Chilika Lake Tour — 4N/5D",
    destination: "Odisha",
    region: "East India",
    country: "India",
    stateOrRegion: "Odisha",
    locations: [
      "Bhubaneswar",
      "Dhauli",
      "Pipili",
      "Konark",
      "Puri",
      "Chilika Lake",
      "Satapada",
      "Raghurajpur",
    ],
    category: "Heritage & Pilgrimage",
    tourType: "PERSONAL",
    durationNights: 4,
    durationDays: 5,
    pickupLocation: "Bhubaneswar Airport",
    dropLocation: "Bhubaneswar Airport",
    departureCities: ["Bhubaneswar"],
    shortDescription:
      "Classic 4 Nights / 5 Days Odisha Golden Triangle (Bhubaneswar, Puri, Konark) plus Chilika Lake dolphin excursion at Satapada.",
    overview:
      "Experience Odisha's iconic Golden Triangle of Bhubaneswar, Puri, and Konark paired with Chilika Lake at Satapada over 4 Nights / 5 Days. Includes Dhauli Peace Pagoda, Shree Jagannath Temple, Raghurajpur Pattachitra village, Konark Sun Temple, Nandankanan Zoological Park, Kalabhoomi Crafts Museum, and Khandagiri & Udayagiri caves.",
    highlights: [
      "Odisha Golden Triangle: Bhubaneswar, Puri & Konark Sun Temple",
      "Chilika Lake (Satapada) excursion for Irrawaddy dolphins & Alarnath Temple",
      "Raghurajpur UNESCO Heritage Craft Village & Pipili appliqué work",
      "Nandankanan Zoo, Kalabhoomi Crafts Museum & Khandagiri–Udayagiri Caves",
      "4 hotel tiers (Economy to Premium) on CPAI basis with private AC vehicle",
    ],
    bestTravelSeason: "Valid till 30th September 2026 (Excludes Blackout Dates)",
    suitableFor: ["Families", "Couples", "First-Time Visitors", "Heritage Lovers"],
    difficultyLevel: "Easy",
    heroImageUrl:
      "https://images.unsplash.com/photo-1548013146-72479768bada?auto=format&fit=crop&w=1400&q=80",
    galleryImages: [
      "https://images.unsplash.com/photo-1548013146-72479768bada?auto=format&fit=crop&w=1400&q=80",
    ],
    inclusions: ODISHA_COMMON_INCLUSIONS,
    exclusions: ODISHA_COMMON_EXCLUSIONS,
    importantNotes: ODISHA_COMMON_NOTES,
    currency: "INR",
    startingPrice: 8700,
    mealPlanSummaryJson: { plan: "CPAI", details: "Room + Daily Breakfast included" },
    transportSummaryJson: {
      modes: ["Dzire (2 Pax)", "Ertiga (4 Pax)", "Innova (6 Pax)", "Tempo Traveller (8-10 Pax)"],
    },
    policiesJson: ODISHA_POLICIES,
    seoJson: {
      sourcePdf: "GOLDEN TRIANGLE WITH CHILIKA LAKE TOUR (04 NIGHTS 05 DAYS) (2).pdf",
      packageType: "Private CPAI Package",
    },
    status: "PUBLISHED",
    featured: false,
    variants: buildOdishaVariants(
      {
        ECONOMY: { pax2: 12500, pax4: 10400, pax6: 9400, pax8: 9400, pax10: 8700, srs: 5800, extra: 3000, cnb: 2000 },
        STANDARD: { pax2: 14600, pax4: 12700, pax6: 11700, pax8: 11700, pax10: 11000, srs: 8050, extra: 3900, cnb: 3000 },
        DELUXE: { pax2: 16900, pax4: 15000, pax6: 14000, pax8: 14000, pax10: 13300, srs: 10400, extra: 4800, cnb: 3850 },
        PREMIUM: { pax2: 18700, pax4: 16800, pax6: 15800, pax8: 15800, pax10: 18100, srs: 12200, extra: 7100, cnb: 5700 },
      },
      {
        ECONOMY: ["Hotel Bensen (Puri)", "Orange Hotel (Bhubaneswar)"],
        STANDARD: ["Koshal Hotel (Puri)", "Saaj Premium (Bhubaneswar)"],
        DELUXE: ["Shakti Horizon (Puri)", "Excellency Hotel (Bhubaneswar)"],
        PREMIUM: ["Empires Puri (Puri)", "Swosti Grand (Bhubaneswar)"],
      }
    ),
    accommodations: [
      { hotelName: "Hotel Bensen (Eco) / Koshal Hotel (Std) / Shakti Horizon (Dlx) / Empires (Prem)", destination: "Puri", nightsCount: 2, mealPlan: "CPAI", sortOrder: 0 },
      { hotelName: "Orange Hotel (Eco) / Saaj Premium (Std) / Excellency Hotel (Dlx) / Swosti Grand (Prem)", destination: "Bhubaneswar", nightsCount: 2, mealPlan: "CPAI", sortOrder: 1 },
    ],
    itineraries: [
      { dayNumber: 1, title: "Arrival Bhubaneswar – Dhauli – Pipili – Puri", startLocation: "Bhubaneswar", destination: "Puri", description: "Arrival at Bhubaneswar Airport & transfer to Puri visiting Dhauli Peace Pagoda, Ashokan Rock Edicts & Pipili Applique Market. Evening free on Golden Beach. Overnight stay at Puri.", activities: ["Airport pickup & garlanding", "Golden Beach walk"], sightseeing: ["Dhauli Peace Pagoda", "Pipili", "Puri Golden Beach"], mealsIncluded: "None (Check-in)", stayDestination: "Puri", overnightStay: "Puri", isArrivalDay: true, isDepartureDay: false },
      { dayNumber: 2, title: "Puri Darshan & Chilika Lake (Satapada) Excursion", startLocation: "Puri", destination: "Puri", description: "Morning darshan at Shree Jagannath Temple (Hindus only inside), Grand Road, Gundicha Temple, Loknath Temple & Narendra Tank. Excursion to Satapada on Chilika Lake for dolphin spotting & Alarnath Temple at Brahmagiri. Overnight stay at Puri.", activities: ["Jagannath Temple Darshan", "Chilika dolphin spotting"], sightseeing: ["Shree Jagannath Temple", "Satapada Chilika Lake", "Alarnath Temple"], mealsIncluded: "Breakfast", stayDestination: "Puri", overnightStay: "Puri", isArrivalDay: false, isDepartureDay: false },
      { dayNumber: 3, title: "Puri – Raghurajpur – Konark – Bhubaneswar", startLocation: "Puri", destination: "Bhubaneswar", description: "After early breakfast, drive to Bhubaneswar visiting Raghurajpur Heritage Craft Village, Ramachandi Temple, Chandrabhaga Beach & UNESCO Sun Temple at Konark. Check in at Bhubaneswar; rest of the day free for shopping.", activities: ["Craft village tour", "Konark Sun Temple visit"], sightseeing: ["Raghurajpur", "Konark Sun Temple", "Chandrabhaga Beach"], mealsIncluded: "Breakfast", stayDestination: "Bhubaneswar", overnightStay: "Bhubaneswar", isArrivalDay: false, isDepartureDay: false },
      { dayNumber: 4, title: "Bhubaneswar Full-Day Sightseeing", startLocation: "Bhubaneswar", destination: "Bhubaneswar", description: "Morning visit to Nandankanan Zoological Park (closed Monday & Govt. Holidays). After lunch visit Kalabhoomi Craft Museum (closed Monday & Govt. Holidays), Khandagiri & Udayagiri Jain Rock Cut Caves, and evening Shree Ram Mandir. Overnight stay at Bhubaneswar.", activities: ["Zoo & museum tour", "Jain rock-cut caves"], sightseeing: ["Nandankanan Zoo", "Kalabhoomi Museum", "Khandagiri & Udayagiri Caves"], mealsIncluded: "Breakfast", stayDestination: "Bhubaneswar", overnightStay: "Bhubaneswar", isArrivalDay: false, isDepartureDay: false },
      { dayNumber: 5, title: "Bhubaneswar Temple Tour & Departure", startLocation: "Bhubaneswar", destination: "Bhubaneswar Airport", description: "After leisurely breakfast, check out and visit Parshurameshwar, Mukteshwar, Rajarani & Lingaraj Temple (Non-Hindus not allowed inside). Departure transfer to Bhubaneswar Airport.", activities: ["Temple heritage tour", "Airport departure transfer"], sightseeing: ["Parshurameshwar", "Mukteshwar", "Rajarani", "Lingaraj Temple"], mealsIncluded: "Breakfast", stayDestination: "Departure", overnightStay: "None", isArrivalDay: false, isDepartureDay: true },
    ],
  },

  // 5. Jagannath Darshan with Shakti Peeth Tour (5N/6D)
  {
    destinationSlug: "odisha-india",
    slug: "jagannath-darshan-shakti-peeth-5n6d",
    title: "Jagannath Darshan with Shakti Peeth Tour — 5N/6D",
    destination: "Odisha",
    region: "East India",
    country: "India",
    stateOrRegion: "Odisha",
    locations: [
      "Bhubaneswar",
      "Dhauli",
      "Pipili",
      "Konark",
      "Puri",
      "Chilika Lake",
      "Gopalpur",
      "Jajpur",
    ],
    category: "Pilgrimage & Spiritual",
    tourType: "PERSONAL",
    durationNights: 5,
    durationDays: 6,
    pickupLocation: "Bhubaneswar Airport",
    dropLocation: "Bhubaneswar Airport",
    departureCities: ["Bhubaneswar"],
    shortDescription:
      "5 Nights / 6 Days sacred Vaishnavite & Shakti Peeth yatra covering Jagannath Puri, Maa Bimala, Maa Taratarini, Biraja Devi (Jajpur), and 64 Yogini Temple.",
    overview:
      "A deeply spiritual 5 Nights / 6 Days pilgrimage uniting Odisha's Char Dham shrine at Shree Jagannath Temple (and Maa Bimala Shakti Peeth inside the complex) with Maa Taratarini Shakti Peeth on the Kumari hills, Biraja/Girija Devi Shakti Peeth at Jajpur, Chhatia Bata, and the 9th-century Chausathi Yogini Temple at Hirapur, alongside Konark and Chilika Lake.",
    highlights: [
      "Shree Jagannath Temple & Maa Bimala Shakti Peeth in Puri",
      "Maa Taratarini Shakti Peeth (Kumari Hills) & Biraja Devi Shakti Peeth (Jajpur)",
      "Chausathi (64) Yogini Temple at Hirapur & Chhatia Bata",
      "Barkul Chilika Lake (Maa Kalijai island) & Gopalpur-on-Sea",
      "UNESCO Konark Sun Temple, Raghurajpur, Kalabhoomi & Bhubaneswar temples",
    ],
    bestTravelSeason: "Valid till 30th September 2026 (Excludes Blackout Dates)",
    suitableFor: ["Pilgrims", "Families", "Senior Citizens", "Spiritual Seekers"],
    difficultyLevel: "Easy",
    heroImageUrl:
      "https://images.unsplash.com/photo-1590050752117-238cb0fb12b1?auto=format&fit=crop&w=1400&q=80",
    galleryImages: [
      "https://images.unsplash.com/photo-1590050752117-238cb0fb12b1?auto=format&fit=crop&w=1400&q=80",
    ],
    inclusions: ODISHA_COMMON_INCLUSIONS,
    exclusions: ODISHA_COMMON_EXCLUSIONS,
    importantNotes: ODISHA_COMMON_NOTES,
    currency: "INR",
    startingPrice: 11500,
    mealPlanSummaryJson: { plan: "CPAI", details: "Room + Daily Breakfast included" },
    transportSummaryJson: {
      modes: ["Dzire (2 Pax)", "Ertiga (4 Pax)", "Innova (6 Pax)", "Tempo Traveller (8-10 Pax)"],
    },
    policiesJson: ODISHA_POLICIES,
    seoJson: {
      sourcePdf: "JAGANNATH DARSHAN & SHAKTI PEETH TOUR (05 NIGHTS 06 DAYS) (1).pdf",
      packageType: "Private CPAI Package",
    },
    status: "PUBLISHED",
    featured: false,
    variants: buildOdishaVariants(
      {
        ECONOMY: { pax2: 18600, pax4: 14500, pax6: 12900, pax8: 12600, pax10: 11500, srs: 7200, extra: 4000, cnb: 2800 },
        STANDARD: { pax2: 21800, pax4: 17500, pax6: 15900, pax8: 15600, pax10: 14600, srs: 9900, extra: 4800, cnb: 3700 },
        DELUXE: { pax2: 24400, pax4: 20200, pax6: 18600, pax8: 18300, pax10: 17300, srs: 13000, extra: 6200, cnb: 5000 },
        PREMIUM: { pax2: 27200, pax4: 23000, pax6: 21300, pax8: 21000, pax10: 20000, srs: 15700, extra: 8800, cnb: 7100 },
      },
      {
        ECONOMY: ["Hotel Bensen (Puri)", "Gopalpur Resort (Gopalpur)", "Orange Hotel (Bhubaneswar)"],
        STANDARD: ["Koshal Hotel (Puri)", "Palm Regal Resort (Gopalpur)", "Saaj Premium (Bhubaneswar)"],
        DELUXE: ["Shakti Horizon (Puri)", "Swosti Palm Beach Resort (Gopalpur)", "Excellency Hotel (Bhubaneswar)"],
        PREMIUM: ["Empires Puri (Puri)", "Zone By Park (Gopalpur)", "Swosti Grand (Bhubaneswar)"],
      }
    ),
    accommodations: [
      { hotelName: "Hotel Bensen (Eco) / Koshal Hotel (Std) / Shakti Horizon (Dlx) / Empires (Prem)", destination: "Puri", nightsCount: 2, mealPlan: "CPAI", sortOrder: 0 },
      { hotelName: "Gopalpur Resort (Eco) / Palm Regal (Std) / Swosti Palm Beach (Dlx) / Zone By Park (Prem)", destination: "Gopalpur", nightsCount: 1, mealPlan: "CPAI", sortOrder: 1 },
      { hotelName: "Orange Hotel (Eco) / Saaj Premium (Std) / Excellency Hotel (Dlx) / Swosti Grand (Prem)", destination: "Bhubaneswar", nightsCount: 2, mealPlan: "CPAI", sortOrder: 2 },
    ],
    itineraries: [
      { dayNumber: 1, title: "Arrival Bhubaneswar – Dhauli – Pipili – Sakhigopal – Puri", startLocation: "Bhubaneswar", destination: "Puri", description: "Morning arrival at Bhubaneswar Airport & transfer to Puri visiting Dhauli Peace Pagoda, Pipili Applique Market & Sakhigopal Temple. Evening free at Puri Golden Beach. Overnight stay at Puri.", activities: ["Airport pickup & garlanding", "Sakhigopal Darshan"], sightseeing: ["Dhauli Peace Pagoda", "Pipili", "Sakhigopal Temple", "Puri Golden Beach"], mealsIncluded: "None (Check-in)", stayDestination: "Puri", overnightStay: "Puri", isArrivalDay: true, isDepartureDay: false },
      { dayNumber: 2, title: "Puri Darshan – Raghurajpur – Konark Sun Temple – Puri", startLocation: "Puri", destination: "Puri", description: "Morning Darshan at Shree Jagannath Temple & Maa Bimala Shakti Peeth (Hindus only inside). After breakfast, excursion to Raghurajpur Craft Village, Ramachandi Temple, Chandrabhaga Beach & UNESCO Konark Sun Temple. Overnight stay at Puri.", activities: ["Jagannath & Maa Bimala Darshan", "Konark excursion"], sightseeing: ["Shree Jagannath Temple", "Raghurajpur", "Konark Sun Temple", "Chandrabhaga Beach"], mealsIncluded: "Breakfast", stayDestination: "Puri", overnightStay: "Puri", isArrivalDay: false, isDepartureDay: false },
      { dayNumber: 3, title: "Puri – Barkul (Chilika) – Taratarini Shakti Peeth – Gopalpur", startLocation: "Puri", destination: "Gopalpur", description: "Drive to Gopalpur-on-Sea via Barkul on Chilika Lake (boat to Maa Kalijai Temple island) and Maa Taratarini Shakti Peeth Temple on Kumari hills. Evening free on Gopalpur beach. Overnight stay at Gopalpur.", activities: ["Chilika boat excursion", "Taratarini Shakti Peeth Darshan"], sightseeing: ["Barkul Chilika Lake", "Maa Kalijai Temple", "Maa Taratarini Temple", "Gopalpur Beach"], mealsIncluded: "Breakfast", stayDestination: "Gopalpur", overnightStay: "Gopalpur", isArrivalDay: false, isDepartureDay: false },
      { dayNumber: 4, title: "Gopalpur – Bhubaneswar Local Sightseeing", startLocation: "Gopalpur", destination: "Bhubaneswar", description: "Early morning beach sunrise. Drive to Bhubaneswar visiting Kalabhoomi Craft Museum (closed Mon/Holidays) & Khandagiri–Udayagiri Jain Caves. Late afternoon temple tour: Parshurameshwar, Mukteshwar, Rajarani, Kedargouri, Brahmeshwar, Bhaskareshwar & Lingaraj Temple (Hindus only inside). Overnight stay at Bhubaneswar.", activities: ["Museums & Jain caves", "Bhubaneswar temple circuit"], sightseeing: ["Kalabhoomi Museum", "Khandagiri & Udayagiri", "Lingaraj Temple", "Mukteshwar Temple"], mealsIncluded: "Breakfast", stayDestination: "Bhubaneswar", overnightStay: "Bhubaneswar", isArrivalDay: false, isDepartureDay: false },
      { dayNumber: 5, title: "Bhubaneswar – Biraja / Girija Devi Shakti Peeth (Jajpur) – Bhubaneswar", startLocation: "Bhubaneswar", destination: "Bhubaneswar", description: "After breakfast, excursion to Biraja / Girija Devi Shakti Peeth Temple at Jajpur. After lunch return to Bhubaneswar visiting Chhatia Bata Shree Jagannath Temple. Evening free for shopping. Overnight stay at Bhubaneswar.", activities: ["Biraja Devi Shakti Peeth Darshan", "Chhatia Bata visit"], sightseeing: ["Biraja Devi Temple", "Chhatia Bata Temple"], mealsIncluded: "Breakfast", stayDestination: "Bhubaneswar", overnightStay: "Bhubaneswar", isArrivalDay: false, isDepartureDay: false },
      { dayNumber: 6, title: "64 Yogini Temple & Departure Transfer", startLocation: "Bhubaneswar", destination: "Bhubaneswar Airport", description: "After breakfast, check out and visit the 9th-century Chausathi (64) Yogini Temple at Hirapur. Transfer to Bhubaneswar Airport for onward flight.", activities: ["64 Yogini Temple visit", "Airport departure transfer"], sightseeing: ["Chausathi Yogini Temple"], mealsIncluded: "Breakfast", stayDestination: "Departure", overnightStay: "None", isArrivalDay: false, isDepartureDay: true },
    ],
  },

  // 6. Odisha Heritage & Nature Tour (4N/5D)
  {
    destinationSlug: "odisha-india",
    slug: "odisha-heritage-nature-tour-4n5d",
    title: "Odisha Heritage & Nature Tour — 4N/5D",
    destination: "Odisha",
    region: "East India",
    country: "India",
    stateOrRegion: "Odisha",
    locations: [
      "Bhubaneswar",
      "Bhitarkanika",
      "Dhauli",
      "Konark",
      "Puri",
      "Chilika Lake",
      "Pipili",
    ],
    category: "Nature & Heritage",
    tourType: "PERSONAL",
    durationNights: 4,
    durationDays: 5,
    pickupLocation: "Bhubaneswar Airport / Railway Station",
    dropLocation: "Bhubaneswar Airport / Railway Station",
    departureCities: ["Bhubaneswar"],
    shortDescription:
      "4 Nights / 5 Days wildlife, heritage & coastal Odisha tour combining Bhitarkanika National Park mangrove boat safari with Konark, Puri & Chilika Lake.",
    overview:
      "Blend Odisha's rich wildlife and ancient Kalinga heritage in 4 Nights / 5 Days: explore Kalabhoomi Crafts Museum and Khandagiri–Udayagiri Caves in Bhubaneswar, cruise through Bhitarkanika National Park's mangrove creeks to spot saltwater crocodiles, visit Dhauli Peace Pagoda and Konark Sun Temple, seek blessings at Puri Jagannath Temple, and take a dolphin boat cruise at Chilika Lake (Satapada).",
    highlights: [
      "Bhitarkanika National Park mangrove boat safari & Crocodile Breeding Centre",
      "Kalabhoomi Crafts Museum & 2nd-century BCE Khandagiri–Udayagiri Caves",
      "Dhauli Peace Pagoda, UNESCO Konark Sun Temple & Chandrabhaga Beach",
      "Shree Jagannath Temple, Golden Beach & Chilika Lake dolphin cruise",
      "Pipili appliqué village & Bhubaneswar's ancient temples",
    ],
    bestTravelSeason: "Valid till 30th September 2026 (Excludes Blackout Dates)",
    suitableFor: ["Nature Lovers", "Families", "Wildlife Enthusiasts", "Heritage Travellers"],
    difficultyLevel: "Easy",
    heroImageUrl:
      "https://images.unsplash.com/photo-1548013146-72479768bada?auto=format&fit=crop&w=1400&q=80",
    galleryImages: [
      "https://images.unsplash.com/photo-1548013146-72479768bada?auto=format&fit=crop&w=1400&q=80",
    ],
    inclusions: ODISHA_COMMON_INCLUSIONS,
    exclusions: ODISHA_COMMON_EXCLUSIONS,
    importantNotes: [
      ...ODISHA_COMMON_NOTES,
      "Note: Day 02 itinerary includes an overnight stay at Bhitarkanika; the supplier cost sheet lists Puri (2N) + Bhubaneswar (2N) base hotels—Bhitarkanika eco-lodge arrangement is confirmed at booking.",
    ],
    currency: "INR",
    startingPrice: 8700,
    mealPlanSummaryJson: { plan: "CPAI", details: "Room + Daily Breakfast included" },
    transportSummaryJson: {
      modes: ["Dzire (2 Pax)", "Ertiga (4 Pax)", "Innova (6 Pax)", "Tempo Traveller (8-10 Pax)"],
    },
    policiesJson: ODISHA_POLICIES,
    seoJson: {
      sourcePdf: "ODISHA HERITAGE & NATURE TOUR (04 NIGHTS 05 DAYS).pdf",
      packageType: "Private CPAI Package",
    },
    status: "PUBLISHED",
    featured: false,
    variants: buildOdishaVariants(
      {
        ECONOMY: { pax2: 12500, pax4: 10400, pax6: 9400, pax8: 9400, pax10: 8700, srs: 5800, extra: 3000, cnb: 2000 },
        STANDARD: { pax2: 14600, pax4: 12700, pax6: 11700, pax8: 11700, pax10: 11000, srs: 8050, extra: 3900, cnb: 3000 },
        DELUXE: { pax2: 16900, pax4: 15000, pax6: 14000, pax8: 14000, pax10: 13300, srs: 10400, extra: 4800, cnb: 3850 },
        PREMIUM: { pax2: 18700, pax4: 16800, pax6: 15800, pax8: 15800, pax10: 18100, srs: 12200, extra: 7100, cnb: 5700 },
      },
      {
        ECONOMY: ["Hotel Bensen (Puri)", "Orange Hotel (Bhubaneswar)"],
        STANDARD: ["Koshal Hotel (Puri)", "Saaj Premium (Bhubaneswar)"],
        DELUXE: ["Shakti Horizon (Puri)", "Excellency Hotel (Bhubaneswar)"],
        PREMIUM: ["Empires Puri (Puri)", "Swosti Grand (Bhubaneswar)"],
      }
    ),
    accommodations: [
      { hotelName: "Hotel Bensen (Eco) / Koshal Hotel (Std) / Shakti Horizon (Dlx) / Empires (Prem)", destination: "Puri", nightsCount: 2, mealPlan: "CPAI", sortOrder: 0 },
      { hotelName: "Orange Hotel (Eco) / Saaj Premium (Std) / Excellency Hotel (Dlx) / Swosti Grand (Prem)", destination: "Bhubaneswar", nightsCount: 2, mealPlan: "CPAI", notes: "Supplier hotel table lists 2N Puri + 2N Bhubaneswar; Day 2 itinerary includes Bhitarkanika overnight.", sortOrder: 1 },
    ],
    itineraries: [
      { dayNumber: 1, title: "Bhubaneswar Arrival & Local Sightseeing", startLocation: "Bhubaneswar", destination: "Bhubaneswar", description: "Arrival at Bhubaneswar Airport/Railway Station & transfer to hotel. Visit Kalabhoomi Crafts Museum and Khandagiri & Udayagiri Jain Rock-Cut Caves. Overnight stay at Bhubaneswar.", activities: ["Arrival transfer", "Museum & caves sightseeing"], sightseeing: ["Kalabhoomi Crafts Museum", "Khandagiri & Udayagiri Caves"], mealsIncluded: "None (Check-in)", stayDestination: "Bhubaneswar", overnightStay: "Bhubaneswar", isArrivalDay: true, isDepartureDay: false },
      { dayNumber: 2, title: "Bhubaneswar – Bhitarkanika National Park", startLocation: "Bhubaneswar", destination: "Bhitarkanika", description: "After early breakfast, drive to Bhitarkanika National Park. Enjoy mangrove boat safari to spot saltwater crocodiles and migratory birds, nature trek inside the sanctuary, and visit the Crocodile Breeding & Interpretation Centre. Overnight stay at Bhitarkanika.", activities: ["Mangrove boat safari", "Sanctuary nature trek"], sightseeing: ["Bhitarkanika National Park", "Crocodile Breeding Centre"], mealsIncluded: "Breakfast", stayDestination: "Bhitarkanika", overnightStay: "Bhitarkanika", isArrivalDay: false, isDepartureDay: false },
      { dayNumber: 3, title: "Bhitarkanika – Dhauli – Konark – Puri", startLocation: "Bhitarkanika", destination: "Puri", description: "After breakfast, drive to Puri en route visiting Dhauli Peace Pagoda, UNESCO Konark Sun Temple & Chandrabhaga Beach. Evening free at Puri Golden Beach. Overnight stay at Puri.", activities: ["Coastal heritage drive", "Golden Beach evening"], sightseeing: ["Dhauli Peace Pagoda", "Konark Sun Temple", "Chandrabhaga Beach", "Puri Golden Beach"], mealsIncluded: "Breakfast", stayDestination: "Puri", overnightStay: "Puri", isArrivalDay: false, isDepartureDay: false },
      { dayNumber: 4, title: "Puri Darshan – Satapada on Chilika Lake – Puri", startLocation: "Puri", destination: "Puri", description: "Early morning visit to Shree Jagannath Temple. After breakfast, excursion to Satapada on Chilika Lake for Irrawaddy dolphin boat cruise & islands. Return to Puri; evening free for leisure/shopping.", activities: ["Jagannath Temple Darshan", "Chilika dolphin cruise"], sightseeing: ["Shree Jagannath Temple", "Satapada Chilika Lake"], mealsIncluded: "Breakfast", stayDestination: "Puri", overnightStay: "Puri", isArrivalDay: false, isDepartureDay: false },
      { dayNumber: 5, title: "Puri – Pipili – Bhubaneswar Temples & Departure", startLocation: "Puri", destination: "Bhubaneswar", description: "Check out and drive to Bhubaneswar stopping at Pipili appliqué market. Visit Parshurameshwar, Mukteshwar, Rajarani & Lingaraj Temple (Hindus only inside). Free time for shopping if time permits, then transfer to Airport/Railway Station.", activities: ["Pipili craft stop", "Bhubaneswar temple tour", "Departure transfer"], sightseeing: ["Pipili Market", "Lingaraj Temple", "Rajarani Temple", "Mukteshwar Temple"], mealsIncluded: "Breakfast", stayDestination: "Departure", overnightStay: "None", isArrivalDay: false, isDepartureDay: true },
    ],
  },

  // 7. Shree Jagannath Darshan Tour (2N/3D)
  {
    destinationSlug: "odisha-india",
    slug: "shree-jagannath-darshan-tour-2n3d",
    title: "Shree Jagannath Darshan Tour — 2N/3D",
    destination: "Puri & Bhubaneswar, Odisha",
    region: "East India",
    country: "India",
    stateOrRegion: "Odisha",
    locations: [
      "Bhubaneswar",
      "Dhauli",
      "Pipili",
      "Raghurajpur",
      "Konark",
      "Puri",
      "Sakhigopal",
    ],
    category: "Pilgrimage & Spiritual",
    tourType: "PERSONAL",
    durationNights: 2,
    durationDays: 3,
    pickupLocation: "Bhubaneswar Airport",
    dropLocation: "Bhubaneswar Airport",
    departureCities: ["Bhubaneswar"],
    shortDescription:
      "Compact 2 Nights / 3 Days Puri Jagannath Dham weekend getaway covering Konark Sun Temple, Raghurajpur, Dhauli, Pipili & Bhubaneswar temples.",
    overview:
      "Ideal for a short 2 Nights / 3 Days spiritual getaway from Bhubaneswar to Puri: visit Dhauli Peace Pagoda and Pipili appliqué market on arrival, enjoy early morning Shree Jagannath Temple Darshan, Raghurajpur craft village & Konark Sun Temple on Day 2, and Sakhigopal Temple, Lingaraj Temple & Khandagiri–Udayagiri Caves before departure.",
    highlights: [
      "Early morning Darshan at Shree Jagannath Temple, Puri",
      "UNESCO World Heritage Konark Sun Temple & Chandrabhaga Beach",
      "Raghurajpur Pattachitra Craft Village & Pipili Applique Market",
      "Sakhigopal Temple, Lingaraj Temple & Khandagiri–Udayagiri Caves",
      "2 Nights comfortable Puri stay across 4 hotel tiers on CPAI basis",
    ],
    bestTravelSeason: "Valid till 30th September 2026 (Excludes Blackout Dates)",
    suitableFor: ["Weekend Travellers", "Families", "Pilgrims", "Senior Citizens"],
    difficultyLevel: "Easy",
    heroImageUrl:
      "https://images.unsplash.com/photo-1590050752117-238cb0fb12b1?auto=format&fit=crop&w=1400&q=80",
    galleryImages: [
      "https://images.unsplash.com/photo-1590050752117-238cb0fb12b1?auto=format&fit=crop&w=1400&q=80",
    ],
    inclusions: ODISHA_COMMON_INCLUSIONS,
    exclusions: ODISHA_COMMON_EXCLUSIONS,
    importantNotes: ODISHA_COMMON_NOTES,
    currency: "INR",
    startingPrice: 4700,
    mealPlanSummaryJson: { plan: "CPAI", details: "Room + Daily Breakfast included" },
    transportSummaryJson: {
      modes: ["Dzire (2 Pax)", "Ertiga (4 Pax)", "Innova (6 Pax)", "Tempo Traveller (8-10 Pax)"],
    },
    policiesJson: ODISHA_POLICIES,
    seoJson: {
      sourcePdf: "SHREE JAGANNATH TEMPLE TOUR (02 NIGHTS 03 DAYS).pdf",
      packageType: "Private CPAI Package",
    },
    status: "PUBLISHED",
    featured: false,
    variants: buildOdishaVariants(
      {
        ECONOMY: { pax2: 7300, pax4: 5900, pax6: 5300, pax8: 5200, pax10: 4700, srs: 2900, extra: 1500, cnb: 1100 },
        STANDARD: { pax2: 8500, pax4: 7000, pax6: 6500, pax8: 6300, pax10: 5900, srs: 4050, extra: 2000, cnb: 1500 },
        DELUXE: { pax2: 9600, pax4: 8200, pax6: 7600, pax8: 7500, pax10: 7000, srs: 5200, extra: 2500, cnb: 2000 },
        PREMIUM: { pax2: 10900, pax4: 9500, pax6: 8900, pax8: 8700, pax10: 8300, srs: 6500, extra: 3600, cnb: 3000 },
      },
      {
        ECONOMY: ["Naren Palace (Puri)"],
        STANDARD: ["A1 Lagoon, Puri (Puri)"],
        DELUXE: ["Lucky India (Puri)"],
        PREMIUM: ["Regenta Central (Puri)"],
      }
    ),
    accommodations: [
      { hotelName: "Naren Palace (Eco) / A1 Lagoon (Std) / Lucky India (Dlx) / Regenta Central (Prem)", destination: "Puri", nightsCount: 2, mealPlan: "CPAI", sortOrder: 0 },
    ],
    itineraries: [
      { dayNumber: 1, title: "Arrival Bhubaneswar – Dhauli – Pipili – Puri", startLocation: "Bhubaneswar", destination: "Puri", description: "Arrival at Bhubaneswar Airport & transfer to Puri visiting Dhauli Peace Pagoda, Ashokan Rock Edicts & Pipili Applique Market. Evening free on Puri Golden Beach. Overnight stay at Puri.", activities: ["Airport pickup & garlanding", "Golden Beach evening"], sightseeing: ["Dhauli Peace Pagoda", "Pipili", "Puri Golden Beach"], mealsIncluded: "None (Check-in)", stayDestination: "Puri", overnightStay: "Puri", isArrivalDay: true, isDepartureDay: false },
      { dayNumber: 2, title: "Puri – Raghurajpur – Konark – Puri", startLocation: "Puri", destination: "Puri", description: "Early morning Darshan at Shree Jagannath Temple (Non-Hindus not allowed inside). Excursion to Raghurajpur Craft Village, Ramachandi Temple, Chandrabhaga Beach & UNESCO Konark Sun Temple. Visit Sand Art Museum if time permits. Overnight stay at Puri.", activities: ["Jagannath Temple Darshan", "Konark & Raghurajpur excursion"], sightseeing: ["Shree Jagannath Temple", "Raghurajpur", "Konark Sun Temple", "Chandrabhaga Beach"], mealsIncluded: "Breakfast", stayDestination: "Puri", overnightStay: "Puri", isArrivalDay: false, isDepartureDay: false },
      { dayNumber: 3, title: "Puri – Sakhigopal – Bhubaneswar Sightseeing & Departure", startLocation: "Puri", destination: "Bhubaneswar Airport", description: "After leisurely breakfast, check out and drive to Bhubaneswar visiting Sakhigopal Temple on the way, Lingaraj Temple (Non-Hindus not allowed inside) & Khandagiri–Udayagiri Jain Caves. Drop at Bhubaneswar Airport.", activities: ["Sakhigopal & Bhubaneswar tour", "Airport departure transfer"], sightseeing: ["Sakhigopal Temple", "Lingaraj Temple", "Khandagiri & Udayagiri Caves"], mealsIncluded: "Breakfast", stayDestination: "Departure", overnightStay: "None", isArrivalDay: false, isDepartureDay: true },
    ],
  },
];

async function main() {
  const destMap = new Map();
  for (const dest of DESTINATIONS) {
    const upserted = await prisma.destination.upsert({
      where: { slug: dest.slug },
      update: {
        name: dest.name,
        country: dest.country,
        region: dest.region,
        isInternational: dest.isInternational,
        description: dest.description,
        coverImageUrl: dest.coverImageUrl,
        galleryImages: dest.galleryImages,
        featured: dest.featured,
        isActive: dest.isActive,
      },
      create: dest,
    });
    destMap.set(dest.slug, upserted.id);
    console.log(`Destination synced: ${upserted.slug} (${upserted.id})`);
  }

  for (const pkg of PACKAGES) {
    const destinationId = destMap.get(pkg.destinationSlug) || null;
    const {
      destinationSlug: _destSlug,
      variants,
      accommodations,
      itineraries,
      ...packageData
    } = pkg;

    const result = await prisma.$transaction(async (tx) => {
      const existing = await tx.package.findUnique({
        where: { slug: packageData.slug },
        select: { id: true },
      });

      const saved = existing
        ? await tx.package.update({
            where: { slug: packageData.slug },
            data: { ...packageData, destinationId, isDeleted: false, deletedAt: null },
          })
        : await tx.package.create({
            data: { ...packageData, destinationId },
          });

      await tx.packageVariant.deleteMany({ where: { packageId: saved.id } });
      await tx.packageItineraryDay.deleteMany({ where: { packageId: saved.id } });
      await tx.packageAccommodation.deleteMany({ where: { packageId: saved.id } });

      if (variants?.length) {
        await tx.packageVariant.createMany({
          data: variants.map((v) => ({ ...v, packageId: saved.id })),
        });
      }
      if (itineraries?.length) {
        await tx.packageItineraryDay.createMany({
          data: itineraries.map((d) => ({ ...d, packageId: saved.id })),
        });
      }
      if (accommodations?.length) {
        await tx.packageAccommodation.createMany({
          data: accommodations.map((a) => ({ ...a, packageId: saved.id })),
        });
      }

      return saved;
    });

    console.log(
      `Package synced: ${result.slug} | ${result.tourType} | ${result.status} | ₹${result.startingPrice} | variants=${variants.length} days=${itineraries.length} hotels=${accommodations.length}`
    );
  }

  const totalPublished = await prisma.package.count({
    where: { status: "PUBLISHED", isDeleted: false },
  });
  console.log(`Total PUBLISHED packages in DB: ${totalPublished}`);
}

main()
  .catch((err) => {
    console.error("Import failed:", err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
