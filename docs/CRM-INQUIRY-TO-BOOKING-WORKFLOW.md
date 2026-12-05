# Varni Holidays CRM — Inquiry-to-Booking Workflow Guide

This document describes the verified, production-supported workflow in the Varni Holidays CRM (`PostgreSQL 18` + `Prisma` + Next.js App Router).

---

## Stage 1 — Inquiry Received
- **What happens:** A customer submits an enquiry on the website (`POST /api/enquiries` / `app/actions/enquiries.ts`) or sends an inbound WhatsApp message (`POST /api/webhooks/whatsapp` / `lib/whatsapp/webhook-handler.ts`).
- **CRM Page / Action:** Automatic intake (`submitPackageEnquiry`, `submitFlightEnquiry`, `submitHotelEnquiry`, `submitCustomHolidayEnquiryAction`, `submitVisaEnquiry`, `submitTravelInsuranceEnquiryAction`, `processInboundMessage`). Manual staff intake uses `createManualEnquiryAction` on `/admin/inbox`.
- **Status Set:** `Lead.stage = NEW` (`PipelineStage.NEW`), `Lead.priorityLevel = MEDIUM` (or `HIGH` for completed WhatsApp Bot flows).
- **Required Info:** Customer `fullName` (or WhatsApp profile name), valid `phoneNumber` (`normalizedPhone`), `serviceType` (`PACKAGE`, `FLIGHT`, `HOTEL`, `CUSTOM_HOLIDAY`, `VISA`, `TRAVEL_INSURANCE`, `GENERAL`), and `source`.
- **Database Records Created:**
  - `Customer` (deduplicated by `normalizedPhone`)
  - `Lead` with unique `referenceId` (`PKG-`, `FLT-`, `HTL-`, `HOL-`, `VIS-`, `INS-`, or collision-safe `WP-LEAD-YYYYMMDD-XXXX` for WhatsApp)
  - Service detail row where applicable (`FlightEnquiryDetail`, `PackageEnquiryDetail`, `VisaEnquiryDetail`, `CustomHolidayDetail`, `TravelInsuranceDetail`)
  - `InboxConversation` + `InboxMessage` (for WhatsApp)
- **Verify:** Inquiry appears in **All Inquiries** (`/admin/enquiries`) and **WhatsApp Inquiries** (`/admin/wp-leads` when `source` is `WHATSAPP`/`WHATSAPP_BOT`).
- **Next Step:** Review & categorize the inquiry.

---

## Stage 2 — Inquiry Reviewed & Categorized
- **What staff should do:** Open **All Inquiries** (`/admin/enquiries`), search or filter by Source / Service / Stage, and click **Open Dossier** (`/admin/leads/[id]`).
- **Status:** `NEW`.
- **Verify:** Dossier displays customer contact details, destination/route, travel dates, traveller count, and original inquiry message / WhatsApp history.
- **Next Step:** Assign a travel consultant.

---

## Stage 3 — Staff Assignment
- **What staff should do:** Select an active staff member from the **Assigned Staff** dropdown on `/admin/enquiries`, `/admin/wp-leads`, `/admin/leads`, or `/admin/leads/[id]`.
- **Action:** `assignLeadAction(leadId, targetUserId)` (requires `leads.assign` permission; validates that `targetUser` is `ACTIVE` and `isDeleted = false`).
- **Database Records Updated:** `Lead.assignedUserId` updated; `LeadActivity` + `AuditLog` entries created.
- **Verify:** Assigned staff name persists after refreshing the page.
- **Next Step:** Contact the customer and collect complete travel requirements.

---

## Stage 4 — Customer Contact & Requirement Collection
- **What staff should do:** Contact the customer via phone or WhatsApp (`Open WhatsApp Chat` button in dossier), then record call outcomes via **Log Call** (`logCallActivityAction`) or internal notes via **Add Internal Note** (`addGeneralNoteAction`), and update stage to **`CONTACTED`**.
- **CRM Page / Action:** `/admin/leads/[id]` -> `updateLeadStageAction(leadId, 'CONTACTED')`.
- **Database Records Updated:** `Lead.stage = CONTACTED`; `LeadActivity` created (`CALL` or `NOTE`).
- **Verify:** Note/call appears in **Inquiry Timeline** and **Internal Staff Notes**.
- **Next Step:** Schedule follow-up if awaiting customer details, or prepare a quotation.

---

## Stage 5 — Follow-up Scheduling
- **What staff should do:** Use the **Schedule Follow-up** tab on `/admin/leads/[id]` (or `/admin/follow-ups`) to set a due date/time and reminder note.
- **Action:** `createFollowUpAction` (`FollowUp.status = PENDING`).
- **Database Records Created:** `FollowUp` row linked to `leadId`, `customerId`, and `userId`.
- **Verify:** Appears in Dossier **Follow-ups & Reminders** and `/admin/follow-ups`.
- **Next Step:** Prepare and send a formal quotation.

---

## Stage 6 — Quotation Preparation & Sending
- **What staff should do:** Click **Create Quotation** in the Inquiry Dossier (`/admin/quotations/create?leadId=...&customerId=...`). Enter itinerary, pricing, and line items, then send via email (`sendQuotationEmailAction`).
- **CRM Page / Action:** `/admin/quotations/create` (`createQuotationAction` requires `quotations.create`) -> `/admin/quotations/[id]` (`sendQuotationEmailAction` requires `quotations.send`).
- **Statuses:** `Quotation.status` transitions `DRAFT` -> `SENT`; update `Lead.stage` to **`QUOTED`** (and **`NEGOTIATION`** during revisions).
- **Database Records Created/Updated:** `Quotation` (`VH-QUO-YYYYMM-XXXX`), `QuotationLineItem`s, `QuotationSnapshot`, and `QuotationEmailLog`.
- **Verify:** Quotation appears under **Quotations** in `/admin/leads/[id]` and `/admin/quotations`.
- **Next Step:** Customer review & confirmation.

---

## Stage 7 — Customer Confirmation
- **What staff should do:** Customer accepts via the public quotation link (`/quotation/[id]` -> `acceptQuotationByTokenAction`) or staff marks it accepted on `/admin/quotations/[id]` (`updateQuotationStatusAction`).
- **Status:** `Quotation.status = ACCEPTED`, `Quotation.customerAcceptedAt` recorded.
- **Verify:** Quotation status shows `ACCEPTED`.
- **Next Step:** Convert inquiry/quotation into a Booking.

---

## Stage 8 & 9 — Conversion to Booking & Reference Creation
- **What staff should do:** Click **Convert to Booking** on `/admin/leads/[id]` (`convertLeadToBookingAction`, requires `bookings.create`) or convert from `/admin/quotations/[id]` (`convertQuotationToBookingAction`).
- **Database Records Created/Updated:**
  - `Booking` created with unique `bookingReference` (`VH-BKG-YYYYMMDD-XXXX`), `status = DRAFT`, `totalAmountInr`, `paidAmountInr = 0`, `balanceAmountInr = totalAmountInr`, `managedByUserId`.
  - `Lead.stage` updated to **`WON`**.
- **Verify:** Booking reference badge appears in the Inquiry Dossier header and `/admin/bookings`.
- **Next Step:** Record customer payment(s).

---

## Stage 10 — Payment Recording & Verification
- **What staff should do:** Open `/admin/bookings/[id]` and click **Record Payment** (`recordPaymentAction`, requires `payments.record`).
- **Required Info:** Amount (`> 0`), `paymentMethod` (`BANK_TRANSFER`, `UPI`, `CARD`, `CASH`, `CHEQUE`, `OTHER`), and transaction reference.
- **Database Records Created/Updated:**
  - `PaymentRecord` created (`VH-PAY-YYYYMMDD-XXXX`, `paymentStatus = COMPLETED`).
  - `Booking.paidAmountInr` and `Booking.balanceAmountInr` recalculated automatically.
- **Verify:** Payment appears in `/admin/bookings/[id]` and `/admin/leads/[id]` **Booking & Payments** card.

---

## Stage 11 — Booking Confirmation
- **Automatic & Manual Status:** When `totalPaid >= totalAmountInr`, `recordPaymentAction` automatically updates `Booking.status` to **`CONFIRMED`** (partial payment sets `PENDING`). Staff can also update operational status (`IN_PROGRESS`, `COMPLETED`) on `/admin/bookings/[id]` (`updateBookingStatusAction`).
- **Verify:** `Booking.status` badge shows `CONFIRMED` and `balanceAmountInr = ₹0`.

---

## Stage 12 — Final Documents & Operational Handover
- **What staff should do:** Manage flight PNR holds/tickets under `/admin/bookings/flights`, assign the operational manager on `/admin/bookings/[id]` (`assignBookingManagerAction`), and log customer updates/notifications.
- **Database Records Updated:** `Booking.managedByUserId`, `FlightHoldPNR`, `FlightTicketDocument`, `PassengerNotification`.

---

## Stage 13 — Completed, Cancelled, or Lost Inquiry Handling
- **Completed Booking:** Mark `Booking.status = COMPLETED` after travel concludes.
- **Cancelled Booking:** Update `Booking.status = CANCELLED`; process refunds via `recordRefundAction` (`PaymentRecord.paymentStatus = REFUNDED`, recalculating `Booking.paidAmountInr` and `balanceAmountInr`).
- **Lost Inquiry:** Set `Lead.stage = LOST` on `/admin/leads/[id]` and record the reason in internal notes / `lossReason`.
