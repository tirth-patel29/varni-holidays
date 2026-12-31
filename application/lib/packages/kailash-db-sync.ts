import { prisma } from "@/lib/prisma";
import {
  KAILASH_PACKAGE_SLUG,
  KAILASH_VARIANTS,
  type KailashVariantSlug,
} from "@/lib/data/kailashCatalog";

let syncPromise: Promise<void> | null = null;

/**
 * Ensures the authoritative Kailash Mansarovar Yatra 2027 package and all 5 variants
 * exist as PUBLISHED records in PostgreSQL without creating duplicates.
 */
export async function ensureKailashPackageInDb(): Promise<void> {
  if (syncPromise) return syncPromise;

  syncPromise = (async () => {
    try {
      const existing = await prisma.package.findUnique({
        where: { slug: KAILASH_PACKAGE_SLUG },
        include: {
          variants: { select: { id: true, code: true } },
          itineraries: { select: { id: true } },
        },
      });

      const variantSlugs = Object.keys(KAILASH_VARIANTS) as KailashVariantSlug[];
      if (
        existing &&
        !existing.isDeleted &&
        existing.status === "PUBLISHED" &&
        existing.variants.length >= variantSlugs.length
      ) {
        return;
      }

      const baseVariant = KAILASH_VARIANTS["kailash-via-lhasa"];

      const pkg = existing
        ? await prisma.package.update({
            where: { id: existing.id },
            data: {
              status: "PUBLISHED",
              isDeleted: false,
              tourType: "BOTH",
              currency: "USD",
              startingPrice: 2500,
            },
          })
        : await prisma.package.create({
            data: {
              slug: KAILASH_PACKAGE_SLUG,
              title: "Sacred Kailash Mansarovar Yatra 2027 — NRI Special",
              destination: "Mount Kailash & Lake Mansarovar, Tibet",
              region: "Tibet & Himalayas",
              country: "Tibet (China)",
              locations: ["Lhasa", "Shigatse", "Everest Base Camp", "Lake Mansarovar", "Mount Kailash", "Kathmandu", "Shanghai"],
              category: "International Pilgrimage",
              durationNights: 11,
              durationDays: 12,
              pickupLocation: "Lhasa / Kathmandu / Shanghai",
              dropLocation: "Lhasa / Kathmandu / Shanghai",
              shortDescription:
                "4 sacred Kailash routes across 5 itineraries via Lhasa, Everest Base Camp (with Ali flight option), Kathmandu, and China Sky Train.",
              overview:
                "2027 Kailash Mansarovar Yatra NRI Special offering 11 scheduled departures from May to October 2027 across Lhasa, Everest Base Camp, Kathmandu, and Trans-China Sky Train routes.",
              highlights: baseVariant.highlights,
              bestTravelSeason: "May – October 2027",
              suitableFor: ["NRI Pilgrims", "Personal / Private Groups", "Fixed Group Departures"],
              heroImageUrl: "/images/packages/kailash/kailash-hero.jpg",
              galleryImages: [
                "/images/packages/kailash/kailash-hero.jpg",
                "/images/packages/kailash/kailash-north.jpg",
                "/images/packages/kailash/manasarovar.jpg",
                "/images/packages/kailash/lhasa-potala.jpg",
                "/images/packages/kailash/everest-rongbuk.jpg",
              ],
              inclusions: baseVariant.inclusions,
              exclusions: baseVariant.exclusions,
              importantNotes: [
                "All 5 source documents publish USD tariffs for NRI Special; Indian Resident INR tariffs require custom confirmation.",
                "Single room supplement applies in city hotels & Darchen only.",
              ],
              isEnquiryOnly: false,
              currency: "USD",
              startingPrice: 2500,
              status: "PUBLISHED",
              featured: true,
              tourType: "BOTH",
              departureCities: ["Lhasa", "Kathmandu", "Shanghai"],
              offerLabel: "2027 NRI Special",
            },
          });

      const existingCodes = new Set(existing?.variants.map((v) => v.code) || []);

      for (let i = 0; i < variantSlugs.length; i++) {
        const slug = variantSlugs[i];
        if (existingCodes.has(slug)) continue;
        const v = KAILASH_VARIANTS[slug];
        await prisma.packageVariant.create({
          data: {
            packageId: pkg.id,
            name: v.shortTitle,
            code: v.slug,
            sortOrder: i,
            isDefault: i === 0,
            isActive: true,
            pricingMode: "PER_PERSON",
            currency: "USD",
            adultPrice: v.sicPriceUsd,
            startingPrice: v.startingPriceUsd,
            singleSupplement: v.singleRoomSupplementUsd,
            hotelCategory: v.sicLabel,
            hotelNames: v.hotels.map((h) => `${h.location}: ${h.hotel}`),
            transportType: v.entryExit,
            mealPlan: "All Pure Vegetarian Meals in Tibet",
            inclusions: v.inclusions,
            exclusions: v.exclusions,
            itineraryOverridesJson: v.itinerary.map((d) => ({
              dayNumber: d.day,
              title: d.title,
              description: d.summary,
              stayDestination: d.elevation || "",
              meals: "B, L, D (Pure Veg)",
            })) as any,
            notes: `${v.tourCode} | ${v.durationLabel} | ${v.routeSummary}`,
          },
        });
      }

      if (!existing || existing.itineraries.length === 0) {
        for (const d of baseVariant.itinerary) {
          await prisma.packageItineraryDay.create({
            data: {
              packageId: pkg.id,
              dayNumber: d.day,
              title: d.title,
              description: d.summary,
              mealsIncluded: "Pure Vegetarian (B, L, D)",
              destination: d.elevation || "Tibet",
              stayDestination: d.elevation || "Tibet",
              activities: d.highlights,
            },
          });
        }
      }
    } catch (err) {
      console.warn("[ensureKailashPackageInDb] Non-fatal sync notice:", err);
    } finally {
      syncPromise = null;
    }
  })();

  return syncPromise;
}
