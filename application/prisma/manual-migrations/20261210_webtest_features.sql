-- Backward-compatible additive migration for webtest features:
-- 1. Customer travel preferences & encrypted PAN
-- 2. FlightEnquiryDetail passengersJson
-- 3. CustomerTravelDocument (Travel Wallet)
-- 4. AdminNotification & AdminNotificationRead (Real-time notifications)

ALTER TABLE customers
  ADD COLUMN IF NOT EXISTS "windowOrAisle" TEXT,
  ADD COLUMN IF NOT EXISTS "wheelchairRequired" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "frequentFlyerAirline" TEXT,
  ADD COLUMN IF NOT EXISTS "frequentFlyerNumber" TEXT,
  ADD COLUMN IF NOT EXISTS "nationality" TEXT,
  ADD COLUMN IF NOT EXISTS "panEncrypted" TEXT,
  ADD COLUMN IF NOT EXISTS "panMasked" TEXT;

ALTER TABLE flight_enquiry_details
  ADD COLUMN IF NOT EXISTS "passengersJson" JSONB;

CREATE TABLE IF NOT EXISTS customer_travel_documents (
  "id" TEXT PRIMARY KEY,
  "customerId" TEXT NOT NULL REFERENCES customers("id") ON DELETE CASCADE,
  "documentType" TEXT NOT NULL DEFAULT 'PASSPORT',
  "documentNumberEncrypted" TEXT,
  "documentNumberMasked" TEXT,
  "fullNameOnDoc" TEXT,
  "firstName" TEXT,
  "lastName" TEXT,
  "gender" TEXT,
  "dateOfBirth" TIMESTAMP(3),
  "nationality" TEXT,
  "issuingCountry" TEXT,
  "issueDate" TIMESTAMP(3),
  "expiryDate" TIMESTAMP(3),
  "fileDataEncrypted" TEXT,
  "fileMimeType" TEXT,
  "fileName" TEXT,
  "ocrVerified" BOOLEAN NOT NULL DEFAULT false,
  "verifiedByUserId" TEXT,
  "verifiedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS "customer_travel_documents_customerId_documentType_idx"
  ON customer_travel_documents("customerId", "documentType");

CREATE TABLE IF NOT EXISTS admin_notifications (
  "id" TEXT PRIMARY KEY,
  "leadId" TEXT NOT NULL,
  "referenceId" TEXT NOT NULL,
  "serviceType" TEXT NOT NULL,
  "contactName" TEXT NOT NULL,
  "assignedUserId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS "admin_notifications_createdAt_idx"
  ON admin_notifications("createdAt" DESC);

CREATE INDEX IF NOT EXISTS "admin_notifications_leadId_idx"
  ON admin_notifications("leadId");

CREATE TABLE IF NOT EXISTS admin_notification_reads (
  "id" TEXT PRIMARY KEY,
  "notificationId" TEXT NOT NULL REFERENCES admin_notifications("id") ON DELETE CASCADE,
  "userId" TEXT NOT NULL,
  "readAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "admin_notification_reads_notificationId_userId_key" UNIQUE ("notificationId", "userId")
);

CREATE INDEX IF NOT EXISTS "admin_notification_reads_userId_idx"
  ON admin_notification_reads("userId");
