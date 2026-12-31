export type CustomerCategory = "INDIAN_RESIDENT" | "NRI";
export type BookingType = "PERSONAL" | "GROUP";
export type PackageCurrency = "INR" | "USD";

export function normalizeCustomerCategory(
  value?: string | null
): CustomerCategory | null {
  if (!value) return null;
  const upper = value.trim().toUpperCase();
  if (upper === "INDIAN_RESIDENT" || upper === "INDIAN") return "INDIAN_RESIDENT";
  if (upper === "NRI") return "NRI";
  return null;
}

export function deriveCurrencyForCategory(
  category: CustomerCategory
): PackageCurrency {
  return category === "NRI" ? "USD" : "INR";
}

export function deriveBookingType(adultsCount?: number | null): BookingType {
  const adults = Math.max(1, Math.floor(Number(adultsCount) || 1));
  return adults >= 11 ? "GROUP" : "PERSONAL";
}

export function formatCustomerCategoryLabel(
  category?: string | null
): string {
  const norm = normalizeCustomerCategory(category);
  if (norm === "NRI") return "NRI";
  if (norm === "INDIAN_RESIDENT") return "Indian Resident";
  return "Unclassified";
}

export function formatBookingTypeLabel(bookingType?: string | null): string {
  const upper = (bookingType || "").trim().toUpperCase();
  if (upper === "GROUP") return "Group";
  if (upper === "PERSONAL") return "Personal";
  return "Personal";
}

export function formatClassificationBadge(params: {
  destinationLabel: string;
  bookingType?: string | null;
  customerCategory?: string | null;
  currency?: string | null;
}): string {
  const parts = [
    params.destinationLabel,
    formatBookingTypeLabel(params.bookingType),
    formatCustomerCategoryLabel(params.customerCategory),
    (params.currency || "INR").toUpperCase(),
  ];
  return parts.join(" — ");
}
