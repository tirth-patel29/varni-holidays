export interface PackageImageAuditEntry {
  slug: string;
  imageUrl: string;
  locationLabel: string;
  categoryLabel?: string;
}

export const PACKAGE_CURATED_MAP: Record<string, PackageImageAuditEntry> = {
  // Himachal (6 distinct packages -> distinct genuine local photographs)
  "himachal-shimla-manali-dharamshala-dalhousie-amritsar-9n10d": {
    slug: "himachal-shimla-manali-dharamshala-dalhousie-amritsar-9n10d",
    imageUrl: "/images/packages/india/himachal-amritsar-golden-temple.jpg",
    locationLabel: "Shimla, Manali, Dalhousie, Amritsar",
    categoryLabel: "Hill Stations & Heritage",
  },
  "himachal-shimla-manali-dharamshala-amritsar-8n9d": {
    slug: "himachal-shimla-manali-dharamshala-amritsar-8n9d",
    imageUrl: "/images/packages/india/himachal-amritsar-grand.jpg",
    locationLabel: "Shimla, Manali, Dharamshala, Amritsar",
    categoryLabel: "Hill Stations & Heritage",
  },
  "himachal-shimla-manali-dalhousie-7n8d": {
    slug: "himachal-shimla-manali-dalhousie-7n8d",
    imageUrl: "/images/packages/india/himachal-dalhousie-road.jpg",
    locationLabel: "Shimla, Manali & Dalhousie",
    categoryLabel: "Hill Stations & Mountains",
  },
  "himachal-shimla-manali-chandigarh-6n7d": {
    slug: "himachal-shimla-manali-chandigarh-6n7d",
    imageUrl: "/images/packages/india/himachal-shimla-christ-church.jpg",
    locationLabel: "Shimla, Manali & Chandigarh",
    categoryLabel: "Hill Stations & Mountains",
  },
  "himachal-shimla-kasol-manali-6n7d": {
    slug: "himachal-shimla-kasol-manali-6n7d",
    imageUrl: "/images/packages/india/himachal-kasol-valley.jpg",
    locationLabel: "Shimla, Kasol & Manali",
    categoryLabel: "Hill Stations & Valleys",
  },
  "himachal-shimla-manali-5n6d": {
    slug: "himachal-shimla-manali-5n6d",
    imageUrl: "/images/packages/india/himachal-solang-manali.jpg",
    locationLabel: "Shimla & Manali",
    categoryLabel: "Hill Stations & Mountains",
  },

  // Braj Bhoomi
  "brajbhoomi-mathura-agra-delhi-5n6d": {
    slug: "brajbhoomi-mathura-agra-delhi-5n6d",
    imageUrl: "/images/packages/india/brajbhoomi-prem-mandir.jpg",
    locationLabel: "Mathura, Vrindavan, Agra & Delhi",
    categoryLabel: "Heritage & Pilgrimage",
  },

  // Madhya Pradesh Wildlife
  "wilderness-of-madhya-pradesh-4n5d": {
    slug: "wilderness-of-madhya-pradesh-4n5d",
    imageUrl: "/images/packages/india/mp-kanha-tiger.jpg",
    locationLabel: "Kanha & Bandhavgarh, MP",
    categoryLabel: "Wildlife & Safari",
  },

  // Odisha (distinct Puri / Konark / Chilika photographs)
  "shree-jagannath-darshan-tour-2n3d": {
    slug: "shree-jagannath-darshan-tour-2n3d",
    imageUrl: "/images/packages/india/odisha-jagannath-puri.jpg",
    locationLabel: "Puri & Bhubaneswar, Odisha",
    categoryLabel: "Heritage & Pilgrimage",
  },
  "jagannath-darshan-shakti-peeth-5n6d": {
    slug: "jagannath-darshan-shakti-peeth-5n6d",
    imageUrl: "/images/packages/india/odisha-jagannath-puri.jpg",
    locationLabel: "Puri, Bhubaneswar & Shakti Peeth",
    categoryLabel: "Heritage & Pilgrimage",
  },
  "glorious-odisha-tour-5n6d": {
    slug: "glorious-odisha-tour-5n6d",
    imageUrl: "/images/packages/india/odisha-konark-sun-temple.jpg",
    locationLabel: "Puri, Konark & Chilika Lake",
    categoryLabel: "Heritage & Coastal",
  },
  "odisha-heritage-nature-tour-4n5d": {
    slug: "odisha-heritage-nature-tour-4n5d",
    imageUrl: "/images/packages/india/odisha-konark-sun-temple.jpg",
    locationLabel: "Puri, Konark & Bhubaneswar",
    categoryLabel: "Heritage & Coastal",
  },
  "golden-triangle-with-chilika-lake-4n5d": {
    slug: "golden-triangle-with-chilika-lake-4n5d",
    imageUrl: "/images/packages/india/odisha-chilika-lake.jpg",
    locationLabel: "Puri, Konark & Chilika Lake",
    categoryLabel: "Lakes & Heritage",
  },

  // Chardham
  "chardham-yatra-2027-ex-haridwar-dehradun": {
    slug: "chardham-yatra-2027-ex-haridwar-dehradun",
    imageUrl: "/images/packages/india/chardham-kedarnath.jpg",
    locationLabel: "Yamunotri, Gangotri, Kedarnath, Badrinath",
    categoryLabel: "Himalayan Pilgrimage",
  },
  "chardham-yatra-2027-ex-delhi": {
    slug: "chardham-yatra-2027-ex-delhi",
    imageUrl: "/images/packages/india/chardham-badrinath.jpg",
    locationLabel: "Char Dham, Uttarakhand",
    categoryLabel: "Himalayan Pilgrimage",
  },
  "chardham-yatra-11n12d": {
    slug: "chardham-yatra-11n12d",
    imageUrl: "/images/packages/india/chardham-kedarnath.jpg",
    locationLabel: "Char Dham, Uttarakhand",
    categoryLabel: "Himalayan Pilgrimage",
  },

  // Kerala
  "kerala-6n7d-winter": {
    slug: "kerala-6n7d-winter",
    imageUrl: "/images/packages/india/kerala-munnar.jpg",
    locationLabel: "Munnar, Thekkady, Alleppey, Kovalam",
    categoryLabel: "Backwaters & Hills",
  },

  // International Flagships
  "bali-air-inclusive-group-tour": {
    slug: "bali-air-inclusive-group-tour",
    imageUrl: "/images/packages/bali/bali-uluwatu-temple.jpg",
    locationLabel: "Bali, Indonesia",
    categoryLabel: "International Holidays",
  },
  "kailash-mansarovar-yatra-2027": {
    slug: "kailash-mansarovar-yatra-2027",
    imageUrl: "/images/packages/kailash/kailash-hero.jpg",
    locationLabel: "Mount Kailash & Mansarovar, Tibet",
    categoryLabel: "Sacred Pilgrimage",
  },
};

export function resolveDestinationFallbackImage(
  destination?: string | null,
  category?: string | null
): string {
  const hay = `${destination || ""} ${category || ""}`.toLowerCase();
  if (hay.includes("kailash") || hay.includes("mansarovar") || hay.includes("tibet")) {
    return "/images/packages/kailash/kailash-hero.jpg";
  }
  if (hay.includes("bali")) {
    return "/images/packages/bali/bali-uluwatu-temple.jpg";
  }
  if (hay.includes("himachal") || hay.includes("shimla") || hay.includes("manali")) {
    return "/images/packages/india/himachal-solang-manali.jpg";
  }
  if (hay.includes("braj") || hay.includes("mathura") || hay.includes("vrindavan")) {
    return "/images/packages/india/brajbhoomi-prem-mandir.jpg";
  }
  if (hay.includes("odisha") || hay.includes("puri") || hay.includes("konark")) {
    return "/images/packages/india/odisha-jagannath-puri.jpg";
  }
  if (hay.includes("madhya pradesh") || hay.includes("kanha") || hay.includes("bandhavgarh")) {
    return "/images/packages/india/mp-kanha-tiger.jpg";
  }
  if (hay.includes("chardham") || hay.includes("uttarakhand") || hay.includes("kedarnath")) {
    return "/images/packages/india/chardham-kedarnath.jpg";
  }
  if (hay.includes("kerala") || hay.includes("munnar") || hay.includes("alleppey")) {
    return "/images/packages/india/kerala-munnar.jpg";
  }
  return "/images/packages/india/himachal-shimla-christ-church.jpg";
}

export function resolvePackageCardPresentation(params: {
  slug: string;
  destination?: string | null;
  category?: string | null;
  heroImageUrl?: string | null;
}) {
  const curated = PACKAGE_CURATED_MAP[params.slug];
  if (curated) {
    return curated;
  }

  const rawUrl = (params.heroImageUrl || "").trim();
  const isGenericExternal =
    !rawUrl ||
    rawUrl.includes("photo-1626621341517-bbf3d9990a23") ||
    rawUrl.includes("photo-1469854523086-cc02fe5d8800") ||
    rawUrl.includes("ibb.co/");

  if (isGenericExternal) {
    console.warn(
      `[PackageImageAudit] Using destination fallback for slug="${params.slug}" destination="${params.destination || ""}"`
    );
  }

  return {
    slug: params.slug,
    imageUrl: isGenericExternal
      ? resolveDestinationFallbackImage(params.destination, params.category)
      : rawUrl,
    locationLabel: params.destination || "Curated Destination",
    categoryLabel: params.category || "Holiday Package",
  };
}
