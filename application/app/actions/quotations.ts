'use server';

import { crmRepo } from '@/lib/crm/store';
import { prisma } from '@/lib/prisma';
import { QuotationRecord } from '@/lib/crm/types';
import { calculateQuotationPricing, QuotationPricingInput } from '@/lib/quotations/pricing';
import type { FlightQuotationDetails } from '@/lib/crm/types';
import {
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
import { DEFAULT_USERS } from '@/lib/auth/session';
import { googleSheetsSync } from '@/lib/integrations/google-sheets';
import { recordCrmAuditEvent } from '@/lib/crm/unified-crm-service';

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
  return loadQuotationFull(id);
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
    const actor = DEFAULT_USERS.find((u) => u.id === payload.actorId) || DEFAULT_USERS[0];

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

    const quote = crmRepo.createQuotation({
      quotationType: payload.quotationType,
      leadId: payload.leadId,
      customerId,
      customerName: payload.customerName,
      customerEmail: payload.customerEmail,
      customerPhone: payload.customerPhone,
      createdByUserId: actor.id,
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
      terms:
        payload.terms ||
        (isFlightQuote
          ? 'Flight Quotation Terms: Airfares & seat availability are dynamic until ticket issuance. 100% payment required prior to PNR ticketing.'
          : 'Standard Varni Holidays Terms: 25% booking advance, 50% upon voucher issuance, balance 7 days prior to travel. Cancellation penalties apply as per hotel & airline policies.'),
      inclusions: payload.inclusions || [],
      exclusions: payload.exclusions || [],
      itineraryDays: payload.itineraryDays || [],
      hotelDetails: payload.hotelDetails,
      flightDetails: normalizedFlight ? normalizedFlight.flightDetails : undefined,
      internalNotes: payload.internalNotes,
      customerNotes: payload.customerNotes,
      lineItems: calc.lineItems,
    });

    // Persist to Neon Postgres Prisma
    try {
      let dbCust = await prisma.customer.findFirst({
        where: {
          OR: [
            { id: customerId },
            { phoneNumber: payload.customerPhone.trim() },
            { phoneNumber: { contains: payload.customerPhone.trim().slice(-10) } },
          ],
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

      let validLeadId: string | null = null;
      if (payload.leadId) {
        const dbLead = await prisma.lead.findUnique({ where: { id: payload.leadId } });
        if (dbLead) validLeadId = dbLead.id;
      }

      if (dbCust && dbUser) {
        await prisma.quotation.create({
          data: {
            id: quote.id,
            quotationReference: quote.quotationNumber,
            quotationType: quote.quotationType || 'PACKAGE',
            version: quote.version || 1,
            revisionNumber: quote.revisionNumber || 0,
            leadId: validLeadId,
            customerId: dbCust.id,
            createdByUserId: dbUser.id,
            status: 'DRAFT',
            validUntil: new Date(validUntilDate),
            title: quote.title,
            destination: quote.destination,
            durationNights: quote.durationNights,
            durationDays: quote.durationDays,
            travelStartDate: quote.travelStartDate ? new Date(quote.travelStartDate) : null,
            travelEndDate: quote.travelEndDate ? new Date(quote.travelEndDate) : null,
            adultsCount: quote.adultsCount || 2,
            childrenCount: quote.childrenCount || 0,
            roomsCount: quote.roomsCount || 1,
            hotelCategory: quote.hotelCategory,
            mealPlan: quote.mealPlan,
            transportType: quote.transportType,
            sourcePackageSlug: quote.sourcePackageSlug,
            sourceHotelId: quote.sourceHotelId,
            basePriceAmountInr: quote.basePriceInr || 0,
            transportAmountInr: quote.transportChargesInr || 0,
            extraChargesAmountInr: quote.extraChargesInr || 0,
            discountType: quote.discountType || 'FIXED',
            discountValue: quote.discountValue || 0,
            discountAmountInr: quote.discountInr || 0,
            taxPercent: quote.taxPercent !== undefined ? quote.taxPercent : 5,
            subtotalAmountInr: quote.subtotalInr || 0,
            taxAmountInr: quote.taxesInr || 0,
            totalAmountInr: quote.totalAmountInr || 0,
            termsAndConditions: quote.terms,
            customerNotes: quote.customerNotes,
            internalNotes: quote.internalNotes,
            inclusions: quote.inclusions || [],
            exclusions: quote.exclusions || [],
            itineraryJson: (quote.itineraryDays as any) || undefined,
            hotelDetailsJson: (quote.hotelDetails as any) || undefined,
            flightDetailsJson: (quote.flightDetails as any) || undefined,
            pricingSnapshotJson: calc as any,
          },
        });
      }
    } catch (dbErr: any) {
      console.warn('[Prisma Quotation Persistence Notice]:', dbErr.message);
    }

    // Immediate Google Sheets Sync
    try {
      googleSheetsSync.appendQuotation({
        quotationReference: quote.quotationNumber,
        leadReference: payload.leadId || quote.leadReferenceId,
        customerName: payload.customerName,
        customerPhone: payload.customerPhone,
        proposalTitle: payload.title,
        totalAmount: calc.totalPayableAmountInr,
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
      details: `Generated quotation ${quote.quotationNumber} for ${payload.customerName} (₹${calc.totalPayableAmountInr.toLocaleString()}).`,
      afterDataJson: { quotationReference: quote.quotationNumber, totalAmount: calc.totalPayableAmountInr },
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
    inclusions?: string[];
    exclusions?: string[];
    itineraryDays?: any[];
    hotelDetails?: any;
    terms?: string;
    internalNotes?: string;
    customerNotes?: string;
    validUntil?: string;
    actorId: string;
  }
) {
  try {
    const existing = crmRepo.getQuotationById(id);
    if (!existing) return { success: false, error: 'Quotation not found' };
    if (existing.status !== 'DRAFT') {
      return {
        success: false,
        error: `Cannot modify a quotation in status "${existing.status}". Create a new revision to preserve history.`,
      };
    }

    const updateData: Partial<QuotationRecord> = {};

    if (payload.title) updateData.title = payload.title;
    if (payload.destination !== undefined) updateData.destination = payload.destination;
    if (payload.durationNights !== undefined) updateData.durationNights = payload.durationNights;
    if (payload.durationDays !== undefined) updateData.durationDays = payload.durationDays;
    if (payload.travelStartDate !== undefined) updateData.travelStartDate = payload.travelStartDate;
    if (payload.travelEndDate !== undefined) updateData.travelEndDate = payload.travelEndDate;
    if (payload.hotelCategory !== undefined) updateData.hotelCategory = payload.hotelCategory;
    if (payload.mealPlan !== undefined) updateData.mealPlan = payload.mealPlan;
    if (payload.transportType !== undefined) updateData.transportType = payload.transportType;
    if (payload.inclusions) updateData.inclusions = payload.inclusions;
    if (payload.exclusions) updateData.exclusions = payload.exclusions;
    if (payload.itineraryDays) updateData.itineraryDays = payload.itineraryDays;
    if (payload.hotelDetails) updateData.hotelDetails = payload.hotelDetails;
    if (payload.terms) updateData.terms = payload.terms;
    if (payload.internalNotes !== undefined) updateData.internalNotes = payload.internalNotes;
    if (payload.customerNotes !== undefined) updateData.customerNotes = payload.customerNotes;
    if (payload.validUntil) updateData.validUntil = payload.validUntil;

    if (payload.pricing) {
      const calc = calculateQuotationPricing(payload.pricing);
      updateData.basePriceInr = calc.basePriceInr;
      updateData.transportChargesInr = calc.transportChargesInr;
      updateData.additionalServicesInr = calc.additionalServicesTotalInr;
      updateData.extraChargesInr = calc.extraChargesInr;
      updateData.discountType = calc.discountType;
      updateData.discountValue = calc.discountValue;
      updateData.discountInr = calc.discountAmountInr;
      updateData.taxPercent = calc.taxPercent;
      updateData.taxesInr = calc.taxAmountInr;
      updateData.subtotalInr = calc.taxableSubtotalInr;
      updateData.totalAmountInr = calc.totalPayableAmountInr;
      updateData.adultsCount = calc.adultsCount;
      updateData.childrenCount = calc.childrenCount;
      updateData.roomsCount = calc.roomsCount;
      updateData.lineItems = calc.lineItems;
    }

    const updated = crmRepo.updateQuotationDraft(id, updateData, payload.actorId);

    // Sync to Google Sheets
    try {
      googleSheetsSync.appendQuotation({
        quotationReference: updated.quotationNumber,
        leadReference: updated.leadId || updated.leadReferenceId,
        customerName: updated.customerName || 'Valued Guest',
        customerPhone: updated.customerPhone || '',
        proposalTitle: updated.title,
        totalAmount: updated.totalAmountInr,
        status: updated.status,
        validUntil: updated.validUntil,
        createdBy: updated.createdByName,
        createdAt: updated.createdAt,
      }).catch((e: any) => console.warn('[Google Sheets Sync Notice]:', e.message));
    } catch {}

    // Audit log
    await recordCrmAuditEvent({
      userId: payload.actorId,
      userEmail: updated.createdByName,
      userName: updated.createdByName,
      action: 'QUOTATION_UPDATED',
      entityType: 'Quotation',
      entityId: updated.id,
      details: `Updated draft quotation ${updated.quotationNumber} (${updated.title})`,
      afterDataJson: { totalAmountInr: updated.totalAmountInr, status: updated.status },
    });

    // Update in Prisma
    try {
      await prisma.quotation.updateMany({
        where: { OR: [{ id: updated.id }, { quotationReference: updated.quotationNumber }] },
        data: {
          title: updated.title,
          destination: updated.destination,
          totalAmountInr: updated.totalAmountInr,
          subtotalAmountInr: updated.subtotalInr,
          adultsCount: updated.adultsCount,
          childrenCount: updated.childrenCount,
          roomsCount: updated.roomsCount,
        },
      });
    } catch {}

    return { success: true, quotation: updated };
  } catch (err: any) {
    console.error('updateQuotationDraftAction error:', err);
    return { success: false, error: err.message || 'Failed to update quotation draft' };
  }
}

/**
 * Create a new revision from a sent quotation
 */
export async function createQuotationRevisionAction(id: string, actorId: string) {
  try {
    const revision = crmRepo.createQuotationRevision(id, actorId);

    // Sync to Google Sheets
    try {
      googleSheetsSync.appendQuotation({
        quotationReference: revision.quotationNumber,
        leadReference: revision.leadId || revision.leadReferenceId,
        customerName: revision.customerName || 'Valued Guest',
        customerPhone: revision.customerPhone || '',
        proposalTitle: revision.title,
        totalAmount: revision.totalAmountInr,
        status: revision.status,
        validUntil: revision.validUntil,
        createdBy: revision.createdByName,
        createdAt: revision.createdAt,
      }).catch((e: any) => console.warn('[Google Sheets Sync Notice]:', e.message));
    } catch {}

    // Audit log
    await recordCrmAuditEvent({
      userId: actorId,
      userEmail: revision.createdByName,
      userName: revision.createdByName,
      action: 'QUOTATION_CREATED',
      entityType: 'Quotation',
      entityId: revision.id,
      details: `Created revision ${revision.quotationNumber} from ${id}`,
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
export async function duplicateQuotationAction(id: string, actorId: string) {
  try {
    const duplicate = crmRepo.duplicateQuotation(id, actorId);
    return { success: true, quotation: duplicate };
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
  actorId: string,
  notes?: string
) {
  try {
    const updated = crmRepo.updateQuotationStatus(id, status, actorId, notes);

    // Sync to Google Sheets
    try {
      googleSheetsSync.appendQuotation({
        quotationReference: updated.quotationNumber,
        leadReference: updated.leadId || updated.leadReferenceId,
        customerName: updated.customerName || 'Valued Guest',
        customerPhone: updated.customerPhone || '',
        proposalTitle: updated.title,
        totalAmount: updated.totalAmountInr,
        status: updated.status,
        validUntil: updated.validUntil,
        createdBy: updated.createdByName,
        createdAt: updated.createdAt,
      }).catch((e: any) => console.warn('[Google Sheets Sync Notice]:', e.message));
    } catch {}

    // Audit log
    await recordCrmAuditEvent({
      userId: actorId,
      userEmail: updated.createdByName,
      userName: updated.createdByName,
      action: status === 'SENT' ? 'QUOTATION_SENT' : status === 'ACCEPTED' ? 'QUOTATION_ACCEPTED' : 'QUOTATION_STATUS_CHANGE',
      entityType: 'Quotation',
      entityId: updated.id,
      details: `Status of quotation ${updated.quotationNumber} changed to ${status}${notes ? `: ${notes}` : ''}`,
      afterDataJson: { status, quotationReference: updated.quotationNumber },
    });

    // Update in Prisma
    try {
      await prisma.quotation.updateMany({
        where: { OR: [{ id: updated.id }, { quotationReference: updated.quotationNumber }] },
        data: {
          status: status as any,
          sentAt: status === 'SENT' ? new Date() : undefined,
          customerAcceptedAt: status === 'ACCEPTED' ? new Date() : undefined,
          customerRejectedAt: status === 'REJECTED' ? new Date() : undefined,
          rejectionReason: status === 'REJECTED' && notes ? notes : undefined,
        },
      });
    } catch {}

    return { success: true, quotation: updated };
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
    const loaded = await loadQuotationFull(payload.quotationId);
    if (!loaded.success || !loaded.quotation) {
      return { success: false, error: 'Quotation not found' };
    }
    const quote = loaded.quotation;
    const customer = loaded.customer;

    const actor = DEFAULT_USERS.find((u) => u.id === payload.actorId) || DEFAULT_USERS[0];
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

    // 3. Create Immutable Sent Snapshot (in repo + Prisma)
    const snapshot = crmRepo.createQuotationSnapshot(quote.id, pdfBase64, payload.recipientEmail, actor.id);

    // 4. Build Email Content
    const emailSubject =
      payload.subject ||
      (quote.quotationType === 'FLIGHT'
        ? `Flight Quotation (${quote.quotationNumber}) – ${quote.title} | Varni Holidays`
        : `Official Travel Proposal (${quote.quotationNumber}) – ${quote.title} | Varni Holidays`);

    const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://varni-holidays.vercel.app';
    const proposalUrl = `${appUrl}/quotation/${quote.id}`;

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
      crmRepo.updateQuotationStatus(quote.id, 'SENT', actor.id, `Dispatched via email to ${payload.recipientEmail}`);
      try {
        await prisma.quotation.updateMany({
          where: { OR: [{ id: quote.id }, { quotationReference: quote.quotationNumber }] },
          data: { status: 'SENT', sentAt: new Date() },
        });
      } catch {}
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
  return { success: true, packages: TOUR_PACKAGES_CATALOGUE };
}

/**
 * Return Hotel Collections Catalogue
 */
export async function getHotelCatalogueAction() {
  return { success: true, hotels: HOTELS_CATALOGUE };
}

