import { ServiceTypeCode, PipelineStageCode, PriorityLevelCode, UserRoleCode } from '../auth/types';

export interface CustomerRecord {
  id: string;
  fullName: string;
  email: string | null;
  phoneCountryCode: string;
  phoneNumber: string;
  normalizedPhone: string;
  normalizedEmail: string | null;
  city?: string;
  duplicateWarning: boolean;
  duplicateNotes?: string;
  mergedIntoCustomerId?: string | null;
  mergedAt?: string | null;
  mergedByUserId?: string | null;
  isDeleted: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface FlightEnquiryData {
  tripType: 'ONE_WAY' | 'ROUND_TRIP' | 'MULTI_CITY';
  originAirport: string;
  destinationAirport: string;
  departureDate: string;
  returnDate?: string | null;
  adultsCount: number;
  childrenCount: number;
  infantsCount: number;
  cabinClass: 'ECONOMY' | 'PREMIUM_ECONOMY' | 'BUSINESS' | 'FIRST';
  specialRequirements?: string;
  mealPreferenceCode?: string;
  mealPreferenceDescription?: string;
  wheelchairAssistanceCode?: string;
  wheelchairAssistanceDescription?: string;
  segments?: Array<{
    segmentOrder: number;
    originAirport: string;
    destinationAirport: string;
    departureDate: string;
  }>;
}

export interface PackageEnquiryData {
  packageSlug: string;
  packageName: string;
  duration?: string;
  hotelTier: 'STANDARD' | 'DELUXE' | 'SUPER_DELUXE' | 'PREMIUM' | 'LUXURY';
  configCode?: string;
  adultsCount: number;
  childrenWithBedCount: number;
  childrenNoBedCount: number;
  roomsCount: number;
  preferredTravelDate?: string | null;
  includeHouseboatUpgrade: boolean;
  includeMealPlan: boolean;
  includeAthirapillyTrip: boolean;
  includeKanyakumariTrip: boolean;
  pricingStatus: 'EXACT_MATCH' | 'CUSTOM_QUOTATION_REQUIRED' | 'PRICE_UNAVAILABLE';
  quotedUnitPriceInr: number | null;
  quotedTotalPriceInr: number | null;
  vehicleAssigned?: string | null;
  specialRequests?: string | null;
  notes?: string[];
}

export interface VisaEnquiryData {
  destinationCountry: string;
  otherCountryName?: string;
  visaCategory: 'TOURIST' | 'BUSINESS' | 'STUDENT' | 'WORK' | 'TRANSIT' | 'OTHER';
  visaType?: string;
  travelPurpose?: string;
  applicantNationality: string;
  residenceCountry: string;
  plannedTravelDate?: string | null;
  stayDurationDays?: number | null;
  applicantCount: number;
  specialCircumstances?: string;
}

export interface CustomHolidayData {
  departureDate: string;
  returnDate: string;
  destinations: string;
  adultsCount: number;
  childrenCount: number;
  infantsCount: number;
  mealPlan: 'CPAI' | 'MAP' | 'APAI' | 'EP';
  hotelCategory: 'THREE_STAR' | 'FOUR_STAR' | 'FIVE_STAR' | 'FLEXIBLE';
  transferType: 'SHARING' | 'PRIVATE' | 'RECOMMEND';
  specialRequirements?: string | null;
  needVisa?: boolean;
  needFlights?: boolean;
  needInsurance?: boolean;
  confirmedFlightDetails?: string | null;
  confirmedHotelDetails?: string | null;
  confirmedVisaDetails?: string | null;
  invoiceReference?: string | null;
  itineraryNotes?: string | null;
}

export interface TravelInsuranceData {
  departureDate: string;
  destinationCountry: string;
  dateOfBirth: string;
  hasPreExistingDisease: boolean;
  preExistingDiseaseDetails?: string | null;
  consentGiven: boolean;
}

export interface LeadRecord {
  id: string;
  referenceId: string; // "FLT-...", "PKG-...", "VIS-...", "HOL-...", "INS-..."
  serviceType: ServiceTypeCode;
  stage: PipelineStageCode;
  priorityLevel: PriorityLevelCode;
  source: string;
  customerId: string;
  assignedUserId: string | null;
  flightDetail?: FlightEnquiryData;
  packageDetail?: PackageEnquiryData;
  visaDetail?: VisaEnquiryData;
  customHolidayDetail?: CustomHolidayData;
  insuranceDetail?: TravelInsuranceData;
  closeReason?: string | null;
  closedAt?: string | null;
  title?: string | null;
  description?: string | null;
  origin?: string | null;
  destination?: string | null;
  travelStartDate?: string | null;
  travelEndDate?: string | null;
  passengerCount?: number | null;
  passengersCount?: number | null;
  isDeleted: boolean;
  createdAt: string;
  updatedAt: string;
}

export type ActivityType =
  | 'NOTE'
  | 'CALL'
  | 'EMAIL'
  | 'WHATSAPP_CLICK'
  | 'STAGE_CHANGE'
  | 'ASSIGNMENT'
  | 'QUOTATION_CREATED'
  | 'QUOTATION'
  | 'PAYMENT'
  | 'STATUS_CHANGE';

export interface LeadActivityRecord {
  id: string;
  leadId: string;
  userId: string;
  userName: string;
  type: ActivityType;
  title: string;
  description: string;
  metadata?: {
    callDurationSeconds?: number;
    callOutcome?: 'CONNECTED' | 'BUSY' | 'UNANSWERED' | 'CALLBACK_REQUESTED';
    emailSubject?: string;
    whatsappStatus?: 'CLICK_TO_CHAT_TRIGGERED'; // STRICT RULE: Never falsely 'DELIVERED'
    fromStage?: PipelineStageCode;
    toStage?: PipelineStageCode;
    previousAssignee?: string | null;
    newAssignee?: string | null;
    quotationNumber?: string;
    bookingReference?: string;
    totalAmountInr?: number;
    paymentReference?: string;
    balanceAmountInr?: number;
    amountInr?: number;
    status?: string;
    channel?: string;
    deliveryStatus?: string;
    templateKey?: string;
    [key: string]: any;
  };
  createdAt: string;
}

export interface FollowUpRecord {
  id: string;
  leadId: string;
  userId: string;
  userName: string;
  scheduledAt: string; // ISO date string
  note: string;
  status: 'PENDING' | 'COMPLETED' | 'CANCELLED';
  completedAt?: string | null;
  createdAt: string;
}

export interface QuotationSnapshotRecord {
  id: string;
  quotationId: string;
  version: number;
  revisionNumber: number;
  snapshotDataJson: string;
  totalAmountInr: number;
  pdfBase64?: string;
  sentToEmail: string;
  sentAt: string;
  sentByUserId?: string;
  sentByName?: string;
  createdAt: string;
}

export interface QuotationEmailLogRecord {
  id: string;
  quotationId: string;
  snapshotId?: string;
  recipientEmail: string;
  recipientName?: string;
  subject: string;
  messageBody?: string;
  status: 'SENT' | 'PROVIDER_ACCEPTED' | 'FAILED' | 'SIMULATED';
  providerMessageId?: string;
  errorMessage?: string;
  attachmentFilename?: string;
  sentByUserId?: string;
  sentByName?: string;
  sentAt: string;
}

export interface FlightQuotationSegment {
  id: string;
  segmentOrder: number;
  legType?: 'ONWARD' | 'RETURN' | 'LEG';
  legIndex?: number;
  airlineName: string;
  airlineCode?: string;
  operatingAirline?: string;
  flightNumber: string;
  origin: string; // Airport code & city, e.g. "AMD - Ahmedabad"
  originIata?: string;
  originCity?: string;
  originTerminal?: string;
  destination: string; // Airport code & city, e.g. "DXB - Dubai"
  destinationIata?: string;
  destinationCity?: string;
  destinationTerminal?: string;
  departureDate: string; // YYYY-MM-DD
  departureTime: string; // HH:mm
  arrivalDate: string; // YYYY-MM-DD
  arrivalTime: string; // HH:mm
  cabinClass: 'ECONOMY' | 'PREMIUM_ECONOMY' | 'BUSINESS' | 'FIRST' | string;
  checkInBaggage: string; // e.g. "30 Kg"
  cabinBaggage: string; // e.g. "7 Kg"
  duration?: string; // e.g. "3h 45m"
  stops: number; // 0 = Non-stop
  layoverAirport?: string;
  layoverDuration?: string;
  technicalStops?: string;
  transitInfo?: string; // e.g. "2h 15m layover at BOM"
  remarks?: string;
}

export interface FlightQuotationPricing {
  pricingBasis?: 'PER_PASSENGER' | 'TOTAL_GROUP';
  baseFarePerPax: number;
  adultFarePerPax?: number;
  childFarePerPax?: number;
  infantFarePerPax?: number;
  adultFareTotal?: number;
  childFareTotal?: number;
  infantFareTotal?: number;
  passengerFareSubtotalInr?: number;
  adultsCount: number;
  childrenCount: number;
  infantsCount: number;
  taxesAndFees: number;
  additionalCharges: number;
  discountType: 'FIXED' | 'PERCENTAGE';
  discountValue: number;
  discountInr: number;
  subtotalInr: number;
  totalAmountInr: number;
  fareRemarks?: string;
}

export interface FlightQuotationOption {
  id: string;
  optionLabel: string; // e.g. "Option 1"
  tripType?: 'ONE_WAY' | 'ROUND_TRIP' | 'MULTI_CITY';
  isRecommended?: boolean;
  isSelectedByCustomer?: boolean;
  airlineSummary?: string; // e.g. "Emirates • Non-stop"
  fareType?: string; // e.g. "Regular Fare" / "Corporate" / "Flexi"
  refundability?: string; // e.g. "Refundable" / "Non-Refundable" / "Partially Refundable"
  fareBasis?: string;
  fareValidity?: string;
  onwardDuration?: string;
  returnDuration?: string;
  internalRemarks?: string;
  customerRemarks?: string;
  generalPolicies?: string;
  cancellationReschedulingDetails?: string;
  internalStaffNotes?: string;
  ocrSourceFileName?: string;
  ocrUncertainFields?: string[];
  segments: FlightQuotationSegment[];
  pricing: FlightQuotationPricing;
}

export interface FlightQuotationDetails {
  tripType: 'ONE_WAY' | 'ROUND_TRIP' | 'MULTI_CITY';
  adultsCount: number;
  childrenCount: number;
  infantsCount: number;
  currency: string; // Default "INR"
  quotationDate: string; // YYYY-MM-DD
  recommendedOptionId?: string | null;
  selectedOptionId?: string | null;
  fareRemarks?: string;
  cancellationReissueDetails?: string;
  options: FlightQuotationOption[];
}

export interface QuotationAttachmentMeta {
  id: string;
  quotationId: string;
  fileName: string;
  fileSize: number;
  mimeType: string;
  downloadToken: string;
  uploadedByUserId?: string | null;
  createdAt: string;
}

export interface QuotationRecord {
  id: string;
  quotationNumber: string; // "VH-QUO-202611-0001"
  quotationType?: 'PACKAGE' | 'HOTEL' | 'CUSTOM' | 'FLIGHT';
  version?: number;
  revisionNumber?: number;
  parentQuotationId?: string | null;
  leadId: string;
  leadReferenceId?: string | null;
  customerId: string;
  customerName?: string;
  customerEmail?: string | null;
  customerPhone?: string;
  createdByUserId: string;
  createdByName: string;
  status: 'DRAFT' | 'SENT' | 'ACCEPTED' | 'REJECTED' | 'EXPIRED' | 'SUPERSEDED';
  title: string;
  destination?: string | null;
  durationNights?: number | null;
  durationDays?: number | null;
  travelStartDate?: string | null;
  travelEndDate?: string | null;
  adultsCount?: number;
  childrenCount?: number;
  infantsCount?: number;
  roomsCount?: number;
  currency?: string;
  quotationDate?: string;
  hotelCategory?: string | null;
  mealPlan?: string | null;
  transportType?: string | null;
  sourcePackageSlug?: string | null;
  sourceHotelId?: string | null;

  basePriceInr?: number;
  transportChargesInr?: number;
  additionalServicesInr?: number;
  extraChargesInr?: number;
  discountType?: 'FIXED' | 'PERCENTAGE';
  discountValue?: number;
  discountInr: number;
  taxPercent?: number;
  taxesInr: number;
  subtotalInr: number;
  totalAmountInr: number;
  supplierNetCostInr?: number; // Restricted to Super Admin / Manager
  validUntil: string;
  terms: string;
  inclusions?: string[];
  exclusions?: string[];
  itineraryDays?: Array<{
    dayNumber: number;
    title: string;
    description: string;
    meals?: string;
    stayDestination?: string;
  }>;
  hotelDetails?: {
    hotelName: string;
    location: string;
    roomType: string;
    mealPlan: string;
    checkInTime?: string;
    checkOutTime?: string;
    perks?: string[];
  };
  flightDetails?: FlightQuotationDetails;
  attachments?: QuotationAttachmentMeta[];
  internalNotes?: string;
  customerNotes?: string;
  immutableSnapshotJson?: string;
  sentAt?: string | null;
  acceptedAt?: string | null;
  rejectedAt?: string | null;
  lineItems: Array<{
    itemOrder: number;
    description: string;
    serviceCategory: string;
    quantity: number;
    unitPriceInr: number;
    supplierCostInr?: number;
    totalAmountInr: number;
  }>;
  createdAt: string;
  updatedAt?: string;
}

// ----------------------------------------------------
// PHASE 3: BOOKINGS, SERVICES, PAYMENTS & COMMUNICATIONS
// ----------------------------------------------------

export type FlightServiceStatus =
  | 'NOT_REQUESTED'
  | 'REQUESTED'
  | 'PENDING_CONFIRMATION'
  | 'RESERVED_TICKETED'
  | 'CANCELLED'
  | 'AMENDED';

export type HotelServiceStatus =
  | 'NOT_REQUESTED'
  | 'REQUESTED'
  | 'PENDING_CONFIRMATION'
  | 'CONFIRMED'
  | 'VOUCHER_ISSUED'
  | 'CANCELLED';

export type VisaServiceStatus =
  | 'ENQUIRY_RECEIVED'
  | 'DOCUMENTS_REQUESTED'
  | 'DOCUMENTS_RECEIVED'
  | 'APPLICATION_PREPARATION'
  | 'SUBMITTED'
  | 'PROCESSING'
  | 'DECISION_RECEIVED'
  | 'COMPLETED';

export type TransferServiceStatus =
  | 'NOT_REQUESTED'
  | 'REQUESTED'
  | 'PENDING_CONFIRMATION'
  | 'CONFIRMED'
  | 'COMPLETED'
  | 'CANCELLED';

export interface BookingServiceComponent {
  id: string;
  bookingId: string;
  serviceCategory: 'FLIGHT' | 'HOTEL' | 'VISA' | 'TRANSFER' | 'CRUISE' | 'INSURANCE' | 'OTHER';
  serviceName: string;
  supplierName?: string;
  internalReference?: string;
  customerConfirmationRef?: string;
  status: string; // Typed per category
  startDate?: string;
  endDate?: string;
  responsibleUserId: string;
  responsibleUserName: string;
  notes?: string;
  documentRefs?: string[];
  createdAt: string;
  updatedAt: string;
}

export type PaymentMethodCode = 'BANK_TRANSFER' | 'UPI' | 'CARD' | 'CASH' | 'CHEQUE' | 'OTHER';
export type PaymentStatusCode = 'PENDING' | 'COMPLETED' | 'FAILED' | 'REFUNDED';

export interface PaymentRecord {
  id: string;
  paymentReference: string; // e.g. "VH-PAY-202611-0001"
  bookingId: string;
  bookingReference: string;
  customerId: string;
  customerName: string;
  amountInr: number;
  paymentMethod: PaymentMethodCode;
  bankTransactionRef?: string;
  upiRef?: string;
  chequeDetails?: string;
  paymentStatus: PaymentStatusCode;
  receivedAt: string;
  refundAmountInr?: number;
  refundReference?: string;
  refundedAt?: string;
  internalNotes?: string;
  recordedByUserId: string;
  recordedByName: string;
  createdAt: string;
}

export type CommunicationChannel = 'EMAIL' | 'WHATSAPP';

export type CommunicationDeliveryStatus =
  | 'RECORD_CREATED'
  | 'SEND_INITIATED'
  | 'PROVIDER_ACCEPTED'
  | 'SENT'
  | 'DELIVERED'
  | 'FAILED'
  | 'CLICK_TO_CHAT_TRIGGERED';

export type UpdateCategory =
  | 'WELCOME'
  | 'QUOTATION_PREPARED'
  | 'FLIGHT_REQUESTED'
  | 'FLIGHT_CONFIRMED'
  | 'HOTEL_REQUESTED'
  | 'HOTEL_CONFIRMED'
  | 'VISA_DOCS_REQUIRED'
  | 'VISA_SUBMITTED'
  | 'ITINERARY_PREPARED'
  | 'DOCUMENTS_SHARED'
  | 'BOOKING_CONFIRMATION'
  | 'CUSTOM_MESSAGE';

export interface CommunicationLogRecord {
  id: string;
  customerId: string;
  customerName: string;
  customerContact: string; // email or phone
  leadId?: string | null;
  bookingId?: string | null;
  quotationId?: string | null;
  senderUserId: string;
  senderUserName: string;
  templateKey: UpdateCategory;
  templateTitle: string;
  channel: CommunicationChannel;
  subject?: string;
  content: string;
  providerRef?: string;
  deliveryStatus: CommunicationDeliveryStatus;
  errorDetails?: string | null;
  createdAt: string;
  sentAt?: string | null;
  deliveredAt?: string | null;
}

export interface AuditLogRecord {
  id: string;
  userId: string;
  userEmail: string;
  action: string;
  entityType: string;
  entityId: string;
  details: string;
  ipAddress: string;
  createdAt: string;
}

export interface PackageCostItem {
  id: string;
  packageCode: string;
  packageName: string;
  hotelTier: string;
  vehicleOption: string;
  paxCount: number;
  supplierCostInr: number;
  sourceRackRateInr: number;
  varniSellingPriceInr: number;
  marginAmountInr: number;
  marginPercent: number;
  seasonValidity: string;
  approvalStatus: 'APPROVED' | 'PENDING_APPROVAL' | 'SUPERSEDED';
}

// ----------------------------------------------------
// PHASE 2.1: BOOKINGS & GOOGLE SHEETS LIVE SYNC
// ----------------------------------------------------

export interface BookingRecord {
  id: string;
  bookingReference: string; // e.g. "VH-BKG-202611-001"
  customerId: string;
  customerName: string;
  serviceType: ServiceTypeCode;
  leadId: string | null;
  managedByUserId: string;
  managedByName: string;
  travelStartDate: string;
  travelEndDate: string;
  status: 'DRAFT' | 'PENDING' | 'CONFIRMED' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';
  totalAmountInr: number;
  paidAmountInr: number;
  balanceAmountInr: number;
  createdAt: string;
  updatedAt: string;
}

export type SyncEventType =
  | 'LEAD_CREATED'
  | 'LEAD_UPDATED'
  | 'STAGE_CHANGED'
  | 'ASSIGNMENT_CHANGED'
  | 'FOLLOW_UP_CREATED'
  | 'FOLLOW_UP_UPDATED'
  | 'BOOKING_CREATED'
  | 'BOOKING_STATUS_CHANGED'
  | 'QUOTATION_CREATED'
  | 'QUOTATION_UPDATED'
  | 'RECONCILIATION_FULL';

export type SyncTargetTab = 'ALL_LEADS' | 'QUOTATIONS' | 'FOLLOW_UPS' | 'BOOKINGS' | 'BUSINESS_SUMMARY';

export interface SyncJobRecord {
  id: string;
  eventType: SyncEventType;
  targetTab: SyncTargetTab;
  entityId: string;
  payload: Record<string, any>;
  status: 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'FAILED';
  retryCount: number;
  maxRetries: number;
  error?: string | null;
  scheduledAt: string;
  processedAt?: string | null;
  createdAt: string;
}

export interface GoogleSheetsConfig {
  spreadsheetId: string;
  spreadsheetUrl: string;
  clientEmail: string;
  hasPrivateKey: boolean;
  status: 'CONNECTED' | 'DISCONNECTED' | 'ERROR';
  lastSuccessfulSyncAt: string | null;
  lastSyncError: string | null;
  totalSyncedEvents: number;
  activeViewerEmail: string; // "neel@varniholidays.com"
  webhookUrl?: string | null;
}

// ====================================================
// 10. VISA EMAIL AUTOMATION & APPLICATIONS TYPES
// ====================================================

export type VisaApplicationStatusCode =
  | 'INQUIRY_RECEIVED'
  | 'DOCUMENTS_RECEIVED'
  | 'DOCUMENTS_UNDER_REVIEW'
  | 'FILE_SUBMITTED'
  | 'UNDER_PROCESSING'
  | 'ADDITIONAL_INFORMATION_REQUIRED'
  | 'VISA_APPROVED'
  | 'VISA_REJECTED'
  | 'COMPLETED';

export interface VisaApplicationRecord {
  id: string;
  applicationReference: string; // e.g. "VH-VIS-202611-0001"
  leadId?: string | null;
  customerId: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  assignedUserId?: string | null;
  assignedUserName?: string | null;
  assignedUserEmail?: string | null;
  assignedUserPhone?: string | null;

  destinationCountry: string;
  visaType: string;
  visaCategory: string; // "TOURIST" | "BUSINESS" | "TRANSIT" | "STUDENT" | "WORK"
  applicantCount: number;
  travelPlannedDate?: string | null;
  stayDurationDays?: number | null;

  status: VisaApplicationStatusCode;
  officialReferenceNo?: string | null; // e.g. VFS tracking / Embassy portal ID
  inquiryDate: string;
  documentReceivedDate?: string | null;
  submissionDate?: string | null;
  decisionDate?: string | null;
  completionDate?: string | null;

  internalNotes?: string | null;
  specialInstructions?: string | null;

  isDeleted?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface VisaStatusHistoryRecord {
  id: string;
  visaApplicationId: string;
  fromStatus: VisaApplicationStatusCode | null;
  toStatus: VisaApplicationStatusCode;
  changedByUserId: string;
  changedByName: string;
  notes?: string | null;
  createdAt: string;
}

export interface VisaDocumentRecord {
  id: string;
  visaApplicationId: string;
  documentType: 'PASSPORT_FRONT' | 'PASSPORT_BACK' | 'PHOTO' | 'FINANCIAL_PROOF' | 'EMPLOYMENT_PROOF' | 'APPROVED_VISA' | 'OTHER';
  fileName: string;
  fileSize?: number;
  mimeType?: string;
  fileDataUrl?: string; // base64 or secure link
  filePath?: string; // secure vault disk storage path
  isVerified: boolean;
  verifiedAt?: string | null;
  uploadedByUserId: string;
  uploadedByName: string;
  uploadedAt: string;
}

export interface VisaEmailTemplateRecord {
  id: string;
  code: string;
  title: string;
  triggerStage: VisaApplicationStatusCode;
  defaultSubject: string;
  bodyTemplate: string;
  isActive: boolean;
  updatedAt: string;
}

export interface VisaCommunicationLogRecord {
  id: string;
  visaApplicationId: string;
  applicationReference: string;
  templateCode: string;
  recipientEmail: string;
  recipientName: string;
  subject: string;
  messageHtml: string;
  messageText: string;
  status: 'SENT' | 'SIMULATED' | 'FAILED';
  resendMessageId?: string | null;
  errorMessage?: string | null;
  attachmentNames: string[];
  sentByUserId: string;
  sentByName: string;
  sentAt: string;
}


