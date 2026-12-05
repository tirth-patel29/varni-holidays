import { NextRequest, NextResponse } from "next/server";
import {
  submitFlightEnquiry,
  submitPackageEnquiry,
  submitVisaEnquiry,
  submitTravelInsuranceEnquiryAction,
  submitCustomHolidayEnquiryAction,
  submitHotelEnquiry,
  submitContactEnquiry,
} from "@/app/actions/enquiries";
import { checkRateLimit } from "@/lib/auth/rate-limit";

export async function POST(req: NextRequest) {
  const startedAt = Date.now();
  try {
    const ip =
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      req.headers.get("x-real-ip") ||
      "unknown";
    const rl = await checkRateLimit(`api:enquiries:${ip}`, 15, 60);
    if (!rl.allowed) {
      console.warn(`[EnquiryMonitor] RATE_LIMITED endpoint=/api/enquiries retryAfterSec=${rl.retryAfterSeconds}`);
      return NextResponse.json(
        { success: false, error: "Too many requests. Please try again shortly." },
        { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } }
      );
    }

    const body = await req.json();
    const type = body.type || body.serviceType || "PACKAGE";
    const opts = { skipRateLimit: true };

    let result;
    if (type === "FLIGHT") {
      result = await submitFlightEnquiry(body, opts);
    } else if (type === "HOTEL") {
      result = await submitHotelEnquiry(body, opts);
    } else if (type === "CUSTOM_HOLIDAY") {
      result = await submitCustomHolidayEnquiryAction(body, opts);
    } else if (type === "VISA") {
      result = await submitVisaEnquiry(body, opts);
    } else if (type === "TRAVEL_INSURANCE") {
      result = await submitTravelInsuranceEnquiryAction(body, opts);
    } else if (type === "CONTACT") {
      result = await submitContactEnquiry(body, opts);
    } else {
      result = await submitPackageEnquiry(body, opts);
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

