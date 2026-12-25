'use server';

import { randomBytes } from 'node:crypto';
import { revalidatePath } from 'next/cache';
import prisma from '@/lib/prisma';
import { requirePermission, hasPermission } from '@/lib/auth/rbac';
import { FlightEnquirySchema } from '@/lib/validation/schemas';
import { validatePhoneNumber } from '@/lib/validation/phone';
import { encryptSensitiveText, maskDocumentNumber } from '@/lib/security/travel-doc-crypto';
import { sendEnquiryConfirmationEmail } from '@/lib/integrations/email-service';

export interface AdminFlightPassengerInput {
  title?: string;
  gender?: string;
  firstName: string;
  lastName: string;
  dateOfBirth?: string;
  passportNumber?: string;
  passportExpiry?: string;
  passportIssueDate?: string;
  placeOfIssue?: string;
  nationality?: string;
  issuingCountry?: string;
  panNumber?: string;
  mealPreference?: string;
  frequentFlyerAirline?: string;
  frequentFlyerNumber?: string;
  specialAssistance?: string;
  wheelchairRequired?: boolean;
}

export interface AdminFlightEnquiryInput {
  idempotencyKey?: string;
  selectedCustomerId?: string | null;
  fullName: string;
  email?: string;
  phoneCountryCode: string;
  phoneNumber: string;
  tripType: 'ONE_WAY' | 'ROUND_TRIP' | 'MULTI_CITY';
  cabinClass: 'ECONOMY' | 'PREMIUM_ECONOMY' | 'BUSINESS' | 'FIRST';
  adultsCount: number;
  childrenCount: number;
  infantsCount: number;
  segments: Array<{
    originAirport: string;
    destinationAirport: string;
    departureDate: string;
    preferredTimeWindow?: string;
  }>;
  returnDate?: string;
  departureFlexibilityDays?: number;
  returnFlexibilityDays?: number;
  mealPreference?: string;
  mealPreferenceDescription?: string;
  wheelchairRequired?: boolean;
  specialRequirements?: string;
  passengers?: AdminFlightPassengerInput[];
  savePrimaryToTravelWallet?: boolean;
  flightItineraryOptions?: any;
}

const flightEnquiryIdempotencyCache = new Map<
  string,
  { createdAt: number; leadId: string; referenceId: string }
>();

function extractIataCode(val: string): string {
  const s = (val || '').trim().toUpperCase();
  if (!s) return '';
  const paren = s.match(/\(([A-Z]{3})\)/);
  if (paren) return paren[1];
  const prefix = s.match(/^([A-Z]{3})(?:\s*-|\s+|$)/);
  if (prefix) return prefix[1];
  return s;
}

function generateFlightRef(): string {
  const d = new Date();
  const datePart = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
  const hex = randomBytes(3).toString('hex').toUpperCase();
  return `FLT-${datePart}-${hex}`;
}

export async function createAdminFlightEnquiryAction(input: AdminFlightEnquiryInput) {
  try {
    const actor = await requirePermission('leads.create');

    const cleanIdemKey = input.idempotencyKey?.trim();
    if (cleanIdemKey) {
      const cached = flightEnquiryIdempotencyCache.get(cleanIdemKey);
      if (cached && Date.now() - cached.createdAt < 5 * 60_000) {
        return {
          success: true,
          leadId: cached.leadId,
          referenceId: cached.referenceId,
          deduplicated: true,
          emailDispatched: false,
        };
      }
    }

    const segments = [...(input.segments || [])];
    if (input.tripType === 'ROUND_TRIP' && segments.length === 1 && input.returnDate) {
      segments.push({
        originAirport: segments[0].destinationAirport,
        destinationAirport: segments[0].originAirport,
        departureDate: input.returnDate,
        preferredTimeWindow: segments[0].preferredTimeWindow || 'Anytime',
      });
    }

    const primarySeg = segments[0] || {
      originAirport: '',
      destinationAirport: '',
      departureDate: '',
    };

    for (const seg of segments) {
      const origIata = extractIataCode(seg.originAirport);
      const destIata = extractIataCode(seg.destinationAirport);
      if (origIata && destIata && origIata === destIata) {
        return { success: false, error: 'Origin and destination airports cannot be the same.' };
      }
    }

    const parsed = FlightEnquirySchema.safeParse({
      fullName: input.fullName,
      email: input.email || '',
      phoneCountryCode: input.phoneCountryCode || '+91',
      phoneNumber: input.phoneNumber,
      tripType: input.tripType,
      originAirport: primarySeg.originAirport,
      destinationAirport: primarySeg.destinationAirport,
      departureDate: primarySeg.departureDate,
      returnDate: input.tripType === 'ROUND_TRIP' ? input.returnDate || '' : '',
      cabinClass: input.cabinClass,
      adultsCount: Number(input.adultsCount) || 1,
      childrenCount: Number(input.childrenCount) || 0,
      infantsCount: Number(input.infantsCount) || 0,
      segments,
      specialRequirements: input.specialRequirements || '',
    });

    if (!parsed.success) {
      const firstErr = parsed.error.errors[0];
      const fieldPath = firstErr?.path?.join('.') || '';
      const fieldLabels: Record<string, string> = {
        fullName: 'Full Name',
        email: 'Email Address',
        phoneCountryCode: 'Country Code',
        phoneNumber: 'Mobile Number',
        originAirport: 'Origin Airport',
        destinationAirport: 'Destination Airport',
        departureDate: 'Departure Date',
        returnDate: 'Return Date',
        adultsCount: 'Adults Count',
      };
      const label = fieldLabels[fieldPath] || fieldPath;
      const rawMsg = firstErr?.message || 'Invalid flight enquiry details.';
      const clearMsg =
        rawMsg === 'Required' && label ? `${label} is required.` : label && !rawMsg.toLowerCase().includes(label.toLowerCase()) ? `${label}: ${rawMsg}` : rawMsg;
      return { success: false, error: clearMsg };
    }

    const data = parsed.data;
    const phoneCheck = validatePhoneNumber(data.phoneCountryCode, data.phoneNumber);
    if (!phoneCheck.isValid || !phoneCheck.normalized) {
      return { success: false, error: phoneCheck.error || 'Invalid mobile number.' };
    }

    const submittedName = data.fullName.trim();
    const submittedEmail = data.email ? data.email.trim() : null;
    const normalizedEmail = submittedEmail ? submittedEmail.toLowerCase() : null;
    const submittedPhone = `${data.phoneCountryCode} ${data.phoneNumber.trim()}`.trim();

    const sanitizedPassengers = (input.passengers || []).map((p) => ({
      title: p.title || 'Mr',
      gender: p.gender || '',
      firstName: (p.firstName || '').trim(),
      lastName: (p.lastName || '').trim(),
      dateOfBirth: p.dateOfBirth || null,
      passportMasked: p.passportNumber ? maskDocumentNumber(p.passportNumber) : null,
      passportExpiry: p.passportExpiry || null,
      passportIssueDate: p.passportIssueDate || null,
      placeOfIssue: p.placeOfIssue || null,
      nationality: p.nationality || null,
      issuingCountry: p.issuingCountry || null,
      panMasked: p.panNumber ? maskDocumentNumber(p.panNumber) : null,
      mealPreference: p.mealPreference || input.mealPreference || null,
      frequentFlyerAirline: p.frequentFlyerAirline || null,
      frequentFlyerNumber: p.frequentFlyerNumber || null,
      specialAssistance: p.specialAssistance || null,
      wheelchairRequired: Boolean(p.wheelchairRequired),
    }));

    const depFlex = Math.max(-1, Math.min(1, Math.trunc(Number(input.departureFlexibilityDays) || 0)));
    const retFlex = Math.max(-1, Math.min(1, Math.trunc(Number(input.returnFlexibilityDays) || 0)));
    const flexParts: string[] = [];
    if (depFlex !== 0) flexParts.push(`Dep ${depFlex > 0 ? `+${depFlex}` : depFlex}d`);
    if (input.tripType === 'ROUND_TRIP' && retFlex !== 0) {
      flexParts.push(`Ret ${retFlex > 0 ? `+${retFlex}` : retFlex}d`);
    }
    const flexSuffix = flexParts.length > 0 ? ` | Date Flexibility: ${flexParts.join(', ')}` : '';
    const hasCustomJsonPayload =
      sanitizedPassengers.length > 0 ||
      Boolean(input.flightItineraryOptions) ||
      depFlex !== 0 ||
      retFlex !== 0;
    const verifiedSegments = data.segments && data.segments.length > 0 ? data.segments : segments;
    const firstSeg = verifiedSegments[0];
    const lastSeg = verifiedSegments[verifiedSegments.length - 1];
    const onwardEndSeg = data.tripType === 'ROUND_TRIP' ? firstSeg : lastSeg;
    const flightTitle = `${firstSeg.originAirport} → ${onwardEndSeg.destinationAirport} (${data.tripType.replace('_', ' ')})`;
    const paxTotal = data.adultsCount + data.childrenCount + data.infantsCount;

    // 30-second duplicate submission guard to prevent duplicate leads & duplicate customer emails
    const thirtySecondsAgo = new Date(Date.now() - 30_000);
    const recentDuplicate = await prisma.lead.findFirst({
      where: {
        serviceType: 'FLIGHT',
        contactPhone: submittedPhone,
        origin: firstSeg.originAirport,
        destination: onwardEndSeg.destinationAirport,
        travelStartDate: new Date(firstSeg.departureDate),
        isDeleted: false,
        createdAt: { gte: thirtySecondsAgo },
      },
      select: { id: true, referenceId: true },
    });
    if (recentDuplicate) {
      return {
        success: true,
        leadId: recentDuplicate.id,
        referenceId: recentDuplicate.referenceId,
        deduplicated: true,
        emailDispatched: false,
      };
    }

    const lead = await prisma.$transaction(async (tx) => {
      let customer = input.selectedCustomerId
        ? await tx.customer.findFirst({
            where: { id: input.selectedCustomerId, isDeleted: false },
          })
        : null;

      if (!customer) {
        customer = await tx.customer.findFirst({
          where: {
            isDeleted: false,
            OR: [
              { normalizedPhone: phoneCheck.normalized! },
              ...(normalizedEmail ? [{ normalizedEmail }] : []),
            ],
          },
        });
      }

      if (!customer) {
        customer = await tx.customer.create({
          data: {
            fullName: submittedName,
            email: submittedEmail,
            phoneCountryCode: data.phoneCountryCode,
            phoneNumber: data.phoneNumber.trim(),
            normalizedPhone: phoneCheck.normalized!,
            normalizedEmail,
            mealPreference: input.mealPreference || null,
            wheelchairRequired: Boolean(input.wheelchairRequired),
          },
        });
      }

      // Optionally sync encrypted PAN / Passport for primary traveller when user has customers.edit or is creator
      const leadPax = input.passengers?.[0];
      if (
        input.savePrimaryToTravelWallet &&
        leadPax &&
        (actor.role === 'SUPER_ADMIN' || hasPermission(actor.permissions, 'customers.edit'))
      ) {
        if (leadPax.panNumber?.trim()) {
          await tx.customer.update({
            where: { id: customer.id },
            data: {
              panEncrypted: encryptSensitiveText(leadPax.panNumber.trim().toUpperCase()),
              panMasked: maskDocumentNumber(leadPax.panNumber.trim().toUpperCase()),
            },
          });
        }
        if (leadPax.passportNumber?.trim()) {
          await tx.customerTravelDocument.create({
            data: {
              customerId: customer.id,
              documentType: 'PASSPORT',
              documentNumberEncrypted: encryptSensitiveText(leadPax.passportNumber.trim().toUpperCase()),
              documentNumberMasked: maskDocumentNumber(leadPax.passportNumber.trim().toUpperCase()),
              firstName: leadPax.firstName || null,
              lastName: leadPax.lastName || null,
              fullNameOnDoc: `${leadPax.firstName || ''} ${leadPax.lastName || ''}`.trim() || submittedName,
              gender: leadPax.gender || null,
              dateOfBirth: leadPax.dateOfBirth ? new Date(leadPax.dateOfBirth) : null,
              issuingCountry: leadPax.issuingCountry || null,
              expiryDate: leadPax.passportExpiry ? new Date(leadPax.passportExpiry) : null,
              ocrVerified: false,
              verifiedByUserId: actor.id,
              verifiedAt: new Date(),
            },
          });
        }
      }

      const referenceId = generateFlightRef();
      const createdLead = await tx.lead.create({
        data: {
          referenceId,
          contactName: submittedName,
          contactEmail: submittedEmail,
          contactPhone: submittedPhone,
          serviceType: 'FLIGHT',
          stage: 'NEW',
          priorityLevel: 'MEDIUM',
          source: 'CRM_MANUAL',
          customerId: customer.id,
          assignedUserId: actor.id,
          title: flightTitle,
          origin: firstSeg.originAirport,
          destination: onwardEndSeg.destinationAirport,
          travelStartDate: new Date(firstSeg.departureDate),
          travelEndDate: data.tripType === 'ROUND_TRIP' && verifiedSegments[1] ? new Date(verifiedSegments[1].departureDate) : null,
          passengerCount: paxTotal,
          description: (data.specialRequirements || `${flightTitle} | ${paxTotal} Pax | ${data.cabinClass}`) + flexSuffix,
          flightDetail: {
            create: {
              tripType: data.tripType,
              adultsCount: data.adultsCount,
              childrenCount: data.childrenCount,
              infantsCount: data.infantsCount,
              cabinClass: data.cabinClass,
              specialRequirements: data.specialRequirements
                ? `${data.specialRequirements}${flexSuffix}`
                : flexParts.length > 0
                ? `Date Flexibility: ${flexParts.join(', ')}`
                : null,
              mealPreferenceCode: input.mealPreference || null,
              mealPreferenceDescription: input.mealPreferenceDescription || null,
              wheelchairAssistanceCode: input.wheelchairRequired ? 'WCHR' : null,
              passengersJson: hasCustomJsonPayload
                ? ({
                    passengers: sanitizedPassengers,
                    itineraryOptions: input.flightItineraryOptions || undefined,
                    dateFlexibility: {
                      departureDays: depFlex,
                      returnDays: input.tripType === 'ROUND_TRIP' ? retFlex : 0,
                    },
                  } as any)
                : undefined,
              segments: {
                create: verifiedSegments.map((seg, i) => ({
                  segmentOrder: i + 1,
                  originAirport: seg.originAirport,
                  destinationAirport: seg.destinationAirport,
                  departureDate: new Date(seg.departureDate),
                  preferredTimeWindow: (seg as any).preferredTimeWindow || 'Anytime',
                })),
              },
            },
          },
          activities: {
            create: {
              userId: actor.id,
              activityType: 'INTERNAL_NOTE',
              summary: 'Complete Flight Enquiry created in Admin CRM',
              details: `Route: ${flightTitle}. Pax: ${paxTotal}. Created by ${actor.fullName}.`,
            },
          },
        },
      });

      await tx.adminNotification.create({
        data: {
          leadId: createdLead.id,
          referenceId: createdLead.referenceId,
          serviceType: 'FLIGHT',
          contactName: submittedName,
          assignedUserId: actor.id,
        },
      });

      return createdLead;
    });

    try {
      revalidatePath('/admin/enquiries');
      revalidatePath('/admin/leads');
    } catch {
      // Ignore outside request context
    }

    // Dispatch customer confirmation email after DB persistence (never roll back lead on email failure)
    let emailDispatched = false;
    if (submittedEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(submittedEmail)) {
      try {
        const emailResult = await Promise.race([
          sendEnquiryConfirmationEmail({
            to: submittedEmail,
            customerName: submittedName,
            referenceId: lead.referenceId,
            serviceType: 'FLIGHT',
            details: {
              originAirport: firstSeg.originAirport,
              destinationAirport: lastSeg.destinationAirport,
              tripType: data.tripType,
              departureDate: firstSeg.departureDate,
              returnDate: data.tripType === 'ROUND_TRIP' ? input.returnDate || null : null,
              adultsCount: data.adultsCount,
              childrenCount: data.childrenCount,
              infantsCount: data.infantsCount,
              cabinClass: data.cabinClass,
              mealPreference: input.mealPreference || undefined,
              wheelchairAssistance: input.wheelchairRequired ? 'Wheelchair / Mobility Assistance' : undefined,
              specialRequirements: data.specialRequirements || null,
              segments: (() => {
                const detailedSegs = input.flightItineraryOptions?.[0]?.segments;
                if (Array.isArray(detailedSegs) && detailedSegs.length > 0 && detailedSegs.some((s) => s.origin || s.destination)) {
                  return detailedSegs
                    .filter((s) => s.origin || s.destination)
                    .map((s) => ({
                      legType: s.legType,
                      airlineName: s.airlineName || undefined,
                      flightNumber: s.flightNumber || undefined,
                      originAirport: s.origin,
                      originIata: s.originIata || undefined,
                      destinationAirport: s.destination,
                      destinationIata: s.destinationIata || undefined,
                      departureDate: s.departureDate || undefined,
                      departureTime: s.departureTime || undefined,
                      arrivalDate: s.arrivalDate || undefined,
                      arrivalTime: s.arrivalTime || undefined,
                      layoverDuration: s.layoverDuration || undefined,
                      layoverAirport: s.layoverAirport || undefined,
                    }));
                }
                return verifiedSegments.map((s, idx) => ({
                  legType: data.tripType === 'ROUND_TRIP' && idx > 0 && idx === verifiedSegments.length - 1 ? 'RETURN' : 'ONWARD',
                  originAirport: s.originAirport,
                  destinationAirport: s.destinationAirport,
                  departureDate: s.departureDate,
                }));
              })(),
            },
          }),
          new Promise<{ success: false; error: string }>((resolve) =>
            setTimeout(() => resolve({ success: false, error: 'Email dispatch timeout (8s)' }), 8000)
          ),
        ]);
        emailDispatched = Boolean(emailResult?.success);
        if (!emailDispatched) {
          console.warn('[AdminFlightEnquiry] Customer confirmation email not delivered for', lead.referenceId, emailResult?.error || 'unknown');
        }
      } catch (emailErr: any) {
        console.warn('[AdminFlightEnquiry] Customer confirmation email error for', lead.referenceId, emailErr?.message || 'unknown');
      }
    }

    if (cleanIdemKey) {
      flightEnquiryIdempotencyCache.set(cleanIdemKey, {
        createdAt: Date.now(),
        leadId: lead.id,
        referenceId: lead.referenceId,
      });
    }

    return {
      success: true,
      leadId: lead.id,
      referenceId: lead.referenceId,
      emailDispatched,
    };
  } catch (err: any) {
    console.error('[createAdminFlightEnquiryAction Error]:', err);
    return {
      success: false,
      error: err?.message || 'Failed to create flight enquiry.',
    };
  }
}
