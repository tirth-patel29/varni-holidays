import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

const DESTINATIONS = [
  {
    slug: "madhya-pradesh-india",
    name: "Madhya Pradesh",
    country: "India",
    region: "Central India",
    isInternational: false,
    description:
      "Tiger reserves and central Indian wilderness including Kanha National Park and Bandhavgarh National Park.",
    coverImageUrl:
      "https://images.unsplash.com/photo-1561731216-c3a4d99437d5?auto=format&fit=crop&w=1400&q=80",
    galleryImages: [
      "https://images.unsplash.com/photo-1561731216-c3a4d99437d5?auto=format&fit=crop&w=1400&q=80",
    ],
    featured: true,
    isActive: true,
  },
  {
    slug: "uttar-pradesh-india",
    name: "Uttar Pradesh",
    country: "India",
    region: "North India",
    isInternational: false,
    description:
      "Sacred Brajbhoomi temples of Mathura & Vrindavan paired with Agra's Taj Mahal & Agra Fort and Delhi heritage.",
    coverImageUrl:
      "https://images.unsplash.com/photo-1564507592333-c60657eea523?auto=format&fit=crop&w=1400&q=80",
    galleryImages: [
      "https://images.unsplash.com/photo-1564507592333-c60657eea523?auto=format&fit=crop&w=1400&q=80",
    ],
    featured: true,
    isActive: true,
  },
  {
    slug: "himachal-pradesh-india",
    name: "Himachal Pradesh",
    country: "India",
    region: "North India",
    isInternational: false,
    description:
      "Himalayan hill stations across Shimla, Kufri, Kasol, Manali, Solang Valley, Dharamshala, Dalhousie, Khajjiar, and Amritsar.",
    coverImageUrl:
      "https://images.unsplash.com/photo-1626621341517-bbf3d9990a23?auto=format&fit=crop&w=1400&q=80",
    galleryImages: [
      "https://images.unsplash.com/photo-1626621341517-bbf3d9990a23?auto=format&fit=crop&w=1400&q=80",
    ],
    featured: true,
    isActive: true,
  },
];

const HP_VALIDITY =
  "01 Jul 2026 – 30 Oct 2026 | 21 Nov 2026 – 19 Dec 2026 | 04 Jan 2027 – 31 Mar 2027";

const HP_COMMON_INCLUSIONS = [
  "Hotel accommodation on double sharing basis with Breakfast + Dinner (MAP)",
  "Private vehicle transfers & sightseeing as per tour itinerary (Ex-Chandigarh or Ex-Delhi)",
];

const HP_COMMON_EXCLUSIONS = [
  "5% GST extra on total amount",
  "Rohtang Pass, Manikaran, Atal Tunnel, Sissu, Naggar Castle & Chamba sightseeing (not included in base vehicle rates)",
  "AC & music system in vehicle will not operate in hill areas",
  "Entry tickets, adventure activities (rafting, paragliding, skiing), pony/yak rides & ropeway/union vehicle charges",
  "Personal expenses, lunches & anything not mentioned in inclusions",
];

const HP_COMMON_NOTES = [
  `Validity: ${HP_VALIDITY} (not valid on Long Weekends, Festive Holidays, Christmas & New Year)`,
  "Child below 06 years complimentary sharing same bed",
  "Payment Policy: 30% advance at cut-off date; balance 70% 3 days before tour start",
  "Cancellation Policy: 25% before 20 days; 50% within 15 days; 75% within 10 days; 100% within 07 days or No-Show",
  "Transportation charges may vary with fuel price hikes or tax changes and are subject to vehicle availability",
];

const HP_POLICIES = {
  validity: HP_VALIDITY,
  blackoutDates: "Long Weekends, Festive Holidays, Christmas & New Year",
  childPolicy: "Child below 06 years complimentary if sharing the same bed",
  paymentPolicy:
    "30% advance payment at cut-off date; balance 70% payment 03 days before tour starting",
  cancellationPolicy:
    "25% before 20 days prior to check-in; 50% within 15 days; 75% within 10 days; 100% within 07 days or No-Show",
};

function buildHimachalPackage({
  slug,
  title,
  durationNights,
  durationDays,
  locations,
  shortDescription,
  overview,
  highlights,
  featured,
  tierRates,
  hotelsByCity,
  vehicleRates,
  itineraries,
  extraNotes = [],
  sourceTab,
}) {
  const minDzireChd = vehicleRates.dzireChd;
  const minRoomRate = Math.min(...tierRates.map((t) => t.dblRoom));
  const minPerPerson2Pax = Math.round((minRoomRate + minDzireChd) / 2);

  const variants = tierRates.map((t, idx) => {
    const pp2Pax = Math.round((t.dblRoom + minDzireChd) / 2);
    const hotelNames = Object.entries(hotelsByCity).map(
      ([city, list]) => `${city}: ${list[idx]}`
    );
    return {
      name: t.name,
      code: t.code,
      sortOrder: idx,
      isDefault: idx === 0,
      isActive: true,
      pricingMode: "PER_PERSON",
      currency: "INR",
      adultPrice: pp2Pax,
      childPrice: t.cnm,
      twinSharingPrice: pp2Pax,
      startingPrice: pp2Pax,
      taxPercent: 5,
      hotelCategory: t.category,
      hotelNames,
      transportType:
        "Private Vehicle Ex-Chandigarh / Ex-Delhi (Dzire / Ertiga / Innova Crysta / Tempo)",
      mealPlan: "MAP (Breakfast + Dinner)",
      inclusions: HP_COMMON_INCLUSIONS,
      exclusions: HP_COMMON_EXCLUSIONS,
      seasonalPricesJson: {
        basis: "Room Double Sharing + Private Vehicle (INR, + 5% GST Extra)",
        roomCostDoubleSharing: t.dblRoom,
        extraAdult: t.extraAdult,
        childWithMattress: t.cwm,
        childWithoutMattress: t.cnm,
        vehicleRates,
        perPerson2PaxExChandigarhDzire: pp2Pax,
        validity: HP_VALIDITY,
      },
      notes: `Room (Dbl Sharing): ₹${t.dblRoom.toLocaleString("en-IN")} | Extra Adult: ₹${t.extraAdult.toLocaleString("en-IN")} | CWM: ₹${t.cwm.toLocaleString("en-IN")} | CNM: ₹${t.cnm.toLocaleString("en-IN")} | Vehicle Ex-Chd Dzire: ₹${vehicleRates.dzireChd.toLocaleString("en-IN")} / Ex-Delhi: ₹${vehicleRates.dzireDel.toLocaleString("en-IN")} (+5% GST extra)`,
    };
  });

  const accommodations = Object.entries(hotelsByCity).map(([city, list], idx) => ({
    hotelName: `3★ Std: ${list[0]} | 3★ Dlx: ${list[1]} | 4★ Dlx: ${list[5]} | 4.5★ Prem: ${list[10]}`,
    destination: city,
    nightsCount: city === "Shimla" ? 2 : city === "Manali" ? 3 : city === "Dalhousie" ? 2 : 1,
    mealPlan: "MAP (Breakfast + Dinner)",
    sortOrder: idx,
  }));

  return {
    destinationSlug: "himachal-pradesh-india",
    slug,
    title,
    destination: "Himachal Pradesh",
    region: "North India",
    country: "India",
    stateOrRegion: "Himachal Pradesh",
    locations,
    category: "Hill Stations & Mountains",
    tourType: "PERSONAL",
    durationNights,
    durationDays,
    pickupLocation: "Chandigarh / Delhi",
    dropLocation: "Chandigarh / Delhi",
    departureCities: ["Chandigarh", "Delhi"],
    shortDescription,
    overview,
    highlights,
    bestTravelSeason: HP_VALIDITY,
    suitableFor: ["Families", "Couples", "Honeymooners", "Friends"],
    difficultyLevel: "Easy",
    heroImageUrl:
      "https://images.unsplash.com/photo-1626621341517-bbf3d9990a23?auto=format&fit=crop&w=1400&q=80",
    galleryImages: [
      "https://images.unsplash.com/photo-1626621341517-bbf3d9990a23?auto=format&fit=crop&w=1400&q=80",
    ],
    inclusions: HP_COMMON_INCLUSIONS,
    exclusions: HP_COMMON_EXCLUSIONS,
    importantNotes: [...HP_COMMON_NOTES, ...extraNotes],
    currency: "INR",
    startingPrice: minPerPerson2Pax,
    mealPlanSummaryJson: { plan: "MAP", details: "Hotel Accommodations with Breakfast + Dinner" },
    transportSummaryJson: {
      modes: [
        `Swift Dzire (Chd ₹${vehicleRates.dzireChd.toLocaleString("en-IN")} / Del ₹${vehicleRates.dzireDel.toLocaleString("en-IN")})`,
        `Ertiga (Chd ₹${vehicleRates.ertigaChd.toLocaleString("en-IN")} / Del ₹${vehicleRates.ertigaDel.toLocaleString("en-IN")})`,
        `Innova Crysta 6-Seater (Chd ₹${vehicleRates.innovaChd.toLocaleString("en-IN")} / Del ₹${vehicleRates.innovaDel.toLocaleString("en-IN")})`,
        `12-Seater Tempo (Chd ₹${vehicleRates.tempo12Chd.toLocaleString("en-IN")} / Del ₹${vehicleRates.tempo12Del.toLocaleString("en-IN")})`,
        `16-Seater Tempo (Chd ₹${vehicleRates.tempo16Chd.toLocaleString("en-IN")} / Del ₹${vehicleRates.tempo16Del.toLocaleString("en-IN")})`,
      ],
      note: "AC & music system will not operate in hill areas",
    },
    policiesJson: HP_POLICIES,
    seoJson: {
      sourceSheet: "1Py2A9QYWxWu3elz0Xk25_qtFyJM-QG6J5-AaW9YVX7A",
      sourceTab,
      packageType: "Private Room + Vehicle Package",
    },
    status: "PUBLISHED",
    featured,
    variants,
    accommodations,
    itineraries,
  };
}

const HP_TIER_META = [
  { name: "3★ Standard", code: "3S_STD", category: "3 Star Standard" },
  { name: "3★ Deluxe", code: "3S_DLX", category: "3 Star Deluxe" },
  { name: "3★ Super Deluxe", code: "3S_SDLX", category: "3 Star Super Deluxe" },
  { name: "3★ Premium", code: "3S_PREM", category: "3 Star Premium" },
  { name: "3★ Luxury", code: "3S_LUX", category: "3 Star Luxury" },
  { name: "4★ Deluxe", code: "4S_DLX", category: "4 Star Deluxe" },
  { name: "4★ Super Deluxe", code: "4S_SDLX", category: "4 Star Super Deluxe" },
  { name: "4★ Premium", code: "4S_PREM", category: "4 Star Premium" },
  { name: "4.5★ Deluxe", code: "45S_DLX", category: "4.5 Star Deluxe" },
  { name: "4.5★ Super Deluxe", code: "45S_SDLX", category: "4.5 Star Super Deluxe" },
  { name: "4.5★ Premium", code: "45S_PREM", category: "4.5 Star Premium" },
];

const SHIMLA_HOTELS = [
  "Hotel Shimla Greens (Premium Room)",
  "Golden Oak Shimla (Majestic)",
  "Hotel Nibaana Inn (Diamond Room)",
  "Manaw Valley Resort (Luxury Room With Balcony)",
  "Manla Homes Resort (Luxury Room)",
  "Kufri Pacific Resort (Executive Room)",
  "Kamna Hill Resort (Deluxe Room)",
  "Katson Courtyard (Forest View With Balcony)",
  "The Retreat Mashobra (Super Deluxe) / Regenta Hill Top Shimla (Deluxe)",
  "Kufri Heritage Resort & Spa (Deluxe Room With Balcony)",
  "Kufri Heritage Resort & Spa (Executive Room Mountain Valley View)",
];

const MANALI_HOTELS = [
  "Hotel Fyra (Deluxe Room)",
  "Fyra Aashiyana the Ghar (Deluxe Room With Balcony)",
  "Hotel Indrasan (Luxury With Balcony)",
  "Hotel Rio Sol Resort (Premium Room)",
  "Eco Eden Resort and Spa (Premium Room With Balcony)",
  "Ashapuri Snow Inn (Super Deluxe With Balcony)",
  "Abhilashi Residency & Spa (Deluxe Room)",
  "The Whitestone Inn & Suites (Premium Valley View With Balcony)",
  "Snow Flakes Resort And Spa (Deluxe) / The Highland Park (Deluxe)",
  "The Allure Grand Resort (Valley View Room)",
  "Tiaraa Hotels & Resorts (Executive Room)",
];

const DALHOUSIE_HOTELS = [
  "Dalhousie Hills Raj Nirmal (Deluxe)",
  "Hotel Bias Pushap Banikhet (Deluxe Room)",
  "Hotel GreenLand View (Super Deluxe)",
  "Hotel Comfort Court (Deluxe Room)",
  "Katson Blue Dalhousie (Deluxe Room)",
  "SS International Hotel (Classic Room)",
  "Ark Holiday Inn (Premium Room With Balcony)",
  "Hotel SS Resorts (Deluxe Non View With Balcony)",
  "Hotel Nature Valley (Deluxe)",
  "Regenta Place Dalhousie (Deluxe Room)",
  "Regenta Place Dalhousie (Superior Room With Balcony)",
];

const AMRITSAR_HOTELS = [
  "Regalia Grand (Deluxe)",
  "Luxe Stayz Saffron Luxe (Deluxe)",
  "Luxe Stayz Marrion (Deluxe Room)",
  "Crestline Sallow Club (Deluxe Room)",
  "Hotel AK Continental (Executive Room)",
  "Hotel Euphoria Green (Deluxe Room)",
  "Luxe Stayz Signature (Deluxe)",
  "SureStay Plus by Best Western (Superior Room)",
  "Luxe Stayz Signature (Super Deluxe)",
  "Comfort Inn Alstonia (Deluxe)",
  "Comfort Inn Alstonia (Super Deluxe)",
];

function makeHpTiers(rows) {
  return HP_TIER_META.map((m, i) => ({
    ...m,
    dblRoom: rows[i][0],
    extraAdult: rows[i][1],
    cwm: rows[i][2],
    cnm: rows[i][3],
  }));
}

const PACKAGES = [
  // 1. MP Google Doc: Wilderness of Madhya Pradesh (4N/5D)
  {
    destinationSlug: "madhya-pradesh-india",
    slug: "wilderness-of-madhya-pradesh-4n5d",
    title: "Wilderness of Madhya Pradesh (Kanha & Bandhavgarh) — 4N/5D",
    destination: "Kanha & Bandhavgarh, Madhya Pradesh",
    region: "Central India",
    country: "India",
    stateOrRegion: "Madhya Pradesh",
    locations: ["Raipur", "Kanha National Park", "Bandhavgarh National Park", "Jabalpur"],
    category: "Wildlife & Safari",
    tourType: "PERSONAL",
    durationNights: 4,
    durationDays: 5,
    pickupLocation: "Raipur Airport / Railway Station",
    dropLocation: "Jabalpur Airport / Railway Station",
    departureCities: ["Raipur"],
    shortDescription:
      "4 Nights / 5 Days Central India tiger safari circuit covering Kanha (2N) and Bandhavgarh (2N) on AP meal plan with 5% GST included.",
    overview:
      "Explore Central India's premier tiger reserves over 4 Nights / 5 Days from Raipur to Jabalpur. Spend 2 nights at Kanha National Park in the Maikal range of Satpuras and 2 nights at Bandhavgarh National Park in the Vindhya hills, with AP (all meals) resort stays and private AC transfers.",
    highlights: [
      "2 Nights at Kanha National Park & 2 Nights at Bandhavgarh National Park",
      "All Meals (AP Plan: Breakfast, Lunch & Dinner) included",
      "Private AC vehicle (Swift Dzire / Innova Crysta / 12+1 Sofa Tempo Traveler)",
      "5% GST included in package cost; optional Core & Buffer Zone Jeep Safaris",
      "Pickup at Raipur and convenient drop at Jabalpur",
    ],
    bestTravelSeason: "01 Apr 2026 – Mar 2027 (Core zones closed 01 Jul – 30 Sep monsoon)",
    suitableFor: ["Wildlife Lovers", "Families", "Photographers", "Private Groups"],
    difficultyLevel: "Easy",
    heroImageUrl:
      "https://images.unsplash.com/photo-1561731216-c3a4d99437d5?auto=format&fit=crop&w=1400&q=80",
    galleryImages: [
      "https://images.unsplash.com/photo-1561731216-c3a4d99437d5?auto=format&fit=crop&w=1400&q=80",
    ],
    inclusions: [
      "Twin-sharing accommodation (2N Kanha + 2N Bandhavgarh) in selected category or similar hotel",
      "Meals on AP Plan (Breakfast, Lunch & Dinner)",
      "All transfers & sightseeing as per itinerary by private AC vehicle",
      "5% GST included",
    ],
    exclusions: [
      "National Park Jeep Safari permits (Core Zone ₹9,400 / Buffer Zone ₹7,500 per jeep per ride + 5% GST, subject to permit availability)",
      "Guide services during the tour",
      "Monument entrance fees",
      "Flight / train tickets",
      "Tips, laundry & personal expenses",
    ],
    importantNotes: [
      "Check-in 14:00 PM / Check-out 12:00 Noon",
      "MPT (MP Tourism) hotel rates are dynamic and subject to change at booking time",
      "Core Zone jeep safaris remain closed from 01 July to 30 September every year (may extend to 1st week of October); buffer zone safaris remain available",
      "Rates valid from 01 Apr 2026 till Mar 2027 except festive season, long weekends & blackout dates",
    ],
    currency: "INR",
    startingPrice: 15499,
    mealPlanSummaryJson: { plan: "AP", details: "Breakfast, Lunch & Dinner included" },
    transportSummaryJson: {
      modes: ["AC Swift Dzire (2 Pax)", "AC Innova Crysta (4-6 Pax)", "AC Tempo Traveler 12+1 Sofa (8-10 Pax)"],
    },
    policiesJson: {
      validity: "01 Apr 2026 – Mar 2027 (excludes festive/long weekends/blackout dates)",
      checkInOut: "Check-in 14:00 PM | Check-out 12:00 Noon",
      safariNote:
        "Bandhavgarh / Kanha Jeep Safari supplement: ₹9,400 Core Zone / ₹7,500 Buffer Zone per jeep per ride (+5% GST). Core zone closed 01 Jul – 30 Sep.",
    },
    seoJson: {
      sourceDoc: "1C1ypRTlbox3Az0T6Qb5JWQck7NSm3Qc9",
      packageType: "Private AP Wildlife Package",
    },
    status: "PUBLISHED",
    featured: true,
    variants: [
      {
        name: "Moderate (3★ Deluxe)",
        code: "MODERATE",
        sortOrder: 0,
        isDefault: true,
        isActive: true,
        pricingMode: "PER_PERSON",
        currency: "INR",
        adultPrice: 22500,
        twinSharingPrice: 22500,
        startingPrice: 15499,
        taxPercent: 0,
        hotelCategory: "Moderate (3 Star Deluxe)",
        hotelNames: ["Kanha: MPT Jungle Resort Sarhi or Similar", "Bandhavgarh: Hotel Wild Heaven Resort or Similar"],
        transportType: "Private AC Vehicle (Dzire / Innova Crysta / Tempo Traveler)",
        mealPlan: "AP (Breakfast, Lunch & Dinner)",
        seasonalPricesJson: {
          basis: "AP Twin Sharing Per Person (INR, 5% GST Included)",
          paxRates: { "2_pax": 22500, "4_pax": 20599, "6_pax": 17499, "8_pax": 16599, "10_pax": 15499 },
        },
        notes: "2 Pax: ₹22,500 | 4 Pax: ₹20,599 | 6 Pax: ₹17,499 | 8 Pax: ₹16,599 | 10 Pax: ₹15,499 (5% GST included)",
      },
      {
        name: "Deluxe (4★)",
        code: "DELUXE",
        sortOrder: 1,
        isDefault: false,
        isActive: true,
        pricingMode: "PER_PERSON",
        currency: "INR",
        adultPrice: 27350,
        twinSharingPrice: 27350,
        startingPrice: 20299,
        taxPercent: 0,
        hotelCategory: "Deluxe (4 Star)",
        hotelNames: ["Kanha: Hotel Infinity Resort / MPT Safari Lodge or Similar", "Bandhavgarh: Hotel Infinity Resort / MPT White Tiger or Similar"],
        transportType: "Private AC Vehicle (Dzire / Innova Crysta / Tempo Traveler)",
        mealPlan: "AP (Breakfast, Lunch & Dinner)",
        seasonalPricesJson: {
          basis: "AP Twin Sharing Per Person (INR, 5% GST Included)",
          paxRates: { "2_pax": 27350, "4_pax": 25450, "6_pax": 22250, "8_pax": 21399, "10_pax": 20299 },
        },
        notes: "2 Pax: ₹27,350 | 4 Pax: ₹25,450 | 6 Pax: ₹22,250 | 8 Pax: ₹21,399 | 10 Pax: ₹20,299 (5% GST included)",
      },
      {
        name: "Premium (4★+)",
        code: "PREMIUM",
        sortOrder: 2,
        isDefault: false,
        isActive: true,
        pricingMode: "PER_PERSON",
        currency: "INR",
        adultPrice: 38399,
        twinSharingPrice: 38399,
        startingPrice: 31350,
        taxPercent: 0,
        hotelCategory: "Premium (4 Star+)",
        hotelNames: ["Kanha: Hotel Kanha Jungle Camp / Hotel Tathastu or Similar", "Bandhavgarh: Hotel Bandhav Villas / Hotel Tathastu or Similar"],
        transportType: "Private AC Vehicle (Dzire / Innova Crysta / Tempo Traveler)",
        mealPlan: "AP (Breakfast, Lunch & Dinner)",
        seasonalPricesJson: {
          basis: "AP Twin Sharing Per Person (INR, 5% GST Included)",
          paxRates: { "2_pax": 38399, "4_pax": 36499, "6_pax": 33300, "8_pax": 32450, "10_pax": 31350 },
        },
        notes: "2 Pax: ₹38,399 | 4 Pax: ₹36,499 | 6 Pax: ₹33,300 | 8 Pax: ₹32,450 | 10 Pax: ₹31,350 (5% GST included)",
      },
    ],
    accommodations: [
      { hotelName: "MPT Jungle Resort Sarhi (Mod) / Infinity Resort or MPT Safari Lodge (Dlx) / Kanha Jungle Camp or Tathastu (Prem)", destination: "Kanha", nightsCount: 2, mealPlan: "AP", sortOrder: 0 },
      { hotelName: "Hotel Wild Heaven Resort (Mod) / Infinity Resort or MPT White Tiger (Dlx) / Bandhav Villas or Tathastu (Prem)", destination: "Bandhavgarh", nightsCount: 2, mealPlan: "AP", sortOrder: 1 },
    ],
    itineraries: [
      { dayNumber: 1, title: "Arrival Raipur – Transfer to Kanha (Approx. 180 km)", startLocation: "Raipur", destination: "Kanha", description: "Upon arrival at Raipur Airport/Railway Station, meet our representative and transfer to your booked resort in Kanha National Park (Maikal range of Satpuras). Check in and overnight stay at Kanha.", activities: ["Arrival pickup", "Resort check-in"], sightseeing: ["Kanha National Park surroundings"], mealsIncluded: "Lunch & Dinner (AP)", stayDestination: "Kanha", overnightStay: "Kanha", travelDistance: "180 km", isArrivalDay: true, isDepartureDay: false },
      { dayNumber: 2, title: "Kanha National Park — Morning & Afternoon Jeep Safaris", startLocation: "Kanha", destination: "Kanha", description: "Wake up early for morning Gypsy/jeep safari in Kanha National Park (optional safari permit extra), return for lunch & rest, and proceed for afternoon jeep safari. Overnight stay at Kanha.", activities: ["Morning Jungle Safari (Optional)", "Afternoon Jungle Safari (Optional)"], sightseeing: ["Kanha National Park"], mealsIncluded: "Breakfast, Lunch & Dinner", stayDestination: "Kanha", overnightStay: "Kanha", isArrivalDay: false, isDepartureDay: false },
      { dayNumber: 3, title: "Kanha – Bandhavgarh (Approx. 280 km)", startLocation: "Kanha", destination: "Bandhavgarh", description: "Optional morning jungle safari at Kanha. After breakfast, check out and drive to Bandhavgarh National Park in the Vindhya hills, famed for the highest Royal Bengal Tiger density in India and Rewa's White Tiger heritage. Overnight stay at Bandhavgarh.", activities: ["Morning Safari (Optional)", "Drive to Bandhavgarh"], sightseeing: ["Bandhavgarh National Park"], mealsIncluded: "Breakfast, Lunch & Dinner", stayDestination: "Bandhavgarh", overnightStay: "Bandhavgarh", travelDistance: "280 km", isArrivalDay: false, isDepartureDay: false },
      { dayNumber: 4, title: "Bandhavgarh National Park — Morning & Afternoon Jeep Safaris", startLocation: "Bandhavgarh", destination: "Bandhavgarh", description: "Early morning jeep safari in Bandhavgarh National Park (optional permit extra). Return to resort for lunch and rest, followed by afternoon jeep safari. Overnight stay at Bandhavgarh.", activities: ["Morning Safari (Optional)", "Afternoon Safari (Optional)"], sightseeing: ["Bandhavgarh National Park"], mealsIncluded: "Breakfast, Lunch & Dinner", stayDestination: "Bandhavgarh", overnightStay: "Bandhavgarh", isArrivalDay: false, isDepartureDay: false },
      { dayNumber: 5, title: "Bandhavgarh – Jabalpur Departure (Approx. 180 km)", startLocation: "Bandhavgarh", destination: "Jabalpur", description: "After morning breakfast, check out from the hotel and drive to Jabalpur Airport / Railway Station for your onward journey.", activities: ["Departure transfer to Jabalpur"], sightseeing: [], mealsIncluded: "Breakfast", stayDestination: "Departure", overnightStay: "None", travelDistance: "180 km", isArrivalDay: false, isDepartureDay: true },
    ],
  },

  // 2. UP Google Doc: Brajbhoomi Mathura & Agra from Delhi (5N/6D)
  {
    destinationSlug: "uttar-pradesh-india",
    slug: "brajbhoomi-mathura-agra-delhi-5n6d",
    title: "Brajbhoomi Mathura, Vrindavan, Agra & Delhi — 5N/6D",
    destination: "Mathura, Vrindavan, Agra & Delhi",
    region: "North India",
    country: "India",
    stateOrRegion: "Uttar Pradesh & Delhi",
    locations: ["Delhi", "Mathura", "Vrindavan", "Agra"],
    category: "Heritage & Pilgrimage",
    tourType: "PERSONAL",
    durationNights: 5,
    durationDays: 6,
    pickupLocation: "Delhi Airport / Railway Station",
    dropLocation: "Delhi Airport / Railway Station",
    departureCities: ["Delhi"],
    shortDescription:
      "5 Nights / 6 Days devotional and Mughal heritage journey from Delhi covering Mathura (2N), Vrindavan, Agra Taj Mahal (1N), and Delhi (2N) with 5% GST included.",
    overview:
      "Combine sacred Brajbhoomi pilgrimage in Mathura and Vrindavan with the Taj Mahal and Agra Fort in Agra and iconic landmarks of New & Old Delhi across 5 Nights / 6 Days. Includes Banke Bihari, Prem Mandir, Shri Krishna Janmasthan, Taj Mahal, Agra Fort, Akshardham Temple, Qutub Minar, India Gate & Rajghat.",
    highlights: [
      "Vrindavan temples: Banke Bihari, Radha Vallabh, Radha Raman, Nidhivan, ISKCON & Prem Mandir",
      "Mathura Shri Krishna Janmasthan & Dwarkadheesh Temple",
      "UNESCO Taj Mahal & Agra Fort in Agra",
      "Delhi sightseeing: Akshardham, Qutub Minar, India Gate, Rajghat & Connaught Place",
      "Daily Breakfast from Day 2 & 5% GST included",
    ],
    bestTravelSeason: "Year-round except blackout dates (5–9 Nov, 23–26 Nov 2026 & 25 Dec–03 Jan 2027)",
    suitableFor: ["Families", "Pilgrims", "Senior Citizens", "Heritage Travellers"],
    difficultyLevel: "Easy",
    heroImageUrl:
      "https://images.unsplash.com/photo-1564507592333-c60657eea523?auto=format&fit=crop&w=1400&q=80",
    galleryImages: [
      "https://images.unsplash.com/photo-1564507592333-c60657eea523?auto=format&fit=crop&w=1400&q=80",
    ],
    inclusions: [
      "Well-appointed base category room accommodation in listed or similar hotels (2N Mathura + 1N Agra + 2N Delhi)",
      "Daily Breakfast from Day 2",
      "Private AC vehicle for all transfers, sightseeing & intercity travel",
      "Fuel, driver allowance, parking & toll taxes",
      "5% GST included",
    ],
    exclusions: [
      "Air / train fare, visa charges & travel insurance",
      "Monument entrance tickets, camera fees, guide charges, joy rides & rickshaws",
      "Other meals, mineral water, laundry, tips & personal expenses",
    ],
    importantNotes: [
      "Blackout dates: Deepotsav (05–09 Nov 2026), Dev Deepawali (23–26 Nov 2026), 25 Dec 2026 – 03 Jan 2027, and long weekends",
      "Christmas & New Year period (20 Dec – 05 Jan) bookings are non-refundable",
      "Cancellation: 30 days prior 10%; 15 days 25%; 7 days 50%; <48 hours no refund",
    ],
    currency: "INR",
    startingPrice: 11492,
    mealPlanSummaryJson: { plan: "CPAI", details: "Daily Breakfast from Day 2 included" },
    transportSummaryJson: {
      modes: [
        "AC Swift Dzire (2 Pax)",
        "AC Innova (4-6 Pax)",
        "Tempo Traveler 12-Seater (8-10 Pax)",
        "Tempo Traveler 16-Seater (12-15 Pax)",
      ],
    },
    policiesJson: {
      blackoutDates: "05–09 Nov 2026, 23–26 Nov 2026, 25 Dec 2026 – 03 Jan 2027 & Long Weekends",
      paymentPolicy: "Advance at booking; balance payment at least 48 hours prior to tour start",
      cancellationPolicy: "30 days: 10%; 15 days: 25%; 7 days: 50%; <48 hrs: no refund (20 Dec–05 Jan non-refundable)",
    },
    seoJson: {
      sourceDoc: "1PpzkV89AhtuAh10BVI54MvEb1C6J3CKj",
      packageType: "Private CPAI Heritage & Pilgrimage Package",
    },
    status: "PUBLISHED",
    featured: true,
    variants: [
      {
        name: "Standard",
        code: "STANDARD",
        sortOrder: 0,
        isDefault: true,
        isActive: true,
        pricingMode: "PER_PERSON",
        currency: "INR",
        adultPrice: 17614,
        twinSharingPrice: 17614,
        startingPrice: 11492,
        taxPercent: 0,
        hotelCategory: "Standard",
        hotelNames: ["Mathura: Goverdhan Palace / Similar", "Agra: Hotel Taj Heights / Similar", "Delhi: Le Heritage / Similar"],
        transportType: "Private AC Vehicle (Dzire / Innova / Tempo Traveler)",
        mealPlan: "CPAI (Daily Breakfast from Day 2)",
        seasonalPricesJson: {
          basis: "CPAI Per Person (INR, 5% GST Included)",
          paxRates: { "2_pax": 17614, "4_pax": 15593, "6_pax": 12994, "8_pax": 14726, "10_pax": 13340, "12_pax": 12416, "15_pax": 11492 },
          extraBed: 4699,
        },
        notes: "2 Pax: ₹17,614 | 4 Pax: ₹15,593 | 6 Pax: ₹12,994 | 8 Pax: ₹14,726 | 10 Pax: ₹13,340 | 12 Pax: ₹12,416 | 15 Pax: ₹11,492 | Extra Bed: ₹4,699 (5% GST included)",
      },
      {
        name: "Deluxe",
        code: "DELUXE",
        sortOrder: 1,
        isDefault: false,
        isActive: true,
        pricingMode: "PER_PERSON",
        currency: "INR",
        adultPrice: 22234,
        twinSharingPrice: 22234,
        startingPrice: 16112,
        taxPercent: 0,
        hotelCategory: "Deluxe",
        hotelNames: ["Mathura: Wingston Tree House / Similar", "Agra: Maple Grand / Similar", "Delhi: Surya International / Similar"],
        transportType: "Private AC Vehicle (Dzire / Innova / Tempo Traveler)",
        mealPlan: "CPAI (Daily Breakfast from Day 2)",
        seasonalPricesJson: {
          basis: "CPAI Per Person (INR, 5% GST Included)",
          paxRates: { "2_pax": 22234, "4_pax": 20213, "6_pax": 17614, "8_pax": 19346, "10_pax": 17960, "12_pax": 17036, "15_pax": 16112 },
          extraBed: 5899,
        },
        notes: "2 Pax: ₹22,234 | 4 Pax: ₹20,213 | 6 Pax: ₹17,614 | 8 Pax: ₹19,346 | 10 Pax: ₹17,960 | 12 Pax: ₹17,036 | 15 Pax: ₹16,112 | Extra Bed: ₹5,899 (5% GST included)",
      },
      {
        name: "Premium",
        code: "PREMIUM",
        sortOrder: 2,
        isDefault: false,
        isActive: true,
        pricingMode: "PER_PERSON",
        currency: "INR",
        adultPrice: 28586,
        twinSharingPrice: 28586,
        startingPrice: 21541,
        taxPercent: 0,
        hotelCategory: "Premium",
        hotelNames: ["Mathura: Skywings Sarovar / Similar", "Agra: Royale Sarovar Portico / Similar", "Delhi: Regent Grand / Similar"],
        transportType: "Private AC Vehicle (Dzire / Innova / Tempo Traveler)",
        mealPlan: "CPAI (Daily Breakfast from Day 2)",
        seasonalPricesJson: {
          basis: "CPAI Per Person (INR, 5% GST Included)",
          paxRates: { "2_pax": 28586, "4_pax": 26565, "6_pax": 23966, "8_pax": 25699, "10_pax": 24313, "12_pax": 23389, "15_pax": 21541 },
          extraBed: 9399,
        },
        notes: "2 Pax: ₹28,586 | 4 Pax: ₹26,565 | 6 Pax: ₹23,966 | 8 Pax: ₹25,699 | 10 Pax: ₹24,313 | 12 Pax: ₹23,389 | 15 Pax: ₹21,541 | Extra Bed: ₹9,399 (5% GST included)",
      },
    ],
    accommodations: [
      { hotelName: "Goverdhan Palace (Std) / Wingston Tree House (Dlx) / Skywings Sarovar (Prem)", destination: "Mathura", nightsCount: 2, mealPlan: "CPAI", sortOrder: 0 },
      { hotelName: "Hotel Taj Heights (Std) / Maple Grand (Dlx) / Royale Sarovar Portico (Prem)", destination: "Agra", nightsCount: 1, mealPlan: "CPAI", sortOrder: 1 },
      { hotelName: "Le Heritage (Std) / Surya International (Dlx) / Regent Grand (Prem)", destination: "Delhi", nightsCount: 2, mealPlan: "CPAI", sortOrder: 2 },
    ],
    itineraries: [
      { dayNumber: 1, title: "Arrival Delhi – Transfer to Mathura (Approx. 183 km / 3.5 hrs)", startLocation: "Delhi", destination: "Mathura", description: "Meet & greet at Delhi Airport/Railway Station and transfer to Mathura, birthplace of Lord Krishna. Check in at hotel. Overnight stay at Mathura.", activities: ["Arrival pickup", "Transfer to Mathura"], sightseeing: [], mealsIncluded: "None (Check-in)", stayDestination: "Mathura", overnightStay: "Mathura", travelDistance: "183 km", travelTime: "3.5 hrs", isArrivalDay: true, isDepartureDay: false },
      { dayNumber: 2, title: "Mathura – Vrindavan Sightseeing", startLocation: "Mathura", destination: "Vrindavan", description: "After breakfast, proceed for full Vrindavan temple sightseeing: Banke Bihari Mandir, Radha Vallabh Temple, Radha Raman Temple, Nidhivan, ISKCON Vrindavan & Prem Mandir. Return to Mathura for overnight stay.", activities: ["Vrindavan Temple Darshan"], sightseeing: ["Banke Bihari Mandir", "Radha Vallabh", "Radha Raman", "Nidhivan", "ISKCON", "Prem Mandir"], mealsIncluded: "Breakfast", stayDestination: "Mathura", overnightStay: "Mathura", isArrivalDay: false, isDepartureDay: false },
      { dayNumber: 3, title: "Mathura Sightseeing & Transfer to Agra (Approx. 86 km / 1 hr)", startLocation: "Mathura", destination: "Agra", description: "After breakfast, check out and visit Shri Krishna Janmasthan Temple and Dwarkadheesh Temple in Mathura. Later drive to Agra and check in at hotel. Overnight stay at Agra.", activities: ["Mathura temple darshan", "Drive to Agra"], sightseeing: ["Shri Krishna Janmasthan", "Dwarkadheesh Temple"], mealsIncluded: "Breakfast", stayDestination: "Agra", overnightStay: "Agra", travelDistance: "86 km", travelTime: "1 hr", isArrivalDay: false, isDepartureDay: false },
      { dayNumber: 4, title: "Agra Sightseeing & Transfer to Delhi (Approx. 239 km / 4 hrs)", startLocation: "Agra", destination: "Delhi", description: "After breakfast, check out and visit the Taj Mahal and UNESCO Agra Fort. Later proceed to Delhi and check in at hotel. Overnight stay at Delhi.", activities: ["Taj Mahal & Agra Fort visit", "Drive to Delhi"], sightseeing: ["Taj Mahal", "Agra Fort"], mealsIncluded: "Breakfast", stayDestination: "Delhi", overnightStay: "Delhi", travelDistance: "239 km", travelTime: "4 hrs", isArrivalDay: false, isDepartureDay: false },
      { dayNumber: 5, title: "Delhi Full-Day Sightseeing", startLocation: "Delhi", destination: "Delhi", description: "After breakfast, explore Delhi: Akshardham Temple, Qutub Minar, India Gate, Rajghat, drive past President's House, Parliament House & Secretariat Building, and visit Connaught Place Market. Overnight stay at Delhi.", activities: ["Delhi heritage & city tour"], sightseeing: ["Akshardham Temple", "Qutub Minar", "India Gate", "Rajghat", "Connaught Place"], mealsIncluded: "Breakfast", stayDestination: "Delhi", overnightStay: "Delhi", isArrivalDay: false, isDepartureDay: false },
      { dayNumber: 6, title: "Delhi Departure", startLocation: "Delhi", destination: "Delhi Airport / Railway Station", description: "After breakfast, check out and transfer to Delhi Airport / Railway Station for your onward journey.", activities: ["Departure transfer"], sightseeing: [], mealsIncluded: "Breakfast", stayDestination: "Departure", overnightStay: "None", isArrivalDay: false, isDepartureDay: true },
    ],
  },

  // 3. Himachal Package 1 (5N/6D: 2N Shimla, 3N Manali)
  buildHimachalPackage({
    slug: "himachal-shimla-manali-5n6d",
    title: "Himachal Shimla & Manali Escape — 5N/6D",
    durationNights: 5,
    durationDays: 6,
    locations: ["Delhi", "Chandigarh", "Shimla", "Kufri", "Manali", "Solang Valley"],
    shortDescription:
      "5 Nights / 6 Days private Himachal tour (2N Shimla + 3N Manali) with Kufri, Solang Valley, Hadimba Temple & Vashisht on MAP meals.",
    overview:
      "Classic 5 Nights / 6 Days Himachal getaway covering 2 Nights in Shimla and 3 Nights in Manali. Explore Pinjore Garden, Kufri, The Ridge, Christ Church, Mall Road, Kullu Valley, Solang Valley, Vashisht Hot Springs, and Hadimba Devi Temple with Breakfast & Dinner included.",
    highlights: [
      "2 Nights Shimla + 3 Nights Manali with Daily Breakfast & Dinner (MAP)",
      "Kufri excursion, Himalayan Nature Park, The Ridge & Jakhu Temple",
      "Solang Valley snow & adventure experiences and Vashisht Hot Springs",
      "Hadimba Devi Temple, Tibetan Monastery & Van Vihar in Manali",
      "11 hotel tier options (3★ Standard to 4.5★ Premium) & private Ex-Chandigarh/Delhi vehicles",
    ],
    featured: true,
    sourceTab: "Package 1 (gid=2136403813)",
    tierRates: makeHpTiers([
      [11000, 4600, 3400, 2400],
      [12000, 4800, 3800, 3200],
      [13200, 5400, 4400, 3400],
      [14000, 5000, 4400, 3400],
      [16600, 5600, 5000, 4000],
      [17200, 5400, 4500, 3800],
      [18800, 6600, 5600, 4000],
      [21000, 7500, 5800, 5200],
      [24500, 10000, 7500, 5000],
      [29600, 10000, 8500, 5400],
      [34200, 11500, 9700, 7200],
    ]),
    hotelsByCity: { Shimla: SHIMLA_HOTELS, Manali: MANALI_HOTELS },
    vehicleRates: {
      dzireChd: 15000, dzireDel: 18000,
      ertigaChd: 24000, ertigaDel: 27000,
      innovaChd: 30000, innovaDel: 33000,
      tempo12Chd: 39000, tempo12Del: 51000,
      tempo16Chd: 42000, tempo16Del: 54000,
    },
    itineraries: [
      { dayNumber: 1, title: "Delhi / Chandigarh – Shimla", startLocation: "Delhi / Chandigarh", destination: "Shimla", description: "Meet our representative and drive to Shimla, visiting Pinjore Garden and Timber Trail Parwanoo (cable car optional) en route. Check in at hotel, dinner & overnight stay in Shimla.", activities: ["Arrival transfer", "En-route sightseeing"], sightseeing: ["Pinjore Garden", "Timber Trail Parwanoo"], mealsIncluded: "Dinner", stayDestination: "Shimla", overnightStay: "Shimla", isArrivalDay: true, isDepartureDay: false },
      { dayNumber: 2, title: "Shimla – Kufri Excursion & Heritage City Tour", startLocation: "Shimla", destination: "Shimla", description: "Excursion to Kufri, Himalayan Nature Park, Green Valley & Fagu Valley. Later explore Kali Bari Temple, Jakhu Temple, The Ridge, Christ Church, Scandal Point, Lakkar Bazaar & Mall Road. Dinner & overnight stay in Shimla.", activities: ["Kufri excursion", "Shimla city tour"], sightseeing: ["Kufri", "The Ridge", "Christ Church", "Jakhu Temple"], mealsIncluded: "Breakfast & Dinner", stayDestination: "Shimla", overnightStay: "Shimla", isArrivalDay: false, isDepartureDay: false },
      { dayNumber: 3, title: "Shimla – Manali via Kullu Valley", startLocation: "Shimla", destination: "Manali", description: "Check out and drive to Manali en route passing Sundernagar Lake, Pandoh Dam, Hanogi Mata Temple, Kullu Valley, Kullu Shawl Factory & Vaishno Devi Temple (optional river rafting). Dinner & overnight stay in Manali.", activities: ["Drive to Manali", "Kullu Valley stops"], sightseeing: ["Pandoh Dam", "Hanogi Mata Temple", "Kullu Valley"], mealsIncluded: "Breakfast & Dinner", stayDestination: "Manali", overnightStay: "Manali", isArrivalDay: false, isDepartureDay: false },
      { dayNumber: 4, title: "Manali – Solang Valley & Vashisht", startLocation: "Manali", destination: "Manali", description: "Full-day excursion to Solang Valley (optional paragliding, zorbing, snow activities; Rohtang Pass optional at extra cost). On return visit Vashisht Village hot springs & temples. Dinner & overnight stay in Manali.", activities: ["Solang Valley excursion", "Vashisht visit"], sightseeing: ["Solang Valley", "Vashisht Hot Springs"], mealsIncluded: "Breakfast & Dinner", stayDestination: "Manali", overnightStay: "Manali", isArrivalDay: false, isDepartureDay: false },
      { dayNumber: 5, title: "Manali Local Sightseeing", startLocation: "Manali", destination: "Manali", description: "Visit Hadimba Devi Temple, Ghatotkacha Temple, Club House, Tibetan Monastery, Van Vihar, Old Manali & Mall Road. Dinner & overnight stay in Manali.", activities: ["Manali temple & local tour"], sightseeing: ["Hadimba Devi Temple", "Tibetan Monastery", "Van Vihar", "Mall Road"], mealsIncluded: "Breakfast & Dinner", stayDestination: "Manali", overnightStay: "Manali", isArrivalDay: false, isDepartureDay: false },
      { dayNumber: 6, title: "Manali – Delhi / Chandigarh Departure", startLocation: "Manali", destination: "Delhi / Chandigarh", description: "After breakfast, check out and drive back to Delhi / Chandigarh Airport or Railway Station for your onward journey.", activities: ["Departure transfer"], sightseeing: [], mealsIncluded: "Breakfast", stayDestination: "Departure", overnightStay: "None", isArrivalDay: false, isDepartureDay: true },
    ],
  }),

  // 4. Himachal Package 2 (6N/7D: 2N Shimla, 1N Kasol, 3N Manali)
  buildHimachalPackage({
    slug: "himachal-shimla-kasol-manali-6n7d",
    title: "Himachal Shimla, Kasol & Manali — 6N/7D",
    durationNights: 6,
    durationDays: 7,
    locations: ["Delhi", "Chandigarh", "Shimla", "Kufri", "Kasol", "Manikaran", "Manali", "Solang Valley"],
    shortDescription:
      "6 Nights / 7 Days Himachal & Parvati Valley tour (2N Shimla + 1N Kasol + 3N Manali) on MAP meals with private vehicle.",
    overview:
      "Experience Shimla's colonial charm, Kasol & Parvati Valley's riverside serenity, and Manali's Solang Valley & ancient temples in one private Himachal circuit with Breakfast & Dinner included.",
    highlights: [
      "2 Nights Shimla + 1 Night Kasol + 3 Nights Manali on MAP meals",
      "Kufri, The Ridge & Christ Church in Shimla",
      "Parvati River walk, Kasol Market & Manikaran Gurudwara excursion",
      "Solang Valley adventure activities, Hadimba Devi Temple & Vashisht",
    ],
    featured: false,
    sourceTab: "Package 2 (gid=96328952)",
    extraNotes: [
      "Note: The Google Sheet Package 2 rate card specifies 06N/07D (02N Shimla - 01N Kasol - 03N Manali), whereas the linked itinerary doc outlines an 07N/08D variant (with 2N Kasol); stay nights follow the contracted 6N/7D rate card unless upgraded.",
    ],
    tierRates: makeHpTiers([
      [13800, 5900, 4700, 3000],
      [14800, 6100, 5100, 3800],
      [16200, 6200, 5200, 3800],
      [17500, 6000, 5200, 4000],
      [20200, 6600, 5800, 4600],
      [21200, 6900, 5700, 4400],
      [23000, 7800, 6600, 4800],
      [25200, 8700, 6800, 6000],
      [29300, 11400, 8500, 5800],
      [34400, 11400, 9500, 6200],
      [39000, 12900, 10700, 8000],
    ]),
    hotelsByCity: {
      Shimla: SHIMLA_HOTELS,
      Kasol: [
        "Silken Hive Kasol (Camp)",
        "Silken Hive Kasol (Camp)",
        "Hotel Pine Tree (Super Deluxe)",
        "Hotel Shingar (Deluxe)",
        "Hotel Shingar (Deluxe)",
        "Hotel Hukam's Holiday Home (Luxury Room)",
        "Hotel Royal Palace (Super Deluxe)",
        "Hotel Royal Palace (Super Deluxe)",
        "Abhilashi Inn (Deluxe)",
        "Abhilashi Inn (Super Deluxe)",
        "Abhilashi Inn (Super Deluxe)",
      ],
      Manali: MANALI_HOTELS,
    },
    vehicleRates: {
      dzireChd: 18000, dzireDel: 21000,
      ertigaChd: 28000, ertigaDel: 32000,
      innovaChd: 35000, innovaDel: 38500,
      tempo12Chd: 46000, tempo12Del: 60000,
      tempo16Chd: 50000, tempo16Del: 64000,
    },
    itineraries: [
      { dayNumber: 1, title: "Delhi / Chandigarh – Shimla", startLocation: "Delhi / Chandigarh", destination: "Shimla", description: "Arrival pickup and drive to Shimla via Pinjore Garden & Timber Trail Parwanoo. Check in, dinner & overnight stay in Shimla.", activities: ["Arrival transfer"], sightseeing: ["Pinjore Garden", "Timber Trail"], mealsIncluded: "Dinner", stayDestination: "Shimla", overnightStay: "Shimla", isArrivalDay: true, isDepartureDay: false },
      { dayNumber: 2, title: "Shimla – Kufri & City Sightseeing", startLocation: "Shimla", destination: "Shimla", description: "Excursion to Kufri, Himalayan Nature Park, Green Valley & Fagu Valley followed by Kali Bari Temple, Jakhu Temple, The Ridge, Christ Church & Mall Road. Overnight stay in Shimla.", activities: ["Kufri & Shimla tour"], sightseeing: ["Kufri", "The Ridge", "Christ Church"], mealsIncluded: "Breakfast & Dinner", stayDestination: "Shimla", overnightStay: "Shimla", isArrivalDay: false, isDepartureDay: false },
      { dayNumber: 3, title: "Shimla – Kasol (Parvati Valley)", startLocation: "Shimla", destination: "Kasol", description: "Drive to Kasol via Sundernagar Lake, Pandoh Dam & Hanogi Mata Temple. Evening leisure walk along the Parvati River and Kasol cafés. Overnight stay in Kasol.", activities: ["Drive to Kasol", "Parvati River walk"], sightseeing: ["Sundernagar Lake", "Pandoh Dam", "Parvati River"], mealsIncluded: "Breakfast & Dinner", stayDestination: "Kasol", overnightStay: "Kasol", isArrivalDay: false, isDepartureDay: false },
      { dayNumber: 4, title: "Kasol – Manikaran – Manali", startLocation: "Kasol", destination: "Manali", description: "Morning visit to Kasol Market & Manikaran Sahib Gurudwara (note: Manikaran transfer supplement if outside base route), then drive through Kullu Valley (Shawl Factory, Vaishno Devi Temple) to Manali. Dinner & overnight stay in Manali.", activities: ["Kasol & Kullu Valley tour"], sightseeing: ["Kullu Valley", "Vaishno Devi Temple"], mealsIncluded: "Breakfast & Dinner", stayDestination: "Manali", overnightStay: "Manali", isArrivalDay: false, isDepartureDay: false },
      { dayNumber: 5, title: "Manali – Solang Valley Excursion", startLocation: "Manali", destination: "Manali", description: "Excursion to Solang Valley for snow views and optional paragliding, zorbing & skiing. Dinner & overnight stay in Manali.", activities: ["Solang Valley excursion"], sightseeing: ["Solang Valley"], mealsIncluded: "Breakfast & Dinner", stayDestination: "Manali", overnightStay: "Manali", isArrivalDay: false, isDepartureDay: false },
      { dayNumber: 6, title: "Manali Local Sightseeing", startLocation: "Manali", destination: "Manali", description: "Visit Hadimba Devi Temple, Ghatotkacha Temple, Club House, Tibetan Monastery, Van Vihar, Vashisht Hot Springs & Mall Road. Dinner & overnight stay in Manali.", activities: ["Manali sightseeing"], sightseeing: ["Hadimba Devi Temple", "Vashisht", "Van Vihar"], mealsIncluded: "Breakfast & Dinner", stayDestination: "Manali", overnightStay: "Manali", isArrivalDay: false, isDepartureDay: false },
      { dayNumber: 7, title: "Manali – Delhi / Chandigarh Departure", startLocation: "Manali", destination: "Delhi / Chandigarh", description: "After breakfast, check out and transfer to Delhi / Chandigarh Airport or Railway Station.", activities: ["Departure transfer"], sightseeing: [], mealsIncluded: "Breakfast", stayDestination: "Departure", overnightStay: "None", isArrivalDay: false, isDepartureDay: true },
    ],
  }),

  // 5. Himachal Package 3 (6N/7D: 2N Shimla, 3N Manali, 1N Chandigarh)
  buildHimachalPackage({
    slug: "himachal-shimla-manali-chandigarh-6n7d",
    title: "Himachal Shimla, Manali & Chandigarh — 6N/7D",
    durationNights: 6,
    durationDays: 7,
    locations: ["Chandigarh", "Shimla", "Manali"],
    shortDescription:
      "6 Nights / 7 Days private Himachal tour (2N Shimla + 3N Manali + 1N Chandigarh/Zirakpur) with MAP meals and 11 hotel tiers.",
    overview:
      "Enjoy 2 Nights in Shimla, 3 Nights in Manali, and 1 Night in Chandigarh/Zirakpur on MAP meal plan (Breakfast + Dinner) with private AC vehicle transfers Ex-Chandigarh or Ex-Delhi.",
    highlights: [
      "2 Nights Shimla + 3 Nights Manali + 1 Night Chandigarh/Zirakpur",
      "Daily Breakfast & Dinner (MAP) included",
      "11 hotel tier options (3★ Standard to 4.5★ Premium)",
      "Private vehicle options (Swift Dzire, Ertiga, Innova Crysta, 12/16-Seater Tempo)",
    ],
    featured: false,
    sourceTab: "Package 3 (gid=857841399)",
    extraNotes: [
      "Detailed day-by-day itinerary doc linked on the supplier sheet (HP 03) had restricted access (401); stay nights and tariff tables are fully verified.",
    ],
    tierRates: makeHpTiers([
      [13500, 5600, 4200, 3000],
      [14800, 5700, 4500, 3700],
      [16000, 6300, 5100, 3900],
      [17600, 6200, 5600, 4200],
      [20200, 6800, 6200, 4800],
      [21000, 6600, 5500, 4600],
      [22600, 7800, 6600, 4800],
      [25200, 8700, 6800, 6000],
      [28700, 11200, 8500, 5800],
      [34400, 11500, 10000, 6200],
      [39000, 13000, 11200, 8000],
    ]),
    hotelsByCity: {
      Shimla: SHIMLA_HOTELS,
      Manali: MANALI_HOTELS,
      "Chandigarh/Zirakpur": [
        "AK Continental (Deluxe)",
        "The Lineage (Deluxe)",
        "The Lineage (Deluxe)",
        "Hotel Shagun Zirakpur (Super Deluxe)",
        "Hotel Shagun Zirakpur (Super Deluxe)",
        "Hotel Kemberly (Deluxe)",
        "Hotel Kemberly (Deluxe)",
        "Velvet Clarks Exotica (Superior Room)",
        "Velvet Clarks Exotica (Superior Room)",
        "Hoxton Hotels (Premier Room)",
        "Hoxton Hotels (Premier Room)",
      ],
    },
    vehicleRates: {
      dzireChd: 18000, dzireDel: 21000,
      ertigaChd: 28000, ertigaDel: 32000,
      innovaChd: 35000, innovaDel: 38500,
      tempo12Chd: 46000, tempo12Del: 60000,
      tempo16Chd: 50000, tempo16Del: 64000,
    },
    itineraries: [],
  }),

  // 6. Himachal Package 4 (7N/8D: 2N Shimla, 3N Manali, 2N Dalhousie)
  buildHimachalPackage({
    slug: "himachal-shimla-manali-dalhousie-7n8d",
    title: "Himachal Shimla, Manali & Dalhousie — 7N/8D",
    durationNights: 7,
    durationDays: 8,
    locations: ["Chandigarh", "Delhi", "Shimla", "Manali", "Dalhousie"],
    shortDescription:
      "7 Nights / 8 Days private Himachal tour (2N Shimla + 3N Manali + 2N Dalhousie) on MAP meals with 11 hotel tiers.",
    overview:
      "Discover Shimla (2N), Manali (3N), and Dalhousie (2N) in a private 7 Nights / 8 Days itinerary on MAP meal plan (Breakfast + Dinner) with private vehicle Ex-Chandigarh or Ex-Delhi.",
    highlights: [
      "2 Nights Shimla + 3 Nights Manali + 2 Nights Dalhousie",
      "Daily Breakfast & Dinner (MAP) included",
      "11 hotel tier options (3★ Standard to 4.5★ Premium)",
      "Private vehicle options (Swift Dzire, Ertiga, Innova Crysta, 12/16-Seater Tempo)",
    ],
    featured: false,
    sourceTab: "Package 4 (gid=2031558930)",
    extraNotes: [
      "Detailed day-by-day itinerary doc linked on the supplier sheet (HP 04) had restricted access (401); stay nights and tariff tables are fully verified.",
    ],
    tierRates: makeHpTiers([
      [15800, 6000, 4800, 3400],
      [16800, 6200, 5200, 4200],
      [18200, 7000, 5600, 4200],
      [20000, 6800, 5800, 4400],
      [23200, 7800, 6600, 5600],
      [24200, 7400, 6100, 4600],
      [26800, 8600, 7600, 5400],
      [30000, 11300, 9600, 8000],
      [34500, 13000, 9900, 6800],
      [42600, 14000, 12500, 8400],
      [50200, 15500, 13700, 10200],
    ]),
    hotelsByCity: {
      Shimla: SHIMLA_HOTELS,
      Manali: MANALI_HOTELS,
      Dalhousie: DALHOUSIE_HOTELS,
    },
    vehicleRates: {
      dzireChd: 21000, dzireDel: 24000,
      ertigaChd: 32000, ertigaDel: 36000,
      innovaChd: 40000, innovaDel: 44000,
      tempo12Chd: 52000, tempo12Del: 70000,
      tempo16Chd: 56000, tempo16Del: 75000,
    },
    itineraries: [],
  }),

  // 7. Himachal Package 5 (8N/9D: 2N Shimla, 3N Manali, 2N Dalhousie, 1N Amritsar)
  buildHimachalPackage({
    slug: "himachal-shimla-manali-dalhousie-amritsar-8n9d",
    title: "Himachal & Amritsar Grand Tour — 8N/9D",
    durationNights: 8,
    durationDays: 9,
    locations: ["Delhi", "Chandigarh", "Shimla", "Kufri", "Manali", "Solang Valley", "Dalhousie", "Khajjiar", "Amritsar"],
    shortDescription:
      "8 Nights / 9 Days private Himachal & Punjab circuit (2N Shimla + 3N Manali + 2N Dalhousie + 1N Amritsar) covering Khajjiar, Golden Temple & Wagah Border.",
    overview:
      "Grand 8 Nights / 9 Days Himachal & Amritsar journey covering Shimla (2N), Manali (3N), Dalhousie & Khajjiar Mini Switzerland (2N), and Amritsar's Golden Temple, Jallianwala Bagh & Wagah Border ceremony (1N) on MAP meal plan.",
    highlights: [
      "2N Shimla + 3N Manali + 2N Dalhousie + 1N Amritsar on MAP meals",
      "Kufri, Solang Valley, Hadimba Temple & Palampur Tea Gardens",
      "Khajjiar (Mini Switzerland of India) & Kalatop Wildlife Sanctuary",
      "Amritsar Golden Temple, Jallianwala Bagh & Wagah Border ceremony",
    ],
    featured: true,
    sourceTab: "Package 5 (gid=1861460348)",
    tierRates: makeHpTiers([
      [18000, 6800, 5600, 4000],
      [19200, 7000, 5900, 4800],
      [20700, 7800, 6300, 4800],
      [22800, 7800, 6600, 5000],
      [26200, 8800, 7400, 6300],
      [27800, 8700, 7400, 5500],
      [30800, 9800, 8600, 6200],
      [34000, 12500, 10600, 8800],
      [38700, 14200, 10900, 7600],
      [47900, 15500, 13700, 9400],
      [56000, 17000, 14900, 11200],
    ]),
    hotelsByCity: {
      Shimla: SHIMLA_HOTELS,
      Manali: MANALI_HOTELS,
      Dalhousie: DALHOUSIE_HOTELS,
      Amritsar: AMRITSAR_HOTELS,
    },
    vehicleRates: {
      dzireChd: 22500, dzireDel: 27000,
      ertigaChd: 36000, ertigaDel: 42000,
      innovaChd: 45000, innovaDel: 50000,
      tempo12Chd: 60000, tempo12Del: 80000,
      tempo16Chd: 65000, tempo16Del: 85000,
    },
    itineraries: [
      { dayNumber: 1, title: "Delhi / Chandigarh – Shimla (Approx. 350 km / 8–9 hrs)", startLocation: "Delhi / Chandigarh", destination: "Shimla", description: "Arrival pickup and drive to Shimla via Pinjore Garden & Timber Trail Parwanoo. Dinner & overnight stay in Shimla.", activities: ["Arrival transfer"], sightseeing: ["Pinjore Garden", "Timber Trail"], mealsIncluded: "Dinner", stayDestination: "Shimla", overnightStay: "Shimla", isArrivalDay: true, isDepartureDay: false },
      { dayNumber: 2, title: "Shimla – Kufri Excursion & City Tour", startLocation: "Shimla", destination: "Shimla", description: "Visit Kufri, Himalayan Nature Park, Green Valley, Fagu Valley, Kali Bari Temple, Jakhu Temple, The Ridge, Christ Church, Scandal Point, Lakkar Bazaar & Mall Road. Dinner & overnight stay in Shimla.", activities: ["Kufri & Shimla sightseeing"], sightseeing: ["Kufri", "The Ridge", "Christ Church"], mealsIncluded: "Breakfast & Dinner", stayDestination: "Shimla", overnightStay: "Shimla", isArrivalDay: false, isDepartureDay: false },
      { dayNumber: 3, title: "Shimla – Manali (Approx. 250–270 km / 7–9 hrs)", startLocation: "Shimla", destination: "Manali", description: "Drive to Manali via Sundernagar Lake, Pandoh Dam & Hanogi Mata Temple. Dinner & overnight stay in Manali.", activities: ["Drive to Manali"], sightseeing: ["Sundernagar Lake", "Pandoh Dam", "Hanogi Mata Temple"], mealsIncluded: "Breakfast & Dinner", stayDestination: "Manali", overnightStay: "Manali", isArrivalDay: false, isDepartureDay: false },
      { dayNumber: 4, title: "Manali – Solang Valley & Vashisht", startLocation: "Manali", destination: "Manali", description: "Excursion to Solang Valley (optional paragliding, zorbing, snow activities; Rohtang Pass extra) and Vashisht Village hot springs. Dinner & overnight stay in Manali.", activities: ["Solang Valley excursion"], sightseeing: ["Solang Valley", "Vashisht"], mealsIncluded: "Breakfast & Dinner", stayDestination: "Manali", overnightStay: "Manali", isArrivalDay: false, isDepartureDay: false },
      { dayNumber: 5, title: "Manali Local Sightseeing", startLocation: "Manali", destination: "Manali", description: "Visit Hadimba Devi Temple, Ghatotkacha Temple, Club House, Tibetan Monastery, Van Vihar & Mall Road. Dinner & overnight stay in Manali.", activities: ["Manali city sightseeing"], sightseeing: ["Hadimba Devi Temple", "Tibetan Monastery", "Van Vihar"], mealsIncluded: "Breakfast & Dinner", stayDestination: "Manali", overnightStay: "Manali", isArrivalDay: false, isDepartureDay: false },
      { dayNumber: 6, title: "Manali – Dalhousie via Kangra Valley (Approx. 330 km / 9–11 hrs)", startLocation: "Manali", destination: "Dalhousie", description: "Drive through Kangra Valley visiting Shiva Temple & Palampur Tea Gardens en route to Dalhousie. Overnight stay in Dalhousie.", activities: ["Drive via Palampur Tea Gardens"], sightseeing: ["Palampur Tea Gardens", "Shiva Temple"], mealsIncluded: "Breakfast & Dinner", stayDestination: "Dalhousie", overnightStay: "Dalhousie", isArrivalDay: false, isDepartureDay: false },
      { dayNumber: 7, title: "Dalhousie – Khajjiar Excursion", startLocation: "Dalhousie", destination: "Dalhousie", description: "Excursion to Khajjiar (Mini Switzerland of India), Kalatop Wildlife Sanctuary, Khajji Nag Temple & Khajjiar Lake (Chamba optional extra). Dinner & overnight stay in Dalhousie.", activities: ["Khajjiar excursion"], sightseeing: ["Khajjiar", "Kalatop Wildlife Sanctuary", "Khajjiar Lake"], mealsIncluded: "Breakfast & Dinner", stayDestination: "Dalhousie", overnightStay: "Dalhousie", isArrivalDay: false, isDepartureDay: false },
      { dayNumber: 8, title: "Dalhousie – Amritsar (Wagah Border & Golden Temple) (Approx. 200 km / 5–6 hrs)", startLocation: "Dalhousie", destination: "Amritsar", description: "Drive to Amritsar. Attend the Wagah Border Beating Retreat ceremony and visit Sri Harmandir Sahib (Golden Temple) & Jallianwala Bagh. Overnight stay in Amritsar.", activities: ["Wagah Border Ceremony", "Golden Temple Darshan"], sightseeing: ["Wagah Border", "Golden Temple", "Jallianwala Bagh"], mealsIncluded: "Breakfast & Dinner", stayDestination: "Amritsar", overnightStay: "Amritsar", isArrivalDay: false, isDepartureDay: false },
      { dayNumber: 9, title: "Amritsar – Delhi Departure (Approx. 450–500 km / 8–10 hrs)", startLocation: "Amritsar", destination: "Delhi", description: "After breakfast, check out and drive to Delhi Airport or Railway Station for your onward journey.", activities: ["Departure transfer"], sightseeing: [], mealsIncluded: "Breakfast", stayDestination: "Departure", overnightStay: "None", isArrivalDay: false, isDepartureDay: true },
    ],
  }),

  // 8. Himachal Package 6 (9N/10D: 2N Shimla, 3N Manali, 1N Dharamshala, 2N Dalhousie, 1N Amritsar)
  buildHimachalPackage({
    slug: "himachal-shimla-manali-dharamshala-dalhousie-amritsar-9n10d",
    title: "Complete Himachal & Amritsar Circuit — 9N/10D",
    durationNights: 9,
    durationDays: 10,
    locations: ["Delhi", "Chandigarh", "Shimla", "Manali", "Dharamshala", "Dalhousie", "Amritsar"],
    shortDescription:
      "9 Nights / 10 Days complete Himachal & Amritsar tour (2N Shimla + 3N Manali + 1N Dharamshala + 2N Dalhousie + 1N Amritsar) on MAP meals.",
    overview:
      "Comprehensive 9 Nights / 10 Days Himachal & Punjab circuit covering Shimla (2N), Manali (3N), Dharamshala (1N), Dalhousie (2N), and Amritsar (1N) on MAP meal plan (Breakfast + Dinner) with 11 hotel tiers and private vehicle Ex-Chandigarh or Ex-Delhi.",
    highlights: [
      "2N Shimla + 3N Manali + 1N Dharamshala + 2N Dalhousie + 1N Amritsar",
      "Daily Breakfast & Dinner (MAP) included",
      "11 hotel tier options (3★ Standard to 4.5★ Premium)",
      "Private vehicle options (Swift Dzire, Ertiga, Innova Crysta, 12/16-Seater Tempo)",
    ],
    featured: true,
    sourceTab: "Package 6 (gid=0)",
    extraNotes: [
      "Detailed day-by-day itinerary doc linked on the supplier sheet (HP 06) had restricted access (401); stay nights and tariff tables are fully verified.",
    ],
    tierRates: makeHpTiers([
      [20800, 7600, 6200, 4400],
      [22000, 8200, 6700, 5400],
      [24200, 8900, 7200, 5500],
      [26300, 9300, 7800, 6000],
      [30200, 10300, 8600, 7300],
      [32000, 10000, 8400, 6500],
      [35300, 11300, 9800, 7200],
      [38800, 13800, 11600, 9800],
      [44200, 16200, 12400, 8800],
      [55400, 17700, 15500, 10800],
      [64500, 19200, 16700, 12600],
    ]),
    hotelsByCity: {
      Shimla: SHIMLA_HOTELS,
      Manali: MANALI_HOTELS,
      Dharamshala: [
        "Hotel Seven Seas (Super Deluxe)",
        "Hotel The Origin (Super Deluxe)",
        "Hotel AK Continental (Super Deluxe)",
        "Aliza Inn And Suites (Executive Room)",
        "Hotel 7 Days Inn (Executive Room)",
        "Hotel 360 by D Polo (Deluxe Balcony/Valley View)",
        "7 Days Inn (Premium Suites) / Angels Inn Resort (Executive)",
        "Hotel 360 by D Polo (Super Deluxe Balcony/River View)",
        "Katson Castle / DN Resort (Super Deluxe)",
        "Best Western Plus Revanta (Superior Room)",
        "Best Western Plus Revanta (Deluxe Balcony) / Mastiff Select Mandavya",
      ],
      Dalhousie: DALHOUSIE_HOTELS,
      Amritsar: AMRITSAR_HOTELS,
    },
    vehicleRates: {
      dzireChd: 25000, dzireDel: 30000,
      ertigaChd: 40000, ertigaDel: 45000,
      innovaChd: 50000, innovaDel: 55000,
      tempo12Chd: 65000, tempo12Del: 85000,
      tempo16Chd: 70000, tempo16Del: 90000,
    },
    itineraries: [],
  }),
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
