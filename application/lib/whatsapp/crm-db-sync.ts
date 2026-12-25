/**
 * VARNI HOLIDAYS - Neon PostgreSQL CRM Persistence for WhatsApp Bot
 * Ensures every WhatsApp Bot query (partial or completed) is persisted in
 * Prisma (Customer, Lead, Flight/Visa/Package details, Booking, InboxConversation)
 * so staff immediately see WhatsApp queries across /admin/leads, /admin/wp-leads,
 * /admin/enquiries, and /admin/bookings.
 */

import { Prisma, ServiceType, PriorityLevel, TripType, CabinClass, VisaCategory } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { parseWhatsAppPhoneIdentity } from './webhook-handler';
import { WhatsAppSessionData } from './types';
import { googleSheetsSync } from '@/lib/integrations/google-sheets';
import { notifyVisaSpecialistOnNewEnquiry } from './visa-specialist-notify';

export interface PersistWhatsAppEnquiryInput {
  phone: string;
  customerName: string;
  customerEmail?: string | null;
  referenceId: string;
  serviceType: ServiceType;
  priorityLevel?: PriorityLevel;
  title: string;
  description: string;
  origin?: string | null;
  destination?: string | null;
  passengerCount?: number;
  expectedValueInr?: number | null;
  travelDateLabel?: string | null;
  conversationId?: string;
  existingLeadId?: string | null;
  createBooking?: boolean;
  hotelTier?: string | null;
  flightDetail?: {
    tripType?: TripType;
    adultsCount?: number;
    childrenCount?: number;
    infantsCount?: number;
    cabinClass?: CabinClass;
    originAirport?: string;
    destinationAirport?: string;
    departureDateLabel?: string;
  };
  visaDetail?: {
    destinationCountry: string;
    visaCategory?: VisaCategory;
    applicantCount?: number;
  };
  packageDetail?: {
    packageSlug?: string;
    adultsCount?: number;
    roomsCount?: number;
    vehicleType?: string | null;
    quotedUnitPriceInr?: number | null;
    quotedTotalPriceInr?: number | null;
  };
}

export async function upsertPrismaCustomerForWhatsApp(
  phone: string,
  fullName: string,
  email?: string | null
) {
  const parsed = parseWhatsAppPhoneIdentity(phone);
  const digits = phone.replace(/\D/g, '');
  const normalizedPhone = parsed?.normalizedPhone || (digits ? `+${digits}` : phone);
  const searchTail = parsed?.searchTail || digits.slice(-10) || phone;
  const countryCode = parsed?.countryCode || '+91';
  const localNumber = parsed?.localNumber || digits.slice(-10) || digits;

  let customer = await prisma.customer.findFirst({
    where: {
      isDeleted: false,
      OR: [
        { normalizedPhone },
        ...(searchTail.length >= 7 ? [{ phoneNumber: { endsWith: searchTail } }] : []),
        ...(email ? [{ normalizedEmail: email.trim().toLowerCase() }] : []),
      ],
    },
    orderBy: { createdAt: 'asc' },
  });

  if (!customer) {
    customer = await prisma.customer.create({
      data: {
        fullName: fullName || `WhatsApp ${searchTail}`,
        email: email || null,
        normalizedEmail: email ? email.trim().toLowerCase() : null,
        phoneCountryCode: countryCode,
        phoneNumber: localNumber,
        normalizedPhone,
        marketingConsent: true,
        preferredChannel: 'WHATSAPP',
      },
    });
  } else {
    const needsUpdate =
      (fullName &&
        fullName !== 'Valued Traveler' &&
        (customer.fullName.startsWith('WhatsApp ') || customer.fullName === 'WhatsApp Caller')) ||
      (email && !customer.email);
    if (needsUpdate) {
      customer = await prisma.customer.update({
        where: { id: customer.id },
        data: {
          ...(fullName &&
          fullName !== 'Valued Traveler' &&
          (customer.fullName.startsWith('WhatsApp ') || customer.fullName === 'WhatsApp Caller')
            ? { fullName }
            : {}),
          ...(email && !customer.email
            ? { email: email.trim(), normalizedEmail: email.trim().toLowerCase() }
            : {}),
        },
      });
    }
  }

  return customer;
}

export async function persistWhatsAppBotEnquiryToDb(input: PersistWhatsAppEnquiryInput): Promise<{
  customerId: string;
  leadId: string;
  bookingReference?: string;
} | null> {
  try {
    const customer = await upsertPrismaCustomerForWhatsApp(
      input.phone,
      input.customerName,
      input.customerEmail
    );

    // Find linked conversation if not supplied
    let conversationId = input.conversationId;
    let existingLeadId = input.existingLeadId;
    const parsed = parseWhatsAppPhoneIdentity(input.phone);
    const tail = parsed?.searchTail || input.phone.replace(/\D/g, '').slice(-10);

    if (!conversationId || !existingLeadId) {
      const conv = await prisma.inboxConversation.findFirst({
        where: {
          channel: 'WHATSAPP',
          OR: [
            { customerId: customer.id },
            ...(tail.length >= 7 ? [{ senderIdentity: { contains: tail } }] : []),
          ],
        },
        orderBy: { updatedAt: 'desc' },
      });
      if (conv) {
        if (!conversationId) conversationId = conv.id;
        if (!existingLeadId) existingLeadId = conv.leadId;
      }
    }

    // Check if existingLeadId can be upgraded in-place (only if it's still an initial GENERAL WhatsApp placeholder)
    let canUpgradeInPlace = false;
    if (existingLeadId) {
      const existingLead = await prisma.lead.findUnique({
        where: { id: existingLeadId },
        select: { id: true, serviceType: true, source: true },
      });
      if (
        existingLead &&
        existingLead.serviceType === 'GENERAL' &&
        (existingLead.source === 'WHATSAPP' || existingLead.source === 'WHATSAPP_BOT')
      ) {
        canUpgradeInPlace = true;
      }
    }

    const decimalValue =
      input.expectedValueInr && input.expectedValueInr > 0
        ? new Prisma.Decimal(input.expectedValueInr)
        : null;

    let leadRecord;
    if (canUpgradeInPlace && existingLeadId) {
      leadRecord = await prisma.lead.update({
        where: { id: existingLeadId },
        data: {
          referenceId: input.referenceId,
          serviceType: input.serviceType,
          stage: 'NEW',
          priorityLevel: input.priorityLevel || 'HIGH',
          source: 'WHATSAPP_BOT',
          title: input.title,
          description: input.description,
          origin: input.origin || null,
          destination: input.destination || null,
          passengerCount: input.passengerCount || 1,
          ...(decimalValue
            ? { expectedValueInr: decimalValue, estimatedBudgetInr: decimalValue }
            : {}),
        },
      });
    } else {
      leadRecord = await prisma.lead.create({
        data: {
          referenceId: input.referenceId,
          serviceType: input.serviceType,
          stage: 'NEW',
          priorityLevel: input.priorityLevel || 'HIGH',
          source: 'WHATSAPP_BOT',
          customerId: customer.id,
          title: input.title,
          description: input.description,
          origin: input.origin || null,
          destination: input.destination || null,
          passengerCount: input.passengerCount || 1,
          ...(decimalValue
            ? { expectedValueInr: decimalValue, estimatedBudgetInr: decimalValue }
            : {}),
        },
      });
    }

    // Service-specific child details (best-effort so Lead never fails)
    if (input.flightDetail) {
      try {
        const existingFlight = await prisma.flightEnquiryDetail.findUnique({
          where: { leadId: leadRecord.id },
        });
        if (!existingFlight) {
          await prisma.flightEnquiryDetail.create({
            data: {
              leadId: leadRecord.id,
              tripType: input.flightDetail.tripType || 'ROUND_TRIP',
              adultsCount: input.flightDetail.adultsCount || 1,
              childrenCount: input.flightDetail.childrenCount || 0,
              infantsCount: input.flightDetail.infantsCount || 0,
              cabinClass: input.flightDetail.cabinClass || 'ECONOMY',
              specialRequirements: input.flightDetail.departureDateLabel
                ? `Preferred travel: ${input.flightDetail.departureDateLabel}`
                : null,
              segments: {
                create: [
                  {
                    segmentOrder: 1,
                    originAirport: input.flightDetail.originAirport || input.origin || 'TBD',
                    destinationAirport:
                      input.flightDetail.destinationAirport || input.destination || 'TBD',
                    departureDate: new Date(),
                  },
                ],
              },
            },
          });
        }
      } catch (e: any) {
        console.warn('[WhatsApp CRM Sync] Flight detail skipped:', e?.message);
      }
    }

    if (input.visaDetail) {
      try {
        const existingVisa = await prisma.visaEnquiryDetail.findUnique({
          where: { leadId: leadRecord.id },
        });
        if (!existingVisa) {
          await prisma.visaEnquiryDetail.create({
            data: {
              leadId: leadRecord.id,
              destinationCountry: input.visaDetail.destinationCountry,
              visaCategory: input.visaDetail.visaCategory || 'TOURIST',
              applicantCount: input.visaDetail.applicantCount || 1,
              applicantNationality: 'Indian',
              residenceCountry: 'India',
            },
          });
        }
      } catch (e: any) {
        console.warn('[WhatsApp CRM Sync] Visa detail skipped:', e?.message);
      }
    }

    if (input.serviceType === 'VISA') {
      await notifyVisaSpecialistOnNewEnquiry({
        leadId: leadRecord.id,
        referenceId: leadRecord.referenceId,
        customerName: input.customerName || customer.fullName || 'Traveler',
        customerPhone: input.phone,
        customerEmail: input.customerEmail || customer.email || null,
        destinationCountry: input.visaDetail?.destinationCountry || input.destination || null,
        visaType: input.visaDetail?.visaCategory || 'TOURIST',
        travellersText: `${input.visaDetail?.applicantCount || input.passengerCount || 1} Applicant${(input.visaDetail?.applicantCount || input.passengerCount || 1) === 1 ? '' : 's'}`,
        requirements: input.description || null,
        source: 'WHATSAPP_BOT',
      }).catch(() => {});
    }

    if (input.packageDetail) {
      try {
        const existingPkg = await prisma.packageEnquiryDetail.findUnique({
          where: { leadId: leadRecord.id },
        });
        if (!existingPkg) {
          const matchedPkg = await prisma.package.findFirst({
            where: input.packageDetail.packageSlug
              ? { slug: input.packageDetail.packageSlug }
              : undefined,
            select: { id: true },
          });
          if (matchedPkg) {
            await prisma.packageEnquiryDetail.create({
              data: {
                leadId: leadRecord.id,
                packageId: matchedPkg.id,
                pricingStatus:
                  input.packageDetail.quotedTotalPriceInr &&
                  input.packageDetail.quotedTotalPriceInr > 0
                    ? 'EXACT_MATCH'
                    : 'CUSTOM_QUOTATION_REQUIRED',
                adultsCount: input.packageDetail.adultsCount || 2,
                roomsCount: input.packageDetail.roomsCount || 1,
                vehicleType: input.packageDetail.vehicleType || null,
                quotedUnitPriceInr: input.packageDetail.quotedUnitPriceInr
                  ? new Prisma.Decimal(input.packageDetail.quotedUnitPriceInr)
                  : null,
                quotedTotalPriceInr: input.packageDetail.quotedTotalPriceInr
                  ? new Prisma.Decimal(input.packageDetail.quotedTotalPriceInr)
                  : null,
              },
            });
          }
        }
      } catch (e: any) {
        console.warn('[WhatsApp CRM Sync] Package detail skipped:', e?.message);
      }
    }

    // Create Draft Booking for Package requests when an active staff user exists
    let createdBookingRef: string | undefined;
    if (input.createBooking) {
      try {
        const staff = await prisma.user.findFirst({
          where: { isDeleted: false, status: 'ACTIVE' },
          orderBy: { createdAt: 'asc' },
          select: { id: true },
        });
        if (staff) {
          const existingBkg = await prisma.booking.findUnique({
            where: { leadId: leadRecord.id },
          });
          if (!existingBkg) {
            const totalAmt =
              input.expectedValueInr && input.expectedValueInr > 0
                ? input.expectedValueInr
                : 25000 * (input.passengerCount || 2);
            const bkgRef = `VH-BKG-${new Date().toISOString().slice(0, 7).replace('-', '')}-${Math.floor(1000 + Math.random() * 9000)}`;
            const booking = await prisma.booking.create({
              data: {
                bookingReference: bkgRef,
                leadId: leadRecord.id,
                customerId: customer.id,
                managedByUserId: staff.id,
                status: 'DRAFT',
                totalAmountInr: new Prisma.Decimal(totalAmt),
                paidAmountInr: new Prisma.Decimal(0),
                balanceAmountInr: new Prisma.Decimal(totalAmt),
                travelStartDate: new Date(),
                travelEndDate: new Date(Date.now() + 6 * 24 * 60 * 60 * 1000),
              },
            });
            createdBookingRef = booking.bookingReference;
          } else {
            createdBookingRef = existingBkg.bookingReference;
          }
        }
      } catch (e: any) {
        console.warn('[WhatsApp CRM Sync] Booking creation skipped:', e?.message);
      }
    }

    // Log LeadActivity if an active staff user exists
    try {
      const staff = await prisma.user.findFirst({
        where: { isDeleted: false, status: 'ACTIVE' },
        orderBy: { createdAt: 'asc' },
        select: { id: true },
      });
      if (staff) {
        await prisma.leadActivity.create({
          data: {
            leadId: leadRecord.id,
            userId: staff.id,
            activityType: 'WHATSAPP',
            summary: `WhatsApp Bot Enquiry (${input.referenceId})`,
            details: input.description,
          },
        });
      }
    } catch {}

    // Link Lead to InboxConversation
    if (conversationId) {
      await prisma.inboxConversation
        .update({
          where: { id: conversationId },
          data: {
            leadId: leadRecord.id,
            customerId: customer.id,
            subject: input.title,
          },
        })
        .catch(() => {});
    }

    // Best-effort Google Sheets append
    try {
      googleSheetsSync
        .appendEnquiryLead({
          referenceId: input.referenceId,
          customerName: customer.fullName,
          phoneNumber: `${customer.phoneCountryCode} ${customer.phoneNumber}`,
          email: customer.email || input.customerEmail || undefined,
          serviceCategory: input.serviceType,
          destinationOrPackage: input.title,
          travelDate: input.travelDateLabel || undefined,
          stage: 'NEW',
          priority: input.priorityLevel || 'HIGH',
          assignedEmployee: 'WhatsApp Bot',
          notes: input.description,
        })
        .catch(() => {});
    } catch {}

    return {
      customerId: customer.id,
      leadId: leadRecord.id,
      bookingReference: createdBookingRef,
    };
  } catch (err: any) {
    console.error('[WhatsApp CRM DB Sync Error]:', err?.message || err);
    return null;
  }
}

export function buildWhatsAppPartialSummary(session: WhatsAppSessionData): {
  serviceType: ServiceType;
  summaryTitle: string;
  description: string;
  destination: string | null;
} {
  const d = session.data || {};
  const serviceMap: Record<string, ServiceType> = {
    PACKAGE_BOOKING: 'PACKAGE',
    FLIGHT_BOOKING: 'FLIGHT',
    VISA_ENQUIRY: 'VISA',
  };
  const serviceType: ServiceType = serviceMap[session.flow] || 'GENERAL';

  const parts: string[] = [`WhatsApp Bot Flow: ${session.flow} (Step: ${session.step})`];
  if (d.destination) parts.push(`Destination: ${d.destination}`);
  if (d.durationLabel) parts.push(`Duration: ${d.durationLabel}`);
  if (d.route) parts.push(`Route: ${d.route}`);
  if (d.tripType) parts.push(`Trip Type: ${d.tripType}`);
  if (d.country) parts.push(`Country: ${d.country}`);
  if (d.visaType) parts.push(`Visa Type: ${d.visaType}`);
  if (d.travelDate || d.travelDates) parts.push(`Dates: ${d.travelDate || d.travelDates}`);
  if (d.adultsCount || d.applicantCount) parts.push(`Pax: ${d.adultsCount || d.applicantCount}`);
  if (d.hotelTier) parts.push(`Hotel Tier: ${d.hotelTier}`);
  if (d.customerName) parts.push(`Name: ${d.customerName}`);
  if (d.customerEmail) parts.push(`Email: ${d.customerEmail}`);

  const summaryTitle = `WhatsApp Bot: ${d.destination || d.route || d.country || serviceType} Enquiry (In Progress)`;
  const destination = d.destination ? String(d.destination) : d.country ? String(d.country) : null;

  return {
    serviceType,
    summaryTitle,
    description: parts.join(' | '),
    destination,
  };
}

export async function syncWhatsAppPartialProgressToDb(params: {
  leadId?: string | null;
  conversationId?: string;
  session: WhatsAppSessionData;
  skipConversationSubjectUpdate?: boolean;
}) {
  if (!params.leadId || params.session.flow === 'IDLE') return;

  try {
    const { serviceType, summaryTitle, description, destination } = buildWhatsAppPartialSummary(params.session);

    await prisma.lead.update({
      where: { id: params.leadId },
      data: {
        serviceType,
        source: 'WHATSAPP_BOT',
        title: summaryTitle,
        description,
        ...(destination ? { destination } : {}),
      },
    });

    if (params.conversationId && !params.skipConversationSubjectUpdate) {
      await prisma.inboxConversation
        .update({
          where: { id: params.conversationId },
          data: { subject: summaryTitle },
        })
        .catch(() => {});
    }
  } catch (err: any) {
    console.warn('[WhatsApp Partial Progress Sync Notice]:', err?.message);
  }
}
