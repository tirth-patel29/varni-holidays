"use server";

import {
  handleFlightEnquiry,
  handlePackageEnquiry,
  handleVisaEnquiry,
  handleCustomHolidayEnquiry,
  handleTravelInsuranceEnquiry,
  handleHotelEnquiry,
  handleContactEnquiry,
  type EnquirySubmissionResult,
} from "@/lib/enquiries/handlers";

export type { EnquirySubmissionResult };

export async function submitFlightEnquiry(formData: unknown): Promise<EnquirySubmissionResult> {
  return handleFlightEnquiry(formData);
}

export async function submitPackageEnquiry(formData: unknown): Promise<EnquirySubmissionResult> {
  return handlePackageEnquiry(formData);
}

export async function submitVisaEnquiry(formData: unknown): Promise<EnquirySubmissionResult> {
  return handleVisaEnquiry(formData);
}

export async function submitCustomHolidayEnquiryAction(formData: unknown): Promise<EnquirySubmissionResult> {
  return handleCustomHolidayEnquiry(formData);
}

export async function submitTravelInsuranceEnquiryAction(formData: unknown): Promise<EnquirySubmissionResult> {
  return handleTravelInsuranceEnquiry(formData);
}

export async function submitHotelEnquiry(formData: unknown): Promise<EnquirySubmissionResult> {
  return handleHotelEnquiry(formData);
}

export async function submitContactEnquiry(formData: unknown): Promise<EnquirySubmissionResult> {
  return handleContactEnquiry(formData);
}
