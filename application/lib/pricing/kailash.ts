import {
  KAILASH_VARIANTS,
  type KailashDepartureBatch,
  type KailashVariant,
  type KailashVariantSlug,
} from "@/lib/data/kailashCatalog";
import {
  deriveBookingType,
  deriveCurrencyForCategory,
  normalizeCustomerCategory,
  type BookingType,
  type CustomerCategory,
  type PackageCurrency,
} from "@/lib/packages/classification";
import { convertUsdToInrTemporary } from "@/lib/pricing/exchange-rate-utils";

export type KailashTierType = "SIC" | "EXCLUSIVE";

export interface KailashPriceInput {
  variantSlug?: string | null;
  departureCode?: string | null;
  tierType?: KailashTierType | string | null;
  customerCategory?: CustomerCategory | string | null;
  approvedUsdToInrRate?: number | null;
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
  unitInr?: number | null;
  totalInr?: number | null;
  note?: string;
}

export interface KailashQuoteResult {
  variant: KailashVariant;
  departure: KailashDepartureBatch;
  customerCategory: CustomerCategory;
  bookingType: BookingType;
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
  priceAvailable: boolean;
  isTemporaryConversion: boolean;
  appliedExchangeRate: number | null;
  pricingVersion: string;
  unitPriceUsd: number;
  baseTotalUsd: number;
  singleRoomTotalUsd: number;
  hotSpringTotalUsd: number;
  nriForeignTotalUsd: number;
  supplementsTotalUsd: number;
  estimatedTotalUsd: number;
  unitPriceInr: number | null;
  estimatedTotalInr: number | null;
  bookingDepositUsd: number;
  bookingDepositInr: number;
  currency: PackageCurrency;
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

  const customerCategory: CustomerCategory =
    normalizeCustomerCategory(input.customerCategory) || "NRI";
  const currency = deriveCurrencyForCategory(customerCategory);

  const adultsCount = Math.max(1, Math.min(40, Math.floor(Number(input.adultsCount) || 2)));
  const childrenCount = Math.max(0, Math.min(20, Math.floor(Number(input.childrenCount) || 0)));
  const infantsCount = Math.max(0, Math.min(10, Math.floor(Number(input.infantsCount) || 0)));
  const totalPassengers = adultsCount + childrenCount + infantsCount;
  const bookingType: BookingType = deriveBookingType(adultsCount);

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

  const approvedRate =
    typeof input.approvedUsdToInrRate === "number" &&
    Number.isFinite(input.approvedUsdToInrRate) &&
    input.approvedUsdToInrRate > 0
      ? input.approvedUsdToInrRate
      : null;

  // For INDIAN_RESIDENT: convert using explicitly approved temporary exchange rate if configured;
  // otherwise keep priceAvailable = false (never invent a rate).
  if (customerCategory === "INDIAN_RESIDENT" && !approvedRate) {
    confirmationReasons.push(
      "Approved temporary USD-to-INR exchange rate is not configured. Submit your enquiry for a confirmed INR quotation."
    );
    return {
      variant,
      departure,
      customerCategory,
      bookingType,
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
      priceAvailable: false,
      isTemporaryConversion: false,
      appliedExchangeRate: null,
      pricingVersion: "TEMP_USD_TO_INR_V1",
      unitPriceUsd: 0,
      baseTotalUsd: 0,
      singleRoomTotalUsd: 0,
      hotSpringTotalUsd: 0,
      nriForeignTotalUsd: 0,
      supplementsTotalUsd: 0,
      estimatedTotalUsd: 0,
      unitPriceInr: null,
      estimatedTotalInr: null,
      bookingDepositUsd: variant.bookingDepositUsd * adultsCount,
      bookingDepositInr: variant.bookingDepositInr * adultsCount,
      currency,
      pricingStatus: "CUSTOM_QUOTATION_REQUIRED",
      requiresManualConfirmation: true,
      confirmationReasons,
      breakdown: [
        {
          label: `${variant.shortTitle} — Indian Resident (INR)`,
          quantityLabel: `${adultsCount} Adult${adultsCount > 1 ? "s" : ""} • ${bookingType}`,
          unitUsd: null,
          totalUsd: null,
          unitInr: null,
          totalInr: null,
          note: "Price on Request (INR)",
        },
      ],
    };
  }

  const isTemporaryConversion = customerCategory === "INDIAN_RESIDENT" && approvedRate !== null;
  const toInr = (usd: number) =>
    isTemporaryConversion ? convertUsdToInrTemporary(usd, approvedRate).inrAmount : null;

  if (isTemporaryConversion) {
    confirmationReasons.push(
      `Temporary INR estimate converted from USD tariff using approved rate ₹${approvedRate}/USD (subject to final Indian-resident rate sheet).`
    );
  }

  const unitPriceInr = toInr(unitPriceUsd);
  const baseTotalInr = toInr(baseTotalUsd);
  const singleRoomTotalInr = toInr(singleRoomTotalUsd);
  const hotSpringTotalInr = toInr(hotSpringTotalUsd);
  const nriForeignTotalInr = toInr(nriForeignTotalUsd);
  const estimatedTotalInr = toInr(estimatedTotalUsd);

  const breakdown: KailashBreakdownItem[] = [
    {
      label: `${variant.shortTitle} — ${tierLabel}`,
      quantityLabel: isTemporaryConversion
        ? `${adultsCount} Adult${adultsCount > 1 ? "s" : ""} × ₹${(unitPriceInr ?? 0).toLocaleString("en-IN")}`
        : `${adultsCount} Adult${adultsCount > 1 ? "s" : ""} × $${unitPriceUsd.toLocaleString("en-US")}`,
      unitUsd: unitPriceUsd,
      totalUsd: baseTotalUsd,
      unitInr: unitPriceInr,
      totalInr: baseTotalInr,
    },
  ];

  if (childrenCount > 0) {
    breakdown.push({
      label: "Children",
      quantityLabel: `${childrenCount} Child${childrenCount > 1 ? "ren" : ""}`,
      unitUsd: null,
      totalUsd: null,
      unitInr: null,
      totalInr: null,
      note: "Confirmed quotation required",
    });
  }

  if (infantsCount > 0) {
    breakdown.push({
      label: "Infants",
      quantityLabel: `${infantsCount} Infant${infantsCount > 1 ? "s" : ""}`,
      unitUsd: null,
      totalUsd: null,
      unitInr: null,
      totalInr: null,
      note: "Confirmed quotation required",
    });
  }

  if (singleRoomSupplement) {
    const unitSingleInr = toInr(variant.singleRoomSupplementUsd);
    breakdown.push({
      label: "Single Room Supplement",
      quantityLabel: isTemporaryConversion
        ? `${singleRoomUnits} Room${singleRoomUnits > 1 ? "s" : ""} × ₹${(unitSingleInr ?? 0).toLocaleString("en-IN")}`
        : `${singleRoomUnits} Room${singleRoomUnits > 1 ? "s" : ""} × $${variant.singleRoomSupplementUsd.toLocaleString("en-US")}`,
      unitUsd: variant.singleRoomSupplementUsd,
      totalUsd: singleRoomTotalUsd,
      unitInr: unitSingleInr,
      totalInr: singleRoomTotalInr,
      note: "City & Darchen hotels only",
    });
  }

  if (hotSpringSupplement && variant.hotSpringSupplementUsd) {
    const unitHotInr = toInr(variant.hotSpringSupplementUsd);
    breakdown.push({
      label: "Mansarovar Hot Spring Resort Upgrade",
      quantityLabel: isTemporaryConversion
        ? `${adultsCount} Adult${adultsCount > 1 ? "s" : ""} × ₹${(unitHotInr ?? 0).toLocaleString("en-IN")}`
        : `${adultsCount} Adult${adultsCount > 1 ? "s" : ""} × $${variant.hotSpringSupplementUsd.toLocaleString("en-US")}`,
      unitUsd: variant.hotSpringSupplementUsd,
      totalUsd: hotSpringTotalUsd,
      unitInr: unitHotInr,
      totalInr: hotSpringTotalInr,
    });
  }

  if (nriForeignSupplement && variant.nriForeignSupplementUsd) {
    const unitNriInr = toInr(variant.nriForeignSupplementUsd);
    breakdown.push({
      label: "NRI / Foreign National Permit Supplement",
      quantityLabel: isTemporaryConversion
        ? `${adultsCount} Adult${adultsCount > 1 ? "s" : ""} × ₹${(unitNriInr ?? 0).toLocaleString("en-IN")}`
        : `${adultsCount} Adult${adultsCount > 1 ? "s" : ""} × $${variant.nriForeignSupplementUsd.toLocaleString("en-US")}`,
      unitUsd: variant.nriForeignSupplementUsd,
      totalUsd: nriForeignTotalUsd,
      unitInr: unitNriInr,
      totalInr: nriForeignTotalInr,
    });
  }

  const requiresManualConfirmation = confirmationReasons.length > 0;

  return {
    variant,
    departure,
    customerCategory,
    bookingType,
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
    priceAvailable: true,
    isTemporaryConversion,
    appliedExchangeRate: isTemporaryConversion ? approvedRate : null,
    pricingVersion: isTemporaryConversion ? "TEMP_USD_TO_INR_V1" : "NRI_USD_2027_V1",
    unitPriceUsd,
    baseTotalUsd,
    singleRoomTotalUsd,
    hotSpringTotalUsd,
    nriForeignTotalUsd,
    supplementsTotalUsd,
    estimatedTotalUsd,
    unitPriceInr,
    estimatedTotalInr,
    bookingDepositUsd: variant.bookingDepositUsd * adultsCount,
    bookingDepositInr: variant.bookingDepositInr * adultsCount,
    currency,
    pricingStatus:
      childrenCount > 0 ||
      infantsCount > 0 ||
      (tierType === "EXCLUSIVE" && adultsCount < variant.exclusiveTiers[0].minPax)
        ? "CUSTOM_QUOTATION_REQUIRED"
        : "EXACT_MATCH",
    requiresManualConfirmation,
    confirmationReasons,
    breakdown,
  };
}
