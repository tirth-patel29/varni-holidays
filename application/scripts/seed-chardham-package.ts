import { prisma } from '../lib/prisma';
import { publishPackage, savePackageDraft } from '../lib/packages/package-service';

async function main() {
  const admin = await prisma.user.findFirst({
    where: { isDeleted: false, status: 'ACTIVE' },
    orderBy: { createdAt: 'asc' },
    select: { id: true },
  });
  if (!admin) throw new Error('No active staff user found to attribute package creation.');

  const existing = await prisma.package.findUnique({
    where: { slug: 'chardham-yatra-11n12d' },
    select: { id: true },
  });

  const chardhamInput = {
    id: existing?.id,
    title: 'Sacred Chardham Yatra Ex-Haridwar',
    slug: 'chardham-yatra-11n12d',
    destination: 'Uttarakhand, India',
    country: 'India',
    stateOrRegion: 'Garhwal Himalayas, Uttarakhand',
    region: 'North India',
    locations: [
      'Haridwar',
      'Barkot',
      'Yamunotri',
      'Uttarkashi',
      'Gangotri',
      'Guptkashi',
      'Kedarnath',
      'Badrinath',
      'Rudraprayag',
      'Rishikesh',
    ],
    category: 'Pilgrimage Tours',
    durationDays: 12,
    durationNights: 11,
    shortDescription:
      'Complete 11 Nights / 12 Days spiritual pilgrimage to Yamunotri, Gangotri, Kedarnath, and Badrinath with comfortable stays, pure vegetarian meals, and experienced mountain chauffeurs.',
    overview:
      'Embark on the sacred Chardham Yatra across the Garhwal Himalayas covering Yamunotri, Gangotri, Kedarnath, and Badrinath. Carefully paced for families and senior citizens with acclimatization halts, verified mountain hotels, and dedicated Varni Holidays concierge coordination.',
    highlights: [
      'Sacred Darshan at Yamunotri, Gangotri, Kedarnath & Badrinath',
      'Evening Ganga Aarti at Har Ki Pauri, Haridwar',
      'Mana Village excursion near Badrinath',
      'Comfortable mountain stays with Pure Vegetarian / Jain meal options',
    ],
    bestTravelSeason: 'May – June & September – October',
    suitableFor: ['Families', 'Senior Citizens', 'Spiritual Groups'],
    difficultyLevel: 'Moderate',
    featured: true,
    isEnquiryOnly: false,
    currency: 'INR',
    heroImageUrl:
      'https://images.unsplash.com/photo-1626621341517-bbf3d9990a23?auto=format&fit=crop&w=1400&q=80',
    mediaGallery: [
      {
        url: 'https://images.unsplash.com/photo-1626621341517-bbf3d9990a23?auto=format&fit=crop&w=1200&q=80',
        caption: 'Himalayan Shrine Valley',
        isCover: true,
        category: 'GALLERY',
        sortOrder: 0,
      },
      {
        url: 'https://images.unsplash.com/photo-1589308078059-be1415eab4c3?auto=format&fit=crop&w=1200&q=80',
        caption: 'Sacred River & Mountain Peaks',
        isCover: false,
        category: 'GALLERY',
        sortOrder: 1,
      },
    ],
    transportSummary: {
      transportType: 'Private Mountain Road Transfer',
      vehicleCategory: 'AC Dzire / Innova Crysta / Tempo Traveller (as per group size)',
      pickupLocation: 'Haridwar Railway Station / Dehradun Airport (DED)',
      dropLocation: 'Haridwar / Rishikesh / Dehradun',
      transfersIncluded: true,
      isPrivate: true,
      notes: 'Air conditioning operates in plains only and is turned off during steep hill ascents.',
    },
    mealPlanSummary: {
      breakfast: true,
      lunch: false,
      dinner: true,
      allMeals: false,
      customArrangements: 'Pure Vegetarian MAPAI (Daily Breakfast & Dinner); Jain food available on request.',
    },
    inclusions: [
      '11 Nights accommodation in verified hotels / camps at Barkot, Uttarkashi, Guptkashi, Kedarnath, Badrinath & Rudraprayag',
      'Daily Breakfast & Pure Vegetarian Dinner (MAPAI)',
      'Dedicated private vehicle for entire tour ex-Haridwar',
      'All toll taxes, parking fees, state permits, and driver allowances',
      'Chardham Yatra Registration assistance',
    ],
    exclusions: [
      'Airfare / Train fare to and from Haridwar / Dehradun',
      'Kedarnath Helicopter tickets, Pony / Palki / Doli charges',
      'Personal expenses, VIP Darshan fees, and travel insurance',
      '5% GST as applicable',
    ],
    itineraries: [
      { dayNumber: 1, title: 'Arrival Haridwar – Transfer to Barkot', startLocation: 'Haridwar', destination: 'Barkot', stayDestination: 'Barkot', mealsIncluded: 'Dinner', travelDistance: '185 km', travelTime: '6–7 hrs', description: 'Meet our representative at Haridwar and drive via Mussoorie & Kempty Falls to Barkot. Check in and rest.', activities: ['Kempty Falls en route'], isArrivalDay: true },
      { dayNumber: 2, title: 'Barkot – Yamunotri Darshan – Barkot', startLocation: 'Barkot', destination: 'Yamunotri', stayDestination: 'Barkot', mealsIncluded: 'Breakfast & Dinner', travelDistance: '45 km drive + 6 km trek', travelTime: 'Full Day', description: 'Drive to Janki Chatti and trek (or take pony/palki) to Yamunotri Temple for holy dip and darshan. Return to Barkot.', activities: ['Yamunotri Temple Darshan', 'Surya Kund'] },
      { dayNumber: 3, title: 'Barkot – Uttarkashi', startLocation: 'Barkot', destination: 'Uttarkashi', stayDestination: 'Uttarkashi', mealsIncluded: 'Breakfast & Dinner', travelDistance: '95 km', travelTime: '4 hrs', description: 'Proceed to Uttarkashi along the Bhagirathi river. Visit Kashi Vishwanath Temple in the evening.', activities: ['Kashi Vishwanath Temple'] },
      { dayNumber: 4, title: 'Uttarkashi – Gangotri Darshan – Uttarkashi', startLocation: 'Uttarkashi', destination: 'Gangotri', stayDestination: 'Uttarkashi', mealsIncluded: 'Breakfast & Dinner', travelDistance: '100 km each way', travelTime: 'Full Day', description: 'Early morning drive through Harsil Valley to Gangotri Temple. Perform pooja and return to Uttarkashi.', activities: ['Gangotri Temple Darshan', 'Harsil Valley'] },
      { dayNumber: 5, title: 'Uttarkashi – Guptkashi', startLocation: 'Uttarkashi', destination: 'Guptkashi', stayDestination: 'Guptkashi', mealsIncluded: 'Breakfast & Dinner', travelDistance: '220 km', travelTime: '8–9 hrs', description: 'Scenic mountain drive via Tehri Dam view point to Guptkashi. Evening Vishwanath Temple visit.', activities: ['Tehri Dam View', 'Ardhnarishwar Temple'] },
      { dayNumber: 6, title: 'Guptkashi – Sonprayag – Kedarnath', startLocation: 'Guptkashi', destination: 'Kedarnath', stayDestination: 'Kedarnath', mealsIncluded: 'Breakfast & Dinner', travelDistance: '30 km drive + 16 km trek', travelTime: 'Full Day', description: 'Transfer to Sonprayag/Gaurikund and proceed to Kedarnath Ji by trek or helicopter. Attend evening Aarti.', activities: ['Kedarnath Temple Evening Aarti'] },
      { dayNumber: 7, title: 'Kedarnath Morning Darshan – Return to Guptkashi', startLocation: 'Kedarnath', destination: 'Guptkashi', stayDestination: 'Guptkashi', mealsIncluded: 'Breakfast & Dinner', travelDistance: '16 km trek + 30 km drive', travelTime: 'Full Day', description: 'Morning darshan at Kedarnath Shrine, descend to Gaurikund/Sonprayag and drive back to Guptkashi.', activities: ['Morning Abhishek Darshan'] },
      { dayNumber: 8, title: 'Guptkashi – Joshimath – Badrinath', startLocation: 'Guptkashi', destination: 'Badrinath', stayDestination: 'Badrinath', mealsIncluded: 'Breakfast & Dinner', travelDistance: '190 km', travelTime: '7–8 hrs', description: 'Drive via Chopta & Joshimath to Badrinath. Take holy bath at Tapt Kund and attend evening darshan.', activities: ['Tapt Kund', 'Badrinath Evening Darshan'] },
      { dayNumber: 9, title: 'Badrinath Darshan & Mana Village – Rudraprayag', startLocation: 'Badrinath', destination: 'Rudraprayag', stayDestination: 'Rudraprayag', mealsIncluded: 'Breakfast & Dinner', travelDistance: '160 km', travelTime: '6 hrs', description: 'Morning darshan, visit Mana (India’s last border village), Vyas Gufa, and drive to Rudraprayag.', activities: ['Mana Village', 'Bhim Pul'] },
      { dayNumber: 10, title: 'Rudraprayag – Rishikesh', startLocation: 'Rudraprayag', destination: 'Rishikesh', stayDestination: 'Rishikesh', mealsIncluded: 'Breakfast & Dinner', travelDistance: '140 km', travelTime: '5 hrs', description: 'Drive via Devprayag Sangam to Rishikesh. Evening Ganga Aarti at Triveni Ghat.', activities: ['Devprayag Sangam', 'Triveni Ghat Aarti'] },
      { dayNumber: 11, title: 'Rishikesh Sightseeing & Haridwar Evening Aarti', startLocation: 'Rishikesh', destination: 'Haridwar', stayDestination: 'Haridwar', mealsIncluded: 'Breakfast & Dinner', travelDistance: '30 km', travelTime: '1.5 hrs', description: 'Visit Ram Jhula & Parmarth Niketan, then transfer to Haridwar for Har Ki Pauri Ganga Aarti.', activities: ['Ram Jhula', 'Har Ki Pauri Aarti'] },
      { dayNumber: 12, title: 'Haridwar Departure', startLocation: 'Haridwar', destination: 'Haridwar / Dehradun', stayDestination: 'Departure', mealsIncluded: 'Breakfast', travelDistance: 'Local Transfer', travelTime: 'As per schedule', description: 'After breakfast, drop at Haridwar Railway Station or Dehradun Airport for your onward journey home.', activities: ['Departure Transfer'], isDepartureDay: true },
    ],
    accommodations: [
      { hotelName: 'Standard / Deluxe Mountain Resort', destination: 'Barkot', starRating: '3 Star', roomType: 'Deluxe Double Room', nightsCount: 2, mealPlan: 'MAPAI' },
      { hotelName: 'Bhagirathi Valley Retreat', destination: 'Uttarkashi', starRating: '3 Star', roomType: 'Deluxe Room', nightsCount: 2, mealPlan: 'MAPAI' },
      { hotelName: 'Mandakini View Lodge', destination: 'Guptkashi', starRating: '3 Star', roomType: 'Deluxe Room', nightsCount: 2, mealPlan: 'MAPAI' },
      { hotelName: 'Badrinath Pilgrim Residency', destination: 'Badrinath', starRating: '3 Star', roomType: 'Heated Deluxe Room', nightsCount: 1, mealPlan: 'MAPAI' },
    ],
    variants: [
      {
        name: 'Standard',
        code: 'STANDARD',
        sortOrder: 0,
        isDefault: true,
        isActive: true,
        pricingMode: 'PER_PERSON',
        currency: 'INR',
        adultPrice: 28500,
        childPrice: 18500,
        infantPrice: 0,
        twinSharingPrice: 28500,
        singleSupplement: 9500,
        taxPercent: 5,
        hotelCategory: 'Budget / Standard Hotels & Camps',
        roomType: 'Standard Double Room',
        transportType: 'AC Sedan / Shared Coach (plains)',
        mealPlan: 'MAPAI (Breakfast & Dinner)',
        notes: 'Ideal value-focused pilgrimage tier.',
      },
      {
        name: 'Deluxe',
        code: 'DELUXE',
        sortOrder: 1,
        isDefault: false,
        isActive: true,
        pricingMode: 'PER_PERSON',
        currency: 'INR',
        adultPrice: 36900,
        childPrice: 24500,
        infantPrice: 0,
        twinSharingPrice: 36900,
        singleSupplement: 12500,
        taxPercent: 5,
        hotelCategory: '3 Star Deluxe Mountain Properties',
        roomType: 'Deluxe Valley-View Room',
        transportType: 'Private Innova Crysta',
        mealPlan: 'MAPAI (Pure Veg / Jain)',
        notes: 'Most popular tier for families and senior citizens.',
      },
      {
        name: 'Premium',
        code: 'PREMIUM',
        sortOrder: 2,
        isDefault: false,
        isActive: true,
        pricingMode: 'PER_PERSON',
        currency: 'INR',
        adultPrice: 52500,
        childPrice: 34000,
        infantPrice: 0,
        twinSharingPrice: 52500,
        singleSupplement: 18000,
        taxPercent: 5,
        hotelCategory: '4 Star / Premium Heritage Resorts',
        roomType: 'Executive Heated Suite',
        transportType: 'Private Innova Crysta / Luxury Tempo',
        mealPlan: 'APAI (All Meals + Evening Tea)',
        notes: 'Priority concierge support and best-in-class Himalayan stays.',
      },
    ],
    departures: [
      {
        departureType: 'FIXED',
        departureDate: '2027-05-12',
        returnDate: '2027-05-23',
        label: 'May Batch 1 — Vaishakh Special',
        totalSeats: 24,
        availableSeats: 16,
        status: 'AVAILABLE',
        isActive: true,
      },
      {
        departureType: 'FIXED',
        departureDate: '2027-06-05',
        returnDate: '2027-06-16',
        label: 'June Batch 2 — Summer Family Departure',
        totalSeats: 24,
        availableSeats: 8,
        status: 'LIMITED',
        isActive: true,
      },
      {
        departureType: 'FLEXIBLE',
        departureDate: null,
        returnDate: null,
        label: 'Custom Private Family Dates (May – Oct)',
        status: 'ON_REQUEST',
        isActive: true,
      },
    ],
    policies: {
      cancellationPolicy:
        '30+ days prior: 15% retention; 15–29 days prior: 50% retention; <15 days: non-refundable.',
      paymentPolicy: '25% booking advance to confirm hotels; balance payable 15 days before departure.',
      termsAndConditions: 'Mountain weather and government yatra advisories apply.',
      importantTravelInfo: 'Biometric Chardham Yatra registration and basic medical fitness certificate advised for senior citizens.',
    },
    seo: {
      metaTitle: 'Chardham Yatra Package 11N/12D Ex-Haridwar | Varni Holidays',
      metaDescription:
        'Book Standard, Deluxe, or Premium Chardham Yatra 11N/12D tour packages covering Yamunotri, Gangotri, Kedarnath & Badrinath with Varni Holidays.',
    },
  };

  const saved = await savePackageDraft(chardhamInput, admin.id);
  if (!saved.success || !saved.package) {
    throw new Error(`Failed to save Chardham demo package: ${saved.error}`);
  }
  const pub = await publishPackage(saved.package.id, admin.id);
  if (!pub.success) {
    throw new Error(`Failed to publish Chardham demo package: ${pub.errors?.join(', ')}`);
  }
  console.log('Seeded & published Chardham Yatra demo package:', pub.package?.id, pub.package?.slug);
  await prisma.$disconnect();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
