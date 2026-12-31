'use server';

import { revalidatePath } from 'next/cache';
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
import { sendCustomerWhatsAppDocument } from '@/lib/integrations/whatsapp-service';
import { TOUR_PACKAGES_CATALOGUE, HOTELS_CATALOGUE, HotelCatalogueItem, findPackageBySlug, findHotelById } from '@/lib/quotations/catalogue';
import { COMPANY_CONTACT } from '@/lib/config/contact';
import { googleSheetsSync } from '@/lib/integrations/google-sheets';
import { recordCrmAuditEvent } from '@/lib/crm/unified-crm-service';
import { requirePermission } from '@/lib/auth/rbac';
import { createQuotationAccessToken } from '@/lib/quotations/access-token';
import { ensureKailashPackageInDb } from '@/lib/packages/kailash-db-sync';
import { checkRateLimit } from '@/lib/auth/rate-limit';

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
        include: {
          customer: { select: { id: true, fullName: true, phoneNumber: true, email: true } },
          createdByUser: { select: { id: true, fullName: true, email: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 200,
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
  currencyOverrideReason?: string;
  exchangeRateUsed?: number;
  quotationDate?: string;
  hotelCategory?: string;
  mealPlan?: string;
  transportType?: string;
  sourcePackageSlug?: string;
  sourceHotelId?: string;
  packageId?: string;
  packageVariantId?: string;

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
    if (!customerId && process.env.VERCEL !== '1') {
      try {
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
      } catch {}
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
    let originalEnquiryCurrency: string | null = null;
    if (payload.leadId) {
      const dbLead = await prisma.lead.findUnique({
        where: { id: payload.leadId },
        include: { packageDetail: { select: { currency: true } } },
      });
      if (dbLead) {
        validLeadId = dbLead.id;
        originalEnquiryCurrency = dbLead.packageDetail?.currency || null;
      }
    }

    const effectiveCurrency = normalizedFlight
      ? normalizedFlight.flightDetails.currency
      : (payload.currency || originalEnquiryCurrency || 'INR').toUpperCase();

    const isCurrencyOverride =
      Boolean(originalEnquiryCurrency) &&
      effectiveCurrency !== originalEnquiryCurrency;

    if (isCurrencyOverride && !payload.currencyOverrideReason?.trim()) {
      throw new Error(
        `Changing quotation currency from enquiry currency (${originalEnquiryCurrency}) to ${effectiveCurrency} requires an explicit reason.`
      );
    }

    const quoteId = `quo-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    let resolvedPackageId = payload.packageId || null;
    if (!resolvedPackageId && payload.sourcePackageSlug) {
      const matchedPkg = await prisma.package.findFirst({
        where: { slug: payload.sourcePackageSlug, isDeleted: false },
        select: { id: true },
      });
      resolvedPackageId = matchedPkg?.id || null;
    }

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
            currency: effectiveCurrency,
            originalEnquiryCurrency: originalEnquiryCurrency || undefined,
            currencyOverrideReason: isCurrencyOverride ? payload.currencyOverrideReason?.trim() : undefined,
            currencyOverriddenByUserId: isCurrencyOverride ? dbUser.id : undefined,
            currencyOverriddenAt: isCurrencyOverride ? new Date() : undefined,
            exchangeRateUsed: isCurrencyOverride && payload.exchangeRateUsed ? payload.exchangeRateUsed : undefined,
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
            packageId: resolvedPackageId,
            packageVariantId: payload.packageVariantId || null,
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

    const quote: QuotationRecord = {
      id: dbQuo.id,
      quotationNumber: dbQuo.quotationReference,
      quotationType: (dbQuo.quotationType || payload.quotationType || 'PACKAGE') as any,
      version: dbQuo.version || 1,
      revisionNumber: dbQuo.revisionNumber || 0,
      leadId: validLeadId || '',
      leadReferenceId: undefined,
      customerId: dbCust.id,
      customerName: payload.customerName,
      customerEmail: payload.customerEmail || null,
      customerPhone: payload.customerPhone,
      createdByUserId: dbUser.id,
      createdByName: actor.fullName,
      status: 'DRAFT',
      title: payload.title,
      destination: finalDestination,
      durationNights: payload.durationNights,
      durationDays: payload.durationDays,
      travelStartDate: payload.travelStartDate || null,
      travelEndDate: payload.travelEndDate || null,
      adultsCount: normalizedFlight ? normalizedFlight.flightDetails.adultsCount : calc.adultsCount,
      childrenCount: normalizedFlight ? normalizedFlight.flightDetails.childrenCount : calc.childrenCount,
      infantsCount: normalizedFlight ? normalizedFlight.flightDetails.infantsCount : (payload.infantsCount || 0),
      roomsCount: calc.roomsCount,
      currency: effectiveCurrency,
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
      createdAt: dbQuo.createdAt.toISOString(),
    };

    if (process.env.VERCEL !== '1') {
      try {
        crmRepo.createQuotation({
          ...quote,
          leadReferenceId: quote.leadReferenceId || undefined,
        });
      } catch (repoErr) {
        console.warn('[createQuotationAction] local crmRepo notice:', repoErr);
      }
    }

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
      return { success: false, error: loaded.error || 'Quotation not found' };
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
      return { success: false, error: loaded.error || 'Quotation not found' };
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
    if (!payload?.quotationId || typeof payload.quotationId !== 'string') {
      return { success: false, error: 'Invalid quotation ID' };
    }
    if (!payload?.recipientEmail || !payload.recipientEmail.trim()) {
      return { success: false, error: 'Recipient email address is required' };
    }

    const loaded = await loadQuotationFull(payload.quotationId);
    if (!loaded.success || !loaded.quotation) {
      return { success: false, error: loaded.error || 'Quotation not found' };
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

    // 3. Create Immutable Sent Snapshot in PostgreSQL (authoritative) + optional local dev repo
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
    const dbSnapshotId = dbSnap.id;

    let snapshotIdForRepo = dbSnapshotId;
    if (process.env.VERCEL !== '1') {
      try {
        const snapshot = crmRepo.createQuotationSnapshot(quote.id, pdfBase64, payload.recipientEmail, actor.id);
        snapshotIdForRepo = snapshot.id;
      } catch (repoErr) {
        console.warn('[sendQuotationEmailAction] local crmRepo snapshot notice:', repoErr);
      }
    }

    // 4. Build Email Content
    const emailSubject =
      payload.subject ||
      (quote.quotationType === 'FLIGHT'
        ? `Flight Quotation (${quote.quotationNumber}) – ${quote.title} | Varni Holidays`
        : `Official Travel Proposal (${quote.quotationNumber}) – ${quote.title} | Varni Holidays`);

    const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://www.varnitours.com';
    const accessToken = createQuotationAccessToken(quote.id);
    const proposalUrl = `${appUrl}/quotation/${quote.id}?token=${accessToken}`;

    const flightSummaryHtml =
      quote.quotationType === 'FLIGHT' && quote.flightDetails?.options?.length
        ? quote.flightDetails.options
            .map((opt, idx) => {
              const isRec = Boolean(
                opt.isRecommended || quote.flightDetails?.recommendedOptionId === opt.id
              );
              const firstSeg = opt.segments?.[0];
              const lastSeg = opt.segments?.[opt.segments.length - 1];
              const route =
                firstSeg && lastSeg ? `${firstSeg.origin} → ${lastSeg.destination}` : quote.destination || '';
              const cur = (quote.currency || 'INR').toUpperCase();
              const optHeader = `${opt.optionLabel || `Option ${idx + 1}`}${isRec ? ' (Recommended)' : ''}: ${
                opt.airlineSummary || firstSeg?.airlineName || 'Flight'
              } | ${route} | ${cur === 'USD' ? '$' : '₹'}${Number(
                opt.pricing?.totalAmountInr || 0
              ).toLocaleString(cur === 'USD' ? 'en-US' : 'en-IN')} ${cur}`;
              const optPolicies = [
                opt.generalPolicies?.trim() ? `General Policies: ${opt.generalPolicies.trim()}` : '',
                opt.cancellationReschedulingDetails?.trim()
                  ? `Cancellation & Rescheduling: ${opt.cancellationReschedulingDetails.trim()}`
                  : '',
              ]
                .filter(Boolean)
                .join('\n');
              return optPolicies ? `${optHeader}\n${optPolicies}` : optHeader;
            })
            .join('\n\n') +
          (quote.flightDetails.cancellationReissueDetails
            ? `\n\nCancellation & Reissue Details:\n${quote.flightDetails.cancellationReissueDetails}`
            : '') +
          `\n\nPayment Condition: 100% advance payment is required before ticket issuance.\nFlight Desk Support: ${COMPANY_CONTACT.flightPhone.display}\nNote: This is a fare quotation only. Airline tickets are not yet booked or confirmed.`
        : '';

    const customerFacingRemarks = [
      quote.customerNotes?.trim() || '',
      quote.flightDetails?.fareRemarks?.trim() || '',
      ...(quote.flightDetails?.options || [])
        .map((opt, idx) =>
          opt.customerRemarks?.trim()
            ? `${opt.optionLabel || `Option ${idx + 1}`}: ${opt.customerRemarks.trim()}`
            : ''
        )
        .filter(Boolean),
    ]
      .filter(Boolean)
      .join('\n');

    const combinedCustomMessage = [payload.customMessage, flightSummaryHtml]
      .filter(Boolean)
      .join('\n\n');

    const emailHtml = buildQuotationProposalEmailHtml({
      customerName: recipientName,
      quotationNumber: quote.quotationNumber,
      title: quote.title,
      destination: quote.destination,
      totalAmountInr: quote.totalAmountInr,
      validUntil: quote.validUntil,
      customMessage: combinedCustomMessage || undefined,
      remarks: customerFacingRemarks || undefined,
      proposalUrl,
      isFlight: quote.quotationType === 'FLIGHT',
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

    // 6. Record Email Log in PostgreSQL (authoritative) + optional local dev repo
    const allAttachmentNames = allAttachments.map((a) => a.filename).join(', ');
    const emailStatus = sendResult.success
      ? sendResult.providerStatus === 'SIMULATED'
        ? 'SIMULATED'
        : 'SENT'
      : 'FAILED';

    const dbEmailLog = await prisma.quotationEmailLog.create({
      data: {
        quotationId: quote.id,
        snapshotId: dbSnapshotId,
        recipientEmail: payload.recipientEmail,
        recipientName,
        subject: emailSubject,
        messageBody: payload.customMessage || 'Standard Proposal Email with PDF Attachment',
        status: emailStatus,
        providerMessageId: sendResult.messageId || null,
        errorMessage: sendResult.error || null,
        attachmentFilename: allAttachmentNames,
      },
    });

    if (process.env.VERCEL !== '1') {
      try {
        crmRepo.recordQuotationEmailLog({
          quotationId: quote.id,
          snapshotId: snapshotIdForRepo,
          recipientEmail: payload.recipientEmail,
          recipientName,
          subject: emailSubject,
          messageBody: payload.customMessage || 'Standard Proposal Email with PDF Attachment',
          status: emailStatus,
          providerMessageId: sendResult.messageId,
          errorMessage: sendResult.error,
          attachmentFilename: allAttachmentNames,
          sentByUserId: actor.id,
          sentByName: actor.fullName,
        });
      } catch (repoErr) {
        console.warn('[sendQuotationEmailAction] local crmRepo email log notice:', repoErr);
      }
    }

    // 7. Transition status to SENT & record CRM activity ONLY if email send succeeded
    if (sendResult.success) {
      if (quote.status === 'DRAFT') {
        await prisma.quotation.update({
          where: { id: quote.id },
          data: { status: 'SENT', sentAt: new Date() },
        });
        if (process.env.VERCEL !== '1') {
          try {
            crmRepo.updateQuotationStatus(quote.id, 'SENT', actor.id, `Dispatched via email`);
          } catch {}
        }
      }

      await recordCrmAuditEvent({
        userId: actor.id,
        userEmail: actor.email,
        userName: actor.fullName,
        action: 'QUOTATION_SENT',
        entityType: 'Quotation',
        entityId: quote.id,
        details: `Quotation ${quote.quotationNumber} sent via email (${emailStatus})`,
        afterDataJson: { status: 'SENT', quotationReference: quote.quotationNumber },
      });

      if (quote.leadId) {
        await prisma.leadActivity.create({
          data: {
            leadId: quote.leadId,
            userId: actor.id,
            activityType: 'EMAIL',
            summary: `Quotation ${quote.quotationNumber} sent`,
            details: `Proposal "${quote.title}" (${quote.quotationNumber}) dispatched with PDF attachment.`,
          },
        }).catch(() => {});
      }
    }

    return {
      success: sendResult.success,
      providerStatus: sendResult.providerStatus,
      messageId: sendResult.messageId,
      emailLog: {
        ...dbEmailLog,
        sentAt: dbEmailLog.sentAt.toISOString(),
      },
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

function mapDbPackageToCatalogueItem(pkg: any) {
  const variants = Array.isArray(pkg.variants) ? pkg.variants : [];
  const defaultVariant = variants.find((v: any) => v.isDefault) || variants[0] || null;
  const startingPriceNum = Number(
    defaultVariant?.startingPrice ?? defaultVariant?.adultPrice ?? pkg.startingPrice ?? 0
  );
  const mealSummary = pkg.mealPlanSummaryJson as { plan?: string; details?: string } | null;
  const transportSummary = pkg.transportSummaryJson as { modes?: string[] } | null;

  return {
    id: pkg.id,
    slug: pkg.slug,
    title: pkg.title,
    destination: pkg.destination,
    region: pkg.region,
    tourType: pkg.tourType || 'PERSONAL',
    category: pkg.category || 'Holiday Package',
    durationNights: pkg.durationNights,
    durationDays: pkg.durationDays,
    overview: pkg.overview || pkg.shortDescription || '',
    shortDescription: pkg.shortDescription || null,
    highlights: Array.isArray(pkg.highlights) ? pkg.highlights : [],
    bestTravelSeason: pkg.bestTravelSeason || null,
    pickupLocation: pkg.pickupLocation || '',
    dropLocation: pkg.dropLocation || '',
    defaultPriceInr: Number.isFinite(startingPriceNum) ? startingPriceNum : 0,
    currency: pkg.currency || 'INR',
    hotelCategory: defaultVariant?.hotelCategory || null,
    mealPlan:
      defaultVariant?.mealPlan ||
      (mealSummary?.details ? `${mealSummary.plan || ''} (${mealSummary.details})`.trim() : mealSummary?.plan || null),
    transportType:
      defaultVariant?.transportType ||
      (Array.isArray(transportSummary?.modes) && transportSummary.modes.length > 0
        ? transportSummary.modes.join(' / ')
        : null),
    hotelTiersAvailable: variants
      .map((v: any) => v.hotelCategory || v.name)
      .filter((x: unknown): x is string => Boolean(x)),
    vehicleTypesAvailable: Array.isArray(transportSummary?.modes) ? transportSummary.modes : [],
    inclusions: Array.isArray(pkg.inclusions) ? pkg.inclusions : [],
    exclusions: Array.isArray(pkg.exclusions) ? pkg.exclusions : [],
    importantNotes: Array.isArray(pkg.importantNotes) ? pkg.importantNotes : [],
    packageOptions: variants.map((v: any) => ({
      id: v.id,
      name: v.name,
      code: v.code,
      currency: v.currency || pkg.currency || 'INR',
      startingPriceInr: Number(v.startingPrice ?? v.adultPrice ?? pkg.startingPrice ?? 0),
      hotelCategory: v.hotelCategory || null,
      mealPlan: v.mealPlan || null,
      transportType: v.transportType || null,
      hotelNames: Array.isArray(v.hotelNames) ? v.hotelNames : [],
      inclusions: Array.isArray(v.inclusions) ? v.inclusions : [],
      exclusions: Array.isArray(v.exclusions) ? v.exclusions : [],
      itineraryDays: Array.isArray(v.itineraryOverridesJson) ? v.itineraryOverridesJson : undefined,
      notes: v.notes || null,
    })),
    accommodations: Array.isArray(pkg.accommodations)
      ? pkg.accommodations.map((a: any) => ({
          hotelName: a.hotelName,
          destination: a.destination,
          nightsCount: a.nightsCount,
          mealPlan: a.mealPlan || null,
        }))
      : [],
    itineraryDays: Array.isArray(pkg.itineraries)
      ? pkg.itineraries.map((d: any) => ({
          dayNumber: d.dayNumber,
          title: d.title,
          description: d.description,
          meals: d.mealsIncluded || '',
          stayDestination: d.stayDestination || d.overnightStay || d.destination || '',
        }))
      : [],
  };
}

/**
 * Return Tour Packages Catalogue dynamically from PostgreSQL (published & non-deleted)
 */
export async function getPackageCatalogueAction() {
  try {
    await ensureKailashPackageInDb();
    const dbPackages = await prisma.package.findMany({
      where: {
        status: 'PUBLISHED',
        isDeleted: false,
      },
      orderBy: [{ featured: 'desc' }, { updatedAt: 'desc' }],
      include: {
        variants: {
          where: { isActive: true },
          orderBy: { sortOrder: 'asc' },
        },
        itineraries: {
          orderBy: { dayNumber: 'asc' },
        },
        accommodations: {
          orderBy: { sortOrder: 'asc' },
        },
      },
    });

    return {
      success: true,
      packages: dbPackages.map(mapDbPackageToCatalogueItem),
    };
  } catch (err: any) {
    console.error('[getPackageCatalogueAction] Failed to load DB packages:', err);
    return {
      success: false,
      packages: [],
      error: err?.message || 'Failed to load package catalogue',
    };
  }
}

/**
 * Fetch a single published catalogue package by id or slug (for async autofill without page refresh)
 */
export async function getPackageCatalogueItemAction(idOrSlug: string) {
  try {
    if (!idOrSlug?.trim()) {
      return { success: false, error: 'Package identifier is required' };
    }
    await ensureKailashPackageInDb();
    const pkg = await prisma.package.findFirst({
      where: {
        status: 'PUBLISHED',
        isDeleted: false,
        OR: [{ id: idOrSlug }, { slug: idOrSlug }],
      },
      include: {
        variants: {
          where: { isActive: true },
          orderBy: { sortOrder: 'asc' },
        },
        itineraries: {
          orderBy: { dayNumber: 'asc' },
        },
        accommodations: {
          orderBy: { sortOrder: 'asc' },
        },
      },
    });

    if (!pkg) {
      return { success: false, error: 'Published catalogue package not found' };
    }

    return {
      success: true,
      package: mapDbPackageToCatalogueItem(pkg),
    };
  } catch (err: any) {
    console.error('[getPackageCatalogueItemAction] Failed to fetch package:', err);
    return {
      success: false,
      error: err?.message || 'Failed to load package details',
    };
  }
}

const MANUAL_HOTEL_SETTING_KEY = 'MANUAL_HOTEL_CATALOGUE_OVERRIDES';

async function loadMergedHotelsCatalogue(): Promise<HotelCatalogueItem[]> {
  try {
    const row = await prisma.systemSetting.findUnique({
      where: { key: MANUAL_HOTEL_SETTING_KEY },
    });
    if (!row?.value) return HOTELS_CATALOGUE;
    const customList = JSON.parse(row.value);
    if (!Array.isArray(customList)) return HOTELS_CATALOGUE;

    const mergedMap = new Map<string, HotelCatalogueItem>();
    for (const h of HOTELS_CATALOGUE) {
      mergedMap.set(h.id, h);
    }
    for (const c of customList) {
      if (c?.id && c?.name) {
        mergedMap.set(c.id, c);
      }
    }
    return Array.from(mergedMap.values());
  } catch (err) {
    console.warn('[loadMergedHotelsCatalogue] Fallback to static catalogue:', err);
    return HOTELS_CATALOGUE;
  }
}

/**
 * Return Hotel Collections Catalogue (Static + Persisted Manual Hotels/Updates)
 */
export async function getHotelCatalogueAction() {
  const hotels = await loadMergedHotelsCatalogue();
  return { success: true, hotels };
}

/**
 * Save or update a manual hotel in PostgreSQL SystemSetting so new hotels and
 * updated hotel/resort names & locations persist across reloads and quotations.
 */
export async function saveManualHotelAction(input: {
  id?: string;
  name: string;
  location: string;
  tier?: string;
  roomType?: string;
  basePricePerNightInr?: number;
  checkInTime?: string;
  checkOutTime?: string;
  perks?: string[];
}) {
  try {
    await requirePermission('quotations.create');
    const cleanName = (input.name || '').trim();
    const cleanLocation = (input.location || '').trim();
    if (!cleanName || !cleanLocation) {
      return { success: false, error: 'Hotel name and location are required.' };
    }

    const existingMerged = await loadMergedHotelsCatalogue();
    const normKey = `${cleanName.toLowerCase()}::${cleanLocation.toLowerCase()}`;
    const existingMatch =
      (input.id ? existingMerged.find((h) => h.id === input.id) : undefined) ||
      existingMerged.find((h) => `${h.name.toLowerCase()}::${h.location.toLowerCase()}` === normKey);

    const targetId = existingMatch?.id || `hotel-manual-${Date.now()}`;
    const roomLabel = (input.roomType || '').trim() || existingMatch?.roomTypes?.[0]?.name || 'Deluxe Room';
    const baseRate = Math.max(0, Number(input.basePricePerNightInr ?? existingMatch?.roomTypes?.[0]?.basePricePerNightInr ?? 0));

    const updatedItem: HotelCatalogueItem = {
      id: targetId,
      name: cleanName,
      location: cleanLocation,
      tier: input.tier || existingMatch?.tier || 'Custom / Partner Property',
      rating: existingMatch?.rating || 4,
      description: existingMatch?.description || `${cleanName} — ${cleanLocation}`,
      roomTypes: [
        {
          name: roomLabel,
          basePricePerNightInr: baseRate,
          description: `${roomLabel} accommodation`,
        },
        ...(existingMatch?.roomTypes?.slice(1) || []),
      ],
      mealPlansAvailable: existingMatch?.mealPlansAvailable || [
        { code: 'CP', label: 'CP (Bed & Breakfast)', pricePerPersonInr: 0 },
        { code: 'MAP', label: 'MAP (Breakfast & Dinner)', pricePerPersonInr: 0 },
      ],
      checkInTime: input.checkInTime || existingMatch?.checkInTime || '02:00 PM',
      checkOutTime: input.checkOutTime || existingMatch?.checkOutTime || '11:00 AM',
      perks: input.perks && input.perks.length > 0 ? input.perks : existingMatch?.perks || [],
    };

    const existingRow = await prisma.systemSetting.findUnique({
      where: { key: MANUAL_HOTEL_SETTING_KEY },
    });
    const overrides: HotelCatalogueItem[] = existingRow?.value ? JSON.parse(existingRow.value) : [];
    const filtered = Array.isArray(overrides) ? overrides.filter((h) => h.id !== targetId) : [];
    filtered.unshift(updatedItem);

    await prisma.systemSetting.upsert({
      where: { key: MANUAL_HOTEL_SETTING_KEY },
      update: {
        value: JSON.stringify(filtered),
        description: 'Manual and updated hotels for quotation builder',
      },
      create: {
        key: MANUAL_HOTEL_SETTING_KEY,
        value: JSON.stringify(filtered),
        description: 'Manual and updated hotels for quotation builder',
        isPublic: false,
      },
    });

    revalidatePath('/admin/quotations/create');
    const hotels = await loadMergedHotelsCatalogue();
    return { success: true, hotel: updatedItem, hotels };
  } catch (err: any) {
    console.error('[saveManualHotelAction] Error:', err);
    return { success: false, error: err?.message || 'Failed to save hotel.' };
  }
}

/**
 * Generate the Quotation PDF and send it as an actual WhatsApp document attachment via Meta Cloud API.
 */
export async function sendQuotationWhatsAppPdfAction(quotationId: string) {
  try {
    const actor = await requirePermission('quotations.send');
    const loaded = await loadQuotationFull(quotationId);
    if (!loaded.success || !loaded.quotation) {
      return { success: false, error: loaded.error || `Quotation not found: ${quotationId}` };
    }

    const quote = loaded.quotation;
    const customer = loaded.customer;
    const lead = loaded.lead;
    const recipientPhone = (customer?.phoneNumber || quote.customerPhone || '').trim();
    const countryCode = customer?.phoneCountryCode || '+91';
    const recipientName = customer?.fullName || quote.customerName || 'Valued Guest';

    // 1. Validate customer phone number
    if (!recipientPhone || recipientPhone.replace(/\D/g, '').length < 8) {
      return {
        success: false,
        blockedReason: 'INVALID_PHONE',
        error: 'Valid customer WhatsApp phone number is missing or invalid.',
      };
    }

    // 2. Check explicit WhatsApp consent (Scenario C: Block automated WhatsApp if not opted in)
    const hasWhatsappConsent = Boolean(customer?.whatsappConsent || lead?.whatsappConsent);
    if (!hasWhatsappConsent) {
      return {
        success: false,
        blockedReason: 'NO_CONSENT',
        error:
          'WhatsApp blocked: Customer has not opted in to WhatsApp communication. Use "Send via Email" or record explicit customer consent first.',
      };
    }

    // 3. Duplicate send protection (prevent double-click duplicate PDFs)
    const dupGuard = await checkRateLimit(`wa:quot-pdf:${quote.id}`, 1, 30, { failClosed: false });
    if (!dupGuard.allowed) {
      return {
        success: false,
        blockedReason: 'DUPLICATE',
        error: 'Duplicate send prevented: This quotation PDF was just sent. Please wait 30 seconds before retrying.',
      };
    }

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
        email: customer?.email || quote.customerEmail,
        phoneNumber: recipientPhone,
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

    const pdfBuffer = generateQuotationPdf(pdfData);
    const typeSlug =
      quote.quotationType === 'FLIGHT'
        ? 'Flight'
        : quote.quotationType === 'HOTEL'
        ? 'Hotel'
        : quote.quotationType === 'CUSTOM'
        ? 'Custom'
        : 'Package';
    const safeRef = quote.quotationNumber.replace(/[^A-Za-z0-9_-]/g, '-');
    const filename = `Varni-${typeSlug}-Quotation-${safeRef}.pdf`;

    const supportPhone =
      quote.quotationType === 'FLIGHT'
        ? COMPANY_CONTACT.flightPhone.display
        : COMPANY_CONTACT.phone.display;

    const caption = `Namaste ${recipientName} Ji,\n\nPlease find attached your official Varni Holidays ${typeSlug} Quotation (${quote.quotationNumber}) for *${quote.title}*.\n\nFor assistance, call ${supportPhone}.`;

    // Check if customer has an active 24h inbound WhatsApp session window
    const digitsOnly = recipientPhone.replace(/\D/g, '');
    const last10 = digitsOnly.length >= 10 ? digitsOnly.slice(-10) : digitsOnly;
    const twentyFourHoursAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const [recentInbound, recentConv] = last10
      ? await Promise.all([
          prisma.whatsAppWebhookEvent.findFirst({
            where: {
              eventType: 'message',
              fromPhone: { endsWith: last10 },
              createdAt: { gte: twentyFourHoursAgo },
            },
            select: { id: true },
          }),
          prisma.whatsAppConversation.findFirst({
            where: {
              customerPhone: { endsWith: last10 },
              lastCustomerMessageAt: { gte: twentyFourHoursAgo },
            },
            select: { id: true },
          }),
        ])
      : [null, null];

    const hasActive24hWindow = Boolean(recentInbound || recentConv);

    const waResult = await sendCustomerWhatsAppDocument({
      phoneNumber: recipientPhone,
      countryCode,
      recipientName,
      fileBuffer: pdfBuffer,
      filename,
      caption,
      hasActive24hWindow,
      templateFallback: {
        name: process.env.WHATSAPP_QUOTATION_TEMPLATE_NAME || 'varni_quotation_pdf',
        languageCode: 'en',
        bodyParams: [
          recipientName,
          quote.quotationNumber,
          quote.title || `${typeSlug} Quotation`,
          supportPhone,
        ],
      },
    });

    if (!waResult.success || waResult.deliveryStatus !== 'PROVIDER_ACCEPTED') {
      return {
        success: false,
        blockedReason: waResult.deliveryMethod === 'TEMPLATE' ? 'TEMPLATE_NOT_READY' : 'API_ERROR',
        error: waResult.error || 'WhatsApp API did not confirm delivery of the PDF document.',
      };
    }

    if (quote.status === 'DRAFT') {
      await prisma.quotation.updateMany({
        where: { id: quote.id, status: 'DRAFT' },
        data: { status: 'SENT' },
      });
    }

    // 7. Save CRM Communication History & Delivery Tracking (WhatsAppConversation + WhatsAppMessage + CustomerUpdate + LeadActivity)
    const sentAtNow = new Date();
    const methodLabel = waResult.deliveryMethod === 'TEMPLATE' ? 'TEMPLATE' : 'SESSION';

    if (customer?.id) {
      await prisma.customerUpdate.create({
        data: {
          customerId: customer.id,
          leadId: quote.leadId || null,
          sentByUserId: actor.id,
          category: 'QUOTATION_PDF',
          channel: 'WHATSAPP',
          status: 'SENT',
          subject: `Quotation PDF (${quote.quotationNumber})`,
          messageContent: caption,
          templateCode: waResult.templateName || 'SESSION_DOCUMENT',
          providerName: 'META_WHATSAPP',
          providerMessageId: waResult.messageId,
          sendInitiatedAt: sentAtNow,
          sentAt: sentAtNow,
          providerResponseJson: {
            quotationId: quote.id,
            quotationNumber: quote.quotationNumber,
            method: methodLabel,
            templateName: waResult.templateName || null,
            filename,
            recipientPhone: waResult.recipientPhone,
          },
        },
      });
    }

    try {
      const conv = await prisma.whatsAppConversation.upsert({
        where: { customerPhone: waResult.recipientPhone },
        update: {
          customerName: recipientName,
          ...(customer?.id ? { customerId: customer.id } : {}),
          ...(quote.leadId ? { leadId: quote.leadId } : {}),
        },
        create: {
          customerPhone: waResult.recipientPhone,
          customerName: recipientName,
          customerId: customer?.id || null,
          leadId: quote.leadId || null,
          status: 'HUMAN_ACTIVE',
        },
      });

      await prisma.whatsAppMessage.create({
        data: {
          conversationId: conv.id,
          metaMessageId: waResult.messageId,
          direction: 'OUTBOUND',
          senderType: 'HUMAN_AGENT',
          senderId: actor.id,
          senderName: actor.fullName,
          messageType: methodLabel === 'TEMPLATE' ? 'template' : 'document',
          content: `[Quotation PDF] ${filename} (${quote.quotationNumber})`,
          mediaType: 'application/pdf',
          status: 'SENT',
          interactiveData: {
            quotationId: quote.id,
            quotationNumber: quote.quotationNumber,
            method: methodLabel,
            templateName: waResult.templateName || null,
          },
          timestamp: sentAtNow,
        },
      });
    } catch (waLogErr) {
      console.warn('[sendQuotationWhatsAppPdfAction] Non-fatal WhatsAppMessage log warning:', waLogErr);
    }

    if (quote.leadId) {
      await prisma.leadActivity.create({
        data: {
          leadId: quote.leadId,
          userId: actor.id,
          activityType: 'WHATSAPP',
          summary: `Quotation PDF Accepted by Meta (${methodLabel}: ${quote.quotationNumber})`,
          details: `PDF ${filename} queued via ${methodLabel}${waResult.templateName ? ` (${waResult.templateName})` : ''} to +${waResult.recipientPhone} (Msg ID: ${waResult.messageId}).`,
        },
      });
    }

    return {
      success: true,
      messageId: waResult.messageId,
      recipientPhone: waResult.recipientPhone,
      filename,
      method: methodLabel,
      templateName: waResult.templateName,
    };
  } catch (err: any) {
    console.error('[sendQuotationWhatsAppPdfAction Error]:', err);
    return {
      success: false,
      error: err?.message || 'Failed to send quotation PDF via WhatsApp.',
    };
  }
}

/**
 * Allows an authorized employee to record verified customer WhatsApp consent (e.g. phone/in-person opt-in).
 */
export async function grantCustomerWhatsAppConsentAction(customerId: string, leadId?: string) {
  try {
    const actor = await requirePermission('quotations.send');
    if (!customerId) return { success: false, error: 'Customer ID is required.' };
    const now = new Date();
    await prisma.customer.update({
      where: { id: customerId },
      data: {
        whatsappConsent: true,
        whatsappConsentAt: now,
        whatsappConsentSource: `ADMIN_VERIFIED:${actor.fullName}`,
      },
    });
    if (leadId) {
      await prisma.lead.update({
        where: { id: leadId },
        data: {
          whatsappConsent: true,
          whatsappConsentAt: now,
        },
      }).catch(() => {});
      await prisma.leadActivity.create({
        data: {
          leadId,
          userId: actor.id,
          activityType: 'INTERNAL_NOTE',
          summary: 'WhatsApp Opt-In Consent Verified',
          details: `${actor.fullName} recorded explicit customer WhatsApp communication consent.`,
        },
      }).catch(() => {});
    }
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Failed to update WhatsApp consent.' };
  }
}

/**
 * Fetches CRM WhatsApp delivery logs for a specific quotation (including webhook Sent/Delivered/Read/Failed statuses).
 */
export async function getQuotationWhatsAppLogsAction(quotationId: string) {
  try {
    await requirePermission('quotations.view');
    const updates = await prisma.customerUpdate.findMany({
      where: {
        channel: 'WHATSAPP',
        category: 'QUOTATION_PDF',
      },
      orderBy: { createdAt: 'desc' },
      take: 30,
      include: {
        sentBy: { select: { fullName: true } },
      },
    });
    const matched = updates.filter((u) => {
      const json = (u.providerResponseJson || {}) as any;
      return json.quotationId === quotationId || json.quotationNumber === quotationId;
    });
    const msgIds = matched.map((m) => m.providerMessageId).filter(Boolean) as string[];
    const waMsgs = msgIds.length
      ? await prisma.whatsAppMessage.findMany({
          where: { metaMessageId: { in: msgIds } },
          select: { metaMessageId: true, status: true, errorMessage: true, timestamp: true },
        })
      : [];
    const msgMap = new Map(waMsgs.map((m) => [m.metaMessageId, m]));

    return {
      success: true,
      logs: matched.map((u) => {
        const json = (u.providerResponseJson || {}) as any;
        const waMsg = u.providerMessageId ? msgMap.get(u.providerMessageId) : undefined;
        return {
          id: u.id,
          messageId: u.providerMessageId,
          recipientPhone: json.recipientPhone || '',
          filename: json.filename || '',
          method: json.method || 'SESSION',
          templateName: u.templateCode || json.templateName || null,
          status: waMsg?.status || u.status,
          sentAt: u.sentAt?.toISOString() || u.createdAt.toISOString(),
          deliveredAt: u.deliveredAt?.toISOString() || null,
          failedAt: u.failedAt?.toISOString() || null,
          failureReason: waMsg?.errorMessage || u.failureReason || null,
          sentByName: u.sentBy?.fullName || 'Staff',
        };
      }),
    };
  } catch (err: any) {
    return { success: false, logs: [], error: err?.message };
  }
}

