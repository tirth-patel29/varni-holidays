import { prisma } from '@/lib/prisma';
import {
  PackageDraftInput,
  PackageDraftInputSchema,
  getVariantDisplayPrice,
  sanitizeStringArray,
  sanitizeText,
  slugifyPackageTitle,
  validateForPublish,
} from './schema';

const DEFAULT_HERO_IMAGE =
  'https://images.unsplash.com/photo-1469854523086-cc02fe5d8800?auto=format&fit=crop&w=1400&q=80';

function toNumberOrNull(v: any): number | null {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

export function serializePackage(pkg: any, includePrivate = false) {
  const variants = Array.isArray(pkg.variants)
    ? pkg.variants.map((v: any) => ({
        id: v.id,
        name: v.name,
        code: v.code,
        sortOrder: v.sortOrder,
        isDefault: v.isDefault,
        isActive: v.isActive,
        pricingMode: v.pricingMode,
        currency: v.currency || 'INR',
        adultPrice: toNumberOrNull(v.adultPrice),
        childPrice: toNumberOrNull(v.childPrice),
        infantPrice: toNumberOrNull(v.infantPrice),
        twinSharingPrice: toNumberOrNull(v.twinSharingPrice),
        singleSupplement: toNumberOrNull(v.singleSupplement),
        groupPrice: toNumberOrNull(v.groupPrice),
        startingPrice: toNumberOrNull(v.startingPrice),
        taxPercent: toNumberOrNull(v.taxPercent),
        additionalCharges: toNumberOrNull(v.additionalCharges),
        hotelCategory: v.hotelCategory || '',
        hotelNames: v.hotelNames || [],
        roomType: v.roomType || '',
        accommodationNotes: v.accommodationNotes || '',
        transportType: v.transportType || '',
        mealPlan: v.mealPlan || '',
        inclusions: v.inclusions || [],
        exclusions: v.exclusions || [],
        additionalServices: v.additionalServices || [],
        upgradeOptions: v.upgradeOptions || [],
        optionalAddOnsJson: v.optionalAddOnsJson || null,
        seasonalPricesJson: v.seasonalPricesJson || null,
        itineraryOverridesJson: v.itineraryOverridesJson || null,
        variantImages: v.variantImages || [],
        departureAvailabilityNote: v.departureAvailabilityNote || '',
        notes: includePrivate ? v.notes || '' : undefined,
      }))
    : [];

  const activeVariantPrices = variants
    .filter((v: any) => v.isActive)
    .map((v: any) => getVariantDisplayPrice(v))
    .filter((p: number | null): p is number => typeof p === 'number' && p > 0);

  const computedStartingPrice =
    activeVariantPrices.length > 0
      ? Math.min(...activeVariantPrices)
      : toNumberOrNull(pkg.startingPrice);

  return {
    id: pkg.id,
    slug: pkg.slug,
    title: pkg.title,
    destination: pkg.destination,
    region: pkg.region,
    country: pkg.country || 'India',
    stateOrRegion: pkg.stateOrRegion || pkg.region || '',
    locations: pkg.locations || [],
    category: pkg.category || 'Holiday Package',
    durationNights: pkg.durationNights,
    durationDays: pkg.durationDays,
    pickupLocation: pkg.pickupLocation || '',
    dropLocation: pkg.dropLocation || '',
    shortDescription: pkg.shortDescription || '',
    overview: pkg.overview || '',
    highlights: pkg.highlights || [],
    bestTravelSeason: pkg.bestTravelSeason || '',
    suitableFor: pkg.suitableFor || [],
    difficultyLevel: pkg.difficultyLevel || '',
    heroImageUrl: pkg.heroImageUrl || DEFAULT_HERO_IMAGE,
    galleryImages: pkg.galleryImages || [],
    mediaGallery: Array.isArray(pkg.mediaGalleryJson) ? pkg.mediaGalleryJson : [],
    brochureUrl: pkg.brochureUrl || '',
    brochureName: pkg.brochureName || '',
    inclusions: pkg.inclusions || [],
    exclusions: pkg.exclusions || [],
    importantNotes: includePrivate ? pkg.importantNotes || [] : [],
    isEnquiryOnly: Boolean(pkg.isEnquiryOnly),
    currency: pkg.currency || 'INR',
    startingPrice: pkg.isEnquiryOnly ? null : computedStartingPrice,
    transportSummary: (pkg.transportSummaryJson as any) || {},
    mealPlanSummary: (pkg.mealPlanSummaryJson as any) || {},
    policies: (pkg.policiesJson as any) || {},
    seo: (pkg.seoJson as any) || {},
    status: pkg.status,
    featured: Boolean(pkg.featured),
    tourType: (pkg.tourType || 'PERSONAL') as 'GROUP' | 'PERSONAL' | 'BOTH',
    departureCities: Array.isArray(pkg.departureCities) ? pkg.departureCities : [],
    originalPrice: toNumberOrNull(pkg.originalPrice),
    offerLabel: pkg.offerLabel || '',
    faqs: Array.isArray(pkg.faqsJson) ? pkg.faqsJson : [],
    destinationId: pkg.destinationId || null,
    createdAt: pkg.createdAt instanceof Date ? pkg.createdAt.toISOString() : pkg.createdAt,
    updatedAt: pkg.updatedAt instanceof Date ? pkg.updatedAt.toISOString() : pkg.updatedAt,
    itineraries: Array.isArray(pkg.itineraries)
      ? pkg.itineraries.map((d: any) => ({
          id: d.id,
          dayNumber: d.dayNumber,
          title: d.title,
          startLocation: d.startLocation || '',
          destination: d.destination || d.stayDestination || '',
          description: d.description || '',
          activities: d.activities || [],
          sightseeing: d.sightseeing || [],
          mealsIncluded: d.mealsIncluded || '',
          stayDestination: d.stayDestination || '',
          overnightStay: d.overnightStay || d.stayDestination || '',
          accommodationInfo: d.accommodationInfo || '',
          travelDistance: d.travelDistance || '',
          travelTime: d.travelTime || '',
          images: d.images || [],
          isArrivalDay: Boolean(d.isArrivalDay),
          isDepartureDay: Boolean(d.isDepartureDay),
        }))
      : [],
    accommodations: Array.isArray(pkg.accommodations)
      ? pkg.accommodations.map((a: any) => ({
          id: a.id,
          hotelName: a.hotelName,
          destination: a.destination,
          starRating: a.starRating || '',
          roomType: a.roomType || '',
          nightsCount: a.nightsCount ?? 1,
          mealPlan: a.mealPlan || '',
          upgradeOptions: a.upgradeOptions || '',
          notes: includePrivate ? a.notes || '' : '',
          sortOrder: a.sortOrder ?? 0,
        }))
      : [],
    variants,
    departures: Array.isArray(pkg.departures)
      ? pkg.departures
          .filter((d: any) => includePrivate || d.isActive !== false)
          .map((d: any) => ({
            id: d.id,
            departureType: d.departureType,
            departureDate: d.departureDate ? new Date(d.departureDate).toISOString().split('T')[0] : null,
            returnDate: d.returnDate ? new Date(d.returnDate).toISOString().split('T')[0] : null,
            departureCity: d.departureCity || '',
            label: d.label || '',
            totalSeats: d.totalSeats ?? null,
            availableSeats: d.availableSeats ?? null,
            priceOverride: toNumberOrNull(d.priceOverride),
            fourSharingPrice: toNumberOrNull(d.fourSharingPrice),
            tripleSharingPrice: toNumberOrNull(d.tripleSharingPrice),
            doubleSharingPrice: toNumberOrNull(d.doubleSharingPrice),
            singleOccupancyPrice: toNumberOrNull(d.singleOccupancyPrice),
            status: d.status,
            notes: d.notes || '',
            isActive: Boolean(d.isActive),
          }))
      : [],
    _count: pkg._count || undefined,
  };
}

const PACKAGE_FULL_INCLUDE = {
  itineraries: { orderBy: { dayNumber: 'asc' as const } },
  variants: { orderBy: { sortOrder: 'asc' as const } },
  accommodations: { orderBy: { sortOrder: 'asc' as const } },
  departures: { orderBy: [{ departureDate: 'asc' as const }, { id: 'asc' as const }] },
  _count: { select: { enquiries: true } },
};

async function resolveUniqueSlug(rawSlug: string, excludeId?: string): Promise<string> {
  const base = slugifyPackageTitle(rawSlug) || `package-${Date.now()}`;
  let candidate = base;
  let counter = 2;
  while (true) {
    const existing = await prisma.package.findFirst({
      where: {
        slug: candidate,
        ...(excludeId ? { id: { not: excludeId } } : {}),
      },
      select: { id: true },
    });
    if (!existing) return candidate;
    candidate = `${base}-${counter++}`;
  }
}

export async function savePackageDraft(
  rawInput: unknown,
  actorUserId: string
): Promise<{ success: boolean; package?: ReturnType<typeof serializePackage>; error?: string }> {
  const parsed = PackageDraftInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.errors.map((e) => `${e.path.join('.')}: ${e.message}`).join('; '),
    };
  }

  const input: PackageDraftInput = parsed.data;
  const cleanTitle = sanitizeText(input.title);
  const resolvedSlug = await resolveUniqueSlug(input.slug || cleanTitle, input.id);
  const cleanDestination = sanitizeText(input.destination || cleanTitle);
  const cleanStateRegion = sanitizeText(input.stateOrRegion || input.region || cleanDestination);

  const mediaGallery = (input.mediaGallery || []).map((m, idx) => ({
    url: sanitizeText(m.url),
    caption: sanitizeText(m.caption || ''),
    isCover: Boolean(m.isCover),
    category: m.category || 'GALLERY',
    sortOrder: m.sortOrder ?? idx,
  }));

  const coverFromGallery = mediaGallery.find((m) => m.isCover)?.url;
  const heroImageUrl = sanitizeText(input.heroImageUrl) || coverFromGallery || DEFAULT_HERO_IMAGE;
  const galleryImages = Array.from(
    new Set([
      ...sanitizeStringArray(input.galleryImages),
      ...mediaGallery.map((m) => m.url).filter(Boolean),
    ])
  );

  const variantPrices = (input.variants || [])
    .filter((v) => v.isActive !== false)
    .map((v) => getVariantDisplayPrice(v))
    .filter((p): p is number => typeof p === 'number' && p > 0);
  const derivedStartingPrice =
    input.isEnquiryOnly
      ? null
      : variantPrices.length > 0
      ? Math.min(...variantPrices)
      : input.startingPrice ?? null;

  const pkgData = {
    title: cleanTitle,
    slug: resolvedSlug,
    destination: cleanDestination,
    region: cleanStateRegion || 'India',
    country: sanitizeText(input.country || 'India'),
    stateOrRegion: cleanStateRegion,
    locations: sanitizeStringArray(input.locations),
    category: sanitizeText(input.category || 'Holiday Package'),
    durationDays: input.durationDays,
    durationNights: input.durationNights,
    pickupLocation: sanitizeText(input.pickupLocation || input.transportSummary?.pickupLocation || 'As per itinerary'),
    dropLocation: sanitizeText(input.dropLocation || input.transportSummary?.dropLocation || 'As per itinerary'),
    shortDescription: sanitizeText(input.shortDescription || ''),
    overview: sanitizeText(input.overview || input.shortDescription || `${cleanTitle} (${cleanDestination})`),
    highlights: sanitizeStringArray(input.highlights),
    bestTravelSeason: sanitizeText(input.bestTravelSeason || ''),
    suitableFor: sanitizeStringArray(input.suitableFor),
    difficultyLevel: sanitizeText(input.difficultyLevel || ''),
    heroImageUrl,
    galleryImages,
    mediaGalleryJson: mediaGallery,
    brochureUrl: sanitizeText(input.brochureUrl || '') || null,
    brochureName: sanitizeText(input.brochureName || '') || null,
    inclusions: sanitizeStringArray(input.inclusions),
    exclusions: sanitizeStringArray(input.exclusions),
    importantNotes: sanitizeStringArray(input.importantNotes),
    isEnquiryOnly: Boolean(input.isEnquiryOnly),
    currency: sanitizeText(input.currency || 'INR') || 'INR',
    startingPrice: derivedStartingPrice,
    originalPrice: input.originalPrice ?? null,
    offerLabel: sanitizeText(input.offerLabel || '') || null,
    featured: Boolean(input.featured),
    tourType: input.tourType || 'PERSONAL',
    departureCities: sanitizeStringArray(input.departureCities),
    destinationId: input.destinationId || null,
    faqsJson: Array.isArray(input.faqs)
      ? input.faqs.map((f) => ({
          question: sanitizeText(f.question),
          answer: sanitizeText(f.answer),
        }))
      : [],
    transportSummaryJson: input.transportSummary || {},
    mealPlanSummaryJson: input.mealPlanSummary || {},
    policiesJson: {
      cancellationPolicy: sanitizeText(input.policies?.cancellationPolicy || ''),
      paymentPolicy: sanitizeText(input.policies?.paymentPolicy || ''),
      termsAndConditions: sanitizeText(input.policies?.termsAndConditions || ''),
      importantTravelInfo: sanitizeText(input.policies?.importantTravelInfo || ''),
    },
    seoJson: {
      metaTitle: sanitizeText(input.seo?.metaTitle || ''),
      metaDescription: sanitizeText(input.seo?.metaDescription || ''),
      socialImageUrl: sanitizeText(input.seo?.socialImageUrl || ''),
    },
  };

  const savedId = await prisma.$transaction(async (tx) => {
    let packageId = input.id;
    if (packageId) {
      const existing = await tx.package.findUnique({ where: { id: packageId } });
      if (!existing || existing.isDeleted) {
        throw new Error('Package not found.');
      }
      await tx.package.update({
        where: { id: packageId },
        data: pkgData,
      });
    } else {
      const created = await tx.package.create({
        data: {
          ...pkgData,
          status: 'DRAFT',
        },
      });
      packageId = created.id;
    }

    // Replace Day-Wise Itinerary safely
    await tx.packageItineraryDay.deleteMany({ where: { packageId } });
    if (input.itineraries && input.itineraries.length > 0) {
      await tx.packageItineraryDay.createMany({
        data: input.itineraries.map((day, idx) => ({
          packageId: packageId!,
          dayNumber: day.dayNumber || idx + 1,
          title: sanitizeText(day.title) || `Day ${day.dayNumber || idx + 1}`,
          startLocation: sanitizeText(day.startLocation || ''),
          destination: sanitizeText(day.destination || day.stayDestination || ''),
          description: sanitizeText(day.description || ''),
          activities: sanitizeStringArray(day.activities),
          sightseeing: sanitizeStringArray(day.sightseeing),
          mealsIncluded: sanitizeText(day.mealsIncluded || ''),
          stayDestination: sanitizeText(day.stayDestination || day.overnightStay || day.destination || 'En route'),
          overnightStay: sanitizeText(day.overnightStay || day.stayDestination || ''),
          accommodationInfo: sanitizeText(day.accommodationInfo || ''),
          travelDistance: sanitizeText(day.travelDistance || ''),
          travelTime: sanitizeText(day.travelTime || ''),
          images: sanitizeStringArray(day.images),
          isArrivalDay: Boolean(day.isArrivalDay),
          isDepartureDay: Boolean(day.isDepartureDay),
        })),
      });
    }

    // Replace Accommodations safely
    await tx.packageAccommodation.deleteMany({ where: { packageId } });
    if (input.accommodations && input.accommodations.length > 0) {
      await tx.packageAccommodation.createMany({
        data: input.accommodations
          .filter((a) => sanitizeText(a.hotelName || a.destination).length > 0)
          .map((acc, idx) => ({
            packageId: packageId!,
            hotelName: sanitizeText(acc.hotelName) || 'TBA',
            destination: sanitizeText(acc.destination) || cleanDestination,
            starRating: sanitizeText(acc.starRating || ''),
            roomType: sanitizeText(acc.roomType || ''),
            nightsCount: Math.max(0, acc.nightsCount ?? 1),
            mealPlan: sanitizeText(acc.mealPlan || ''),
            upgradeOptions: sanitizeText(acc.upgradeOptions || ''),
            notes: sanitizeText(acc.notes || ''),
            sortOrder: acc.sortOrder ?? idx,
          })),
      });
    }

    // Sync Variants while preserving any linked PackageEnquiryDetail FKs
    const existingVariants = await tx.packageVariant.findMany({
      where: { packageId },
      include: { _count: { select: { enquiries: true } } },
    });
    const incomingVariantIds = new Set(
      (input.variants || []).map((v) => v.id).filter((id): id is string => Boolean(id))
    );
    for (const ev of existingVariants) {
      if (!incomingVariantIds.has(ev.id)) {
        if (ev._count.enquiries > 0) {
          await tx.packageVariant.update({ where: { id: ev.id }, data: { isActive: false } });
        } else {
          await tx.packageVariant.delete({ where: { id: ev.id } });
        }
      }
    }

    for (let idx = 0; idx < (input.variants || []).length; idx++) {
      const v = input.variants[idx];
      const vCode = (v.code || v.name).toUpperCase().replace(/[^A-Z0-9]+/g, '_').slice(0, 32) || `VAR_${idx + 1}`;
      const vData = {
        packageId: packageId!,
        name: sanitizeText(v.name),
        code: vCode,
        sortOrder: v.sortOrder ?? idx,
        isDefault: Boolean(v.isDefault ?? idx === 0),
        isActive: v.isActive !== false,
        pricingMode: v.pricingMode || 'PER_PERSON',
        currency: sanitizeText(v.currency || input.currency || 'INR') || 'INR',
        adultPrice: v.adultPrice ?? null,
        childPrice: v.childPrice ?? null,
        infantPrice: v.infantPrice ?? null,
        twinSharingPrice: v.twinSharingPrice ?? null,
        singleSupplement: v.singleSupplement ?? null,
        groupPrice: v.groupPrice ?? null,
        startingPrice: v.startingPrice ?? null,
        taxPercent: v.taxPercent ?? null,
        additionalCharges: v.additionalCharges ?? null,
        hotelCategory: sanitizeText(v.hotelCategory || ''),
        hotelNames: sanitizeStringArray(v.hotelNames),
        roomType: sanitizeText(v.roomType || ''),
        accommodationNotes: sanitizeText(v.accommodationNotes || ''),
        transportType: sanitizeText(v.transportType || ''),
        mealPlan: sanitizeText(v.mealPlan || ''),
        inclusions: sanitizeStringArray(v.inclusions),
        exclusions: sanitizeStringArray(v.exclusions),
        additionalServices: sanitizeStringArray(v.additionalServices),
        upgradeOptions: sanitizeStringArray(v.upgradeOptions),
        optionalAddOnsJson: v.optionalAddOnsJson ?? null,
        seasonalPricesJson: v.seasonalPricesJson ?? null,
        itineraryOverridesJson: v.itineraryOverridesJson ?? null,
        variantImages: sanitizeStringArray(v.variantImages),
        departureAvailabilityNote: sanitizeText(v.departureAvailabilityNote || ''),
        notes: sanitizeText(v.notes || ''),
      };

      if (v.id && existingVariants.some((ev) => ev.id === v.id)) {
        await tx.packageVariant.update({ where: { id: v.id }, data: vData });
      } else {
        await tx.packageVariant.create({ data: vData });
      }
    }

    // Sync Departures while preserving linked enquiries
    const existingDepartures = await tx.packageDeparture.findMany({
      where: { packageId },
      include: { _count: { select: { enquiries: true } } },
    });
    const incomingDepIds = new Set(
      (input.departures || []).map((d) => d.id).filter((id): id is string => Boolean(id))
    );
    for (const ed of existingDepartures) {
      if (!incomingDepIds.has(ed.id)) {
        if (ed._count.enquiries > 0) {
          await tx.packageDeparture.update({ where: { id: ed.id }, data: { isActive: false } });
        } else {
          await tx.packageDeparture.delete({ where: { id: ed.id } });
        }
      }
    }

    for (const dep of input.departures || []) {
      const dData = {
        packageId: packageId!,
        departureType: dep.departureType || 'FLEXIBLE',
        departureDate: dep.departureDate ? new Date(dep.departureDate) : null,
        returnDate: dep.returnDate ? new Date(dep.returnDate) : null,
        departureCity: sanitizeText(dep.departureCity || '') || null,
        label: sanitizeText(dep.label || ''),
        totalSeats: dep.totalSeats ?? null,
        availableSeats: dep.availableSeats ?? null,
        priceOverride: dep.priceOverride ?? null,
        fourSharingPrice: dep.fourSharingPrice ?? null,
        tripleSharingPrice: dep.tripleSharingPrice ?? null,
        doubleSharingPrice: dep.doubleSharingPrice ?? null,
        singleOccupancyPrice: dep.singleOccupancyPrice ?? null,
        status: dep.status || 'ON_REQUEST',
        notes: sanitizeText(dep.notes || ''),
        isActive: dep.isActive !== false,
      };
      if (dep.id && existingDepartures.some((ed) => ed.id === dep.id)) {
        await tx.packageDeparture.update({ where: { id: dep.id }, data: dData });
      } else {
        await tx.packageDeparture.create({ data: dData });
      }
    }

    await tx.auditLog.create({
      data: {
        userId: actorUserId,
        action: input.id ? 'PACKAGE_UPDATED' : 'PACKAGE_DRAFT_CREATED',
        entityType: 'Package',
        entityId: packageId!,
        afterDataJson: { title: cleanTitle, slug: resolvedSlug, durationDays: input.durationDays },
      },
    });

    return packageId!;
  }, { maxWait: 10000, timeout: 30000 });

  const fullPkg = await prisma.package.findUnique({
    where: { id: savedId },
    include: PACKAGE_FULL_INCLUDE,
  });

  return { success: true, package: serializePackage(fullPkg, true) };
}

export async function listAdminPackages(filters?: {
  status?: string;
  category?: string;
  search?: string;
}) {
  const where: any = { isDeleted: false };
  if (filters?.status && filters.status !== 'ALL') {
    where.status = filters.status;
  }
  if (filters?.category && filters.category !== 'ALL') {
    where.category = filters.category;
  }
  if (filters?.search?.trim()) {
    const q = filters.search.trim();
    where.OR = [
      { title: { contains: q, mode: 'insensitive' } },
      { destination: { contains: q, mode: 'insensitive' } },
      { slug: { contains: q, mode: 'insensitive' } },
      { category: { contains: q, mode: 'insensitive' } },
    ];
  }

  const [packages, total, published, draft, unpublished, archived] = await Promise.all([
    prisma.package.findMany({
      where,
      include: PACKAGE_FULL_INCLUDE,
      orderBy: [{ featured: 'desc' }, { updatedAt: 'desc' }],
    }),
    prisma.package.count({ where: { isDeleted: false } }),
    prisma.package.count({ where: { isDeleted: false, status: 'PUBLISHED' } }),
    prisma.package.count({ where: { isDeleted: false, status: 'DRAFT' } }),
    prisma.package.count({ where: { isDeleted: false, status: 'UNPUBLISHED' } }),
    prisma.package.count({ where: { isDeleted: false, status: 'ARCHIVED' } }),
  ]);

  return {
    packages: packages.map((p) => serializePackage(p, true)),
    counts: { total, published, draft, unpublished, archived },
  };
}

export async function getAdminPackageById(id: string) {
  const pkg = await prisma.package.findFirst({
    where: { OR: [{ id }, { slug: id }], isDeleted: false },
    include: PACKAGE_FULL_INCLUDE,
  });
  return pkg ? serializePackage(pkg, true) : null;
}

export async function publishPackage(
  id: string,
  actorUserId: string
): Promise<{ success: boolean; package?: ReturnType<typeof serializePackage>; errors?: string[] }> {
  const existing = await prisma.package.findUnique({
    where: { id },
    include: PACKAGE_FULL_INCLUDE,
  });
  if (!existing || existing.isDeleted) {
    return { success: false, errors: ['Package not found.'] };
  }

  const serialized = serializePackage(existing, true);
  const errors = validateForPublish({
    title: serialized.title,
    slug: serialized.slug,
    destination: serialized.destination,
    durationDays: serialized.durationDays,
    durationNights: serialized.durationNights,
    overview: serialized.overview,
    isEnquiryOnly: serialized.isEnquiryOnly,
    itineraries: serialized.itineraries,
    variants: serialized.variants,
  });

  if (errors.length > 0) {
    return { success: false, errors };
  }

  const updated = await prisma.package.update({
    where: { id },
    data: { status: 'PUBLISHED' },
    include: PACKAGE_FULL_INCLUDE,
  });

  await prisma.auditLog.create({
    data: {
      userId: actorUserId,
      action: 'PACKAGE_PUBLISHED',
      entityType: 'Package',
      entityId: id,
      afterDataJson: { slug: updated.slug, status: 'PUBLISHED' },
    },
  });

  return { success: true, package: serializePackage(updated, true) };
}

export async function setPackageStatus(
  id: string,
  status: 'DRAFT' | 'UNPUBLISHED' | 'ARCHIVED',
  actorUserId: string
) {
  const existing = await prisma.package.findUnique({ where: { id } });
  if (!existing || existing.isDeleted) {
    return { success: false, error: 'Package not found.' };
  }

  const updated = await prisma.package.update({
    where: { id },
    data: { status },
    include: PACKAGE_FULL_INCLUDE,
  });

  await prisma.auditLog.create({
    data: {
      userId: actorUserId,
      action: `PACKAGE_${status}`,
      entityType: 'Package',
      entityId: id,
      afterDataJson: { slug: updated.slug, status },
    },
  });

  return { success: true, package: serializePackage(updated, true) };
}

export async function duplicatePackage(id: string, actorUserId: string) {
  const source = await prisma.package.findUnique({
    where: { id },
    include: PACKAGE_FULL_INCLUDE,
  });
  if (!source || source.isDeleted) {
    return { success: false, error: 'Source package not found.' };
  }

  const s = serializePackage(source, true);
  return savePackageDraft(
    {
      ...s,
      id: undefined,
      title: `${s.title} (Copy)`,
      slug: `${s.slug}-copy`,
      featured: false,
      itineraries: s.itineraries.map((d: any) => ({ ...d, id: undefined })),
      accommodations: s.accommodations.map((a: any) => ({ ...a, id: undefined })),
      variants: s.variants.map((v: any) => ({ ...v, id: undefined })),
      departures: s.departures.map((d: any) => ({ ...d, id: undefined })),
    },
    actorUserId
  );
}

export async function listPublishedPackages(filters?: {
  category?: string;
  destination?: string;
  search?: string;
}) {
  const where: any = {
    status: 'PUBLISHED',
    isDeleted: false,
  };
  if (filters?.category && filters.category !== 'ALL') {
    where.category = filters.category;
  }
  if (filters?.destination && filters.destination !== 'ALL') {
    where.destination = { contains: filters.destination, mode: 'insensitive' };
  }
  if (filters?.search?.trim()) {
    const q = filters.search.trim();
    where.OR = [
      { title: { contains: q, mode: 'insensitive' } },
      { destination: { contains: q, mode: 'insensitive' } },
      { category: { contains: q, mode: 'insensitive' } },
      { shortDescription: { contains: q, mode: 'insensitive' } },
    ];
  }

  const packages = await prisma.package.findMany({
    where,
    include: {
      variants: { where: { isActive: true }, orderBy: { sortOrder: 'asc' } },
      departures: { where: { isActive: true }, orderBy: { departureDate: 'asc' } },
      itineraries: { orderBy: { dayNumber: 'asc' } },
      accommodations: { orderBy: { sortOrder: 'asc' } },
    },
    orderBy: [{ featured: 'desc' }, { updatedAt: 'desc' }],
  });

  return packages.map((p) => serializePackage(p, false));
}

export async function getPublishedPackageBySlug(slug: string) {
  const pkg = await prisma.package.findFirst({
    where: {
      slug,
      status: 'PUBLISHED',
      isDeleted: false,
    },
    include: {
      itineraries: { orderBy: { dayNumber: 'asc' } },
      variants: { where: { isActive: true }, orderBy: { sortOrder: 'asc' } },
      accommodations: { orderBy: { sortOrder: 'asc' } },
      departures: { where: { isActive: true }, orderBy: [{ departureDate: 'asc' }, { id: 'asc' }] },
    },
  });

  return pkg ? serializePackage(pkg, false) : null;
}
