import { NextRequest, NextResponse } from 'next/server';
import { crmRepo } from '@/lib/crm/store';
import prisma from '@/lib/prisma';
import type { FlightQuotationDetails } from '@/lib/crm/types';
import { generateQuotationPdf, QuotationPdfData } from '@/lib/quotations/pdf-generator';
import { getSessionUser, hasPermission } from '@/lib/auth/rbac';
import { verifyQuotationAccessToken } from '@/lib/quotations/access-token';
import { checkRateLimit } from '@/lib/auth/rate-limit';

export const dynamic = 'force-dynamic';

/**
 * GET /api/quotations/[id]/pdf
 * Generates and streams an official branded Varni Holidays Quotation PDF.
 * Requires either an authenticated staff session (quotations.view) OR a valid signed ?token=
 */
export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id: quotationId } = await context.params;
    const token = request.nextUrl.searchParams.get('token');
    const staff = await getSessionUser();

    if (!staff) {
      const ip =
        request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
        request.headers.get('x-real-ip') ||
        'unknown';
      const rl = await checkRateLimit(`api:quotation-pdf:${ip}`, 30, 60);
      if (!rl.allowed) {
        return NextResponse.json(
          { error: 'Too many requests' },
          { status: 429, headers: { 'Retry-After': String(rl.retryAfterSeconds) } }
        );
      }
      if (!token) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
      }
    } else if (
      staff.role !== 'OWNER' &&
      staff.role !== 'SUPER_ADMIN' &&
      !hasPermission(staff.permissions, 'quotations.view')
    ) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    // 1. Prefer Neon Postgres Prisma (reliable across Vercel serverless instances)
    const dbQuo = await prisma.quotation.findFirst({
      where: {
        OR: [{ id: quotationId }, { quotationReference: quotationId }],
        isDeleted: false,
      },
      include: {
        customer: true,
        createdByUser: true,
        attachments: {
          select: { fileName: true },
          orderBy: { createdAt: 'asc' },
        },
        lineItems: { orderBy: { itemOrder: 'asc' } },
      },
    });

    let pdfData: QuotationPdfData | null = null;

    if (dbQuo) {
      const snap = (dbQuo.pricingSnapshotJson || {}) as any;
      const flightDetails = (dbQuo.flightDetailsJson || undefined) as FlightQuotationDetails | undefined;

      pdfData = {
        quotationNumber: dbQuo.quotationReference,
        quotationType: (dbQuo.quotationType || 'PACKAGE') as any,
        version: dbQuo.version || 1,
        revisionNumber: dbQuo.revisionNumber || 0,
        title: dbQuo.title || snap?.title || 'Travel Quotation',
        createdAt: dbQuo.createdAt.toISOString(),
        validUntil: dbQuo.validUntil.toISOString(),
        createdByName: dbQuo.createdByUser?.fullName || 'Varni Holidays Specialist',
        customer: {
          fullName: dbQuo.customer?.fullName || 'Valued Guest',
          email: dbQuo.customer?.email || null,
          phoneNumber: dbQuo.customer?.phoneNumber || 'N/A',
          city: dbQuo.customer?.city || null,
        },
        destination: dbQuo.destination,
        durationNights: dbQuo.durationNights,
        durationDays: dbQuo.durationDays,
        travelStartDate: dbQuo.travelStartDate?.toISOString() || null,
        travelEndDate: dbQuo.travelEndDate?.toISOString() || null,
        adultsCount: flightDetails?.adultsCount || dbQuo.adultsCount || 2,
        childrenCount: flightDetails?.childrenCount ?? dbQuo.childrenCount ?? 0,
        infantsCount: flightDetails?.infantsCount ?? snap?.infantsCount ?? 0,
        roomsCount: dbQuo.roomsCount || 1,
        currency: flightDetails?.currency || 'INR',
        hotelCategory: dbQuo.hotelCategory,
        mealPlan: dbQuo.mealPlan,
        transportType: dbQuo.transportType,
        itineraryDays: (dbQuo.itineraryJson as any) || [],
        hotelDetails: (dbQuo.hotelDetailsJson as any) || undefined,
        flightDetails,
        attachmentFilenames: dbQuo.attachments.map((a) => a.fileName),
        inclusions: (dbQuo.inclusions as string[]) || [],
        exclusions: (dbQuo.exclusions as string[]) || [],
        basePriceInr: Number(snap?.computedBaseTotalInr || dbQuo.basePriceAmountInr || 0),
        unitAdultPriceInr: Number(dbQuo.basePriceAmountInr || 0),
        pricingBasis: snap?.pricingBasis,
        childPricePerPaxInr: snap?.childPricePerPaxInr,
        infantPricePerPaxInr: snap?.infantPricePerPaxInr,
        additionalServices: Array.isArray(snap?.additionalServices) ? snap.additionalServices : undefined,
        transportChargesInr: Number(dbQuo.transportAmountInr || 0),
        additionalServicesTotalInr: Number(snap?.additionalServicesTotalInr || 0),
        extraChargesInr: Number(dbQuo.extraChargesAmountInr || 0),
        grossSubtotalInr: Number(snap?.grossSubtotalInr || dbQuo.subtotalAmountInr || 0),
        discountType: (dbQuo.discountType as 'FIXED' | 'PERCENTAGE') || 'FIXED',
        discountValue: Number(dbQuo.discountValue || 0),
        discountAmountInr: Number(dbQuo.discountAmountInr || 0),
        taxableSubtotalInr: Number(dbQuo.subtotalAmountInr || 0),
        taxPercent: Number(dbQuo.taxPercent || 0),
        taxAmountInr: Number(dbQuo.taxAmountInr || 0),
        totalPayableAmountInr: Number(dbQuo.totalAmountInr || 0),
        lineItems:
          dbQuo.lineItems.length > 0
            ? dbQuo.lineItems.map((li) => ({
                itemOrder: li.itemOrder,
                description: li.title || li.description || 'Travel Service',
                serviceCategory: li.serviceType,
                quantity: li.quantity,
                unitPriceInr: Number(li.unitPriceInr),
                totalAmountInr: Number(li.totalPriceInr),
              }))
            : snap?.lineItems || [],
        termsAndConditions: dbQuo.termsAndConditions || '',
        customerNotes: dbQuo.customerNotes || undefined,
      };
    } else {
      // 2. Fallback to crmRepo
      const quotation = crmRepo.getQuotationById(quotationId);
      if (!quotation) {
        return NextResponse.json({ error: 'Quotation not found' }, { status: 404 });
      }
      const customer = crmRepo.getCustomerById(quotation.customerId);
      const grossSubtotal =
        (quotation.basePriceInr || 0) +
        (quotation.transportChargesInr || 0) +
        (quotation.additionalServicesInr || 0) +
        (quotation.extraChargesInr || 0);

      pdfData = {
        quotationNumber: quotation.quotationNumber,
        quotationType: (quotation.quotationType || 'PACKAGE') as any,
        version: quotation.version || 1,
        revisionNumber: quotation.revisionNumber || 0,
        title: quotation.title,
        createdAt: quotation.createdAt,
        validUntil: quotation.validUntil,
        createdByName: quotation.createdByName,
        customer: {
          fullName: customer?.fullName || quotation.customerName || 'Valued Guest',
          email: customer?.email || quotation.customerEmail,
          phoneNumber: customer?.phoneNumber || quotation.customerPhone || 'N/A',
          city: customer?.city || null,
        },
        destination: quotation.destination,
        durationNights: quotation.durationNights,
        durationDays: quotation.durationDays,
        travelStartDate: quotation.travelStartDate,
        travelEndDate: quotation.travelEndDate,
        adultsCount: quotation.adultsCount || 2,
        childrenCount: quotation.childrenCount || 0,
        infantsCount: quotation.infantsCount || 0,
        roomsCount: quotation.roomsCount || 1,
        currency: quotation.currency || 'INR',
        hotelCategory: quotation.hotelCategory,
        mealPlan: quotation.mealPlan,
        transportType: quotation.transportType,
        itineraryDays: quotation.itineraryDays || [],
        hotelDetails: quotation.hotelDetails,
        flightDetails: quotation.flightDetails,
        inclusions: quotation.inclusions || [],
        exclusions: quotation.exclusions || [],
        basePriceInr: quotation.basePriceInr || 0,
        transportChargesInr: quotation.transportChargesInr || 0,
        additionalServicesTotalInr: quotation.additionalServicesInr || 0,
        extraChargesInr: quotation.extraChargesInr || 0,
        grossSubtotalInr: grossSubtotal > 0 ? grossSubtotal : quotation.subtotalInr,
        discountType: quotation.discountType || 'FIXED',
        discountValue: quotation.discountValue || 0,
        discountAmountInr: quotation.discountInr || 0,
        taxableSubtotalInr: quotation.subtotalInr,
        taxPercent: quotation.taxPercent !== undefined ? quotation.taxPercent : 5,
        taxAmountInr: quotation.taxesInr || 0,
        totalPayableAmountInr: quotation.totalAmountInr,
        lineItems: quotation.lineItems || [],
        termsAndConditions: quotation.terms,
        customerNotes: quotation.customerNotes,
      };
    }

    if (!pdfData) {
      return NextResponse.json({ error: 'Quotation not found' }, { status: 404 });
    }

    if (!staff) {
      const targetId = dbQuo?.id || quotationId;
      if (!verifyQuotationAccessToken(targetId, token)) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
      }
    }

    const pdfBuffer = generateQuotationPdf(pdfData);
    const forceDownload = request.nextUrl.searchParams.get('download') === '1';
    const disposition = forceDownload ? 'attachment' : 'inline';
    const fileName = `${pdfData.quotationNumber}-Varni-Holidays.pdf`;

    return new NextResponse(new Uint8Array(pdfBuffer), {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `${disposition}; filename="${fileName}"`,
        'Content-Length': String(pdfBuffer.length),
        'Cache-Control': 'no-store, max-age=0',
      },
    });
  } catch (error: any) {
    console.error('[QuotationPDFRoute] Failed to generate quotation PDF:', error);
    return NextResponse.json(
      { error: 'Failed to generate Quotation PDF', details: error?.message },
      { status: 500 }
    );
  }
}
