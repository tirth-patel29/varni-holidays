export type KailashCategoryId =
  | "lhasa"
  | "lhasa-ebc"
  | "kathmandu-lhasa"
  | "china-lhasa-ebc";

export type KailashVariantSlug =
  | "kailash-via-lhasa"
  | "kailash-via-lhasa-ebc"
  | "kailash-via-lhasa-ebc-ali-flight"
  | "kailash-via-kathmandu-lhasa"
  | "kailash-via-china-lhasa-ebc";

export interface KailashDepartureBatch {
  code: string;
  monthLabel: string;
  startDateIso: string; // YYYY-MM-DD
  startDateDisplay: string;
  endDateDisplay: string;
  sourceNote?: string;
}

export interface KailashExclusiveTier {
  minPax: number;
  maxPax: number | null;
  label: string;
  pricePerPersonUsd: number;
}

export interface KailashItineraryDay {
  day: number;
  title: string;
  elevation?: string;
  summary: string;
  highlights: string[];
  meals?: string;
  stay?: string;
}

export interface KailashVariant {
  slug: KailashVariantSlug;
  categoryId: KailashCategoryId;
  title: string;
  shortTitle: string;
  subtitle: string;
  tourCode: string;
  durationNights: number;
  durationDays: number;
  durationLabel: string;
  entryExit: string;
  routeSummary: string;
  routeMapImage: string;
  routeMapTitle: string;
  heroImage: string;
  startingPriceUsd: number;
  sicPriceUsd: number;
  sicLabel: string;
  exclusiveTiers: KailashExclusiveTier[];
  singleRoomSupplementUsd: number;
  singleRoomNote: string;
  hotSpringSupplementUsd: number | null;
  nriForeignSupplementUsd: number | null;
  bookingDepositUsd: number;
  bookingDepositInr: number;
  depositConflictNote?: string;
  departures: KailashDepartureBatch[];
  hotels: { location: string; hotel: string; notes?: string }[];
  inclusions: string[];
  exclusions: string[];
  itinerary: KailashItineraryDay[];
  highlights: string[];
}

export interface KailashCategory {
  id: KailashCategoryId;
  name: string;
  tagline: string;
  description: string;
  durationRange: string;
  startingPriceUsd: number;
  badge: string;
  heroImage: string;
  variantSlugs: KailashVariantSlug[];
}

export const KAILASH_PACKAGE_SLUG = "kailash-mansarovar-yatra-2027";

export const KAILASH_CATEGORIES: KailashCategory[] = [
  {
    id: "lhasa",
    name: "Kailash via Lhasa",
    tagline: "Classic Lhasa Overland Sacred Yatra",
    description:
      "Fly into Lhasa (3,650m) for gradual acclimatization, explore Potala Palace & Jokhang Temple, and journey overland across the Tibetan plateau to Lake Mansarovar and Mount Kailash.",
    durationRange: "11 Nights / 12 Days",
    startingPriceUsd: 2500,
    badge: "Most Direct Overland",
    heroImage: "/images/packages/kailash/lhasa-potala.jpg",
    variantSlugs: ["kailash-via-lhasa"],
  },
  {
    id: "lhasa-ebc",
    name: "Kailash via Lhasa + EBC",
    tagline: "Sacred Kailash with Everest North Base Camp",
    description:
      "Combine the spiritual Mount Kailash Parikrama with Rongbuk Monastery & Mount Everest North Base Camp (5,200m). Choose between the 15-day overland circuit or the 13-day Ali–Lhasa return flight.",
    durationRange: "12N/13D or 14N/15D",
    startingPriceUsd: 2850,
    badge: "2 Variants • EBC Included",
    heroImage: "/images/packages/kailash/everest-rongbuk.jpg",
    variantSlugs: ["kailash-via-lhasa-ebc", "kailash-via-lhasa-ebc-ali-flight"],
  },
  {
    id: "kathmandu-lhasa",
    name: "Kailash via Kathmandu + Lhasa",
    tagline: "Nepal & Tibet Cross-Himalayan Pilgrimage",
    description:
      "Begin with sacred darshan at Pashupatinath in Kathmandu, fly across the Himalayas to Lhasa, visit Everest Base Camp at Tingri/Rongbuk, and complete the full Kailash Mansarovar circuit.",
    durationRange: "15 Nights / 16 Days",
    startingPriceUsd: 3250,
    badge: "Pashupatinath + EBC",
    heroImage: "/images/packages/kailash/kathmandu-boudhanath.jpg",
    variantSlugs: ["kailash-via-kathmandu-lhasa"],
  },
  {
    id: "china-lhasa-ebc",
    name: "Kailash via China + Lhasa + EBC",
    tagline: "Grand Trans-China Sky Train & Kailash Expedition",
    description:
      "An extraordinary 24-day cultural & spiritual odyssey through Shanghai, Beijing, Xi'an, and Xining — boarding the famous Qinghai–Tibet Sky Train to Lhasa, Everest Base Camp & Mount Kailash.",
    durationRange: "23 Nights / 24 Days",
    startingPriceUsd: 4150,
    badge: "Sky Train + China Icons",
    heroImage: "/images/packages/kailash/xining-china.jpg",
    variantSlugs: ["kailash-via-china-lhasa-ebc"],
  },
];

export const KAILASH_VARIANTS: Record<KailashVariantSlug, KailashVariant> = {
  "kailash-via-lhasa": {
    slug: "kailash-via-lhasa",
    categoryId: "lhasa",
    title: "Mount Kailash via Lhasa — NRI Special",
    shortTitle: "Kailash via Lhasa (11N/12D)",
    subtitle: "Lhasa • Gyantse • Shigatse • Saga • Mansarovar • Kailash Parikrama",
    tourCode: "NFML 400",
    durationNights: 11,
    durationDays: 12,
    durationLabel: "11 Nights / 12 Days",
    entryExit: "Lhasa – Lhasa",
    routeSummary:
      "Lhasa (2N) → Gyantse / Shigatse (1N) → Saga (1N) → Lake Mansarovar (1N) → Darchen (1N) → Dirapuk (1N) → Zuthulpuk (1N) → Saga (1N) → Shigatse (1N) → Lhasa (1N)",
    routeMapImage: "/images/packages/kailash/maps/route-map-kathmandu-lhasa.jpeg",
    routeMapTitle: "Mount Kailash via Lhasa Route Map",
    heroImage: "/images/packages/kailash/lhasa-potala.jpg",
    startingPriceUsd: 2500,
    sicPriceUsd: 2500,
    sicLabel: "Deluxe SIC (>25 Pax)",
    exclusiveTiers: [
      { minPax: 4, maxPax: 8, label: "4–8 Pax (Private Group)", pricePerPersonUsd: 3350 },
      { minPax: 9, maxPax: 12, label: "9–12 Pax (Private Group)", pricePerPersonUsd: 3150 },
      { minPax: 13, maxPax: 20, label: "13–20 Pax (Private Group)", pricePerPersonUsd: 2850 },
      { minPax: 21, maxPax: null, label: "21+ Pax (Private Group)", pricePerPersonUsd: 2650 },
    ],
    singleRoomSupplementUsd: 550,
    singleRoomNote:
      "Single room supplement ($550) applies in Lhasa, Shigatse, Saga & Darchen only; dormitory/shared stays apply at Mansarovar, Dirapuk & Zuthulpuk.",
    hotSpringSupplementUsd: null,
    nriForeignSupplementUsd: null,
    bookingDepositUsd: 500,
    bookingDepositInr: 25000,
    highlights: [
      "2 nights acclimatization in Lhasa with Potala Palace, Jokhang Temple & Barkhor Street",
      "Yamdrok Tso Turquoise Lake & Karola Glacier en route to Gyantse & Shigatse",
      "Full 52 km Mount Kailash Parikrama (Kora) via Yamadwar, Dirapuk & Dolma La Pass (5,630m)",
      "Holy Lake Mansarovar Parikrama & Dip",
    ],
    departures: [
      { code: "NFML801", monthLabel: "May 2027", startDateIso: "2027-05-12", startDateDisplay: "12 May 2027", endDateDisplay: "23 May 2027" },
      { code: "NFML802", monthLabel: "May 2027", startDateIso: "2027-05-19", startDateDisplay: "19 May 2027", endDateDisplay: "30 May 2027" },
      { code: "NFML803", monthLabel: "June 2027", startDateIso: "2027-06-09", startDateDisplay: "09 Jun 2027", endDateDisplay: "20 Jun 2027" },
      { code: "NFML804", monthLabel: "June 2027", startDateIso: "2027-06-23", startDateDisplay: "23 Jun 2027", endDateDisplay: "04 Jul 2027" },
      { code: "NFML805", monthLabel: "July 2027", startDateIso: "2027-07-07", startDateDisplay: "07 Jul 2027", endDateDisplay: "18 Jul 2027" },
      { code: "NFML806", monthLabel: "July 2027", startDateIso: "2027-07-21", startDateDisplay: "21 Jul 2027", endDateDisplay: "01 Aug 2027" },
      { code: "NFML807", monthLabel: "August 2027", startDateIso: "2027-08-04", startDateDisplay: "04 Aug 2027", endDateDisplay: "15 Aug 2027" },
      { code: "NFML808", monthLabel: "August 2027", startDateIso: "2027-08-18", startDateDisplay: "18 Aug 2027", endDateDisplay: "29 Aug 2027" },
      { code: "NFML809", monthLabel: "September 2027", startDateIso: "2027-09-01", startDateDisplay: "01 Sep 2027", endDateDisplay: "12 Sep 2027", sourceNote: "Source doc lists Sept batch" },
      { code: "NFML810", monthLabel: "September 2027", startDateIso: "2027-09-15", startDateDisplay: "15 Sep 2027", endDateDisplay: "26 Sep 2027" },
      { code: "NFML811", monthLabel: "October 2027", startDateIso: "2027-10-11", startDateDisplay: "11 Oct 2027", endDateDisplay: "22 Oct 2027" },
    ],
    hotels: [
      { location: "Lhasa", hotel: "4★ Tibetan Heritage / Lhasa Gang-Gyan or similar" },
      { location: "Shigatse", hotel: "4★ Gesar Hotel / Shigatse Hotel or similar" },
      { location: "Saga", hotel: "3★ Saga Hotel / Grand New Saga or similar" },
      { location: "Lake Mansarovar", hotel: "Chiu Monastery / Lakeside Guesthouse (Dormitory)" },
      { location: "Darchen", hotel: "3★ Himalaya Kailash Hotel or similar" },
      { location: "Dirapuk & Zuthulpuk", hotel: "Monastery Guesthouse (Basic Dormitory)" },
    ],
    inclusions: [
      "Twin/triple sharing hotel accommodation in Lhasa, Shigatse, Saga & Darchen; guesthouse during Parikrama",
      "All Tibetan vegetarian meals (Breakfast, Lunch & Dinner) prepared by experienced Nepali/Tibetan kitchen crew",
      "Tibet Travel Permit (TTB), Alien's Travel Permit & Kailash Military Permit",
      "Deluxe AC Tourist Bus / Coach in Tibet & support truck for luggage",
      "English-speaking Tibetan Guide & Nepali Tour Leader",
      "Oxygen cylinders for emergency medical use & Yak/Porter arrangement assistance",
    ],
    exclusions: [
      "International / Domestic flights to and from Lhasa",
      "Chinese Group/Individual Visa fees",
      "Personal Pony / Porter hire during 3-day Kailash Parikrama",
      "Travel, medical & emergency evacuation insurance",
      "Single room supplement ($550), tips, laundry & personal expenses",
    ],
    itinerary: [
      { day: 1, title: "Arrive Lhasa", elevation: "3,650m", summary: "Arrive at Lhasa Gonggar Airport or Railway Station. Warm welcome and transfer to hotel for complete rest and acclimatization.", highlights: ["Airport reception", "Acclimatization rest"] },
      { day: 2, title: "Lhasa Sightseeing — Potala & Jokhang", elevation: "3,650m", summary: "Visit the iconic Potala Palace, Jokhang Temple, and vibrant Barkhor Street market.", highlights: ["Potala Palace", "Jokhang Temple", "Barkhor Bazaar"] },
      { day: 3, title: "Lhasa → Yamdrok Lake → Gyantse → Shigatse", elevation: "3,850m", summary: "Scenic drive crossing Kamba La Pass (4,794m) overlooking Yamdrok Tso and Karola Glacier to Shigatse.", highlights: ["Yamdrok Tso", "Karola Glacier", "Tashilhunpo view"] },
      { day: 4, title: "Shigatse → Saga", elevation: "4,600m", summary: "Drive along the Brahmaputra (Yarlung Tsangpo) valley through Lhatse and Sangsang to Saga.", highlights: ["Yarlung Tsangpo Valley", "Tibetan Plateau"] },
      { day: 5, title: "Saga → Lake Mansarovar", elevation: "4,590m", summary: "Cross Mayum La Pass (5,211m) for your first sacred darshan of Mount Kailash and Lake Mansarovar.", highlights: ["First Darshan of Mt. Kailash", "Mansarovar Parikrama"] },
      { day: 6, title: "Mansarovar Puja → Darchen", elevation: "4,670m", summary: "Morning holy bath & puja at Lake Mansarovar before a short drive to Darchen base camp.", highlights: ["Mansarovar Puja & Snan", "Darchen Base"] },
      { day: 7, title: "Kailash Parikrama Day 1: Darchen → Yamadwar → Dirapuk", elevation: "4,900m", summary: "Drive to Yamadwar and trek 12 km along Lha Chu valley to Dirapuk facing the majestic North Face.", highlights: ["Yamadwar", "North Face Darshan", "12 km Trek"] },
      { day: 8, title: "Kailash Parikrama Day 2: Dirapuk → Dolma La Pass → Zuthulpuk", elevation: "5,630m", summary: "Cross the highest point at Dolma La Pass (5,630m), pass Gauri Kund, and descend 22 km to Zuthulpuk.", highlights: ["Dolma La Pass (5,630m)", "Gauri Kund", "22 km Trek"] },
      { day: 9, title: "Kailash Parikrama Day 3: Zuthulpuk → Darchen → Saga", elevation: "4,600m", summary: "Complete the final 8 km trek, meet the coach, and drive back to Saga.", highlights: ["Parikrama Completion", "Return to Saga"] },
      { day: 10, title: "Saga → Shigatse", elevation: "3,850m", summary: "Return drive across the Tibetan plateau to Shigatse.", highlights: ["Plateau Drive", "Shigatse Overnight"] },
      { day: 11, title: "Shigatse → Lhasa", elevation: "3,650m", summary: "Follow the friendship highway back to Lhasa with farewell dinner.", highlights: ["Yarlung River Gorge", "Farewell Dinner"] },
      { day: 12, title: "Depart Lhasa", elevation: "3,650m", summary: "Transfer to Lhasa Gonggar Airport for onward departure with divine blessings.", highlights: ["Airport Transfer"] },
    ],
  },

  "kailash-via-lhasa-ebc": {
    slug: "kailash-via-lhasa-ebc",
    categoryId: "lhasa-ebc",
    title: "Holy Mt. Kailash via Lhasa with Everest Base Camp — NRI Special",
    shortTitle: "Lhasa + EBC Overland (14N/15D)",
    subtitle: "Lhasa • Shigatse • Rongbuk / EBC • Saga • Mansarovar • Kailash Parikrama",
    tourCode: "NFML 400",
    durationNights: 14,
    durationDays: 15,
    durationLabel: "14 Nights / 15 Days",
    entryExit: "Lhasa – Lhasa",
    routeSummary:
      "Lhasa (3N) → Shigatse (1N) → Everest Base Camp / Rongbuk (1N) → Saga (1N) → Mansarovar (1N) → Darchen (1N) → Dirapuk (1N) → Zuthulpuk (1N) → Darchen/Saga (2N) → Shigatse (1N) → Lhasa (1N)",
    routeMapImage: "/images/packages/kailash/maps/route-map-kathmandu-lhasa.jpeg",
    routeMapTitle: "Mount Kailash via Lhasa & Everest Base Camp Route Map",
    heroImage: "/images/packages/kailash/everest-rongbuk.jpg",
    startingPriceUsd: 2850,
    sicPriceUsd: 2850,
    sicLabel: "Special Deluxe SIC (25 Pax)",
    exclusiveTiers: [
      { minPax: 5, maxPax: 8, label: "5–8 Pax (Exclusive Group)", pricePerPersonUsd: 3550 },
      { minPax: 9, maxPax: 14, label: "9–14 Pax (Exclusive Group)", pricePerPersonUsd: 3250 },
      { minPax: 15, maxPax: null, label: "15–19+ Pax (Exclusive Group)", pricePerPersonUsd: 3050 },
    ],
    singleRoomSupplementUsd: 650,
    singleRoomNote:
      "Single room supplement ($650) applies in Lhasa, Shigatse, Saga & Darchen; not available at EBC Camp, Mansarovar, Dirapuk or Zuthulpuk.",
    hotSpringSupplementUsd: 125,
    nriForeignSupplementUsd: null,
    bookingDepositUsd: 1000,
    bookingDepositInr: 50000,
    depositConflictNote:
      "Booking Procedure & Cancellation Policy specifies USD 1,000 / INR 50,000 advance (booking form footer notes USD 500 / INR 25,000).",
    highlights: [
      "3 nights in Lhasa including Sera Monastery, Potala Palace, Jokhang Temple & Barkhor Street",
      "Overnight near Rongbuk Monastery & Mt. Everest North Base Camp (5,200m)",
      "Optional Hot Spring Resort upgrade at Lake Mansarovar ($125/person)",
      "Full 3-day Kailash Kora across Dolma La Pass (5,630m)",
    ],
    departures: [
      { code: "NFML1001", monthLabel: "May 2027", startDateIso: "2027-05-11", startDateDisplay: "11 May 2027", endDateDisplay: "25 May 2027" },
      { code: "NFML1002", monthLabel: "May 2027", startDateIso: "2027-05-18", startDateDisplay: "18 May 2027", endDateDisplay: "01 Jun 2027" },
      { code: "NFML1003", monthLabel: "June 2027", startDateIso: "2027-06-08", startDateDisplay: "08 Jun 2027", endDateDisplay: "22 Jun 2027" },
      { code: "NFML1004", monthLabel: "June 2027", startDateIso: "2027-06-22", startDateDisplay: "22 Jun 2027", endDateDisplay: "06 Jul 2027" },
      { code: "NFML1005", monthLabel: "July 2027", startDateIso: "2027-07-06", startDateDisplay: "06 Jul 2027", endDateDisplay: "20 Jul 2027" },
      { code: "NFML1006", monthLabel: "July 2027", startDateIso: "2027-07-20", startDateDisplay: "20 Jul 2027", endDateDisplay: "03 Aug 2027" },
      { code: "NFML1007", monthLabel: "August 2027", startDateIso: "2027-08-03", startDateDisplay: "03 Aug 2027", endDateDisplay: "17 Aug 2027" },
      { code: "NFML1008", monthLabel: "August 2027", startDateIso: "2027-08-17", startDateDisplay: "17 Aug 2027", endDateDisplay: "31 Aug 2027" },
      { code: "NFML1009", monthLabel: "September 2027", startDateIso: "2027-08-31", startDateDisplay: "31 Aug 2027", endDateDisplay: "14 Sep 2027" },
      { code: "NFML1010", monthLabel: "September 2027", startDateIso: "2027-09-14", startDateDisplay: "14 Sep 2027", endDateDisplay: "28 Sep 2027" },
      { code: "NFML1011", monthLabel: "October 2027", startDateIso: "2027-10-12", startDateDisplay: "12 Oct 2027", endDateDisplay: "26 Oct 2027" },
    ],
    hotels: [
      { location: "Lhasa", hotel: "4★ Tibetan Heritage / Lhasa Gang-Gyan or similar" },
      { location: "Shigatse", hotel: "4★ Gesar Hotel or similar" },
      { location: "Everest Base Camp", hotel: "Rongbuk Guesthouse / Eco Tent Camp" },
      { location: "Saga", hotel: "3★ Saga Hotel or similar" },
      { location: "Mansarovar", hotel: "Guesthouse (Optional Hot Spring Resort at $125/pp)" },
      { location: "Darchen / Parikrama", hotel: "3★ Himalaya Hotel / Monastery Guesthouses" },
    ],
    inclusions: [
      "14 nights accommodation (4★/3★ hotels in cities, Rongbuk EBC camp, guesthouses on Parikrama)",
      "All pure vegetarian meals throughout the Tibet overland journey",
      "Tibet Travel Permit, EBC Permit, Alien's Travel Permit & Kailash Permit",
      "Eco-bus shuttle inside Qomolangma (Everest) National Reserve",
      "Deluxe AC coach, support vehicle, English-speaking Tibetan guide & Nepali crew",
    ],
    exclusions: [
      "Flights to/from Lhasa & Chinese Visa",
      "Hot Spring Resort supplement ($125/pp) & Single Room supplement ($650/pp)",
      "Pony/Porter hire during Kailash Kora",
      "Travel insurance & personal expenses",
    ],
    itinerary: [
      { day: 1, title: "Arrive Lhasa", elevation: "3,650m", summary: "Arrive in Lhasa and transfer to hotel for acclimatization.", highlights: ["Arrival", "Rest"] },
      { day: 2, title: "Lhasa — Potala Palace & Jokhang", elevation: "3,650m", summary: "Guided tour of Potala Palace, Jokhang Temple & Barkhor Street.", highlights: ["Potala Palace", "Jokhang Temple"] },
      { day: 3, title: "Lhasa — Drepung & Sera Monasteries", elevation: "3,650m", summary: "Explore Drepung and Sera Monasteries with afternoon monk debates.", highlights: ["Drepung", "Sera Monk Debates"] },
      { day: 4, title: "Lhasa → Yamdrok → Gyantse → Shigatse", elevation: "3,850m", summary: "Drive via Yamdrok Tso and Pelkor Chode Monastery to Shigatse.", highlights: ["Yamdrok Lake", "Gyantse Kumbum"] },
      { day: 5, title: "Shigatse → Rongbuk / Everest Base Camp", elevation: "5,200m", summary: "Cross Gawu La Pass with panoramic 5-peak Himalayan views to Rongbuk & Everest North Base Camp.", highlights: ["Everest North Face", "Rongbuk Monastery"] },
      { day: 6, title: "EBC → Tingri → Saga", elevation: "4,600m", summary: "Sunrise at Everest Base Camp followed by drive past Peiku Tso Lake to Saga.", highlights: ["Everest Sunrise", "Peiku Tso"] },
      { day: 7, title: "Saga → Lake Mansarovar", elevation: "4,590m", summary: "Drive via Paryang and Mayum La to sacred Lake Mansarovar.", highlights: ["Kailash First View", "Mansarovar"] },
      { day: 8, title: "Mansarovar → Darchen", elevation: "4,670m", summary: "Morning puja and holy dip at Mansarovar, transfer to Darchen.", highlights: ["Mansarovar Snan", "Darchen"] },
      { day: 9, title: "Parikrama Day 1: Darchen → Yamadwar → Dirapuk", elevation: "4,900m", summary: "Trek 12 km to Dirapuk facing Kailash North Face.", highlights: ["Yamadwar", "Dirapuk"] },
      { day: 10, title: "Parikrama Day 2: Dirapuk → Dolma La → Zuthulpuk", elevation: "5,630m", summary: "Cross Dolma La Pass (5,630m) and descend to Zuthulpuk.", highlights: ["Dolma La Pass", "Gauri Kund"] },
      { day: 11, title: "Parikrama Day 3: Zuthulpuk → Darchen", elevation: "4,670m", summary: "Complete 8 km trek and rest in Darchen.", highlights: ["Kora Completion"] },
      { day: 12, title: "Darchen → Saga", elevation: "4,600m", summary: "Drive back across the high plateau to Saga.", highlights: ["Plateau Return"] },
      { day: 13, title: "Saga → Shigatse", elevation: "3,850m", summary: "Continue overland back to Shigatse.", highlights: ["Shigatse"] },
      { day: 14, title: "Shigatse → Lhasa", elevation: "3,650m", summary: "Return to Lhasa for final evening and farewell dinner.", highlights: ["Lhasa Return"] },
      { day: 15, title: "Depart Lhasa", elevation: "3,650m", summary: "Airport transfer for onward flight.", highlights: ["Departure"] },
    ],
  },

  "kailash-via-lhasa-ebc-ali-flight": {
    slug: "kailash-via-lhasa-ebc-ali-flight",
    categoryId: "lhasa-ebc",
    title: "Holy Mt. Kailash via Lhasa with EBC & Ali–Lhasa Flight — NRI Special",
    shortTitle: "Lhasa + EBC + Ali Flight (12N/13D)",
    subtitle: "Time-Saving Return Flight from Ngari Gunsa (Ali) to Lhasa",
    tourCode: "NFML 500",
    durationNights: 12,
    durationDays: 13,
    durationLabel: "12 Nights / 13 Days",
    entryExit: "Lhasa – Ali Flight – Lhasa",
    routeSummary:
      "Lhasa (3N) → Shigatse (1N) → Everest Base Camp (1N) → Saga (1N) → Mansarovar (1N) → Darchen (1N) → Dirapuk (1N) → Zuthulpuk (1N) → Ali / Shiquanhe (1N) → Flight to Lhasa (1N)",
    routeMapImage: "/images/packages/kailash/maps/route-map-lhasa-ali-flight.jpeg",
    routeMapTitle: "Mount Kailash via Lhasa & Ali–Lhasa Flight Route Map",
    heroImage: "/images/packages/kailash/kailash-north.jpg",
    startingPriceUsd: 3950,
    sicPriceUsd: 3950,
    sicLabel: "Special Deluxe Yatra (SIC)",
    exclusiveTiers: [
      { minPax: 5, maxPax: 8, label: "5–8 Pax (Exclusive Group)", pricePerPersonUsd: 4650 },
      { minPax: 9, maxPax: 14, label: "9–14 Pax (Exclusive Group)", pricePerPersonUsd: 4350 },
      { minPax: 15, maxPax: null, label: "15–19+ Pax (Exclusive Group)", pricePerPersonUsd: 4150 },
    ],
    singleRoomSupplementUsd: 650,
    singleRoomNote:
      "Single room supplement ($650) applies in Lhasa, Shigatse, Saga, Darchen & Ali; shared guesthouse at EBC, Mansarovar, Dirapuk & Zuthulpuk.",
    hotSpringSupplementUsd: 125,
    nriForeignSupplementUsd: null,
    bookingDepositUsd: 1000,
    bookingDepositInr: 50000,
    depositConflictNote:
      "Booking Procedure specifies USD 1,000 / INR 50,000 advance (form footer notes USD 500 / INR 25,000).",
    highlights: [
      "Includes domestic flight from Ngari Gunsa (Ali) back to Lhasa — saves 2 long overland return days",
      "3 nights Lhasa acclimatization + Rongbuk / Everest North Base Camp",
      "Full 3-day Kailash Parikrama via Dolma La Pass",
      "Optional Mansarovar Hot Spring Resort ($125/pp)",
    ],
    departures: [
      { code: "NFMA 901", monthLabel: "May 2027", startDateIso: "2027-05-11", startDateDisplay: "11 May 2027", endDateDisplay: "23 May 2027" },
      { code: "NFMA 902", monthLabel: "May 2027", startDateIso: "2027-05-18", startDateDisplay: "18 May 2027", endDateDisplay: "30 May 2027" },
      { code: "NFMA 903", monthLabel: "June 2027", startDateIso: "2027-06-08", startDateDisplay: "08 Jun 2027", endDateDisplay: "20 Jun 2027" },
      { code: "NFMA 904", monthLabel: "June 2027", startDateIso: "2027-06-22", startDateDisplay: "22 Jun 2027", endDateDisplay: "04 Jul 2027" },
      { code: "NFMA 905", monthLabel: "July 2027", startDateIso: "2027-07-06", startDateDisplay: "06 Jul 2027", endDateDisplay: "18 Jul 2027" },
      { code: "NFMA 906", monthLabel: "July 2027", startDateIso: "2027-07-20", startDateDisplay: "20 Jul 2027", endDateDisplay: "01 Aug 2027" },
      { code: "NFMA 907", monthLabel: "August 2027", startDateIso: "2027-08-03", startDateDisplay: "03 Aug 2027", endDateDisplay: "15 Aug 2027" },
      { code: "NFMA 908", monthLabel: "August 2027", startDateIso: "2027-08-17", startDateDisplay: "17 Aug 2027", endDateDisplay: "29 Aug 2027" },
      { code: "NFMA 909", monthLabel: "September 2027", startDateIso: "2027-08-31", startDateDisplay: "31 Aug 2027", endDateDisplay: "12 Sep 2027" },
      { code: "NFMA 910", monthLabel: "September 2027", startDateIso: "2027-09-14", startDateDisplay: "14 Sep 2027", endDateDisplay: "26 Sep 2027" },
      { code: "NFMA 911", monthLabel: "October 2027", startDateIso: "2027-10-12", startDateDisplay: "12 Oct 2027", endDateDisplay: "24 Oct 2027" },
    ],
    hotels: [
      { location: "Lhasa", hotel: "4★ Tibetan Heritage / Gang-Gyan Hotel or similar" },
      { location: "Shigatse & Ali", hotel: "4★ Gesar Hotel (Shigatse) / Ali Grand Hotel" },
      { location: "EBC & Mansarovar", hotel: "Rongbuk Camp / Mansarovar Guesthouse" },
      { location: "Darchen / Parikrama", hotel: "3★ Himalaya Hotel / Dirapuk & Zuthulpuk Guesthouses" },
    ],
    inclusions: [
      "One-way domestic flight from Ngari Gunsa (Ali) to Lhasa (economy class)",
      "12 nights accommodation & all pure vegetarian meals in Tibet",
      "All Tibet Travel Permits, EBC Permit & Kailash Military Permits",
      "AC Coach, support truck, Tibetan English-speaking guide & Nepali crew",
    ],
    exclusions: [
      "International flights to/from Lhasa & Chinese Visa",
      "Hot Spring Resort supplement ($125/pp) & Single Room supplement ($650/pp)",
      "Personal Pony/Porter during Parikrama & travel insurance",
    ],
    itinerary: [
      { day: 1, title: "Arrive Lhasa", elevation: "3,650m", summary: "Arrive in Lhasa and transfer to hotel for acclimatization.", highlights: ["Lhasa Arrival"] },
      { day: 2, title: "Lhasa — Potala Palace & Jokhang", elevation: "3,650m", summary: "Visit Potala Palace, Jokhang Temple & Barkhor Street.", highlights: ["Potala Palace", "Jokhang"] },
      { day: 3, title: "Lhasa — Drepung & Sera Monasteries", elevation: "3,650m", summary: "Guided monastery visits for optimal altitude readiness.", highlights: ["Sera Monastery"] },
      { day: 4, title: "Lhasa → Yamdrok → Shigatse", elevation: "3,850m", summary: "Drive via Yamdrok Tso and Karola Glacier to Shigatse.", highlights: ["Yamdrok Tso"] },
      { day: 5, title: "Shigatse → Everest Base Camp (Rongbuk)", elevation: "5,200m", summary: "Ascend to Everest North Base Camp and Rongbuk Monastery.", highlights: ["Everest Base Camp"] },
      { day: 6, title: "EBC → Saga", elevation: "4,600m", summary: "Morning Everest views and drive across Tingri plains to Saga.", highlights: ["Peiku Tso", "Saga"] },
      { day: 7, title: "Saga → Lake Mansarovar", elevation: "4,590m", summary: "Drive to sacred Lake Mansarovar for evening darshan.", highlights: ["Mansarovar"] },
      { day: 8, title: "Mansarovar → Darchen", elevation: "4,670m", summary: "Morning puja and holy bath, then drive to Darchen.", highlights: ["Mansarovar Puja", "Darchen"] },
      { day: 9, title: "Parikrama Day 1: Darchen → Yamadwar → Dirapuk", elevation: "4,900m", summary: "12 km trek to Dirapuk facing Kailash North Face.", highlights: ["Dirapuk"] },
      { day: 10, title: "Parikrama Day 2: Dirapuk → Dolma La → Zuthulpuk", elevation: "5,630m", summary: "Cross Dolma La Pass (5,630m) to Zuthulpuk.", highlights: ["Dolma La Pass"] },
      { day: 11, title: "Parikrama Day 3: Zuthulpuk → Darchen → Ali (Shiquanhe)", elevation: "4,255m", summary: "Finish Kora and drive west to Ali (Shiquanhe).", highlights: ["Ali Drive"] },
      { day: 12, title: "Fly Ali (Ngari Gunsa) → Lhasa", elevation: "3,650m", summary: "Board morning flight from Ali back to Lhasa; rest & farewell dinner.", highlights: ["Ali–Lhasa Flight"] },
      { day: 13, title: "Depart Lhasa", elevation: "3,650m", summary: "Transfer to Lhasa airport for onward flight.", highlights: ["Departure"] },
    ],
  },

  "kailash-via-kathmandu-lhasa": {
    slug: "kailash-via-kathmandu-lhasa",
    categoryId: "kathmandu-lhasa",
    title: "Mount Kailash via Kathmandu & Lhasa — NRI Special",
    shortTitle: "Kathmandu + Lhasa + EBC (15N/16D)",
    subtitle: "Pashupatinath Darshan • Trans-Himalayan Flight • Everest Base Camp • Kailash",
    tourCode: "NFML 700 (Doc ref NFML701–711)",
    durationNights: 15,
    durationDays: 16,
    durationLabel: "15 Nights / 16 Days",
    entryExit: "Kathmandu – Lhasa – Kathmandu",
    routeSummary:
      "Kathmandu (2N) → Flight to Lhasa (2N) → Shigatse (1N) → Tingri / EBC (1N) → Saga (1N) → Mansarovar (1N) → Darchen (1N) → Dirapuk (1N) → Zuthulpuk (1N) → Saga (1N) → Shigatse (1N) → Lhasa (1N) → Flight to Kathmandu (1N)",
    routeMapImage: "/images/packages/kailash/maps/route-map-kathmandu-lhasa.jpeg",
    routeMapTitle: "Mount Kailash via Kathmandu & Lhasa Route Map",
    heroImage: "/images/packages/kailash/kathmandu-boudhanath.jpg",
    startingPriceUsd: 3250,
    sicPriceUsd: 3250,
    sicLabel: "Deluxe SIC (Min 20 Pax)",
    exclusiveTiers: [
      { minPax: 5, maxPax: 8, label: "5–8 Pax (Exclusive Group)", pricePerPersonUsd: 3850 },
      { minPax: 9, maxPax: 14, label: "9–14 Pax (Exclusive Group)", pricePerPersonUsd: 3650 },
      { minPax: 15, maxPax: null, label: "15–19+ Pax (Exclusive Group)", pricePerPersonUsd: 3450 },
    ],
    singleRoomSupplementUsd: 650,
    singleRoomNote:
      "Single room supplement ($650) applies in Kathmandu, Lhasa, Shigatse, Saga & Darchen.",
    hotSpringSupplementUsd: null,
    nriForeignSupplementUsd: 550,
    bookingDepositUsd: 500,
    bookingDepositInr: 25000,
    highlights: [
      "Pashupatinath Temple, Boudhanath Stupa & Budhanilkantha darshan in Kathmandu",
      "Scenic Trans-Himalayan Kathmandu ↔ Lhasa return flights included",
      "Includes Everest Base Camp (Tingri/Rongbuk) + full 3-day Kailash Parikrama",
      "Dedicated NRI / Foreign National visa & permit handling in Kathmandu",
    ],
    departures: [
      { code: "NFML701", monthLabel: "May 2027", startDateIso: "2027-05-10", startDateDisplay: "10 May 2027", endDateDisplay: "25 May 2027" },
      { code: "NFML702", monthLabel: "May 2027", startDateIso: "2027-05-17", startDateDisplay: "17 May 2027", endDateDisplay: "01 Jun 2027" },
      { code: "NFML703", monthLabel: "June 2027", startDateIso: "2027-06-07", startDateDisplay: "07 Jun 2027", endDateDisplay: "22 Jun 2027" },
      { code: "NFML704", monthLabel: "June 2027", startDateIso: "2027-06-21", startDateDisplay: "21 Jun 2027", endDateDisplay: "06 Jul 2027" },
      { code: "NFML705", monthLabel: "July 2027", startDateIso: "2027-07-05", startDateDisplay: "05 Jul 2027", endDateDisplay: "20 Jul 2027" },
      { code: "NFML706", monthLabel: "July 2027", startDateIso: "2027-07-19", startDateDisplay: "19 Jul 2027", endDateDisplay: "03 Aug 2027" },
      { code: "NFML707", monthLabel: "August 2027", startDateIso: "2027-08-02", startDateDisplay: "02 Aug 2027", endDateDisplay: "17 Aug 2027" },
      { code: "NFML708", monthLabel: "August 2027", startDateIso: "2027-08-16", startDateDisplay: "16 Aug 2027", endDateDisplay: "31 Aug 2027" },
      { code: "NFML709", monthLabel: "September 2027", startDateIso: "2027-08-30", startDateDisplay: "30 Aug 2027", endDateDisplay: "14 Sep 2027" },
      { code: "NFML710", monthLabel: "September 2027", startDateIso: "2027-09-13", startDateDisplay: "13 Sep 2027", endDateDisplay: "28 Sep 2027" },
      { code: "NFML711", monthLabel: "October 2027", startDateIso: "2027-10-07", startDateDisplay: "07 Oct 2027", endDateDisplay: "22 Oct 2027" },
    ],
    hotels: [
      { location: "Kathmandu", hotel: "4★ Hotel Soaltee / Hyatt Place / Radisson or similar" },
      { location: "Lhasa", hotel: "4★ Tibetan Heritage / Gang-Gyan Hotel" },
      { location: "Shigatse & Saga", hotel: "4★ Gesar Hotel / 3★ Saga Hotel" },
      { location: "Mansarovar / Parikrama", hotel: "Guesthouses & Dormitory Camps" },
    ],
    inclusions: [
      "Kathmandu ↔ Lhasa round-trip airfare",
      "3 nights in 4★ Kathmandu hotel with Pashupatinath & Boudhanath sightseeing",
      "12 nights in Tibet with all pure vegetarian meals & Tibet Permits",
      "Deluxe AC coach, Nepali Sherpa kitchen crew & Tibetan guide",
    ],
    exclusions: [
      "International flights to/from Kathmandu & Nepal Visa",
      "Chinese Group Visa fee (processed in Kathmandu)",
      "NRI / Foreign National Supplement ($550) & Single Room Supplement ($650)",
      "Pony/Porter hire & travel insurance",
    ],
    itinerary: [
      { day: 1, title: "Arrive Kathmandu", elevation: "1,400m", summary: "Arrival in Kathmandu, hotel transfer & Yatra briefing.", highlights: ["Kathmandu Welcome"] },
      { day: 2, title: "Kathmandu — Pashupatinath & Boudhanath", elevation: "1,400m", summary: "Morning darshan at Pashupatinath, Boudhanath Stupa & Budhanilkantha while Tibet Visa is finalized.", highlights: ["Pashupatinath", "Boudhanath"] },
      { day: 3, title: "Fly Kathmandu → Lhasa", elevation: "3,650m", summary: "Scenic Himalayan flight over Everest range into Lhasa; rest for acclimatization.", highlights: ["Himalayan Flight"] },
      { day: 4, title: "Lhasa Sightseeing — Potala & Jokhang", elevation: "3,650m", summary: "Visit Potala Palace, Jokhang Temple & Barkhor Street.", highlights: ["Potala Palace"] },
      { day: 5, title: "Lhasa → Yamdrok → Shigatse", elevation: "3,850m", summary: "Drive via Yamdrok Tso and Karola Glacier to Shigatse.", highlights: ["Yamdrok Tso"] },
      { day: 6, title: "Shigatse → Tingri / Everest Base Camp", elevation: "5,200m", summary: "Journey to Tingri and Rongbuk / Everest North Base Camp.", highlights: ["Everest North Face"] },
      { day: 7, title: "EBC → Saga", elevation: "4,600m", summary: "Drive across high plateau past Peiku Tso to Saga.", highlights: ["Saga"] },
      { day: 8, title: "Saga → Lake Mansarovar", elevation: "4,590m", summary: "Cross Mayum La Pass to holy Lake Mansarovar.", highlights: ["Mansarovar"] },
      { day: 9, title: "Mansarovar → Darchen", elevation: "4,670m", summary: "Morning puja and transfer to Darchen.", highlights: ["Mansarovar Puja"] },
      { day: 10, title: "Parikrama Day 1: Darchen → Dirapuk", elevation: "4,900m", summary: "Trek 12 km from Yamadwar to Dirapuk.", highlights: ["Dirapuk"] },
      { day: 11, title: "Parikrama Day 2: Dirapuk → Dolma La → Zuthulpuk", elevation: "5,630m", summary: "Cross Dolma La Pass (5,630m) to Zuthulpuk.", highlights: ["Dolma La Pass"] },
      { day: 12, title: "Parikrama Day 3: Zuthulpuk → Darchen → Saga", elevation: "4,600m", summary: "Complete Kora and drive to Saga.", highlights: ["Kora Completion"] },
      { day: 13, title: "Saga → Shigatse", elevation: "3,850m", summary: "Return overland to Shigatse.", highlights: ["Shigatse"] },
      { day: 14, title: "Shigatse → Lhasa", elevation: "3,650m", summary: "Drive back to Lhasa.", highlights: ["Lhasa"] },
      { day: 15, title: "Fly Lhasa → Kathmandu", elevation: "1,400m", summary: "Return flight to Kathmandu & farewell dinner.", highlights: ["Kathmandu Return"] },
      { day: 16, title: "Depart Kathmandu", elevation: "1,400m", summary: "Transfer to Tribhuvan International Airport.", highlights: ["Departure"] },
    ],
  },

  "kailash-via-china-lhasa-ebc": {
    slug: "kailash-via-china-lhasa-ebc",
    categoryId: "china-lhasa-ebc",
    title: "Holy Mt. Kailash via China & Lhasa with EBC — NRI Special",
    shortTitle: "China + Sky Train + Lhasa + EBC (23N/24D)",
    subtitle: "Shanghai • Beijing • Xi'an • Xining Sky Train • Lhasa • EBC • Kailash",
    tourCode: "NFMC 1100",
    durationNights: 23,
    durationDays: 24,
    durationLabel: "23 Nights / 24 Days",
    entryExit: "Shanghai – Shanghai",
    routeSummary:
      "Shanghai (2N) → Beijing (2N) → Xi'an (2N) → Xining (1N) → Qinghai–Tibet Train (1N) → Lhasa (3N) → Shigatse (1N) → EBC (1N) → Saga (1N) → Mansarovar (1N) → Darchen (1N) → Dirapuk (1N) → Zuthulpuk (1N) → Darchen/Saga (2N) → Shigatse (1N) → Lhasa (1N) → Flight to Shanghai (1N)",
    routeMapImage: "/images/packages/kailash/maps/route-map-china-lhasa.jpeg",
    routeMapTitle: "Mount Kailash via China, Sky Train & Lhasa Route Map",
    heroImage: "/images/packages/kailash/xining-china.jpg",
    startingPriceUsd: 4150,
    sicPriceUsd: 4150,
    sicLabel: "Special Deluxe SIC (25 Pax)",
    exclusiveTiers: [
      { minPax: 5, maxPax: 8, label: "5–8 Pax (Exclusive Group)", pricePerPersonUsd: 4850 },
      { minPax: 9, maxPax: 14, label: "9–14 Pax (Exclusive Group)", pricePerPersonUsd: 4550 },
      { minPax: 15, maxPax: null, label: "15–19+ Pax (Exclusive Group)", pricePerPersonUsd: 4350 },
    ],
    singleRoomSupplementUsd: 1250,
    singleRoomNote:
      "Single room supplement ($1,250) applies in China cities, Lhasa, Shigatse, Saga & Darchen; sleeper berths on Sky Train & guesthouses at EBC/Mansarovar/Parikrama.",
    hotSpringSupplementUsd: 125,
    nriForeignSupplementUsd: null,
    bookingDepositUsd: 500,
    bookingDepositInr: 25000,
    highlights: [
      "Explore Shanghai (Bund, Yu Garden), Beijing (Great Wall, Forbidden City), and Xi'an (Terracotta Warriors)",
      "Board the world's highest Qinghai–Tibet Sky Train from Xining to Lhasa",
      "Visit Everest North Base Camp (5,200m) + full Mount Kailash & Mansarovar Yatra",
      "Includes all domestic China sector flights & high-speed rail connections",
    ],
    departures: [
      { code: "NFMC 1101", monthLabel: "May 2027", startDateIso: "2027-05-03", startDateDisplay: "03 May 2027", endDateDisplay: "26 May 2027" },
      { code: "NFMC 1102", monthLabel: "May 2027", startDateIso: "2027-05-10", startDateDisplay: "10 May 2027", endDateDisplay: "02 Jun 2027" },
      { code: "NFMC 1103", monthLabel: "June 2027", startDateIso: "2027-05-31", startDateDisplay: "31 May 2027", endDateDisplay: "23 Jun 2027" },
      { code: "NFMC 1104", monthLabel: "June 2027", startDateIso: "2027-06-14", startDateDisplay: "14 Jun 2027", endDateDisplay: "07 Jul 2027" },
      { code: "NFMC 1105", monthLabel: "July 2027", startDateIso: "2027-06-28", startDateDisplay: "28 Jun 2027", endDateDisplay: "21 Jul 2027" },
      { code: "NFMC 1106", monthLabel: "July 2027", startDateIso: "2027-07-12", startDateDisplay: "12 Jul 2027", endDateDisplay: "04 Aug 2027" },
      { code: "NFMC 1107", monthLabel: "August 2027", startDateIso: "2027-07-26", startDateDisplay: "26 Jul 2027", endDateDisplay: "18 Aug 2027" },
      { code: "NFMC 1108", monthLabel: "August 2027", startDateIso: "2027-08-09", startDateDisplay: "09 Aug 2027", endDateDisplay: "01 Sep 2027" },
      { code: "NFMC 1109", monthLabel: "September 2027", startDateIso: "2027-08-30", startDateDisplay: "30 Aug 2027", endDateDisplay: "22 Sep 2027" },
      { code: "NFMC 1110", monthLabel: "September 2027", startDateIso: "2027-09-06", startDateDisplay: "06 Sep 2027", endDateDisplay: "29 Sep 2027" },
      { code: "NFMC 1111", monthLabel: "October 2027", startDateIso: "2027-10-04", startDateDisplay: "04 Oct 2027", endDateDisplay: "27 Oct 2027" },
    ],
    hotels: [
      { location: "Shanghai, Beijing & Xi'an", hotel: "4★ International Standard City Hotels" },
      { location: "Xining & Sky Train", hotel: "4★ Xining Hotel / Soft Sleeper 4-Berth Train Cabin" },
      { location: "Lhasa & Shigatse", hotel: "4★ Tibetan Heritage / Gesar Hotel" },
      { location: "EBC, Mansarovar & Parikrama", hotel: "Rongbuk Camp / Mansarovar & Monastery Guesthouses" },
    ],
    inclusions: [
      "4★ hotels in Shanghai, Beijing, Xi'an, Xining, Lhasa & Shigatse",
      "Bullet train / domestic flights across China + Qinghai–Tibet Sky Train soft sleeper",
      "Lhasa to Shanghai return flight included",
      "All China & Tibet sightseeing, entrance tickets, Tibet Permits & vegetarian meals in Tibet",
    ],
    exclusions: [
      "International flights to/from Shanghai & Chinese Visa",
      "Single room supplement ($1,250/pp) & Mansarovar Hot Spring Resort ($125/pp)",
      "Pony/Porter hire & travel insurance",
    ],
    itinerary: [
      { day: 1, title: "Arrive Shanghai", summary: "Arrive in Shanghai, transfer to hotel.", highlights: ["Shanghai Arrival"] },
      { day: 2, title: "Shanghai City Tour", summary: "Visit The Bund, Yu Garden, Jade Buddha Temple & Nanjing Road.", highlights: ["The Bund", "Yu Garden"] },
      { day: 3, title: "Shanghai → Beijing (Bullet Train)", summary: "High-speed rail to Beijing; Temple of Heaven visit.", highlights: ["High-Speed Rail", "Temple of Heaven"] },
      { day: 4, title: "Beijing — Great Wall & Forbidden City", summary: "Full-day excursion to the Great Wall & Forbidden City.", highlights: ["Great Wall", "Forbidden City"] },
      { day: 5, title: "Beijing → Xi'an", summary: "Travel to Xi'an, ancient Silk Road capital.", highlights: ["Xi'an"] },
      { day: 6, title: "Xi'an — Terracotta Warriors", summary: "Visit the Terracotta Army & Ancient City Wall.", highlights: ["Terracotta Warriors"] },
      { day: 7, title: "Xi'an → Xining", summary: "Fly/train to Xining, gateway to the Tibetan Plateau.", highlights: ["Xining"] },
      { day: 8, title: "Board Qinghai–Tibet Sky Train to Lhasa", summary: "Overnight scenic Sky Train crossing Tanggula Pass (5,072m).", highlights: ["Qinghai-Tibet Railway"] },
      { day: 9, title: "Arrive Lhasa", elevation: "3,650m", summary: "Arrive in Lhasa and transfer to hotel for rest.", highlights: ["Lhasa Arrival"] },
      { day: 10, title: "Lhasa — Potala Palace & Jokhang", elevation: "3,650m", summary: "Guided tour of Potala Palace, Jokhang Temple & Barkhor Street.", highlights: ["Potala Palace"] },
      { day: 11, title: "Lhasa — Drepung & Sera Monasteries", elevation: "3,650m", summary: "Monastery sightseeing & acclimatization.", highlights: ["Sera Monastery"] },
      { day: 12, title: "Lhasa → Yamdrok → Shigatse", elevation: "3,850m", summary: "Scenic drive past Yamdrok Tso to Shigatse.", highlights: ["Yamdrok Tso"] },
      { day: 13, title: "Shigatse → Everest Base Camp (Rongbuk)", elevation: "5,200m", summary: "Drive to Everest North Base Camp.", highlights: ["Everest Base Camp"] },
      { day: 14, title: "EBC → Saga", elevation: "4,600m", summary: "Morning Everest views and drive to Saga.", highlights: ["Saga"] },
      { day: 15, title: "Saga → Lake Mansarovar", elevation: "4,590m", summary: "Cross Mayum La Pass to Lake Mansarovar.", highlights: ["Mansarovar"] },
      { day: 16, title: "Mansarovar → Darchen", elevation: "4,670m", summary: "Morning puja and drive to Darchen.", highlights: ["Mansarovar Puja"] },
      { day: 17, title: "Parikrama Day 1: Darchen → Dirapuk", elevation: "4,900m", summary: "Trek 12 km from Yamadwar to Dirapuk.", highlights: ["Dirapuk"] },
      { day: 18, title: "Parikrama Day 2: Dirapuk → Dolma La → Zuthulpuk", elevation: "5,630m", summary: "Cross Dolma La Pass (5,630m) to Zuthulpuk.", highlights: ["Dolma La Pass"] },
      { day: 19, title: "Parikrama Day 3: Zuthulpuk → Darchen", elevation: "4,670m", summary: "Finish 8 km trek and rest in Darchen.", highlights: ["Kora Completion"] },
      { day: 20, title: "Darchen → Saga", elevation: "4,600m", summary: "Drive back to Saga.", highlights: ["Saga"] },
      { day: 21, title: "Saga → Shigatse", elevation: "3,850m", summary: "Drive to Shigatse.", highlights: ["Shigatse"] },
      { day: 22, title: "Shigatse → Lhasa", elevation: "3,650m", summary: "Return to Lhasa.", highlights: ["Lhasa"] },
      { day: 23, title: "Fly Lhasa → Shanghai", summary: "Board flight from Lhasa back to Shanghai.", highlights: ["Shanghai Return"] },
      { day: 24, title: "Depart Shanghai", summary: "Transfer to Shanghai Pudong Airport for onward flight.", highlights: ["Departure"] },
    ],
  },
};

export const KAILASH_GALLERY_IMAGES = [
  {
    src: "/images/packages/kailash/kailash-hero.jpg",
    title: "Mount Kailash at Golden Sunset",
    location: "6,714m • Western Tibet",
  },
  {
    src: "/images/packages/kailash/kailash-north.jpg",
    title: "Sacred North Face from Dirapuk",
    location: "Kailash Parikrama • 4,900m",
  },
  {
    src: "/images/packages/kailash/manasarovar.jpg",
    title: "Holy Lake Mansarovar",
    location: "4,590m • Tibet",
  },
  {
    src: "/images/packages/kailash/lhasa-potala.jpg",
    title: "Potala Palace",
    location: "Lhasa • 3,650m",
  },
  {
    src: "/images/packages/kailash/everest-rongbuk.jpg",
    title: "Everest North Face & Rongbuk Valley",
    location: "Everest Base Camp • 5,200m",
  },
  {
    src: "/images/packages/kailash/kathmandu-boudhanath.jpg",
    title: "Boudhanath Stupa",
    location: "Kathmandu • Nepal",
  },
];
