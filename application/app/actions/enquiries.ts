"use server";

import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { checkRateLimit } from "@/lib/auth/rate-limit";
import { crmRepo } from "@/lib/crm/store";
import { validatePhoneNumber } from "@/lib/validation/phone";
import {
  FlightEnquirySchema,
  PackageEnquirySchema,
  VisaEnquirySchema,
  CustomHolidayEnquirySchema,
  TravelInsuranceEnquirySchema,
} from "@/lib/validation/schemas";
import { calculateKeralaPrice } from "@/lib/pricing/kerala";
import { findPackageBySlug } from "@/lib/quotations/catalogue";
import { sendEnquiryConfirmationEmail } from "@/lib/integrations/email-service";
import { runSyncQueueInternal as processSyncQueueAction } from "@/lib/integrations/google-sheets-queue";
import { googleSheetsSync } from "@/lib/integrations/google-sheets";
import { createOrUpdateInboxConversationForLead } from "@/lib/crm/unified-crm-service";

function generateReference(prefix: "FLT" | "PKG" | "VIS" | "HOL" | "INS" | "HTL"): string {
  const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  const randomSuffix = Math.floor(1000 + Math.random() * 9000);
  return `${prefix}-${dateStr}-${randomSuffix}`;
}

async function resolveSystemStaffId(preferredEmail?: string): Promise<string | null> {
  if (preferredEmail) {
    const preferred = await prisma.user.findFirst({
      where: { isDeleted: false, status: "ACTIVE", email: preferredEmail },
      select: { id: true },
    });
    if (preferred) return preferred.id;
  }
  const fallback = await prisma.user.findFirst({
    where: { isDeleted: false, status: "ACTIVE" },
    orderBy: { createdAt: "asc" },
    select: { id: true },
  });
  return fallback?.id || null;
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
export async function submitFlightEnquiry(formData: unknown): Promise<EnquirySubmissionResult> {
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

    const rl = await checkRateLimit(`pkg-enquiry:${phoneValidation.normalized}`, 10, 300);
    if (!rl.allowed) {
      return {
        success: false,
        error: `Too many enquiry attempts. Please wait ${rl.retryAfterSeconds} seconds and try again.`,
      };
    }

    const referenceId = generateReference("FLT");

    let dbCustomer: any = null;
    let dbCreatedLead: any = null;

    // Optional Prisma sync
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

      dbCreatedLead = await prisma.lead.create({
        data: {
          referenceId,
          serviceType: "FLIGHT",
          stage: "REQUESTS",
          priorityLevel: "MEDIUM",
          source: "WEBSITE_FLIGHT_FORM",
          customerId: dbCustomer.id,
          title: `${routeSummary} (${data.tripType})`,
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
          activities: (await resolveSystemStaffId("priya@varniholidays.com"))
            ? {
                create: {
                  userId: (await resolveSystemStaffId("priya@varniholidays.com"))!,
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
      console.warn("Prisma storage skipped (offline dev fallback):", dbError);
    }

    // Direct CRM Store Synchronization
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

    // Automated instant customer acknowledgement email via Resend
    if (data.email) {
      try {
        await sendEnquiryConfirmationEmail({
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
        });
      } catch (emailErr) {
        console.warn('[Enquiry Confirmation Email Warning]:', emailErr);
      }
    }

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
export async function submitPackageEnquiry(formData: unknown): Promise<EnquirySubmissionResult> {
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

    const rl = await checkRateLimit(`pkg-enquiry:${phoneValidation.normalized}`, 10, 300);
    if (!rl.allowed) {
      return {
        success: false,
        error: `Too many enquiry attempts. Please wait ${rl.retryAfterSeconds} seconds and try again.`,
      };
    }

    const referenceId = generateReference("PKG");

    const isKeralaPackage =
      data.packageSlug === "kerala-6n7d-winter" || data.packageSlug === "kerala-5n6d-winter";

    const duration = data.duration === "5N6D" ? "5N6D" : "6N7D";
    const durationLabel = duration === "5N6D" ? "5 Nights / 6 Days" : "6 Nights / 7 Days";
    let packageName =
      data.packageTitle ||
      (isKeralaPackage
        ? `Kerala ${durationLabel} Winter CPAI`
        : data.packageSlug.replace(/-/g, " ").replace(/\b\w/g, (c: string) => c.toUpperCase()));
    let resolvedDurationLabel = isKeralaPackage ? durationLabel : data.duration || durationLabel;
    const keralaTier = (
      ["STANDARD", "DELUXE", "SUPER_DELUXE", "PREMIUM", "LUXURY"].includes(data.hotelTier)
        ? data.hotelTier
        : "DELUXE"
    ) as "STANDARD" | "DELUXE" | "SUPER_DELUXE" | "PREMIUM" | "LUXURY";

    // Authoritative server-side price calculation (Kerala matrix for Kerala, or DB Variant for universal packages)
    let pricingResult: any = isKeralaPackage
      ? calculateKeralaPrice({
          duration,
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
        })
      : {
          pricingStatus: "CUSTOM_QUOTATION_REQUIRED",
          roomCount: data.roomsCount || 1,
          matchedVehicleType: "As per package configuration",
          unitPricePerAdult: null,
          totalEstimate: null,
          rateBasis: "CUSTOM_QUOTE",
        };

    let dbCustomer: any = null;
    let dbCreatedLead: any = null;
    let resolvedVariantId: string | null = null;
    let resolvedVariantName: string | null = data.variantName || null;
    let resolvedDepartureId: string | null = null;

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
        include: {
          variants: { where: { isActive: true }, orderBy: { sortOrder: "asc" } },
          departures: { where: { isActive: true } },
        },
      });

      if (!pkg) {
        const catPkg = findPackageBySlug(data.packageSlug);
        const rawForm = formData as any;
        const resolvedTitle =
          catPkg?.title ||
          rawForm?.packageTitle ||
          rawForm?.packageName ||
          (data.packageSlug.includes("kerala")
            ? `Kerala ${durationLabel} Winter CPAI`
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
          include: {
            variants: true,
            departures: true,
          },
        });
      }

      if (pkg) {
        packageName = pkg.title;
        resolvedDurationLabel = `${pkg.durationNights} Nights / ${pkg.durationDays} Days`;
      }

      if (!isKeralaPackage && pkg) {
        const matchedVariant =
          pkg.variants.find((v) => data.variantId && v.id === data.variantId) ||
          pkg.variants.find(
            (v) =>
              data.variantName &&
              v.name.toLowerCase() === data.variantName.toLowerCase()
          ) ||
          pkg.variants.find((v) => v.isDefault) ||
          pkg.variants[0] ||
          null;

        const matchedDeparture = data.departureId
          ? pkg.departures.find((d) => d.id === data.departureId) || null
          : null;

        if (matchedDeparture) {
          resolvedDepartureId = matchedDeparture.id;
        }

        if (matchedVariant) {
          resolvedVariantId = matchedVariant.id;
          resolvedVariantName = matchedVariant.name;

          if (!pkg.isEnquiryOnly && matchedVariant.pricingMode !== "ENQUIRY_ONLY" && matchedVariant.pricingMode !== "CUSTOM_QUOTE") {
            const baseUnit =
              matchedDeparture?.priceOverride != null
                ? Number(matchedDeparture.priceOverride)
                : matchedVariant.adultPrice != null
                ? Number(matchedVariant.adultPrice)
                : matchedVariant.twinSharingPrice != null
                ? Number(matchedVariant.twinSharingPrice)
                : matchedVariant.startingPrice != null
                ? Number(matchedVariant.startingPrice)
                : matchedVariant.groupPrice != null
                ? Number(matchedVariant.groupPrice)
                : null;

            if (baseUnit && baseUnit > 0) {
              const childUnit =
                matchedVariant.childPrice != null ? Number(matchedVariant.childPrice) : Math.round(baseUnit * 0.7);
              const infantUnit =
                matchedVariant.infantPrice != null ? Number(matchedVariant.infantPrice) : 0;
              const isGroup = matchedVariant.pricingMode === "GROUP";
              const totalChildCount = (data.childrenWithBedCount || 0) + (data.childrenNoBedCount || 0);
              const computedTotal = isGroup
                ? baseUnit
                : baseUnit * data.adultsCount + childUnit * totalChildCount + infantUnit * (data.infantsCount || 0);

              pricingResult = {
                pricingStatus: "EXACT_MATCH",
                roomCount: data.roomsCount || 1,
                matchedVehicleType: matchedVariant.transportType || "As per variant",
                unitPricePerAdult: baseUnit,
                totalEstimate: computedTotal,
                rateBasis: matchedVariant.pricingMode,
              };
            }
          }
        }
      }

      const pkgPax = data.adultsCount + (data.childrenWithBedCount || 0) + (data.childrenNoBedCount || 0) + (data.infantsCount || 0);
      const variantLabel = resolvedVariantName || data.hotelTier;
      const combinedRemarks = [data.specialRequests, data.additionalMessage]
        .filter((s) => s && s.trim().length > 0)
        .join(" | ");
      const preferredTravelDateObj = data.preferredTravelDate ? new Date(data.preferredTravelDate) : null;
      const preferredEndDateObj = data.preferredEndDate ? new Date(data.preferredEndDate) : null;
      const systemStaffId = await resolveSystemStaffId("harshil@varniholidays.com");

      // Prevent accidental duplicate submissions within 2 minutes for same customer + package + date
      const recentCutoff = new Date(Date.now() - 2 * 60 * 1000);
      const duplicateLead = await prisma.lead.findFirst({
        where: {
          customerId: dbCustomer.id,
          serviceType: "PACKAGE",
          isDeleted: false,
          createdAt: { gte: recentCutoff },
          packageDetail: {
            is: {
              packageId: pkg.id,
              ...(resolvedVariantId ? { variantId: resolvedVariantId } : {}),
            },
          },
        },
        select: { id: true, referenceId: true },
      });

      if (duplicateLead) {
        return {
          success: true,
          referenceId: duplicateLead.referenceId,
          message: `Your enquiry (${duplicateLead.referenceId}) was already received and is being processed by our team.`,
        };
      }

      dbCreatedLead = await prisma.lead.create({
        data: {
          referenceId,
          serviceType: "PACKAGE",
          stage: "REQUESTS",
          priorityLevel: "HIGH",
          source: "WEBSITE_PACKAGE_PAGE",
          customerId: dbCustomer.id,
          assignedUserId: systemStaffId || null,
          title: pkg.title,
          destination: pkg.destination || pkg.title,
          travelStartDate: preferredTravelDateObj,
          travelEndDate: preferredEndDateObj,
          passengerCount: pkgPax,
          description: `Package: ${pkg.title} (${variantLabel})${data.departureLabel ? ` | Departure: ${data.departureLabel}` : ""}${combinedRemarks ? ` | Remarks: ${combinedRemarks}` : ""}`,
          packageDetail: {
            create: {
              packageId: pkg.id,
              variantId: resolvedVariantId,
              variantName: resolvedVariantName,
              departureId: resolvedDepartureId,
              pricingStatus: pricingResult.pricingStatus,
              preferredTravelDate: preferredTravelDateObj,
              preferredEndDate: preferredEndDateObj,
              preferredHotelCategory: data.preferredHotelCategory || resolvedVariantName || null,
              adultsCount: data.adultsCount,
              childrenWithBedCount: data.childrenWithBedCount,
              childrenNoBedCount: data.childrenNoBedCount,
              infantsCount: data.infantsCount,
              childAges: data.childAges || [],
              roomsCount: pricingResult.roomCount,
              vehicleType: data.preferredTransport || pricingResult.matchedVehicleType,
              quotedUnitPriceInr: pricingResult.unitPricePerAdult,
              quotedTotalPriceInr: pricingResult.totalEstimate,
              currency: pkg.currency || "INR",
              rateBasis: pricingResult.rateBasis,
              priceSnapshotJson: JSON.parse(JSON.stringify(pricingResult)),
              specialRequests: combinedRemarks || null,
            },
          },
          activities: systemStaffId
            ? {
                create: {
                  userId: systemStaffId,
                  activityType: "INTERNAL_NOTE",
                  summary: "Package Enquiry submitted",
                  details: `Package: ${pkg.title} (${variantLabel}). Estimate: ₹${pricingResult.totalEstimate ? pricingResult.totalEstimate.toLocaleString("en-IN") : "Custom Quote Required"}.`,
                },
              }
            : undefined,
        },
      });

      // Idempotent CRM Follow-up automation: create initial sales follow-up (+2h)
      if (dbCreatedLead && systemStaffId) {
        const existingFollowUp = await prisma.followUp.findFirst({
          where: { leadId: dbCreatedLead.id, status: "PENDING" },
          select: { id: true },
        });
        if (!existingFollowUp) {
          await prisma.followUp
            .create({
              data: {
                leadId: dbCreatedLead.id,
                customerId: dbCustomer.id,
                userId: systemStaffId,
                title: `Initial call: ${pkg.title} (${variantLabel})`,
                notes: `Auto-scheduled on website package enquiry ${referenceId}.`,
                dueDate: new Date(Date.now() + 2 * 60 * 60 * 1000),
                priority: "HIGH",
                status: "PENDING",
              },
            })
            .catch(() => {});
        }
      }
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

    // Direct CRM Store Synchronization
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
          duration: resolvedDurationLabel,
          hotelTier: keralaTier,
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

    // Automated instant customer acknowledgement email via Resend
    if (data.email) {
      try {
        await sendEnquiryConfirmationEmail({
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
        });
      } catch (emailErr) {
        console.warn('[Enquiry Confirmation Email Warning]:', emailErr);
      }
    }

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
export async function submitVisaEnquiry(formData: unknown): Promise<EnquirySubmissionResult> {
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

    const rl = await checkRateLimit(`pkg-enquiry:${phoneValidation.normalized}`, 10, 300);
    if (!rl.allowed) {
      return {
        success: false,
        error: `Too many enquiry attempts. Please wait ${rl.retryAfterSeconds} seconds and try again.`,
      };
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

      dbCreatedLead = await prisma.lead.create({
        data: {
          referenceId,
          serviceType: "VISA",
          stage: "REQUESTS",
          priorityLevel: "MEDIUM",
          source: "WEBSITE_VISA_PAGE",
          customerId: dbCustomer.id,
          title: `${effectiveCountry} Visa (${data.visaCategory})`,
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
          activities: (await resolveSystemStaffId("ananya@varniholidays.com"))
            ? {
                create: {
                  userId: (await resolveSystemStaffId("ananya@varniholidays.com"))!,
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
      console.warn("Prisma storage skipped (offline dev fallback):", dbError);
    }

    // Direct CRM Store Synchronization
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

    // Automated instant customer acknowledgement email via Resend
    if (data.email) {
      try {
        await sendEnquiryConfirmationEmail({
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
        });
      } catch (emailErr) {
        console.warn('[Enquiry Confirmation Email Warning]:', emailErr);
      }
    }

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
export async function submitCustomHolidayEnquiryAction(formData: unknown): Promise<EnquirySubmissionResult> {
  try {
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
          title: `Custom Tour: ${data.destinations}`,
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

    // 3. Automated acknowledgement email via Resend
    if (data.email) {
      try {
        await sendEnquiryConfirmationEmail({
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
        });
      } catch (emailErr) {
        console.warn('[Enquiry Confirmation Email Warning]:', emailErr);
      }
    }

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
export async function submitTravelInsuranceEnquiryAction(formData: unknown): Promise<EnquirySubmissionResult> {
  try {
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
          title: `${data.destinationCountry} Travel Insurance`,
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
      console.warn("Prisma storage skipped (offline dev fallback):", dbError);
    }

    // Direct CRM Store Synchronization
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

    // Automated customer acknowledgement email via Resend
    // PRIVACY SAFEGUARD: Never include DOB, PED response, or PED details in confirmation emails!
    if (data.email) {
      try {
        await sendEnquiryConfirmationEmail({
          to: data.email,
          customerName: data.fullName,
          referenceId,
          serviceType: 'TRAVEL_INSURANCE',
          details: {
            destinationCountry: data.destinationCountry,
            travelDates: data.travelDate,
          },
        });
      } catch (emailErr) {
        console.warn('[Enquiry Confirmation Email Warning]:', emailErr);
      }
    }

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

export async function submitHotelEnquiry(formData: unknown): Promise<EnquirySubmissionResult> {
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

    const rl = await checkRateLimit(`pkg-enquiry:${phoneValidation.normalized}`, 10, 300);
    if (!rl.allowed) {
      return {
        success: false,
        error: `Too many enquiry attempts. Please wait ${rl.retryAfterSeconds} seconds and try again.`,
      };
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
        title: `Hotel Stay: ${data.destination}`,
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
      try {
        await sendEnquiryConfirmationEmail({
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
        });
      } catch {}
    }

    return {
      success: true,
      referenceId,
      message: `Your hotel reservation enquiry (${referenceId}) has been received!`,
    };
  } catch (error: any) {
    console.error("submitHotelEnquiry error:", error);
    return { success: false, error: error.message || "Failed to save hotel enquiry." };
  }
}
