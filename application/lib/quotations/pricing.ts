/**
 * VARNI HOLIDAYS - Quotation Pricing Engine
 * Server-side calculation and validation of quotation pricing in INR.
 * 
 * STRICT FINANCIAL RULES:
 * 1. Preserves original catalogue prices; calculations apply only to current quotation.
 * 2. Does not assume all services have the same GST rate; supports configurable tax rates (5%, 18%, 0%, custom).
 * 3. Handles discounts as either fixed INR amount or percentage.
 * 4. Never trust client-side math; every calculation is validated and computed on the server.
 */

export interface AdditionalServiceItem {
  id?: string;
  title: string;
  serviceCategory?: string;
  quantity: number;
  unitPriceInr: number;
  supplierCostInr?: number;
}

export interface QuotationPricingInput {
  pricingBasis?: 'PER_PERSON' | 'TOTAL_GROUP';
  basePriceInr: number;
  adultsCount: number;
  childrenCount: number;
  childPricePerPaxInr?: number;
  infantsCount?: number;
  infantPricePerPaxInr?: number;
  roomsCount: number;
  transportChargesInr?: number;
  additionalServices?: AdditionalServiceItem[];
  extraChargesInr?: number;
  discountType: 'FIXED' | 'PERCENTAGE';
  discountValue: number;
  taxPercent: number; // e.g. 5 for 5% GST, 18 for 18% GST, 0 for exempt
}

export interface QuotationPricingResult {
  pricingBasis: 'PER_PERSON' | 'TOTAL_GROUP';
  basePriceInr: number;
  adultsCount: number;
  childrenCount: number;
  infantsCount: number;
  roomsCount: number;
  computedBaseTotalInr: number;
  transportChargesInr: number;
  additionalServicesTotalInr: number;
  extraChargesInr: number;
  grossSubtotalInr: number;
  discountType: 'FIXED' | 'PERCENTAGE';
  discountValue: number;
  discountAmountInr: number;
  taxableSubtotalInr: number;
  taxPercent: number;
  taxAmountInr: number;
  cgstAmountInr: number;
  sgstAmountInr: number;
  totalPayableAmountInr: number;
  lineItems: Array<{
    itemOrder: number;
    description: string;
    serviceCategory: string;
    quantity: number;
    unitPriceInr: number;
    supplierCostInr?: number;
    totalAmountInr: number;
  }>;
}

export function calculateQuotationPricing(input: QuotationPricingInput): QuotationPricingResult {
  const pricingBasis: 'PER_PERSON' | 'TOTAL_GROUP' =
    input.pricingBasis === 'PER_PERSON' ? 'PER_PERSON' : 'TOTAL_GROUP';
  const basePrice = Math.max(0, Number(input.basePriceInr) || 0);
  const adults = Math.max(1, Math.floor(Number(input.adultsCount) || 1));
  const children = Math.max(0, Math.floor(Number(input.childrenCount) || 0));
  const infants = Math.max(0, Math.floor(Number(input.infantsCount) || 0));
  const childUnit = Math.max(0, Number(input.childPricePerPaxInr) || 0);
  const infantUnit = Math.max(0, Number(input.infantPricePerPaxInr) || 0);
  const rooms = Math.max(1, Math.floor(Number(input.roomsCount) || 1));
  const transport = Math.max(0, Number(input.transportChargesInr) || 0);
  const extra = Math.max(0, Number(input.extraChargesInr) || 0);

  const rawServices = input.additionalServices || [];
  let additionalServicesTotal = 0;
  const lineItems: QuotationPricingResult['lineItems'] = [];

  // 1. Primary Line Item (Per-Person multiplied by pax OR Total Group flat)
  let computedBaseTotal = basePrice;
  if (pricingBasis === 'PER_PERSON') {
    const adultsTotal = Math.round(adults * basePrice * 100) / 100;
    const childrenTotal = Math.round(children * childUnit * 100) / 100;
    const infantsTotal = Math.round(infants * infantUnit * 100) / 100;
    computedBaseTotal = Math.round((adultsTotal + childrenTotal + infantsTotal) * 100) / 100;

    lineItems.push({
      itemOrder: 1,
      description: `Adult Package / Accommodation (${adults} Adult${adults > 1 ? 's' : ''} × ₹${basePrice.toLocaleString('en-IN')}, ${rooms} Room${rooms > 1 ? 's' : ''})`,
      serviceCategory: 'BASE_SERVICE',
      quantity: adults,
      unitPriceInr: basePrice,
      totalAmountInr: adultsTotal,
    });
    if (children > 0 && childrenTotal > 0) {
      lineItems.push({
        itemOrder: lineItems.length + 1,
        description: `Child Fare (${children} Child${children > 1 ? 'ren' : ''} × ₹${childUnit.toLocaleString('en-IN')})`,
        serviceCategory: 'BASE_SERVICE',
        quantity: children,
        unitPriceInr: childUnit,
        totalAmountInr: childrenTotal,
      });
    }
    if (infants > 0 && infantsTotal > 0) {
      lineItems.push({
        itemOrder: lineItems.length + 1,
        description: `Infant Fare (${infants} Infant${infants > 1 ? 's' : ''} × ₹${infantUnit.toLocaleString('en-IN')})`,
        serviceCategory: 'BASE_SERVICE',
        quantity: infants,
        unitPriceInr: infantUnit,
        totalAmountInr: infantsTotal,
      });
    }
  } else {
    lineItems.push({
      itemOrder: 1,
      description: `Base Accommodation & Tour Plan (${adults} Adult${adults > 1 ? 's' : ''}${children > 0 ? `, ${children} Children` : ''}${infants > 0 ? `, ${infants} Infants` : ''}, ${rooms} Room${rooms > 1 ? 's' : ''})`,
      serviceCategory: 'BASE_SERVICE',
      quantity: 1,
      unitPriceInr: basePrice,
      totalAmountInr: basePrice,
    });
  }

  // 2. Transport Line Item (if specified)
  if (transport > 0) {
    lineItems.push({
      itemOrder: lineItems.length + 1,
      description: 'Dedicated Private Transportation & Sightseeing Transfers',
      serviceCategory: 'TRANSPORT',
      quantity: 1,
      unitPriceInr: transport,
      totalAmountInr: transport,
    });
  }

  // 3. Additional Services
  rawServices.forEach((s, idx) => {
    const qty = Math.max(1, Number(s.quantity) || 1);
    const unitPrice = Math.max(0, Number(s.unitPriceInr) || 0);
    const itemTotal = Math.round(qty * unitPrice * 100) / 100;
    additionalServicesTotal += itemTotal;

    lineItems.push({
      itemOrder: lineItems.length + 1,
      description: s.title || `Additional Service #${idx + 1}`,
      serviceCategory: s.serviceCategory || 'SUPPLEMENT',
      quantity: qty,
      unitPriceInr: unitPrice,
      supplierCostInr: s.supplierCostInr,
      totalAmountInr: itemTotal,
    });
  });

  // 4. Extra Charges (Peak Season / Permits / Gala Dinner)
  if (extra > 0) {
    lineItems.push({
      itemOrder: lineItems.length + 1,
      description: 'Peak Season / Destination Environmental & Permit Surcharges',
      serviceCategory: 'SURCHARGE',
      quantity: 1,
      unitPriceInr: extra,
      totalAmountInr: extra,
    });
  }

  // Gross Subtotal
  const grossSubtotal = Math.round((computedBaseTotal + transport + additionalServicesTotal + extra) * 100) / 100;

  // Discount Calculation
  let discountAmount = 0;
  const rawDiscountVal = Math.max(0, Number(input.discountValue) || 0);
  if (input.discountType === 'PERCENTAGE') {
    const pct = Math.min(100, rawDiscountVal);
    discountAmount = Math.round((grossSubtotal * (pct / 100)) * 100) / 100;
  } else {
    discountAmount = Math.min(grossSubtotal, Math.round(rawDiscountVal * 100) / 100);
  }

  // Taxable Subtotal
  const taxableSubtotal = Math.max(0, Math.round((grossSubtotal - discountAmount) * 100) / 100);

  // Tax Calculation (GST)
  const taxRate = Math.max(0, Math.min(100, Number(input.taxPercent) || 0));
  const taxAmount = Math.round((taxableSubtotal * (taxRate / 100)) * 100) / 100;
  const cgstAmount = Math.round((taxAmount / 2) * 100) / 100;
  const sgstAmount = Math.round((taxAmount - cgstAmount) * 100) / 100;

  // Final Payable
  const totalPayable = Math.round((taxableSubtotal + taxAmount) * 100) / 100;

  return {
    pricingBasis,
    basePriceInr: basePrice,
    adultsCount: adults,
    childrenCount: children,
    infantsCount: infants,
    roomsCount: rooms,
    computedBaseTotalInr: computedBaseTotal,
    transportChargesInr: transport,
    additionalServicesTotalInr: additionalServicesTotal,
    extraChargesInr: extra,
    grossSubtotalInr: grossSubtotal,
    discountType: input.discountType,
    discountValue: rawDiscountVal,
    discountAmountInr: discountAmount,
    taxableSubtotalInr: taxableSubtotal,
    taxPercent: taxRate,
    taxAmountInr: taxAmount,
    cgstAmountInr: cgstAmount,
    sgstAmountInr: sgstAmount,
    totalPayableAmountInr: totalPayable,
    lineItems,
  };
}

export interface FlightOptionPricingInput {
  pricingBasis?: 'PER_PASSENGER' | 'TOTAL_GROUP';
  baseFarePerPax?: number;
  adultFarePerPax?: number;
  childFarePerPax?: number;
  infantFarePerPax?: number;
  adultsCount: number;
  childrenCount: number;
  infantsCount: number;
  taxesAndFees: number;
  additionalCharges: number;
  discountType: 'FIXED' | 'PERCENTAGE';
  discountValue: number;
  fareRemarks?: string;
}

export interface FlightOptionPricingResult {
  pricingBasis: 'PER_PASSENGER' | 'TOTAL_GROUP';
  baseFarePerPax: number;
  adultFarePerPax: number;
  childFarePerPax: number;
  infantFarePerPax: number;
  adultFareTotal: number;
  childFareTotal: number;
  infantFareTotal: number;
  passengerFareSubtotalInr: number;
  adultsCount: number;
  childrenCount: number;
  infantsCount: number;
  totalPaxCount: number;
  baseFareTotal: number;
  taxesAndFees: number;
  additionalCharges: number;
  discountType: 'FIXED' | 'PERCENTAGE';
  discountValue: number;
  discountInr: number;
  subtotalInr: number;
  totalAmountInr: number;
  fareRemarks?: string;
}

/**
 * Pure server/client-safe flight fare calculator.
 * Calculates passenger-wise subtotal: (adults * adultFare) + (children * childFare) + (infants * infantFare),
 * adds taxes/fees & additional charges, and applies fixed or percentage discount without going below 0.
 */
export function calculateFlightOptionPricing(input: FlightOptionPricingInput): FlightOptionPricingResult {
  const adultsCount = Math.max(1, Math.floor(Number(input.adultsCount) || 1));
  const childrenCount = Math.max(0, Math.floor(Number(input.childrenCount) || 0));
  const infantsCount = Math.max(0, Math.floor(Number(input.infantsCount) || 0));
  const totalPaxCount = Math.max(1, adultsCount + childrenCount + infantsCount);

  const hasPerPaxBreakdown =
    input.adultFarePerPax !== undefined ||
    input.childFarePerPax !== undefined ||
    input.infantFarePerPax !== undefined;

  const fallbackBase = Math.max(0, Number(input.baseFarePerPax) || 0);
  const adultFarePerPax = hasPerPaxBreakdown
    ? Math.max(0, Number(input.adultFarePerPax) || 0)
    : fallbackBase;
  const childFarePerPax =
    childrenCount > 0
      ? hasPerPaxBreakdown
        ? Math.max(0, Number(input.childFarePerPax) || 0)
        : fallbackBase
      : 0;
  const infantFarePerPax =
    infantsCount > 0
      ? hasPerPaxBreakdown
        ? Math.max(0, Number(input.infantFarePerPax) || 0)
        : fallbackBase
      : 0;

  const pricingBasis: 'PER_PASSENGER' | 'TOTAL_GROUP' =
    input.pricingBasis === 'TOTAL_GROUP' ? 'TOTAL_GROUP' : 'PER_PASSENGER';

  const adultFareTotal =
    pricingBasis === 'TOTAL_GROUP'
      ? Math.round(adultFarePerPax * 100) / 100
      : Math.round(adultsCount * adultFarePerPax * 100) / 100;
  const childFareTotal =
    pricingBasis === 'TOTAL_GROUP'
      ? Math.round((childrenCount > 0 ? childFarePerPax : 0) * 100) / 100
      : Math.round(childrenCount * childFarePerPax * 100) / 100;
  const infantFareTotal =
    pricingBasis === 'TOTAL_GROUP'
      ? Math.round((infantsCount > 0 ? infantFarePerPax : 0) * 100) / 100
      : Math.round(infantsCount * infantFarePerPax * 100) / 100;
  const passengerFareSubtotalInr = Math.round((adultFareTotal + childFareTotal + infantFareTotal) * 100) / 100;

  const taxesAndFees = Math.max(0, Number(input.taxesAndFees) || 0);
  const additionalCharges = Math.max(0, Number(input.additionalCharges) || 0);
  const grossBeforeDiscount = Math.round((passengerFareSubtotalInr + taxesAndFees + additionalCharges) * 100) / 100;

  const rawDiscountVal = Math.max(0, Number(input.discountValue) || 0);
  let discountInr = 0;
  if (input.discountType === 'PERCENTAGE') {
    const pct = Math.min(100, rawDiscountVal);
    discountInr = Math.round(grossBeforeDiscount * (pct / 100) * 100) / 100;
  } else {
    discountInr = Math.min(grossBeforeDiscount, Math.round(rawDiscountVal * 100) / 100);
  }

  const totalAmountInr = Math.max(0, Math.round((grossBeforeDiscount - discountInr) * 100) / 100);

  return {
    pricingBasis,
    baseFarePerPax: adultFarePerPax,
    adultFarePerPax,
    childFarePerPax,
    infantFarePerPax,
    adultFareTotal,
    childFareTotal,
    infantFareTotal,
    passengerFareSubtotalInr,
    adultsCount,
    childrenCount,
    infantsCount,
    totalPaxCount,
    baseFareTotal: passengerFareSubtotalInr,
    taxesAndFees,
    additionalCharges,
    discountType: input.discountType,
    discountValue: rawDiscountVal,
    discountInr,
    subtotalInr: passengerFareSubtotalInr,
    totalAmountInr,
    fareRemarks: input.fareRemarks,
  };
}

/**
 * Computes day difference between two YYYY-MM-DD dates for overnight flight indicators (+1 day, etc.).
 */
export function computeFlightDateDayDiff(departureDate?: string, arrivalDate?: string): number {
  if (!departureDate || !arrivalDate) return 0;
  const dep = new Date(`${departureDate}T00:00:00Z`);
  const arr = new Date(`${arrivalDate}T00:00:00Z`);
  if (Number.isNaN(dep.getTime()) || Number.isNaN(arr.getTime())) return 0;
  return Math.round((arr.getTime() - dep.getTime()) / (1000 * 60 * 60 * 24));
}

