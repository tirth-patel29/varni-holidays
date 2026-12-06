import { NextRequest, NextResponse } from "next/server";
import {
  handleFlightEnquiry,
  handlePackageEnquiry,
  handleVisaEnquiry,
  handleTravelInsuranceEnquiry,
  handleCustomHolidayEnquiry,
  handleHotelEnquiry,
  handleContactEnquiry,
} from "@/lib/enquiries/handlers";
import { checkRateLimit } from "@/lib/auth/rate-limit";

export async function POST(req: NextRequest) {
  const startedAt = Date.now();
  try {
    const ip =
      req.headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim() ||
      req.headers.get("x-real-ip")?.trim() ||
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      "unknown";

    const rl = await checkRateLimit(`api:enquiries:${ip}`, 80, 60, { failClosed: true });
    if (!rl.allowed) {
      console.warn(`[EnquiryMonitor] RATE_LIMITED endpoint=/api/enquiries retryAfterSec=${rl.retryAfterSeconds}`);
      return NextResponse.json(
        { success: false, error: "Too many requests. Please try again shortly." },
        { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } }
      );
    }

    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json(
        { success: false, error: "Invalid JSON request body." },
        { status: 400 }
      );
    }

    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json(
        { success: false, error: "Request body must be a JSON object." },
        { status: 400 }
      );
    }

    const payload = body as Record<string, unknown>;
    const type = typeof payload.type === "string"
      ? payload.type
      : typeof payload.serviceType === "string"
      ? payload.serviceType
      : "PACKAGE";

    const opts = { skipIpRateLimit: true, clientIp: ip };

    let result;
    if (type === "FLIGHT") {
      result = await handleFlightEnquiry(payload, opts);
    } else if (type === "HOTEL") {
      result = await handleHotelEnquiry(payload, opts);
    } else if (type === "CUSTOM_HOLIDAY") {
      result = await handleCustomHolidayEnquiry(payload, opts);
    } else if (type === "VISA") {
      result = await handleVisaEnquiry(payload, opts);
    } else if (type === "TRAVEL_INSURANCE") {
      result = await handleTravelInsuranceEnquiry(payload, opts);
    } else if (type === "CONTACT") {
      result = await handleContactEnquiry(payload, opts);
    } else {
      result = await handlePackageEnquiry(payload, opts);
    }

    if (result.success) {
      return NextResponse.json(result, { status: 200 });
    } else {
      return NextResponse.json(result, { status: 400 });
    }
  } catch (err: any) {
    console.error(`[EnquiryMonitor] API_ERROR endpoint=/api/enquiries durationMs=${Date.now() - startedAt} code=${err?.name || "Error"}`);
    return NextResponse.json(
      { success: false, error: "Unable to process enquiry right now. Please try again shortly." },
      { status: 500 }
    );
  }
}
