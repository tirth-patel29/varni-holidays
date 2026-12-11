-- Safe, additive migration for Varni Holidays Packages Platform (webtest)
-- Preserves all existing packages, departures, enquiries, leads, and customers.

CREATE TABLE IF NOT EXISTS "destinations" (
  "id" TEXT NOT NULL,
  "slug" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "country" TEXT NOT NULL DEFAULT 'India',
  "region" TEXT NOT NULL DEFAULT 'India',
  "isInternational" BOOLEAN NOT NULL DEFAULT false,
  "description" TEXT,
  "coverImageUrl" TEXT,
  "galleryImages" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "seoJson" JSONB,
  "featured" BOOLEAN NOT NULL DEFAULT false,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "destinations_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "destinations_slug_key" ON "destinations"("slug");
CREATE INDEX IF NOT EXISTS "destinations_isActive_isInternational_featured_idx"
  ON "destinations"("isActive", "isInternational", "featured");

ALTER TABLE "packages"
  ADD COLUMN IF NOT EXISTS "tourType" TEXT NOT NULL DEFAULT 'PERSONAL',
  ADD COLUMN IF NOT EXISTS "departureCities" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN IF NOT EXISTS "originalPrice" DECIMAL(10,2),
  ADD COLUMN IF NOT EXISTS "offerLabel" TEXT,
  ADD COLUMN IF NOT EXISTS "faqsJson" JSONB,
  ADD COLUMN IF NOT EXISTS "destinationId" TEXT;

CREATE INDEX IF NOT EXISTS "packages_tourType_status_isDeleted_idx"
  ON "packages"("tourType", "status", "isDeleted");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'packages_destinationId_fkey'
  ) THEN
    ALTER TABLE "packages"
      ADD CONSTRAINT "packages_destinationId_fkey"
      FOREIGN KEY ("destinationId") REFERENCES "destinations"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

ALTER TABLE "package_departures"
  ADD COLUMN IF NOT EXISTS "departureCity" TEXT,
  ADD COLUMN IF NOT EXISTS "fourSharingPrice" DECIMAL(10,2),
  ADD COLUMN IF NOT EXISTS "tripleSharingPrice" DECIMAL(10,2),
  ADD COLUMN IF NOT EXISTS "doubleSharingPrice" DECIMAL(10,2),
  ADD COLUMN IF NOT EXISTS "singleOccupancyPrice" DECIMAL(10,2);

ALTER TABLE "package_enquiry_details"
  ADD COLUMN IF NOT EXISTS "departureCity" TEXT,
  ADD COLUMN IF NOT EXISTS "occupancyType" TEXT,
  ADD COLUMN IF NOT EXISTS "enquirySource" TEXT,
  ADD COLUMN IF NOT EXISTS "packageNameSnapshot" TEXT;

ALTER TABLE "custom_holiday_details"
  ADD COLUMN IF NOT EXISTS "budgetAmount" DECIMAL(12,2),
  ADD COLUMN IF NOT EXISTS "budgetBasis" TEXT,
  ADD COLUMN IF NOT EXISTS "budgetCurrency" TEXT DEFAULT 'INR',
  ADD COLUMN IF NOT EXISTS "flexibleDates" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "preferredMonth" TEXT,
  ADD COLUMN IF NOT EXISTS "childAges" INTEGER[] NOT NULL DEFAULT ARRAY[]::INTEGER[],
  ADD COLUMN IF NOT EXISTS "activities" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
