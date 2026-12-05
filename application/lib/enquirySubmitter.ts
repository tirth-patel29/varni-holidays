import {
  submitFlightEnquiry,
  submitPackageEnquiry,
  submitVisaEnquiry,
  submitTravelInsuranceEnquiryAction,
  submitContactEnquiry,
  EnquirySubmissionResult,
} from "@/app/actions/enquiries";

export async function safeSubmitContactEnquiry(payload: any): Promise<EnquirySubmissionResult> {
  try {
    return await submitContactEnquiry(payload);
  } catch (actionErr) {
    console.warn("Contact server action failed, falling back to /api/enquiries:", actionErr);
    try {
      const apiRes = await fetch("/api/enquiries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...payload, type: "CONTACT" }),
      });
      const data = await apiRes.json();
      if (apiRes.ok) return data;
      return { success: false, error: data.error || "Submission failed" };
    } catch (fetchErr: any) {
      return { success: false, error: fetchErr.message || "Network error. Please try again." };
    }
  }
}

export async function safeSubmitPackageEnquiry(payload: any): Promise<EnquirySubmissionResult> {
  try {
    return await submitPackageEnquiry(payload);
  } catch (actionErr) {
    console.warn("Server action failed, falling back to /api/enquiries:", actionErr);
    try {
      const apiRes = await fetch("/api/enquiries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...payload, type: "PACKAGE" }),
      });
      const data = await apiRes.json();
      if (apiRes.ok) return data;
      return { success: false, error: data.error || "Submission failed" };
    } catch (fetchErr: any) {
      return { success: false, error: fetchErr.message || "Network error. Please try again." };
    }
  }
}

export async function safeSubmitFlightEnquiry(payload: any): Promise<EnquirySubmissionResult> {
  try {
    return await submitFlightEnquiry(payload);
  } catch (actionErr) {
    console.warn("Server action failed, falling back to /api/enquiries:", actionErr);
    try {
      const apiRes = await fetch("/api/enquiries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...payload, type: "FLIGHT" }),
      });
      const data = await apiRes.json();
      if (apiRes.ok) return data;
      return { success: false, error: data.error || "Submission failed" };
    } catch (fetchErr: any) {
      return { success: false, error: fetchErr.message || "Network error. Please try again." };
    }
  }
}

export async function safeSubmitVisaEnquiry(payload: any): Promise<EnquirySubmissionResult> {
  try {
    return await submitVisaEnquiry(payload);
  } catch (actionErr) {
    console.warn("Server action failed, falling back to /api/enquiries:", actionErr);
    try {
      const apiRes = await fetch("/api/enquiries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...payload, type: "VISA" }),
      });
      const data = await apiRes.json();
      if (apiRes.ok) return data;
      return { success: false, error: data.error || "Submission failed" };
    } catch (fetchErr: any) {
      return { success: false, error: fetchErr.message || "Network error. Please try again." };
    }
  }
}

export async function safeSubmitTravelInsuranceEnquiry(payload: any): Promise<EnquirySubmissionResult> {
  try {
    return await submitTravelInsuranceEnquiryAction(payload);
  } catch (actionErr) {
    console.warn("Server action failed, falling back to /api/enquiries:", actionErr);
    try {
      const apiRes = await fetch("/api/enquiries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...payload, type: "TRAVEL_INSURANCE" }),
      });
      const data = await apiRes.json();
      if (apiRes.ok) return data;
      return { success: false, error: data.error || "Submission failed" };
    } catch (fetchErr: any) {
      return { success: false, error: fetchErr.message || "Network error. Please try again." };
    }
  }
}
