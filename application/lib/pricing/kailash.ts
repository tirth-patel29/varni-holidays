import {
  KAILASH_VARIANTS,
  type KailashDepartureBatch,
  type KailashVariant,
  type KailashVariantSlug,
} from "@/lib/data/kailashCatalog";

export type KailashTierType = "SIC" | "EXCLUSIVE";

export interface KailashPriceInput {
  variantSlug?: string | null;
  departureCode?: string | null;
  tierType?: KailashTierType | string | null;
  adultsCount?: number | null;
  childrenCount?: number | null;
  infantsCount?: number | null;
  roomsCount?: number | null;
  singleRoomSupplement?: boolean | null;
  hotSpringSupplement?: boolean | null;
  nriForeignSupplement?: boolean | null;
}

export interface KailashBreakdownItem {
  label: string;
  quantityLabel: string;
  unitUsd: number | null;
  totalUsd: number | null;
  note?: string;
}

export interface KailashQuoteResult {
  variant: KailashVariant;
  departure: KailashDepartureBatch;
  tierType: KailashTierType;
  tierLabel: string;
  adultsCount: number;
  childrenCount: number;
  infantsCount: number;
  totalPassengers: number;
  roomsCount: number;
  singleRoomSupplement: boolean;
  hotSpringSupplement: boolean;
  nriForeignSupplement: boolean;
  unitPriceUsd: number;
  baseTotalUsd: number;
  singleRoomTotalUsd: number;
  hotSpringTotalUsd: number;
  nriForeignTotalUsd: number;
  supplementsTotalUsd: number;
  estimatedTotalUsd: number;
  bookingDepositUsd: number;
  bookingDepositInr: number;
  currency: "USD";
  pricingStatus: "EXACT_MATCH" | "CUSTOM_QUOTATION_REQUIRED";
  requiresManualConfirmation: boolean;
  confirmationReasons: string[];
  breakdown: KailashBreakdownItem[];
}

export function isKailashSlug(slug?: string | null): boolean {
  if (!slug) return false;
  const s = slug.toLowerCase();
  return s === "kailash-mansarovar-yatra-2027" || s.startsWith("kailash-via-");
}

export function resolveKailashVariant(slug?: string | null): KailashVariant {
  if (slug && slug in KAILASH_VARIANTS) {
    return KAILASH_VARIANTS[slug as KailashVariantSlug];
  }
  return KAILASH_VARIANTS["kailash-via-lhasa"];
}

export function calculateKailashQuotation(input: KailashPriceInput): KailashQuoteResult {
  const variant = resolveKailashVariant(input.variantSlug);
  const departure =
    variant.departures.find(
      (d) =>
        d.code.toLowerCase() === String(input.departureCode || "").trim().toLowerCase() ||
        d.startDateIso === String(input.departureCode || "").trim()
    ) || variant.departures[0];

  const adultsCount = Math.max(1, Math.min(40, Math.floor(Number(input.adultsCount) || 2)));
  const childrenCount = Math.max(0, Math.min(20, Math.floor(Number(input.childrenCount) || 0)));
  const infantsCount = Math.max(0, Math.min(10, Math.floor(Number(input.infantsCount) || 0)));
  const totalPassengers = adultsCount + childrenCount + infantsCount;
  const tierType: KailashTierType =
    String(input.tierType || "SIC").toUpperCase() === "EXCLUSIVE" ? "EXCLUSIVE" : "SIC";

  const singleRoomSupplement = Boolean(input.singleRoomSupplement);
  const hotSpringSupplement = Boolean(
    input.hotSpringSupplement && variant.hotSpringSupplementUsd !== null
  );
  const nriForeignSupplement = Boolean(
    input.nriForeignSupplement && variant.nriForeignSupplementUsd !== null
  );

  const defaultRooms = singleRoomSupplement
    ? adultsCount
    : Math.max(1, Math.ceil(adultsCount / 2));
  const roomsCount = Math.max(
    1,
    Math.min(40, Math.floor(Number(input.roomsCount) || defaultRooms))
  );

  const confirmationReasons: string[] = [];

  let unitPriceUsd = variant.sicPriceUsd;
  let tierLabel = variant.sicLabel;

  if (tierType === "EXCLUSIVE") {
    const sortedTiers = [...variant.exclusiveTiers].sort((a, b) => a.minPax - b.minPax);
    const minExclusive = sortedTiers[0];
    const matchedTier = sortedTiers.find(
      (t) => adultsCount >= t.minPax && (t.maxPax === null || adultsCount <= t.maxPax)
    );

    if (matchedTier) {
      unitPriceUsd = matchedTier.pricePerPersonUsd;
      tierLabel = matchedTier.label;
    } else {
      unitPriceUsd = minExclusive.pricePerPersonUsd;
      tierLabel = `${minExclusive.label} (Custom quote for ${adultsCount} pax)`;
      confirmationReasons.push(
        `Exclusive private group rates start from ${minExclusive.minPax} adults. Our specialist will confirm custom pricing for ${adultsCount} adult${adultsCount > 1 ? "s" : ""}.`
      );
    }
  }

  if (childrenCount > 0 || infantsCount > 0) {
    confirmationReasons.push(
      "Child and infant fares are not published in the 2027 Kailash NRI tariff and require manual specialist confirmation."
    );
  }

  const baseTotalUsd = unitPriceUsd * adultsCount;

  const singleRoomUnits = singleRoomSupplement ? roomsCount : 0;
  const singleRoomTotalUsd = singleRoomSupplement
    ? variant.singleRoomSupplementUsd * singleRoomUnits
    : 0;

  const hotSpringTotalUsd =
    hotSpringSupplement && variant.hotSpringSupplementUsd
      ? variant.hotSpringSupplementUsd * adultsCount
      : 0;

  const nriForeignTotalUsd =
    nriForeignSupplement && variant.nriForeignSupplementUsd
      ? variant.nriForeignSupplementUsd * adultsCount
      : 0;

  const supplementsTotalUsd =
    singleRoomTotalUsd + hotSpringTotalUsd + nriForeignTotalUsd;
  const estimatedTotalUsd = baseTotalUsd + supplementsTotalUsd;

  const breakdown: KailashBreakdownItem[] = [
    {
      label: `${variant.shortTitle} — ${tierLabel}`,
      quantityLabel: `${adultsCount} Adult${adultsCount > 1 ? "s" : ""} × $${unitPriceUsd.toLocaleString("en-US")}`,
      unitUsd: unitPriceUsd,
      totalUsd: baseTotalUsd,
    },
  ];

  if (childrenCount > 0) {
    breakdown.push({
      label: "Children",
      quantityLabel: `${childrenCount} Child${childrenCount > 1 ? "ren" : ""}`,
      unitUsd: null,
      totalUsd: null,
      note: "Confirmed quotation required",
    });
  }

  if (infantsCount > 0) {
    breakdown.push({
      label: "Infants",
      quantityLabel: `${infantsCount} Infant${infantsCount > 1 ? "s" : ""}`,
      unitUsd: null,
      totalUsd: null,
      note: "Confirmed quotation required",
    });
  }

  if (singleRoomSupplement) {
    breakdown.push({
      label: "Single Room Supplement",
      quantityLabel: `${singleRoomUnits} Room${singleRoomUnits > 1 ? "s" : ""} × $${variant.singleRoomSupplementUsd.toLocaleString("en-US")}`,
      unitUsd: variant.singleRoomSupplementUsd,
      totalUsd: singleRoomTotalUsd,
      note: "City & Darchen hotels only",
    });
  }

  if (hotSpringSupplement && variant.hotSpringSupplementUsd) {
    breakdown.push({
      label: "Mansarovar Hot Spring Resort Upgrade",
      quantityLabel: `${adultsCount} Adult${adultsCount > 1 ? "s" : ""} × $${variant.hotSpringSupplementUsd.toLocaleString("en-US")}`,
      unitUsd: variant.hotSpringSupplementUsd,
      totalUsd: hotSpringTotalUsd,
    });
  }

  if (nriForeignSupplement && variant.nriForeignSupplementUsd) {
    breakdown.push({
      label: "NRI / Foreign National Permit Supplement",
      quantityLabel: `${adultsCount} Adult${adultsCount > 1 ? "s" : ""} × $${variant.nriForeignSupplementUsd.toLocaleString("en-US")}`,
      unitUsd: variant.nriForeignSupplementUsd,
      totalUsd: nriForeignTotalUsd,
    });
  }

  const requiresManualConfirmation = confirmationReasons.length > 0;

  return {
    variant,
    departure,
    tierType,
    tierLabel,
    adultsCount,
    childrenCount,
    infantsCount,
    totalPassengers,
    roomsCount,
    singleRoomSupplement,
    hotSpringSupplement,
    nriForeignSupplement,
    unitPriceUsd,
    baseTotalUsd,
    singleRoomTotalUsd,
    hotSpringTotalUsd,
    nriForeignTotalUsd,
    supplementsTotalUsd,
    estimatedTotalUsd,
    bookingDepositUsd: variant.bookingDepositUsd * adultsCount,
    bookingDepositInr: variant.bookingDepositInr * adultsCount,
    currency: "USD",
    pricingStatus: requiresManualConfirmation
      ? "CUSTOM_QUOTATION_REQUIRED"
      : "EXACT_MATCH",
    requiresManualConfirmation,
    confirmationReasons,
    breakdown,
  };
}
