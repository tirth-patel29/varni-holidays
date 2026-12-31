import { prisma } from '@/lib/prisma';
import { PipelineStage, PriorityLevel, InboxChannel, InboxStatus, FollowUpStatus, ServiceType, TaskStatus, Prisma } from '@prisma/client';
import { validatePhoneNumber } from '@/lib/validation/phone';
import { sendCustomerWhatsApp } from '@/lib/integrations/whatsapp-service';
import { googleSheetsSync } from '@/lib/integrations/google-sheets';
import { crmRepo } from './store';
import { createLeadWithUniqueReference } from './reference-generator';
import { notifyVisaSpecialistOnNewEnquiry } from '@/lib/whatsapp/visa-specialist-notify';
import crypto from 'crypto';

export interface UserContext {
  id: string | null;
  fullName: string;
  email: string;
  role: string;
}

/**
 * Safely sanitizes Prisma records with Decimal and non-primitive fields to plain JSON primitives
 */
export function sanitizeRecord<T>(record: T): T {
  if (!record) return record;
  if (Array.isArray(record)) {
    return record.map(sanitizeRecord) as any;
  }
  if (typeof record === 'object' && record !== null) {
    const copy: any = { ...record };
    for (const key of Object.keys(copy)) {
      const val = copy[key];
      if (val instanceof Prisma.Decimal) {
        copy[key] = Number(val);
      } else if (val instanceof Date) {
        copy[key] = val.toISOString();
      } else if (typeof val === 'object' && val !== null) {
        copy[key] = sanitizeRecord(val);
      }
    }
    return copy;
  }
  return record;
}

// =========================================================================
// 1. CUSTOMER FOUNDATION & DEDUPLICATION
// =========================================================================

export interface CreateCustomerInput {
  fullName: string;
  phoneCountryCode?: string;
  phoneNumber: string;
  email?: string | null;
  city?: string;
  state?: string;
  country?: string;
  notes?: string;
  marketingConsent?: boolean;
  preferredChannel?: string;
  preferredAirlines?: string | string[] | null;
  preferredDestinations?: string | string[] | null;
  preferredCabinClass?: string;
  preferredSeat?: string;
  mealPreference?: string;
  budgetRange?: string;
  specialAssistance?: string;
  assignedStaffId?: string;
  internalRemarks?: string | null;
}

function formatStringList(val: any): string | null {
  if (!val) return null;
  if (Array.isArray(val)) return val.filter(Boolean).join(', ');
  return String(val).trim() || null;
}

export function normalizeServiceType(type?: string): ServiceType {
  if (!type) return 'GENERAL';
  const upper = String(type).toUpperCase().trim();
  if (upper === 'FLIGHT' || upper === 'FLIGHTS') return 'FLIGHT';
  if (upper === 'PACKAGE' || upper === 'TOUR_PACKAGE' || upper === 'TOUR' || upper === 'HOLIDAY') return 'PACKAGE';
  if (upper === 'VISA' || upper === 'VISAS') return 'VISA';
  if (upper === 'CUSTOM_HOLIDAY' || upper === 'CUSTOM') return 'CUSTOM_HOLIDAY';
  if (upper === 'TRAVEL_INSURANCE' || upper === 'INSURANCE') return 'TRAVEL_INSURANCE';
  return 'GENERAL';
}

export async function resolveValidUserId(preferredId?: string | null): Promise<string> {
  if (preferredId) {
    const user = await prisma.user.findUnique({
      where: { id: preferredId },
      select: { id: true },
    });
    if (user) return user.id;
  }
  const fallback = await prisma.user.findFirst({
    where: { isDeleted: false },
    select: { id: true },
  });
  return fallback?.id || '3fb5cc1b-4278-4d0b-8715-4356fd8e2f2e';
}

export async function findCustomerDuplicates(phone: string, email?: string | null) {
  const phoneValidation = validatePhoneNumber('+91', phone);
  const normalizedPhone = phoneValidation.isValid && phoneValidation.normalized
    ? phoneValidation.normalized
    : phone.replace(/\D/g, '');

  const normalizedEmail = email?.trim().toLowerCase() || null;

  const whereConditions: any[] = [];
  if (normalizedPhone && normalizedPhone.length >= 7) {
    whereConditions.push({ normalizedPhone: { contains: normalizedPhone.slice(-10) } });
  }
  if (normalizedEmail && normalizedEmail.includes('@')) {
    whereConditions.push({ normalizedEmail });
  }

  if (whereConditions.length === 0) return [];

  const candidates = await prisma.customer.findMany({
    where: {
      isDeleted: false,
      OR: whereConditions,
    },
    include: {
      leads: { select: { id: true, referenceId: true, stage: true } },
      bookings: { select: { id: true, bookingReference: true } },
      flightHolds: { select: { id: true, pnr: true, status: true } },
    },
    take: 5,
  });

  return sanitizeRecord(candidates);
}

export async function createCustomerRecord(input: CreateCustomerInput, staffUser: UserContext) {
  const phoneValidation = validatePhoneNumber(input.phoneCountryCode || '+91', input.phoneNumber);
  const normalizedPhone = phoneValidation.isValid && phoneValidation.normalized
    ? phoneValidation.normalized
    : input.phoneNumber.replace(/\D/g, '');
  const normalizedEmail = input.email ? input.email.trim().toLowerCase() : null;

  // Check for duplicates
  const existingMatches = await findCustomerDuplicates(input.phoneNumber, input.email);
  const hasDuplicate = existingMatches.length > 0;

  const customer = await prisma.customer.create({
    data: {
      fullName: input.fullName.trim(),
      phoneCountryCode: input.phoneCountryCode || '+91',
      phoneNumber: input.phoneNumber.trim(),
      normalizedPhone,
      email: input.email ? input.email.trim() : null,
      normalizedEmail,
      city: input.city?.trim() || null,
      state: input.state?.trim() || null,
      country: input.country || 'India',
      notes: input.notes?.trim() || null,
      marketingConsent: Boolean(input.marketingConsent),
      duplicateWarning: hasDuplicate,
      duplicateNotes: hasDuplicate
        ? `Found ${existingMatches.length} existing record(s) with matching contact credentials.`
        : null,
      preferredChannel: input.preferredChannel || 'WHATSAPP',
      preferredAirlines: formatStringList(input.preferredAirlines),
      preferredDestinations: formatStringList(input.preferredDestinations),
      preferredCabinClass: input.preferredCabinClass || null,
      preferredSeat: input.preferredSeat || null,
      mealPreference: input.mealPreference || null,
      budgetRange: input.budgetRange || null,
      specialAssistance: input.specialAssistance || null,
      assignedStaffId: input.assignedStaffId || null,
      internalRemarks: input.internalRemarks || null,
    },
  });

  return { customer: sanitizeRecord(customer), existingMatches, hasDuplicate };
}

export async function updateCustomerPreferences(
  customerId: string,
  data: Partial<CreateCustomerInput>,
  staffUser: UserContext
) {
  const updatePayload: any = {};
  if (data.fullName !== undefined) updatePayload.fullName = data.fullName.trim();
  if (data.email !== undefined) {
    updatePayload.email = data.email ? data.email.trim() : null;
    updatePayload.normalizedEmail = data.email ? data.email.trim().toLowerCase() : null;
  }
  if (data.phoneNumber !== undefined) {
    updatePayload.phoneNumber = data.phoneNumber.trim();
    const phoneValidation = validatePhoneNumber(data.phoneCountryCode || '+91', data.phoneNumber);
    updatePayload.normalizedPhone = phoneValidation.isValid && phoneValidation.normalized
      ? phoneValidation.normalized
      : data.phoneNumber.replace(/\D/g, '');
  }
  if (data.city !== undefined) updatePayload.city = data.city?.trim() || null;
  if (data.notes !== undefined) updatePayload.notes = data.notes;
  if (data.marketingConsent !== undefined) updatePayload.marketingConsent = Boolean(data.marketingConsent);
  if (data.preferredChannel !== undefined) updatePayload.preferredChannel = data.preferredChannel;
  if (data.preferredAirlines !== undefined) updatePayload.preferredAirlines = formatStringList(data.preferredAirlines);
  if (data.preferredDestinations !== undefined) updatePayload.preferredDestinations = formatStringList(data.preferredDestinations);
  if (data.preferredCabinClass !== undefined) updatePayload.preferredCabinClass = data.preferredCabinClass;
  if (data.preferredSeat !== undefined) updatePayload.preferredSeat = data.preferredSeat;
  if (data.mealPreference !== undefined) updatePayload.mealPreference = data.mealPreference;
  if (data.budgetRange !== undefined) updatePayload.budgetRange = data.budgetRange;
  if (data.specialAssistance !== undefined) updatePayload.specialAssistance = data.specialAssistance;
  if (data.assignedStaffId !== undefined) updatePayload.assignedStaffId = data.assignedStaffId || null;
  if (data.internalRemarks !== undefined) updatePayload.internalRemarks = data.internalRemarks || null;
  if ((data as any).windowOrAisle !== undefined) updatePayload.windowOrAisle = (data as any).windowOrAisle || null;
  if ((data as any).wheelchairRequired !== undefined) updatePayload.wheelchairRequired = Boolean((data as any).wheelchairRequired);
  if ((data as any).frequentFlyerAirline !== undefined) updatePayload.frequentFlyerAirline = (data as any).frequentFlyerAirline || null;
  if ((data as any).frequentFlyerNumber !== undefined) updatePayload.frequentFlyerNumber = (data as any).frequentFlyerNumber || null;
  if ((data as any).nationality !== undefined) updatePayload.nationality = (data as any).nationality || null;

  const updated = await prisma.customer.update({
    where: { id: customerId },
    data: updatePayload,
  });

  return sanitizeRecord(updated);
}

// =========================================================================
// 2. CUSTOMER 360° PROFILE
// =========================================================================

export async function getCustomer360Profile(customerId: string) {
  const customer = await prisma.customer.findUnique({
    where: { id: customerId },
    include: {
      assignedStaff: { select: { id: true, fullName: true, email: true, phone: true } },
      leads: {
        where: { isDeleted: false },
        include: {
          assignedTo: { select: { id: true, fullName: true } },
          flightDetail: {
            include: {
              segments: { orderBy: { segmentOrder: 'asc' } },
            },
          },
          packageDetail: {
            include: {
              package: true,
            },
          },
          visaDetail: true,
          customHolidayDetail: true,
          insuranceDetail: true,
          activities: { orderBy: { createdAt: 'desc' }, take: 5 },
          followUps: { orderBy: { dueDate: 'asc' } },
        },
        orderBy: { createdAt: 'desc' },
      },
      bookings: {
        where: { isDeleted: false },
        include: {
          managedBy: { select: { id: true, fullName: true } },
          lead: { select: { id: true, referenceId: true, serviceType: true, origin: true, destination: true } },
          quotation: { select: { id: true, quotationReference: true, quotationType: true, destination: true } },
          package: { select: { id: true, title: true, destination: true } },
          payments: true,
        },
        orderBy: { createdAt: 'desc' },
      },
      quotations: {
        where: { isDeleted: false },
        orderBy: { createdAt: 'desc' },
      },
      flightHolds: {
        where: { isDeleted: false },
        include: {
          assignedStaff: { select: { id: true, fullName: true } },
          ticketDocuments: { select: { id: true, fileName: true, downloadToken: true } },
        },
        orderBy: { createdAt: 'desc' },
      },
      updates: {
        orderBy: { createdAt: 'desc' },
        take: 20,
      },
      passengerNotifications: {
        orderBy: { createdAt: 'desc' },
        take: 15,
      },
      inboxConversations: {
        include: {
          messages: { orderBy: { createdAt: 'desc' }, take: 5 },
        },
        orderBy: { updatedAt: 'desc' },
      },
      followUps: {
        include: {
          user: { select: { id: true, fullName: true } },
          lead: { select: { id: true, referenceId: true, title: true } },
        },
        orderBy: { dueDate: 'asc' },
      },
      staffTasks: {
        include: {
          assignedTo: { select: { id: true, fullName: true } },
          createdBy: { select: { id: true, fullName: true } },
        },
        orderBy: { dueDate: 'asc' },
      },
      visaApplications: {
        include: {
          documents: true,
        },
        orderBy: { createdAt: 'desc' },
      },
    },
  });

  if (!customer) return null;

  // Also query flight holds matched by phone/email if not yet explicitly linked by customerId
  const matchingHolds = await prisma.flightHoldPNR.findMany({
    where: {
      isDeleted: false,
      customerId: null,
      OR: [
        { passengerPhone: { contains: customer.phoneNumber.slice(-10) } },
        ...(customer.email ? [{ passengerEmail: { equals: customer.email, mode: 'insensitive' as any } }] : []),
      ],
    },
    include: {
      assignedStaff: { select: { id: true, fullName: true } },
      ticketDocuments: { select: { id: true, fileName: true, downloadToken: true } },
    },
    orderBy: { createdAt: 'desc' },
  });

  const combinedHolds = [...customer.flightHolds, ...matchingHolds];
  // Deduplicate by ID
  const uniqueHolds = Array.from(new Map(combinedHolds.map(h => [h.id, h])).values());

  // Aggregate statistics
  const totalEnquiries = customer.leads.length;
  const totalBookings = customer.bookings.length;
  const totalIssuedPnrs = uniqueHolds.filter(h => h.status === 'ISSUED').length;
  const totalBookingValueInr = customer.bookings.reduce((sum, b) => sum + Number(b.totalAmountInr || 0), 0);

  // Build unified chronological activity timeline
  const timeline: Array<{
    id: string;
    type: 'ENQUIRY' | 'LEAD_STAGE' | 'BOOKING' | 'FLIGHT_HOLD' | 'TICKET_ISSUED' | 'QUOTATION' | 'COMMUNICATION' | 'NOTE' | 'FOLLOW_UP';
    title: string;
    description: string;
    timestamp: string;
    badgeColor?: string;
    metadata?: any;
  }> = [];

  // 1. Leads
  for (const lead of customer.leads) {
    let summaryDesc = `${lead.serviceType} enquiry from ${lead.source} • Stage: ${lead.stage}`;
    if (lead.serviceType === 'FLIGHT' && lead.flightDetail) {
      const segs = (lead.flightDetail.segments || []).slice().sort((a: any, b: any) => (a.segmentOrder || 0) - (b.segmentOrder || 0));
      const leg1 = segs[0];
      const leg2 = segs[1];
      const route =
        lead.flightDetail.tripType === 'MULTI_CITY' && segs.length > 1
          ? segs.map((s: any, idx: number) => (idx === 0 ? `${s.originAirport} → ${s.destinationAirport}` : s.destinationAirport)).join(' → ')
          : leg1
          ? `${leg1.originAirport} → ${leg1.destinationAirport}`
          : lead.origin && lead.destination
          ? `${lead.origin} → ${lead.destination}`
          : 'Flight Routing';
      const depStr = leg1?.departureDate ? new Date(leg1.departureDate).toLocaleDateString('en-IN') : 'Flexible';
      const retStr = lead.flightDetail.tripType === 'ROUND_TRIP' && leg2?.departureDate ? ` to ${new Date(leg2.departureDate).toLocaleDateString('en-IN')}` : '';
      const pax = `${lead.flightDetail.adultsCount}A` + (lead.flightDetail.childrenCount ? `/${lead.flightDetail.childrenCount}C` : '') + (lead.flightDetail.infantsCount ? `/${lead.flightDetail.infantsCount}I` : '');
      summaryDesc = `${route} (${lead.flightDetail.tripType}, ${lead.flightDetail.cabinClass}) • Dates: ${depStr}${retStr} • Pax: ${pax}${lead.flightDetail.specialRequirements ? ` • Remarks: ${lead.flightDetail.specialRequirements}` : ''}`;
    } else if (lead.title || lead.destination) {
      summaryDesc = `${lead.title || lead.destination} • Stage: ${lead.stage}${lead.description ? ` • ${lead.description}` : ''}`;
    }

    timeline.push({
      id: `lead-${lead.id}`,
      type: 'ENQUIRY',
      title: `Enquiry Received: ${lead.referenceId}`,
      description: summaryDesc,
      timestamp: lead.createdAt.toISOString(),
      metadata: { leadId: lead.id, referenceId: lead.referenceId, stage: lead.stage },
    });

    for (const act of lead.activities) {
      timeline.push({
        id: `act-${act.id}`,
        type: act.activityType === 'STAGE_CHANGE' ? 'LEAD_STAGE' : 'NOTE',
        title: act.summary,
        description: act.details || '',
        timestamp: act.createdAt.toISOString(),
        metadata: { leadId: lead.id },
      });
    }
  }

  // 2. Bookings
  for (const b of customer.bookings) {
    timeline.push({
      id: `book-${b.id}`,
      type: 'BOOKING',
      title: `Booking Confirmed: ${b.bookingReference}`,
      description: `Confirmed travel file • Amount: ₹${Number(b.totalAmountInr || 0).toLocaleString('en-IN')}`,
      timestamp: b.createdAt.toISOString(),
      metadata: { bookingId: b.id, bookingReference: b.bookingReference, status: b.status },
    });
  }

  // 3. Flight Holds & Issued PNRs
  for (const h of uniqueHolds) {
    const routeStr = (h as any).travelRoute || ((h as any).originAirport && (h as any).destinationAirport ? `${(h as any).originAirport} → ${(h as any).destinationAirport}` : 'Flight');
    timeline.push({
      id: `hold-${h.id}`,
      type: h.status === 'ISSUED' ? 'TICKET_ISSUED' : 'FLIGHT_HOLD',
      title: h.status === 'ISSUED' ? `Ticket Issued: PNR ${h.pnr}` : `Flight Hold Placed: PNR ${h.pnr}`,
      description: `${(h as any).airline || 'Airline'} ${h.flightNumber || ''} (${routeStr}) • Status: ${h.status}${h.issuanceAmountInr ? ` • ₹${Number(h.issuanceAmountInr).toLocaleString('en-IN')}` : ''}`,
      timestamp: (h.issuedAt || h.createdAt).toISOString(),
      metadata: { pnr: h.pnr, status: h.status, flightHoldId: h.id },
    });
  }

  // 4. Quotations (merge database quotations with crmRepo quotations if any)
  const repoQuotes = crmRepo.getQuotations().filter(
    (q) =>
      q.customerId === customerId ||
      (customer.phoneNumber && q.customerPhone?.includes(customer.phoneNumber.slice(-10))) ||
      customer.leads.some((l) => l.id === q.leadId)
  );

  const combinedQuotationsMap = new Map<string, any>();
  for (const q of customer.quotations) {
    combinedQuotationsMap.set(q.quotationReference || q.id, q);
  }
  for (const rq of repoQuotes) {
    const key = rq.quotationNumber || rq.id;
    if (!combinedQuotationsMap.has(key)) {
      combinedQuotationsMap.set(key, {
        id: rq.id,
        quotationReference: rq.quotationNumber,
        quotationType: rq.quotationType,
        status: rq.status,
        title: rq.title,
        destination: rq.destination,
        totalAmountInr: rq.totalAmountInr,
        validUntil: rq.validUntil ? new Date(rq.validUntil) : new Date(),
        createdAt: rq.createdAt ? new Date(rq.createdAt) : new Date(),
        updatedAt: rq.updatedAt ? new Date(rq.updatedAt) : new Date(),
        customerNotes: rq.customerNotes,
        internalNotes: rq.internalNotes,
        customerId: rq.customerId,
        leadId: rq.leadId,
      });
    }
  }
  const allQuotations = Array.from(combinedQuotationsMap.values()).sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );

  for (const q of allQuotations) {
    timeline.push({
      id: `quote-${q.id}`,
      type: 'QUOTATION',
      title: `Quotation Prepared: ${q.quotationReference}`,
      description: `Proposal for ₹${Number(q.totalAmountInr || 0).toLocaleString('en-IN')} • Status: ${q.status}`,
      timestamp: (q.createdAt instanceof Date ? q.createdAt : new Date(q.createdAt)).toISOString(),
      metadata: { quotationId: q.id, quotationReference: q.quotationReference, status: q.status },
    });
  }

  // 5. Communications & Notifications
  for (const u of customer.updates) {
    timeline.push({
      id: `update-${u.id}`,
      type: 'COMMUNICATION',
      title: `${u.channel} Communication: ${u.category}`,
      description: u.subject || u.messageContent.slice(0, 100),
      timestamp: u.createdAt.toISOString(),
      metadata: { channel: u.channel, status: u.status },
    });
  }

  for (const n of customer.passengerNotifications) {
    timeline.push({
      id: `notif-${n.id}`,
      type: 'COMMUNICATION',
      title: `Notification ${n.type}: ${n.channel}`,
      description: `Sent to ${n.recipientEmail || n.recipientPhone} • Status: ${n.status}`,
      timestamp: n.createdAt.toISOString(),
      metadata: { type: n.type, channel: n.channel, status: n.status },
    });
  }

  // 6. Follow-ups (Customer direct + from customer leads)
  const allFollowUpsMap = new Map<string, any>();
  for (const f of customer.followUps) {
    allFollowUpsMap.set(f.id, f);
  }
  for (const lead of customer.leads) {
    for (const lf of (lead.followUps || [])) {
      if (!allFollowUpsMap.has(lf.id)) {
        allFollowUpsMap.set(lf.id, lf);
      }
    }
  }
  const allCustomerFollowUps = Array.from(allFollowUpsMap.values()).sort(
    (a, b) => new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime()
  );

  for (const f of allCustomerFollowUps) {
    timeline.push({
      id: `follow-${f.id}`,
      type: 'FOLLOW_UP',
      title: `Follow-Up (${f.status}): ${f.title}`,
      description: `${f.notes || ''} (Scheduled: ${(f.dueDate instanceof Date ? f.dueDate : new Date(f.dueDate)).toLocaleDateString('en-IN')})`,
      timestamp: (f.createdAt instanceof Date ? f.createdAt : new Date(f.createdAt)).toISOString(),
      metadata: { status: f.status, dueDate: (f.dueDate instanceof Date ? f.dueDate : new Date(f.dueDate)).toISOString() },
    });
  }

  // 7. Staff Tasks
  for (const t of (customer.staffTasks || [])) {
    timeline.push({
      id: `task-${t.id}`,
      type: 'NOTE',
      title: `Staff Task: ${t.title} (${t.status})`,
      description: `Assigned to: ${t.assignedTo?.fullName || 'Staff'} • Priority: ${t.priority}`,
      timestamp: (t.createdAt instanceof Date ? t.createdAt : new Date(t.createdAt)).toISOString(),
      metadata: { taskId: t.id, status: t.status, priority: t.priority },
    });
  }

  // Sort chronological descending
  timeline.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

  const outstandingDueInr = customer.bookings.reduce((sum, b) => sum + Math.max(0, Number(b.balanceAmountInr || 0)), 0);

  return sanitizeRecord({
    customer,
    flightHolds: uniqueHolds,
    leads: customer.leads,
    bookings: (customer.bookings || []).map((b: any) => {
      const startStr = b.travelStartDate ? new Date(b.travelStartDate).toLocaleDateString('en-IN') : '';
      const endStr = b.travelEndDate ? new Date(b.travelEndDate).toLocaleDateString('en-IN') : '';
      return {
        ...b,
        serviceType: b.lead?.serviceType || b.quotation?.quotationType || (b.packageId ? 'PACKAGE' : 'GENERAL'),
        totalAmount: Number(b.totalAmountInr || 0),
        paidAmount: Number(b.paidAmountInr || 0),
        travelDates:
          startStr && endStr && startStr !== endStr
            ? `${startStr} – ${endStr}`
            : startStr || 'Upcoming',
      };
    }),
    quotations: allQuotations,
    followUps: allCustomerFollowUps,
    staffTasks: customer.staffTasks || [],
    inboxConversations: customer.inboxConversations,
    stats: {
      totalEnquiries,
      totalBookings: totalBookings + totalIssuedPnrs,
      totalIssuedPnrs,
      totalSpendInr: totalBookingValueInr,
      outstandingDueInr,
    },
    timeline,
  });
}

// =========================================================================
// 3. LEAD MANAGEMENT & PIPELINE
// =========================================================================

export interface CreateLeadInput {
  title?: string;
  description?: string;
  serviceType: string; // FLIGHT, PACKAGE, VISA, CUSTOM_HOLIDAY, etc.
  stage?: PipelineStage;
  priorityLevel?: PriorityLevel;
  source?: string;
  // Customer details
  customerId?: string;
  customerName: string;
  customerPhone: string;
  phoneCountryCode?: string;
  customerEmail?: string;
  // Trip specifics
  origin?: string;
  destination?: string;
  travelStartDate?: string;
  travelEndDate?: string;
  passengerCount?: number;
  estimatedBudgetInr?: number;
  expectedValueInr?: number;
  assignedUserId?: string;
  nextFollowUpDate?: string;
  internalNotes?: string;
}

export async function getNextRoundRobinAssignee(): Promise<string | null> {
  // Find all active sales employees
  const salesUsers = await prisma.user.findMany({
    where: {
      isDeleted: false,
      userRoles: {
        some: {
          role: {
            code: { in: ['SUPER_ADMIN', 'ADMIN', 'SALES', 'TRAVEL_SPECIALIST', 'SALES_MANAGER', 'SALES_EXECUTIVE', 'OWNER'] },
          },
        },
      },
    },
    select: { id: true, fullName: true },
  });

  if (salesUsers.length === 0) return null;

  // Find user with lowest count of active (NEW / CONTACTED / QUOTED / NEGOTIATION / REQUESTS / GENERAL / PRIORITY) leads
  const activeLeadCounts = await prisma.lead.groupBy({
    by: ['assignedUserId'],
    where: {
      isDeleted: false,
      stage: { in: ['NEW', 'CONTACTED', 'QUOTED', 'NEGOTIATION', 'REQUESTS', 'GENERAL', 'PRIORITY'] },
      assignedUserId: { in: salesUsers.map(u => u.id) },
    },
    _count: { id: true },
  });

  const countMap = new Map<string, number>();
  for (const item of activeLeadCounts) {
    if (item.assignedUserId) {
      countMap.set(item.assignedUserId, item._count.id);
    }
  }

  salesUsers.sort((a, b) => {
    const countA = countMap.get(a.id) || 0;
    const countB = countMap.get(b.id) || 0;
    return countA - countB;
  });

  return salesUsers[0].id;
}

export function generateLeadReference(prefix: string = 'LEAD'): string {
  const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `${prefix}-${dateStr}-${rand}`;
}

export async function createLeadRecord(input: CreateLeadInput, staffUser: UserContext) {
  // 1. Resolve or Create Customer
  let customerId = input.customerId;
  if (!customerId) {
    const rawPhone = input.customerPhone || '';
    const phoneValidation = validatePhoneNumber(input.phoneCountryCode || '+91', rawPhone);
    const normalizedPhone = phoneValidation.isValid && phoneValidation.normalized
      ? phoneValidation.normalized
      : rawPhone.replace(/\D/g, '');

    const existingCustomer = await prisma.customer.findFirst({
      where: {
        isDeleted: false,
        OR: [
          { normalizedPhone: { contains: normalizedPhone.slice(-10) } },
          ...(input.customerEmail ? [{ normalizedEmail: input.customerEmail.trim().toLowerCase() }] : []),
        ],
      },
    });

    if (existingCustomer) {
      customerId = existingCustomer.id;
    } else {
      const created = await prisma.customer.create({
        data: {
          fullName: input.customerName.trim(),
          phoneCountryCode: input.phoneCountryCode || '+91',
          phoneNumber: input.customerPhone.trim(),
          normalizedPhone,
          email: input.customerEmail ? input.customerEmail.trim() : null,
          normalizedEmail: input.customerEmail ? input.customerEmail.trim().toLowerCase() : null,
          marketingConsent: true,
        },
      });
      customerId = created.id;
    }
  }

  // 2. Resolve Assignee (Support Round-Robin if requested)
  let assigneeId = input.assignedUserId;
  if (assigneeId === 'ROUND_ROBIN' || !assigneeId) {
    assigneeId = await getNextRoundRobinAssignee() || undefined;
  }

  const normalizedService = normalizeServiceType(input.serviceType);
  const prefix = normalizedService === 'FLIGHT' ? 'FLT' : normalizedService === 'PACKAGE' ? 'PKG' : normalizedService === 'VISA' ? 'VIS' : 'LEAD';
  const referenceId = generateLeadReference(prefix);

  const parsedStart = input.travelStartDate ? new Date(input.travelStartDate) : null;
  const parsedEnd = input.travelEndDate ? new Date(input.travelEndDate) : null;
  const parsedFollowUp = input.nextFollowUpDate ? new Date(input.nextFollowUpDate) : null;

  const lead = await prisma.lead.create({
    data: {
      referenceId,
      serviceType: normalizedService,
      stage: input.stage || 'NEW',
      priorityLevel: input.priorityLevel || 'MEDIUM',
      source: input.source || 'WEBSITE',
      customerId,
      assignedUserId: assigneeId || null,
      title: input.title?.trim() || `${input.serviceType} enquiry - ${input.destination || input.origin || 'General'}`,
      description: input.description?.trim() || null,
      origin: input.origin?.trim() || null,
      destination: input.destination?.trim() || null,
      travelStartDate: parsedStart && !isNaN(parsedStart.getTime()) ? parsedStart : null,
      travelEndDate: parsedEnd && !isNaN(parsedEnd.getTime()) ? parsedEnd : null,
      passengerCount: input.passengerCount ? Number(input.passengerCount) : 1,
      estimatedBudgetInr: input.estimatedBudgetInr ? new Prisma.Decimal(input.estimatedBudgetInr) : null,
      expectedValueInr: input.expectedValueInr ? new Prisma.Decimal(input.expectedValueInr) : null,
      nextFollowUpDate: parsedFollowUp && !isNaN(parsedFollowUp.getTime()) ? parsedFollowUp : null,
      internalNotes: input.internalNotes?.trim() || null,
    },
    include: {
      customer: true,
      assignedTo: { select: { id: true, fullName: true, email: true } },
    },
  });

  // Log creation activity
  const activityUserId = await resolveValidUserId(staffUser?.id);
  await prisma.leadActivity.create({
    data: {
      leadId: lead.id,
      userId: activityUserId,
      activityType: 'INTERNAL_NOTE',
      summary: `Lead created from ${input.source || 'WEBSITE'}`,
      details: `Created by ${staffUser.fullName}. Initial stage: ${lead.stage}, Priority: ${lead.priorityLevel}.`,
    },
  });

  if (normalizedService === 'VISA') {
    await notifyVisaSpecialistOnNewEnquiry({
      leadId: lead.id,
      referenceId: lead.referenceId,
      customerName: lead.customer?.fullName || input.customerName || 'Traveler',
      customerPhone: lead.customer?.phoneNumber || input.customerPhone || null,
      customerEmail: lead.customer?.email || input.customerEmail || null,
      destinationCountry: lead.destination || input.destination || null,
      visaType: lead.title || null,
      travelDate: lead.travelStartDate ? lead.travelStartDate.toISOString().split('T')[0] : 'Flexible',
      travellersText: `${lead.passengerCount || 1} Applicant${(lead.passengerCount || 1) === 1 ? '' : 's'}`,
      requirements: lead.description || null,
      source: input.source || 'WEBSITE',
    }).catch(() => {});
  }

  // Create follow up if requested
  if (parsedFollowUp && !isNaN(parsedFollowUp.getTime())) {
    const followUpUserId = await resolveValidUserId(assigneeId || staffUser?.id);
    await prisma.followUp.create({
      data: {
        leadId: lead.id,
        customerId,
        userId: followUpUserId,
        dueDate: parsedFollowUp,
        title: `Follow up on lead ${lead.referenceId}`,
        notes: `Initial follow-up scheduled during lead creation: ${input.internalNotes || ''}`,
        priority: input.priorityLevel || 'MEDIUM',
      },
    });
  }

  // Create unified inbox conversation
  await createOrUpdateInboxConversationForLead(lead);

  // Automatically append enquiry to configured Google Sheet (non-fatal)
  try {
    googleSheetsSync.appendEnquiryLead({
      referenceId: lead.referenceId,
      submittedAt: lead.createdAt,
      customerName: input.customerName,
      phoneNumber: `${input.phoneCountryCode || '+91'} ${input.customerPhone}`,
      email: input.customerEmail,
      serviceCategory: lead.serviceType,
      destinationOrPackage: (input.destination || lead.title) ?? undefined,
      travelDate: input.travelStartDate ? new Date(input.travelStartDate).toLocaleDateString('en-IN') : undefined,
      stage: lead.stage,
      priority: lead.priorityLevel,
      assignedEmployee: lead.assignedTo?.fullName || 'Unassigned',
      notes: input.internalNotes || input.description,
    }).catch((sheetErr: any) => {
      console.warn('[Google Sheets Sync Notice]:', sheetErr.message);
    });
  } catch {}

  return sanitizeRecord(lead);
}

export async function getLeadsFiltered(
  filters: {
    search?: string;
    stage?: string;
    source?: string;
    priority?: string;
    serviceType?: string;
    assignedUserId?: string;
    dateFrom?: string;
    dateTo?: string;
  },
  staffUser: UserContext
) {
  const where: any = { isDeleted: false };

  // Role-based visibility: SALES_EXECUTIVE can only view leads assigned to them or unassigned
  if (staffUser.role === 'SALES_EXECUTIVE' && staffUser.id) {
    where.OR = [
      { assignedUserId: staffUser.id },
      { assignedUserId: null },
    ];
  } else if (filters.assignedUserId && filters.assignedUserId !== 'ALL') {
    if (filters.assignedUserId === 'UNASSIGNED') {
      where.assignedUserId = null;
    } else if (filters.assignedUserId === 'ASSIGNED_TO_ME' && staffUser.id) {
      where.assignedUserId = staffUser.id;
    } else if (filters.assignedUserId === 'ASSIGNED_TO_OTHERS' && staffUser.id) {
      where.AND = [
        { assignedUserId: { not: staffUser.id } },
        { assignedUserId: { not: null } },
      ];
    } else {
      where.assignedUserId = filters.assignedUserId;
    }
  }

  if (filters.stage && filters.stage !== 'ALL') {
    // Support matching both standard and legacy stage codes
    if (filters.stage === 'NEW') where.stage = { in: ['NEW', 'REQUESTS'] };
    else if (filters.stage === 'CONTACTED') where.stage = { in: ['CONTACTED', 'GENERAL'] };
    else if (filters.stage === 'QUOTED') where.stage = { in: ['QUOTED', 'PRIORITY'] };
    else if (filters.stage === 'NEGOTIATION') where.stage = 'NEGOTIATION';
    else if (filters.stage === 'WON') where.stage = { in: ['WON', 'CONVERTED'] };
    else if (filters.stage === 'LOST') where.stage = { in: ['LOST', 'CLOSED'] };
    else where.stage = filters.stage;
  }

  if (filters.source && filters.source !== 'ALL') {
    where.source = { contains: filters.source, mode: 'insensitive' };
  }

  if (filters.priority && filters.priority !== 'ALL') {
    where.priorityLevel = filters.priority;
  }

  if (filters.serviceType && filters.serviceType !== 'ALL') {
    where.serviceType = filters.serviceType;
  }

  if (filters.dateFrom || filters.dateTo) {
    where.createdAt = {};
    if (filters.dateFrom) where.createdAt.gte = new Date(filters.dateFrom);
    if (filters.dateTo) where.createdAt.lte = new Date(filters.dateTo);
  }

  if (filters.search && filters.search.trim().length > 0) {
    const q = filters.search.trim();
    where.AND = [
      {
        OR: [
          { referenceId: { contains: q, mode: 'insensitive' } },
          { title: { contains: q, mode: 'insensitive' } },
          { origin: { contains: q, mode: 'insensitive' } },
          { destination: { contains: q, mode: 'insensitive' } },
          { contactName: { contains: q, mode: 'insensitive' } },
          { contactEmail: { contains: q, mode: 'insensitive' } },
          { contactPhone: { contains: q } },
          { customer: { fullName: { contains: q, mode: 'insensitive' } } },
          { customer: { phoneNumber: { contains: q } } },
          { customer: { email: { contains: q, mode: 'insensitive' } } },
        ],
      },
    ];
  }

  const leads = await prisma.lead.findMany({
    where,
    select: {
      id: true,
      referenceId: true,
      contactName: true,
      contactEmail: true,
      contactPhone: true,
      serviceType: true,
      stage: true,
      priorityLevel: true,
      source: true,
      title: true,
      description: true,
      origin: true,
      destination: true,
      travelStartDate: true,
      travelEndDate: true,
      passengerCount: true,
      estimatedBudgetInr: true,
      expectedValueInr: true,
      lossReason: true,
      customerId: true,
      assignedUserId: true,
      createdAt: true,
      updatedAt: true,
      customer: {
        select: {
          id: true,
          fullName: true,
          email: true,
          phoneCountryCode: true,
          phoneNumber: true,
          city: true,
        },
      },
      assignedTo: { select: { id: true, fullName: true, email: true } },
      flightDetail: {
        select: {
          tripType: true,
          cabinClass: true,
          segments: {
            select: { originAirport: true, destinationAirport: true, departureDate: true },
            orderBy: { segmentOrder: 'asc' },
            take: 10,
          },
        },
      },
      packageDetail: {
        select: {
          preferredTravelDate: true,
          package: { select: { id: true, title: true, slug: true } },
        },
      },
      visaDetail: { select: { destinationCountry: true, visaType: true, plannedTravelDate: true } },
      customHolidayDetail: { select: { destinations: true, departureDate: true, returnDate: true } },
      insuranceDetail: { select: { destinationCountry: true, travelDate: true } },
      followUps: {
        where: { status: 'PENDING' },
        select: { id: true, title: true, dueDate: true, status: true },
        orderBy: { dueDate: 'asc' },
        take: 1,
      },
      quotations: {
        where: { isDeleted: false },
        select: { id: true, quotationReference: true, totalAmountInr: true, status: true, flightDetailsJson: true },
        orderBy: { createdAt: 'desc' },
        take: 1,
      },
      booking: {
        select: { id: true, bookingReference: true, status: true },
      },
    },
    orderBy: { createdAt: 'desc' },
    ...(typeof (filters as any)?.skip === 'number' ? { skip: (filters as any).skip } : {}),
    ...(typeof (filters as any)?.take === 'number' ? { take: (filters as any).take } : {}),
  });

  return sanitizeRecord(leads);
}

export async function updateLeadStageWithReason(
  leadId: string,
  newStage: PipelineStage,
  lossReason?: string,
  lossReasonDetail?: string,
  staffUser?: UserContext
) {
  const existing = await prisma.lead.findUnique({
    where: { id: leadId },
    include: { customer: true },
  });

  if (!existing) throw new Error('Lead not found');

  const oldStage = existing.stage;
  const updateData: any = {
    stage: newStage,
  };

  if (newStage === 'LOST' || newStage === 'CLOSED') {
    if (!lossReason && !existing.lossReason) {
      throw new Error('A loss reason is mandatory when moving a lead to LOST.');
    }
    updateData.lossReason = lossReason || existing.lossReason || 'Other';
    updateData.lossReasonDetail = lossReasonDetail || null;
    updateData.closeReason = lossReason || 'Lost';
    updateData.closedAt = new Date();
  } else if (newStage === 'WON' || newStage === 'CONVERTED') {
    updateData.closeReason = 'Converted / Won';
    updateData.closedAt = new Date();
  }

  const updated = await prisma.lead.update({
    where: { id: leadId },
    data: updateData,
    include: {
      customer: true,
      assignedTo: true,
    },
  });

  // Log activity
  const activityUserId = await resolveValidUserId(staffUser?.id);
  await prisma.leadActivity.create({
    data: {
      leadId,
      userId: activityUserId,
      activityType: 'STAGE_CHANGE',
      summary: `Stage updated: ${oldStage} → ${newStage}`,
      details: newStage === 'LOST' || newStage === 'CLOSED'
        ? `Marked as LOST. Reason: ${lossReason || 'Not specified'}.${lossReasonDetail ? ` Detail: ${lossReasonDetail}` : ''}`
        : `Lead transitioned from ${oldStage} to ${newStage} by ${staffUser?.fullName || 'Staff'}.`,
    },
  });

  return sanitizeRecord(updated);
}

// =========================================================================
// AUDIT & ACTIVE STAFF DISCOVERY
// =========================================================================

export async function recordCrmAuditEvent(params: {
  userId?: string | null;
  userEmail?: string | null;
  userName?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  details: string;
  beforeDataJson?: any;
  afterDataJson?: any;
  ipAddress?: string | null;
}) {
  try {
    const validUserId = params.userId ? await resolveValidUserId(params.userId) : null;
    await prisma.auditLog.create({
      data: {
        userId: validUserId,
        action: params.action,
        entityType: params.entityType,
        entityId: params.entityId || null,
        beforeDataJson: params.beforeDataJson || undefined,
        afterDataJson: params.afterDataJson || (params.details ? { details: params.details, userEmail: params.userEmail, userName: params.userName } : undefined),
        ipAddress: params.ipAddress || '127.0.0.1',
      },
    });

    crmRepo.addAuditLog({
      userId: validUserId || 'system',
      userEmail: params.userEmail || 'staff@varniholidays.com',
      action: params.action,
      entityType: params.entityType,
      entityId: params.entityId || '',
      details: params.details,
      ipAddress: params.ipAddress || '127.0.0.1',
    });
  } catch (err: any) {
    console.warn('[recordCrmAuditEvent notice]:', err.message);
  }
}

export async function getActiveStaffUsersList() {
  const users = await prisma.user.findMany({
    where: {
      status: 'ACTIVE',
      isDeleted: false,
    },
    select: {
      id: true,
      fullName: true,
      email: true,
      phone: true,
      status: true,
      avatarUrl: true,
      userRoles: {
        select: {
          role: {
            select: { code: true, name: true },
          },
        },
      },
    },
    orderBy: { fullName: 'asc' },
  });

  return users.map((u) => ({
    id: u.id,
    fullName: u.fullName,
    email: u.email,
    phone: u.phone || '',
    role: u.userRoles[0]?.role?.code || 'SALES_EXECUTIVE',
    roleName: u.userRoles[0]?.role?.name || 'Staff Specialist',
    status: u.status,
    avatarUrl: u.avatarUrl || '',
  }));
}

export async function assignLeadToStaff(
  leadId: string,
  targetUserId: string | null,
  staffUser: UserContext
) {
  // Enforce server-side role permissions
  const canAssignAny = staffUser.role === 'SUPER_ADMIN' || staffUser.role === 'ADMIN';
  const isManager = staffUser.role === 'SALES';
  const isExecutive = staffUser.role === 'SALES_EXECUTIVE' || staffUser.role === 'OPERATIONS_EXECUTIVE';

  if (!canAssignAny && !isManager && !isExecutive) {
    throw new Error('Unauthorized: You do not have permission to assign leads.');
  }

  const lead = await prisma.lead.findUnique({
    where: { id: leadId },
    include: { assignedTo: true, customer: true },
  });
  if (!lead) throw new Error('Lead not found');

  let validTargetUserId: string | null = null;
  let newStaffName = 'Unassigned';

  if (targetUserId && targetUserId !== 'UNASSIGNED') {
    const targetUser = await prisma.user.findFirst({
      where: { id: targetUserId, status: 'ACTIVE', isDeleted: false },
    });
    if (!targetUser) throw new Error('Target employee record is not active or does not exist.');
    validTargetUserId = targetUser.id;
    newStaffName = targetUser.fullName;
  }

  const prevStaffName = lead.assignedTo?.fullName || 'Unassigned';

  const updated = await prisma.lead.update({
    where: { id: leadId },
    data: { assignedUserId: validTargetUserId },
    include: { customer: true, assignedTo: true },
  });

  const assignActivityUserId = await resolveValidUserId(staffUser?.id);
  await prisma.leadActivity.create({
    data: {
      leadId,
      userId: assignActivityUserId,
      activityType: 'ASSIGNMENT_CHANGE',
      summary: `Lead Reassigned: ${newStaffName}`,
      details: `Reassigned from ${prevStaffName} to ${newStaffName} by ${staffUser.fullName}.`,
    },
  });

  // Record audit event
  await recordCrmAuditEvent({
    userId: staffUser?.id,
    userEmail: staffUser?.email,
    userName: staffUser?.fullName,
    action: prevStaffName === 'Unassigned' ? 'LEAD_ASSIGNED' : 'LEAD_REASSIGNED',
    entityType: 'Lead',
    entityId: leadId,
    details: `Lead ${lead.referenceId} reassigned from ${prevStaffName} to ${newStaffName} by ${staffUser.fullName}.`,
    beforeDataJson: { assignedTo: prevStaffName, assignedUserId: lead.assignedUserId },
    afterDataJson: { assignedTo: newStaffName, assignedUserId: validTargetUserId },
  });

  // Sync to Google Sheets ALL_LEADS tab
  try {
    googleSheetsSync.appendEnquiryLead({
      referenceId: lead.referenceId,
      customerName: updated.customer.fullName,
      phoneNumber: updated.customer.phoneNumber,
      email: updated.customer.email,
      serviceCategory: lead.serviceType,
      destinationOrPackage: lead.title,
      stage: lead.stage,
      priority: lead.priorityLevel,
      assignedEmployee: newStaffName,
    }).catch((e: any) => console.warn('[Google Sheets Lead Reassign Notice]:', e.message));
  } catch {}

  return sanitizeRecord(updated);
}

// =========================================================================
// 4. UNIFIED FOLLOW-UP TASKS MANAGEMENT
// =========================================================================

export interface CreateFollowUpInput {
  leadId?: string;
  customerId?: string;
  dueDate?: string;
  scheduledAt?: string;
  title: string;
  notes?: string;
  priority?: PriorityLevel;
  assignedUserId?: string;
}

export async function createFollowUpTask(input: CreateFollowUpInput, staffUser: UserContext) {
  let customerId = input.customerId;
  let targetLead: any = null;

  if (input.leadId) {
    targetLead = await prisma.lead.findUnique({
      where: { id: input.leadId },
      include: { customer: true },
    });
    if (targetLead && !customerId) {
      customerId = targetLead.customerId;
    }
  } else if (customerId) {
    targetLead = await prisma.lead.findFirst({
      where: { customerId, isDeleted: false },
      orderBy: { createdAt: 'desc' },
      include: { customer: true },
    });
  }

  const rawDate = input.dueDate || input.scheduledAt;
  if (!rawDate) throw new Error('Invalid follow-up date');
  const parsedDue = new Date(rawDate);
  if (isNaN(parsedDue.getTime())) throw new Error('Invalid follow-up date');

  const followUpUserId = await resolveValidUserId(input.assignedUserId || staffUser?.id);
  const taskTitle = (input.title || input.notes || 'Follow-up checkpoint').trim();

  const followUp = await prisma.followUp.create({
    data: {
      leadId: targetLead?.id || null,
      customerId: customerId || targetLead?.customerId || null,
      userId: followUpUserId,
      dueDate: parsedDue,
      title: taskTitle,
      notes: input.notes?.trim() || null,
      priority: input.priority || 'MEDIUM',
      status: 'PENDING',
    },
    include: {
      user: { select: { id: true, fullName: true, email: true } },
      lead: { select: { id: true, referenceId: true, title: true, stage: true } },
      customer: { select: { id: true, fullName: true, phoneNumber: true, email: true } },
    },
  });

  // Also update nextFollowUpDate on lead
  if (targetLead) {
    await prisma.lead.update({
      where: { id: targetLead.id },
      data: { nextFollowUpDate: parsedDue },
    });

    await prisma.leadActivity.create({
      data: {
        leadId: targetLead.id,
        userId: followUpUserId,
        activityType: 'INTERNAL_NOTE',
        summary: `Follow-Up Scheduled: ${taskTitle}`,
        details: `Scheduled for ${parsedDue.toLocaleString('en-IN')}. Priority: ${input.priority || 'MEDIUM'}.${input.notes ? ` Notes: ${input.notes}` : ''}`,
      },
    });
  }

  // Audit log
  await recordCrmAuditEvent({
    userId: staffUser?.id,
    userEmail: staffUser?.email,
    userName: staffUser?.fullName,
    action: 'FOLLOW_UP_SCHEDULED',
    entityType: 'FollowUp',
    entityId: followUp.id,
    details: `Scheduled follow-up "${taskTitle}" for ${parsedDue.toLocaleString('en-IN')} assigned to ${followUp.user?.fullName || 'Staff'}.`,
    afterDataJson: { followUpId: followUp.id, dueDate: parsedDue, title: taskTitle, assignedTo: followUp.user?.fullName },
  });

  // Google Sheets sync
  try {
    const custName = followUp.customer?.fullName || targetLead?.customer?.fullName || 'Direct Customer';
    googleSheetsSync.appendFollowUp({
      followUpId: followUp.id,
      leadId: targetLead?.referenceId || targetLead?.id || 'Direct Dossier',
      customerName: custName,
      assignedEmployee: followUp.user?.fullName || staffUser?.fullName || 'Unassigned',
      dueDate: parsedDue,
      status: 'PENDING',
    }).catch((e: any) => console.warn('[Google Sheets FollowUp Sync Notice]:', e.message));
  } catch {}

  return sanitizeRecord(followUp);
}

export async function getFollowUpsDashboard(
  filters: { userId?: string; status?: string; tab?: 'TODAY' | 'OVERDUE' | 'UPCOMING' | 'COMPLETED' | 'CANCELLED' },
  staffUser: UserContext
) {
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const endOfToday = new Date(startOfToday.getTime() + 24 * 60 * 60 * 1000 - 1);

  const where: any = {};
  if (staffUser.role === 'SALES_EXECUTIVE' && staffUser.id) {
    where.userId = staffUser.id;
  } else if (filters.userId && filters.userId !== 'ALL') {
    where.userId = filters.userId;
  }

  const allFollowUps = await prisma.followUp.findMany({
    where,
    include: {
      user: { select: { id: true, fullName: true, email: true } },
      lead: {
        select: {
          id: true,
          referenceId: true,
          title: true,
          stage: true,
          priorityLevel: true,
          customer: { select: { id: true, fullName: true, phoneNumber: true, email: true } },
        },
      },
      customer: { select: { id: true, fullName: true, phoneNumber: true, email: true } },
    },
    orderBy: { dueDate: 'asc' },
  });

  const sanitized = sanitizeRecord(allFollowUps);

  const overdue = sanitized.filter(f => f.status === 'PENDING' && new Date(f.dueDate).getTime() < startOfToday.getTime());
  const today = sanitized.filter(f => f.status === 'PENDING' && new Date(f.dueDate).getTime() >= startOfToday.getTime() && new Date(f.dueDate).getTime() <= endOfToday.getTime());
  const upcoming = sanitized.filter(f => f.status === 'PENDING' && new Date(f.dueDate).getTime() > endOfToday.getTime());
  const completed = sanitized.filter(f => f.status === 'COMPLETED');
  const cancelled = sanitized.filter(f => f.status === 'CANCELLED');

  return {
    overdue,
    today,
    upcoming,
    completed,
    cancelled,
    counts: {
      overdue: overdue.length,
      today: today.length,
      upcoming: upcoming.length,
      completed: completed.length,
      cancelled: cancelled.length,
    },
  };
}

export async function completeFollowUpTask(followUpId: string, notes?: string, staffUser?: UserContext) {
  const updated = await prisma.followUp.update({
    where: { id: followUpId },
    data: {
      status: 'COMPLETED',
      completedAt: new Date(),
      notes: notes ? `${notes} (Completed by ${staffUser?.fullName || 'Staff'})` : undefined,
    },
    include: {
      lead: { select: { id: true, referenceId: true } },
      customer: { select: { id: true, fullName: true } },
      user: { select: { id: true, fullName: true } },
    },
  });

  if (updated.leadId) {
    const actUserId = await resolveValidUserId(staffUser?.id);
    await prisma.leadActivity.create({
      data: {
        leadId: updated.leadId,
        userId: actUserId,
        activityType: 'INTERNAL_NOTE',
        summary: `Follow-up Completed: ${updated.title}`,
        details: notes || 'Task marked as completed.',
      },
    });
  }

  await recordCrmAuditEvent({
    userId: staffUser?.id,
    userEmail: staffUser?.email,
    userName: staffUser?.fullName,
    action: 'FOLLOW_UP_COMPLETED',
    entityType: 'FollowUp',
    entityId: updated.id,
    details: `Follow-up "${updated.title}" marked as completed by ${staffUser?.fullName || 'Staff'}.`,
    afterDataJson: { followUpId: updated.id, completedAt: updated.completedAt, notes },
  });

  try {
    googleSheetsSync.appendFollowUp({
      followUpId: updated.id,
      leadId: updated.lead?.referenceId || updated.leadId || 'Direct Dossier',
      customerName: updated.customer?.fullName || 'Customer',
      assignedEmployee: updated.user?.fullName || staffUser?.fullName || 'Staff',
      dueDate: updated.dueDate,
      status: 'COMPLETED',
      completedAt: updated.completedAt,
    }).catch((e: any) => console.warn('[Google Sheets Sync Notice]:', e.message));
  } catch {}

  return sanitizeRecord(updated);
}

export async function rescheduleFollowUpTask(
  followUpId: string,
  newDueDate: string,
  rescheduleReason?: string,
  staffUser?: UserContext
) {
  const parsed = new Date(newDueDate);
  if (isNaN(parsed.getTime())) throw new Error('Invalid reschedule date');

  const prev = await prisma.followUp.findUnique({ where: { id: followUpId } });

  const updated = await prisma.followUp.update({
    where: { id: followUpId },
    data: {
      dueDate: parsed,
      rescheduledTo: parsed,
      status: 'PENDING',
      notes: rescheduleReason ? `Rescheduled to ${parsed.toLocaleString('en-IN')}: ${rescheduleReason}` : undefined,
    },
    include: {
      lead: { select: { id: true, referenceId: true } },
      customer: { select: { id: true, fullName: true } },
      user: { select: { id: true, fullName: true } },
    },
  });

  if (updated.leadId) {
    await prisma.lead.update({
      where: { id: updated.leadId },
      data: { nextFollowUpDate: parsed },
    });

    const actUserId = await resolveValidUserId(staffUser?.id);
    await prisma.leadActivity.create({
      data: {
        leadId: updated.leadId,
        userId: actUserId,
        activityType: 'INTERNAL_NOTE',
        summary: `Follow-up Rescheduled to ${parsed.toLocaleDateString('en-IN')}`,
        details: rescheduleReason || `Rescheduled by ${staffUser?.fullName || 'Staff'}.`,
      },
    });
  }

  await recordCrmAuditEvent({
    userId: staffUser?.id,
    userEmail: staffUser?.email,
    userName: staffUser?.fullName,
    action: 'FOLLOW_UP_RESCHEDULED',
    entityType: 'FollowUp',
    entityId: updated.id,
    details: `Follow-up "${updated.title}" rescheduled to ${parsed.toLocaleString('en-IN')} by ${staffUser?.fullName || 'Staff'}.`,
    beforeDataJson: { dueDate: prev?.dueDate },
    afterDataJson: { dueDate: parsed, reason: rescheduleReason },
  });

  try {
    googleSheetsSync.appendFollowUp({
      followUpId: updated.id,
      leadId: updated.lead?.referenceId || updated.leadId || 'Direct Dossier',
      customerName: updated.customer?.fullName || 'Customer',
      assignedEmployee: updated.user?.fullName || staffUser?.fullName || 'Staff',
      dueDate: parsed,
      status: 'PENDING',
    }).catch((e: any) => console.warn('[Google Sheets Sync Notice]:', e.message));
  } catch {}

  return sanitizeRecord(updated);
}

export async function cancelFollowUpTask(
  followUpId: string,
  cancelReason: string,
  staffUser?: UserContext
) {
  const updated = await prisma.followUp.update({
    where: { id: followUpId },
    data: {
      status: 'CANCELLED',
      cancelReason,
    },
    include: {
      lead: { select: { id: true, referenceId: true } },
      customer: { select: { id: true, fullName: true } },
      user: { select: { id: true, fullName: true } },
    },
  });

  if (updated.leadId) {
    const actUserId = await resolveValidUserId(staffUser?.id);
    await prisma.leadActivity.create({
      data: {
        leadId: updated.leadId,
        userId: actUserId,
        activityType: 'INTERNAL_NOTE',
        summary: `Follow-up Cancelled: ${updated.title}`,
        details: cancelReason || 'Task marked as cancelled.',
      },
    });
  }

  await recordCrmAuditEvent({
    userId: staffUser?.id,
    userEmail: staffUser?.email,
    userName: staffUser?.fullName,
    action: 'FOLLOW_UP_CANCELLED',
    entityType: 'FollowUp',
    entityId: updated.id,
    details: `Follow-up "${updated.title}" cancelled by ${staffUser?.fullName || 'Staff'}. Reason: ${cancelReason || 'None'}`,
    afterDataJson: { followUpId: updated.id, cancelReason },
  });

  try {
    googleSheetsSync.appendFollowUp({
      followUpId: updated.id,
      leadId: updated.lead?.referenceId || updated.leadId || 'Direct Dossier',
      customerName: updated.customer?.fullName || 'Customer',
      assignedEmployee: updated.user?.fullName || staffUser?.fullName || 'Staff',
      dueDate: updated.dueDate,
      status: 'CANCELLED',
    }).catch((e: any) => console.warn('[Google Sheets Sync Notice]:', e.message));
  } catch {}

  return sanitizeRecord(updated);
}

// =========================================================================
// STAFF TASK MANAGEMENT & WORKFLOW ASSIGNMENTS
// =========================================================================

export interface CreateStaffTaskInput {
  title: string;
  description?: string;
  priority?: PriorityLevel;
  dueDate?: string;
  assignedToId?: string;
  customerId?: string;
  leadId?: string;
  quotationId?: string;
  bookingId?: string;
}

export async function createStaffTaskRecord(input: CreateStaffTaskInput, staffUser: UserContext) {
  const canAssignAny = staffUser.role === 'SUPER_ADMIN' || staffUser.role === 'ADMIN';
  const isManager = staffUser.role === 'SALES';

  let targetUserId = input.assignedToId || staffUser.id;
  if (targetUserId) {
    const targetUser = await prisma.user.findFirst({
      where: { id: targetUserId, status: 'ACTIVE', isDeleted: false },
    });
    if (!targetUser) throw new Error('Assigned staff member is not active or does not exist.');
    targetUserId = targetUser.id;
  }

  const taskNumber = `TSK-${new Date().toISOString().slice(0, 7).replace('-', '')}-${Math.floor(100 + Math.random() * 900)}`;
  const validCreatorId = await resolveValidUserId(staffUser.id);
  const parsedDue = input.dueDate ? new Date(input.dueDate) : null;

  const initialLog = {
    action: 'CREATED',
    actorId: staffUser.id,
    actorName: staffUser.fullName,
    timestamp: new Date().toISOString(),
    notes: 'Task initialized',
  };

  const task = await prisma.staffTask.create({
    data: {
      taskNumber,
      title: input.title.trim(),
      description: input.description?.trim() || null,
      priority: input.priority || 'MEDIUM',
      status: targetUserId ? 'ASSIGNED' : 'NEW',
      dueDate: parsedDue,
      customerId: input.customerId || null,
      leadId: input.leadId || null,
      quotationId: input.quotationId || null,
      bookingId: input.bookingId || null,
      createdById: validCreatorId,
      assignedToId: targetUserId || null,
      activityLogs: [initialLog],
    },
    include: {
      assignedTo: { select: { id: true, fullName: true, email: true } },
      createdBy: { select: { id: true, fullName: true, email: true } },
      customer: { select: { id: true, fullName: true, phoneNumber: true, email: true } },
      lead: { select: { id: true, referenceId: true, title: true, stage: true } },
    },
  });

  await recordCrmAuditEvent({
    userId: staffUser.id,
    userEmail: staffUser.email,
    userName: staffUser.fullName,
    action: 'TASK_CREATED',
    entityType: 'StaffTask',
    entityId: task.id,
    details: `Created task ${task.taskNumber}: "${task.title}" assigned to ${task.assignedTo?.fullName || 'Unassigned'}.`,
    afterDataJson: { taskNumber: task.taskNumber, title: task.title, assignedTo: task.assignedTo?.fullName },
  });

  return sanitizeRecord(task);
}

export async function getStaffTasksList(
  filters: {
    status?: string;
    priority?: string;
    assignedToId?: string;
    viewTab?: 'MY_TASKS' | 'ASSIGNED_BY_ME' | 'TEAM_TASKS' | 'TODAY' | 'UPCOMING' | 'OVERDUE' | 'COMPLETED';
    search?: string;
  },
  staffUser: UserContext
) {
  const isSuperAdmin = staffUser.role === 'SUPER_ADMIN' || staffUser.role === 'ADMIN';
  const isManager = staffUser.role === 'SALES';

  const where: any = {};
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const endOfToday = new Date(startOfToday.getTime() + 24 * 60 * 60 * 1000 - 1);

  if (filters.viewTab === 'MY_TASKS') {
    where.assignedToId = staffUser.id;
  } else if (filters.viewTab === 'ASSIGNED_BY_ME') {
    where.createdById = staffUser.id;
  } else if (filters.viewTab === 'TEAM_TASKS') {
    if (!isSuperAdmin && !isManager) {
      where.assignedToId = staffUser.id;
    }
  } else if (filters.viewTab === 'TODAY') {
    where.dueDate = { gte: startOfToday, lte: endOfToday };
    if (!isSuperAdmin && !isManager) where.assignedToId = staffUser.id;
  } else if (filters.viewTab === 'UPCOMING') {
    where.dueDate = { gt: endOfToday };
    if (!isSuperAdmin && !isManager) where.assignedToId = staffUser.id;
  } else if (filters.viewTab === 'OVERDUE') {
    where.dueDate = { lt: startOfToday };
    where.status = { notIn: ['COMPLETED', 'CANCELLED'] };
    if (!isSuperAdmin && !isManager) where.assignedToId = staffUser.id;
  } else if (filters.viewTab === 'COMPLETED') {
    where.status = 'COMPLETED';
    if (!isSuperAdmin && !isManager) where.assignedToId = staffUser.id;
  } else {
    if (!isSuperAdmin && !isManager) {
      where.OR = [{ assignedToId: staffUser.id }, { createdById: staffUser.id }];
    }
  }

  if (filters.status && filters.status !== 'ALL') {
    where.status = filters.status;
  }
  if (filters.priority && filters.priority !== 'ALL') {
    where.priority = filters.priority;
  }
  if (filters.assignedToId && filters.assignedToId !== 'ALL') {
    where.assignedToId = filters.assignedToId;
  }

  const tasks = await prisma.staffTask.findMany({
    where,
    include: {
      assignedTo: { select: { id: true, fullName: true, email: true } },
      createdBy: { select: { id: true, fullName: true, email: true } },
      customer: { select: { id: true, fullName: true, phoneNumber: true, email: true } },
      lead: { select: { id: true, referenceId: true, title: true, stage: true } },
    },
    orderBy: [{ dueDate: 'asc' }, { createdAt: 'desc' }],
  });

  const sanitized = sanitizeRecord(tasks);

  // Compute metrics across viewable tasks
  const myTasksCount = sanitized.filter(t => t.assignedToId === staffUser.id && t.status !== 'COMPLETED' && t.status !== 'CANCELLED').length;
  const assignedByMeCount = sanitized.filter(t => t.createdById === staffUser.id).length;
  const todayCount = sanitized.filter(t => t.dueDate && new Date(t.dueDate) >= startOfToday && new Date(t.dueDate) <= endOfToday && t.status !== 'COMPLETED').length;
  const overdueCount = sanitized.filter(t => t.dueDate && new Date(t.dueDate) < startOfToday && t.status !== 'COMPLETED' && t.status !== 'CANCELLED').length;
  const completedCount = sanitized.filter(t => t.status === 'COMPLETED').length;

  return {
    tasks: sanitized,
    counts: {
      total: sanitized.length,
      myTasks: myTasksCount,
      assignedByMe: assignedByMeCount,
      today: todayCount,
      overdue: overdueCount,
      completed: completedCount,
    },
  };
}

export async function updateStaffTaskStatus(
  taskId: string,
  newStatus: TaskStatus,
  notes?: string,
  staffUser?: UserContext
) {
  const task = await prisma.staffTask.findUnique({
    where: { id: taskId },
    include: { assignedTo: true, createdBy: true },
  });
  if (!task) throw new Error('Task not found');

  const prevStatus = task.status;
  const existingLogs: any[] = Array.isArray(task.activityLogs) ? (task.activityLogs as any[]) : [];
  existingLogs.push({
    action: 'STATUS_CHANGE',
    actorId: staffUser?.id,
    actorName: staffUser?.fullName || 'Staff',
    timestamp: new Date().toISOString(),
    prevStatus,
    newStatus,
    notes: notes || undefined,
  });

  const updated = await prisma.staffTask.update({
    where: { id: taskId },
    data: {
      status: newStatus,
      completedAt: newStatus === 'COMPLETED' ? new Date() : undefined,
      cancelReason: newStatus === 'CANCELLED' ? (notes || 'Cancelled by staff') : undefined,
      activityLogs: existingLogs,
    },
    include: {
      assignedTo: { select: { id: true, fullName: true, email: true } },
      createdBy: { select: { id: true, fullName: true, email: true } },
      customer: { select: { id: true, fullName: true, phoneNumber: true, email: true } },
      lead: { select: { id: true, referenceId: true, title: true } },
    },
  });

  await recordCrmAuditEvent({
    userId: staffUser?.id,
    userEmail: staffUser?.email,
    userName: staffUser?.fullName,
    action: newStatus === 'COMPLETED' ? 'TASK_COMPLETED' : newStatus === 'CANCELLED' ? 'TASK_CANCELLED' : 'TASK_STATUS_CHANGED',
    entityType: 'StaffTask',
    entityId: taskId,
    details: `Task ${task.taskNumber} status changed from ${prevStatus} to ${newStatus} by ${staffUser?.fullName || 'Staff'}.`,
    beforeDataJson: { status: prevStatus },
    afterDataJson: { status: newStatus, notes },
  });

  return sanitizeRecord(updated);
}

export async function reassignStaffTask(
  taskId: string,
  targetUserId: string,
  notes?: string,
  staffUser?: UserContext
) {
  const task = await prisma.staffTask.findUnique({
    where: { id: taskId },
    include: { assignedTo: true },
  });
  if (!task) throw new Error('Task not found');

  const targetUser = await prisma.user.findFirst({
    where: { id: targetUserId, status: 'ACTIVE', isDeleted: false },
  });
  if (!targetUser) throw new Error('Target employee record is not active or does not exist.');

  const prevAssignee = task.assignedTo?.fullName || 'Unassigned';
  const existingLogs: any[] = Array.isArray(task.activityLogs) ? (task.activityLogs as any[]) : [];
  existingLogs.push({
    action: 'REASSIGNED',
    actorId: staffUser?.id,
    actorName: staffUser?.fullName || 'Staff',
    timestamp: new Date().toISOString(),
    prevAssignee,
    newAssignee: targetUser.fullName,
    notes: notes || undefined,
  });

  const updated = await prisma.staffTask.update({
    where: { id: taskId },
    data: {
      assignedToId: targetUser.id,
      status: task.status === 'NEW' ? 'ASSIGNED' : task.status,
      activityLogs: existingLogs,
    },
    include: {
      assignedTo: { select: { id: true, fullName: true, email: true } },
      createdBy: { select: { id: true, fullName: true, email: true } },
      customer: { select: { id: true, fullName: true, phoneNumber: true, email: true } },
      lead: { select: { id: true, referenceId: true, title: true } },
    },
  });

  await recordCrmAuditEvent({
    userId: staffUser?.id,
    userEmail: staffUser?.email,
    userName: staffUser?.fullName,
    action: 'TASK_REASSIGNED',
    entityType: 'StaffTask',
    entityId: taskId,
    details: `Task ${task.taskNumber} reassigned from ${prevAssignee} to ${targetUser.fullName} by ${staffUser?.fullName || 'Staff'}.`,
    beforeDataJson: { assignedTo: prevAssignee },
    afterDataJson: { assignedTo: targetUser.fullName, notes },
  });

  return sanitizeRecord(updated);
}

// =========================================================================
// WHATSAPP LEADS CRM MODULE
// =========================================================================

export async function getWhatsAppLeadsList(
  filters: { status?: string; assignedToId?: string; search?: string; unassignedOnly?: boolean },
  staffUser: UserContext
) {
  const where: any = { channel: 'WHATSAPP' };

  if (filters.status && filters.status !== 'ALL') {
    where.status = filters.status;
  }
  if (filters.unassignedOnly) {
    where.assignedUserId = null;
  } else if (filters.assignedToId && filters.assignedToId !== 'ALL') {
    where.assignedUserId = filters.assignedToId;
  }

  const conversations = await prisma.inboxConversation.findMany({
    where,
    include: {
      assignedTo: { select: { id: true, fullName: true, email: true } },
      customer: {
        select: {
          id: true,
          fullName: true,
          phoneNumber: true,
          email: true,
          city: true,
        },
      },
      lead: {
        select: {
          id: true,
          referenceId: true,
          title: true,
          stage: true,
          serviceType: true,
          priorityLevel: true,
        },
      },
      messages: {
        orderBy: { createdAt: 'desc' },
        take: 15,
      },
    },
    orderBy: { lastMessageAt: 'desc' },
  });

  let sanitized = sanitizeRecord(conversations);

  if (filters.search && filters.search.trim()) {
    const q = filters.search.trim().toLowerCase();
    sanitized = sanitized.filter(c =>
      (c.senderName || '').toLowerCase().includes(q) ||
      (c.senderIdentity || '').toLowerCase().includes(q) ||
      (c.lastMessageSnippet || '').toLowerCase().includes(q) ||
      (c.customer?.fullName || '').toLowerCase().includes(q) ||
      (c.customer?.phoneNumber || '').toLowerCase().includes(q) ||
      (c.lead?.referenceId || '').toLowerCase().includes(q)
    );
  }

  const counts = {
    all: sanitized.length,
    new: sanitized.filter(c => c.status === 'NEW').length,
    open: sanitized.filter(c => c.status === 'OPEN').length,
    pending: sanitized.filter(c => c.status === 'PENDING').length,
    converted: sanitized.filter(c => c.status === 'CONVERTED').length,
    resolved: sanitized.filter(c => c.status === 'RESOLVED').length,
    spam: sanitized.filter(c => c.status === 'SPAM').length,
    unassigned: sanitized.filter(c => !c.assignedUserId).length,
  };

  return { conversations: sanitized, counts };
}

export async function updateWhatsAppLeadStatus(
  conversationId: string,
  newStatus: InboxStatus,
  staffUser: UserContext
) {
  const conv = await prisma.inboxConversation.findUnique({
    where: { id: conversationId },
  });
  if (!conv) throw new Error('WhatsApp enquiry conversation not found');

  const updated = await prisma.inboxConversation.update({
    where: { id: conversationId },
    data: { status: newStatus },
    include: {
      assignedTo: { select: { id: true, fullName: true, email: true } },
      customer: true,
      lead: true,
    },
  });

  await recordCrmAuditEvent({
    userId: staffUser?.id,
    userEmail: staffUser?.email,
    userName: staffUser?.fullName,
    action: 'WHATSAPP_STATUS_CHANGED',
    entityType: 'InboxConversation',
    entityId: conversationId,
    details: `WhatsApp enquiry for ${conv.senderName} (${conv.senderIdentity}) status updated to ${newStatus} by ${staffUser.fullName}.`,
    beforeDataJson: { status: conv.status },
    afterDataJson: { status: newStatus },
  });

  return sanitizeRecord(updated);
}

export async function assignWhatsAppLead(
  conversationId: string,
  targetUserId: string | null,
  staffUser: UserContext
) {
  let validTargetUserId: string | null = null;
  let newStaffName = 'Unassigned';

  if (targetUserId && targetUserId !== 'UNASSIGNED') {
    const user = await prisma.user.findFirst({
      where: { id: targetUserId, status: 'ACTIVE', isDeleted: false },
    });
    if (!user) throw new Error('Target employee record is not active or does not exist.');
    validTargetUserId = user.id;
    newStaffName = user.fullName;
  }

  const updated = await prisma.inboxConversation.update({
    where: { id: conversationId },
    data: { assignedUserId: validTargetUserId },
    include: {
      assignedTo: { select: { id: true, fullName: true, email: true } },
      customer: true,
      lead: true,
    },
  });

  // If conversation has a lead, also assign the lead to maintain consistency!
  if (updated.leadId && validTargetUserId) {
    try {
      await prisma.lead.update({
        where: { id: updated.leadId },
        data: { assignedUserId: validTargetUserId },
      });
    } catch {}
  }

  await recordCrmAuditEvent({
    userId: staffUser?.id,
    userEmail: staffUser?.email,
    userName: staffUser?.fullName,
    action: 'WHATSAPP_LEAD_ASSIGNED',
    entityType: 'InboxConversation',
    entityId: conversationId,
    details: `WhatsApp enquiry for ${updated.senderName} assigned to ${newStaffName} by ${staffUser.fullName}.`,
    afterDataJson: { assignedTo: newStaffName, assignedUserId: validTargetUserId },
  });

  return sanitizeRecord(updated);
}

export async function convertWhatsAppLeadToCrmLead(
  conversationId: string,
  options?: { serviceType?: ServiceType; title?: string; destination?: string },
  staffUser?: UserContext
) {
  const conv = await prisma.inboxConversation.findUnique({
    where: { id: conversationId },
    include: { customer: true, lead: true },
  });
  if (!conv) throw new Error('Conversation not found');

  if (conv.leadId && conv.lead) {
    return sanitizeRecord(conv.lead);
  }

  let customerId = conv.customerId;
  if (!customerId) {
    // Check if customer exists by phone
    const cleanPhone = conv.senderIdentity.replace(/\D/g, '').slice(-10);
    let existingCust = await prisma.customer.findFirst({
      where: { phoneNumber: { contains: cleanPhone }, isDeleted: false },
    });
    if (!existingCust) {
      existingCust = await prisma.customer.create({
        data: {
          fullName: conv.senderName || 'WhatsApp Customer',
          phoneCountryCode: '+91',
          phoneNumber: cleanPhone,
          normalizedPhone: `+91${cleanPhone}`,
          preferredChannel: 'WHATSAPP',
          marketingConsent: true,
        },
      });
    }
    customerId = existingCust.id;
  }

  const leadTitle = options?.title || `WhatsApp Enquiry - ${options?.destination || conv.senderName}`;
  const validAssignee = conv.assignedUserId || (staffUser?.id ? await resolveValidUserId(staffUser.id) : null);

  const createdLead = await createLeadWithUniqueReference('WP-LEAD', () => ({
    data: {
      customerId,
      serviceType: options?.serviceType || 'GENERAL',
      stage: 'NEW',
      priorityLevel: 'MEDIUM',
      source: 'WHATSAPP',
      assignedUserId: validAssignee,
      title: leadTitle,
      description: conv.lastMessageSnippet || 'Inbound WhatsApp enquiry',
    },
  }));
  const lead = await prisma.lead.findUniqueOrThrow({
    where: { id: createdLead.id },
    include: {
      customer: true,
      assignedTo: { select: { id: true, fullName: true, email: true } },
    },
  });

  await prisma.inboxConversation.update({
    where: { id: conversationId },
    data: {
      leadId: lead.id,
      customerId,
      status: 'CONVERTED',
    },
  });

  await recordCrmAuditEvent({
    userId: staffUser?.id,
    userEmail: staffUser?.email,
    userName: staffUser?.fullName,
    action: 'WHATSAPP_CONVERTED_TO_LEAD',
    entityType: 'Lead',
    entityId: lead.id,
    details: `Converted WhatsApp enquiry for ${conv.senderName} (${conv.senderIdentity}) into CRM Lead ${lead.referenceId}.`,
    afterDataJson: { leadId: lead.id, referenceId: lead.referenceId },
  });

  // Google Sheets sync
  try {
    googleSheetsSync.appendEnquiryLead({
      referenceId: lead.referenceId,
      customerName: lead.customer.fullName,
      phoneNumber: lead.customer.phoneNumber,
      email: lead.customer.email,
      serviceCategory: lead.serviceType,
      destinationOrPackage: leadTitle,
      stage: 'NEW',
      priority: 'MEDIUM',
      assignedEmployee: lead.assignedTo?.fullName || 'Unassigned',
      notes: conv.lastMessageSnippet || '',
    }).catch((e: any) => console.warn('[Google Sheets Sync Notice]:', e.message));
  } catch {}

  return sanitizeRecord(lead);
}

export async function linkWhatsAppLeadToCustomer(
  conversationId: string,
  customerId: string,
  staffUser: UserContext
) {
  const customer = await prisma.customer.findUnique({
    where: { id: customerId },
  });
  if (!customer) throw new Error('Customer not found');

  const updated = await prisma.inboxConversation.update({
    where: { id: conversationId },
    data: { customerId: customer.id },
    include: {
      customer: true,
      assignedTo: true,
      lead: true,
    },
  });

  await recordCrmAuditEvent({
    userId: staffUser?.id,
    userEmail: staffUser?.email,
    userName: staffUser?.fullName,
    action: 'WHATSAPP_LEAD_LINKED',
    entityType: 'InboxConversation',
    entityId: conversationId,
    details: `Linked WhatsApp enquiry (${updated.senderIdentity}) to customer ${customer.fullName} (${customer.id}) by ${staffUser.fullName}.`,
    afterDataJson: { conversationId, customerId: customer.id, customerName: customer.fullName },
  });

  return sanitizeRecord(updated);
}


// =========================================================================
// 5. UNIFIED ENQUIRY INBOX & META WEBHOOKS
// =========================================================================

export async function createOrUpdateInboxConversationForLead(lead: any) {
  try {
    const channelMap: Record<string, InboxChannel> = {
      WEBSITE: 'WEBSITE',
      WHATSAPP: 'WHATSAPP',
      INSTAGRAM: 'INSTAGRAM',
      FACEBOOK: 'FACEBOOK',
      PHONE_CALL: 'PHONE_CALL',
      WALK_IN: 'WALK_IN',
    };

    const channel: InboxChannel = channelMap[lead.source?.toUpperCase()] || 'WEBSITE';
    const senderIdentity = lead.contactPhone || lead.customer?.normalizedPhone || lead.customer?.phoneNumber || lead.contactEmail || lead.customer?.email || lead.contactName || lead.customer?.fullName || 'Unknown';

    // Find existing open conversation for this customer/identity
    let conversation = await prisma.inboxConversation.findFirst({
      where: {
        channel,
        senderIdentity,
        status: { in: ['NEW', 'OPEN', 'PENDING'] },
      },
    });

    const snippet = lead.description || `${lead.serviceType} enquiry: ${lead.origin || ''} -> ${lead.destination || ''}`.trim();

    if (conversation) {
      conversation = await prisma.inboxConversation.update({
        where: { id: conversation.id },
        data: {
          leadId: lead.id,
          customerId: lead.customerId,
          lastMessageAt: new Date(),
          lastMessageSnippet: snippet,
          unreadCount: { increment: 1 },
        },
      });
    } else {
      conversation = await prisma.inboxConversation.create({
        data: {
          channel,
          senderIdentity,
          senderName: lead.contactName || lead.customer?.fullName || 'Valued Guest',
          subject: lead.title || `${lead.serviceType} Enquiry`,
          status: 'NEW',
          priority: lead.priorityLevel || 'MEDIUM',
          customerId: lead.customerId,
          leadId: lead.id,
          assignedUserId: lead.assignedUserId,
          lastMessageAt: new Date(),
          lastMessageSnippet: snippet,
          unreadCount: 1,
        },
      });
    }

    // Add first inbox message
    await prisma.inboxMessage.create({
      data: {
        conversationId: conversation.id,
        direction: 'INBOUND',
        senderType: 'CUSTOMER',
        senderId: senderIdentity,
        senderName: lead.contactName || lead.customer?.fullName || 'Customer',
        content: snippet || `New ${lead.serviceType} enquiry submitted via ${lead.source}.`,
      },
    });

    return conversation;
  } catch (err) {
    console.error('[createOrUpdateInboxConversationForLead Error]:', err);
    return null;
  }
}

export async function getInboxConversationsList(
  filters: { channel?: string; status?: string; search?: string; assignedUserId?: string },
  staffUser: UserContext
) {
  const where: any = {};
  if (filters.channel && filters.channel !== 'ALL') {
    where.channel = filters.channel as InboxChannel;
  }
  if (filters.status && filters.status !== 'ALL') {
    where.status = filters.status as InboxStatus;
  }
  const andClauses: any[] = [];
  if (staffUser.role === 'SALES_EXECUTIVE' && staffUser.id) {
    andClauses.push({
      OR: [
        { assignedUserId: staffUser.id },
        { assignedUserId: null },
      ],
    });
  } else if (filters.assignedUserId && filters.assignedUserId !== 'ALL') {
    where.assignedUserId = filters.assignedUserId === 'UNASSIGNED' ? null : filters.assignedUserId;
  }

  if (filters.search && filters.search.trim().length > 0) {
    const q = filters.search.trim();
    andClauses.push({
      OR: [
        { senderName: { contains: q, mode: 'insensitive' } },
        { senderIdentity: { contains: q, mode: 'insensitive' } },
        { subject: { contains: q, mode: 'insensitive' } },
        { lastMessageSnippet: { contains: q, mode: 'insensitive' } },
      ],
    });
  }

  if (andClauses.length > 0) {
    where.AND = andClauses;
  }

  const conversations = await prisma.inboxConversation.findMany({
    where,
    include: {
      customer: { select: { id: true, fullName: true, phoneNumber: true, email: true } },
      lead: { select: { id: true, referenceId: true, stage: true, priorityLevel: true, title: true } },
      assignedTo: { select: { id: true, fullName: true } },
      messages: {
        orderBy: { createdAt: 'desc' },
        take: 1,
      },
    },
    orderBy: { lastMessageAt: 'desc' },
  });

  return sanitizeRecord(conversations);
}

export async function getInboxConversationDetail(conversationId: string) {
  const conversation = await prisma.inboxConversation.findUnique({
    where: { id: conversationId },
    include: {
      customer: {
        include: {
          bookings: { select: { id: true, bookingReference: true, status: true } },
          flightHolds: { select: { id: true, pnr: true, status: true } },
        },
      },
      lead: {
        include: {
          activities: { orderBy: { createdAt: 'desc' }, take: 5 },
          followUps: { orderBy: { dueDate: 'asc' } },
        },
      },
      assignedTo: { select: { id: true, fullName: true, email: true } },
      messages: {
        orderBy: { createdAt: 'asc' },
      },
    },
  });

  if (!conversation) return null;

  // Mark as read
  await prisma.inboxConversation.update({
    where: { id: conversationId },
    data: { unreadCount: 0 },
  });

  return sanitizeRecord(conversation);
}

export async function sendInboxMessageReply(
  conversationIdOrInput: string | { conversationId: string; messageContent?: string; messageText?: string; channel?: string },
  messageTextOrStaff?: string | UserContext,
  maybeStaffUser?: UserContext
) {
  let conversationId: string;
  let text: string;
  let staffUser: UserContext;

  if (typeof conversationIdOrInput === 'object') {
    conversationId = conversationIdOrInput.conversationId;
    text = (conversationIdOrInput.messageContent || conversationIdOrInput.messageText || '').trim();
    staffUser = (messageTextOrStaff as UserContext) || { id: '3fb5cc1b-4278-4d0b-8715-4356fd8e2f2e', fullName: 'Staff', email: 'staff@varniholidays.com', role: 'SUPER_ADMIN' };
  } else {
    conversationId = conversationIdOrInput;
    text = String(messageTextOrStaff || '').trim();
    staffUser = maybeStaffUser || { id: '3fb5cc1b-4278-4d0b-8715-4356fd8e2f2e', fullName: 'Staff', email: 'staff@varniholidays.com', role: 'SUPER_ADMIN' };
  }

  const conversation = await prisma.inboxConversation.findUnique({
    where: { id: conversationId },
    include: { customer: true },
  });

  if (!conversation) throw new Error('Conversation not found');

  if (!text) throw new Error('Message content cannot be empty');

  let providerMessageId: string | null = null;
  let rawDispatchStatus: string = 'SENT';
  let clickToChatUrl: string | undefined;

  // If channel is WHATSAPP, attempt Meta Cloud API dispatch
  if (conversation.channel === 'WHATSAPP') {
    const phone = conversation.senderIdentity;
    try {
      const dispatchRes = await sendCustomerWhatsApp({
        phoneNumber: phone,
        recipientName: conversation.senderName,
        category: 'DOCUMENTS_SHARED' as any,
        messageText: text,
      });
      providerMessageId = dispatchRes.messageId;
      rawDispatchStatus = dispatchRes.deliveryStatus;
      clickToChatUrl = dispatchRes.clickToChatUrl;
    } catch (e: any) {
      console.warn('[sendInboxMessageReply WhatsApp Error]:', e);
      rawDispatchStatus = 'FAILED';
    }
  }

  // Map dispatch status strictly to Prisma WhatsAppMessageStatus enum (RECEIVED | SENT | DELIVERED | READ | FAILED)
  const prismaMessageStatus = rawDispatchStatus === 'FAILED' ? 'FAILED' : 'SENT';

  // Create message record
  const msg = await prisma.inboxMessage.create({
    data: {
      conversationId,
      direction: 'OUTBOUND',
      senderType: 'HUMAN_AGENT',
      senderId: staffUser.id || 'staff',
      senderName: staffUser.fullName,
      content: text,
      providerMessageId: providerMessageId || `local-${Date.now()}`,
      status: prismaMessageStatus as any,
      metadata: {
        deliveryStatus: rawDispatchStatus,
        ...(clickToChatUrl ? { clickToChatUrl } : {}),
      } as any,
    },
  });

  // Update conversation
  await prisma.inboxConversation.update({
    where: { id: conversationId },
    data: {
      lastMessageAt: new Date(),
      lastMessageSnippet: text,
      status: 'OPEN',
    },
  });

  const sanitizedMsg = sanitizeRecord(msg);
  return {
    ...sanitizedMsg,
    message: sanitizedMsg,
  };
}

export async function createManualEnquiry(input: {
  channel: InboxChannel;
  senderName?: string;
  customerName?: string;
  senderPhone?: string;
  phoneNumber?: string;
  senderEmail?: string;
  customerEmail?: string;
  subject: string;
  details?: string;
  initialMessage?: string;
  priority?: PriorityLevel;
  serviceType?: string;
  origin?: string;
  destination?: string;
  budgetInr?: number;
  estimatedBudgetInr?: number;
  assignedUserId?: string;
}, staffUser: UserContext) {
  const name = input.senderName || input.customerName || 'Valued Guest';
  const phone = input.senderPhone || input.phoneNumber || '';
  const email = input.senderEmail || input.customerEmail;
  const details = input.details || input.initialMessage || '';
  const budget = input.budgetInr || input.estimatedBudgetInr;

  // Create lead record which automatically creates customer & inbox conversation
  const lead = await createLeadRecord({
    title: input.subject,
    description: details,
    serviceType: input.serviceType || 'GENERAL',
    source: input.channel,
    priorityLevel: input.priority || 'MEDIUM',
    customerName: name,
    customerPhone: phone,
    customerEmail: email,
    origin: input.origin,
    destination: input.destination,
    estimatedBudgetInr: budget,
    assignedUserId: input.assignedUserId || staffUser.id || undefined,
  }, staffUser);

  const conversation = await prisma.inboxConversation.findFirst({
    where: { leadId: lead.id },
    include: { messages: true },
  });

  return sanitizeRecord({
    lead,
    conversation: conversation || lead,
  });
}

// =========================================================================
// 6. REAL-TIME CRM DASHBOARD METRICS
// =========================================================================

export async function getCrmAnalyticsMetrics(
  dateFilter: 'TODAY' | '7D' | '30D' | 'MONTH' | 'ALL' = '30D',
  staffUser: UserContext
) {
  const now = new Date();
  let gteDate: Date | null = null;

  if (dateFilter === 'TODAY') {
    gteDate = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  } else if (dateFilter === '7D') {
    gteDate = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  } else if (dateFilter === '30D') {
    gteDate = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
  } else if (dateFilter === 'MONTH') {
    gteDate = new Date(now.getFullYear(), now.getMonth(), 1);
  }

  const whereTime: any = gteDate ? { createdAt: { gte: gteDate } } : {};
  const baseLeadWhere = { isDeleted: false, ...whereTime };

  // Fetch counts
  const [
    totalLeads,
    newLeads,
    contactedLeads,
    quotedLeads,
    negotiationLeads,
    wonLeads,
    lostLeads,
    unassignedLeads,
    assignedToMeLeads,
    leadsBySourceRaw,
    users,
    followUpsOverdue,
    followUpsToday,
  ] = await Promise.all([
    prisma.lead.count({ where: baseLeadWhere }),
    prisma.lead.count({ where: { ...baseLeadWhere, stage: { in: ['NEW', 'REQUESTS'] } } }),
    prisma.lead.count({ where: { ...baseLeadWhere, stage: { in: ['CONTACTED', 'GENERAL'] } } }),
    prisma.lead.count({ where: { ...baseLeadWhere, stage: { in: ['QUOTED', 'PRIORITY'] } } }),
    prisma.lead.count({ where: { ...baseLeadWhere, stage: 'NEGOTIATION' } }),
    prisma.lead.count({ where: { ...baseLeadWhere, stage: { in: ['WON', 'CONVERTED'] } } }),
    prisma.lead.count({ where: { ...baseLeadWhere, stage: { in: ['LOST', 'CLOSED'] } } }),
    prisma.lead.count({ where: { ...baseLeadWhere, assignedUserId: null } }),
    staffUser.id ? prisma.lead.count({ where: { ...baseLeadWhere, assignedUserId: staffUser.id } }) : 0,
    prisma.lead.groupBy({
      by: ['source'],
      where: baseLeadWhere,
      _count: { id: true },
    }),
    prisma.user.findMany({
      where: { isDeleted: false },
      select: {
        id: true,
        fullName: true,
        email: true,
        userRoles: { select: { role: { select: { code: true } } } },
      },
    }),
    prisma.followUp.count({
      where: {
        status: 'PENDING',
        dueDate: { lt: new Date(now.getFullYear(), now.getMonth(), now.getDate()) },
      },
    }),
    prisma.followUp.count({
      where: {
        status: 'PENDING',
        dueDate: {
          gte: new Date(now.getFullYear(), now.getMonth(), now.getDate()),
          lte: new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1),
        },
      },
    }),
  ]);

  // Conversion rate calculation
  const closedLeads = wonLeads + lostLeads;
  const conversionRate = totalLeads > 0 ? Math.round((wonLeads / totalLeads) * 100) : 0;

  // Source breakdown
  const sourceBreakdown = leadsBySourceRaw.map((s) => ({
    source: s.source || 'Website',
    count: s._count.id,
    percentage: totalLeads > 0 ? Math.round((s._count.id / totalLeads) * 100) : 0,
  }));

  // Fetch all leads with amounts and bookings in parallel (also reused for employee-wise performance)
  const [allLeadsWithAmounts, allBookingsWithAmounts] = await Promise.all([
    prisma.lead.findMany({
      where: baseLeadWhere,
      select: {
        id: true,
        stage: true,
        source: true,
        lossReason: true,
        expectedValueInr: true,
        estimatedBudgetInr: true,
        assignedUserId: true,
      },
    }),
    prisma.booking.findMany({
      where: {
        isDeleted: false,
        ...(gteDate ? { createdAt: { gte: gteDate } } : {}),
      },
      select: {
        id: true,
        totalAmountInr: true,
        managedByUserId: true,
        status: true,
      },
    }),
  ]);

  const employeePerformance = users
    .filter(u => u.userRoles.some(r => ['SUPER_ADMIN', 'ADMIN', 'SALES', 'TRAVEL_SPECIALIST', 'SALES_MANAGER', 'SALES_EXECUTIVE', 'OWNER'].includes(r.role.code)))
    .map((u) => {
      const myLeads = allLeadsWithAmounts.filter(l => l.assignedUserId === u.id);
      const total = myLeads.length;
      const won = myLeads.filter(l => ['WON', 'CONVERTED'].includes(l.stage)).length;
      const lost = myLeads.filter(l => ['LOST', 'CLOSED'].includes(l.stage)).length;
      const inProgress = total - won - lost;
      const rate = total > 0 ? Math.round((won / total) * 100) : 0;

      return {
        userId: u.id,
        name: u.fullName,
        email: u.email,
        totalAssigned: total,
        wonCount: won,
        lostCount: lost,
        inProgressCount: inProgress,
        conversionRate: rate,
      };
    })
    .sort((a, b) => b.totalAssigned - a.totalAssigned);

  const pipelineValueInr = allLeadsWithAmounts
    .filter(l => ['NEW', 'CONTACTED', 'QUOTED', 'NEGOTIATION', 'REQUESTS', 'GENERAL', 'PRIORITY'].includes(l.stage))
    .reduce((sum, l) => sum + Number(l.expectedValueInr || l.estimatedBudgetInr || 0), 0);

  const realizedRevenueInr = allBookingsWithAmounts
    .filter(b => b.status === 'CONFIRMED' || (b.status as any) === 'VOUCHERED')
    .reduce((sum, b) => sum + Number(b.totalAmountInr || 0), 0);

  const sumStage = (stages: string[]) =>
    allLeadsWithAmounts
      .filter(l => stages.includes(l.stage))
      .reduce((sum, l) => sum + Number(l.expectedValueInr || l.estimatedBudgetInr || 0), 0);

  const stageBreakdown = [
    { stage: 'NEW', label: 'New Inquiries', count: newLeads, valueInr: sumStage(['NEW', 'REQUESTS']) },
    { stage: 'CONTACTED', label: 'Contacted', count: contactedLeads, valueInr: sumStage(['CONTACTED', 'GENERAL']) },
    { stage: 'QUOTED', label: 'Proposal Sent', count: quotedLeads, valueInr: sumStage(['QUOTED', 'PRIORITY']) },
    { stage: 'NEGOTIATION', label: 'Negotiation', count: negotiationLeads, valueInr: sumStage(['NEGOTIATION']) },
    { stage: 'WON', label: 'Won / Booked', count: wonLeads, valueInr: sumStage(['WON', 'CONVERTED']) },
    { stage: 'LOST', label: 'Lost / Closed', count: lostLeads, valueInr: sumStage(['LOST', 'CLOSED']) },
  ];

  // Loss reason breakdown
  const lossReasonCounts: Record<string, number> = {};
  for (const l of allLeadsWithAmounts) {
    if (['LOST', 'CLOSED'].includes(l.stage) && l.lossReason) {
      lossReasonCounts[l.lossReason] = (lossReasonCounts[l.lossReason] || 0) + 1;
    }
  }
  const lossReasonBreakdown = Object.entries(lossReasonCounts).map(([reason, count]) => ({
    reason,
    count,
  })).sort((a, b) => b.count - a.count);

  const staffPerformance = employeePerformance.map((emp) => {
    const wonBookings = allBookingsWithAmounts.filter(b => b.managedByUserId === emp.userId);
    const wonRevenueInr = wonBookings.reduce((sum, b) => sum + Number(b.totalAmountInr || 0), 0);
    return {
      staffId: emp.userId,
      name: emp.name,
      email: emp.email,
      assignedCount: emp.totalAssigned,
      wonCount: emp.wonCount,
      winRate: emp.conversionRate,
      wonRevenueInr,
    };
  });

  return {
    dateFilter,
    kpis: {
      totalLeads,
      wonDeals: wonLeads,
      lostDeals: lostLeads,
      conversionRate,
      pipelineValueInr,
      realizedRevenueInr,
    },
    stageBreakdown,
    sourceBreakdown,
    staffPerformance,
    lossReasonBreakdown,
    totalLeads,
    newLeads,
    contactedLeads,
    quotedLeads,
    negotiationLeads,
    wonLeads,
    lostLeads,
    unassignedLeads,
    assignedToMeLeads,
    conversionRate,
    followUpsOverdue,
    followUpsToday,
    employeePerformance,
  };
}

export async function getWhatsAppWebhookDiagnostics() {
  const verifyTokenConfigured = Boolean(
    process.env.WHATSAPP_VERIFY_TOKEN || process.env.META_WEBHOOK_VERIFY_TOKEN
  );
  const appSecretConfigured = Boolean(
    process.env.WHATSAPP_APP_SECRET || process.env.META_APP_SECRET
  );
  const apiTokenConfigured = Boolean(
    process.env.WHATSAPP_API_TOKEN || process.env.META_ACCESS_TOKEN
  );
  const phoneNumberIdConfigured = Boolean(
    process.env.WHATSAPP_PHONE_NUMBER_ID || process.env.META_PHONE_NUMBER_ID
  );
  const wabaIdConfigured = Boolean(
    process.env.WHATSAPP_BUSINESS_ACCOUNT_ID || process.env.META_WABA_ID
  );

  const [totalEvents, recentEvents, messageCount, statusCount, errorCount] = await Promise.all([
    prisma.whatsAppWebhookEvent.count(),
    prisma.whatsAppWebhookEvent.findMany({
      orderBy: { createdAt: 'desc' },
      take: 20,
      select: {
        id: true,
        metaEventId: true,
        eventType: true,
        fromPhone: true,
        processed: true,
        processedAt: true,
        error: true,
        createdAt: true,
      },
    }),
    prisma.whatsAppWebhookEvent.count({ where: { eventType: 'message' } }),
    prisma.whatsAppWebhookEvent.count({ where: { eventType: 'status' } }),
    prisma.whatsAppWebhookEvent.count({ where: { error: { not: null } } }),
  ]);

  return sanitizeRecord({
    config: {
      verifyTokenConfigured,
      appSecretConfigured,
      apiTokenConfigured,
      phoneNumberIdConfigured,
      wabaIdConfigured,
      graphApiVersion: process.env.WHATSAPP_GRAPH_API_VERSION || 'v21.0',
      webhookPath: '/api/webhooks/whatsapp',
    },
    stats: {
      totalEvents,
      messageCount,
      statusCount,
      errorCount,
    },
    recentEvents,
  });
}

// ==========================================
// 7. UNIFIED INQUIRIES (SERVER-SIDE PAGINATED) & 360 DOSSIER
// ==========================================

export interface UnifiedInquiriesQuery {
  page?: number;
  pageSize?: number;
  search?: string;
  source?: string;
  serviceType?: string;
  stage?: string;
  assignedUserId?: string;
  baliPackageNumber?: string;
  destinationFilter?: string;
  bookingTypeFilter?: string;
  customerCategoryFilter?: string;
  currencyFilter?: string;
  departureDate?: string;
  sortBy?: 'createdAt' | 'updatedAt' | 'travelStartDate' | 'stage';
  sortDir?: 'asc' | 'desc';
}

export async function getUnifiedInquiriesPaginated(
  params: UnifiedInquiriesQuery,
  staffUser: UserContext
) {
  const page = Math.max(1, params.page || 1);
  const pageSize = Math.min(100, Math.max(10, params.pageSize || 20));
  const skip = (page - 1) * pageSize;

  const where: Prisma.LeadWhereInput = { isDeleted: false };

  if (!['SUPER_ADMIN', 'ADMIN', 'SALES'].includes(staffUser.role)) {
    where.OR = [{ assignedUserId: staffUser.id }, { assignedUserId: null }];
  }

  if (params.serviceType && params.serviceType !== 'ALL') {
    where.serviceType = params.serviceType as ServiceType;
  }

  if (params.stage && params.stage !== 'ALL') {
    where.stage = params.stage as PipelineStage;
  }

  if (params.assignedUserId === 'UNASSIGNED') {
    where.assignedUserId = null;
  } else if (params.assignedUserId && params.assignedUserId !== 'ALL') {
    where.assignedUserId = params.assignedUserId;
  }

  if (params.baliPackageNumber && params.baliPackageNumber !== 'ALL') {
    const pkgNum = params.baliPackageNumber.trim();
    where.packageDetail = {
      rateBasis: { startsWith: `Bali bali-pkg-${pkgNum}` },
    };
  }

  const extraAnd: Prisma.LeadWhereInput[] = [];
  if (params.destinationFilter === 'BALI') {
    extraAnd.push({
      OR: [
        { destination: { contains: 'Bali', mode: 'insensitive' } },
        { packageDetail: { rateBasis: { startsWith: 'Bali ' } } },
      ],
    });
  } else if (params.destinationFilter === 'KAILASH') {
    extraAnd.push({
      OR: [
        { destination: { contains: 'Kailash', mode: 'insensitive' } },
        { packageDetail: { rateBasis: { startsWith: 'Kailash ' } } },
      ],
    });
  }

  if (params.bookingTypeFilter && params.bookingTypeFilter !== 'ALL') {
    extraAnd.push({
      packageDetail: { bookingType: params.bookingTypeFilter },
    });
  }

  if (params.customerCategoryFilter && params.customerCategoryFilter !== 'ALL') {
    extraAnd.push({
      packageDetail: { customerCategory: params.customerCategoryFilter },
    });
  }

  if (params.currencyFilter && params.currencyFilter !== 'ALL') {
    extraAnd.push({
      packageDetail: { currency: params.currencyFilter },
    });
  }

  if (extraAnd.length > 0) {
    where.AND = [...(Array.isArray(where.AND) ? where.AND : where.AND ? [where.AND] : []), ...extraAnd];
  }

  if (params.departureDate && /^\d{4}-\d{2}-\d{2}$/.test(params.departureDate.trim())) {
    const start = new Date(`${params.departureDate.trim()}T00:00:00.000Z`);
    const end = new Date(start);
    end.setUTCDate(end.getUTCDate() + 1);
    const dateFilter: Prisma.LeadWhereInput = {
      OR: [
        { travelStartDate: { gte: start, lt: end } },
        { packageDetail: { preferredTravelDate: { gte: start, lt: end } } },
      ],
    };
    where.AND = [...(Array.isArray(where.AND) ? where.AND : where.AND ? [where.AND] : []), dateFilter];
  }

  if (params.source && params.source !== 'ALL') {
    if (params.source === 'WHATSAPP_ALL') {
      where.source = { in: ['WHATSAPP', 'WHATSAPP_BOT'] };
    } else if (params.source === 'WEBSITE_ALL') {
      where.source = { in: ['WEBSITE', 'WEBSITE_PACKAGE', 'WEBSITE_FLIGHT', 'WEBSITE_HOTEL', 'WEBSITE_CUSTOM', 'WEBSITE_VISA', 'WEBSITE_INSURANCE', 'WEBSITE_PACKAGE_PAGE', 'WEBSITE_FLIGHT_FORM', 'WEBSITE_HOTEL_FORM', 'WEBSITE_CUSTOM_PLANNER', 'WEBSITE_VISA_PAGE', 'WEBSITE_TRAVEL_INSURANCE', 'WEBSITE_CONTACT_FORM'] };
    } else {
      where.source = { contains: params.source, mode: 'insensitive' };
    }
  }

  if (params.search && params.search.trim()) {
    const q = params.search.trim();
    const searchOr: Prisma.LeadWhereInput[] = [
      { referenceId: { contains: q, mode: 'insensitive' } },
      { title: { contains: q, mode: 'insensitive' } },
      { destination: { contains: q, mode: 'insensitive' } },
      { origin: { contains: q, mode: 'insensitive' } },
      { contactName: { contains: q, mode: 'insensitive' } },
      { customer: { fullName: { contains: q, mode: 'insensitive' } } },
      { customer: { phoneNumber: { contains: q } } },
      { customer: { email: { contains: q, mode: 'insensitive' } } },
      { packageDetail: { variantName: { contains: q, mode: 'insensitive' } } },
      { packageDetail: { package: { title: { contains: q, mode: 'insensitive' } } } },
    ];
    where.AND = [...(Array.isArray(where.AND) ? where.AND : where.AND ? [where.AND] : []), { OR: searchOr }];
  }

  const sortBy = params.sortBy || 'updatedAt';
  const sortDir = params.sortDir || 'desc';
  const orderBy: Prisma.LeadOrderByWithRelationInput = { [sortBy]: sortDir };

  const [total, items] = await Promise.all([
    prisma.lead.count({ where }),
    prisma.lead.findMany({
      where,
      select: {
        id: true,
        referenceId: true,
        contactName: true,
        contactEmail: true,
        contactPhone: true,
        serviceType: true,
        stage: true,
        priorityLevel: true,
        source: true,
        title: true,
        origin: true,
        destination: true,
        travelStartDate: true,
        travelEndDate: true,
        passengerCount: true,
        assignedUserId: true,
        createdAt: true,
        updatedAt: true,
        customer: {
          select: {
            id: true,
            fullName: true,
            phoneCountryCode: true,
            phoneNumber: true,
          },
        },
        assignedTo: {
          select: { id: true, fullName: true },
        },
        packageDetail: {
          select: {
            packageNameSnapshot: true,
            variantName: true,
            rateBasis: true,
            quotedUnitPriceInr: true,
            quotedTotalPriceInr: true,
            preferredTravelDate: true,
            adultsCount: true,
            childrenWithBedCount: true,
            roomsCount: true,
            vehicleType: true,
            package: { select: { title: true, slug: true } },
          },
        },
      },
      orderBy,
      skip,
      take: pageSize,
    }),
  ]);

  return sanitizeRecord({
    items,
    total,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
  });
}

export async function getInquiryDossierById(leadId: string) {
  const lead = await prisma.lead.findFirst({
    where: { id: leadId, isDeleted: false },
    include: {
      customer: {
        select: {
          id: true,
          fullName: true,
          email: true,
          phoneCountryCode: true,
          phoneNumber: true,
          city: true,
          country: true,
          preferredChannel: true,
          createdAt: true,
        },
      },
      assignedTo: { select: { id: true, fullName: true, email: true, phone: true } },
      flightDetail: { include: { segments: { orderBy: { segmentOrder: 'asc' } } } },
      packageDetail: { include: { package: { select: { id: true, title: true, slug: true } } } },
      kailashJourneySession: {
        include: {
          events: {
            orderBy: { createdAt: 'asc' },
            take: 60,
          },
        },
      },
      visaDetail: true,
      customHolidayDetail: true,
      insuranceDetail: true,
      followUps: {
        include: { user: { select: { id: true, fullName: true } } },
        orderBy: { dueDate: 'asc' },
        take: 30,
      },
      quotations: {
        select: {
          id: true,
          quotationReference: true,
          title: true,
          totalAmountInr: true,
          status: true,
          validUntil: true,
          createdAt: true,
          createdByUser: { select: { id: true, fullName: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 20,
      },
      booking: {
        include: {
          payments: {
            orderBy: { createdAt: 'desc' },
            take: 20,
          },
          managedBy: { select: { id: true, fullName: true } },
        },
      },
      activities: {
        include: { user: { select: { id: true, fullName: true } } },
        orderBy: { createdAt: 'desc' },
        take: 50,
      },
      inboxConversations: {
        select: {
          id: true,
          channel: true,
          status: true,
          senderIdentity: true,
          lastMessageAt: true,
          messages: {
            select: {
              id: true,
              direction: true,
              senderType: true,
              senderName: true,
              content: true,
              createdAt: true,
            },
            orderBy: { createdAt: 'desc' },
            take: 30,
          },
        },
        orderBy: { lastMessageAt: 'desc' },
        take: 3,
      },
    },
  });

  if (!lead) return null;

  const [customerUpdates, staffTasks] = await Promise.all([
    prisma.customerUpdate.findMany({
      where: { customerId: lead.customerId },
      select: {
        id: true,
        channel: true,
        subject: true,
        messageContent: true,
        status: true,
        createdAt: true,
        sentBy: { select: { id: true, fullName: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 20,
    }),
    prisma.staffTask.findMany({
      where: { leadId: lead.id },
      select: {
        id: true,
        title: true,
        status: true,
        priority: true,
        dueDate: true,
        assignedTo: { select: { id: true, fullName: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 20,
    }),
  ]);

  return sanitizeRecord({
    ...lead,
    customerUpdates,
    staffTasks,
  });
}
