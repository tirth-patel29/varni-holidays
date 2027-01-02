import { prisma } from '@/lib/prisma';
import {
  AYODHYA_EXCLUSIONS,
  AYODHYA_INCLUSIONS,
  AYODHYA_ITINERARY,
  AYODHYA_PACKAGE_SLUG,
  AYODHYA_PRICING_TIERS,
} from '@/lib/pricing/ayodhya';
import {
  ANDAMAN_EXCLUSIONS,
  ANDAMAN_HOTEL_CATEGORIES,
  ANDAMAN_INCLUSIONS,
  ANDAMAN_ITINERARIES,
  ANDAMAN_PACKAGE_SLUG,
  ANDAMAN_PRICING_MATRIX,
} from '@/lib/pricing/andaman';

let syncPromise: Promise<void> | null = null;

/**
 * Ensures Sacred Ayodhya & Varanasi Journey and Discover Andaman — Island Escape
 * exist as PUBLISHED records in PostgreSQL without creating duplicates or touching existing packages.
 */
export async function ensureNewPackagesInDb(): Promise<void> {
  if (syncPromise) return syncPromise;

  syncPromise = (async () => {
    try {
      // 1. Ayodhya & Varanasi
      const existingAyodhya = await prisma.package.findUnique({
        where: { slug: AYODHYA_PACKAGE_SLUG },
        select: { id: true, status: true, isDeleted: true },
      });

      if (!existingAyodhya) {
        await prisma.package.create({
          data: {
            slug: AYODHYA_PACKAGE_SLUG,
            title: 'Sacred Ayodhya & Varanasi Journey',
            destination: 'Ayodhya & Varanasi, Uttar Pradesh',
            region: 'North India',
            country: 'India',
            locations: ['Ayodhya', 'Chhapaiya', 'Prayagraj', 'Varanasi'],
            category: 'Spiritual & Heritage',
            durationNights: 3,
            durationDays: 4,
            pickupLocation: 'Ayodhya',
            dropLocation: 'Varanasi',
            departureCities: ['Ayodhya'],
            shortDescription:
              '3 Nights / 4 Days sacred journey covering Ayodhya (1N) and Varanasi (2N) via Chhapaiya & Prayagraj with 4-star MAP stays and private AC car.',
            overview:
              'Sacred Ayodhya & Varanasi Journey (Trip ID 5204904) featuring 1 night in Ayodhya (Krinoscco.Ira by Orchid / Similar, 4★) and 2 nights in Varanasi (Castillo / The Fern / Similar, 4★) on MAP meal plan with private AC transportation via Chhapaiya & Prayagraj.',
            highlights: [
              '1N Ayodhya (4★ Krinoscco.Ira by Orchid)',
              '2N Varanasi (4★ Castillo / The Fern)',
              'Chhapaiya & Prayagraj En-Route',
              'MAP Meal Plan (Breakfast & Dinner)',
            ],
            inclusions: AYODHYA_INCLUSIONS,
            exclusions: AYODHYA_EXCLUSIONS,
            heroImageUrl: '/images/packages/ayodhya/ram-mandir-ayodhya.jpg',
            galleryImages: [
              '/images/packages/ayodhya/ram-mandir-ayodhya.jpg',
              '/images/packages/ayodhya/varanasi-ganga-aarti.jpg',
              '/images/packages/ayodhya/varanasi-ghats.jpg',
              '/images/packages/ayodhya/prayagraj-sangam.jpg',
            ],
            status: 'PUBLISHED',
            tourType: 'PERSONAL',
            isEnquiryOnly: false,
            currency: 'INR',
            startingPrice: 23600,
            offerLabel: '4★ MAP • Trip 5204904',
            featured: true,
            variants: {
              create: AYODHYA_PRICING_TIERS.map((tier, idx) => ({
                code: `AV-${tier.adultsCount}PAX`,
                name: `${tier.adultsCount} Adults • ${tier.vehicleType}`,
                hotelTier: '4 Star (MAP)',
                startingPrice: tier.ratePerPersonInr,
                currency: 'INR',
                mealPlan: 'MAP',
                vehicleType: tier.vehicleType,
                isDefault: idx === 0,
              })),
            },
            itineraries: {
              create: AYODHYA_ITINERARY.map((d) => ({
                dayNumber: d.day,
                title: d.title,
                description: d.description,
                meals: d.meals,
                stayDestination: d.city,
              })),
            },
          },
        });
      } else if (existingAyodhya.isDeleted || existingAyodhya.status !== 'PUBLISHED') {
        await prisma.package.update({
          where: { id: existingAyodhya.id },
          data: { status: 'PUBLISHED', isDeleted: false },
        });
      }

      // 2. Andaman Winter Island Escape
      const existingAndaman = await prisma.package.findUnique({
        where: { slug: ANDAMAN_PACKAGE_SLUG },
        select: { id: true, status: true, isDeleted: true },
      });

      if (!existingAndaman) {
        const basePkg = ANDAMAN_ITINERARIES[0];
        await prisma.package.create({
          data: {
            slug: ANDAMAN_PACKAGE_SLUG,
            title: 'Discover Andaman — Island Escape',
            destination: 'Port Blair, Havelock & Neil Island',
            region: 'Andaman & Nicobar Islands',
            country: 'India',
            locations: ['Port Blair', 'Havelock Island', 'Neil Island', 'Ross Island', 'North Bay'],
            category: 'Beach & Island Holidays',
            durationNights: basePkg.durationNights,
            durationDays: basePkg.durationDays,
            pickupLocation: 'Port Blair',
            dropLocation: 'Port Blair',
            departureCities: ['Port Blair'],
            shortDescription:
              '5 Winter Ready Andaman itineraries (4N/5D to 6N/7D) across 6 hotel tiers with Port Blair, Havelock, Neil Island, ferry transfers, and Ross & North Bay excursion.',
            overview:
              'Discover Andaman — Island Escape (Winter Ready Series, valid 1 Oct 2026 to 31 Mar 2027) offering 5 selectable itineraries across Port Blair, Havelock & Neil Island in 6 hotel categories (Budget to Luxury) on MAPAI meal plan with private/sharing ferries and Ross & North Bay boat trip.',
            highlights: [
              '5 Selectable Island Itineraries (4N–6N)',
              '6 Hotel Categories (Budget to Luxury)',
              'Private/Sharing Island Ferries Included',
              'Ross Island & North Bay Boat Excursion',
            ],
            inclusions: ANDAMAN_INCLUSIONS,
            exclusions: ANDAMAN_EXCLUSIONS,
            heroImageUrl: '/images/packages/andaman/radhanagar-beach.jpg',
            galleryImages: [
              '/images/packages/andaman/radhanagar-beach.jpg',
              '/images/packages/andaman/cellular-jail.jpg',
              '/images/packages/andaman/neil-island-bharatpur.jpg',
              '/images/packages/andaman/ross-island.jpg',
            ],
            status: 'PUBLISHED',
            tourType: 'PERSONAL',
            isEnquiryOnly: false,
            currency: 'INR',
            startingPrice: 20500,
            offerLabel: 'Winter 2026–27',
            featured: true,
            variants: {
              create: ANDAMAN_HOTEL_CATEGORIES.map((cat, idx) => ({
                code: `AND-PKG1-${cat.categoryId}`,
                name: `${cat.categoryLabel} (${basePkg.durationLabel})`,
                hotelTier: cat.categoryLabel,
                startingPrice: ANDAMAN_PRICING_MATRIX['pkg-1'][cat.categoryId].pax2Sedan,
                currency: 'INR',
                mealPlan: 'MAPAI',
                vehicleType: 'AC Sedan / AC Xylo',
                isDefault: idx === 2,
              })),
            },
            itineraries: {
              create: basePkg.days.map((d) => ({
                dayNumber: d.day,
                title: d.title,
                description: d.description,
                meals: d.meals,
                stayDestination: d.location,
              })),
            },
          },
        });
      } else if (existingAndaman.isDeleted || existingAndaman.status !== 'PUBLISHED') {
        await prisma.package.update({
          where: { id: existingAndaman.id },
          data: { status: 'PUBLISHED', isDeleted: false },
        });
      }
    } catch (err) {
      console.warn('[ensureNewPackagesInDb] Non-blocking sync warning:', err);
    }
  })();

  return syncPromise;
}
