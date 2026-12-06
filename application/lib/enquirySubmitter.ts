import {
  submitFlightEnquiry,
  submitPackageEnquiry,
  submitVisaEnquiry,
  submitTravelInsuranceEnquiryAction,
  submitContactEnquiry,
  type EnquirySubmissionResult,
} from "@/app/actions/enquiries";

function createAttemptKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `idem-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

async function submitWithFallback(
  actionFn: (payload: unknown) => Promise<EnquirySubmissionResult>,
  type: "PACKAGE" | "FLIGHT" | "VISA" | "TRAVEL_INSURANCE" | "CONTACT",
  payload: Record<string, unknown>
): Promise<EnquirySubmissionResult> {
  const idempotencyKey =
    typeof payload?.idempotencyKey === "string" && payload.idempotencyKey.length >= 8
      ? payload.idempotencyKey
      : createAttemptKey();
  const enrichedPayload = { ...payload, idempotencyKey };

  try {
    return await actionFn(enrichedPayload);
  } catch (actionErr) {
    console.warn("Server action failed, falling back to /api/enquiries:", actionErr);
    try {
      const apiRes = await fetch("/api/enquiries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...enrichedPayload, type }),
      });
      const data = await apiRes.json();
      if (apiRes.ok) return data;
      return { success: false, error: data.error || "Submission failed" };
    } catch (fetchErr: any) {
      return { success: false, error: fetchErr.message || "Network error. Please try again." };
    }
  }
}

export async function safeSubmitContactEnquiry(payload: Record<string, unknown>): Promise<EnquirySubmissionResult> {
  return submitWithFallback(submitContactEnquiry, "CONTACT", payload);
}

export async function safeSubmitPackageEnquiry(payload: Record<string, unknown>): Promise<EnquirySubmissionResult> {
  return submitWithFallback(submitPackageEnquiry, "PACKAGE", payload);
}

export async function safeSubmitFlightEnquiry(payload: Record<string, unknown>): Promise<EnquirySubmissionResult> {
  return submitWithFallback(submitFlightEnquiry, "FLIGHT", payload);
}

export async function safeSubmitVisaEnquiry(payload: Record<string, unknown>): Promise<EnquirySubmissionResult> {
  return submitWithFallback(submitVisaEnquiry, "VISA", payload);
}

export async function safeSubmitTravelInsuranceEnquiry(payload: Record<string, unknown>): Promise<EnquirySubmissionResult> {
  return submitWithFallback(submitTravelInsuranceEnquiryAction, "TRAVEL_INSURANCE", payload);
}
