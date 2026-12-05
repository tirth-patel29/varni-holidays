"use server";

import { z } from "zod";
import { headers } from "next/headers";
import { prisma } from "@/lib/prisma";
import { crmRepo } from "@/lib/crm/store";
import { validatePhoneNumber } from "@/lib/validation/phone";
import { checkRateLimit } from "@/lib/auth/rate-limit";
import {
  FlightEnquirySchema,
  PackageEnquirySchema,
  VisaEnquirySchema,
  CustomHolidayEnquirySchema,
  TravelInsuranceEnquirySchema,
} from "@/lib/validation/schemas";
import { calculateKeralaPrice } from "@/lib/pricing/kerala";
import { findPackageBySlug } from "@/lib/quotations/catalogue";
import { sendEnquiryConfirmationEmail, EnquiryConfirmationParams } from "@/lib/integrations/email-service";
import { runSyncQueueInternal as processSyncQueueAction } from "@/lib/integrations/google-sheets-queue";
import { googleSheetsSync } from "@/lib/integrations/google-sheets";
import { createOrUpdateInboxConversationForLead } from "@/lib/crm/unified-crm-service";

export interface EnquiryActionOptions {
  skipRateLimit?: boolean;
}

function generateReference(prefix: "FLT" | "PKG" | "VIS" | "HOL" | "INS" | "HTL" | "CON"): string {
  const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  const randomSuffix = Math.floor(1000 + Math.random() * 9000);
  return `${prefix}-${dateStr}-${randomSuffix}`;
}

const staffIdCache = new Map<string, { id: string | null; expiresAt: number }>();
const STAFF_CACHE_TTL_MS = 5 * 60 * 1000;

async function resolveSystemStaffId(preferredEmail?: string): Promise<string | null> {
  const cacheKey = preferredEmail || "__DEFAULT__";
  const cached = staffIdCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.id;
  }

  let resolvedId: string | null = null;
  if (preferredEmail) {
    const preferred = await prisma.user.findFirst({
      where: { isDeleted: false, status: "ACTIVE", email: preferredEmail },
      select: { id: true },
    });
    if (preferred) resolvedId = preferred.id;
  }
  if (!resolvedId) {
    const fallback = await prisma.user.findFirst({
      where: { isDeleted: false, status: "ACTIVE" },
      orderBy: { createdAt: "asc" },
      select: { id: true },
    });
    resolvedId = fallback?.id || null;
  }

  staffIdCache.set(cacheKey, { id: resolvedId, expiresAt: Date.now() + STAFF_CACHE_TTL_MS });
  return resolvedId;
}

function getClientIpSafely(): string {
  try {
    const hdrs = headers();
    const forwarded = hdrs.get("x-forwarded-for")?.split(",")[0]?.trim();
    const realIp = hdrs.get("x-real-ip")?.trim();
    return forwarded || realIp || "unknown";
  } catch {
    return "cli-or-internal";
  }
}

async function enforceEnquiryRateLimit(
  scope: string,
  skipRateLimit?: boolean
): Promise<{ allowed: boolean; error?: string }> {
  if (skipRateLimit) return { allowed: true };
  const ip = getClientIpSafely();
  const rl = await checkRateLimit(`enquiry:${scope}:${ip}`, 15, 60);
  if (!rl.allowed) {
    console.warn(`[EnquiryMonitor] RATE_LIMITED service=${scope} retryAfterSec=${rl.retryAfterSeconds}`);
    return {
      allowed: false,
      error: `Too many requests. Please wait ${rl.retryAfterSeconds}s and try again.`,
    };
  }
  return { allowed: true };
}

async function findRecentDuplicateLead(
  customerId: string,
  serviceType: "FLIGHT" | "PACKAGE" | "VISA" | "CUSTOM_HOLIDAY" | "TRAVEL_INSURANCE",
  title: string
): Promise<string | null> {
  const cutoff = new Date(Date.now() - 45_000);
  const existing = await prisma.lead.findFirst({
    where: {
      customerId,
      serviceType,
      title,
      isDeleted: false,
      createdAt: { gte: cutoff },
    },
    orderBy: { createdAt: "desc" },
    select: { referenceId: true },
  });
  return existing?.referenceId || null;
}

async function dispatchEnquiryEmailSafely(
  params: EnquiryConfirmationParams,
  serviceTag: string
): Promise<void> {
  try {
    const res = await sendEnquiryConfirmationEmail(params);
    if (!res.success) {
      console.warn(`[EnquiryMonitor] EMAIL_FAILED service=${serviceTag} ref=${params.referenceId} status=${res.providerStatus}`);
    }
  } catch (err: any) {
    console.warn(`[EnquiryMonitor] EMAIL_EXCEPTION service=${serviceTag} ref=${params.referenceId} err=${err?.name || "Error"}`);
  }
}

function logDbFailure(serviceTag: string, startedAt: number, dbError: any): void {
  const durationMs = Date.now() - startedAt;
  const code = dbError?.code || dbError?.name || "DB_ERROR";
  console.error(`[EnquiryMonitor] DB_ERROR service=${serviceTag} durationMs=${durationMs} code=${code}`);
}

export interface EnquirySubmissionResult {
  success: boolean;
  referenceId?: string;
  error?: string;
  message?: string;
}

// ----------------------------------------------------
// 1. FLIGHT ENQUIRY SUBMISSION
// ----------------------------------------------------
export async function submitFlightEnquiry(
  formData: unknown,
  options?: EnquiryActionOptions
): Promise<EnquirySubmissionResult> {
  const startedAt = Date.now();
  try {
    const rl = await enforceEnquiryRateLimit("FLIGHT", options?.skipRateLimit);
    if (!rl.allowed) return { success: false, error: rl.error };

    const parsed = FlightEnquirySchema.safeParse(formData);
    if (!parsed.success) {
      return { success: false, error: parsed.error.errors[0]?.message || "Validation failed" };
    }

    const data = parsed.data;
    const phoneValidation = validatePhoneNumber(data.phoneCountryCode, data.phoneNumber);
    if (!phoneValidation.isValid || !phoneValidation.normalized) {
      return { success: false, error: phoneValidation.error || "Invalid phone number." };
    }

    const referenceId = generateReference("FLT");

    let dbCustomer: any = null;
    let dbCreatedLead: any = null;

    try {
      dbCustomer = await prisma.customer.findFirst({
        where: { normalizedPhone: phoneValidation.normalized },
      });

      if (!dbCustomer) {
        dbCustomer = await prisma.customer.create({
          data: {
            fullName: data.fullName,
            email: data.email || null,
            phoneCountryCode: data.phoneCountryCode,
            phoneNumber: data.phoneNumber,
            normalizedPhone: phoneValidation.normalized,
            normalizedEmail: data.email ? data.email.toLowerCase().trim() : null,
          },
        });
      }

      const segmentsToCreate =
        data.tripType === "MULTI_CITY" && data.segments && data.segments.length > 0
          ? data.segments.map((seg, idx) => ({
              segmentOrder: seg.segmentOrder || idx + 1,
              originAirport: seg.originAirport,
              destinationAirport: seg.destinationAirport,
              departureDate: new Date(seg.departureDate),
            }))
          : [
              {
                segmentOrder: 1,
                originAirport: data.originAirport,
                destinationAirport: data.destinationAirport,
                departureDate: new Date(data.departureDate),
              },
              ...(data.tripType === "ROUND_TRIP" && data.returnDate
                ? [
                    {
                      segmentOrder: 2,
                      originAirport: data.destinationAirport,
                      destinationAirport: data.originAirport,
                      departureDate: new Date(data.returnDate),
                    },
                  ]
                : []),
            ];

      const routeSummary =
        data.tripType === "MULTI_CITY" && segmentsToCreate.length > 1
          ? segmentsToCreate.map((s, i) => (i === 0 ? `${s.originAirport} → ${s.destinationAirport}` : s.destinationAirport)).join(" → ")
          : `${data.originAirport} → ${data.destinationAirport}`;

      const totalPax = data.adultsCount + data.childrenCount + data.infantsCount;
      const lastSegmentDate =
        segmentsToCreate.length > 1 ? segmentsToCreate[segmentsToCreate.length - 1].departureDate : null;
      const effectiveEndDate =
        data.tripType === "ROUND_TRIP" && data.returnDate
          ? new Date(data.returnDate)
          : data.tripType === "MULTI_CITY"
          ? lastSegmentDate
          : null;

      const activitySummaryDetails = `Route: ${routeSummary} (${data.tripType}, ${data.cabinClass}). Dep: ${data.departureDate}${data.returnDate ? `, Ret: ${data.returnDate}` : ""}. Passengers: ${data.adultsCount} Adults, ${data.childrenCount} Children, ${data.infantsCount} Infants.${data.specialRequirements ? ` Remarks: ${data.specialRequirements}` : ""}`;

      const flightTitle = `${routeSummary} (${data.tripType})`;
      const duplicateRef = await findRecentDuplicateLead(dbCustomer.id, "FLIGHT", flightTitle);
      if (duplicateRef) {
        return {
          success: true,
          referenceId: duplicateRef,
          message: "Flight enquiry already received! A Varni Holidays flight specialist will contact you shortly.",
        };
      }

      const flightStaffId = await resolveSystemStaffId("priya@varniholidays.com");

      dbCreatedLead = await prisma.lead.create({
        data: {
          referenceId,
          serviceType: "FLIGHT",
          stage: "REQUESTS",
          priorityLevel: "MEDIUM",
          source: "WEBSITE_FLIGHT_FORM",
          customerId: dbCustomer.id,
          title: flightTitle,
          description: activitySummaryDetails,
          origin: data.originAirport,
          destination: segmentsToCreate[segmentsToCreate.length - 1]?.destinationAirport || data.destinationAirport,
          travelStartDate: new Date(data.departureDate),
          travelEndDate: effectiveEndDate,
          passengerCount: totalPax,
          flightDetail: {
            create: {
              tripType: data.tripType,
              adultsCount: data.adultsCount,
              childrenCount: data.childrenCount,
              infantsCount: data.infantsCount,
              cabinClass: data.cabinClass,
              mealPreferenceCode: data.mealPreferenceCode || "NO_PREFERENCE",
              mealPreferenceDescription: data.mealPreferenceDescription || "No special meal preference",
              wheelchairAssistanceCode: data.wheelchairAssistanceCode || "NO_ASSISTANCE",
              wheelchairAssistanceDescription: data.wheelchairAssistanceDescription || "No Assistance",
              specialRequirements: data.specialRequirements || null,
              segments: {
                create: segmentsToCreate,
              },
            },
          },
          activities: flightStaffId
            ? {
                create: {
                  userId: flightStaffId,
                  activityType: "INTERNAL_NOTE",
                  summary: "Flight Enquiry received via website",
                  details: activitySummaryDetails,
                },
              }
            : undefined,
        },
      });
      if (dbCreatedLead && dbCustomer) {
        createOrUpdateInboxConversationForLead({
          ...dbCreatedLead,
          customer: dbCustomer,
          description: activitySummaryDetails,
        }).catch(() => {});
      }

      // Direct non-fatal Google Sheets sync including dates & remarks
      googleSheetsSync
        .appendEnquiryLead({
          referenceId,
          customerName: data.fullName,
          phoneNumber: phoneValidation.normalized,
          email: data.email || null,
          serviceCategory: "FLIGHT",
          destinationOrPackage: `${routeSummary} (${data.tripType})`,
          travelDate: data.returnDate ? `${data.departureDate} to ${data.returnDate}` : data.departureDate,
          stage: "NEW",
          priority: "MEDIUM",
          assignedEmployee: "Unassigned",
          notes: `Pax: ${data.adultsCount}A/${data.childrenCount}C/${data.infantsCount}I | Class: ${data.cabinClass}${data.specialRequirements ? ` | Remarks: ${data.specialRequirements}` : ""}`,
        })
        .catch(() => {});
    } catch (dbError) {
      logDbFailure("FLIGHT", startedAt, dbError);
      return {
        success: false,
        error: "Unable to save your flight enquiry right now. Please try again or call our desk directly.",
      };
    }

    // Direct CRM Store Synchronization (local dev fallback only)
    if (process.env.VERCEL !== "1") try {
      let cust = crmRepo.findCustomerByPhoneOrEmail(phoneValidation.normalized, data.email);
      if (!cust) {
        cust = crmRepo.saveCustomer({
          id: dbCustomer?.id || `cust-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          fullName: data.fullName,
          email: data.email || null,
          phoneCountryCode: data.phoneCountryCode,
          phoneNumber: data.phoneNumber,
          normalizedPhone: phoneValidation.normalized,
          normalizedEmail: data.email ? data.email.toLowerCase().trim() : null,
          duplicateWarning: false,
          isDeleted: false,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        });
      } else if (data.fullName.trim().toLowerCase() !== cust.fullName.trim().toLowerCase()) {
        cust.duplicateWarning = true;
        cust.duplicateNotes = `Name discrepancy: previous "${cust.fullName}", new "${data.fullName}"`;
        crmRepo.saveCustomer(cust);
      }

      const newLead = crmRepo.saveLead({
        id: dbCreatedLead?.id || `lead-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        referenceId,
        serviceType: 'FLIGHT',
        stage: 'REQUESTS',
        priorityLevel: 'MEDIUM',
        source: 'WEBSITE_FLIGHT_FORM',
        customerId: cust.id,
        assignedUserId: 'usr-priya-sharma-flights',
        flightDetail: {
          tripType: data.tripType,
          originAirport: data.originAirport,
          destinationAirport:
            data.tripType === 'MULTI_CITY' && data.segments && data.segments.length > 0
              ? data.segments[data.segments.length - 1].destinationAirport
              : data.destinationAirport,
          departureDate: data.departureDate,
          returnDate: data.returnDate || null,
          adultsCount: data.adultsCount,
          childrenCount: data.childrenCount,
          infantsCount: data.infantsCount,
          cabinClass: data.cabinClass,
          mealPreferenceCode: data.mealPreferenceCode || "NO_PREFERENCE",
          mealPreferenceDescription: data.mealPreferenceDescription || "No special meal preference",
          wheelchairAssistanceCode: data.wheelchairAssistanceCode || "NO_ASSISTANCE",
          wheelchairAssistanceDescription: data.wheelchairAssistanceDescription || "No Assistance",
          specialRequirements: data.specialRequirements,
          segments:
            data.tripType === 'MULTI_CITY' && data.segments
              ? data.segments.map((s, idx) => ({
                  segmentOrder: s.segmentOrder || idx + 1,
                  originAirport: s.originAirport,
                  destinationAirport: s.destinationAirport,
                  departureDate: s.departureDate,
                }))
              : undefined,
        },
        isDeleted: false,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });

      crmRepo.addActivity({
        leadId: newLead.id,
        userId: 'usr-priya-sharma-flights',
        userName: 'System Dispatcher',
        type: 'NOTE',
        title: 'New Flight Enquiry Received',
        description: `Customer submitted website flight request: ${data.originAirport} → ${data.destinationAirport} (${data.tripType}) for ${data.adultsCount} Adults. Meal: ${data.mealPreferenceDescription || 'None'}. Wheelchair: ${data.wheelchairAssistanceDescription || 'None'}.`,
      });

      // Trigger instant background sync to Google Sheets
      processSyncQueueAction().catch((e) => console.warn('Flight Sheets sync err:', e));
    } catch (crmErr) {
      console.warn("CRM store sync failed:", crmErr);
    }

    // Automated instant customer acknowledgement email via Resend (non-fatal, timeout-bounded)
    if (data.email) {
      await dispatchEnquiryEmailSafely(
        {
          to: data.email,
          customerName: data.fullName,
          referenceId,
          serviceType: 'FLIGHT',
          details: {
            originAirport: data.originAirport,
            destinationAirport: data.destinationAirport,
            tripType: data.tripType,
            departureDate: data.departureDate,
            returnDate: data.returnDate,
            adultsCount: data.adultsCount,
            childrenCount: data.childrenCount,
            infantsCount: data.infantsCount,
            cabinClass: data.cabinClass,
            mealPreference: data.mealPreferenceDescription,
            wheelchairAssistance: data.wheelchairAssistanceDescription,
            specialRequirements: data.specialRequirements,
          },
        },
        "FLIGHT"
      );
    }

    console.info(`[EnquiryMonitor] ENQUIRY_SAVED service=FLIGHT ref=${referenceId} durationMs=${Date.now() - startedAt}`);
    return {
      success: true,
      referenceId,
      message: "Flight enquiry submitted successfully! A Varni Holidays flight specialist will contact you shortly.",
    };
  } catch (error: any) {
    return { success: false, error: error.message || "Failed to submit flight enquiry." };
  }
}

// ----------------------------------------------------
// 2. TOUR PACKAGE ENQUIRY SUBMISSION
// ----------------------------------------------------
export async function submitPackageEnquiry(
  formData: unknown,
  options?: EnquiryActionOptions
): Promise<EnquirySubmissionResult> {
  const startedAt = Date.now();
  try {
    const rl = await enforceEnquiryRateLimit("PACKAGE", options?.skipRateLimit);
    if (!rl.allowed) return { success: false, error: rl.error };

    const parsed = PackageEnquirySchema.safeParse(formData);
    if (!parsed.success) {
      return { success: false, error: parsed.error.errors[0]?.message || "Validation failed" };
    }

    const data = parsed.data;
    const phoneValidation = validatePhoneNumber(data.phoneCountryCode, data.phoneNumber);
    if (!phoneValidation.isValid || !phoneValidation.normalized) {
      return { success: false, error: phoneValidation.error || "Invalid phone number." };
    }

    const referenceId = generateReference("PKG");

    const duration = data.duration === '5N6D' ? '5N6D' : '6N7D';
    const durationLabel = duration === '5N6D' ? '5 Nights / 6 Days' : '6 Nights / 7 Days';
    const packageName = `Kerala ${durationLabel} Winter CPAI`;

    // Server-side authoritative price calculation
    const pricingResult = calculateKeralaPrice({
      duration,
      hotelTier: data.hotelTier,
      configCode: data.configCode,
      adultsCount: data.adultsCount,
      childrenWithBedCount: data.childrenWithBedCount,
      childrenNoBedCount: data.childrenNoBedCount,
      infantsCount: data.infantsCount,
      includeHouseboatUpgrade: data.includeHouseboatUpgrade,
      includeMealPlan: data.includeMealPlan,
      includeAthirapillyTrip: data.includeAthirapillyTrip,
      includeKanyakumariTrip: data.includeKanyakumariTrip,
    });

    let dbCustomer: any = null;
    let dbCreatedLead: any = null;

    try {
      dbCustomer = await prisma.customer.findFirst({
        where: { normalizedPhone: phoneValidation.normalized },
      });

      if (!dbCustomer) {
        dbCustomer = await prisma.customer.create({
          data: {
            fullName: data.fullName,
            email: data.email || null,
            phoneCountryCode: data.phoneCountryCode,
            phoneNumber: data.phoneNumber,
            normalizedPhone: phoneValidation.normalized,
            normalizedEmail: data.email ? data.email.toLowerCase().trim() : null,
          },
        });
      }

      let pkg = await prisma.package.findUnique({
        where: { slug: data.packageSlug },
      });

      if (!pkg) {
        const catPkg = findPackageBySlug(data.packageSlug);
        const rawForm = formData as any;
        const resolvedTitle =
          catPkg?.title ||
          rawForm?.packageTitle ||
          rawForm?.packageName ||
          (data.packageSlug.includes("kerala")
            ? "Kerala 6N/7D Winter CPAI"
            : data.packageSlug.replace(/-/g, " ").replace(/\b\w/g, (c: string) => c.toUpperCase()));
        const resolvedDest =
          catPkg?.destination ||
          rawForm?.destination ||
          (data.packageSlug.includes("kerala") ? "Kerala, India" : resolvedTitle);
        pkg = await prisma.package.create({
          data: {
            slug: data.packageSlug,
            title: resolvedTitle,
            destination: resolvedDest,
            region: catPkg?.destination || resolvedDest,
            durationDays: catPkg?.durationDays || 7,
            durationNights: catPkg?.durationNights || 6,
            pickupLocation: "As per itinerary",
            dropLocation: "As per itinerary",
            overview: `${resolvedTitle} (${resolvedDest})`,
            heroImageUrl: "https://images.unsplash.com/photo-1602216056096-3b40cc0c9944",
            inclusions: catPkg?.inclusions || [],
            exclusions: catPkg?.exclusions || [],
            importantNotes: [],
          },
        });
      }

      const pkgPax = data.adultsCount + (data.childrenWithBedCount || 0) + (data.childrenNoBedCount || 0) + (data.infantsCount || 0);
      const duplicateRef = await findRecentDuplicateLead(dbCustomer.id, "PACKAGE", pkg.title);
      if (duplicateRef) {
        return {
          success: true,
          referenceId: duplicateRef,
          message: `Package enquiry already received! Reference: ${duplicateRef}.`,
        };
      }

      const pkgStaffId = await resolveSystemStaffId("harshil@varniholidays.com");

      dbCreatedLead = await prisma.lead.create({
        data: {
          referenceId,
          serviceType: "PACKAGE",
          stage: "REQUESTS",
          priorityLevel: "HIGH",
          source: "WEBSITE_PACKAGE_PAGE",
          customerId: dbCustomer.id,
          title: pkg.title,
          destination: pkg.destination || pkg.title,
          travelStartDate: data.preferredTravelDate ? new Date(data.preferredTravelDate) : null,
          passengerCount: pkgPax,
          description: `Package: ${pkg.title} (${data.hotelTier})${data.specialRequests ? ` | Remarks: ${data.specialRequests}` : ""}`,
          packageDetail: {
            create: {
              packageId: pkg.id,
              pricingStatus: pricingResult.pricingStatus,
              preferredTravelDate: data.preferredTravelDate ? new Date(data.preferredTravelDate) : null,
              adultsCount: data.adultsCount,
              childrenWithBedCount: data.childrenWithBedCount,
              childrenNoBedCount: data.childrenNoBedCount,
              infantsCount: data.infantsCount,
              roomsCount: pricingResult.roomCount,
              vehicleType: pricingResult.matchedVehicleType,
              quotedUnitPriceInr: pricingResult.unitPricePerAdult,
              quotedTotalPriceInr: pricingResult.totalEstimate,
              currency: "INR",
              rateBasis: pricingResult.rateBasis,
              priceSnapshotJson: JSON.parse(JSON.stringify(pricingResult)),
              specialRequests: data.specialRequests || null,
            },
          },
          activities: pkgStaffId
            ? {
                create: {
                  userId: pkgStaffId,
                  activityType: "INTERNAL_NOTE",
                  summary: "Package Enquiry submitted",
                  details: `Package: ${pkg.title} (${data.hotelTier}). Estimate: ₹${pricingResult.totalEstimate ? pricingResult.totalEstimate.toLocaleString("en-IN") : "Custom Quote Required"}.`,
                },
              }
            : undefined,
        },
      });
      if (dbCreatedLead && dbCustomer) {
        createOrUpdateInboxConversationForLead({
          ...dbCreatedLead,
          customer: dbCustomer,
          description: `${(data as any).originAirport ? `Flight: ${(data as any).originAirport} → ${(data as any).destinationAirport}` : (data as any).destinationCountry ? `Destination: ${(data as any).destinationCountry}` : 'Travel Enquiry'}`,
        }).catch(() => {});
      }
    } catch (dbError) {
      logDbFailure("FLIGHT", startedAt, dbError);
      return {
        success: false,
        error: "Unable to save your flight enquiry right now. Please try again or call our desk directly.",
      };
    }

    // Direct CRM Store Synchronization (local dev fallback only)
    if (process.env.VERCEL !== "1") try {
      let cust = crmRepo.findCustomerByPhoneOrEmail(phoneValidation.normalized, data.email);
      if (!cust) {
        cust = crmRepo.saveCustomer({
          id: dbCustomer?.id || `cust-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          fullName: data.fullName,
          email: data.email || null,
          phoneCountryCode: data.phoneCountryCode,
          phoneNumber: data.phoneNumber,
          normalizedPhone: phoneValidation.normalized,
          normalizedEmail: data.email ? data.email.toLowerCase().trim() : null,
          duplicateWarning: false,
          isDeleted: false,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        });
      } else if (data.fullName.trim().toLowerCase() !== cust.fullName.trim().toLowerCase()) {
        cust.duplicateWarning = true;
        cust.duplicateNotes = `Name discrepancy: previous "${cust.fullName}", new "${data.fullName}"`;
        crmRepo.saveCustomer(cust);
      }

      const newLead = crmRepo.saveLead({
        id: dbCreatedLead?.id || `lead-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        referenceId,
        serviceType: 'PACKAGE',
        stage: 'REQUESTS',
        priorityLevel: 'HIGH',
        source: 'WEBSITE_PACKAGE_PAGE',
        customerId: cust.id,
        assignedUserId: 'usr-harshil-desai-packages',
        packageDetail: {
          packageSlug: data.packageSlug,
          packageName,
          duration: durationLabel,
          hotelTier: data.hotelTier,
          configCode: data.configCode,
          adultsCount: data.adultsCount,
          childrenWithBedCount: data.childrenWithBedCount,
          childrenNoBedCount: data.childrenNoBedCount,
          roomsCount: pricingResult.roomCount,
          preferredTravelDate: data.preferredTravelDate || null,
          includeHouseboatUpgrade: data.includeHouseboatUpgrade,
          includeMealPlan: data.includeMealPlan,
          includeAthirapillyTrip: data.includeAthirapillyTrip,
          includeKanyakumariTrip: data.includeKanyakumariTrip,
          pricingStatus: pricingResult.pricingStatus,
          quotedUnitPriceInr: pricingResult.unitPricePerAdult,
          quotedTotalPriceInr: pricingResult.totalEstimate,
          vehicleAssigned: pricingResult.matchedVehicleType,
        },
        isDeleted: false,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });

      crmRepo.addActivity({
        leadId: newLead.id,
        userId: 'usr-harshil-desai-packages',
        userName: 'System Dispatcher',
        type: 'NOTE',
        title: 'New Kerala Package Enquiry Received',
        description: `Customer submitted website package request for ${packageName}: ${data.hotelTier} tier, ${data.adultsCount} Adults, Quoted: ${pricingResult.totalEstimate ? `₹${pricingResult.totalEstimate.toLocaleString('en-IN')}` : 'Custom Quotation Required'}.`,
      });

      // Trigger instant background sync to Google Sheets
      processSyncQueueAction().catch((e) => console.warn('Package Sheets sync err:', e));
    } catch (crmErr) {
      console.warn("CRM store sync failed:", crmErr);
    }

    // Automated instant customer acknowledgement email via Resend (non-fatal, timeout-bounded)
    if (data.email) {
      await dispatchEnquiryEmailSafely(
        {
          to: data.email,
          customerName: data.fullName,
          referenceId,
          serviceType: 'PACKAGE',
          details: {
            packageName,
            hotelTier: data.hotelTier,
            duration: durationLabel,
            travelDates: data.preferredTravelDate || undefined,
            adultsCount: data.adultsCount,
            childrenCount: (data.childrenWithBedCount || 0) + (data.childrenNoBedCount || 0),
            infantsCount: data.infantsCount,
            roomsCount: pricingResult.roomCount,
            vehicleType: pricingResult.matchedVehicleType || undefined,
            totalEstimate: pricingResult.totalEstimate || undefined,
            specialRequirements: data.specialRequests,
          },
        },
        "PACKAGE"
      );
    }

    console.info(`[EnquiryMonitor] ENQUIRY_SAVED service=PACKAGE ref=${referenceId} durationMs=${Date.now() - startedAt}`);
    return {
      success: true,
      referenceId,
      message:
        pricingResult.pricingStatus === "EXACT_MATCH"
          ? `Package enquiry submitted! Reference: ${referenceId}. Total Estimate: ₹${pricingResult.totalEstimate?.toLocaleString("en-IN")}. Our tour coordinator will connect with you on WhatsApp.`
          : `Custom proposal request submitted! Reference: ${referenceId}. Our Kerala tour specialists will prepare your tailor-made itinerary and quotation shortly.`,
    };
  } catch (error: any) {
    return { success: false, error: error.message || "Failed to submit package enquiry." };
  }
}

// ----------------------------------------------------
// 3. VISA ASSISTANCE ENQUIRY SUBMISSION
// ----------------------------------------------------
export async function submitVisaEnquiry(
  formData: unknown,
  options?: EnquiryActionOptions
): Promise<EnquirySubmissionResult> {
  const startedAt = Date.now();
  try {
    const rl = await enforceEnquiryRateLimit("VISA", options?.skipRateLimit);
    if (!rl.allowed) return { success: false, error: rl.error };

    const parsed = VisaEnquirySchema.safeParse(formData);
    if (!parsed.success) {
      return { success: false, error: parsed.error.errors[0]?.message || "Validation failed" };
    }

    const data = parsed.data;
    const phoneValidation = validatePhoneNumber(data.phoneCountryCode, data.phoneNumber);
    if (!phoneValidation.isValid || !phoneValidation.normalized) {
      return { success: false, error: phoneValidation.error || "Invalid phone number." };
    }

    const referenceId = generateReference("VIS");

    const effectiveCountry =
      data.destinationCountry === "Other" && data.otherCountryName
        ? data.otherCountryName.trim()
        : data.destinationCountry;

    let dbCustomer: any = null;
    let dbCreatedLead: any = null;

    try {
      dbCustomer = await prisma.customer.findFirst({
        where: { normalizedPhone: phoneValidation.normalized },
      });

      if (!dbCustomer) {
        dbCustomer = await prisma.customer.create({
          data: {
            fullName: data.fullName,
            email: data.email || null,
            phoneCountryCode: data.phoneCountryCode,
            phoneNumber: data.phoneNumber,
            normalizedPhone: phoneValidation.normalized,
            normalizedEmail: data.email ? data.email.toLowerCase().trim() : null,
          },
        });
      }

      const visaTitle = `${effectiveCountry} Visa (${data.visaCategory})`;
      const duplicateRef = await findRecentDuplicateLead(dbCustomer.id, "VISA", visaTitle);
      if (duplicateRef) {
        return {
          success: true,
          referenceId: duplicateRef,
          message: `Visa assistance request already received! Reference: ${duplicateRef}.`,
        };
      }

      const visaStaffId = await resolveSystemStaffId("ananya@varniholidays.com");

      dbCreatedLead = await prisma.lead.create({
        data: {
          referenceId,
          serviceType: "VISA",
          stage: "REQUESTS",
          priorityLevel: "MEDIUM",
          source: "WEBSITE_VISA_PAGE",
          customerId: dbCustomer.id,
          title: visaTitle,
          destination: effectiveCountry,
          travelStartDate: data.plannedTravelDate ? new Date(data.plannedTravelDate) : null,
          passengerCount: data.applicantCount || 1,
          description: `Destination: ${effectiveCountry} (${data.visaCategory} Visa${data.visaType ? ` - ${data.visaType}` : ""})${data.specialCircumstances ? ` | Remarks: ${data.specialCircumstances}` : ""}`,
          visaDetail: {
            create: {
              destinationCountry: effectiveCountry,
              otherCountryName: data.destinationCountry === "Other" ? data.otherCountryName : null,
              visaCategory: data.visaCategory,
              visaType: data.visaType || null,
              travelPurpose: data.travelPurpose || null,
              applicantNationality: data.applicantNationality,
              residenceCountry: data.residenceCountry,
              plannedTravelDate: data.plannedTravelDate ? new Date(data.plannedTravelDate) : null,
              stayDurationDays: data.stayDurationDays || null,
              applicantCount: data.applicantCount,
              specialCircumstances: data.specialCircumstances || null,
            },
          },
          activities: visaStaffId
            ? {
                create: {
                  userId: visaStaffId,
                  activityType: "INTERNAL_NOTE",
                  summary: "Visa Assistance Request received",
                  details: `Destination: ${effectiveCountry} (${data.visaCategory} Visa${data.visaType ? ` - ${data.visaType}` : ''}) for ${data.applicantCount} applicants.`,
                },
              }
            : undefined,
        },
      });
      if (dbCreatedLead && dbCustomer) {
        createOrUpdateInboxConversationForLead({
          ...dbCreatedLead,
          customer: dbCustomer,
          description: `${(data as any).originAirport ? `Flight: ${(data as any).originAirport} → ${(data as any).destinationAirport}` : (data as any).destinationCountry ? `Destination: ${(data as any).destinationCountry}` : 'Travel Enquiry'}`,
        }).catch(() => {});
      }
    } catch (dbError) {
      logDbFailure("FLIGHT", startedAt, dbError);
      return {
        success: false,
        error: "Unable to save your flight enquiry right now. Please try again or call our desk directly.",
      };
    }

    // Direct CRM Store Synchronization (local dev fallback only)
    if (process.env.VERCEL !== "1") try {
      let cust = crmRepo.findCustomerByPhoneOrEmail(phoneValidation.normalized, data.email);
      if (!cust) {
        cust = crmRepo.saveCustomer({
          id: dbCustomer?.id || `cust-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          fullName: data.fullName,
          email: data.email || null,
          phoneCountryCode: data.phoneCountryCode,
          phoneNumber: data.phoneNumber,
          normalizedPhone: phoneValidation.normalized,
          normalizedEmail: data.email ? data.email.toLowerCase().trim() : null,
          duplicateWarning: false,
          isDeleted: false,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        });
      } else if (data.fullName.trim().toLowerCase() !== cust.fullName.trim().toLowerCase()) {
        cust.duplicateWarning = true;
        cust.duplicateNotes = `Name discrepancy: previous "${cust.fullName}", new "${data.fullName}"`;
        crmRepo.saveCustomer(cust);
      }

      const newLead = crmRepo.saveLead({
        id: dbCreatedLead?.id || `lead-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        referenceId,
        serviceType: 'VISA',
        stage: 'REQUESTS',
        priorityLevel: 'HIGH',
        source: 'WEBSITE_VISA_PORTAL',
        customerId: cust.id,
        assignedUserId: 'usr-ananya-joshi-visa',
        visaDetail: {
          destinationCountry: effectiveCountry,
          otherCountryName: data.destinationCountry === "Other" ? data.otherCountryName : undefined,
          visaCategory: data.visaCategory,
          visaType: data.visaType || undefined,
          travelPurpose: data.travelPurpose,
          applicantNationality: data.applicantNationality,
          residenceCountry: data.residenceCountry,
          plannedTravelDate: data.plannedTravelDate || null,
          stayDurationDays: data.stayDurationDays,
          applicantCount: data.applicantCount,
          specialCircumstances: data.specialCircumstances,
        },
        isDeleted: false,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });

      crmRepo.addActivity({
        leadId: newLead.id,
        userId: 'usr-ananya-joshi-visa',
        userName: 'System Dispatcher',
        type: 'NOTE',
        title: 'New Visa Consultation Request Received',
        description: `Customer submitted website visa request for ${effectiveCountry} (${data.visaCategory} Visa${data.visaType ? ` - ${data.visaType}` : ''}) for ${data.applicantCount} applicants.`,
      });

      // Trigger instant background sync to Google Sheets
      processSyncQueueAction().catch((e) => console.warn('Visa Sheets sync err:', e));
    } catch (crmErr) {
      console.warn("CRM store sync failed:", crmErr);
    }

    // Automated instant customer acknowledgement email via Resend (non-fatal, timeout-bounded)
    if (data.email) {
      await dispatchEnquiryEmailSafely(
        {
          to: data.email,
          customerName: data.fullName,
          referenceId,
          serviceType: 'VISA',
          details: {
            destinationCountry: effectiveCountry,
            visaCategory: data.visaCategory,
            packageName: data.visaType || undefined,
            applicantCount: data.applicantCount,
            departureDate: data.plannedTravelDate || undefined,
            stayDurationDays: data.stayDurationDays,
            specialRequirements: data.specialCircumstances,
          },
        },
        "VISA"
      );
    }

    console.info(`[EnquiryMonitor] ENQUIRY_SAVED service=VISA ref=${referenceId} durationMs=${Date.now() - startedAt}`);
    return {
      success: true,
      referenceId,
      message: `Visa assistance request received! Reference: ${referenceId}. Our visa documentation team will contact you to guide you through required documentation.`,
    };
  } catch (error: any) {
    return { success: false, error: error.message || "Failed to submit visa enquiry." };
  }
}

// ----------------------------------------------------
// 4. CUSTOM HOLIDAY PLANNER ENQUIRY SUBMISSION
// ----------------------------------------------------
export async function submitCustomHolidayEnquiryAction(
  formData: unknown,
  options?: EnquiryActionOptions
): Promise<EnquirySubmissionResult> {
  const startedAt = Date.now();
  try {
    const rl = await enforceEnquiryRateLimit("CUSTOM_HOLIDAY", options?.skipRateLimit);
    if (!rl.allowed) return { success: false, error: rl.error };

    const parsed = CustomHolidayEnquirySchema.safeParse(formData);
    if (!parsed.success) {
      return { success: false, error: parsed.error.errors[0]?.message || "Validation failed" };
    }

    const data = parsed.data;
    const phoneValidation = validatePhoneNumber(data.phoneCountryCode, data.phoneNumber);
    if (!phoneValidation.isValid || !phoneValidation.normalized) {
      return {
        success: false,
        error: phoneValidation.error || "Please provide a valid contact telephone number.",
      };
    }

    const referenceId = generateReference("HOL");

    // 1. Prisma Storage (Neon PostgreSQL)
    let dbCreatedLead: any = null;
    let dbCustomer: any = null;

    try {
      dbCustomer = await prisma.customer.findFirst({
        where: { normalizedPhone: phoneValidation.normalized },
      });

      if (!dbCustomer) {
        dbCustomer = await prisma.customer.create({
          data: {
            fullName: data.fullName,
            email: data.email || null,
            phoneCountryCode: data.phoneCountryCode,
            phoneNumber: data.phoneNumber,
            normalizedPhone: phoneValidation.normalized,
            normalizedEmail: data.email ? data.email.toLowerCase().trim() : null,
            city: "Gujarat, India",
          },
        });
      } else if (data.email && !dbCustomer.email) {
        dbCustomer = await prisma.customer.update({
          where: { id: dbCustomer.id },
          data: {
            email: data.email,
            normalizedEmail: data.email.toLowerCase().trim(),
          },
        });
      }

      const customTitle = `Custom Tour: ${data.destinations}`;
      const duplicateRef = await findRecentDuplicateLead(dbCustomer.id, "CUSTOM_HOLIDAY", customTitle);
      if (duplicateRef) {
        return {
          success: true,
          referenceId: duplicateRef,
          message: `Your custom journey inquiry has already been received! Reference: ${duplicateRef}.`,
        };
      }

      const customStaffId = await resolveSystemStaffId("harshil@varniholidays.com");
      const customPax = (data.adultsCount || 0) + (data.childrenCount || 0) + (data.infantsCount || 0);
      dbCreatedLead = await prisma.lead.create({
        data: {
          referenceId,
          serviceType: "CUSTOM_HOLIDAY",
          stage: "REQUESTS",
          priorityLevel: "HIGH",
          source: "WEBSITE_CUSTOM_PLANNER",
          customerId: dbCustomer.id,
          assignedUserId: customStaffId,
          title: customTitle,
          destination: data.destinations,
          travelStartDate: new Date(data.departureDate),
          travelEndDate: new Date(data.returnDate),
          passengerCount: customPax || 2,
          description: `Destination: ${data.destinations} (${data.mealPlan}, ${data.hotelCategory})${data.specialRequirements ? ` | Remarks: ${data.specialRequirements}` : ""}`,
          customHolidayDetail: {
            create: {
              departureDate: new Date(data.departureDate),
              returnDate: new Date(data.returnDate),
              destinations: data.destinations,
              adultsCount: data.adultsCount,
              childrenCount: data.childrenCount,
              infantsCount: data.infantsCount,
              mealPlan: data.mealPlan,
              hotelCategory: data.hotelCategory,
              transferPreference: data.transferPreference,
              specialRequirements: data.specialRequirements || null,
              visaAssistanceRequired: Boolean(data.needVisa),
              flightAssistanceRequired: Boolean(data.needFlights),
              travelInsuranceRequired: Boolean(data.needInsurance),
            },
          },
          activities: customStaffId
            ? {
                create: {
                  userId: customStaffId,
                  activityType: "INTERNAL_NOTE",
                  summary: "Custom Holiday Itinerary Request Received",
                  details: `Destination: ${data.destinations}. Dates: ${data.departureDate} to ${data.returnDate}. Pax: ${data.adultsCount} Adults, ${data.childrenCount} Children, ${data.infantsCount} Infants. Plan: ${data.mealPlan}, ${data.hotelCategory}.`,
                },
              }
            : undefined,
        },
      });
      if (dbCreatedLead && dbCustomer) {
        createOrUpdateInboxConversationForLead({
          ...dbCreatedLead,
          customer: dbCustomer,
          description: `${(data as any).originAirport ? `Flight: ${(data as any).originAirport} → ${(data as any).destinationAirport}` : (data as any).destinationCountry ? `Destination: ${(data as any).destinationCountry}` : 'Travel Enquiry'}`,
        }).catch(() => {});
      }
    } catch (dbError) {
      console.warn("Prisma storage skipped (offline dev fallback):", dbError);
    }

    // 2. Direct CRM Store Synchronization
    try {
      let cust = crmRepo.findCustomerByPhoneOrEmail(phoneValidation.normalized, data.email);
      if (!cust) {
        cust = crmRepo.saveCustomer({
          id: dbCustomer?.id || `cust-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          fullName: data.fullName,
          email: data.email || null,
          phoneCountryCode: data.phoneCountryCode,
          phoneNumber: data.phoneNumber,
          normalizedPhone: phoneValidation.normalized,
          normalizedEmail: data.email ? data.email.toLowerCase().trim() : null,
          duplicateWarning: false,
          isDeleted: false,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        });
      }

      const newLead = crmRepo.saveLead({
        id: dbCreatedLead?.id || `lead-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        referenceId,
        serviceType: 'CUSTOM_HOLIDAY',
        stage: 'REQUESTS',
        priorityLevel: 'HIGH',
        source: 'WEBSITE_CUSTOM_PLANNER',
        customerId: cust.id,
        assignedUserId: 'usr-harshil-desai-packages',
        customHolidayDetail: {
          departureDate: data.departureDate,
          returnDate: data.returnDate,
          destinations: data.destinations,
          adultsCount: data.adultsCount,
          childrenCount: data.childrenCount,
          infantsCount: data.infantsCount,
          mealPlan: data.mealPlan,
          hotelCategory: data.hotelCategory,
          transferType: data.transferPreference,
          specialRequirements: data.specialRequirements || null,
          needVisa: Boolean(data.needVisa),
          needFlights: Boolean(data.needFlights),
          needInsurance: Boolean(data.needInsurance),
        },
        isDeleted: false,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });

      crmRepo.addActivity({
        leadId: newLead.id,
        userId: 'usr-harshil-desai-packages',
        userName: 'Harshil Desai',
        type: 'NOTE',
        title: 'Custom Journey Request Logged',
        description: `Customer submitted bespoke request for ${data.destinations}.`,
      });

      processSyncQueueAction().catch((syncErr) => {
        console.warn('Sync queue trigger failed non-fatally:', syncErr);
      });
    } catch (crmErr) {
      console.warn("CRM store sync failed:", crmErr);
    }

    // 3. Automated acknowledgement email via Resend (non-fatal, timeout-bounded)
    if (data.email) {
      await dispatchEnquiryEmailSafely(
        {
          to: data.email,
          customerName: data.fullName,
          referenceId,
          serviceType: 'CUSTOM_HOLIDAY',
          details: {
            packageName: `Custom Tour: ${data.destinations}`,
            hotelTier: data.hotelCategory.replace('_', ' '),
            travelDates: `${data.departureDate} to ${data.returnDate}`,
            adultsCount: data.adultsCount,
            childrenCount: data.childrenCount,
            infantsCount: data.infantsCount,
            specialRequirements: data.specialRequirements,
          },
        },
        "CUSTOM_HOLIDAY"
      );
    }

    console.info(`[EnquiryMonitor] ENQUIRY_SAVED service=CUSTOM_HOLIDAY ref=${referenceId} durationMs=${Date.now() - startedAt}`);
    return {
      success: true,
      referenceId,
      message: `Your custom journey inquiry has been received! Reference: ${referenceId}. Our holiday curation specialist (Harshil Desai) will prepare an itemized itinerary and connect with you on WhatsApp.`,
    };
  } catch (error: any) {
    return { success: false, error: error.message || "Failed to submit custom holiday enquiry." };
  }
}

// ----------------------------------------------------
// 5. TRAVEL INSURANCE ENQUIRY SUBMISSION (BATCH 3)
// ----------------------------------------------------
export async function submitTravelInsuranceEnquiryAction(
  formData: unknown,
  options?: EnquiryActionOptions
): Promise<EnquirySubmissionResult> {
  const startedAt = Date.now();
  try {
    const rl = await enforceEnquiryRateLimit("TRAVEL_INSURANCE", options?.skipRateLimit);
    if (!rl.allowed) return { success: false, error: rl.error };

    const parsed = TravelInsuranceEnquirySchema.safeParse(formData);
    if (!parsed.success) {
      return { success: false, error: parsed.error.errors[0]?.message || "Validation failed" };
    }

    const data = parsed.data;
    const phoneValidation = validatePhoneNumber(data.phoneCountryCode, data.phoneNumber);
    if (!phoneValidation.isValid || !phoneValidation.normalized) {
      return {
        success: false,
        error: phoneValidation.error || "Please provide a valid contact telephone number.",
      };
    }

    const referenceId = generateReference("INS");

    let dbCustomer: any = null;
    let dbCreatedLead: any = null;

    try {
      dbCustomer = await prisma.customer.findFirst({
        where: { normalizedPhone: phoneValidation.normalized },
      });

      if (!dbCustomer) {
        dbCustomer = await prisma.customer.create({
          data: {
            fullName: data.fullName,
            email: data.email || null,
            phoneCountryCode: data.phoneCountryCode,
            phoneNumber: data.phoneNumber,
            normalizedPhone: phoneValidation.normalized,
            normalizedEmail: data.email ? data.email.toLowerCase().trim() : null,
            city: "Gujarat, India",
          },
        });
      } else if (data.email && !dbCustomer.email) {
        dbCustomer = await prisma.customer.update({
          where: { id: dbCustomer.id },
          data: {
            email: data.email,
            normalizedEmail: data.email.toLowerCase().trim(),
          },
        });
      }

      const insTitle = `${data.destinationCountry} Travel Insurance`;
      const duplicateRef = await findRecentDuplicateLead(dbCustomer.id, "TRAVEL_INSURANCE", insTitle);
      if (duplicateRef) {
        return {
          success: true,
          referenceId: duplicateRef,
          message: `Your travel insurance consultation request has already been received! Reference: ${duplicateRef}.`,
        };
      }

      const insStaffId = await resolveSystemStaffId();
      dbCreatedLead = await prisma.lead.create({
        data: {
          referenceId,
          serviceType: "TRAVEL_INSURANCE",
          stage: "REQUESTS",
          priorityLevel: "MEDIUM",
          source: "WEBSITE_TRAVEL_INSURANCE",
          customerId: dbCustomer.id,
          assignedUserId: insStaffId,
          title: insTitle,
          destination: data.destinationCountry,
          travelStartDate: new Date(data.travelDate),
          passengerCount: 1,
          insuranceDetail: {
            create: {
              travelDate: new Date(data.travelDate),
              destinationCountry: data.destinationCountry,
              dateOfBirth: new Date(data.dateOfBirth),
              hasPreExistingDisease: Boolean(data.hasPreExistingDisease),
              preExistingDiseaseDetails: data.hasPreExistingDisease && data.consentGiven ? data.preExistingDiseaseDetails : null,
              consentGiven: Boolean(data.consentGiven),
            },
          },
          activities: insStaffId
            ? {
                create: {
                  userId: insStaffId,
                  activityType: "INTERNAL_NOTE",
                  summary: "Travel Insurance Consultation Request Received",
                  // SENSITIVITY SAFEGUARD: Do not log raw medical condition details in generic activity logs
                  details: `Destination: ${data.destinationCountry}. Departure: ${data.travelDate}. Medical Disclosure: ${
                    data.hasPreExistingDisease ? "Pre-existing condition declared with consent (Details restricted to authorized insurance desk)" : "No pre-existing conditions reported"
                  }.`,
                },
              }
            : undefined,
        },
      });
      if (dbCreatedLead && dbCustomer) {
        createOrUpdateInboxConversationForLead({
          ...dbCreatedLead,
          customer: dbCustomer,
          description: `${(data as any).originAirport ? `Flight: ${(data as any).originAirport} → ${(data as any).destinationAirport}` : (data as any).destinationCountry ? `Destination: ${(data as any).destinationCountry}` : 'Travel Enquiry'}`,
        }).catch(() => {});
      }
    } catch (dbError) {
      logDbFailure("FLIGHT", startedAt, dbError);
      return {
        success: false,
        error: "Unable to save your flight enquiry right now. Please try again or call our desk directly.",
      };
    }

    // Direct CRM Store Synchronization (local dev fallback only)
    if (process.env.VERCEL !== "1") try {
      let cust = crmRepo.findCustomerByPhoneOrEmail(phoneValidation.normalized, data.email);
      if (!cust) {
        cust = crmRepo.saveCustomer({
          id: dbCustomer?.id || `cust-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          fullName: data.fullName,
          email: data.email || null,
          phoneCountryCode: data.phoneCountryCode,
          phoneNumber: data.phoneNumber,
          normalizedPhone: phoneValidation.normalized,
          normalizedEmail: data.email ? data.email.toLowerCase().trim() : null,
          duplicateWarning: false,
          isDeleted: false,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        });
      }

      const newLead = crmRepo.saveLead({
        id: dbCreatedLead?.id || `lead-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        referenceId,
        serviceType: 'TRAVEL_INSURANCE',
        stage: 'REQUESTS',
        priorityLevel: 'HIGH',
        source: 'WEBSITE_TRAVEL_INSURANCE',
        customerId: cust.id,
        assignedUserId: '3fb5cc1b-4278-4d0b-8715-4356fd8e2f2e',
        insuranceDetail: {
          departureDate: data.travelDate,
          destinationCountry: data.destinationCountry,
          dateOfBirth: data.dateOfBirth,
          hasPreExistingDisease: Boolean(data.hasPreExistingDisease),
          preExistingDiseaseDetails: data.hasPreExistingDisease && data.consentGiven ? data.preExistingDiseaseDetails : null,
          consentGiven: Boolean(data.consentGiven),
        },
        isDeleted: false,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });

      crmRepo.addActivity({
        leadId: newLead.id,
        userId: '3fb5cc1b-4278-4d0b-8715-4356fd8e2f2e',
        userName: 'Neel Patel',
        type: 'NOTE',
        title: 'Travel Insurance Enquiry Received',
        // SENSITIVITY SAFEGUARD: Clean log without raw medical disclosure
        description: `Customer submitted travel insurance request for ${data.destinationCountry} departing on ${data.travelDate}. PED declared: ${data.hasPreExistingDisease ? 'Yes (Restricted Access)' : 'No'}.`,
      });

      // Synchronize non-sensitive lead data to Google Sheets (Sheets sync NEVER sends PED details)
      processSyncQueueAction().catch((syncErr) => {
        console.warn('Sync queue trigger failed non-fatally:', syncErr);
      });
    } catch (crmErr) {
      console.warn("CRM store sync failed:", crmErr);
    }

    // Automated customer acknowledgement email via Resend (non-fatal, timeout-bounded)
    // PRIVACY SAFEGUARD: Never include DOB, PED response, or PED details in confirmation emails!
    if (data.email) {
      await dispatchEnquiryEmailSafely(
        {
          to: data.email,
          customerName: data.fullName,
          referenceId,
          serviceType: 'TRAVEL_INSURANCE',
          details: {
            destinationCountry: data.destinationCountry,
            travelDates: data.travelDate,
          },
        },
        "TRAVEL_INSURANCE"
      );
    }

    console.info(`[EnquiryMonitor] ENQUIRY_SAVED service=TRAVEL_INSURANCE ref=${referenceId} durationMs=${Date.now() - startedAt}`);
    return {
      success: true,
      referenceId,
      message: `Your travel insurance consultation request has been received! Reference: ${referenceId}. Our insurance advisory desk will review suitable coverage options and contact you shortly.`,
    };
  } catch (error: any) {
    return { success: false, error: error.message || "Failed to submit travel insurance enquiry." };
  }
}

// ----------------------------------------------------
// 6. HOTEL ENQUIRY SUBMISSION
// ----------------------------------------------------
const HotelEnquirySchema = z.object({
  fullName: z.string().min(2, "Full name is required"),
  email: z.string().email("Valid email address is required").optional().or(z.literal("")),
  phoneCountryCode: z.string().default("+91"),
  phoneNumber: z.string().min(6, "Valid mobile number is required"),
  destination: z.string().min(2, "Destination or hotel name is required"),
  checkIn: z.string().min(1, "Check-in date is required"),
  checkOut: z.string().min(1, "Check-out date is required"),
  roomsCount: z.coerce.number().int().min(1).default(1),
  adultsCount: z.coerce.number().int().min(1).default(2),
  childrenCount: z.coerce.number().int().min(0).default(0),
  hotelTier: z.string().optional().default("4-Star / Luxury Resort"),
  mealPlan: z.string().optional().default("CPAI (Breakfast Included)"),
  specialRequests: z.string().optional(),
});

export async function submitHotelEnquiry(
  formData: unknown,
  options?: EnquiryActionOptions
): Promise<EnquirySubmissionResult> {
  const startedAt = Date.now();
  try {
    const rl = await enforceEnquiryRateLimit("HOTEL", options?.skipRateLimit);
    if (!rl.allowed) return { success: false, error: rl.error };

    const parsed = HotelEnquirySchema.safeParse(formData);
    if (!parsed.success) {
      return { success: false, error: parsed.error.errors[0]?.message || "Invalid hotel enquiry details." };
    }

    const data = parsed.data;
    const phoneValidation = validatePhoneNumber(data.phoneCountryCode, data.phoneNumber);
    if (!phoneValidation.isValid || !phoneValidation.normalized) {
      return { success: false, error: phoneValidation.error || "Invalid phone number." };
    }

    const referenceId = generateReference("HTL");
    const staffId = await resolveSystemStaffId("harshil@varniholidays.com");

    let dbCustomer = await prisma.customer.findFirst({
      where: { normalizedPhone: phoneValidation.normalized, isDeleted: false },
    });
    if (!dbCustomer) {
      dbCustomer = await prisma.customer.create({
        data: {
          fullName: data.fullName.trim(),
          email: data.email?.trim() || null,
          phoneCountryCode: data.phoneCountryCode,
          phoneNumber: data.phoneNumber.trim(),
          normalizedPhone: phoneValidation.normalized,
          normalizedEmail: data.email ? data.email.toLowerCase().trim() : null,
        },
      });
    }

    const hotelTitle = `Hotel Stay: ${data.destination}`;
    const duplicateRef = await findRecentDuplicateLead(dbCustomer.id, "CUSTOM_HOLIDAY", hotelTitle);
    if (duplicateRef) {
      return {
        success: true,
        referenceId: duplicateRef,
        message: `Your hotel reservation enquiry (${duplicateRef}) has already been received!`,
      };
    }

    const paxCount = Math.max(1, data.adultsCount + data.childrenCount);
    const description = `Hotel Stay: ${data.destination} | ${data.roomsCount} Room(s) | ${data.hotelTier} | ${data.mealPlan}${data.specialRequests ? ` | Remarks: ${data.specialRequests}` : ""}`;

    const dbLead = await prisma.lead.create({
      data: {
        referenceId,
        serviceType: "CUSTOM_HOLIDAY",
        stage: "NEW",
        priorityLevel: "HIGH",
        source: "WEBSITE_HOTEL_FORM",
        customerId: dbCustomer.id,
        assignedUserId: staffId,
        title: hotelTitle,
        destination: data.destination,
        travelStartDate: new Date(data.checkIn),
        travelEndDate: new Date(data.checkOut),
        passengerCount: paxCount,
        description,
        activities: staffId
          ? {
              create: {
                userId: staffId,
                activityType: "INTERNAL_NOTE",
                summary: "Hotel Enquiry submitted via website",
                details: `${description} | Check-in: ${data.checkIn}, Check-out: ${data.checkOut}`,
              },
            }
          : undefined,
      },
    });

    createOrUpdateInboxConversationForLead({
      ...dbLead,
      customer: dbCustomer,
      description,
    }).catch(() => {});

    try {
      googleSheetsSync
        .appendEnquiryLead({
          referenceId,
          customerName: data.fullName,
          phoneNumber: `${data.phoneCountryCode} ${data.phoneNumber}`,
          email: data.email || "",
          serviceCategory: "HOTEL",
          destinationOrPackage: data.destination,
          travelDate: data.checkIn,
          stage: "NEW",
          priority: "HIGH",
          submittedAt: dbLead.createdAt.toISOString(),
        })
        .catch(() => {});
    } catch {}

    if (data.email) {
      await dispatchEnquiryEmailSafely(
        {
          to: data.email,
          customerName: data.fullName,
          referenceId,
          serviceType: "CUSTOM_HOLIDAY",
          details: {
            destinationCountry: data.destination,
            travelDates: `${data.checkIn} to ${data.checkOut}`,
            adultsCount: data.adultsCount,
            childrenCount: data.childrenCount,
          },
        },
        "HOTEL"
      );
    }

    console.info(`[EnquiryMonitor] ENQUIRY_SAVED service=HOTEL ref=${referenceId} durationMs=${Date.now() - startedAt}`);
    return {
      success: true,
      referenceId,
      message: `Your hotel reservation enquiry (${referenceId}) has been received!`,
    };
  } catch (error: any) {
    logDbFailure("HOTEL", startedAt, error);
    return { success: false, error: "Unable to save your hotel enquiry right now. Please try again or call our desk directly." };
  }
}

// ----------------------------------------------------
// 7. CONTACT DESK ENQUIRY SUBMISSION
// ----------------------------------------------------
const ContactEnquirySchema = z.object({
  fullName: z.string().trim().min(2, "Full name is required"),
  email: z.string().trim().email("Valid email address is required").optional().or(z.literal("")),
  phoneCountryCode: z.string().default("+91"),
  phoneNumber: z.string().trim().min(6, "Valid phone number is required"),
  serviceInterest: z.string().trim().min(2, "Service interest is required").default("General Travel Consultation"),
  message: z.string().trim().max(2000).optional().default(""),
});

export async function submitContactEnquiry(
  formData: unknown,
  options?: EnquiryActionOptions
): Promise<EnquirySubmissionResult> {
  const startedAt = Date.now();
  try {
    const rl = await enforceEnquiryRateLimit("CONTACT", options?.skipRateLimit);
    if (!rl.allowed) return { success: false, error: rl.error };

    const parsed = ContactEnquirySchema.safeParse(formData);
    if (!parsed.success) {
      return { success: false, error: parsed.error.errors[0]?.message || "Invalid contact enquiry details." };
    }

    const data = parsed.data;
    const phoneValidation = validatePhoneNumber(data.phoneCountryCode, data.phoneNumber);
    if (!phoneValidation.isValid || !phoneValidation.normalized) {
      return { success: false, error: phoneValidation.error || "Invalid phone number." };
    }

    const referenceId = generateReference("CON");
    const staffId = await resolveSystemStaffId("harshil@varniholidays.com");

    let dbCustomer: any;
    let dbLead: any;
    try {
      dbCustomer = await prisma.customer.findFirst({
        where: { normalizedPhone: phoneValidation.normalized, isDeleted: false },
      });
      if (!dbCustomer) {
        dbCustomer = await prisma.customer.create({
          data: {
            fullName: data.fullName,
            email: data.email || null,
            phoneCountryCode: data.phoneCountryCode,
            phoneNumber: data.phoneNumber,
            normalizedPhone: phoneValidation.normalized,
            normalizedEmail: data.email ? data.email.toLowerCase().trim() : null,
          },
        });
      }

      const contactTitle = `Contact Desk: ${data.serviceInterest}`;
      const duplicateRef = await findRecentDuplicateLead(dbCustomer.id, "CUSTOM_HOLIDAY", contactTitle);
      if (duplicateRef) {
        return {
          success: true,
          referenceId: duplicateRef,
          message: `Your contact request (${duplicateRef}) has already been received!`,
        };
      }

      const description = `Contact Desk Enquiry: ${data.serviceInterest}${data.message ? ` | Message: ${data.message}` : ""}`;

      dbLead = await prisma.lead.create({
        data: {
          referenceId,
          serviceType: "CUSTOM_HOLIDAY",
          stage: "REQUESTS",
          priorityLevel: "MEDIUM",
          source: "WEBSITE_CONTACT_FORM",
          customerId: dbCustomer.id,
          assignedUserId: staffId,
          title: contactTitle,
          description,
          passengerCount: 1,
          activities: staffId
            ? {
                create: {
                  userId: staffId,
                  activityType: "INTERNAL_NOTE",
                  summary: "Contact Desk Enquiry submitted via website",
                  details: description,
                },
              }
            : undefined,
        },
      });
    } catch (dbError) {
      logDbFailure("CONTACT", startedAt, dbError);
      return {
        success: false,
        error: "Unable to save your message right now. Please try again or call our desk directly.",
      };
    }

    if (dbLead && dbCustomer) {
      createOrUpdateInboxConversationForLead({
        ...dbLead,
        customer: dbCustomer,
        description: dbLead.description || `Contact Desk: ${data.serviceInterest}`,
      }).catch(() => {});
    }

    if (data.email) {
      await dispatchEnquiryEmailSafely(
        {
          to: data.email,
          customerName: data.fullName,
          referenceId,
          serviceType: "CONTACT",
          details: {
            packageName: data.serviceInterest,
            specialRequirements: data.message || undefined,
          },
        },
        "CONTACT"
      );
    }

    console.info(`[EnquiryMonitor] ENQUIRY_SAVED service=CONTACT ref=${referenceId} durationMs=${Date.now() - startedAt}`);
    return {
      success: true,
      referenceId,
      message: `Thank you! Your enquiry (${referenceId}) has been saved and routed to our Anand desk.`,
    };
  } catch (error: any) {
    logDbFailure("CONTACT", startedAt, error);
    return { success: false, error: "Failed to submit contact enquiry." };
  }
}
