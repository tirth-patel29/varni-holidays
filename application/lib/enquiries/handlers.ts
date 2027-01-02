import { randomBytes } from "node:crypto";
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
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
import { BALI_PACKAGE_SLUG, calculateBaliQuotation } from "@/lib/pricing/bali";
import { isKailashSlug, calculateKailashQuotation } from "@/lib/pricing/kailash";
import { AYODHYA_PACKAGE_SLUG, calculateAyodhyaQuotation } from "@/lib/pricing/ayodhya";
import {
  ANDAMAN_PACKAGE_SLUG,
  calculateAndamanQuotation,
} from "@/lib/pricing/andaman";
import { getAndamanAdminConfig } from "@/app/api/packages/andaman-price/route";
import { getApprovedTemporaryUsdToInrRate } from "@/lib/pricing/exchange-rate";
import {
  deriveBookingType,
  deriveCurrencyForCategory,
  normalizeCustomerCategory,
} from "@/lib/packages/classification";
import { findPackageBySlug } from "@/lib/quotations/catalogue";
import { calculatePublicPackagePriceEstimate } from "@/lib/packages/public-pricing";
import { sendEnquiryConfirmationEmail, EnquiryConfirmationParams } from "@/lib/integrations/email-service";
import { googleSheetsSync } from "@/lib/integrations/google-sheets";
import { createOrUpdateInboxConversationForLead } from "@/lib/crm/unified-crm-service";
import { notifyVisaSpecialistOnNewEnquiry } from "@/lib/whatsapp/visa-specialist-notify";
import { notifyOwnerOnNewEnquiry } from "@/lib/whatsapp/owner-notify";

export interface EnquirySubmissionResult {
  success: boolean;
  referenceId?: string;
  error?: string;
  message?: string;
}

export interface InternalEnquiryOptions {
  skipIpRateLimit?: boolean;
  clientIp?: string;
}

const staffIdCache = new Map<string, { id: string; expiresAt: number }>();
const STAFF_CACHE_TTL_MS = 2 * 60 * 1000;

function generateCollisionSafeReference(
  prefix: "FLT" | "PKG" | "VIS" | "HOL" | "INS" | "HTL" | "CON"
): string {
  const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  const suffix = randomBytes(3).toString("hex").toUpperCase();
  return `${prefix}-${dateStr}-${suffix}`;
}

async function resolveSystemStaffId(preferredEmail?: string): Promise<{ activityStaffId: string | null; assignedStaffId: string | null }> {
  const cacheKey = preferredEmail || "__DEFAULT__";
  const cached = staffIdCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return {
      activityStaffId: cached.id,
      assignedStaffId: preferredEmail ? null : cached.id,
    };
  }

  let matchedPreferredId: string | null = null;
  if (preferredEmail) {
    const preferred = await prisma.user.findFirst({
      where: { isDeleted: false, status: "ACTIVE", email: preferredEmail },
      select: { id: true },
    });
    if (preferred) matchedPreferredId = preferred.id;
  }

  let resolvedId: string | null = matchedPreferredId;
  if (!resolvedId) {
    const fallback = await prisma.user.findFirst({
      where: { isDeleted: false, status: "ACTIVE" },
      orderBy: { createdAt: "asc" },
      select: { id: true },
    });
    resolvedId = fallback?.id || null;
  }

  if (resolvedId && matchedPreferredId) {
    staffIdCache.set(cacheKey, { id: resolvedId, expiresAt: Date.now() + STAFF_CACHE_TTL_MS });
  }
  return {
    activityStaffId: resolvedId,
    assignedStaffId: matchedPreferredId,
  };
}

function revalidateCrmPaths(): void {
  try {
    revalidatePath("/admin/enquiries");
    revalidatePath("/admin/leads");
    revalidatePath("/admin/customers");
  } catch {
    // Ignore when called outside a Next.js request context (e.g., CLI scripts)
  }
}

export function extractTrustedClientIp(): string {
  try {
    const hdrs = headers();
    const vercelIp = hdrs.get("x-vercel-forwarded-for")?.split(",")[0]?.trim();
    const realIp = hdrs.get("x-real-ip")?.trim();
    const forwarded = hdrs.get("x-forwarded-for")?.split(",")[0]?.trim();
    return vercelIp || realIp || forwarded || "unknown";
  } catch {
    return "internal-caller";
  }
}

async function enforceIpAndPhoneRateLimits(
  scope: string,
  normalizedPhone: string,
  options?: InternalEnquiryOptions
): Promise<{ allowed: boolean; error?: string }> {
  if (!options?.skipIpRateLimit) {
    const ip = options?.clientIp || extractTrustedClientIp();
    // Venue-friendly per-IP ceiling (80/min) so 300-500 QR visitors sharing venue Wi-Fi/NAT are not locked out
    const ipRl = await checkRateLimit(`enquiry:ip:${scope}:${ip}`, 80, 60, { failClosed: true });
    if (!ipRl.allowed) {
      console.warn(`[EnquiryMonitor] RATE_LIMITED_IP service=${scope} retryAfterSec=${ipRl.retryAfterSeconds}`);
      return {
        allowed: false,
        error: `Too many requests from your network. Please wait ${ipRl.retryAfterSeconds}s and try again.`,
      };
    }
  }

  // Secondary per-phone limit (5/min) prevents single-user spam even if IP changes
  const phoneRl = await checkRateLimit(`enquiry:phone:${scope}:${normalizedPhone}`, 5, 60, { failClosed: true });
  if (!phoneRl.allowed) {
    console.warn(`[EnquiryMonitor] RATE_LIMITED_PHONE service=${scope} retryAfterSec=${phoneRl.retryAfterSeconds}`);
    return {
      allowed: false,
      error: `Too many enquiries submitted for this phone number. Please wait ${phoneRl.retryAfterSeconds}s and try again.`,
    };
  }

  return { allowed: true };
}

function extractIdempotencyKey(formData: unknown): string | null {
  if (formData && typeof formData === "object" && !Array.isArray(formData)) {
    const raw = (formData as Record<string, unknown>).idempotencyKey;
    if (typeof raw === "string" && raw.trim().length >= 8 && raw.trim().length <= 80) {
      return raw.trim();
    }
  }
  return null;
}

async function persistCustomerAndLeadAtomic<TLead extends { id: string; referenceId: string; createdAt: Date }>(params: {
  prefix: "FLT" | "PKG" | "VIS" | "HOL" | "INS" | "HTL" | "CON";
  customerInput: {
    fullName: string;
    email: string | null;
    phoneCountryCode: string;
    phoneNumber: string;
    normalizedPhone: string;
    whatsappConsent?: boolean;
    whatsappConsentSource?: string;
  };
  dedupCheck: {
    serviceType: "FLIGHT" | "PACKAGE" | "VISA" | "CUSTOM_HOLIDAY" | "TRAVEL_INSURANCE";
    title: string;
    description: string;
  };
  idempotencyKey: string | null;
  preferredStaffEmail?: string;
  buildLeadData: (args: {
    referenceId: string;
    customerId: string;
    staffId: string | null;
    assignedStaffId: string | null;
  }) => Promise<any> | any;
}): Promise<{ customer: any; lead: TLead; deduplicated: boolean }> {
  const { activityStaffId: staffId, assignedStaffId } = await resolveSystemStaffId(params.preferredStaffEmail);

  // If client supplied an idempotency key, atomically claim it first for 120s
  if (params.idempotencyKey) {
    const idemClaim = await checkRateLimit(`enquiry:idem:${params.idempotencyKey}`, 1, 120, { failClosed: false });
    if (!idemClaim.allowed) {
      const existingByCustomer = await prisma.customer.findFirst({
        where: { normalizedPhone: params.customerInput.normalizedPhone, isDeleted: false },
        select: { id: true, fullName: true, email: true, phoneCountryCode: true, phoneNumber: true, normalizedPhone: true },
      });
      if (existingByCustomer) {
        const recent = await prisma.lead.findFirst({
          where: {
            customerId: existingByCustomer.id,
            serviceType: params.dedupCheck.serviceType,
            title: params.dedupCheck.title,
            isDeleted: false,
            createdAt: { gte: new Date(Date.now() - 120_000) },
          },
          orderBy: { createdAt: "desc" },
        });
        if (recent) {
          return { customer: existingByCustomer, lead: recent as unknown as TLead, deduplicated: true };
        }
      }
    }
  }

  for (let attempt = 0; attempt < 5; attempt++) {
    const referenceId = generateCollisionSafeReference(params.prefix);
    try {
      const txResult = await prisma.$transaction(async (tx) => {
        const submittedFullName = params.customerInput.fullName.trim();
        const submittedEmail = params.customerInput.email ? params.customerInput.email.trim() : null;
        const normalizedEmail = submittedEmail ? submittedEmail.toLowerCase() : null;
        const submittedPhone = `${params.customerInput.phoneCountryCode} ${params.customerInput.phoneNumber.trim()}`.trim();

        const phoneMatch = await tx.customer.findFirst({
          where: { normalizedPhone: params.customerInput.normalizedPhone, isDeleted: false },
        });
        const emailMatch = normalizedEmail
          ? await tx.customer.findFirst({
              where: { normalizedEmail, isDeleted: false },
            })
          : null;

        let dbCustomer = phoneMatch || emailMatch;
        let identityConflictNote: string | null = null;

        if (phoneMatch && emailMatch && phoneMatch.id !== emailMatch.id) {
          dbCustomer = phoneMatch;
          identityConflictNote = `Identity match note: submitted email (${submittedEmail}) belongs to another Customer (${emailMatch.fullName} / ${emailMatch.id}); linked by phone without merging.`;
        } else if (!dbCustomer) {
          const hasConsent = Boolean(params.customerInput.whatsappConsent);
          dbCustomer = await tx.customer.create({
            data: {
              fullName: submittedFullName,
              email: submittedEmail,
              phoneCountryCode: params.customerInput.phoneCountryCode,
              phoneNumber: params.customerInput.phoneNumber.trim(),
              normalizedPhone: params.customerInput.normalizedPhone,
              normalizedEmail,
              whatsappConsent: hasConsent,
              whatsappConsentAt: hasConsent ? new Date() : null,
              whatsappConsentSource: hasConsent ? (params.customerInput.whatsappConsentSource || "WEBSITE_ENQUIRY") : null,
            },
          });
        } else if (
          (phoneMatch && !phoneMatch.email && submittedEmail && !emailMatch) ||
          (params.customerInput.whatsappConsent && !dbCustomer.whatsappConsent)
        ) {
          // Fill missing email or record newly granted WhatsApp consent; never overwrite existing identity or revoke consent
          const shouldRecordConsent = Boolean(params.customerInput.whatsappConsent && !dbCustomer.whatsappConsent);
          const shouldFillEmail = Boolean(phoneMatch && !phoneMatch.email && submittedEmail && !emailMatch);
          dbCustomer = await tx.customer.update({
            where: { id: dbCustomer.id },
            data: {
              ...(shouldFillEmail ? { email: submittedEmail, normalizedEmail } : {}),
              ...(shouldRecordConsent
                ? {
                    whatsappConsent: true,
                    whatsappConsentAt: new Date(),
                    whatsappConsentSource: params.customerInput.whatsappConsentSource || "WEBSITE_ENQUIRY",
                  }
                : {}),
            },
          });
        }

        // Exact-content 30s double-click protection (does not suppress distinct messages/dates)
        const existingDuplicate = await tx.lead.findFirst({
          where: {
            customerId: dbCustomer.id,
            serviceType: params.dedupCheck.serviceType,
            title: params.dedupCheck.title,
            description: params.dedupCheck.description,
            isDeleted: false,
            createdAt: { gte: new Date(Date.now() - 30_000) },
          },
          orderBy: { createdAt: "desc" },
        });

        if (existingDuplicate) {
          return { customer: dbCustomer, lead: existingDuplicate as unknown as TLead, deduplicated: true };
        }

        const leadData = await params.buildLeadData({
          referenceId,
          customerId: dbCustomer.id,
          staffId,
          assignedStaffId,
        });

        const mergedInternalNotes = identityConflictNote
          ? [leadData.internalNotes, identityConflictNote].filter(Boolean).join("\n")
          : leadData.internalNotes;

        const dbLead = await tx.lead.create({
          data: {
            ...leadData,
            contactName: submittedFullName || null,
            contactEmail: submittedEmail || null,
            contactPhone: submittedPhone || params.customerInput.normalizedPhone || null,
            whatsappConsent: Boolean(params.customerInput.whatsappConsent),
            whatsappConsentAt: params.customerInput.whatsappConsent ? new Date() : null,
            ...(mergedInternalNotes ? { internalNotes: mergedInternalNotes } : {}),
          },
        });

        await tx.adminNotification.create({
          data: {
            leadId: dbLead.id,
            referenceId: dbLead.referenceId,
            serviceType: (dbLead as any).serviceType || params.dedupCheck.serviceType,
            contactName: submittedFullName || "Website Visitor",
            assignedUserId: (dbLead as any).assignedUserId || null,
          },
        });

        return { customer: dbCustomer, lead: dbLead as unknown as TLead, deduplicated: false };
      });
      if (!txResult.deduplicated) {
        revalidateCrmPaths();
      }
      return txResult;
    } catch (err: any) {
      if (err?.code === "P2002" && attempt < 4) {
        continue;
      }
      if (err?.code === "P2003") {
        staffIdCache.clear();
      }
      throw err;
    }
  }

  throw new Error("Unable to generate a unique enquiry reference.");
}

async function syncInboxSafely(lead: any, customer: any, description: string, serviceTag: string): Promise<void> {
  try {
    await createOrUpdateInboxConversationForLead({
      ...lead,
      customer,
      description,
    });
  } catch (err: any) {
    console.warn(`[EnquiryMonitor] INBOX_SYNC_FAILED service=${serviceTag} ref=${lead?.referenceId} code=${err?.code || err?.name || "Error"}`);
  }
}

async function syncGoogleSheetsBounded(payload: Parameters<typeof googleSheetsSync.appendEnquiryLead>[0], serviceTag: string): Promise<void> {
  try {
    await Promise.race([
      Promise.allSettled([
        googleSheetsSync.appendEnquiryLead(payload),
        notifyOwnerOnNewEnquiry({
          referenceId: payload.referenceId,
          serviceType: payload.serviceCategory || serviceTag,
          customerName: payload.customerName,
          customerPhone: payload.phoneNumber,
          customerEmail: payload.email,
          summary: [payload.destinationOrPackage, payload.travelDate, payload.notes]
            .filter(Boolean)
            .join(" | "),
        }),
      ]),
      new Promise<void>((resolve) => setTimeout(resolve, 2000)),
    ]);
  } catch (err: any) {
    console.warn(`[EnquiryMonitor] SHEETS_SYNC_FAILED service=${serviceTag} ref=${payload.referenceId} err=${err?.name || "Error"}`);
  }
}

async function dispatchEnquiryEmailSafely(
  params: EnquiryConfirmationParams,
  serviceTag: string
): Promise<void> {
  try {
    const res = await Promise.race([
      sendEnquiryConfirmationEmail(params),
      new Promise<{ success: boolean; providerStatus?: string }>((resolve) =>
        setTimeout(() => resolve({ success: true, providerStatus: "timeout_async" }), 2000)
      ),
    ]);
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

// ----------------------------------------------------
// 1. FLIGHT ENQUIRY
// ----------------------------------------------------
export async function handleFlightEnquiry(
  formData: unknown,
  options?: InternalEnquiryOptions
): Promise<EnquirySubmissionResult> {
  const startedAt = Date.now();
  try {
    const parsed = FlightEnquirySchema.safeParse(formData);
    if (!parsed.success) {
      return { success: false, error: parsed.error.errors[0]?.message || "Validation failed" };
    }

    const data = parsed.data;
    const phoneValidation = validatePhoneNumber(data.phoneCountryCode, data.phoneNumber);
    if (!phoneValidation.isValid || !phoneValidation.normalized) {
      return { success: false, error: phoneValidation.error || "Invalid phone number." };
    }

    const rl = await enforceIpAndPhoneRateLimits("FLIGHT", phoneValidation.normalized, options);
    if (!rl.allowed) return { success: false, error: rl.error };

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
          ];

    const routeSummary =
      data.tripType === "MULTI_CITY" && segmentsToCreate.length > 1
        ? segmentsToCreate.map((s) => s.originAirport).concat(segmentsToCreate[segmentsToCreate.length - 1].destinationAirport).join(" → ")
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

    let result;
    try {
      result = await persistCustomerAndLeadAtomic({
        prefix: "FLT",
        customerInput: {
          fullName: data.fullName,
          email: data.email || null,
          phoneCountryCode: data.phoneCountryCode,
          phoneNumber: data.phoneNumber,
          normalizedPhone: phoneValidation.normalized,
          whatsappConsent: Boolean((data as any).whatsappConsent),
        },
        dedupCheck: {
          serviceType: "FLIGHT",
          title: flightTitle,
          description: activitySummaryDetails,
        },
        idempotencyKey: extractIdempotencyKey(formData),
        preferredStaffEmail: "priya@varniholidays.com",
        buildLeadData: ({ referenceId, customerId, staffId }) => ({
          referenceId,
          serviceType: "FLIGHT",
          stage: "REQUESTS",
          priorityLevel: "MEDIUM",
          source: "WEBSITE_FLIGHT_FORM",
          customerId,
          assignedUserId: staffId,
          title: flightTitle,
          description: activitySummaryDetails,
          origin: data.originAirport,
          destination:
            data.tripType === "ROUND_TRIP"
              ? data.destinationAirport
              : segmentsToCreate[segmentsToCreate.length - 1]?.destinationAirport || data.destinationAirport,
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
              segments: { create: segmentsToCreate },
            },
          },
          activities: staffId
            ? {
                create: {
                  userId: staffId,
                  activityType: "INTERNAL_NOTE",
                  summary: "Flight Enquiry received via website",
                  details: activitySummaryDetails,
                },
              }
            : undefined,
        }),
      });
    } catch (dbError) {
      logDbFailure("FLIGHT", startedAt, dbError);
      return {
        success: false,
        error: "Unable to save your flight enquiry right now. Please try again or call our desk directly.",
      };
    }

    const referenceId = result.lead.referenceId;
    if (result.deduplicated) {
      return {
        success: true,
        referenceId,
        message: "Flight enquiry already received! A Varni Holidays flight specialist will contact you shortly.",
      };
    }

    await syncInboxSafely(result.lead, result.customer, activitySummaryDetails, "FLIGHT");
    await syncGoogleSheetsBounded(
      {
        referenceId,
        customerName: data.fullName,
        phoneNumber: phoneValidation.normalized,
        email: data.email || null,
        serviceCategory: "FLIGHT",
        destinationOrPackage: flightTitle,
        travelDate: data.returnDate ? `${data.departureDate} to ${data.returnDate}` : data.departureDate,
        stage: "NEW",
        priority: "MEDIUM",
        assignedEmployee: "Unassigned",
        notes: `Pax: ${data.adultsCount}A/${data.childrenCount}C/${data.infantsCount}I | Class: ${data.cabinClass}`,
      },
      "FLIGHT"
    );

    if (data.email) {
      await dispatchEnquiryEmailSafely(
        {
          to: data.email,
          customerName: data.fullName,
          referenceId,
          serviceType: "FLIGHT",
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
            segments: segmentsToCreate.map((s) => ({
              originAirport: s.originAirport,
              destinationAirport: s.destinationAirport,
              departureDate:
                s.departureDate instanceof Date
                  ? s.departureDate.toISOString().split('T')[0]
                  : String(s.departureDate || ''),
            })),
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
    logDbFailure("FLIGHT", startedAt, error);
    return { success: false, error: "Failed to submit flight enquiry." };
  }
}

// ----------------------------------------------------
// 2. PACKAGE ENQUIRY
// ----------------------------------------------------
export async function handlePackageEnquiry(
  formData: unknown,
  options?: InternalEnquiryOptions
): Promise<EnquirySubmissionResult> {
  const startedAt = Date.now();
  try {
    const parsed = PackageEnquirySchema.safeParse(formData);
    if (!parsed.success) {
      return { success: false, error: parsed.error.errors[0]?.message || "Validation failed" };
    }

    const data = parsed.data;
    const phoneValidation = validatePhoneNumber(data.phoneCountryCode, data.phoneNumber);
    if (!phoneValidation.isValid || !phoneValidation.normalized) {
      return { success: false, error: phoneValidation.error || "Invalid phone number." };
    }

    const rl = await enforceIpAndPhoneRateLimits("PACKAGE", phoneValidation.normalized, options);
    if (!rl.allowed) return { success: false, error: rl.error };

    const dbPkgLookup = await prisma.package.findUnique({
      where: { slug: data.packageSlug },
      include: {
        variants: { where: { isActive: true }, select: { id: true, name: true, pricingMode: true, hotelCategory: true, adultPrice: true, childPrice: true, infantPrice: true, singleSupplement: true, startingPrice: true, twinSharingPrice: true, groupPrice: true } },
        departures: { where: { isActive: true }, select: { id: true, label: true, departureDate: true, returnDate: true, priceOverride: true, fourSharingPrice: true, tripleSharingPrice: true, doubleSharingPrice: true, singleOccupancyPrice: true } },
      },
    });

    const catPkg = findPackageBySlug(data.packageSlug);
    let packageName = dbPkgLookup?.title || catPkg?.title || data.packageTitle || "Curated Holiday Package";
    let destinationLabel = dbPkgLookup?.destination || catPkg?.destination || data.destination || packageName;
    const durationCode: "5N6D" | "6N7D" =
      data.duration === "5N/6D" || data.duration === "5N6D" ? "5N6D" : "6N7D";

    const matchedVariant = data.variantId
      ? dbPkgLookup?.variants.find((v) => v.id === data.variantId) || null
      : null;
    const matchedDeparture = data.departureId
      ? dbPkgLookup?.departures.find((d) => d.id === data.departureId) || null
      : null;

    let durationLabel = dbPkgLookup
      ? `${dbPkgLookup.durationNights}N/${dbPkgLookup.durationDays}D`
      : catPkg
      ? `${catPkg.durationNights}N/${catPkg.durationDays}D`
      : data.duration || "6N/7D";
    if (matchedDeparture?.departureDate && matchedDeparture?.returnDate) {
      const diffNights = Math.round(
        (matchedDeparture.returnDate.getTime() - matchedDeparture.departureDate.getTime()) / (1000 * 60 * 60 * 24)
      );
      if (diffNights >= 1 && diffNights <= 60) {
        durationLabel = `${diffNights}N/${diffNights + 1}D`;
      }
    } else if (data.duration && /^\d+N\/\d+D$/i.test(data.duration.trim())) {
      durationLabel = data.duration.trim();
    }

    const normalizedTierUpper = data.hotelTier.toUpperCase();
    const keralaTier = (
      ["STANDARD", "DELUXE", "SUPER_DELUXE", "PREMIUM", "LUXURY"].includes(normalizedTierUpper)
        ? normalizedTierUpper
        : "DELUXE"
    ) as "STANDARD" | "DELUXE" | "SUPER_DELUXE" | "PREMIUM" | "LUXURY";

    const pricingResult = calculateKeralaPrice({
      duration: durationCode,
      hotelTier: keralaTier,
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

    const departureOccupancyPrice = matchedDeparture
      ? data.occupancyType === "FOUR_SHARING" && matchedDeparture.fourSharingPrice
        ? Number(matchedDeparture.fourSharingPrice)
        : data.occupancyType === "TRIPLE_SHARING" && matchedDeparture.tripleSharingPrice
        ? Number(matchedDeparture.tripleSharingPrice)
        : data.occupancyType === "SINGLE_OCCUPANCY" && matchedDeparture.singleOccupancyPrice
        ? Number(matchedDeparture.singleOccupancyPrice)
        : matchedDeparture.doubleSharingPrice
        ? Number(matchedDeparture.doubleSharingPrice)
        : matchedDeparture.priceOverride
        ? Number(matchedDeparture.priceOverride)
        : null
      : null;

    const variantUnitPrice = departureOccupancyPrice
      ? departureOccupancyPrice
      : matchedVariant?.adultPrice
      ? Number(matchedVariant.adultPrice)
      : matchedVariant?.twinSharingPrice
      ? Number(matchedVariant.twinSharingPrice)
      : matchedVariant?.startingPrice
      ? Number(matchedVariant.startingPrice)
      : null;

    const isKeralaPkg = data.packageSlug.includes("kerala");
    const isBaliPkg =
      data.packageSlug === BALI_PACKAGE_SLUG ||
      Boolean(data.baliPackageId || data.baliOptionId);
    const isKailashPkg =
      isKailashSlug(data.packageSlug) || Boolean(data.kailashVariantSlug);
    const isAyodhyaPkg = data.packageSlug === AYODHYA_PACKAGE_SLUG;
    const isAndamanPkg = data.packageSlug === ANDAMAN_PACKAGE_SLUG;

    const authoritativeCustomerCategory =
      normalizeCustomerCategory(data.customerCategory) ||
      (isKailashPkg ? "NRI" : "INDIAN_RESIDENT");
    const authoritativeCurrency = isBaliPkg || isKailashPkg
      ? deriveCurrencyForCategory(authoritativeCustomerCategory)
      : isAyodhyaPkg || isAndamanPkg
      ? "INR"
      : data.currency === "USD"
      ? "USD"
      : "INR";
    const authoritativeBookingType = deriveBookingType(data.adultsCount);

    const kailashRateCfg = isKailashPkg
      ? await getApprovedTemporaryUsdToInrRate()
      : null;

    const ayodhyaQuote = isAyodhyaPkg
      ? calculateAyodhyaQuotation({
          adultsCount: data.adultsCount,
          childrenCount: data.childrenWithBedCount + data.childrenNoBedCount + data.infantsCount,
          childAges: data.childAges,
          travelDate: data.preferredTravelDate,
        })
      : null;

    const andamanAdminCfg = isAndamanPkg ? await getAndamanAdminConfig() : null;
    const andamanConfigParts = (data.configCode || "").split("-");
    const parsedAndamanItineraryId =
      andamanConfigParts.length >= 2 && andamanConfigParts[0] === "PKG"
        ? `pkg-${andamanConfigParts[1]}`.toLowerCase()
        : undefined;
    const parsedAndamanHotelCategoryId =
      andamanConfigParts.length >= 3
        ? andamanConfigParts.slice(2).join("_").toUpperCase()
        : data.preferredHotelCategory?.toUpperCase().replace(/\s+/g, "_");

    const andamanQuote = isAndamanPkg
      ? calculateAndamanQuotation(
          {
            itineraryId: parsedAndamanItineraryId,
            hotelCategoryId: parsedAndamanHotelCategoryId,
            adultsCount: data.adultsCount,
            childrenWithBedCount: data.childrenWithBedCount,
            childrenNoBedCount: data.childrenNoBedCount,
            infantsCount: data.infantsCount,
            childAges: data.childAges,
            travelDate: data.preferredTravelDate,
            maxPaxLimit: andamanAdminCfg?.maxPaxLimit,
          },
          andamanAdminCfg?.matrixOverride
        )
      : null;

    const kailashQuote = isKailashPkg
      ? calculateKailashQuotation({
          variantSlug: data.kailashVariantSlug || data.packageSlug,
          departureCode: data.kailashDepartureCode || data.departureId,
          tierType: data.kailashTierType,
          customerCategory: authoritativeCustomerCategory,
          approvedUsdToInrRate: kailashRateCfg?.rate ?? null,
          adultsCount: data.adultsCount,
          childrenCount: data.childrenWithBedCount + data.childrenNoBedCount,
          infantsCount: data.infantsCount,
          roomsCount: data.roomsCount,
          singleRoomSupplement: data.kailashSingleRoomSupplement,
          hotSpringSupplement: data.kailashHotSpringSupplement,
          nriForeignSupplement: data.kailashNriForeignSupplement,
        })
      : null;

    const baliRateCfg = isBaliPkg
      ? await getApprovedTemporaryUsdToInrRate()
      : null;

    const baliQuote = isBaliPkg
      ? calculateBaliQuotation({
          packageId: data.baliPackageId,
          hotelOptionId: data.baliOptionId || data.variantId,
          departureDate: data.preferredTravelDate,
          customerCategory: authoritativeCustomerCategory,
          adultsCount: data.adultsCount,
          childrenCount: data.childrenWithBedCount + data.childrenNoBedCount,
          infantsCount: data.infantsCount,
          childAges: data.childAges,
          roomsCount: data.roomsCount,
          occupancyType: data.occupancyType,
          allowB2B: false,
          usdToInrRate: baliRateCfg?.rate ?? null,
        })
      : null;

    if (baliQuote) {
      durationLabel = baliQuote.departure.durationCode;
    } else if (kailashQuote) {
      durationLabel = `${kailashQuote.variant.durationNights}N/${kailashQuote.variant.durationDays}D`;
      packageName = kailashQuote.variant.title;
      destinationLabel = "Mount Kailash & Lake Mansarovar, Tibet";
    } else if (ayodhyaQuote) {
      durationLabel = "3N/4D";
      packageName = "Sacred Ayodhya & Varanasi Journey";
      destinationLabel = "Ayodhya & Varanasi, Uttar Pradesh";
    } else if (andamanQuote) {
      durationLabel = `${andamanQuote.itinerary.durationNights}N/${andamanQuote.itinerary.durationDays}D`;
      packageName = `Discover Andaman — ${andamanQuote.itinerary.code} (${andamanQuote.itinerary.durationLabel})`;
      destinationLabel = "Port Blair, Havelock & Neil Island, Andaman";
    }

    const effectiveUnitPrice = kailashQuote
      ? kailashQuote.isTemporaryConversion
        ? kailashQuote.unitPriceInr
        : kailashQuote.unitPriceUsd
      : baliQuote
      ? baliQuote.isUsdConversion
        ? (baliQuote.pricePerPersonUsd ?? baliQuote.pricePerPersonInr)
        : baliQuote.pricePerPersonInr
      : ayodhyaQuote
      ? ayodhyaQuote.pricePerPersonInr
      : andamanQuote
      ? andamanQuote.effectivePerPersonInr
      : variantUnitPrice ?? data.selectedUnitPrice ?? (isKeralaPkg ? pricingResult.unitPricePerAdult : null);
    const publicEst =
      !baliQuote && !kailashQuote && effectiveUnitPrice && effectiveUnitPrice > 0
        ? calculatePublicPackagePriceEstimate({
            adultsCount: data.adultsCount,
            childrenCount: data.childrenWithBedCount + data.childrenNoBedCount,
            infantsCount: data.infantsCount,
            occupancyType: data.occupancyType || null,
            unitAdultPrice: effectiveUnitPrice,
            singleOccupancyPrice: matchedDeparture?.singleOccupancyPrice
              ? Number(matchedDeparture.singleOccupancyPrice)
              : null,
            childPrice: matchedVariant?.childPrice ? Number(matchedVariant.childPrice) : null,
            infantPrice: matchedVariant?.infantPrice ? Number(matchedVariant.infantPrice) : null,
            pricingMode: matchedVariant?.pricingMode || null,
          })
        : null;

    const effectiveTotalEstimate = kailashQuote
      ? kailashQuote.isTemporaryConversion
        ? (kailashQuote.estimatedTotalInr ?? 0)
        : kailashQuote.estimatedTotalUsd
      : baliQuote
      ? baliQuote.isUsdConversion
        ? (baliQuote.estimatedTotalUsd ?? baliQuote.estimatedTotalInr)
        : baliQuote.estimatedTotalInr
      : ayodhyaQuote
      ? (ayodhyaQuote.estimatedTotalInr ?? 0)
      : andamanQuote
      ? (andamanQuote.estimatedTotalInr ?? 0)
      : publicEst && publicEst.estimatedTotal !== null
      ? publicEst.estimatedTotal
      : isKeralaPkg
      ? pricingResult.totalEstimate
      : 0;
    const effectiveRoomsCount = kailashQuote
      ? kailashQuote.roomsCount
      : baliQuote
      ? baliQuote.roomsCount
      : andamanQuote
      ? andamanQuote.roomsCount
      : publicEst?.roomsNeeded ?? data.roomsCount ?? pricingResult.roomCount;

    const pkgPax = data.adultsCount + data.childrenWithBedCount + data.childrenNoBedCount + data.infantsCount;
    const variantLabel = kailashQuote
      ? `${kailashQuote.variant.shortTitle} | ${kailashQuote.tierLabel}`
      : baliQuote
      ? `${baliQuote.departure.title} | ${baliQuote.hotelOption.name}`
      : ayodhyaQuote
      ? `${ayodhyaQuote.adultsCount} Adults | ${ayodhyaQuote.vehicleType} | 4★ MAP`
      : andamanQuote
      ? `${andamanQuote.itinerary.code} (${andamanQuote.itinerary.nightsSplit}) | ${andamanQuote.hotelCategory.categoryLabel} | ${andamanQuote.vehicleLabel}`
      : matchedVariant?.name || data.variantName || data.hotelTier;
    const occupancyLabel = data.occupancyType ? ` | Occupancy: ${data.occupancyType.replace('_', ' ')}` : '';
    const depCityLabel = baliQuote
      ? ` | From: ${baliQuote.departure.departureCity} | Airline: ${baliQuote.departure.airline}`
      : data.departureCity
      ? ` | From: ${data.departureCity}`
      : '';
    const baliHotelsSummary = baliQuote
      ? ` | Hotels: ${baliQuote.hotelOption.kutaStay.nights}N Kuta (${baliQuote.hotelOption.kutaStay.hotelName} - ${baliQuote.hotelOption.kutaStay.roomCategory}) + ${baliQuote.hotelOption.secondStay.nights}N ${baliQuote.hotelOption.secondLocation} (${baliQuote.hotelOption.secondStay.hotelName} - ${baliQuote.hotelOption.secondStay.roomCategory})`
      : '';
    const kailashSummary = kailashQuote
      ? ` | Batch: ${kailashQuote.departure.code} (${kailashQuote.departure.startDateDisplay} – ${kailashQuote.departure.endDateDisplay}) | ${authoritativeBookingType} | ${authoritativeCustomerCategory} | ${authoritativeCurrency}${
          kailashQuote.isTemporaryConversion && kailashQuote.estimatedTotalInr
            ? ` (₹${kailashQuote.estimatedTotalInr.toLocaleString("en-IN")} INR @ ₹${kailashQuote.appliedExchangeRate}/USD | $${kailashQuote.estimatedTotalUsd.toLocaleString("en-US")} USD)`
            : kailashQuote.priceAvailable
            ? ` ($${kailashQuote.estimatedTotalUsd.toLocaleString("en-US")} USD)`
            : " (Price on Request)"
        }`
      : '';
    const classificationTag =
      isBaliPkg || isKailashPkg
        ? ` | Classification: ${isBaliPkg ? "Bali" : "Kailash"} | ${authoritativeBookingType} | ${authoritativeCustomerCategory} | ${authoritativeCurrency}`
        : '';
    const description = `Package: ${packageName} (${variantLabel})${classificationTag}${depCityLabel}${kailashSummary}${baliQuote ? ` | Departure: ${baliQuote.selectedDepartureDateDisplay}` : !kailashQuote && data.departureLabel ? ` | Departure: ${data.departureLabel}` : ""}${baliHotelsSummary}${occupancyLabel}${data.specialRequests ? ` | Remarks: ${data.specialRequests}` : ""}`;

    const kailashReturnDate = kailashQuote
      ? (() => {
          const d = new Date(kailashQuote.departure.startDateIso + "T00:00:00.000Z");
          d.setUTCDate(d.getUTCDate() + kailashQuote.variant.durationNights);
          return d;
        })()
      : null;

    const baliReturnDate = baliQuote
      ? (() => {
          const d = new Date(baliQuote.selectedDepartureDate + "T00:00:00.000Z");
          d.setUTCDate(d.getUTCDate() + baliQuote.departure.durationNights);
          return d;
        })()
      : null;

    let result;
    try {
      result = await persistCustomerAndLeadAtomic({
        prefix: "PKG",
        customerInput: {
          fullName: data.fullName,
          email: data.email || null,
          phoneCountryCode: data.phoneCountryCode,
          phoneNumber: data.phoneNumber,
          normalizedPhone: phoneValidation.normalized,
          whatsappConsent: Boolean((data as any).whatsappConsent),
        },
        dedupCheck: {
          serviceType: "PACKAGE",
          title: packageName,
          description,
        },
        idempotencyKey: extractIdempotencyKey(formData),
        preferredStaffEmail: "harshil@varniholidays.com",
        buildLeadData: async ({ referenceId, customerId, staffId, assignedStaffId }) => {
          let packageId = dbPkgLookup?.id;
          if (!packageId && catPkg) {
            const existingCatPkg = await prisma.package.findUnique({
              where: { slug: catPkg.slug },
              select: { id: true },
            });
            if (existingCatPkg) {
              packageId = existingCatPkg.id;
            } else {
              const createdPkg = await prisma.package.create({
                data: {
                  slug: catPkg.slug,
                  title: catPkg.title,
                  destination: catPkg.destination,
                  region: catPkg.destination,
                  durationDays: catPkg.durationDays,
                  durationNights: catPkg.durationNights,
                  pickupLocation: "As per itinerary",
                  dropLocation: "As per itinerary",
                  overview: catPkg.overview || `${catPkg.title} (${catPkg.destination})`,
                  heroImageUrl: "https://images.unsplash.com/photo-1602216056096-3b40cc0c9944",
                  inclusions: catPkg.inclusions || [],
                  exclusions: catPkg.exclusions || [],
                  importantNotes: [],
                  status: "PUBLISHED",
                },
                select: { id: true },
              });
              packageId = createdPkg.id;
            }
          }

          return {
            referenceId,
            serviceType: "PACKAGE",
            stage: "REQUESTS",
            priorityLevel: "HIGH",
            source: data.enquirySource === "GROUP_TOUR" ? "WEBSITE_GROUP_TOUR" : data.enquirySource === "PERSONAL_TOUR" ? "WEBSITE_PERSONAL_TOUR" : "WEBSITE_PACKAGE_PAGE",
            customerId,
            assignedUserId: assignedStaffId,
            title: packageName,
            origin: baliQuote ? "AMD" : kailashQuote ? kailashQuote.variant.entryExit : null,
            destination: destinationLabel,
            travelStartDate: kailashQuote
              ? new Date(kailashQuote.departure.startDateIso + "T00:00:00.000Z")
              : baliQuote
              ? new Date(baliQuote.selectedDepartureDate + "T00:00:00.000Z")
              : data.preferredTravelDate
              ? new Date(data.preferredTravelDate)
              : null,
            travelEndDate: kailashReturnDate
              ? kailashReturnDate
              : baliReturnDate
              ? baliReturnDate
              : data.preferredEndDate
              ? new Date(data.preferredEndDate)
              : null,
            expectedValueInr: baliQuote
              ? effectiveTotalEstimate
              : kailashQuote?.isTemporaryConversion
              ? (kailashQuote.estimatedTotalInr ?? null)
              : null,
            estimatedBudgetInr: baliQuote
              ? effectiveTotalEstimate
              : kailashQuote?.isTemporaryConversion
              ? (kailashQuote.estimatedTotalInr ?? null)
              : null,
            passengerCount: pkgPax,
            description,
            packageDetail: packageId
              ? {
                  create: {
                    packageId,
                    pricingStatus: kailashQuote
                      ? kailashQuote.pricingStatus
                      : baliQuote
                      ? baliQuote.hasChildrenRequiringQuote || baliQuote.departure.isB2BOnly
                        ? "CUSTOM_QUOTATION_REQUIRED"
                        : "EXACT_MATCH"
                      : dbPkgLookup && !variantUnitPrice
                      ? "CUSTOM_QUOTATION_REQUIRED"
                      : pricingResult.pricingStatus,
                    preferredTravelDate: kailashQuote
                      ? new Date(kailashQuote.departure.startDateIso + "T00:00:00.000Z")
                      : baliQuote
                      ? new Date(baliQuote.selectedDepartureDate + "T00:00:00.000Z")
                      : data.preferredTravelDate
                      ? new Date(data.preferredTravelDate)
                      : null,
                    preferredEndDate: kailashReturnDate
                      ? kailashReturnDate
                      : baliReturnDate
                      ? baliReturnDate
                      : data.preferredEndDate
                      ? new Date(data.preferredEndDate)
                      : null,
                    preferredHotelCategory: kailashQuote
                      ? kailashQuote.tierLabel
                      : baliQuote
                      ? `${baliQuote.hotelOption.optionCode}: ${baliQuote.hotelOption.kutaStay.hotelName} + ${baliQuote.hotelOption.secondStay.hotelName}`
                      : data.preferredHotelCategory || matchedVariant?.hotelCategory || null,
                    adultsCount: data.adultsCount,
                    childrenWithBedCount: data.childrenWithBedCount,
                    childrenNoBedCount: data.childrenNoBedCount,
                    infantsCount: data.infantsCount,
                    childAges: data.childAges || [],
                    roomsCount: effectiveRoomsCount,
                    vehicleType: kailashQuote
                      ? kailashQuote.variant.entryExit
                      : baliQuote
                      ? baliQuote.departure.airline
                      : data.preferredTransport || pricingResult.matchedVehicleType,
                    quotedUnitPriceInr: effectiveUnitPrice,
                    quotedTotalPriceInr: effectiveTotalEstimate,
                    currency: authoritativeCurrency,
                    customerCategory: authoritativeCustomerCategory,
                    bookingType: authoritativeBookingType,
                    rateBasis: kailashQuote
                      ? `Kailash ${kailashQuote.variant.tourCode} / ${kailashQuote.departure.code} / ${kailashQuote.tierType}`
                      : baliQuote
                      ? `Bali ${baliQuote.departure.id} / ${baliQuote.hotelOption.id}`
                      : matchedVariant
                      ? `Variant: ${matchedVariant.name}`
                      : pricingResult.rateBasis,
                    priceSnapshotJson: JSON.parse(
                      JSON.stringify(
                        kailashQuote
                          ? {
                              type: "KAILASH",
                              categoryId: kailashQuote.variant.categoryId,
                              variantSlug: kailashQuote.variant.slug,
                              variantTitle: kailashQuote.variant.title,
                              tourCode: kailashQuote.variant.tourCode,
                              durationLabel: kailashQuote.variant.durationLabel,
                              entryExit: kailashQuote.variant.entryExit,
                              departureCode: kailashQuote.departure.code,
                              departureDateIso: kailashQuote.departure.startDateIso,
                              departureDateDisplay: kailashQuote.departure.startDateDisplay,
                              endDateDisplay: kailashQuote.departure.endDateDisplay,
                              tierType: kailashQuote.tierType,
                              tierLabel: kailashQuote.tierLabel,
                              adultsCount: kailashQuote.adultsCount,
                              childrenCount: kailashQuote.childrenCount,
                              infantsCount: kailashQuote.infantsCount,
                              roomsCount: kailashQuote.roomsCount,
                              singleRoomSupplement: kailashQuote.singleRoomSupplement,
                              hotSpringSupplement: kailashQuote.hotSpringSupplement,
                              nriForeignSupplement: kailashQuote.nriForeignSupplement,
                              unitPriceUsd: kailashQuote.unitPriceUsd,
                              baseTotalUsd: kailashQuote.baseTotalUsd,
                              supplementsTotalUsd: kailashQuote.supplementsTotalUsd,
                              estimatedTotalUsd: kailashQuote.estimatedTotalUsd,
                              unitPriceInr: kailashQuote.unitPriceInr,
                              estimatedTotalInr: kailashQuote.estimatedTotalInr,
                              isTemporaryConversion: kailashQuote.isTemporaryConversion,
                              appliedExchangeRate: kailashQuote.appliedExchangeRate,
                              exchangeRateProvider: kailashRateCfg?.provider ?? null,
                              exchangeRateTimestamp: kailashRateCfg?.lastFetchedAt ?? null,
                              pricingVersion: kailashQuote.pricingVersion,
                              bookingDepositUsd: kailashQuote.bookingDepositUsd,
                              bookingDepositInr: kailashQuote.bookingDepositInr,
                              currency: kailashQuote.currency,
                              pricingStatus: kailashQuote.pricingStatus,
                              requiresManualConfirmation: kailashQuote.requiresManualConfirmation,
                              confirmationReasons: kailashQuote.confirmationReasons,
                              breakdown: kailashQuote.breakdown,
                              enquiryTimestamp: new Date().toISOString(),
                              enquirySource: data.enquirySource || "KAILASH_CONFIGURATOR",
                            }
                          : baliQuote
                          ? {
                              ...baliQuote,
                              customerCategory: authoritativeCustomerCategory,
                              bookingType: authoritativeBookingType,
                              additionalChargesInr: 0,
                              currency: authoritativeCurrency,
                              appliedExchangeRate: baliQuote.appliedExchangeRate,
                              exchangeRateProvider: baliRateCfg?.provider ?? null,
                              exchangeRateTimestamp: baliRateCfg?.lastFetchedAt ?? null,
                              enquiryTimestamp: new Date().toISOString(),
                              enquirySource: authoritativeBookingType === "GROUP" ? "GROUP_TOUR" : "PERSONAL_TOUR",
                            }
                          : ayodhyaQuote
                          ? {
                              type: "AYODHYA",
                              ...ayodhyaQuote,
                              enquiryTimestamp: new Date().toISOString(),
                              enquirySource: data.enquirySource || "AYODHYA_CONFIGURATOR",
                            }
                          : andamanQuote
                          ? {
                              type: "ANDAMAN",
                              ...andamanQuote,
                              childAges: data.childAges || [],
                              enquiryTimestamp: new Date().toISOString(),
                              enquirySource: data.enquirySource || "ANDAMAN_CONFIGURATOR",
                            }
                          : pricingResult
                      )
                    ),
                    variantId: matchedVariant?.id || null,
                    variantName: baliQuote
                      ? baliQuote.hotelOption.name
                      : matchedVariant?.name || data.variantName || null,
                    departureId: matchedDeparture?.id || null,
                    departureCity: baliQuote
                      ? baliQuote.departure.departureCity
                      : data.departureCity || null,
                    occupancyType: data.occupancyType || null,
                    enquirySource: data.enquirySource || "PACKAGE_PAGE",
                    packageNameSnapshot: data.packageNameSnapshot || packageName,
                    specialRequests: data.specialRequests || null,
                  },
                }
              : undefined,
            activities: staffId
              ? {
                  create: {
                    userId: staffId,
                    activityType: "INTERNAL_NOTE",
                    summary: "Package Enquiry submitted",
                    details: `Package: ${packageName} (${variantLabel}). Estimate: ₹${effectiveTotalEstimate ? effectiveTotalEstimate.toLocaleString("en-IN") : "Custom Quote Required"}.`,
                  },
                }
              : undefined,
          };
        },
      });
    } catch (dbError) {
      logDbFailure("PACKAGE", startedAt, dbError);
      return {
        success: false,
        error: "Unable to save your package enquiry right now. Please try again or call our desk directly.",
      };
    }

    const referenceId = result.lead.referenceId;
    if (result.deduplicated) {
      return {
        success: true,
        referenceId,
        message: `Package enquiry already received! Reference: ${referenceId}.`,
      };
    }

    if (kailashQuote && data.kailashJourneySessionKey) {
      try {
        const session = await prisma.kailashJourneySession.upsert({
          where: { sessionKey: data.kailashJourneySessionKey },
          create: {
            sessionKey: data.kailashJourneySessionKey,
            leadId: result.lead.id,
            selectedCategory: kailashQuote.variant.categoryId,
            selectedVariantSlug: kailashQuote.variant.slug,
            selectedDepartureCode: kailashQuote.departure.code,
            selectedTierType: kailashQuote.tierType,
            adultsCount: kailashQuote.adultsCount,
            childrenCount: kailashQuote.childrenCount,
            infantsCount: kailashQuote.infantsCount,
            roomsCount: kailashQuote.roomsCount,
            singleRoomSupplement: kailashQuote.singleRoomSupplement,
            hotSpringSupplement: kailashQuote.hotSpringSupplement,
            nriForeignSupplement: kailashQuote.nriForeignSupplement,
            status: "SUBMITTED",
          },
          update: {
            leadId: result.lead.id,
            selectedCategory: kailashQuote.variant.categoryId,
            selectedVariantSlug: kailashQuote.variant.slug,
            selectedDepartureCode: kailashQuote.departure.code,
            selectedTierType: kailashQuote.tierType,
            adultsCount: kailashQuote.adultsCount,
            childrenCount: kailashQuote.childrenCount,
            infantsCount: kailashQuote.infantsCount,
            roomsCount: kailashQuote.roomsCount,
            singleRoomSupplement: kailashQuote.singleRoomSupplement,
            hotSpringSupplement: kailashQuote.hotSpringSupplement,
            nriForeignSupplement: kailashQuote.nriForeignSupplement,
            status: "SUBMITTED",
          },
        });
        await prisma.kailashJourneyEvent.create({
          data: {
            sessionId: session.id,
            eventType: "ENQUIRY_SUBMITTED",
            label: `Submitted enquiry ${referenceId} ($${kailashQuote.estimatedTotalUsd.toLocaleString("en-US")} USD)`,
            payloadJson: {
              referenceId,
              leadId: result.lead.id,
              estimatedTotalUsd: kailashQuote.estimatedTotalUsd,
              departureCode: kailashQuote.departure.code,
            },
          },
        });
      } catch (journeyErr) {
        console.warn("Non-fatal: failed to link Kailash journey session:", journeyErr);
      }
    }

    const postSubmitTasks: Promise<void>[] = [
      syncInboxSafely(
        result.lead,
        { ...result.customer, fullName: data.fullName.trim() || result.customer.fullName },
        description,
        "PACKAGE"
      ),
      syncGoogleSheetsBounded(
        {
          referenceId,
          customerName: data.fullName,
          phoneNumber: phoneValidation.normalized,
          email: data.email || null,
          serviceCategory: "PACKAGE",
          destinationOrPackage: packageName,
          travelDate: baliQuote
            ? baliQuote.selectedDepartureDateDisplay
            : data.preferredTravelDate || "Flexible",
          stage: "NEW",
          priority: "HIGH",
          assignedEmployee: "Unassigned",
          notes: baliQuote
            ? `${baliQuote.departure.title} | ${baliQuote.hotelOption.optionCode} | ${baliQuote.selectedDepartureDateDisplay} | Pax: ${pkgPax}`
            : `Tier: ${data.hotelTier} | Pax: ${pkgPax}`,
          packageId: baliQuote ? baliQuote.departure.id : undefined,
          departureDate: baliQuote ? baliQuote.selectedDepartureDate : undefined,
          hotelOption: baliQuote ? `Option ${baliQuote.hotelOption.optionNumber} (${baliQuote.hotelOption.optionCode})` : undefined,
          selectedHotels: baliQuote
            ? `${baliQuote.hotelOption.kutaStay.nights}N Kuta: ${baliQuote.hotelOption.kutaStay.hotelName} (${baliQuote.hotelOption.kutaStay.roomCategory}) + ${baliQuote.hotelOption.secondStay.nights}N ${baliQuote.hotelOption.secondLocation}: ${baliQuote.hotelOption.secondStay.hotelName} (${baliQuote.hotelOption.secondStay.roomCategory})`
            : undefined,
          adultsCount: baliQuote ? baliQuote.adultsCount : data.adultsCount,
          childrenCount: baliQuote ? baliQuote.childrenCount : (data.childrenWithBedCount || 0) + (data.childrenNoBedCount || 0),
          pricePerPerson: baliQuote ? baliQuote.pricePerPersonInr : effectiveUnitPrice || undefined,
          estimatedTotal: baliQuote ? baliQuote.estimatedTotalInr : effectiveTotalEstimate || undefined,
        },
        "PACKAGE"
      ),
    ];

    if (data.email) {
      postSubmitTasks.push(
        dispatchEnquiryEmailSafely(
          {
            to: data.email,
            customerName: data.fullName,
            referenceId,
            serviceType: "PACKAGE",
            details: {
              packageName,
              hotelTier: kailashQuote
                ? kailashQuote.tierLabel
                : baliQuote
                ? `${baliQuote.hotelOption.name} (${baliQuote.hotelOption.floatingBreakfastLabel})`
                : matchedVariant?.hotelCategory || data.hotelTier,
              duration: durationLabel,
              travelDates: kailashQuote
                ? `${kailashQuote.departure.code}: ${kailashQuote.departure.startDateDisplay} – ${kailashQuote.departure.endDateDisplay}`
                : baliQuote
                ? `${baliQuote.selectedDepartureDateDisplay} (${baliQuote.departure.monthYear})`
                : data.preferredTravelDate || undefined,
              adultsCount: data.adultsCount,
              childrenCount: (data.childrenWithBedCount || 0) + (data.childrenNoBedCount || 0),
              infantsCount: data.infantsCount,
              roomsCount: effectiveRoomsCount,
              vehicleType: kailashQuote
                ? kailashQuote.variant.entryExit
                : baliQuote
                ? baliQuote.departure.airline
                : isKeralaPkg
                ? pricingResult.matchedVehicleType || undefined
                : undefined,
              totalEstimate: effectiveTotalEstimate || undefined,
              currency: authoritativeCurrency,
              specialRequirements: data.specialRequests,
            },
          },
          "PACKAGE"
        )
      );
    }

    await Promise.allSettled(postSubmitTasks);

    const finalPricingStatus = kailashQuote
      ? kailashQuote.pricingStatus
      : baliQuote
      ? baliQuote.hasUnpublishedCategoryPricing || baliQuote.hasChildrenRequiringQuote || baliQuote.departure.isB2BOnly
        ? "CUSTOM_QUOTATION_REQUIRED"
        : "EXACT_MATCH"
      : pricingResult.pricingStatus;

    console.info(`[EnquiryMonitor] ENQUIRY_SAVED service=PACKAGE ref=${referenceId} durationMs=${Date.now() - startedAt}`);
    return {
      success: true,
      referenceId,
      message: kailashQuote
        ? finalPricingStatus === "EXACT_MATCH"
          ? kailashQuote.isTemporaryConversion && kailashQuote.estimatedTotalInr
            ? `Kailash Yatra enquiry submitted! Reference: ${referenceId}. Estimated Total: ₹${kailashQuote.estimatedTotalInr.toLocaleString("en-IN")} INR. Our Kailash specialist will contact you shortly.`
            : `Kailash Yatra enquiry submitted! Reference: ${referenceId}. Estimated Total: $${kailashQuote.estimatedTotalUsd.toLocaleString("en-US")} USD. Our Kailash specialist will contact you shortly.`
          : `Kailash Yatra enquiry submitted! Reference: ${referenceId}. Our specialist will confirm your custom quotation shortly.`
        : finalPricingStatus === "EXACT_MATCH"
          ? `Package enquiry submitted! Reference: ${referenceId}. Total Estimate: ₹${(effectiveTotalEstimate || pricingResult.totalEstimate || 0).toLocaleString("en-IN")}. Our tour coordinator will connect with you on WhatsApp.`
          : `Custom proposal request submitted! Reference: ${referenceId}. Our tour specialists will prepare your tailor-made itinerary and quotation shortly.`,
    };
  } catch (error: any) {
    logDbFailure("PACKAGE", startedAt, error);
    return { success: false, error: "Failed to submit package enquiry." };
  }
}

// ----------------------------------------------------
// 3. VISA ENQUIRY
// ----------------------------------------------------
export async function handleVisaEnquiry(
  formData: unknown,
  options?: InternalEnquiryOptions
): Promise<EnquirySubmissionResult> {
  const startedAt = Date.now();
  try {
    const parsed = VisaEnquirySchema.safeParse(formData);
    if (!parsed.success) {
      return { success: false, error: parsed.error.errors[0]?.message || "Validation failed" };
    }

    const data = parsed.data;
    const phoneValidation = validatePhoneNumber(data.phoneCountryCode, data.phoneNumber);
    if (!phoneValidation.isValid || !phoneValidation.normalized) {
      return { success: false, error: phoneValidation.error || "Invalid phone number." };
    }

    const rl = await enforceIpAndPhoneRateLimits("VISA", phoneValidation.normalized, options);
    if (!rl.allowed) return { success: false, error: rl.error };

    const effectiveCountry =
      data.destinationCountry === "Other" && data.otherCountryName ? data.otherCountryName : data.destinationCountry;
    const visaTitle = `${effectiveCountry} Visa (${data.visaCategory})`;
    const description = `Destination: ${effectiveCountry} (${data.visaCategory} Visa${data.visaType ? ` - ${data.visaType}` : ""})${data.specialCircumstances ? ` | Remarks: ${data.specialCircumstances}` : ""}`;

    let result;
    try {
      result = await persistCustomerAndLeadAtomic({
        prefix: "VIS",
        customerInput: {
          fullName: data.fullName,
          email: data.email || null,
          phoneCountryCode: data.phoneCountryCode,
          phoneNumber: data.phoneNumber,
          normalizedPhone: phoneValidation.normalized,
          whatsappConsent: Boolean((data as any).whatsappConsent),
        },
        dedupCheck: {
          serviceType: "VISA",
          title: visaTitle,
          description,
        },
        idempotencyKey: extractIdempotencyKey(formData),
        preferredStaffEmail: "ananya@varniholidays.com",
        buildLeadData: ({ referenceId, customerId, staffId }) => ({
          referenceId,
          serviceType: "VISA",
          stage: "REQUESTS",
          priorityLevel: "MEDIUM",
          source: "WEBSITE_VISA_PAGE",
          customerId,
          assignedUserId: staffId,
          title: visaTitle,
          destination: effectiveCountry,
          travelStartDate: data.plannedTravelDate ? new Date(data.plannedTravelDate) : null,
          passengerCount: data.applicantCount || 1,
          description,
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
          activities: staffId
            ? {
                create: {
                  userId: staffId,
                  activityType: "INTERNAL_NOTE",
                  summary: "Visa Assistance Request received",
                  details: `Destination: ${effectiveCountry} (${data.visaCategory} Visa${data.visaType ? ` - ${data.visaType}` : ""}) for ${data.applicantCount} applicants.`,
                },
              }
            : undefined,
        }),
      });
    } catch (dbError) {
      logDbFailure("VISA", startedAt, dbError);
      return {
        success: false,
        error: "Unable to save your visa enquiry right now. Please try again or call our desk directly.",
      };
    }

    const referenceId = result.lead.referenceId;
    if (result.deduplicated) {
      return {
        success: true,
        referenceId,
        message: `Visa assistance request already received! Reference: ${referenceId}.`,
      };
    }

    // Automatically register Visa Application in Visa Management (Inquiry Received) without duplicates
    try {
      const existingVisaApp = await prisma.visaApplication.findFirst({
        where: { leadId: result.lead.id, isDeleted: false },
        select: { id: true },
      });
      if (!existingVisaApp) {
        const now = new Date();
        const ym = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}`;
        const appRef = `VH-VIS-${ym}-${randomBytes(2).toString("hex").toUpperCase()}`;
        const createdApp = await prisma.visaApplication.create({
          data: {
            applicationReference: appRef,
            leadId: result.lead.id,
            customerId: result.customer.id,
            destinationCountry: effectiveCountry,
            visaType: data.visaType || `${data.visaCategory} Visa`,
            visaCategory: data.visaCategory as any,
            applicantCount: data.applicantCount || 1,
            travelPlannedDate: data.plannedTravelDate ? new Date(data.plannedTravelDate) : null,
            stayDurationDays: data.stayDurationDays || null,
            status: "INQUIRY_RECEIVED",
            specialInstructions: data.specialCircumstances || data.travelPurpose || null,
          },
          select: { id: true },
        });
        await prisma.visaStatusHistory.create({
          data: {
            visaApplicationId: createdApp.id,
            fromStatus: null,
            toStatus: "INQUIRY_RECEIVED",
            notes: `Auto-registered from Visa enquiry ${referenceId}.`,
          },
        });
      }
    } catch (visaRegErr: any) {
      console.warn("[EnquiryMonitor] Auto VisaApplication registration warning:", visaRegErr?.message);
    }

    await syncInboxSafely(result.lead, result.customer, description, "VISA");
    await syncGoogleSheetsBounded(
      {
        referenceId,
        customerName: data.fullName,
        phoneNumber: phoneValidation.normalized,
        email: data.email || null,
        serviceCategory: "VISA",
        destinationOrPackage: visaTitle,
        travelDate: data.plannedTravelDate || "Flexible",
        stage: "NEW",
        priority: "MEDIUM",
        assignedEmployee: "Unassigned",
        notes: `Applicants: ${data.applicantCount}`,
      },
      "VISA"
    );

    if (data.email) {
      await dispatchEnquiryEmailSafely(
        {
          to: data.email,
          customerName: data.fullName,
          referenceId,
          serviceType: "VISA",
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

    await notifyVisaSpecialistOnNewEnquiry({
      leadId: result.lead.id,
      referenceId,
      customerName: data.fullName,
      customerPhone: phoneValidation.normalized,
      customerEmail: data.email || null,
      destinationCountry: effectiveCountry,
      visaType: [data.visaCategory, data.visaType].filter(Boolean).join(" - "),
      travelDate: data.plannedTravelDate || "Flexible",
      travellersText: `${data.applicantCount} Applicant${data.applicantCount === 1 ? "" : "s"}`,
      requirements: data.specialCircumstances || data.travelPurpose || null,
      source: "WEBSITE_VISA_PAGE",
    }).catch(() => {});

    console.info(`[EnquiryMonitor] ENQUIRY_SAVED service=VISA ref=${referenceId} durationMs=${Date.now() - startedAt}`);
    return {
      success: true,
      referenceId,
      message: `Visa assistance request received! Reference: ${referenceId}. Our visa documentation team will contact you to guide you through required documentation.`,
    };
  } catch (error: any) {
    logDbFailure("VISA", startedAt, error);
    return { success: false, error: "Failed to submit visa enquiry." };
  }
}

// ----------------------------------------------------
// 4. CUSTOM HOLIDAY ENQUIRY
// ----------------------------------------------------
export async function handleCustomHolidayEnquiry(
  formData: unknown,
  options?: InternalEnquiryOptions
): Promise<EnquirySubmissionResult> {
  const startedAt = Date.now();
  try {
    const parsed = CustomHolidayEnquirySchema.safeParse(formData);
    if (!parsed.success) {
      return { success: false, error: parsed.error.errors[0]?.message || "Validation failed" };
    }

    const data = parsed.data;
    const phoneValidation = validatePhoneNumber(data.phoneCountryCode, data.phoneNumber);
    if (!phoneValidation.isValid || !phoneValidation.normalized) {
      return { success: false, error: phoneValidation.error || "Invalid phone number." };
    }

    const rl = await enforceIpAndPhoneRateLimits("CUSTOM_HOLIDAY", phoneValidation.normalized, options);
    if (!rl.allowed) return { success: false, error: rl.error };

    const customTitle = `Custom Tour: ${data.destinations}`;
    const customPax = (data.adultsCount || 0) + (data.childrenCount || 0) + (data.infantsCount || 0);
    const fallbackStartDate = data.departureDate
      ? new Date(data.departureDate)
      : new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
    const fallbackEndDate = data.returnDate
      ? new Date(data.returnDate)
      : new Date(fallbackStartDate.getTime() + 5 * 24 * 60 * 60 * 1000);
    const description = `Destination: ${data.destinations} (${data.mealPlan}, ${data.hotelCategory})${data.flexibleDates ? ` | Flexible Dates${data.preferredMonth ? ` (${data.preferredMonth})` : ''}` : ''}${data.specialRequirements ? ` | Remarks: ${data.specialRequirements}` : ""}`;

    let result;
    try {
      result = await persistCustomerAndLeadAtomic({
        prefix: "HOL",
        customerInput: {
          fullName: data.fullName,
          email: data.email || null,
          phoneCountryCode: data.phoneCountryCode,
          phoneNumber: data.phoneNumber,
          normalizedPhone: phoneValidation.normalized,
          whatsappConsent: Boolean((data as any).whatsappConsent),
        },
        dedupCheck: {
          serviceType: "CUSTOM_HOLIDAY",
          title: customTitle,
          description,
        },
        idempotencyKey: extractIdempotencyKey(formData),
        preferredStaffEmail: "harshil@varniholidays.com",
        buildLeadData: ({ referenceId, customerId, staffId }) => ({
          referenceId,
          serviceType: "CUSTOM_HOLIDAY",
          stage: "REQUESTS",
          priorityLevel: "HIGH",
          source: "WEBSITE_CUSTOM_PLANNER",
          customerId,
          assignedUserId: staffId,
          title: customTitle,
          destination: data.destinations,
          travelStartDate: fallbackStartDate,
          travelEndDate: fallbackEndDate,
          passengerCount: customPax || 2,
          description,
          customHolidayDetail: {
            create: {
              departureDate: fallbackStartDate,
              returnDate: fallbackEndDate,
              destinations: data.destinations,
              adultsCount: data.adultsCount,
              childrenCount: data.childrenCount,
              childAges: data.childAges || [],
              infantsCount: data.infantsCount,
              mealPlan: data.mealPlan,
              hotelCategory: data.hotelCategory,
              transferPreference: data.transferPreference,
              budgetAmount: data.budgetAmount ?? null,
              budgetBasis: data.budgetBasis || (data.budgetAmount ? "TOTAL" : "FLEXIBLE"),
              budgetCurrency: data.budgetCurrency || "INR",
              flexibleDates: Boolean(data.flexibleDates),
              preferredMonth: data.preferredMonth || null,
              activities: data.activities || [],
              specialRequirements: data.specialRequirements || null,
              visaAssistanceRequired: Boolean(data.needVisa),
              flightAssistanceRequired: Boolean(data.needFlights),
              travelInsuranceRequired: Boolean(data.needInsurance),
            },
          },
          activities: staffId
            ? {
                create: {
                  userId: staffId,
                  activityType: "INTERNAL_NOTE",
                  summary: "Custom Holiday Itinerary Request Received",
                  details: `Destination: ${data.destinations}. Dates: ${data.departureDate} to ${data.returnDate}. Pax: ${data.adultsCount}A/${data.childrenCount}C/${data.infantsCount}I. Plan: ${data.mealPlan}, ${data.hotelCategory}.`,
                },
              }
            : undefined,
        }),
      });
    } catch (dbError) {
      logDbFailure("CUSTOM_HOLIDAY", startedAt, dbError);
      return {
        success: false,
        error: "Unable to save your custom holiday enquiry right now. Please try again or call our desk directly.",
      };
    }

    const referenceId = result.lead.referenceId;
    if (result.deduplicated) {
      return {
        success: true,
        referenceId,
        message: `Your custom journey inquiry has already been received! Reference: ${referenceId}.`,
      };
    }

    await syncInboxSafely(result.lead, result.customer, description, "CUSTOM_HOLIDAY");
    await syncGoogleSheetsBounded(
      {
        referenceId,
        customerName: data.fullName,
        phoneNumber: phoneValidation.normalized,
        email: data.email || null,
        serviceCategory: "CUSTOM_HOLIDAY",
        destinationOrPackage: data.destinations,
        travelDate: `${data.departureDate} to ${data.returnDate}`,
        stage: "NEW",
        priority: "HIGH",
        assignedEmployee: "Unassigned",
        notes: `Pax: ${customPax} | Plan: ${data.mealPlan}`,
      },
      "CUSTOM_HOLIDAY"
    );

    if (data.email) {
      await dispatchEnquiryEmailSafely(
        {
          to: data.email,
          customerName: data.fullName,
          referenceId,
          serviceType: "CUSTOM_HOLIDAY",
          details: {
            packageName: customTitle,
            hotelTier: data.hotelCategory.replace("_", " "),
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
    logDbFailure("CUSTOM_HOLIDAY", startedAt, error);
    return { success: false, error: "Failed to submit custom holiday enquiry." };
  }
}

// ----------------------------------------------------
// 5. TRAVEL INSURANCE ENQUIRY
// ----------------------------------------------------
export async function handleTravelInsuranceEnquiry(
  formData: unknown,
  options?: InternalEnquiryOptions
): Promise<EnquirySubmissionResult> {
  const startedAt = Date.now();
  try {
    const parsed = TravelInsuranceEnquirySchema.safeParse(formData);
    if (!parsed.success) {
      return { success: false, error: parsed.error.errors[0]?.message || "Validation failed" };
    }

    const data = parsed.data;
    const phoneValidation = validatePhoneNumber(data.phoneCountryCode, data.phoneNumber);
    if (!phoneValidation.isValid || !phoneValidation.normalized) {
      return { success: false, error: phoneValidation.error || "Invalid phone number." };
    }

    const rl = await enforceIpAndPhoneRateLimits("TRAVEL_INSURANCE", phoneValidation.normalized, options);
    if (!rl.allowed) return { success: false, error: rl.error };

    const insTitle = `${data.destinationCountry} Travel Insurance`;
    const description = `Travel Insurance: ${data.destinationCountry} | Departure: ${data.travelDate}`;

    let result;
    try {
      result = await persistCustomerAndLeadAtomic({
        prefix: "INS",
        customerInput: {
          fullName: data.fullName,
          email: data.email || null,
          phoneCountryCode: data.phoneCountryCode,
          phoneNumber: data.phoneNumber,
          normalizedPhone: phoneValidation.normalized,
          whatsappConsent: Boolean((data as any).whatsappConsent),
        },
        dedupCheck: {
          serviceType: "TRAVEL_INSURANCE",
          title: insTitle,
          description,
        },
        idempotencyKey: extractIdempotencyKey(formData),
        buildLeadData: ({ referenceId, customerId, staffId }) => ({
          referenceId,
          serviceType: "TRAVEL_INSURANCE",
          stage: "REQUESTS",
          priorityLevel: "MEDIUM",
          source: "WEBSITE_TRAVEL_INSURANCE",
          customerId,
          assignedUserId: staffId,
          title: insTitle,
          destination: data.destinationCountry,
          travelStartDate: new Date(data.travelDate),
          passengerCount: 1,
          description,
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
          activities: staffId
            ? {
                create: {
                  userId: staffId,
                  activityType: "INTERNAL_NOTE",
                  summary: "Travel Insurance Consultation Request Received",
                  details: `Destination: ${data.destinationCountry}. Departure: ${data.travelDate}. Medical Disclosure: ${
                    data.hasPreExistingDisease
                      ? "Pre-existing condition declared with consent (Details restricted to authorized insurance desk)"
                      : "No pre-existing conditions reported"
                  }.`,
                },
              }
            : undefined,
        }),
      });
    } catch (dbError) {
      logDbFailure("TRAVEL_INSURANCE", startedAt, dbError);
      return {
        success: false,
        error: "Unable to save your travel insurance enquiry right now. Please try again or call our desk directly.",
      };
    }

    const referenceId = result.lead.referenceId;
    if (result.deduplicated) {
      return {
        success: true,
        referenceId,
        message: `Your travel insurance consultation request has already been received! Reference: ${referenceId}.`,
      };
    }

    await syncInboxSafely(result.lead, result.customer, description, "TRAVEL_INSURANCE");
    await syncGoogleSheetsBounded(
      {
        referenceId,
        customerName: data.fullName,
        phoneNumber: phoneValidation.normalized,
        email: data.email || null,
        serviceCategory: "TRAVEL_INSURANCE",
        destinationOrPackage: data.destinationCountry,
        travelDate: data.travelDate,
        stage: "NEW",
        priority: "MEDIUM",
        assignedEmployee: "Unassigned",
        notes: "Insurance consultation",
      },
      "TRAVEL_INSURANCE"
    );

    if (data.email) {
      await dispatchEnquiryEmailSafely(
        {
          to: data.email,
          customerName: data.fullName,
          referenceId,
          serviceType: "TRAVEL_INSURANCE",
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
    logDbFailure("TRAVEL_INSURANCE", startedAt, error);
    return { success: false, error: "Failed to submit travel insurance enquiry." };
  }
}

// ----------------------------------------------------
// 6. HOTEL ENQUIRY
// ----------------------------------------------------
const HotelEnquirySchema = z.object({
  fullName: z.string().trim().min(2, "Full name is required").max(100),
  email: z.string().trim().max(160).email("Valid email address is required").optional().or(z.literal("")),
  phoneCountryCode: z.string().trim().max(10).default("+91"),
  phoneNumber: z.string().trim().min(6, "Valid phone number is required").max(25),
  destination: z.string().trim().min(2, "Destination or hotel name is required").max(200),
  checkIn: z.string().trim().min(1, "Check-in date is required").max(40).refine((v) => !Number.isNaN(Date.parse(v)), "Invalid check-in date"),
  checkOut: z.string().trim().min(1, "Check-out date is required").max(40).refine((v) => !Number.isNaN(Date.parse(v)), "Invalid check-out date"),
  roomsCount: z.number().int().min(1).max(20).default(1),
  adultsCount: z.number().int().min(1).max(50).default(2),
  childrenCount: z.number().int().min(0).max(20).default(0),
  hotelTier: z.string().trim().max(60).optional().default("4-Star Deluxe"),
  mealPlan: z.string().trim().max(80).optional().default("CPAI (Breakfast Included)"),
  specialRequests: z.string().trim().max(1500).optional(),
});

export async function handleHotelEnquiry(
  formData: unknown,
  options?: InternalEnquiryOptions
): Promise<EnquirySubmissionResult> {
  const startedAt = Date.now();
  try {
    const parsed = HotelEnquirySchema.safeParse(formData);
    if (!parsed.success) {
      return { success: false, error: parsed.error.errors[0]?.message || "Invalid hotel enquiry details." };
    }

    const data = parsed.data;
    const phoneValidation = validatePhoneNumber(data.phoneCountryCode, data.phoneNumber);
    if (!phoneValidation.isValid || !phoneValidation.normalized) {
      return { success: false, error: phoneValidation.error || "Invalid phone number." };
    }

    const rl = await enforceIpAndPhoneRateLimits("HOTEL", phoneValidation.normalized, options);
    if (!rl.allowed) return { success: false, error: rl.error };

    const hotelTitle = `Hotel Stay: ${data.destination}`;
    const paxCount = Math.max(1, data.adultsCount + data.childrenCount);
    const description = `Hotel Stay: ${data.destination} | ${data.roomsCount} Room(s) | ${data.hotelTier} | ${data.mealPlan}${data.specialRequests ? ` | Remarks: ${data.specialRequests}` : ""}`;

    let result;
    try {
      result = await persistCustomerAndLeadAtomic({
        prefix: "HTL",
        customerInput: {
          fullName: data.fullName,
          email: data.email || null,
          phoneCountryCode: data.phoneCountryCode,
          phoneNumber: data.phoneNumber,
          normalizedPhone: phoneValidation.normalized,
          whatsappConsent: Boolean((data as any).whatsappConsent),
        },
        dedupCheck: {
          serviceType: "CUSTOM_HOLIDAY",
          title: hotelTitle,
          description,
        },
        idempotencyKey: extractIdempotencyKey(formData),
        preferredStaffEmail: "harshil@varniholidays.com",
        buildLeadData: ({ referenceId, customerId, staffId }) => ({
          referenceId,
          serviceType: "CUSTOM_HOLIDAY",
          stage: "NEW",
          priorityLevel: "HIGH",
          source: "WEBSITE_HOTEL_FORM",
          customerId,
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
        }),
      });
    } catch (dbError) {
      logDbFailure("HOTEL", startedAt, dbError);
      return {
        success: false,
        error: "Unable to save your hotel enquiry right now. Please try again or call our desk directly.",
      };
    }

    const referenceId = result.lead.referenceId;
    if (result.deduplicated) {
      return {
        success: true,
        referenceId,
        message: `Your hotel reservation enquiry (${referenceId}) has already been received!`,
      };
    }

    await syncInboxSafely(result.lead, result.customer, description, "HOTEL");
    await syncGoogleSheetsBounded(
      {
        referenceId,
        customerName: data.fullName,
        phoneNumber: phoneValidation.normalized,
        email: data.email || "",
        serviceCategory: "HOTEL",
        destinationOrPackage: data.destination,
        travelDate: data.checkIn,
        stage: "NEW",
        priority: "HIGH",
        submittedAt: result.lead.createdAt.toISOString(),
      },
      "HOTEL"
    );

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
            specialRequirements: (data as any).specialRequests || (data as any).specialRequirements || undefined,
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
// 7. CONTACT DESK ENQUIRY
// ----------------------------------------------------
const ContactEnquirySchema = z.object({
  fullName: z.string().trim().min(2, "Full name must be at least 2 characters").max(100),
  email: z.string().trim().min(1, "Email address is required").max(160).email("Valid email address is required"),
  phoneCountryCode: z.string().trim().max(10).default("+91"),
  phoneNumber: z.string().trim().min(6, "Valid phone number is required").max(25),
  serviceInterest: z.string().trim().min(2, "Service interest is required").max(150).default("General Travel Consultation"),
  message: z.string().trim().max(2000).optional().default(""),
  whatsappConsent: z.boolean().optional().default(false),
});

export async function handleContactEnquiry(
  formData: unknown,
  options?: InternalEnquiryOptions
): Promise<EnquirySubmissionResult> {
  const startedAt = Date.now();
  try {
    const parsed = ContactEnquirySchema.safeParse(formData);
    if (!parsed.success) {
      return { success: false, error: parsed.error.errors[0]?.message || "Invalid contact enquiry details." };
    }

    const data = parsed.data;
    const phoneValidation = validatePhoneNumber(data.phoneCountryCode, data.phoneNumber);
    if (!phoneValidation.isValid || !phoneValidation.normalized) {
      return { success: false, error: phoneValidation.error || "Invalid phone number." };
    }

    const rl = await enforceIpAndPhoneRateLimits("CONTACT", phoneValidation.normalized, options);
    if (!rl.allowed) return { success: false, error: rl.error };

    const contactTitle = `Contact Desk: ${data.serviceInterest}`;
    const description = `Contact Desk Enquiry: ${data.serviceInterest}${data.message ? ` | Message: ${data.message}` : ""}`;

    let result;
    try {
      result = await persistCustomerAndLeadAtomic({
        prefix: "CON",
        customerInput: {
          fullName: data.fullName,
          email: data.email || null,
          phoneCountryCode: data.phoneCountryCode,
          phoneNumber: data.phoneNumber,
          normalizedPhone: phoneValidation.normalized,
          whatsappConsent: Boolean((data as any).whatsappConsent),
        },
        dedupCheck: {
          serviceType: "CUSTOM_HOLIDAY",
          title: contactTitle,
          description,
        },
        idempotencyKey: extractIdempotencyKey(formData),
        preferredStaffEmail: "harshil@varniholidays.com",
        buildLeadData: ({ referenceId, customerId, staffId }) => ({
          referenceId,
          serviceType: "CUSTOM_HOLIDAY",
          stage: "REQUESTS",
          priorityLevel: "MEDIUM",
          source: "WEBSITE_CONTACT_FORM",
          customerId,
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
        }),
      });
    } catch (dbError) {
      logDbFailure("CONTACT", startedAt, dbError);
      return {
        success: false,
        error: "Unable to save your message right now. Please try again or call our desk directly.",
      };
    }

    const referenceId = result.lead.referenceId;
    if (result.deduplicated) {
      return {
        success: true,
        referenceId,
        message: `Your contact request (${referenceId}) has already been received!`,
      };
    }

    await syncInboxSafely(result.lead, result.customer, description, "CONTACT");
    await syncGoogleSheetsBounded(
      {
        referenceId,
        customerName: data.fullName,
        phoneNumber: phoneValidation.normalized,
        email: data.email || "",
        serviceCategory: "CONTACT",
        destinationOrPackage: data.serviceInterest,
        travelDate: "Consultation",
        stage: "NEW",
        priority: "MEDIUM",
        submittedAt: result.lead.createdAt.toISOString(),
      },
      "CONTACT"
    );

    if (data.email) {
      await dispatchEnquiryEmailSafely(
        {
          to: data.email,
          customerName: data.fullName,
          referenceId,
          serviceType: "CONTACT",
          details: {
            subject: data.serviceInterest,
            message: data.message || "General consultation request",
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
