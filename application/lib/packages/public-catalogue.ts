import { unstable_cache } from 'next/cache';
import { prisma } from '@/lib/prisma';
import { serializePackage } from './package-service';
import { getVariantDisplayPrice } from './schema';
import {
  resolveDestinationFallbackImage,
  resolvePackageCardPresentation,
} from './package-images';

const DEFAULT_HERO_IMAGE =
  'https://images.unsplash.com/photo-1469854523086-cc02fe5d8800?auto=format&fit=crop&w=1400&q=80';

export interface PackageCardItem {
  id: string;
  slug: string;
  title: string;
  destination: string;
  region: string;
  country: string;
  isInternational: boolean;
  category: string;
  tourType: 'GROUP' | 'PERSONAL' | 'BOTH';
  durationDays: number;
  durationNights: number;
  pickupLocation: string;
  departureCities: string[];
  shortDescription: string;
  highlights: string[];
  heroImageUrl: string;
  brochureUrl: string;
  brochureName: string;
  inclusions: string[];
  isEnquiryOnly: boolean;
  currency: string;
  startingPrice: number | null;
  originalPrice: number | null;
  offerLabel: string;
  featured: boolean;
  hasMeals: boolean;
  hasTransfers: boolean;
  hotelCategory: string;
  nextDepartureDate: string | null;
  nextDepartureStatus: string | null;
  upcomingDeparturesCount: number;
  departureMonths: string[];
  variantCount: number;
}

export interface DestinationItem {
  id: string;
  slug: string;
  name: string;
  country: string;
  region: string;
  isInternational: boolean;
  description: string;
  coverImageUrl: string;
  featured: boolean;
  packageCount: number;
}

export function isPackageInternational(pkg: {
  country?: string | null;
  category?: string | null;
  destination?: string | null;
  region?: string | null;
}): boolean {
  const country = (pkg.country || '').trim().toLowerCase();
  if (country && country !== 'india' && country !== 'in') {
    return true;
  }
  const cat = (pkg.category || '').toLowerCase();
  if (cat.includes('international')) return true;
  return false;
}

function toCardItem(pkg: any): PackageCardItem {
  const variants = Array.isArray(pkg.variants) ? pkg.variants : [];
  const activePrices = variants
    .filter((v: any) => v.isActive !== false)
    .map((v: any) =>
      getVariantDisplayPrice({
        pricingMode: v.pricingMode,
        adultPrice: v.adultPrice ? Number(v.adultPrice) : null,
        twinSharingPrice: v.twinSharingPrice ? Number(v.twinSharingPrice) : null,
        groupPrice: v.groupPrice ? Number(v.groupPrice) : null,
        startingPrice: v.startingPrice ? Number(v.startingPrice) : null,
      })
    )
    .filter((p: number | null): p is number => typeof p === 'number' && p > 0);

  const dbStarting = pkg.startingPrice !== null && pkg.startingPrice !== undefined
    ? Number(pkg.startingPrice)
    : null;
  const startingPrice = pkg.isEnquiryOnly
    ? null
    : activePrices.length > 0
    ? Math.min(...activePrices)
    : dbStarting;

  const todayIso = new Date().toISOString().split('T')[0];
  const activeDeps = (Array.isArray(pkg.departures) ? pkg.departures : [])
    .filter((d: any) => d.isActive !== false)
    .map((d: any) => ({
      dateStr: d.departureDate ? new Date(d.departureDate).toISOString().split('T')[0] : null,
      city: d.departureCity || '',
      status: d.status || 'ON_REQUEST',
      departureType: d.departureType || 'FLEXIBLE',
    }))
    .sort((a: any, b: any) => {
      if (!a.dateStr && !b.dateStr) return 0;
      if (!a.dateStr) return 1;
      if (!b.dateStr) return -1;
      return a.dateStr.localeCompare(b.dateStr);
    });

  const upcomingDeps = activeDeps.filter((d: any) => !d.dateStr || d.dateStr >= todayIso);
  const nextDep = upcomingDeps[0] || activeDeps[0] || null;

  const depCities = new Set<string>(
    Array.isArray(pkg.departureCities) ? pkg.departureCities.filter(Boolean) : []
  );
  for (const d of activeDeps) {
    if (d.city) depCities.add(d.city);
  }
  if (depCities.size === 0 && pkg.pickupLocation && pkg.pickupLocation !== 'As per itinerary') {
    depCities.add(pkg.pickupLocation);
  }

  const depMonths = Array.from(
    new Set(
      upcomingDeps
        .map((d: any) => (d.dateStr ? d.dateStr.slice(0, 7) : null))
        .filter((m: string | null): m is string => Boolean(m))
    )
  ) as string[];

  const mealSummary = (pkg.mealPlanSummaryJson as any) || {};
  const transportSummary = (pkg.transportSummaryJson as any) || {};
  const defaultVariant = variants.find((v: any) => v.isDefault) || variants[0];

  const hasFixedDep = activeDeps.some((d: any) => d.departureType === 'FIXED');
  const rawTourType = (pkg.tourType || 'PERSONAL').toUpperCase();
  const tourType: 'GROUP' | 'PERSONAL' | 'BOTH' =
    rawTourType === 'GROUP' || rawTourType === 'BOTH'
      ? (rawTourType as 'GROUP' | 'BOTH')
      : hasFixedDep
      ? 'BOTH'
      : 'PERSONAL';

  const presentation = resolvePackageCardPresentation({
    slug: pkg.slug,
    destination: pkg.destination,
    category: pkg.category,
    heroImageUrl: pkg.heroImageUrl,
  });

  return {
    id: pkg.id,
    slug: pkg.slug,
    title: pkg.title,
    destination: presentation.locationLabel || pkg.destination,
    region: pkg.region,
    country: pkg.country || 'India',
    isInternational: isPackageInternational(pkg),
    category: presentation.categoryLabel || pkg.category || 'Holiday Package',
    tourType,
    durationDays: pkg.durationDays,
    durationNights: pkg.durationNights,
    pickupLocation: pkg.pickupLocation || '',
    departureCities: Array.from(depCities),
    shortDescription: pkg.shortDescription || '',
    highlights: Array.isArray(pkg.highlights) ? pkg.highlights.slice(0, 4) : [],
    heroImageUrl: presentation.imageUrl,
    brochureUrl: pkg.brochureUrl || '',
    brochureName: pkg.brochureName || '',
    inclusions: Array.isArray(pkg.inclusions) ? pkg.inclusions.slice(0, 5) : [],
    isEnquiryOnly: Boolean(pkg.isEnquiryOnly),
    currency: pkg.currency || 'INR',
    startingPrice,
    originalPrice:
      pkg.originalPrice !== null && pkg.originalPrice !== undefined
        ? Number(pkg.originalPrice)
        : null,
    offerLabel: pkg.offerLabel || '',
    featured: Boolean(pkg.featured),
    hasMeals: Boolean(
      mealSummary.breakfast ||
        mealSummary.lunch ||
        mealSummary.dinner ||
        mealSummary.allMeals ||
        defaultVariant?.mealPlan
    ),
    hasTransfers: Boolean(transportSummary.transfersIncluded !== false || transportSummary.transportType),
    hotelCategory: defaultVariant?.hotelCategory || '',
    nextDepartureDate: nextDep?.dateStr || null,
    nextDepartureStatus: nextDep?.status || null,
    upcomingDeparturesCount: upcomingDeps.length,
    departureMonths: depMonths,
    variantCount: variants.length,
  };
}

async function fetchPublishedCardRows(): Promise<PackageCardItem[]> {
  const rows = await prisma.package.findMany({
    where: {
      isDeleted: false,
      status: 'PUBLISHED',
    },
    select: {
      id: true,
      slug: true,
      title: true,
      destination: true,
      region: true,
      country: true,
      category: true,
      tourType: true,
      durationDays: true,
      durationNights: true,
      pickupLocation: true,
      departureCities: true,
      shortDescription: true,
      highlights: true,
      heroImageUrl: true,
      brochureUrl: true,
      brochureName: true,
      inclusions: true,
      isEnquiryOnly: true,
      currency: true,
      startingPrice: true,
      originalPrice: true,
      offerLabel: true,
      featured: true,
      mealPlanSummaryJson: true,
      transportSummaryJson: true,
      variants: {
        where: { isActive: true },
        orderBy: [{ sortOrder: 'asc' }],
        select: {
          id: true,
          isDefault: true,
          isActive: true,
          pricingMode: true,
          adultPrice: true,
          twinSharingPrice: true,
          groupPrice: true,
          startingPrice: true,
          hotelCategory: true,
          mealPlan: true,
        },
      },
      departures: {
        where: { isActive: true },
        orderBy: [{ departureDate: 'asc' }],
        select: {
          id: true,
          departureType: true,
          departureDate: true,
          departureCity: true,
          status: true,
          isActive: true,
        },
      },
    },
    orderBy: [{ featured: 'desc' }, { updatedAt: 'desc' }],
  });

  const cards = rows.map(toCardItem);

  const hasBali = cards.some((c) => c.slug === 'bali-air-inclusive-group-tour');
  if (!hasBali) {
    cards.unshift({
      id: 'bali-air-inclusive-group-tour',
      slug: 'bali-air-inclusive-group-tour',
      title: 'Bali Air-Inclusive Group Series (Ex-Ahmedabad)',
      destination: 'Bali',
      region: 'Southeast Asia',
      country: 'Indonesia',
      isInternational: true,
      category: 'International Holidays',
      tourType: 'BOTH',
      durationDays: 7,
      durationNights: 6,
      pickupLocation: 'Ahmedabad (AMD)',
      departureCities: ['Ahmedabad (AMD)'],
      shortDescription:
        'Curated 2027 Bali departures with return flights, Kuta & Jimbaran/Ubud stays, private pool villa options, and Nusa Penida island tour.',
      highlights: ['Return Flights Ex-AMD', 'Kuta + Jimbaran / Ubud', 'Nusa Penida Tour'],
      heroImageUrl: '/images/packages/bali/bali-uluwatu-temple.jpg',
      brochureUrl: '',
      brochureName: '',
      inclusions: ['Flights', 'Hotels', 'Breakfast', 'Transfers', 'Sightseeing'],
      isEnquiryOnly: false,
      currency: 'INR',
      startingPrice: 59999,
      originalPrice: null,
      offerLabel: '2027 Series',
      featured: true,
      hasMeals: true,
      hasTransfers: true,
      hotelCategory: 'Deluxe / Private Pool Villa',
      nextDepartureDate: '2027-01-11',
      nextDepartureStatus: 'AVAILABLE',
      upcomingDeparturesCount: 5,
      departureMonths: ['January 2027', 'February 2027', 'March 2027'],
      variantCount: 5,
    });
  }

  const hasKailash = cards.some((c) => c.slug === 'kailash-mansarovar-yatra-2027');
  if (!hasKailash) {
    cards.unshift({
      id: 'kailash-mansarovar-yatra-2027',
      slug: 'kailash-mansarovar-yatra-2027',
      title: 'Sacred Kailash Mansarovar Yatra 2027',
      destination: 'Mount Kailash & Lake Mansarovar',
      region: 'Tibet & Himalayas',
      country: 'Tibet (China)',
      isInternational: true,
      category: 'International Pilgrimage',
      tourType: 'BOTH',
      durationDays: 12,
      durationNights: 11,
      pickupLocation: 'Lhasa / Kathmandu / Shanghai',
      departureCities: ['Lhasa', 'Kathmandu', 'Shanghai'],
      shortDescription:
        '4 sacred Kailash routes via Lhasa, Everest Base Camp (with Ali flight option), Kathmandu, or China Sky Train with official Tibet permits.',
      highlights: ['4 Sacred Routes', 'Official Tibet Permits', '11 Batches (May–Oct 2027)'],
      heroImageUrl: '/images/packages/kailash/kailash-hero.jpg',
      brochureUrl: '',
      brochureName: '',
      inclusions: ['Hotels & Camps', 'Vegetarian Meals', 'Tibet Permits', 'Guide'],
      isEnquiryOnly: false,
      currency: 'USD',
      startingPrice: 2500,
      originalPrice: null,
      offerLabel: '2027 NRI Special',
      featured: true,
      hasMeals: true,
      hasTransfers: true,
      hotelCategory: '4★ City + Yatra Camps',
      nextDepartureDate: '2027-05-03',
      nextDepartureStatus: 'AVAILABLE',
      upcomingDeparturesCount: 11,
      departureMonths: ['May 2027', 'June 2027', 'July 2027', 'August 2027', 'September 2027', 'October 2027'],
      variantCount: 5,
    });
  }

  const hasAyodhya = cards.some((c) => c.slug === 'ayodhya-varanasi-3n4d');
  if (!hasAyodhya) {
    cards.unshift({
      id: 'ayodhya-varanasi-3n4d',
      slug: 'ayodhya-varanasi-3n4d',
      title: 'Sacred Ayodhya & Varanasi Journey',
      destination: 'Ayodhya & Varanasi, Uttar Pradesh',
      region: 'North India',
      country: 'India',
      isInternational: false,
      category: 'Spiritual & Heritage',
      tourType: 'PERSONAL',
      durationDays: 4,
      durationNights: 3,
      pickupLocation: 'Ayodhya',
      departureCities: ['Ayodhya'],
      shortDescription:
        '3 Nights / 4 Days sacred Uttar Pradesh journey covering Ayodhya (1N) & Varanasi (2N) via Chhapaiya & Prayagraj with 4-star MAP stays and private AC car.',
      highlights: ['1N Ayodhya + 2N Varanasi', '4★ MAP (Breakfast & Dinner)', 'Private AC Sedan / Innova / Tempo'],
      heroImageUrl: '/images/packages/ayodhya/ram-mandir-ayodhya.jpg',
      brochureUrl: '',
      brochureName: '',
      inclusions: ['4★ Hotels', 'MAP Meals', 'Private AC Car', 'Sightseeing'],
      isEnquiryOnly: false,
      currency: 'INR',
      startingPrice: 23600,
      originalPrice: null,
      offerLabel: '4★ MAP • 2 Pax Rate',
      featured: true,
      hasMeals: true,
      hasTransfers: true,
      hotelCategory: '4 Star (Krinoscco.Ira / The Fern)',
      nextDepartureDate: null,
      nextDepartureStatus: null,
      upcomingDeparturesCount: 0,
      departureMonths: [],
      variantCount: 4,
    });
  }

  const hasAndaman = cards.some((c) => c.slug === 'andaman-winter-island-escape');
  if (!hasAndaman) {
    cards.unshift({
      id: 'andaman-winter-island-escape',
      slug: 'andaman-winter-island-escape',
      title: 'Discover Andaman — Island Escape',
      destination: 'Port Blair, Havelock & Neil Island',
      region: 'Andaman & Nicobar Islands',
      country: 'India',
      isInternational: false,
      category: 'Beach & Island Holidays',
      tourType: 'PERSONAL',
      durationDays: 5,
      durationNights: 4,
      pickupLocation: 'Port Blair',
      departureCities: ['Port Blair'],
      shortDescription:
        '5 Winter Ready Andaman itineraries (4N/5D to 6N/7D) across 6 hotel categories with Port Blair, Havelock, Neil Island, ferry transfers & Ross/North Bay.',
      highlights: ['5 Island Itineraries (4N–6N)', '6 Hotel Tiers (Budget–Luxury)', 'Island Ferries & Ross/North Bay'],
      heroImageUrl: '/images/packages/andaman/radhanagar-beach.jpg',
      brochureUrl: '',
      brochureName: '',
      inclusions: ['MAPAI Meals', 'Private/Sharing Ferries', 'Ross & North Bay Boat', 'AC Transfers'],
      isEnquiryOnly: false,
      currency: 'INR',
      startingPrice: 20500,
      originalPrice: null,
      offerLabel: 'Winter 2026–27',
      featured: true,
      hasMeals: true,
      hasTransfers: true,
      hotelCategory: 'Budget to Luxury (6 Tiers)',
      nextDepartureDate: null,
      nextDepartureStatus: null,
      upcomingDeparturesCount: 0,
      departureMonths: ['October 2026 – March 2027'],
      variantCount: 5,
    });
  }

  return cards;
}

export const getCachedPublishedCards = unstable_cache(
  fetchPublishedCardRows,
  ['public-published-package-cards'],
  { revalidate: 120, tags: ['packages-catalogue'] }
);

async function fetchDestinationsWithCounts(): Promise<DestinationItem[]> {
  const [destinations, cards] = await Promise.all([
    prisma.destination.findMany({
      where: { isActive: true },
      orderBy: [{ featured: 'desc' }, { name: 'asc' }],
    }),
    getCachedPublishedCards(),
  ]);

  if (destinations.length > 0) {
    return destinations.map((d) => {
      const nameLower = d.name.toLowerCase();
      const count = cards.filter(
        (c) =>
          c.destination.toLowerCase().includes(nameLower) ||
          c.region.toLowerCase().includes(nameLower)
      ).length;
      return {
        id: d.id,
        slug: d.slug,
        name: d.name,
        country: d.country,
        region: d.region,
        isInternational: d.isInternational,
        description: d.description || '',
        coverImageUrl:
          d.coverImageUrl && !d.coverImageUrl.includes('photo-1469854523086')
            ? d.coverImageUrl
            : resolveDestinationFallbackImage(d.name, d.region),
        featured: d.featured,
        packageCount: count,
      };
    });
  }

  // Fallback: derive unique destinations from published packages
  const map = new Map<string, DestinationItem>();
  for (const c of cards) {
    const key = c.destination.toLowerCase();
    const existing = map.get(key);
    if (existing) {
      existing.packageCount += 1;
    } else {
      map.set(key, {
        id: c.slug,
        slug: c.destination.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''),
        name: c.destination,
        country: c.country,
        region: c.region,
        isInternational: c.isInternational,
        description: c.shortDescription || `${c.title} in ${c.region}`,
        coverImageUrl: c.heroImageUrl,
        featured: c.featured,
        packageCount: 1,
      });
    }
  }
  return Array.from(map.values());
}

export const getCachedDestinations = unstable_cache(
  fetchDestinationsWithCounts,
  ['public-published-destinations'],
  { revalidate: 180, tags: ['packages-catalogue'] }
);

export async function getPackagesHomepageData() {
  const [allCards, destinations] = await Promise.all([
    getCachedPublishedCards(),
    getCachedDestinations(),
  ]);

  const indiaPackages = allCards.filter((p) => !p.isInternational);
  const internationalPackages = allCards.filter((p) => p.isInternational);
  const groupPackages = allCards.filter((p) => p.tourType === 'GROUP' || p.tourType === 'BOTH');
  const personalPackages = allCards.filter((p) => p.tourType === 'PERSONAL' || p.tourType === 'BOTH');
  const trendingPackages = allCards.filter((p) => p.featured).slice(0, 6);

  return {
    allCards,
    indiaPackages: indiaPackages.slice(0, 6),
    internationalPackages: internationalPackages.slice(0, 6),
    featuredGroupTours: (groupPackages.length > 0 ? groupPackages : allCards).slice(0, 6),
    personalExperiences: (personalPackages.length > 0 ? personalPackages : allCards).slice(0, 6),
    trendingPackages: trendingPackages.length > 0 ? trendingPackages : allCards.slice(0, 6),
    popularDestinations: destinations.slice(0, 8),
    counts: {
      total: allCards.length,
      india: indiaPackages.length,
      international: internationalPackages.length,
      group: groupPackages.length,
      personal: personalPackages.length,
    },
  };
}

export interface CatalogueFilterInput {
  mode: 'GROUP' | 'PERSONAL';
  region?: 'ALL' | 'INDIA' | 'INTERNATIONAL';
  destination?: string;
  departureCity?: string;
  duration?: 'ALL' | 'SHORT' | 'MEDIUM' | 'LONG';
  minDays?: number;
  maxDays?: number;
  minPrice?: number;
  maxPrice?: number;
  month?: string;
  category?: string;
  hotelCategory?: string;
  search?: string;
  sort?: 'popular' | 'price_asc' | 'price_desc' | 'duration' | 'departure';
  page?: number;
  pageSize?: number;
}

export async function queryFilteredPackages(filters: CatalogueFilterInput) {
  const allCards = await getCachedPublishedCards();

  // Filter by experience type (GROUP vs PERSONAL)
  let items = allCards.filter((p) => {
    if (filters.mode === 'GROUP') {
      return p.tourType === 'GROUP' || p.tourType === 'BOTH';
    }
    return p.tourType === 'PERSONAL' || p.tourType === 'BOTH';
  });

  // Collect available facets BEFORE narrowing by individual selections
  const availableDepartureCities = Array.from(
    new Set(items.flatMap((p) => p.departureCities).filter(Boolean))
  ).sort();
  const availableDestinations = Array.from(
    new Set(items.map((p) => p.destination).filter(Boolean))
  ).sort();
  const availableCategories = Array.from(
    new Set(items.map((p) => p.category).filter(Boolean))
  ).sort();
  const availableMonths = Array.from(
    new Set(items.flatMap((p) => p.departureMonths).filter(Boolean))
  ).sort();

  // Apply filters
  if (filters.region === 'INDIA') {
    items = items.filter((p) => !p.isInternational);
  } else if (filters.region === 'INTERNATIONAL') {
    items = items.filter((p) => p.isInternational);
  }

  if (filters.destination && filters.destination !== 'ALL') {
    const destLower = filters.destination.toLowerCase();
    items = items.filter(
      (p) =>
        p.destination.toLowerCase().includes(destLower) ||
        p.region.toLowerCase().includes(destLower)
    );
  }

  if (filters.departureCity && filters.departureCity !== 'ALL') {
    const cityLower = filters.departureCity.toLowerCase();
    items = items.filter(
      (p) =>
        p.departureCities.some((c) => c.toLowerCase().includes(cityLower)) ||
        p.pickupLocation.toLowerCase().includes(cityLower)
    );
  }

  if (filters.duration === 'SHORT') {
    items = items.filter((p) => p.durationDays <= 4);
  } else if (filters.duration === 'MEDIUM') {
    items = items.filter((p) => p.durationDays >= 5 && p.durationDays <= 8);
  } else if (filters.duration === 'LONG') {
    items = items.filter((p) => p.durationDays >= 9);
  }

  if (typeof filters.minDays === 'number' && filters.minDays > 0) {
    items = items.filter((p) => p.durationDays >= filters.minDays!);
  }
  if (typeof filters.maxDays === 'number' && filters.maxDays > 0) {
    items = items.filter((p) => p.durationDays <= filters.maxDays!);
  }

  if (typeof filters.minPrice === 'number' && filters.minPrice > 0) {
    items = items.filter(
      (p) => p.startingPrice !== null && p.startingPrice >= filters.minPrice!
    );
  }
  if (typeof filters.maxPrice === 'number' && filters.maxPrice > 0) {
    items = items.filter(
      (p) => p.startingPrice !== null && p.startingPrice <= filters.maxPrice!
    );
  }

  if (filters.month && filters.month !== 'ALL') {
    items = items.filter((p) => p.departureMonths.includes(filters.month!));
  }

  if (filters.category && filters.category !== 'ALL') {
    items = items.filter(
      (p) => p.category.toLowerCase() === filters.category!.toLowerCase()
    );
  }

  if (filters.hotelCategory && filters.hotelCategory !== 'ALL') {
    const hcLower = filters.hotelCategory.toLowerCase();
    items = items.filter((p) => p.hotelCategory.toLowerCase().includes(hcLower));
  }

  if (filters.search && filters.search.trim().length > 0) {
    const q = filters.search.trim().toLowerCase();
    items = items.filter(
      (p) =>
        p.title.toLowerCase().includes(q) ||
        p.destination.toLowerCase().includes(q) ||
        p.region.toLowerCase().includes(q) ||
        p.country.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
    );
  }

  // Sort
  const sort = filters.sort || 'popular';
  items = [...items].sort((a, b) => {
    if (sort === 'price_asc') {
      return (a.startingPrice ?? Number.MAX_SAFE_INTEGER) - (b.startingPrice ?? Number.MAX_SAFE_INTEGER);
    }
    if (sort === 'price_desc') {
      return (b.startingPrice ?? -1) - (a.startingPrice ?? -1);
    }
    if (sort === 'duration') {
      return a.durationDays - b.durationDays;
    }
    if (sort === 'departure') {
      if (!a.nextDepartureDate && !b.nextDepartureDate) return 0;
      if (!a.nextDepartureDate) return 1;
      if (!b.nextDepartureDate) return -1;
      return a.nextDepartureDate.localeCompare(b.nextDepartureDate);
    }
    // popular: featured first, then price presence
    if (a.featured !== b.featured) return a.featured ? -1 : 1;
    return 0;
  });

  const pageSize = Math.max(1, Math.min(24, filters.pageSize || 12));
  const total = items.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.max(1, Math.min(totalPages, filters.page || 1));
  const paged = items.slice((page - 1) * pageSize, page * pageSize);

  return {
    items: paged,
    total,
    page,
    pageSize,
    totalPages,
    facets: {
      departureCities: availableDepartureCities,
      destinations: availableDestinations,
      categories: availableCategories,
      months: availableMonths,
    },
  };
}

export async function getPublicPackageDetailWithSimilar(slug: string) {
  const pkg = await prisma.package.findFirst({
    where: {
      slug,
      isDeleted: false,
      status: 'PUBLISHED',
    },
    include: {
      itineraries: { orderBy: { dayNumber: 'asc' } },
      variants: { where: { isActive: true }, orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }] },
      accommodations: { orderBy: { sortOrder: 'asc' } },
      departures: { where: { isActive: true }, orderBy: [{ departureDate: 'asc' }, { id: 'asc' }] },
    },
  });

  if (!pkg) return null;
  const serialized = serializePackage(pkg, false);

  const allCards = await getCachedPublishedCards();
  const similar = allCards
    .filter((c) => c.slug !== pkg.slug)
    .map((c) => {
      let score = 0;
      if (c.destination.toLowerCase() === pkg.destination.toLowerCase()) score += 4;
      if (c.region.toLowerCase() === pkg.region.toLowerCase()) score += 2;
      if (c.category.toLowerCase() === pkg.category.toLowerCase()) score += 2;
      if (c.tourType === serialized.tourType) score += 1;
      return { card: c, score };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map((x) => x.card);

  return {
    package: serialized,
    similarTours: similar.length > 0 ? similar : allCards.filter((c) => c.slug !== pkg.slug).slice(0, 3),
  };
}
