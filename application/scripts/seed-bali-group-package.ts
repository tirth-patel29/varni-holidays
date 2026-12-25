import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

/**
 * Idempotent upsert for the Bali Air-Inclusive Group Series (Ex-Ahmedabad)
 * sourced from docs/VarniHolidays_Bali_Package_Matrix.docx.
 * Run with: npx tsx scripts/seed-bali-group-package.ts
 */
async function main() {
  const slug = 'bali-air-inclusive-group-tour';

  const existing = await prisma.package.findUnique({ where: { slug } });
  if (existing) {
    console.log(`Bali package already exists (id=${existing.id}). Updating core fields...`);
    await prisma.package.update({
      where: { id: existing.id },
      data: {
        title: 'Bali Air-Inclusive Group Series (Ex-Ahmedabad)',
        destination: 'Bali (Kuta, Jimbaran, Ubud & Nusa Penida)',
        country: 'Indonesia',
        region: 'Southeast Asia',
        category: 'International Group Tours',
        tourType: 'GROUP',
        status: 'PUBLISHED',
        durationNights: 6,
        durationDays: 7,
        pickupLocation: 'Ahmedabad (AMD)',
        dropLocation: 'Ahmedabad (AMD)',
        heroImageUrl: '/images/packages/bali/bali-tanah-lot.jpg',
        featured: true,
      },
    });
    console.log('Updated existing Bali package.');
    return;
  }

  const created = await prisma.package.create({
    data: {
      slug,
      title: 'Bali Air-Inclusive Group Series (Ex-Ahmedabad)',
      destination: 'Bali (Kuta, Jimbaran, Ubud & Nusa Penida)',
      country: 'Indonesia',
      region: 'Southeast Asia',
      category: 'International Group Tours',
      tourType: 'GROUP',
      status: 'PUBLISHED',
      durationNights: 6,
      durationDays: 7,
      pickupLocation: 'Ahmedabad (AMD)',
      dropLocation: 'Ahmedabad (AMD)',
      departureCities: ['Ahmedabad (AMD)'],
      shortDescription:
        'Ex-Ahmedabad (AMD) air-inclusive Bali Group Series (6N/7D & 7N/8D) for Jan–Mar 2027 departures with VietJet Air & Singapore Airlines options, Kuta beachfront hotels, and Jimbaran/Ubud Private Pool Villas.',
      overview:
        'Air-inclusive Bali Group Departure Series Ex-Ahmedabad (AMD → Bali → AMD) featuring Kuta stays, Jimbaran & Ubud Private Pool Villas, Water Sports (Jet Ski & Banana Boat), The Wheel Bali, Uluwatu Temple, Ulun Danu Temple, Tanah Lot Sunset Tour, The Love Beach, Ubud Tour (Coffee Plantation, My Swing, Art Market), and West Nusa Penida on 7N/8D & Singapore Airlines departures.',
      highlights: [
        'Return airfare Ex-Ahmedabad (AMD → Bali → AMD, non-refundable)',
        '4N Kuta (Golden Tulip / Anathera Resort) + 2N/3N Jimbaran or Ubud Private Pool Villa',
        '1 Complimentary Floating Breakfast at Villa (Private Pool Villa options)',
        'Water Sports (Jet Ski, Banana Boat), The Wheel Bali (1 Spin) & Uluwatu Temple',
        'Ulun Danu Temple, Tanah Lot Sunset Tour, The Love Beach & Ubud Tour',
        'West Nusa Penida Island excursion on 7N/8D & Singapore Airlines departures',
      ],
      heroImageUrl: '/images/packages/bali/bali-tanah-lot.jpg',
      inclusions: [
        '6N or 7N accommodation as per selected series option',
        'Return airfare Ex-Ahmedabad (non-refundable)',
        'Private airport, inter-hotel & sightseeing transfers',
        'Garland welcome on arrival & daily mineral water on tours',
        'Entrance fees as per itinerary',
        '1 Complimentary Floating Breakfast at Villa (Villa options)',
      ],
      exclusions: [
        'Local taxes on West Nusa Penida lunch (Packages 2, 3 & 5)',
        'Indonesia Visa on Arrival, travel insurance, TCS & GST unless specified',
        'Personal expenses & optional activities',
      ],
      importantNotes: [
        'All hotel stays are "or similar" subject to availability at booking.',
        'Return airfare across all 5 packages is non-refundable.',
        'Complimentary floating breakfast applies specifically at the villa.',
      ],
      featured: true,
      startingPrice: 59999,
      galleryImages: [
        '/images/packages/bali/bali-tanah-lot.jpg',
        '/images/packages/bali/bali-tegalalang-ubud.jpg',
        '/images/packages/bali/bali-nusa-penida.jpg',
        '/images/packages/bali/bali-uluwatu-temple.jpg',
      ],
      variants: {
        create: [
          {
            name: 'Package 4 Opt 1 — Mar 17, 2027 (6N/7D, VietJet Air)',
            code: 'BALI-PKG4-OPT1',
            pricingMode: 'PER_PERSON',
            adultPrice: 59999,
            hotelCategory: '4-Star Deluxe',
            mealPlan: 'Daily Breakfast',
            transportType: 'Private Transfers',
            isDefault: true,
            isActive: true,
            sortOrder: 1,
          },
          {
            name: 'Package 4 Opt 2 — Mar 17, 2027 (6N/7D, 1BR Pool Villa, VietJet)',
            code: 'BALI-PKG4-OPT2',
            pricingMode: 'PER_PERSON',
            adultPrice: 64799,
            hotelCategory: '1BR Private Pool Villa',
            mealPlan: 'Breakfast + Floating Breakfast',
            transportType: 'Private Transfers',
            isActive: true,
            sortOrder: 2,
          },
          {
            name: 'Package 5 Opt 1 — Mar 22 & 24, 2027 (7N/8D, Nusa Penida, VietJet)',
            code: 'BALI-PKG5-OPT1',
            pricingMode: 'PER_PERSON',
            adultPrice: 70799,
            hotelCategory: '4-Star Deluxe',
            mealPlan: 'Daily Breakfast + Snack Lunch',
            transportType: 'Private Transfers',
            isActive: true,
            sortOrder: 3,
          },
          {
            name: 'Package 1 Opt 1 — Jan 11/16/24, 2027 (6N/7D, 1BR Pool Villa, VietJet)',
            code: 'BALI-PKG1-OPT1',
            pricingMode: 'PER_PERSON',
            adultPrice: 75599,
            hotelCategory: '1BR Private Pool Villa',
            mealPlan: 'Breakfast + Floating Breakfast',
            transportType: 'Private Transfers',
            isActive: true,
            sortOrder: 4,
          },
          {
            name: 'Package 3 Opt 1 — Feb 24, 2027 (6N/7D, Singapore Airlines SQ)',
            code: 'BALI-PKG3-OPT1',
            pricingMode: 'PER_PERSON',
            adultPrice: 78300,
            hotelCategory: '1BR Private Pool Villa',
            mealPlan: 'Breakfast + Set-Menu Lunch',
            transportType: 'Private Transfers',
            isActive: true,
            sortOrder: 5,
          },
        ],
      },
      departures: {
        create: [
          { departureType: 'FIXED', departureCity: 'Ahmedabad (AMD)', departureDate: new Date('2027-01-11'), returnDate: new Date('2027-01-17'), status: 'AVAILABLE', priceOverride: 75599, doubleSharingPrice: 75599 },
          { departureType: 'FIXED', departureCity: 'Ahmedabad (AMD)', departureDate: new Date('2027-01-16'), returnDate: new Date('2027-01-22'), status: 'AVAILABLE', priceOverride: 75599, doubleSharingPrice: 75599 },
          { departureType: 'FIXED', departureCity: 'Ahmedabad (AMD)', departureDate: new Date('2027-01-24'), returnDate: new Date('2027-01-30'), status: 'AVAILABLE', priceOverride: 75599, doubleSharingPrice: 75599 },
          { departureType: 'FIXED', departureCity: 'Ahmedabad (AMD)', departureDate: new Date('2027-02-24'), returnDate: new Date('2027-03-02'), status: 'AVAILABLE', priceOverride: 78300, doubleSharingPrice: 78300 },
          { departureType: 'FIXED', departureCity: 'Ahmedabad (AMD)', departureDate: new Date('2027-03-17'), returnDate: new Date('2027-03-23'), status: 'AVAILABLE', priceOverride: 59999, doubleSharingPrice: 59999 },
          { departureType: 'FIXED', departureCity: 'Ahmedabad (AMD)', departureDate: new Date('2027-03-22'), returnDate: new Date('2027-03-29'), status: 'AVAILABLE', priceOverride: 70799, doubleSharingPrice: 70799 },
        ],
      },
      itineraries: {
        create: [
          { dayNumber: 1, title: 'Arrival in Bali — Garland Welcome & Kuta Transfer', description: 'Arrive in Bali from Ahmedabad (AMD). Garland welcome & private transfer to Kuta hotel.', mealsIncluded: 'As per flight', stayDestination: 'Kuta, Bali' },
          { dayNumber: 2, title: 'Water Sports, The Wheel Bali & Uluwatu Temple', description: 'Full-day Water Sports (Jet Ski, Banana Boat), The Wheel Bali (1 Spin) & Uluwatu Temple tour (PVT).', mealsIncluded: 'Breakfast', stayDestination: 'Kuta, Bali' },
          { dayNumber: 3, title: 'Free Day for Leisure', description: 'Free day at leisure in Kuta.', mealsIncluded: 'Breakfast', stayDestination: 'Kuta, Bali' },
          { dayNumber: 4, title: 'Ulun Danu, Tanah Lot Sunset & The Love Beach / Nusa Penida', description: 'Full-day Ulun Danu Temple, Tanah Lot sunset tour & The Love Beach (or West Nusa Penida on 7N/8D & SQ series).', mealsIncluded: 'Breakfast', stayDestination: 'Kuta, Bali' },
          { dayNumber: 5, title: 'Ubud Tour & Villa Check-In', description: 'Kuta check-out; Ubud Tour (Coffee Plantation, My Swing, Art Market) & Jimbaran/Ubud villa check-in.', mealsIncluded: 'Breakfast', stayDestination: 'Jimbaran / Ubud, Bali' },
          { dayNumber: 6, title: 'Villa Leisure & Floating Breakfast', description: 'Free day for leisure (1 complimentary floating breakfast on Private Pool Villa options; or Ulun Danu & Tanah Lot on 7N/8D).', mealsIncluded: 'Breakfast / Floating Breakfast', stayDestination: 'Jimbaran / Ubud, Bali' },
          { dayNumber: 7, title: 'Private Departure Transfer from Bali', description: 'Private departure transfer from Bali to airport (or Day 7 leisure & Day 8 departure on 7N/8D series).', mealsIncluded: 'Breakfast', stayDestination: 'Departure' },
        ],
      },
    },
  });

  console.log(`Created Bali Group Tour package (id=${created.id}, slug=${created.slug}).`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
