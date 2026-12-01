'use server';

import { crmRepo } from '@/lib/crm/store';
import { prisma } from '@/lib/prisma';
import { QuotationRecord } from '@/lib/crm/types';
import { calculateQuotationPricing, QuotationPricingInput } from '@/lib/quotations/pricing';
import type { FlightQuotationDetails } from '@/lib/crm/types';
import {
  generateUniqueQuotationReference,
  listQuotationsFromDbAndRepo,
  loadQuotationFull,
  normalizeFlightQuotationDetails,
  searchCustomersAndLeadsFromDbAndRepo,
} from '@/lib/quotations/flight-quotation-server';
import { getQuotationAttachmentBuffersByIds } from '@/lib/quotations/attachment-service';
import { generateQuotationPdf, QuotationPdfData } from '@/lib/quotations/pdf-generator';
import { sendCustomerEmail, buildQuotationProposalEmailHtml } from '@/lib/integrations/email-service';
import { TOUR_PACKAGES_CATALOGUE, HOTELS_CATALOGUE, findPackageBySlug, findHotelById } from '@/lib/quotations/catalogue';
import { COMPANY_CONTACT } from '@/lib/config/contact';
import { googleSheetsSync } from '@/lib/integrations/google-sheets';
import { recordCrmAuditEvent } from '@/lib/crm/unified-crm-service';
import { requirePermission } from '@/lib/auth/rbac';
import { createQuotationAccessToken } from '@/lib/quotations/access-token';

/**
 * Fetch Quotations for Dashboard with Filter & Stats aggregation
 */
export async function getQuotationsDashboardAction(filters?: {
  status?: string;
  type?: string;
  search?: string;
  employeeId?: string;
}) {
  try {
    await requirePermission('quotations.view');
    const repoQuotes = crmRepo.getQuotations();
    let dbQuotes: any[] = [];
    try {
      const dbQ = await prisma.quotation.findMany({
        where: { isDeleted: false },
        include: { customer: true, createdByUser: true },
        orderBy: { createdAt: 'desc' },
      });
      dbQuotes = dbQ.map((q) => ({
        id: q.id,
        quotationNumber: q.quotationReference,
        quotationReference: q.quotationReference,
        quotationType: q.quotationType,
        version: q.version,
        revisionNumber: q.revisionNumber,
        leadId: q.leadId,
        customerId: q.customerId,
        customerName: q.customer?.fullName || 'Valued Client',
        customerPhone: q.customer?.phoneNumber || '',
        customerEmail: q.customer?.email || null,
        createdByUserId: q.createdByUserId,
        createdByName: q.createdByUser?.fullName || 'Neel Patel',
        status: q.status,
        title: q.title,
        destination: q.destination,
        durationNights: q.durationNights,
        durationDays: q.durationDays,
        travelStartDate: q.travelStartDate?.toISOString(),
        travelEndDate: q.travelEndDate?.toISOString(),
        adultsCount: (q.flightDetailsJson as any)?.adultsCount || q.adultsCount,
        childrenCount: (q.flightDetailsJson as any)?.childrenCount ?? q.childrenCount,
        infantsCount: (q.flightDetailsJson as any)?.infantsCount ?? 0,
        roomsCount: q.roomsCount,
        currency: (q.flightDetailsJson as any)?.currency || 'INR',
        flightDetails: (q.flightDetailsJson as any) || undefined,
        totalAmountInr: Number(q.totalAmountInr),
        subtotalInr: Number(q.subtotalAmountInr),
        validUntil: q.validUntil.toISOString(),
        createdAt: q.createdAt.toISOString(),
        updatedAt: q.updatedAt.toISOString(),
      }));
    } catch (err: any) {
      console.warn('[Prisma getQuotationsDashboard fallback]:', err.message);
    }

    const allQuotesMap = new Map<string, any>();
    for (const q of dbQuotes) {
      allQuotesMap.set(q.quotationNumber || q.id, q);
    }
    for (const rq of repoQuotes) {
      const key = rq.quotationNumber || rq.id;
      if (!allQuotesMap.has(key)) {
        allQuotesMap.set(key, rq);
      }
    }
    const allQuotes = Array.from(allQuotesMap.values());

    // Calculate metrics across all active quotations
    const totalCount = allQuotes.length;
    const draftCount = allQuotes.filter((q) => q.status === 'DRAFT').length;
    const sentCount = allQuotes.filter((q) => q.status === 'SENT').length;
    const acceptedCount = allQuotes.filter((q) => q.status === 'ACCEPTED').length;
    const rejectedCount = allQuotes.filter((q) => q.status === 'REJECTED').length;
    const expiredCount = allQuotes.filter((q) => q.status === 'EXPIRED').length;
    const totalQuotedValue = allQuotes.reduce((sum, q) => sum + (Number(q.totalAmountInr) || 0), 0);

    // Apply filtering
    let filtered = [...allQuotes];

    if (filters?.status && filters.status !== 'ALL') {
      filtered = filtered.filter((q) => q.status === filters.status);
    }

    if (filters?.type && filters.type !== 'ALL') {
      filtered = filtered.filter((q) => q.quotationType === filters.type);
    }

    if (filters?.employeeId && filters.employeeId !== 'ALL') {
      filtered = filtered.filter((q) => q.createdByUserId === filters.employeeId);
    }

    if (filters?.search && filters.search.trim()) {
      const qLower = filters.search.toLowerCase().trim();
      filtered = filtered.filter((q) => {
        const num = (q.quotationNumber || '').toLowerCase();
        const title = (q.title || '').toLowerCase();
        const custName = (q.customerName || '').toLowerCase();
        const dest = (q.destination || '').toLowerCase();
        const phone = (q.customerPhone || '').toLowerCase();
        return (
          num.includes(qLower) ||
          title.includes(qLower) ||
          custName.includes(qLower) ||
          dest.includes(qLower) ||
          phone.includes(qLower)
        );
      });
    }

    return {
      success: true,
      quotations: filtered,
      metrics: {
        totalCount,
        draftCount,
        sentCount,
        acceptedCount,
        rejectedCount,
        expiredCount,
        totalQuotedValue,
      },
    };
  } catch (err: any) {
    console.error('getQuotationsDashboardAction error:', err);
    return {
      success: false,
      quotations: [],
      metrics: {
        totalCount: 0,
        draftCount: 0,
        sentCount: 0,
        acceptedCount: 0,
        rejectedCount: 0,
        expiredCount: 0,
        totalQuotedValue: 0,
      },
      error: err.message || 'Failed to retrieve quotations',
    };
  }
}

/**
 * Retrieve comprehensive details for a single quotation
 */
export async function getQuotationDetailsAction(id: string) {
  try {
    await requirePermission('quotations.view');
    return await loadQuotationFull(id);
  } catch (err: any) {
    return {
      success: false,
      quotation: undefined,
      publicAccessToken: undefined,
      customer: undefined,
      lead: undefined,
      emailLogs: undefined,
      snapshots: undefined,
      attachments: undefined,
      error: err.message || 'Unauthorized',
    };
  }
}

/**
 * Create a brand new quotation with server-calculated pricing
 */
export async function createQuotationAction(payload: {
  quotationType: 'PACKAGE' | 'HOTEL' | 'CUSTOM' | 'FLIGHT';
  leadId?: string;
  customerId?: string;
  customerName: string;
  customerEmail?: string | null;
  customerPhone: string;
  city?: string;
  actorId: string;

  title: string;
  destination?: string;
  durationNights?: number;
  durationDays?: number;
  travelStartDate?: string;
  travelEndDate?: string;
  adultsCount: number;
  childrenCount: number;
  infantsCount?: number;
  roomsCount: number;
  currency?: string;
  quotationDate?: string;
  hotelCategory?: string;
  mealPlan?: string;
  transportType?: string;
  sourcePackageSlug?: string;
  sourceHotelId?: string;
  packageId?: string;
  packageVariantId?: string;
  packageDepartureId?: string;
  packageOptions?: Array<{
    optionIndex: number;
    label: string;
    variantName?: string;
    hotelCategory?: string;
    hotelNames?: string[];
    transportType?: string;
    mealPlan?: string;
    inclusions?: string[];
    exclusions?: string[];
    additionalServices?: string[];
    priceInr: number;
    isRecommended?: boolean;
    notes?: string;
  }>;
  selectedOptionIndex?: number | null;
  cancellationPolicy?: string;

  pricing: QuotationPricingInput;
  flightDetails?: FlightQuotationDetails;

  inclusions?: string[];
  exclusions?: string[];
  itineraryDays?: Array<{
    dayNumber: number;
    title: string;
    description: string;
    meals?: string;
    stayDestination?: string;
  }>;
  hotelDetails?: {
    hotelName: string;
    location: string;
    roomType: string;
    mealPlan: string;
    checkInTime?: string;
    checkOutTime?: string;
    perks?: string[];
  };
  terms?: string;
  internalNotes?: string;
  customerNotes?: string;
  validUntil?: string;
}) {
  try {
    const actor = await requirePermission('quotations.create');

    // Ensure customer exists or create a customer record in CRM
    let customerId = payload.customerId;
    if (!customerId) {
      // Find or create customer
      const existing = crmRepo.findCustomerByPhone(payload.customerPhone);
      if (existing) {
        customerId = existing.id;
      } else {
        const newCust = crmRepo.createCustomer({
          fullName: payload.customerName,
          phoneNumber: payload.customerPhone,
          email: payload.customerEmail || undefined,
          city: payload.city || undefined,
        });
        customerId = newCust.id;
      }
    }

    if (!customerId) {
      customerId = 'cust-direct';
    }

    // Accurate server-side calculation
    const isFlightQuote = payload.quotationType === 'FLIGHT' && Boolean(payload.flightDetails);
    const normalizedFlight = isFlightQuote && payload.flightDetails
      ? normalizeFlightQuotationDetails(payload.flightDetails)
      : null;

    const calc = calculateQuotationPricing(payload.pricing);
    const finalTotalInr = normalizedFlight ? normalizedFlight.primaryTotalAmountInr : calc.totalPayableAmountInr;
    const finalSubtotalInr = normalizedFlight ? normalizedFlight.primarySubtotalInr : calc.taxableSubtotalInr;
    const finalDiscountInr = normalizedFlight ? normalizedFlight.primaryDiscountInr : calc.discountAmountInr;
    const finalTaxesInr = normalizedFlight ? normalizedFlight.primaryTaxesInr : calc.taxAmountInr;
    const finalDestination = payload.destination || (normalizedFlight ? normalizedFlight.routeSummary : undefined);

    // Default validity: 7 days from now
    const validUntilDate = payload.validUntil
      ? new Date(payload.validUntil).toISOString()
      : new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

    // Persist to Neon Postgres Prisma FIRST with a DB-unique quotationReference
    const phoneDigits = payload.customerPhone.trim().replace(/\D/g, '');
    const phoneOr: any[] = [{ id: customerId }];
    if (payload.customerPhone.trim()) {
      phoneOr.push({ phoneNumber: payload.customerPhone.trim() });
    }
    if (phoneDigits.length >= 6) {
      phoneOr.push({ normalizedPhone: { contains: phoneDigits.slice(-10) } });
    }
    let dbCust = await prisma.customer.findFirst({
      where: {
        isDeleted: false,
        OR: phoneOr,
      },
    });
    if (!dbCust) {
      dbCust = await prisma.customer.create({
        data: {
          id: customerId.startsWith('cust-') ? undefined : customerId,
          fullName: payload.customerName.trim(),
          phoneNumber: payload.customerPhone.trim(),
          normalizedPhone: payload.customerPhone.trim().replace(/\D/g, ''),
          email: payload.customerEmail?.trim() || null,
          city: payload.city?.trim() || null,
        },
      });
    }

    let dbUser = await prisma.user.findFirst({
      where: {
        OR: [{ id: payload.actorId }, { email: actor.email }],
      },
    });
    if (!dbUser) {
      dbUser = await prisma.user.findFirst({ where: { isDeleted: false } });
    }
    if (!dbUser) {
      throw new Error('No active staff user found in database to own this quotation.');
    }

    let validLeadId: string | null = null;
    if (payload.leadId) {
      const dbLead = await prisma.lead.findUnique({ where: { id: payload.leadId } });
      if (dbLead) validLeadId = dbLead.id;
    }

    const quoteId = `quo-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    let dbQuo: any = null;
    let lastDbErr: any = null;

    for (let attempt = 0; attempt < 4; attempt++) {
      const uniqueRef = await generateUniqueQuotationReference('VH-QUO', attempt);
      try {
        dbQuo = await prisma.quotation.create({
          data: {
            id: quoteId,
            quotationReference: uniqueRef,
            quotationType: payload.quotationType || 'PACKAGE',
            version: 1,
            revisionNumber: 0,
            leadId: validLeadId,
            customerId: dbCust.id,
            createdByUserId: dbUser.id,
            status: 'DRAFT',
            validUntil: new Date(validUntilDate),
            currency: normalizedFlight ? normalizedFlight.flightDetails.currency : (payload.currency || 'INR'),
            title: payload.title,
            destination: finalDestination,
            durationNights: payload.durationNights,
            durationDays: payload.durationDays,
            travelStartDate: payload.travelStartDate ? new Date(payload.travelStartDate) : null,
            travelEndDate: payload.travelEndDate ? new Date(payload.travelEndDate) : null,
            adultsCount: normalizedFlight ? normalizedFlight.flightDetails.adultsCount : calc.adultsCount,
            childrenCount: normalizedFlight ? normalizedFlight.flightDetails.childrenCount : calc.childrenCount,
            roomsCount: calc.roomsCount || 1,
            hotelCategory: payload.hotelCategory,
            mealPlan: payload.mealPlan,
            transportType: payload.transportType,
            sourcePackageSlug: payload.sourcePackageSlug,
            sourceHotelId: payload.sourceHotelId,
            packageId: payload.packageId || null,
            packageVariantId: payload.packageVariantId || null,
            packageDepartureId: payload.packageDepartureId || null,
            packageOptionsJson: (payload.packageOptions as any) || undefined,
            selectedOptionIndex: payload.selectedOptionIndex ?? null,
            cancellationPolicy: payload.cancellationPolicy || null,
            basePriceAmountInr: calc.basePriceInr || 0,
            transportAmountInr: calc.transportChargesInr || 0,
            extraChargesAmountInr: calc.extraChargesInr || 0,
            discountType: calc.discountType || 'FIXED',
            discountValue: calc.discountValue || 0,
            discountAmountInr: finalDiscountInr || 0,
            taxPercent: calc.taxPercent !== undefined ? calc.taxPercent : 5,
            subtotalAmountInr: finalSubtotalInr || 0,
            taxAmountInr: finalTaxesInr || 0,
            totalAmountInr: finalTotalInr || 0,
            termsAndConditions:
              payload.terms ||
              (isFlightQuote
                ? 'Flight Quotation Terms: Airfares & seat availability are dynamic until ticket issuance. 100% payment required prior to PNR ticketing.'
                : 'Standard Varni Holidays Terms: 25% booking advance, 50% upon voucher issuance, balance 7 days prior to travel. Cancellation penalties apply as per hotel & airline policies.'),
            customerNotes: payload.customerNotes,
            internalNotes: payload.internalNotes,
            inclusions: payload.inclusions || [],
            exclusions: payload.exclusions || [],
            itineraryJson: (payload.itineraryDays as any) || undefined,
            hotelDetailsJson: (payload.hotelDetails as any) || undefined,
            flightDetailsJson: (normalizedFlight ? normalizedFlight.flightDetails : undefined) as any,
            pricingSnapshotJson: calc as any,
          },
        });
        break;
      } catch (err: any) {
        lastDbErr = err;
        if (err?.code !== 'P2002') {
          throw err;
        }
      }
    }

    if (!dbQuo) {
      throw new Error(lastDbErr?.message || 'Failed to persist quotation in PostgreSQL');
    }

    const quote = crmRepo.createQuotation({
      id: dbQuo.id,
      quotationNumber: dbQuo.quotationReference,
      quotationType: payload.quotationType,
      leadId: payload.leadId,
      customerId: dbCust.id,
      customerName: payload.customerName,
      customerEmail: payload.customerEmail,
      customerPhone: payload.customerPhone,
      createdByUserId: dbUser.id,
      createdByName: actor.fullName,
      title: payload.title,
      destination: finalDestination,
      durationNights: payload.durationNights,
      durationDays: payload.durationDays,
      travelStartDate: payload.travelStartDate,
      travelEndDate: payload.travelEndDate,
      adultsCount: normalizedFlight ? normalizedFlight.flightDetails.adultsCount : calc.adultsCount,
      childrenCount: normalizedFlight ? normalizedFlight.flightDetails.childrenCount : calc.childrenCount,
      infantsCount: normalizedFlight ? normalizedFlight.flightDetails.infantsCount : (payload.infantsCount || 0),
      roomsCount: calc.roomsCount,
      currency: normalizedFlight ? normalizedFlight.flightDetails.currency : (payload.currency || 'INR'),
      quotationDate: normalizedFlight ? normalizedFlight.flightDetails.quotationDate : (payload.quotationDate || new Date().toISOString().split('T')[0]),
      hotelCategory: payload.hotelCategory,
      mealPlan: payload.mealPlan,
      transportType: payload.transportType,
      sourcePackageSlug: payload.sourcePackageSlug,
      sourceHotelId: payload.sourceHotelId,

      basePriceInr: calc.basePriceInr,
      transportChargesInr: calc.transportChargesInr,
      additionalServicesInr: calc.additionalServicesTotalInr,
      extraChargesInr: calc.extraChargesInr,
      discountType: calc.discountType,
      discountValue: calc.discountValue,
      discountInr: finalDiscountInr,
      taxPercent: calc.taxPercent,
      taxesInr: finalTaxesInr,
      subtotalInr: finalSubtotalInr,
      totalAmountInr: finalTotalInr,

      validUntil: validUntilDate,
      terms: dbQuo.termsAndConditions || '',
      inclusions: payload.inclusions || [],
      exclusions: payload.exclusions || [],
      itineraryDays: payload.itineraryDays || [],
      hotelDetails: payload.hotelDetails,
      flightDetails: normalizedFlight ? normalizedFlight.flightDetails : undefined,
      internalNotes: payload.internalNotes,
      customerNotes: payload.customerNotes,
      lineItems: calc.lineItems,
    });

    // Immediate Google Sheets Sync
    try {
      googleSheetsSync.appendQuotation({
        quotationReference: quote.quotationNumber,
        leadReference: payload.leadId || quote.leadReferenceId,
        customerName: payload.customerName,
        customerPhone: payload.customerPhone,
        proposalTitle: payload.title,
        totalAmount: finalTotalInr,
        status: 'DRAFT',
        validUntil: validUntilDate,
        createdBy: actor.fullName,
        createdAt: quote.createdAt,
      }).catch((e: any) => console.warn('[Google Sheets Quotation Sync Notice]:', e.message));
    } catch {}

    // Audit log
    await recordCrmAuditEvent({
      userId: actor.id,
      userEmail: actor.email,
      userName: actor.fullName,
      action: 'QUOTATION_CREATED',
      entityType: 'Quotation',
      entityId: quote.id,
      details: `Generated quotation ${quote.quotationNumber} for ${payload.customerName} (${finalTotalInr.toLocaleString()}).`,
      afterDataJson: { quotationReference: quote.quotationNumber, totalAmount: finalTotalInr, quotationType: payload.quotationType },
    });

    return {
      success: true,
      quotation: quote,
    };
  } catch (err: any) {
    console.error('createQuotationAction error:', err);
    return {
      success: false,
      error: err.message || 'Failed to create quotation',
    };
  }
}

/**
 * Update an existing draft quotation
 */
export async function updateQuotationDraftAction(
  id: string,
  payload: {
    title?: string;
    destination?: string;
    durationNights?: number;
    durationDays?: number;
    travelStartDate?: string;
    travelEndDate?: string;
    adultsCount?: number;
    childrenCount?: number;
    roomsCount?: number;
    hotelCategory?: string;
    mealPlan?: string;
    transportType?: string;
    pricing?: QuotationPricingInput;
    flightDetails?: FlightQuotationDetails;
    packageOptions?: any[];
    selectedOptionIndex?: number | null;
    cancellationPolicy?: string;
    inclusions?: string[];
    exclusions?: string[];
    itineraryDays?: any[];
    hotelDetails?: any;
    terms?: string;
    internalNotes?: string;
    customerNotes?: string;
    validUntil?: string;
    actorId?: string;
  }
) {
  try {
    const staff = await requirePermission('quotations.create');
    const loaded = await loadQuotationFull(id);
    if (!loaded.success || !loaded.quotation) {
      return { success: false, error: 'Quotation not found' };
    }
    const existing = loaded.quotation;
    if (existing.status !== 'DRAFT') {
      return {
        success: false,
        error: `Cannot modify a quotation in status "${existing.status}". Create a new revision to preserve history.`,
      };
    }

    const isFlightQuote = existing.quotationType === 'FLIGHT' && Boolean(payload.flightDetails);
    const normalizedFlight =
      isFlightQuote && payload.flightDetails
        ? normalizeFlightQuotationDetails(payload.flightDetails)
        : null;

    const calc = payload.pricing ? calculateQuotationPricing(payload.pricing) : null;

    const nextTitle = payload.title?.trim() || existing.title;
    const nextDest =
      payload.destination !== undefined
        ? payload.destination
        : normalizedFlight
        ? normalizedFlight.routeSummary
        : existing.destination;

    const nextTotal = normalizedFlight
      ? normalizedFlight.primaryTotalAmountInr
      : calc
      ? calc.totalPayableAmountInr
      : existing.totalAmountInr;
    const nextSubtotal = normalizedFlight
      ? normalizedFlight.primarySubtotalInr
      : calc
      ? calc.taxableSubtotalInr
      : existing.subtotalInr;
    const nextDiscount = normalizedFlight
      ? normalizedFlight.primaryDiscountInr
      : calc
      ? calc.discountAmountInr
      : existing.discountInr;
    const nextTaxes = normalizedFlight
      ? normalizedFlight.primaryTaxesInr
      : calc
      ? calc.taxAmountInr
      : existing.taxesInr;

    const dbUpdated = await prisma.quotation.update({
      where: { id: existing.id },
      data: {
        title: nextTitle,
        destination: nextDest,
        durationNights: payload.durationNights ?? existing.durationNights,
        durationDays: payload.durationDays ?? existing.durationDays,
        travelStartDate:
          payload.travelStartDate !== undefined
            ? payload.travelStartDate
              ? new Date(payload.travelStartDate)
              : null
            : undefined,
        travelEndDate:
          payload.travelEndDate !== undefined
            ? payload.travelEndDate
              ? new Date(payload.travelEndDate)
              : null
            : undefined,
        adultsCount: normalizedFlight
          ? normalizedFlight.flightDetails.adultsCount
          : calc
          ? calc.adultsCount
          : payload.adultsCount ?? existing.adultsCount,
        childrenCount: normalizedFlight
          ? normalizedFlight.flightDetails.childrenCount
          : calc
          ? calc.childrenCount
          : payload.childrenCount ?? existing.childrenCount,
        roomsCount: calc ? calc.roomsCount : payload.roomsCount ?? existing.roomsCount,
        currency: normalizedFlight ? normalizedFlight.flightDetails.currency : undefined,
        hotelCategory: payload.hotelCategory !== undefined ? payload.hotelCategory : undefined,
        mealPlan: payload.mealPlan !== undefined ? payload.mealPlan : undefined,
        transportType: payload.transportType !== undefined ? payload.transportType : undefined,
        basePriceAmountInr: calc ? calc.basePriceInr : undefined,
        transportAmountInr: calc ? calc.transportChargesInr : undefined,
        extraChargesAmountInr: calc ? calc.extraChargesInr : undefined,
        discountType: calc ? calc.discountType : undefined,
        discountValue: calc ? calc.discountValue : undefined,
        discountAmountInr: nextDiscount,
        taxPercent: calc ? calc.taxPercent : undefined,
        subtotalAmountInr: nextSubtotal,
        taxAmountInr: nextTaxes,
        totalAmountInr: nextTotal,
        inclusions: payload.inclusions ?? undefined,
        exclusions: payload.exclusions ?? undefined,
        itineraryJson: payload.itineraryDays ? (payload.itineraryDays as any) : undefined,
        hotelDetailsJson: payload.hotelDetails ? (payload.hotelDetails as any) : undefined,
        flightDetailsJson: normalizedFlight ? (normalizedFlight.flightDetails as any) : undefined,
        packageOptionsJson: payload.packageOptions !== undefined ? (payload.packageOptions as any) : undefined,
        selectedOptionIndex: payload.selectedOptionIndex !== undefined ? payload.selectedOptionIndex : undefined,
        cancellationPolicy: payload.cancellationPolicy !== undefined ? payload.cancellationPolicy : undefined,
        termsAndConditions: payload.terms ?? undefined,
        internalNotes: payload.internalNotes !== undefined ? payload.internalNotes : undefined,
        customerNotes: payload.customerNotes !== undefined ? payload.customerNotes : undefined,
        validUntil: payload.validUntil ? new Date(payload.validUntil) : undefined,
        pricingSnapshotJson: calc ? (calc as any) : undefined,
      },
    });

    try {
      crmRepo.updateQuotationDraft(
        existing.id,
        {
          title: nextTitle,
          destination: nextDest,
          totalAmountInr: nextTotal,
          subtotalInr: nextSubtotal,
          discountInr: nextDiscount,
          taxesInr: nextTaxes,
          flightDetails: normalizedFlight ? normalizedFlight.flightDetails : existing.flightDetails,
          itineraryDays: payload.itineraryDays ?? existing.itineraryDays,
          hotelDetails: payload.hotelDetails ?? existing.hotelDetails,
          terms: payload.terms ?? existing.terms,
          internalNotes: payload.internalNotes ?? existing.internalNotes,
        },
        staff.id
      );
    } catch {}

    await recordCrmAuditEvent({
      userId: staff.id,
      userEmail: staff.email,
      userName: staff.fullName,
      action: 'QUOTATION_UPDATED',
      entityType: 'Quotation',
      entityId: existing.id,
      details: `Updated draft quotation ${existing.quotationNumber} (${nextTitle})`,
      afterDataJson: { totalAmountInr: nextTotal, status: dbUpdated.status },
    });

    return {
      success: true,
      quotation: {
        ...existing,
        title: nextTitle,
        destination: nextDest,
        totalAmountInr: nextTotal,
        subtotalInr: nextSubtotal,
        flightDetails: normalizedFlight ? normalizedFlight.flightDetails : existing.flightDetails,
      },
    };
  } catch (err: any) {
    console.error('updateQuotationDraftAction error:', err);
    return { success: false, error: err.message || 'Failed to update quotation draft' };
  }
}

/**
 * Create a new revision from a sent quotation
 */
export async function createQuotationRevisionAction(id: string, _actorId?: string) {
  try {
    const actor = await requirePermission('quotations.create');
    const loaded = await loadQuotationFull(id);
    if (!loaded.success || !loaded.quotation) {
      return { success: false, error: 'Source quotation not found' };
    }
    const source = loaded.quotation;
    let dbUser = await prisma.user.findUnique({ where: { id: actor.id } });
    if (!dbUser) return { success: false, error: 'Authenticated staff user not found' };

    const nextRev = (source.revisionNumber || 0) + 1;
    const baseRef = source.quotationNumber.split('-R')[0];
    let revRef = `${baseRef}-R${nextRev}`;
    const existingRef = await prisma.quotation.findUnique({ where: { quotationReference: revRef } });
    if (existingRef) {
      revRef = await generateUniqueQuotationReference('VH-QUO');
    }

    const revId = `quo-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    const dbRev = await prisma.quotation.create({
      data: {
        id: revId,
        quotationReference: revRef,
        quotationType: source.quotationType || 'PACKAGE',
        version: (source.version || 1) + 1,
        revisionNumber: nextRev,
        parentQuotationId: source.id,
        leadId: source.leadId || null,
        customerId: source.customerId,
        createdByUserId: dbUser.id,
        status: 'DRAFT',
        validUntil: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        currency: source.currency || 'INR',
        title: source.title,
        destination: source.destination,
        durationNights: source.durationNights,
        durationDays: source.durationDays,
        travelStartDate: source.travelStartDate ? new Date(source.travelStartDate) : null,
        travelEndDate: source.travelEndDate ? new Date(source.travelEndDate) : null,
        adultsCount: source.adultsCount || 2,
        childrenCount: source.childrenCount || 0,
        roomsCount: source.roomsCount || 1,
        hotelCategory: source.hotelCategory,
        mealPlan: source.mealPlan,
        transportType: source.transportType,
        sourcePackageSlug: source.sourcePackageSlug,
        sourceHotelId: source.sourceHotelId,
        basePriceAmountInr: source.basePriceInr || 0,
        transportAmountInr: source.transportChargesInr || 0,
        extraChargesAmountInr: source.extraChargesInr || 0,
        discountType: source.discountType || 'FIXED',
        discountValue: source.discountValue || 0,
        discountAmountInr: source.discountInr || 0,
        taxPercent: source.taxPercent !== undefined ? source.taxPercent : 5,
        subtotalAmountInr: source.subtotalInr || 0,
        taxAmountInr: source.taxesInr || 0,
        totalAmountInr: source.totalAmountInr || 0,
        termsAndConditions: source.terms,
        customerNotes: source.customerNotes,
        internalNotes: source.internalNotes,
        inclusions: source.inclusions || [],
        exclusions: source.exclusions || [],
        itineraryJson: (source.itineraryDays as any) || undefined,
        hotelDetailsJson: (source.hotelDetails as any) || undefined,
        flightDetailsJson: (source.flightDetails as any) || undefined,
        pricingSnapshotJson: { lineItems: source.lineItems || [] } as any,
      },
    });

    const revision = {
      ...source,
      id: dbRev.id,
      quotationNumber: dbRev.quotationReference,
      version: dbRev.version,
      revisionNumber: dbRev.revisionNumber,
      parentQuotationId: source.id,
      status: 'DRAFT' as const,
      createdAt: dbRev.createdAt.toISOString(),
    };

    // Audit log
    await recordCrmAuditEvent({
      userId: actor.id,
      userEmail: actor.email,
      userName: actor.fullName,
      action: 'QUOTATION_CREATED',
      entityType: 'Quotation',
      entityId: revision.id,
      details: `Created revision ${revision.quotationNumber} from ${source.quotationNumber}`,
      afterDataJson: { revisionNumber: revision.revisionNumber, totalAmountInr: revision.totalAmountInr },
    });

    return { success: true, quotation: revision };
  } catch (err: any) {
    console.error('createQuotationRevisionAction error:', err);
    return { success: false, error: err.message || 'Failed to create revision' };
  }
}

/**
 * Duplicate a quotation as a fresh draft
 */
export async function duplicateQuotationAction(id: string, _actorId?: string) {
  try {
    const actor = await requirePermission('quotations.create');
    const loaded = await loadQuotationFull(id);
    if (!loaded.success || !loaded.quotation) {
      return { success: false, error: 'Source quotation not found' };
    }
    const source = loaded.quotation;
    const dbUser = await prisma.user.findUnique({ where: { id: actor.id } });
    if (!dbUser) return { success: false, error: 'Authenticated staff user not found' };

    const dupRef = await generateUniqueQuotationReference('VH-QUO');
    const dupId = `quo-${Date.now()}-${Math.floor(Math.random() * 1000)}`;

    const dbDup = await prisma.quotation.create({
      data: {
        id: dupId,
        quotationReference: dupRef,
        quotationType: source.quotationType || 'PACKAGE',
        version: 1,
        revisionNumber: 0,
        leadId: source.leadId || null,
        customerId: source.customerId,
        createdByUserId: dbUser.id,
        status: 'DRAFT',
        validUntil: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        currency: source.currency || 'INR',
        title: `${source.title} (Copy)`,
        destination: source.destination,
        durationNights: source.durationNights,
        durationDays: source.durationDays,
        travelStartDate: source.travelStartDate ? new Date(source.travelStartDate) : null,
        travelEndDate: source.travelEndDate ? new Date(source.travelEndDate) : null,
        adultsCount: source.adultsCount || 2,
        childrenCount: source.childrenCount || 0,
        roomsCount: source.roomsCount || 1,
        hotelCategory: source.hotelCategory,
        mealPlan: source.mealPlan,
        transportType: source.transportType,
        sourcePackageSlug: source.sourcePackageSlug,
        sourceHotelId: source.sourceHotelId,
        basePriceAmountInr: source.basePriceInr || 0,
        transportAmountInr: source.transportChargesInr || 0,
        extraChargesAmountInr: source.extraChargesInr || 0,
        discountType: source.discountType || 'FIXED',
        discountValue: source.discountValue || 0,
        discountAmountInr: source.discountInr || 0,
        taxPercent: source.taxPercent !== undefined ? source.taxPercent : 5,
        subtotalAmountInr: source.subtotalInr || 0,
        taxAmountInr: source.taxesInr || 0,
        totalAmountInr: source.totalAmountInr || 0,
        termsAndConditions: source.terms,
        customerNotes: source.customerNotes,
        internalNotes: source.internalNotes,
        inclusions: source.inclusions || [],
        exclusions: source.exclusions || [],
        itineraryJson: (source.itineraryDays as any) || undefined,
        hotelDetailsJson: (source.hotelDetails as any) || undefined,
        flightDetailsJson: (source.flightDetails as any) || undefined,
        pricingSnapshotJson: { lineItems: source.lineItems || [] } as any,
      },
    });

    return {
      success: true,
      quotation: {
        ...source,
        id: dbDup.id,
        quotationNumber: dbDup.quotationReference,
        title: dbDup.title,
        status: 'DRAFT' as const,
        createdAt: dbDup.createdAt.toISOString(),
      },
    };
  } catch (err: any) {
    console.error('duplicateQuotationAction error:', err);
    return { success: false, error: err.message || 'Failed to duplicate quotation' };
  }
}

/**
 * Update quotation status (DRAFT, SENT, ACCEPTED, REJECTED, EXPIRED)
 */
export async function updateQuotationStatusAction(
  id: string,
  status: QuotationRecord['status'],
  _actorId?: string,
  notes?: string
) {
  try {
    const actor = await requirePermission('quotations.create');
    const loaded = await loadQuotationFull(id);
    if (!loaded.success || !loaded.quotation) {
      return { success: false, error: 'Quotation not found' };
    }
    const quote = loaded.quotation;

    await prisma.quotation.update({
      where: { id: quote.id },
      data: {
        status: status as any,
        sentAt: status === 'SENT' ? new Date() : undefined,
        customerAcceptedAt: status === 'ACCEPTED' ? new Date() : undefined,
        customerRejectedAt: status === 'REJECTED' ? new Date() : undefined,
        rejectionReason: status === 'REJECTED' && notes ? notes : undefined,
      },
    });

    try {
      crmRepo.updateQuotationStatus(quote.id, status, actor.id, notes);
    } catch {}

    await recordCrmAuditEvent({
      userId: actor.id,
      userEmail: actor.email,
      userName: actor.fullName,
      action: status === 'SENT' ? 'QUOTATION_SENT' : status === 'ACCEPTED' ? 'QUOTATION_ACCEPTED' : 'QUOTATION_STATUS_CHANGE',
      entityType: 'Quotation',
      entityId: quote.id,
      details: `Status of quotation ${quote.quotationNumber} changed to ${status}${notes ? `: ${notes}` : ''}`,
      afterDataJson: { status, quotationReference: quote.quotationNumber },
    });

    return { success: true, quotation: { ...quote, status } };
  } catch (err: any) {
    console.error('updateQuotationStatusAction error:', err);
    return { success: false, error: err.message || 'Failed to update status' };
  }
}

/**
 * Send Quotation Email via Resend with Server-Side Generated PDF Attached
 */
export async function sendQuotationEmailAction(payload: {
  quotationId: string;
  recipientEmail: string;
  subject?: string;
  customMessage?: string;
  selectedAttachmentIds?: string[];
  actorId: string;
}) {
  try {
    const actor = await requirePermission('quotations.send');
    const loaded = await loadQuotationFull(payload.quotationId);
    if (!loaded.success || !loaded.quotation) {
      return { success: false, error: 'Quotation not found' };
    }
    const quote = loaded.quotation;
    const customer = loaded.customer;

    const recipientName = customer?.fullName || quote.customerName || 'Valued Guest';

    const selectedUploadedPdfs = payload.selectedAttachmentIds?.length
      ? await getQuotationAttachmentBuffersByIds(quote.id, payload.selectedAttachmentIds)
      : [];

    // 1. Prepare PDF Data
    const pdfData: QuotationPdfData = {
      quotationNumber: quote.quotationNumber,
      quotationType: (quote.quotationType || 'PACKAGE') as any,
      version: quote.version || 1,
      revisionNumber: quote.revisionNumber,
      title: quote.title,
      createdAt: quote.createdAt,
      validUntil: quote.validUntil,
      createdByName: quote.createdByName,
      customer: {
        fullName: recipientName,
        email: payload.recipientEmail,
        phoneNumber: quote.customerPhone || customer?.phoneNumber || '',
        city: customer?.city,
      },
      destination: quote.destination,
      durationNights: quote.durationNights,
      durationDays: quote.durationDays,
      travelStartDate: quote.travelStartDate,
      travelEndDate: quote.travelEndDate,
      adultsCount: quote.adultsCount || 2,
      childrenCount: quote.childrenCount || 0,
      infantsCount: quote.infantsCount || 0,
      roomsCount: quote.roomsCount || 1,
      currency: quote.currency || 'INR',
      hotelCategory: quote.hotelCategory,
      mealPlan: quote.mealPlan,
      transportType: quote.transportType,
      itineraryDays: quote.itineraryDays,
      hotelDetails: quote.hotelDetails,
      flightDetails: quote.flightDetails,
      packageOptions: (quote as any).packageOptions,
      selectedOptionIndex: (quote as any).selectedOptionIndex ?? null,
      cancellationPolicy: (quote as any).cancellationPolicy || null,
      attachmentFilenames: selectedUploadedPdfs.map((a) => a.filename),
      inclusions: quote.inclusions || [],
      exclusions: quote.exclusions || [],
      basePriceInr: quote.basePriceInr || quote.subtotalInr,
      transportChargesInr: quote.transportChargesInr,
      additionalServicesTotalInr: quote.additionalServicesInr,
      extraChargesInr: quote.extraChargesInr,
      grossSubtotalInr:
        (quote.basePriceInr || quote.subtotalInr) +
        (quote.transportChargesInr || 0) +
        (quote.additionalServicesInr || 0) +
        (quote.extraChargesInr || 0),
      discountType: quote.discountType,
      discountValue: quote.discountValue,
      discountAmountInr: quote.discountInr || 0,
      taxableSubtotalInr: quote.subtotalInr,
      taxPercent: quote.taxPercent !== undefined ? quote.taxPercent : 5,
      taxAmountInr: quote.taxesInr || 0,
      totalPayableAmountInr: quote.totalAmountInr,
      lineItems: quote.lineItems,
      termsAndConditions: quote.terms,
      customerNotes: quote.customerNotes,
    };

    // 2. Generate PDF Buffer & Base64
    const pdfBuffer = generateQuotationPdf(pdfData);
    const pdfBase64 = pdfBuffer.toString('base64');
    const attachmentFilename = `${quote.quotationNumber}.pdf`;

    // 3. Create Immutable Sent Snapshot (in repo + Prisma)
    const snapshot = crmRepo.createQuotationSnapshot(quote.id, pdfBase64, payload.recipientEmail, actor.id);
    let dbSnapshotId: string | null = null;
    try {
      const dbSnap = await prisma.quotationSnapshot.create({
        data: {
          quotationId: quote.id,
          version: quote.version || 1,
          revisionNumber: quote.revisionNumber || 0,
          snapshotDataJson: pdfData as any,
          totalAmountInr: quote.totalAmountInr || 0,
          pdfBase64,
          sentToEmail: payload.recipientEmail,
        },
      });
      dbSnapshotId = dbSnap.id;
    } catch (snapErr) {
      console.warn('[Prisma quotationSnapshot Notice]:', snapErr);
    }

    // 4. Build Email Content
    const emailSubject =
      payload.subject ||
      (quote.quotationType === 'FLIGHT'
        ? `Flight Quotation (${quote.quotationNumber}) – ${quote.title} | Varni Holidays`
        : `Official Travel Proposal (${quote.quotationNumber}) – ${quote.title} | Varni Holidays`);

    const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://varni-holidays.vercel.app';
    const accessToken = createQuotationAccessToken(quote.id);
    const proposalUrl = `${appUrl}/quotation/${quote.id}?token=${accessToken}`;

    const emailHtml = buildQuotationProposalEmailHtml({
      customerName: recipientName,
      quotationNumber: quote.quotationNumber,
      title: quote.title,
      destination: quote.destination,
      totalAmountInr: quote.totalAmountInr,
      validUntil: quote.validUntil,
      customMessage: payload.customMessage,
      proposalUrl,
    });

    // 5. Send via Resend with Generated PDF + Selected Uploaded Supplier PDFs
    const allAttachments = [
      {
        filename: attachmentFilename,
        content: pdfBase64,
      },
      ...selectedUploadedPdfs.map((att) => ({
        filename: att.filename,
        content: att.content,
      })),
    ];

    const sendResult = await sendCustomerEmail({
      to: payload.recipientEmail,
      toName: recipientName,
      subject: emailSubject,
      customHtml: emailHtml,
      quotationRef: quote.quotationNumber,
      attachments: allAttachments,
    });

    // 6. Record Email Log in Database + Repo
    const allAttachmentNames = allAttachments.map((a) => a.filename).join(', ');
    const log = crmRepo.recordQuotationEmailLog({
      quotationId: quote.id,
      snapshotId: snapshot.id,
      recipientEmail: payload.recipientEmail,
      recipientName,
      subject: emailSubject,
      messageBody: payload.customMessage || 'Standard Proposal Email with PDF Attachment',
      status: sendResult.success ? (sendResult.providerStatus === 'SIMULATED' ? 'SIMULATED' : 'SENT') : 'FAILED',
      providerMessageId: sendResult.messageId,
      errorMessage: sendResult.error,
      attachmentFilename: allAttachmentNames,
      sentByUserId: actor.id,
      sentByName: actor.fullName,
    });

    try {
      await prisma.quotationEmailLog.create({
        data: {
          quotationId: quote.id,
          snapshotId: dbSnapshotId,
          recipientEmail: payload.recipientEmail,
          recipientName,
          subject: emailSubject,
          messageBody: payload.customMessage || 'Standard Proposal Email with PDF Attachment',
          status: sendResult.success ? (sendResult.providerStatus === 'SIMULATED' ? 'SIMULATED' : 'SENT') : 'FAILED',
          providerMessageId: sendResult.messageId || null,
          errorMessage: sendResult.error || null,
          attachmentFilename: allAttachmentNames,
        },
      });
    } catch (logErr) {
      console.warn('[Prisma quotationEmailLog Notice]:', logErr);
    }

    // 7. Transition status to SENT ONLY if email send succeeded
    if (quote.status === 'DRAFT' && sendResult.success) {
      try {
        crmRepo.updateQuotationStatus(quote.id, 'SENT', actor.id, `Dispatched via email to ${payload.recipientEmail}`);
      } catch {}
      try {
        await prisma.quotation.update({
          where: { id: quote.id },
          data: { status: 'SENT', sentAt: new Date() },
        });
      } catch {}

      // Idempotent CRM follow-up automation (+48h after quotation sent)
      if (quote.leadId) {
        try {
          const existingFollowUp = await prisma.followUp.findFirst({
            where: {
              leadId: quote.leadId,
              status: 'PENDING',
              title: { contains: quote.quotationNumber },
            },
            select: { id: true },
          });
          if (!existingFollowUp) {
            await prisma.followUp.create({
              data: {
                leadId: quote.leadId,
                customerId: quote.customerId,
                userId: actor.id,
                title: `Quotation follow-up: ${quote.quotationNumber}`,
                notes: `Follow up with client on ${quote.title} sent to ${payload.recipientEmail}.`,
                dueDate: new Date(Date.now() + 48 * 60 * 60 * 1000),
                priority: 'HIGH',
                status: 'PENDING',
              },
            });
          }
        } catch {}
      }
    }

    return {
      success: sendResult.success,
      providerStatus: sendResult.providerStatus,
      messageId: sendResult.messageId,
      emailLog: log,
      error: sendResult.error,
    };
  } catch (err: any) {
    console.error('sendQuotationEmailAction error:', err);
    return {
      success: false,
      error: err.message || 'Failed to dispatch quotation email',
    };
  }
}

/**
 * Search CRM Customers and Enquiries for quick selection in quotation form
 */
export async function searchCrmCustomersAndLeadsAction(query: string) {
  try {
    await requirePermission('quotations.view');
    const res = await searchCustomersAndLeadsFromDbAndRepo(query);
    return {
      success: true,
      customers: res.customers,
      leads: res.leads,
    };
  } catch (err: any) {
    console.error('searchCrmCustomersAndLeadsAction error:', err);
    return { success: false, customers: [], leads: [] };
  }
}

/**
 * Return Tour Packages Catalogue
 */
export async function getPackageCatalogueAction() {
  try {
    const dbPackages = await prisma.package.findMany({
      where: { isDeleted: false, status: 'PUBLISHED' },
      include: {
        itineraries: { orderBy: { dayNumber: 'asc' } },
        variants: { where: { isActive: true }, orderBy: { sortOrder: 'asc' } },
        accommodations: { orderBy: { sortOrder: 'asc' } },
        departures: { where: { isActive: true }, orderBy: { departureDate: 'asc' } },
      },
      orderBy: [{ featured: 'desc' }, { updatedAt: 'desc' }],
    });

    const dbMapped = dbPackages.map((p) => {
      const defaultVar = p.variants.find((v) => v.isDefault) || p.variants[0];
      const basePrice =
        Number(
          defaultVar?.adultPrice ??
            defaultVar?.twinSharingPrice ??
            defaultVar?.startingPrice ??
            defaultVar?.groupPrice ??
            p.startingPrice ??
            0
        ) || 0;

      const transport = (p.transportSummaryJson as any) || {};
      const meals = (p.mealPlanSummaryJson as any) || {};
      const policies = (p.policiesJson as any) || {};

      return {
        id: p.id,
        slug: p.slug,
        title: p.title,
        destination: p.destination,
        durationNights: p.durationNights,
        durationDays: p.durationDays,
        overview: p.overview,
        defaultPriceInr: basePrice,
        currency: p.currency || 'INR',
        hotelTiersAvailable:
          p.variants.length > 0 ? p.variants.map((v) => v.name) : ['Standard', 'Deluxe', 'Premium'],
        vehicleTypesAvailable: [transport.vehicleCategory || 'Private AC Vehicle'].filter(Boolean),
        inclusions: p.inclusions || [],
        exclusions: p.exclusions || [],
        itineraryDays: p.itineraries.map((d) => ({
          dayNumber: d.dayNumber,
          title: d.title,
          description: d.description,
          meals: d.mealsIncluded || '',
          stayDestination: d.stayDestination || '',
        })),
        // Rich Phase 1+2 fields for auto-population & multi-option generation
        variants: p.variants.map((v) => ({
          id: v.id,
          name: v.name,
          pricingMode: v.pricingMode,
          adultPrice: v.adultPrice ? Number(v.adultPrice) : null,
          childPrice: v.childPrice ? Number(v.childPrice) : null,
          twinSharingPrice: v.twinSharingPrice ? Number(v.twinSharingPrice) : null,
          startingPrice: v.startingPrice ? Number(v.startingPrice) : null,
          groupPrice: v.groupPrice ? Number(v.groupPrice) : null,
          taxPercent: v.taxPercent ? Number(v.taxPercent) : 5,
          hotelCategory: v.hotelCategory || '',
          hotelNames: v.hotelNames || [],
          roomType: v.roomType || '',
          transportType: v.transportType || transport.vehicleCategory || '',
          mealPlan: v.mealPlan || meals.customArrangements || '',
          inclusions: v.inclusions || [],
          exclusions: v.exclusions || [],
          additionalServices: v.additionalServices || [],
          notes: v.notes || '',
        })),
        accommodations: p.accommodations.map((a) => ({
          hotelName: a.hotelName,
          destination: a.destination,
          starRating: a.starRating || '',
          roomType: a.roomType || '',
          nightsCount: a.nightsCount,
          mealPlan: a.mealPlan || '',
        })),
        departures: p.departures.map((d) => ({
          id: d.id,
          departureType: d.departureType,
          departureDate: d.departureDate ? d.departureDate.toISOString().slice(0, 10) : null,
          returnDate: d.returnDate ? d.returnDate.toISOString().slice(0, 10) : null,
          label: d.label || '',
          availableSeats: d.availableSeats,
          priceOverride: d.priceOverride ? Number(d.priceOverride) : null,
        })),
        transportType: transport.vehicleCategory || transport.transportType || '',
        mealPlan: meals.customArrangements || (meals.allMeals ? 'APAI (All Meals)' : meals.breakfast && meals.dinner ? 'MAPAI' : 'CPAI'),
        cancellationPolicy: policies.cancellationPolicy || '',
        termsAndConditions: policies.termsAndConditions || '',
      };
    });

    const dbSlugs = new Set(dbMapped.map((p) => p.slug));
    const legacyFallback = TOUR_PACKAGES_CATALOGUE.filter((p) => !dbSlugs.has(p.slug));
    return { success: true, packages: [...dbMapped, ...legacyFallback] };
  } catch (err: any) {
    console.warn('[getPackageCatalogueAction fallback]:', err?.message);
    return { success: true, packages: TOUR_PACKAGES_CATALOGUE };
  }
}

export async function getLeadForQuotationAction(leadId: string) {
  try {
    await requirePermission('quotations.create');
    const lead = await prisma.lead.findFirst({
      where: { OR: [{ id: leadId }, { referenceId: leadId }], isDeleted: false },
      include: {
        customer: true,
        packageDetail: {
          include: {
            package: {
              include: {
                itineraries: { orderBy: { dayNumber: 'asc' } },
                variants: { where: { isActive: true }, orderBy: { sortOrder: 'asc' } },
                accommodations: { orderBy: { sortOrder: 'asc' } },
                departures: { where: { isActive: true }, orderBy: { departureDate: 'asc' } },
              },
            },
            variant: true,
            departure: true,
          },
        },
      },
    });
    if (!lead) return { success: false, error: 'Lead not found' };
    return { success: true, lead: JSON.parse(JSON.stringify(lead)) };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Unauthorized' };
  }
}

/**
 * Return Hotel Collections Catalogue
 */
export async function getHotelCatalogueAction() {
  return { success: true, hotels: HOTELS_CATALOGUE };
}

