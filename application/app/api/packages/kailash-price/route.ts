import { NextResponse } from "next/server";
import { calculateKailashQuotation } from "@/lib/pricing/kailash";
import { getApprovedTemporaryUsdToInrRate } from "@/lib/pricing/exchange-rate";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const rateConfig = await getApprovedTemporaryUsdToInrRate();
    const quote = calculateKailashQuotation({
      variantSlug: body?.variantSlug,
      departureCode: body?.departureCode,
      tierType: body?.tierType,
      customerCategory: body?.customerCategory,
      approvedUsdToInrRate: rateConfig.rate,
      adultsCount: body?.adultsCount,
      childrenCount: body?.childrenCount,
      infantsCount: body?.infantsCount,
      roomsCount: body?.roomsCount,
      singleRoomSupplement: body?.singleRoomSupplement,
      hotSpringSupplement: body?.hotSpringSupplement,
      nriForeignSupplement: body?.nriForeignSupplement,
    });

    return NextResponse.json({
      success: true,
      quote: {
        variantSlug: quote.variant.slug,
        variantTitle: quote.variant.title,
        tourCode: quote.variant.tourCode,
        departureCode: quote.departure.code,
        departureDateDisplay: quote.departure.startDateDisplay,
        endDateDisplay: quote.departure.endDateDisplay,
        customerCategory: quote.customerCategory,
        bookingType: quote.bookingType,
        priceAvailable: quote.priceAvailable,
        tierType: quote.tierType,
        tierLabel: quote.tierLabel,
        adultsCount: quote.adultsCount,
        childrenCount: quote.childrenCount,
        infantsCount: quote.infantsCount,
        totalPassengers: quote.totalPassengers,
        roomsCount: quote.roomsCount,
        singleRoomSupplement: quote.singleRoomSupplement,
        hotSpringSupplement: quote.hotSpringSupplement,
        nriForeignSupplement: quote.nriForeignSupplement,
        unitPriceUsd: quote.unitPriceUsd,
        baseTotalUsd: quote.baseTotalUsd,
        supplementsTotalUsd: quote.supplementsTotalUsd,
        estimatedTotalUsd: quote.estimatedTotalUsd,
        unitPriceInr: quote.unitPriceInr,
        estimatedTotalInr: quote.estimatedTotalInr,
        isTemporaryConversion: quote.isTemporaryConversion,
        appliedExchangeRate: quote.appliedExchangeRate,
        pricingVersion: quote.pricingVersion,
        bookingDepositUsd: quote.bookingDepositUsd,
        bookingDepositInr: quote.bookingDepositInr,
        currency: quote.currency,
        pricingStatus: quote.pricingStatus,
        requiresManualConfirmation: quote.requiresManualConfirmation,
        confirmationReasons: quote.confirmationReasons,
        breakdown: quote.breakdown,
      },
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to calculate Kailash pricing" },
      { status: 400 }
    );
  }
}
