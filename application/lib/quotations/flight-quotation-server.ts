/**
 * VARNI HOLIDAYS — Server Helpers for Flight & Multi-Type Quotations
 * Ensures Neon PostgreSQL persistence across serverless cold starts,
 * server-side flight fare recalculation, and unified CRM search.
 */

import prisma from '@/lib/prisma';
import { computeCanonicalFlightRoute } from '@/lib/flights/route-formatter';
import { crmRepo } from '@/lib/crm/store';
import type {
  FlightQuotationDetails,
  FlightQuotationOption,
  QuotationAttachmentMeta,
  QuotationEmailLogRecord,
  QuotationRecord,
  QuotationSnapshotRecord,
} from '@/lib/crm/types';
import { calculateFlightOptionPricing } from '@/lib/quotations/pricing';
import { createQuotationAccessToken } from '@/lib/quotations/access-token';

/**
 * Generates a guaranteed-unique quotationReference by reading the highest
 * existing sequence number for the current YYYYMM directly from Neon PostgreSQL.
 */
export async function generateUniqueQuotationReference(
  prefix = 'VH-QUO',
  offset = 0
): Promise<string> {
  const yearMonth = new Date().toISOString().slice(0, 7).replace('-', '');
  const basePrefix = `${prefix}-${yearMonth}-`;
  const existing = await prisma.quotation.findMany({
    where: { quotationReference: { startsWith: basePrefix } },
    select: { quotationReference: true },
  });

  let maxSeq = 0;
  for (const row of existing) {
    const tail = row.quotationReference.slice(basePrefix.length).split('-')[0];
    const num = parseInt(tail, 10);
    if (!Number.isNaN(num) && num > maxSeq) {
      maxSeq = num;
    }
  }
  const nextSeq = (maxSeq + 1 + offset).toString().padStart(4, '0');
  return `${basePrefix}${nextSeq}`;
}

export function normalizeFlightQuotationDetails(
  raw: FlightQuotationDetails
): {
  flightDetails: FlightQuotationDetails;
  primaryTotalAmountInr: number;
  primarySubtotalInr: number;
  primaryDiscountInr: number;
  primaryTaxesInr: number;
  routeSummary: string;
} {
  const adultsCount = Math.max(1, Math.floor(Number(raw.adultsCount) || 1));
  const childrenCount = Math.max(0, Math.floor(Number(raw.childrenCount) || 0));
  const infantsCount = Math.max(0, Math.floor(Number(raw.infantsCount) || 0));
  const currency = (raw.currency || 'INR').trim().toUpperCase() || 'INR';

  const normalizedOptions: FlightQuotationOption[] = (raw.options || []).map((opt, idx) => {
    const calc = calculateFlightOptionPricing({
      pricingBasis: opt.pricing?.pricingBasis === 'TOTAL_GROUP' ? 'TOTAL_GROUP' : 'PER_PASSENGER',
      baseFarePerPax: opt.pricing?.baseFarePerPax || 0,
      adultFarePerPax: opt.pricing?.adultFarePerPax,
      childFarePerPax: opt.pricing?.childFarePerPax,
      infantFarePerPax: opt.pricing?.infantFarePerPax,
      adultsCount,
      childrenCount,
      infantsCount,
      taxesAndFees: opt.pricing?.taxesAndFees || 0,
      additionalCharges: opt.pricing?.additionalCharges || 0,
      discountType: opt.pricing?.discountType === 'PERCENTAGE' ? 'PERCENTAGE' : 'FIXED',
      discountValue: opt.pricing?.discountValue || 0,
      fareRemarks: opt.pricing?.fareRemarks,
    });

    const segments = (opt.segments || []).map((seg, sIdx) => {
      const originStr = (seg.origin || '').trim();
      const destStr = (seg.destination || '').trim();
      const originIata = (seg.originIata || originStr.match(/\b([A-Z]{3})\b/)?.[1] || '').toUpperCase();
      const destIata = (seg.destinationIata || destStr.match(/\b([A-Z]{3})\b/)?.[1] || '').toUpperCase();
      if (originIata && destIata && originIata === destIata) {
        throw new Error(`Option "${opt.optionLabel || idx + 1}" Segment #${sIdx + 1}: Origin and destination airports cannot be the same (${originIata}).`);
      }

      return {
        id: seg.id || `seg-${idx + 1}-${sIdx + 1}`,
        segmentOrder: sIdx + 1,
        legType: seg.legType || 'ONWARD',
        legIndex: seg.legIndex,
        airlineName: (seg.airlineName || '').trim(),
        airlineCode: (seg.airlineCode || '').trim().toUpperCase(),
        operatingAirline: (seg.operatingAirline || '').trim(),
        flightNumber: (seg.flightNumber || '').trim().toUpperCase(),
        origin: originStr,
        originIata: originIata || undefined,
        originCity: (seg.originCity || '').trim() || undefined,
        originTerminal: (seg.originTerminal || '').trim() || undefined,
        destination: destStr,
        destinationIata: destIata || undefined,
        destinationCity: (seg.destinationCity || '').trim() || undefined,
        destinationTerminal: (seg.destinationTerminal || '').trim() || undefined,
        departureDate: seg.departureDate || '',
        departureTime: seg.departureTime || '',
        arrivalDate: seg.arrivalDate || seg.departureDate || '',
        arrivalTime: seg.arrivalTime || '',
        cabinClass: seg.cabinClass || 'ECONOMY',
        checkInBaggage: (seg.checkInBaggage || '').trim(),
        cabinBaggage: (seg.cabinBaggage || '7 kg').trim() || '7 kg',
        duration: (seg.duration || '').trim() || undefined,
        stops: Math.max(0, Math.floor(Number(seg.stops) || 0)),
        layoverAirport: (seg.layoverAirport || '').trim() || undefined,
        layoverDuration: (seg.layoverDuration || '').trim() || undefined,
        technicalStops: (seg.technicalStops || '').trim() || undefined,
        transitInfo: seg.transitInfo?.trim() || '',
        remarks: seg.remarks?.trim() || '',
      };
    });

    const airlines = Array.from(new Set(segments.map((s) => s.airlineName).filter(Boolean)));
    const maxStops = segments.reduce((m, s) => Math.max(m, s.stops), 0);
    const defaultSummary =
      airlines.length > 0
        ? `${airlines.join(' / ')} • ${maxStops === 0 ? 'Non-stop' : `${maxStops} Stop(s)`}`
        : opt.airlineSummary || '';

    return {
      id: opt.id || `opt-${idx + 1}`,
      optionLabel: (opt.optionLabel || `Option ${idx + 1}`).trim(),
      tripType: opt.tripType || raw.tripType,
      isRecommended: Boolean(opt.isRecommended || raw.recommendedOptionId === opt.id),
      isSelectedByCustomer: Boolean(opt.isSelectedByCustomer || raw.selectedOptionId === opt.id),
      airlineSummary: opt.airlineSummary?.trim() || defaultSummary,
      fareType: opt.fareType?.trim() || undefined,
      refundability: opt.refundability?.trim() || undefined,
      fareBasis: opt.fareBasis?.trim() || undefined,
      fareValidity: opt.fareValidity?.trim() || undefined,
      onwardDuration: opt.onwardDuration?.trim() || undefined,
      returnDuration: opt.returnDuration?.trim() || undefined,
      internalRemarks: opt.internalRemarks?.trim() || undefined,
      customerRemarks: opt.customerRemarks?.trim() || undefined,
      generalPolicies: opt.generalPolicies?.trim() || undefined,
      cancellationReschedulingDetails: opt.cancellationReschedulingDetails?.trim() || undefined,
      internalStaffNotes: opt.internalStaffNotes?.trim() || undefined,
      ocrSourceFileName: opt.ocrSourceFileName?.trim() || undefined,
      ocrUncertainFields: Array.isArray(opt.ocrUncertainFields) ? opt.ocrUncertainFields : undefined,
      segments,
      pricing: {
        pricingBasis: calc.pricingBasis,
        baseFarePerPax: calc.baseFarePerPax,
        adultFarePerPax: calc.adultFarePerPax,
        childFarePerPax: calc.childFarePerPax,
        infantFarePerPax: calc.infantFarePerPax,
        adultFareTotal: calc.adultFareTotal,
        childFareTotal: calc.childFareTotal,
        infantFareTotal: calc.infantFareTotal,
        passengerFareSubtotalInr: calc.passengerFareSubtotalInr,
        adultsCount: calc.adultsCount,
        childrenCount: calc.childrenCount,
        infantsCount: calc.infantsCount,
        taxesAndFees: calc.taxesAndFees,
        additionalCharges: calc.additionalCharges,
        discountType: calc.discountType,
        discountValue: calc.discountValue,
        discountInr: calc.discountInr,
        subtotalInr: calc.subtotalInr,
        totalAmountInr: calc.totalAmountInr,
        fareRemarks: calc.fareRemarks,
      },
    };
  });

  const recOpt =
    normalizedOptions.find((o) => o.isRecommended || o.id === raw.recommendedOptionId) ||
    normalizedOptions[0];

  const canonical = recOpt?.segments?.length
    ? computeCanonicalFlightRoute({
        segments: recOpt.segments,
        tripType: recOpt.tripType || raw.tripType,
      })
    : null;
  const routeSummary = canonical ? canonical.headlineRoute : 'Flight Itinerary';

  const selectedOptionId =
    normalizedOptions.find((o) => o.isSelectedByCustomer)?.id || raw.selectedOptionId || null;

  return {
    flightDetails: {
      tripType: raw.tripType || 'ONE_WAY',
      adultsCount,
      childrenCount,
      infantsCount,
      currency,
      quotationDate: raw.quotationDate || new Date().toISOString().split('T')[0],
      recommendedOptionId: recOpt?.id || null,
      selectedOptionId,
      fareRemarks: raw.fareRemarks?.trim() || '',
      cancellationReissueDetails: raw.cancellationReissueDetails?.trim() || '',
      options: normalizedOptions,
    },
    primaryTotalAmountInr: recOpt?.pricing.totalAmountInr || 0,
    primarySubtotalInr: recOpt?.pricing.subtotalInr || 0,
    primaryDiscountInr: recOpt?.pricing.discountInr || 0,
    primaryTaxesInr: recOpt?.pricing.taxesAndFees || 0,
    routeSummary,
  };
}

export async function loadQuotationFull(id: string): Promise<{
  success: boolean;
  quotation?: QuotationRecord;
  publicAccessToken?: string;
  customer?: any;
  lead?: any;
  emailLogs?: QuotationEmailLogRecord[];
  snapshots?: QuotationSnapshotRecord[];
  attachments?: QuotationAttachmentMeta[];
  error?: string;
}> {
  if (!id || typeof id !== 'string' || !id.trim()) {
    return { success: false, error: 'Invalid quotation ID' };
  }
  const cleanId = id.trim();
  try {
    const dbQuo = await prisma.quotation.findFirst({
      where: {
        OR: [{ id: cleanId }, { quotationReference: cleanId }],
        isDeleted: false,
      },
      include: {
        customer: true,
        lead: true,
        createdByUser: true,
        attachments: {
          select: {
            id: true,
            quotationId: true,
            fileName: true,
            fileSize: true,
            mimeType: true,
            downloadToken: true,
            uploadedByUserId: true,
            createdAt: true,
          },
          orderBy: { createdAt: 'asc' },
        },
        emailLogs: {
          orderBy: { sentAt: 'desc' },
        },
        snapshots: {
          orderBy: { createdAt: 'desc' },
        },
        lineItems: {
          orderBy: { itemOrder: 'asc' },
        },
      },
    });

    if (dbQuo) {
      const snap = (dbQuo.pricingSnapshotJson || {}) as any;
      const flightDetails = (dbQuo.flightDetailsJson || undefined) as
        | FlightQuotationDetails
        | undefined;
      const attachments: QuotationAttachmentMeta[] = dbQuo.attachments.map((a) => ({
        ...a,
        createdAt: a.createdAt.toISOString(),
      }));

      const quotation: QuotationRecord = {
        id: dbQuo.id,
        quotationNumber: dbQuo.quotationReference,
        quotationType: (dbQuo.quotationType || 'PACKAGE') as any,
        version: dbQuo.version || 1,
        revisionNumber: dbQuo.revisionNumber || 0,
        parentQuotationId: dbQuo.parentQuotationId,
        leadId: dbQuo.leadId || '',
        leadReferenceId: dbQuo.lead?.referenceId || null,
        customerId: dbQuo.customerId,
        customerName: dbQuo.customer?.fullName || 'Valued Guest',
        customerEmail: dbQuo.customer?.email || null,
        customerPhone: dbQuo.customer?.phoneNumber || '',
        createdByUserId: dbQuo.createdByUserId,
        createdByName: dbQuo.createdByUser?.fullName || 'Neel Patel',
        status: dbQuo.status as any,
        title: dbQuo.title || snap?.title || 'Travel Quotation',
        destination: dbQuo.destination,
        durationNights: dbQuo.durationNights,
        durationDays: dbQuo.durationDays,
        travelStartDate: dbQuo.travelStartDate?.toISOString() || null,
        travelEndDate: dbQuo.travelEndDate?.toISOString() || null,
        adultsCount: flightDetails?.adultsCount || dbQuo.adultsCount || 2,
        childrenCount: flightDetails?.childrenCount ?? dbQuo.childrenCount ?? 0,
        infantsCount: flightDetails?.infantsCount ?? 0,
        roomsCount: dbQuo.roomsCount || 1,
        currency: flightDetails?.currency || 'INR',
        quotationDate: flightDetails?.quotationDate || dbQuo.createdAt.toISOString().split('T')[0],
        hotelCategory: dbQuo.hotelCategory,
        mealPlan: dbQuo.mealPlan,
        transportType: dbQuo.transportType,
        sourcePackageSlug: dbQuo.sourcePackageSlug,
        sourceHotelId: dbQuo.sourceHotelId,
        basePriceInr: Number(dbQuo.basePriceAmountInr || 0),
        transportChargesInr: Number(dbQuo.transportAmountInr || 0),
        additionalServicesInr: Number(snap?.additionalServicesTotalInr || 0),
        extraChargesInr: Number(dbQuo.extraChargesAmountInr || 0),
        discountType: (dbQuo.discountType as any) || 'FIXED',
        discountValue: Number(dbQuo.discountValue || 0),
        discountInr: Number(dbQuo.discountAmountInr || 0),
        taxPercent: Number(dbQuo.taxPercent || 0),
        taxesInr: Number(dbQuo.taxAmountInr || 0),
        subtotalInr: Number(dbQuo.subtotalAmountInr || dbQuo.totalAmountInr || 0),
        totalAmountInr: Number(dbQuo.totalAmountInr || 0),
        validUntil: dbQuo.validUntil.toISOString(),
        terms: dbQuo.termsAndConditions || '',
        inclusions: (dbQuo.inclusions as string[]) || [],
        exclusions: (dbQuo.exclusions as string[]) || [],
        itineraryDays: (dbQuo.itineraryJson as any) || [],
        hotelDetails: (dbQuo.hotelDetailsJson as any) || undefined,
        flightDetails,
        attachments,
        internalNotes: dbQuo.internalNotes || undefined,
        customerNotes: dbQuo.customerNotes || undefined,
        sentAt: dbQuo.sentAt?.toISOString() || null,
        acceptedAt: dbQuo.customerAcceptedAt?.toISOString() || null,
        rejectedAt: dbQuo.customerRejectedAt?.toISOString() || null,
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
        createdAt: dbQuo.createdAt.toISOString(),
        updatedAt: dbQuo.updatedAt.toISOString(),
      };

      const emailLogs: QuotationEmailLogRecord[] = dbQuo.emailLogs.map((el) => ({
        id: el.id,
        quotationId: el.quotationId,
        snapshotId: el.snapshotId || undefined,
        recipientEmail: el.recipientEmail,
        recipientName: el.recipientName || undefined,
        subject: el.subject,
        messageBody: el.messageBody || undefined,
        status: el.status as any,
        providerMessageId: el.providerMessageId || undefined,
        errorMessage: el.errorMessage || undefined,
        attachmentFilename: el.attachmentFilename || undefined,
        sentByUserId: el.sentByUserId || undefined,
        sentAt: el.sentAt.toISOString(),
      }));

      const snapshots: QuotationSnapshotRecord[] = dbQuo.snapshots.map((s) => ({
        id: s.id,
        quotationId: s.quotationId,
        version: s.version,
        revisionNumber: s.revisionNumber,
        snapshotDataJson: JSON.stringify(s.snapshotDataJson),
        totalAmountInr: Number(s.totalAmountInr),
        sentToEmail: s.sentToEmail,
        sentAt: s.sentAt.toISOString(),
        sentByUserId: s.sentByUserId || undefined,
        createdAt: s.createdAt.toISOString(),
      }));

      return {
        success: true,
        quotation,
        publicAccessToken: createQuotationAccessToken(quotation.id),
        customer: dbQuo.customer,
        lead: dbQuo.lead,
        emailLogs,
        snapshots,
        attachments,
      };
    }
  } catch (err: any) {
    console.error('[loadQuotationFull] Prisma lookup failed:', err?.code || err?.name || 'Error');
    return {
      success: false,
      error: 'Database error loading quotation. Please try again.',
    };
  }

  if (process.env.VERCEL !== '1') {
    const quotation = crmRepo.getQuotationById(cleanId);
    if (quotation) {
      return {
        success: true,
        quotation,
        customer: crmRepo.getCustomerById(quotation.customerId),
        lead: crmRepo.getLeadById(quotation.leadId),
        emailLogs: crmRepo.getQuotationEmailLogs(quotation.id),
        snapshots: crmRepo.getQuotationSnapshots(quotation.id),
        attachments: quotation.attachments || [],
      };
    }
  }

  return { success: false, error: `Quotation not found: ${cleanId}` };
}

export async function listQuotationsFromDbAndRepo(filters?: {
  status?: string;
  quotationType?: string;
  search?: string;
}) {
  const repoQuotes = crmRepo.getQuotations();
  const byId = new Map<string, QuotationRecord>();
  for (const q of repoQuotes) {
    byId.set(q.id, q);
  }

  try {
    const dbQuotes = await prisma.quotation.findMany({
      where: { isDeleted: false },
      include: {
        customer: { select: { fullName: true, phoneNumber: true, email: true } },
        lead: { select: { referenceId: true } },
        createdByUser: { select: { fullName: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 250,
    });

    for (const dbq of dbQuotes) {
      const flightDetails = (dbq.flightDetailsJson || undefined) as FlightQuotationDetails | undefined;
      byId.set(dbq.id, {
        id: dbq.id,
        quotationNumber: dbq.quotationReference,
        quotationType: (dbq.quotationType || 'PACKAGE') as any,
        version: dbq.version || 1,
        revisionNumber: dbq.revisionNumber || 0,
        parentQuotationId: dbq.parentQuotationId,
        leadId: dbq.leadId || '',
        leadReferenceId: dbq.lead?.referenceId || null,
        customerId: dbq.customerId,
        customerName: dbq.customer?.fullName || 'Valued Guest',
        customerEmail: dbq.customer?.email || null,
        customerPhone: dbq.customer?.phoneNumber || '',
        createdByUserId: dbq.createdByUserId,
        createdByName: dbq.createdByUser?.fullName || 'Neel Patel',
        status: dbq.status as any,
        title: dbq.title || 'Travel Quotation',
        destination: dbq.destination,
        durationNights: dbq.durationNights,
        durationDays: dbq.durationDays,
        travelStartDate: dbq.travelStartDate?.toISOString() || null,
        travelEndDate: dbq.travelEndDate?.toISOString() || null,
        adultsCount: flightDetails?.adultsCount || dbq.adultsCount || 2,
        childrenCount: flightDetails?.childrenCount ?? dbq.childrenCount ?? 0,
        infantsCount: flightDetails?.infantsCount ?? 0,
        roomsCount: dbq.roomsCount || 1,
        currency: flightDetails?.currency || 'INR',
        discountInr: Number(dbq.discountAmountInr || 0),
        taxesInr: Number(dbq.taxAmountInr || 0),
        subtotalInr: Number(dbq.subtotalAmountInr || dbq.totalAmountInr || 0),
        totalAmountInr: Number(dbq.totalAmountInr || 0),
        validUntil: dbq.validUntil.toISOString(),
        terms: dbq.termsAndConditions || '',
        flightDetails,
        lineItems: [],
        createdAt: dbq.createdAt.toISOString(),
      });
    }
  } catch (err) {
    console.warn('[listQuotationsFromDbAndRepo] Prisma query notice:', err);
  }

  let list = Array.from(byId.values()).sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );

  const stats = {
    total: list.length,
    draft: list.filter((q) => q.status === 'DRAFT').length,
    sent: list.filter((q) => q.status === 'SENT').length,
    accepted: list.filter((q) => q.status === 'ACCEPTED').length,
    rejected: list.filter((q) => q.status === 'REJECTED').length,
    totalPipelineValue: list
      .filter((q) => q.status !== 'REJECTED' && q.status !== 'SUPERSEDED')
      .reduce((acc, q) => acc + (q.totalAmountInr || 0), 0),
    acceptedValue: list
      .filter((q) => q.status === 'ACCEPTED')
      .reduce((acc, q) => acc + (q.totalAmountInr || 0), 0),
  };

  if (filters?.status && filters.status !== 'ALL') {
    list = list.filter((q) => q.status === filters.status);
  }
  if (filters?.quotationType && filters.quotationType !== 'ALL') {
    list = list.filter((q) => (q.quotationType || 'PACKAGE') === filters.quotationType);
  }
  if (filters?.search) {
    const q = filters.search.toLowerCase().trim();
    list = list.filter(
      (item) =>
        item.quotationNumber.toLowerCase().includes(q) ||
        item.title.toLowerCase().includes(q) ||
        (item.customerName && item.customerName.toLowerCase().includes(q)) ||
        (item.destination && item.destination.toLowerCase().includes(q))
    );
  }

  return { quotations: list, stats };
}

export async function searchCustomersAndLeadsFromDbAndRepo(query: string) {
  const qLower = (query || '').toLowerCase().trim();
  const customersMap = new Map<string, any>();
  const leadsMap = new Map<string, any>();

  try {
    const dbCustomers = await prisma.customer.findMany({
      where: qLower
        ? {
            isDeleted: false,
            OR: [
              { fullName: { contains: qLower, mode: 'insensitive' } },
              { phoneNumber: { contains: qLower } },
              { email: { contains: qLower, mode: 'insensitive' } },
            ],
          }
        : { isDeleted: false },
      orderBy: { createdAt: 'desc' },
      take: 15,
    });

    for (const c of dbCustomers) {
      customersMap.set(c.id, {
        id: c.id,
        fullName: c.fullName,
        phoneNumber: c.phoneNumber,
        email: c.email,
        city: c.city,
      });
    }

    const dbLeads = await prisma.lead.findMany({
      where: qLower
        ? {
            isDeleted: false,
            OR: [
              { id: query.trim() },
              { referenceId: { contains: qLower, mode: 'insensitive' } },
              { customer: { fullName: { contains: qLower, mode: 'insensitive' } } },
              { customer: { phoneNumber: { contains: qLower } } },
            ],
          }
        : { isDeleted: false },
      include: {
        customer: true,
        flightDetail: { include: { segments: { orderBy: { segmentOrder: 'asc' } } } },
        packageDetail: true,
        customHolidayDetail: true,
      },
      orderBy: { createdAt: 'desc' },
      take: 15,
    });

    for (const l of dbLeads) {
      leadsMap.set(l.id, {
        id: l.id,
        referenceId: l.referenceId,
        serviceType: l.serviceType,
        stage: l.stage,
        customerId: l.customerId,
        customerName: l.customer?.fullName || 'Unknown Customer',
        customerPhone: l.customer?.phoneNumber || '',
        customerEmail: l.customer?.email || null,
        flightDetail: l.flightDetail
          ? {
              tripType: l.flightDetail.tripType,
              cabinClass: l.flightDetail.cabinClass,
              adultsCount: l.flightDetail.adultsCount,
              childrenCount: l.flightDetail.childrenCount,
              infantsCount: l.flightDetail.infantsCount,
              segments: l.flightDetail.segments.map((s) => ({
                origin: s.originAirport,
                destination: s.destinationAirport,
                departureDate: s.departureDate.toISOString().split('T')[0],
              })),
            }
          : null,
        packageDetail: l.packageDetail,
        customHolidayDetail: l.customHolidayDetail,
      });
    }
  } catch (err) {
    console.warn('[searchCustomersAndLeadsFromDbAndRepo] Prisma notice:', err);
  }

  for (const c of crmRepo.getCustomers()) {
    if (!customersMap.has(c.id)) {
      if (
        !qLower ||
        c.fullName.toLowerCase().includes(qLower) ||
        c.phoneNumber.includes(qLower) ||
        (c.email && c.email.toLowerCase().includes(qLower))
      ) {
        customersMap.set(c.id, c);
      }
    }
  }

  for (const l of crmRepo.getLeads()) {
    if (!leadsMap.has(l.id)) {
      const cust = crmRepo.getCustomerById(l.customerId);
      const ref = (l.referenceId || '').toLowerCase();
      const name = (cust?.fullName || '').toLowerCase();
      if (!qLower || ref.includes(qLower) || name.includes(qLower)) {
        leadsMap.set(l.id, {
          id: l.id,
          referenceId: l.referenceId,
          serviceType: l.serviceType,
          stage: l.stage,
          customerId: l.customerId,
          customerName: cust?.fullName || 'Unknown Customer',
          customerPhone: cust?.phoneNumber || '',
          customerEmail: cust?.email || null,
          flightDetail: (l as any).flightDetail || null,
          packageDetail: l.packageDetail,
          customHolidayDetail: l.customHolidayDetail,
        });
      }
    }
  }

  return {
    customers: Array.from(customersMap.values()).slice(0, 12),
    leads: Array.from(leadsMap.values()).slice(0, 12),
  };
}
