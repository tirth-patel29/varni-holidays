import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { calculateKailashQuotation } from "@/lib/pricing/kailash";

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const sessionKey = searchParams.get("sessionKey")?.trim();
    if (!sessionKey) {
      return NextResponse.json({ success: false, error: "sessionKey is required" }, { status: 400 });
    }

    const session = await prisma.kailashJourneySession.findUnique({
      where: { sessionKey },
      include: {
        events: {
          orderBy: { createdAt: "asc" },
          take: 100,
        },
      },
    });

    return NextResponse.json({ success: true, session });
  } catch (err: any) {
    console.error("Kailash journey GET error:", err);
    return NextResponse.json({ success: false, error: "Failed to load journey session" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const sessionKey = typeof body?.sessionKey === "string" ? body.sessionKey.trim().slice(0, 120) : "";
    if (!sessionKey || sessionKey.length < 8) {
      return NextResponse.json({ success: false, error: "Valid sessionKey required" }, { status: 400 });
    }

    const selection = body?.selection || {};
    const quote = calculateKailashQuotation({
      variantSlug: selection.variantSlug,
      departureCode: selection.departureCode,
      tierType: selection.tierType,
      adultsCount: selection.adultsCount,
      childrenCount: selection.childrenCount,
      infantsCount: selection.infantsCount,
      roomsCount: selection.roomsCount,
      singleRoomSupplement: selection.singleRoomSupplement,
      hotSpringSupplement: selection.hotSpringSupplement,
      nriForeignSupplement: selection.nriForeignSupplement,
    });

    const snapshotPayload = {
      categoryId: quote.variant.categoryId,
      variantSlug: quote.variant.slug,
      variantTitle: quote.variant.title,
      tourCode: quote.variant.tourCode,
      durationLabel: quote.variant.durationLabel,
      departureCode: quote.departure.code,
      departureDateIso: quote.departure.startDateIso,
      departureDateDisplay: quote.departure.startDateDisplay,
      endDateDisplay: quote.departure.endDateDisplay,
      tierType: quote.tierType,
      tierLabel: quote.tierLabel,
      adultsCount: quote.adultsCount,
      childrenCount: quote.childrenCount,
      infantsCount: quote.infantsCount,
      roomsCount: quote.roomsCount,
      singleRoomSupplement: quote.singleRoomSupplement,
      hotSpringSupplement: quote.hotSpringSupplement,
      nriForeignSupplement: quote.nriForeignSupplement,
      unitPriceUsd: quote.unitPriceUsd,
      estimatedTotalUsd: quote.estimatedTotalUsd,
      pricingStatus: quote.pricingStatus,
      breakdown: quote.breakdown,
      updatedAt: new Date().toISOString(),
    };

    const eventType = typeof body?.eventType === "string" ? body.eventType.slice(0, 80) : "CONFIG_UPDATED";
    const eventLabel = typeof body?.label === "string" ? body.label.slice(0, 240) : null;

    const session = await prisma.kailashJourneySession.upsert({
      where: { sessionKey },
      create: {
        sessionKey,
        selectedCategory: quote.variant.categoryId,
        selectedVariantSlug: quote.variant.slug,
        selectedDepartureCode: quote.departure.code,
        selectedTierType: quote.tierType,
        adultsCount: quote.adultsCount,
        childrenCount: quote.childrenCount,
        infantsCount: quote.infantsCount,
        roomsCount: quote.roomsCount,
        singleRoomSupplement: quote.singleRoomSupplement,
        hotSpringSupplement: quote.hotSpringSupplement,
        nriForeignSupplement: quote.nriForeignSupplement,
        snapshotJson: snapshotPayload as any,
        status: eventType === "ENQUIRY_SUBMITTED" ? "SUBMITTED" : "CONFIGURING",
      },
      update: {
        selectedCategory: quote.variant.categoryId,
        selectedVariantSlug: quote.variant.slug,
        selectedDepartureCode: quote.departure.code,
        selectedTierType: quote.tierType,
        adultsCount: quote.adultsCount,
        childrenCount: quote.childrenCount,
        infantsCount: quote.infantsCount,
        roomsCount: quote.roomsCount,
        singleRoomSupplement: quote.singleRoomSupplement,
        hotSpringSupplement: quote.hotSpringSupplement,
        nriForeignSupplement: quote.nriForeignSupplement,
        snapshotJson: snapshotPayload as any,
        status: eventType === "ENQUIRY_SUBMITTED" ? "SUBMITTED" : "CONFIGURING",
      },
    });

    await prisma.kailashJourneyEvent.create({
      data: {
        sessionId: session.id,
        eventType,
        label: eventLabel,
        payloadJson: body?.payload && typeof body.payload === "object" ? body.payload : snapshotPayload,
      },
    });

    return NextResponse.json({ success: true, sessionId: session.id });
  } catch (err: any) {
    console.error("Kailash journey POST error:", err);
    return NextResponse.json({ success: false, error: "Failed to record journey event" }, { status: 500 });
  }
}
