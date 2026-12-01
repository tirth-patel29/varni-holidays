import { NextRequest, NextResponse } from "next/server";
import {
  submitFlightEnquiry,
  submitPackageEnquiry,
  submitVisaEnquiry,
  submitTravelInsuranceEnquiryAction,
  submitCustomHolidayEnquiryAction,
  submitHotelEnquiry,
} from "@/app/actions/enquiries";
import { checkRateLimit } from "@/lib/auth/rate-limit";

export async function POST(req: NextRequest) {
  try {
    const ip =
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      req.headers.get("x-real-ip") ||
      "unknown";
    const rl = await checkRateLimit(`api:enquiries:${ip}`, 15, 60);
    if (!rl.allowed) {
      return NextResponse.json(
        { success: false, error: "Too many requests. Please try again shortly." },
        { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } }
      );
    }

    const body = await req.json();
    const type = body.type || body.serviceType || "PACKAGE";

    let result;
    if (type === "FLIGHT") {
      result = await submitFlightEnquiry(body);
    } else if (type === "HOTEL") {
      result = await submitHotelEnquiry(body);
    } else if (type === "CUSTOM_HOLIDAY") {
      result = await submitCustomHolidayEnquiryAction(body);
    } else if (type === "VISA") {
      result = await submitVisaEnquiry(body);
    } else if (type === "TRAVEL_INSURANCE") {
      result = await submitTravelInsuranceEnquiryAction(body);
    } else {
      result = await submitPackageEnquiry(body);
    }

    if (result.success) {
      return NextResponse.json(result, { status: 200 });
    } else {
      return NextResponse.json(result, { status: 400 });
    }
  } catch (err: any) {
    console.error("API enquiry submission error:", err);
    return NextResponse.json(
      { success: false, error: err.message || "Failed to process enquiry" },
      { status: 500 }
    );
  }
}

