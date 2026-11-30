# VARNI HOLIDAYS CRM — COMPLETE END-TO-END WORKFLOW AUDIT

**Audit Date:** 2026-11-30  
**Target Environment:** `staging` branch (`d:\VARNI-HOLIDAYS\application`) & Staging Neon PostgreSQL (`ep-red-frost-a1dawyea.ap-southeast-1.aws.neon.tech`)  
**Scope:** Strictly Read-Only Audit (Modules A–H). Zero code edits, zero DB writes, zero deployments.

---

## 1. Executive Summary

Varni Holidays CRM has a strong foundational Neon PostgreSQL + Prisma schema (`schema.prisma` with 40+ models covering leads, customers, quotations, bookings, flight hold PNRs, payments, WhatsApp, and tasks), along with working **Flight Hold / PNR workflows**, **Resend email + PDF generation** (`lib/quotations/pdf-generator.ts`), and **Admin Flight Quotation creation/PDF preview**.

However, the end-to-end audit uncovered **two systemic architectural root causes** that break data flow across multiple modules:

1. **Dual-Persistence Split-Brain (`crmRepo` JSON/In-Memory Store vs. Neon PostgreSQL / Prisma):**
   - Several core modules still read/write exclusively to `crmRepo` (`lib/crm/store.ts`, backed by `data/crm_store.json` locally and ephemeral `/tmp/crm_store.json` on Vercel), while newer modules read/write exclusively to **Neon PostgreSQL (Prisma)**.
   - As a result, **Bookings, Payments, Invoices, Customer Deduplication/Merging, Employee Customer Timelines, Employee Quotation Mutations, Communication Logs, Operations Calendar, Employee Reports, and Google Sheets Full Reconciliation** are disconnected from the real PostgreSQL records.
2. **Critical Authentication & Authorization Bypass in Server Actions & API Routes:**
   - `getStaffUserContext()` (`app/actions/crm-unified.ts`) and `getStaffUser()` (`app/actions/flight-holds.ts`) **fall back to `SUPER_ADMIN` (`Neel Patel`)** when no session cookie is present, and omit `expiresAt` / `DISABLED` checks.
   - All actions in `app/actions/phase3.ts`, `app/actions/quotations.ts`, `app/actions/visa.ts`, and `app/actions/google-sheets.ts` have **no `requireAuth()` / `requirePermission()` checks** and trust client-supplied `actorId`.
   - Public `/api/crm/bookings`, `/api/crm/communications`, `/api/quotations/[id]/pdf`, `/api/webhooks/whatsapp` (when secret unset), and `/api/cron/*` (when `CRON_SECRET` unset) expose data or execute unauthenticated.

### Staging Database Snapshot (Read-Only Inspection)

| Entity / Metric | Staging DB Count | Audit Observation |
| :--- | :---: | :--- |
| Active Staff Users (`users`) | 6 | 1 Super Admin + staff accounts |
| Customers (`customers`) | 17 | `0` duplicate `normalizedPhone` rows in Postgres |
| Leads (`leads`) | 21 | **9 unassigned** (`assignedUserId: null`); sources: `WEBSITE_FLIGHT_FORM` (13), `WALK_IN` (4), `WEBSITE_CHATBOT` (2), `WEBSITE_PACKAGE_PAGE` (1), `WHATSAPP` (1) |
| Follow-Ups (`follow_ups`) | 4 | Active in Postgres, disconnected from `QuickActionModal` & Calendar |
| Staff Tasks (`staff_tasks`) | 0 | No Employee UI or Lead-detail UI |
| Quotations (`quotations`) | 2 | 1 `FLIGHT` (`SENT`), 1 `PACKAGE` (`SENT`) |
| Bookings (`bookings`) | 2 | Both `CONFIRMED` in Postgres, invisible to `/admin/bookings` (`crmRepo`-only) |
| Flight Hold PNRs (`flight_hold_pnrs`) | 14 | 8 `ISSUED`, 3 `RELEASED_NO_ACTION`, 3 `CANCELLED` |
| Payment Records (`payment_records`) | 0 | Broken UI field mapping (`paidAmount` vs `paidAmountInr`) + `crmRepo` split |
| Ticket Documents (`flight_ticket_documents`) | 2 | Tokenized PDF download active |
| Quotation Email Logs (`quotation_email_logs`) | 1 | Active |
| Passenger Notifications (`passenger_notifications`) | 6 | 3 `EMAIL SENT`, 2 `WHATSAPP DELIVERED`, 1 `WHATSAPP SENT` |
| WhatsApp Webhook Events (`whatsapp_webhook_events`) | 0 | `WhatsAppConversation`/`WhatsAppMessage` unused by inbound webhook |
| Inbox Conversations (`inbox_conversations`) | 8 | Active unified inbox table |
| Audit Logs / Security Audit Logs | 18 / 236 | Active |

---

## 2. Overall Workflow Map

```text
[1. Enquiry Capture]
  ├── Website Flight/Package/Visa/Custom Forms ──> app/actions/enquiries.ts ──> Prisma + crmRepo (DIVERGENT) + Google Sheets
  ├── Website Hotel Form (/hotels)             ──> POST /api/enquiries (BROKEN: 400 error, fakes HTL- ref client-side!)
  ├── Website Chatbot                          ──> app/actions/chatbot.ts   ──> Prisma ONLY (invisible to crmRepo/Reconcile)
  ├── WhatsApp Webhook                         ──> webhook-handler.ts       ──> Prisma InboxConversation ONLY (fails open if no secret)
  └── QuickActionModal (Admin)                 ──> wrong schema keys        ──> FAILS silently, shows fake success!

[2. Lead Management & Follow-Ups]
  ├── /admin/leads & /admin/leads/[id]         ──> crm-unified.ts + legacy crm.ts (mixed)
  ├── /employee/leads                          ──> legacy crm.ts (bypasses SALES_EXECUTIVE isolation + legacy stages)
  ├── Schedule Follow-Up (Lead Detail)         ──> Prisma FollowUp (orphaned if params.id is referenceId!)
  ├── QuickActionModal / Calendar / Reports    ──> crmRepo ONLY (disconnected from Prisma FollowUp!)
  └── StaffTask (/admin/tasks)                 ──> Prisma ONLY (no /employee/tasks, no Lead Detail link)

[3. Customer 360 & Deduplication]
  ├── /admin/customers/[id]                    ──> Prisma Customer 360 (ephemeral notes, no basic-info edit, missing Visa docs)
  ├── /employee/customers/[id]                 ──> crmRepo timeline ONLY (missing Prisma bookings/quotes/PNRs)
  ├── /admin/deduplication                     ──> crmRepo ONLY (cannot see or merge Prisma customers!)
  └── sendCustomerUpdateAction                 ──> writes crmRepo ONLY (missing from Customer 360!)

[4. Quotations]
  ├── /admin/quotations/create (Pkg/Hotel/Flt) ──> Prisma + crmRepo (PDF & Email work; edit draft has no UI & no Flight support)
  ├── /employee/quotations & [id]              ──> READS Prisma, MUTATES crmRepo ONLY (create/status/convert/email broken!)
  └── /quotation/[id] (Public)                 ──> Renders Package/Hotel/Flight (no server-side Accept action)

[5. Booking, PNR & Operations]
  ├── Lead -> Booking (/admin/leads)           ──> Writes Prisma Booking (CONFIRMED, ₹0 paid)
  ├── Quote -> Booking (/employee/quotations)  ──> Writes crmRepo ONLY (cannot convert Prisma quotes!)
  ├── /admin/bookings, /payments, /invoices    ──> Reads crmRepo ONLY + wrong field names (paidAmount vs paidAmountInr)
  └── Flight Hold PNRs & Ticket Docs           ──> Prisma FlightHoldPNR + FlightTicketDocument (WORKING, but auth bypass in actions!)
```

---

## 3. Module-by-Module Findings

### Module A: Enquiry Capture

#### A1. [CRITICAL] Hotel Enquiry Form Silently Fails & Fabricates Fake Reference IDs
- **What was inspected:** `app/hotels/page.tsx:133-167`, `app/api/enquiries/route.ts:12-23`.
- **What was expected:** Submitting a hotel enquiry should persist a Customer and Lead in PostgreSQL and return a real server-generated reference ID.
- **What actually happens:** `app/hotels/page.tsx:137` posts `{ type: 'HOTEL', ... }` to `POST /api/enquiries`. `app/api/enquiries/route.ts:15-23` only handles `FLIGHT`, `VISA`, and `TRAVEL_INSURANCE`, falling through to `submitPackageEnquiry(body)` (`line 22`), which rejects the payload with HTTP 400. The frontend catches `!res.success` (`hotels/page.tsx:157-166`) and fabricates a fake client-side `HTL-YYYYMMDD-XXXX` reference ID, showing success while saving nothing.
- **Impact:** 100% loss of all website hotel enquiries.
- **Recommended resolution:** Add a dedicated `HOTEL` enquiry schema/handler in `app/actions/enquiries.ts` and route `type === 'HOTEL'` in `/api/enquiries`; remove client-side fake reference generation.

#### A2. [CRITICAL] Hardcoded Legacy / Unverified User IDs Break Prisma Lead Creation
- **What was inspected:** `app/actions/enquiries.ts:150, 421, 626, 804, 830, 1005, 1022`; `prisma/schema.prisma:416, 1166`.
- **What was expected:** Lead creation should resolve a valid `users.id` UUID from PostgreSQL before inserting `Lead` or `LeadActivity`.
- **What actually happens:** `submitCustomHolidayEnquiryAction` (`enquiries.ts:804, 830`) hardcodes `"usr-harshil-desai-packages"` for `assignedUserId` and `activities.create.userId`. Flight, Package, Visa, and Insurance hardcode `'3fb5cc1b-4278-4d0b-8715-4356fd8e2f2e'` (`lines 150, 421, 626, 1005, 1022`). Because of FK constraints on `users.id`, a missing ID causes `prisma.lead.create` to throw and be silently swallowed by `catch (dbError)` (`line 845-847`).
- **Impact:** Custom holiday enquiries (and any enquiry if the hardcoded UUID is absent) silently fail PostgreSQL persistence.
- **Recommended resolution:** Resolve staff users dynamically from `prisma.user` (by role/email/service permission) with a verified active fallback user.

#### A3. [CRITICAL] `QuickActionModal` Enquiry Submission Uses Wrong Schema Keys & Swallows Errors
- **What was inspected:** `components/admin/QuickActionModal.tsx:103-141`.
- **What was expected:** Admin quick-create enquiry modal should validate and save enquiries into PostgreSQL.
- **What actually happens:** `handleEnquirySubmit` passes `{ name, phone, destination, travelDate, passengers, packageId, country, notes }` instead of the Zod schema keys (`fullName`, `phoneNumber`, `originAirport`, `destinationAirport`, `departureDate`, `adultsCount`, `packageSlug`, `destinationCountry`). It ignores `{ success: false }` and unconditionally displays `"Enquiry recorded and dispatched successfully!"` (`line 137`).
- **Impact:** Admin quick-created enquiries silently fail and are lost.
- **Recommended resolution:** Align `QuickActionModal` payload keys with `app/actions/enquiries.ts` schemas (or `createLeadAction` in `crm-unified.ts`) and surface server errors.

#### A4. [HIGH] Dual-Store Split (`Prisma` vs `crmRepo`) & Non-Kerala Package Overwrite
- **What was inspected:** `lib/crm/store.ts:51-53`, `app/actions/enquiries.ts:322-384`, `app/actions/chatbot.ts:159`, `lib/whatsapp/webhook-handler.ts:606-660`, `lib/enquirySubmitter.ts:15-132`.
- **What was expected:** All enquiry channels should write consistently to PostgreSQL; non-Kerala packages should preserve their own title/destination.
- **What actually happens:**
  1. `submitPackageEnquiry` (`enquiries.ts:327, 367-384`) always runs `calculateKeralaPrice` and creates missing packages hardcoded to `"Kerala 6N/7D Winter CPAI"` / `"Kerala, India"`.
  2. Website forms write to both Prisma and `crmRepo` with divergent fields (e.g. `assignedUserId: null` in Prisma vs `'usr-priya-sharma-flights'` in `crmRepo`), while Chatbot, Manual Lead, and WhatsApp write only to Prisma.
  3. `safeSubmit*` in `lib/enquirySubmitter.ts` retries Zod validation failures as transport errors via `POST /api/enquiries`, which also lacks `CUSTOM_HOLIDAY`.
- **Impact:** Misclassified package leads, divergent assignment state, and double-submissions.
- **Recommended resolution:** Retire `crmRepo` writes, look up real package metadata from catalogue/DB, and separate validation failures from network retries in `enquirySubmitter.ts`.

---

### Module B: Lead Management

#### B1. [CRITICAL] Employee Leads Page (`/employee/leads`) Bypasses Role Visibility & Uses Legacy Stages
- **What was inspected:** `app/employee/leads/page.tsx:7, 35, 110-115`, `app/actions/crm.ts:259-319`, `lib/crm/unified-crm-service.ts:757-778`.
- **What was expected:** `SALES_EXECUTIVE` employees should only see assigned/unassigned leads and standard CRM pipeline stages (`NEW`, `CONTACTED`, `QUOTED`, `NEGOTIATION`, `WON`, `LOST`).
- **What actually happens:** `/employee/leads` calls `getLeadsAction` (`crm.ts:259-319`), which has **no role filtering** (exposing all leads to all staff), and renders legacy stages (`REQUESTS`, `GENERAL`, `PRIORITY`, `CONVERTED`, `CLOSED`) so standard-stage leads disappear from stage filters and `PipelineKanban`.
- **Impact:** Unauthorized lead visibility for sales executives and missing leads in employee pipeline views.
- **Recommended resolution:** Switch `/employee/leads` to `getUnifiedLeadsAction` and unify pipeline stage enums across admin and employee portals.

#### B2. [HIGH] `getInboxConversationsList` Search Overwrites `SALES_EXECUTIVE` Isolation
- **What was inspected:** `lib/crm/unified-crm-service.ts:2108-2125`.
- **What was expected:** Search filtering should combine with role visibility using `AND`.
- **What actually happens:** Line `2109` sets `where.OR = [{ assignedUserId: staffUser.id }, { assignedUserId: null }]`, and line `2119` overwrites `where.OR` with the search `OR` array when `filters.search` is non-empty.
- **Impact:** Searching in `/admin/inbox` bypasses `SALES_EXECUTIVE` lead isolation.
- **Recommended resolution:** Combine visibility and search using `where.AND = [visibilityOr, searchOr]`.

#### B3. [HIGH] Lead Conversion & Stage Updates Bypass Business Rules
- **What was inspected:** `app/actions/crm-unified.ts:309-325`, `app/admin/leads/[id]/page.tsx:7-17`, `app/employee/leads/[id]/page.tsx:8-19`.
- **What was expected:** Lead-to-booking conversion should start bookings in `DRAFT` (or require payment/quotation), and `LOST` stage transitions should require a `lossReason`.
- **What actually happens:** `convertLeadToBookingAction` (`crm-unified.ts:320`) creates bookings directly as `status: 'CONFIRMED'` with `paidAmountInr: 0`. Lead detail pages also call legacy `updateLeadStageAction` (`crm.ts:451`), bypassing `updateLeadStageWithReason`'s mandatory `lossReason` check (`unified-crm-service.ts:895-898`).
- **Impact:** Unpaid bookings marked `CONFIRMED`; lost leads lack loss reasons for reporting.
- **Recommended resolution:** Create converted bookings as `DRAFT`/`PENDING_PAYMENT`, and migrate lead detail pages completely to `crm-unified.ts`.

---

### Module C: Follow-Ups and Staff Tasks

#### C1. [CRITICAL] Follow-Ups Split Across `QuickActionModal`, Calendar, Reports, and Prisma
- **What was inspected:** `components/admin/QuickActionModal.tsx:23, 159-165`, `app/actions/crm.ts:772-806`, `app/admin/operations/calendar/page.tsx:7`, `app/admin/reports/employees/page.tsx:6`, `app/admin/follow-ups/page.tsx`.
- **What was expected:** Follow-ups created anywhere should appear in Follow-Ups, Operations Calendar, Employee Reports, and Customer 360°.
- **What actually happens:** `QuickActionModal` writes to `crmRepo` via `crm.ts:776`; Operations Calendar and Employee Reports read from `crmRepo` via `crm.ts:772`; `/admin/follow-ups`, `/employee/follow-ups`, and Customer 360° read/write Prisma `FollowUp` via `crm-unified.ts`. Neither side sees the other's tasks.
- **Impact:** Scheduled follow-ups disappear between Lead Details, Quick Actions, Calendar, and Reports.
- **Recommended resolution:** Migrate `QuickActionModal`, Operations Calendar, and Employee Reports to Prisma `FollowUp` (`crm-unified.ts`).

#### C2. [HIGH] `/employee/follow-ups` Initial Mount Race & Lead Detail `referenceId` Orphan Bug
- **What was inspected:** `app/employee/follow-ups/page.tsx:29, 58-68`, `app/admin/leads/[id]/page.tsx:150-157`, `app/employee/leads/[id]/page.tsx:139-146`, `lib/crm/unified-crm-service.ts:1115-1122`.
- **What was expected:** Employee follow-ups should scope strictly to the logged-in employee; follow-ups scheduled from a lead should always link to `lead.id` and `lead.customerId`.
- **What actually happens:**
  1. `/employee/follow-ups` fires `loadData()` before `currentUser.id` loads (`userId: ""`) and never re-runs when `currentUser.id` arrives; employees also have no create/reschedule/cancel buttons there.
  2. Lead detail pages pass `params.id` (which can be `referenceId`) to `createFollowUpAction`, whereas `createFollowUpTask` queries `prisma.lead.findUnique({ where: { id: input.leadId } })` (UUID only), creating orphaned `FollowUp` rows with `leadId: null`.
- **Impact:** Employees see other staff's follow-ups or cannot manage theirs; follow-ups scheduled via reference URLs vanish from the lead.
- **Recommended resolution:** Scope `getFollowUpsDashboard` from server session `staffUser.id`, re-fetch on user load, and pass `lead.id` (UUID) from lead detail pages.

#### C3. [HIGH] `StaffTask` Missing from Employee Portal, Lead Detail Pages, & Reminders
- **What was inspected:** `app/admin/tasks/page.tsx`, `lib/crm/unified-crm-service.ts:1457-1720`, `app/api/cron/`.
- **What was expected:** Assigned internal `StaffTask` items should be visible to employees, creatable from Lead Details, and trigger reminder notifications / `MISSED` status transitions.
- **What actually happens:** There is no `/employee/tasks` page, no `StaffTask` UI on `/admin/leads/[id]` or `/employee/leads/[id]`, no Google Sheets / `LeadActivity` sync for `StaffTask`, and **no cron/scheduler** delivering `FollowUp` or `StaffTask` reminders or marking `FollowUpStatus.MISSED`.
- **Impact:** Internal tasks assigned to employees have no employee-facing screen and no automated reminder delivery.
- **Recommended resolution:** Add `/employee/tasks`, surface linked `StaffTask` items on Lead Details, and add a reminder/overdue cron handler.

---

### Module D: Customer 360 & Dossier

#### D1. [CRITICAL] Customer Deduplication & Merging Completely Disconnected from PostgreSQL
- **What was inspected:** `app/actions/crm.ts:866-882`, `app/admin/deduplication/page.tsx`, `app/admin/customers/page.tsx`, `app/employee/customers/page.tsx`.
- **What was expected:** Deduplication should detect duplicate `prisma.customer` rows and merge their PostgreSQL `Lead`, `Quotation`, `Booking`, `FollowUp`, and `FlightHoldPNR` relations.
- **What actually happens:** `getPotentialDuplicatesAction` and `mergeCustomersAction` only read/mutate `crmRepo` (`crm_store.json`), completely ignoring PostgreSQL.
- **Impact:** Duplicate customers in Neon Postgres cannot be detected or merged from `/admin/deduplication`.
- **Recommended resolution:** Re-implement duplicate detection and transactional merging (`$transaction`) directly on Prisma `Customer` and related tables.

#### D2. [HIGH] `searchCustomersAction` Broken for Non-Numeric Queries & Excludes Merged Check
- **What was inspected:** `app/actions/crm-unified.ts:150-187`.
- **What was expected:** Searching `"Patel"` should filter customers by name/email/city and exclude merged subordinate records.
- **What actually happens:** `normalizedPhone: { contains: q.replace(/\D/g, '') }` evaluates to `{ contains: "" }` when `q` has no digits, matching **every** customer row in PostgreSQL. Also omits `mergedIntoCustomerId: null` filter and omits `_count` when `q` is empty.
- **Impact:** Name/email searches return all customers instead of matching ones.
- **Recommended resolution:** Only add the `normalizedPhone` condition when `digits.length > 0`, filter `mergedIntoCustomerId: null`, and standardize `_count`.

#### D3. [HIGH] Employee Customer 360 (`/employee/customers/[id]`) & `sendCustomerUpdateAction` Disconnected from Prisma
- **What was inspected:** `app/employee/customers/[id]/page.tsx:7-8, 55-68`, `app/actions/phase3.ts:206-341`.
- **What was expected:** Employee Customer 360 should show full Prisma customer history; `sendCustomerUpdateAction` should persist to `prisma.customerUpdate`.
- **What actually happens:** `/employee/customers/[id]` calls `getCustomerTimelineAction` (`crmRepo` only) and lacks Quotations, Bookings, PNRs, Documents, and Edit tabs. `sendCustomerUpdateAction` logs communications **only** to `crmRepo.logCommunication`, never to `prisma.customerUpdate`, so sent updates do not appear in Admin Customer 360 (`unified-crm-service.ts:268`).
- **Impact:** Employees cannot see real customer history; messages sent via Customer 360 vanish from the timeline.
- **Recommended resolution:** Wire `/employee/customers/[id]` to `getCustomer360Action` and persist `sendCustomerUpdateAction` to `prisma.customerUpdate`.

#### D4. [MEDIUM] Admin Customer 360: Ephemeral Notes, No Basic Info Edit, Missing Visa Docs, Stats Key Mismatch
- **What was inspected:** `app/admin/customers/[id]/page.tsx:178-189, 360, 651+`, `lib/crm/unified-crm-service.ts:183-195, 264, 532-538`.
- **What was expected:** Internal notes should persist to DB, staff should be able to edit basic customer details, and Visa documents should appear in Documents.
- **What actually happens:** `handleAddNote` only updates React state (`setNotes`, lost on refresh); `app/admin/customers/[id]` has no UI to edit `fullName`/`phoneNumber`/`email`/`city`; `stats?.confirmedBookings` mismatches `totalBookings`; `visaApplications` / `VisaDocument` are excluded from `getCustomer360Profile`.
- **Impact:** Notes are lost on reload and basic customer typos cannot be fixed from Customer 360.
- **Recommended resolution:** Persist customer notes to DB, add basic-info edit modal, fix `totalBookings` key, and include `visaApplications` in Customer 360.

---

### Module E: Quotations

#### E1. [CRITICAL] Employee Quotation Mutations (`/employee/quotations` & `[id]`) Operate Only on `crmRepo`
- **What was inspected:** `app/employee/quotations/page.tsx:6-7, 45-129`, `app/employee/quotations/[id]/page.tsx:6, 60-88`, `app/actions/phase3.ts:22-84`.
- **What was expected:** Employee quotation creation, status updates, email dispatch, and booking conversion should persist in PostgreSQL identically to `/admin/quotations`.
- **What actually happens:** `/employee/quotations` reads from Prisma (`crm.ts:887`) but imports `createQuotationAction`, `updateQuotationStatusAction`, and `convertQuotationToBookingAction` from `phase3.ts` (`crmRepo` only!). `/employee/quotations/[id]` calls `sendCustomerUpdateAction` (`phase3.ts`) instead of `sendQuotationEmailAction` (`quotations.ts`), so no PDF is attached and no `QuotationSnapshot` / `QuotationEmailLog` is saved in Prisma.
- **Impact:** Employees cannot convert Prisma quotations to bookings, cannot update Prisma quotation statuses, and their quotation emails lack PDF attachments.
- **Recommended resolution:** Point `/employee/quotations` and `/employee/quotations/[id]` to `app/actions/quotations.ts` and Prisma-backed booking conversion.

#### E2. [CRITICAL] `updateQuotationDraftAction` Fails on Prisma-Only Quotations & Lacks Flight Support / UI
- **What was inspected:** `app/actions/quotations.ts:482-609`, `app/admin/quotations/[id]/page.tsx`.
- **What was expected:** Draft quotations (Tour Package, Hotel, and Flight) should be editable after creation and persist all fields to Prisma.
- **What actually happens:** `updateQuotationDraftAction` starts with `crmRepo.getQuotationById(id)` (failing on Prisma-only records), has no `flightDetails` support, omits `flightDetailsJson`, `taxAmountInr`, `discountAmountInr`, `termsAndConditions`, `itineraryJson`, `hotelDetailsJson`, and `validUntil` in its Prisma `updateMany`, and is **unused in any UI component**.
- **Impact:** Once a draft quotation is created, staff cannot edit it in place (must duplicate or create a revision).
- **Recommended resolution:** Rewrite `updateQuotationDraftAction` against Prisma (`loadQuotationFull` + `prisma.quotation.update` including `flightDetailsJson`) and add an Edit Draft route/UI.

#### E3. [HIGH] `createQuotationAction` Empty-Phone Customer Match & Split Customer IDs
- **What was inspected:** `app/actions/quotations.ts:233-293`.
- **What was expected:** Customer matching should skip empty phone strings and keep a single Customer ID.
- **What actually happens:** `{ phoneNumber: { contains: payload.customerPhone.trim().slice(-10) } }` matches the first customer in DB if `customerPhone` is empty, and creates a `cust-...` ID in `crmRepo` vs. a UUID in Prisma.
- **Impact:** Risk of attaching a quotation to the wrong customer when phone is blank.
- **Recommended resolution:** Guard `slice(-10)` on `digits.length >= 6` and always resolve/create the Prisma Customer UUID first.

#### E4. [MEDIUM] Revisions/Duplicates Omit `QuotationLineItem` Rows & Public Page Has No Server Acceptance
- **What was inspected:** `app/actions/quotations.ts:637-784`, `app/quotation/[id]/page.tsx:47-54`, `app/employee/quotations/[id]/page.tsx:107-113`.
- **What actually happens:** Revisions/duplicates save `lineItems` inside `pricingSnapshotJson` without creating `QuotationLineItem` rows, and revisions don't mark parent `SUPERSEDED`. Public `/quotation/[id]` "Confirm Booking" only opens WhatsApp instead of updating DB status. `/employee/quotations/[id]` still has hardcoded HDFC bank details in its WhatsApp message (`line 107-113`).

#### Verified Working in Module E
- Admin Flight/Package/Hotel quotation creation (`/admin/quotations/create` -> `app/actions/quotations.ts`), DB-unique `VH-QUO-YYYYMM-XXXX` numbering, `generateQuotationPdf` (`lib/quotations/pdf-generator.ts`), `/api/quotations/[id]/pdf`, multi-PDF supplier attachments (`/api/quotations/[id]/attachments` + `/api/quotations/attachments/[token]`), `sendQuotationEmailAction` (Resend + PDF + selected attachments), Admin Dossier (`/admin/quotations/[id]`), Employee Preview (`/employee/quotations/[id]`), and Public Preview (`/quotation/[id]`) all read from Prisma and render Flight options/segments cleanly.

---

### Module F: Booking & Operations

#### F1. [CRITICAL] Split-Brain Bookings & Missing Prisma Persistence in `phase3.ts`
- **What was inspected:** `app/actions/phase3.ts:22-200, 316-354`, `app/api/crm/bookings/route.ts:4-7`.
- **What was expected:** All booking creation, status updates, payment recording, refunds, and listing should use Neon PostgreSQL (`prisma.booking`, `prisma.paymentRecord`).
- **What actually happens:** All booking/payment actions in `phase3.ts` read/write **only** `crmRepo`. Meanwhile, `convertLeadToBookingAction` (`crm-unified.ts`) writes to `prisma.booking`. Thus the 2 `CONFIRMED` bookings in staging PostgreSQL are **invisible** to `/admin/bookings`, `/employee/bookings`, `/admin/payments`, and `/admin/invoices`.
- **Impact:** Operations, Payments, and Invoices pages cannot see or manage real PostgreSQL bookings.
- **Recommended resolution:** Migrate all `phase3.ts` booking/payment/service actions to Prisma (`prisma.booking`, `prisma.paymentRecord`, `prisma.bookingServiceComponent`).

#### F2. [HIGH] Broken `/admin/bookings/[id]` Detail Page & Broken `/admin/payments` + `/admin/invoices` Totals
- **What was inspected:** `app/admin/bookings/[id]/page.tsx:44-58, 110-118`, `app/admin/payments/page.tsx:53-81`, `app/admin/bookings/page.tsx:94`, `app/admin/invoices/page.tsx:44-46`.
- **What was expected:** Booking details should unwrap `res.booking`, and payment/invoice ledgers should read `paidAmountInr` and joined `payments`.
- **What actually happens:**
  1. `app/admin/bookings/[id]/page.tsx:47` assigns `{ success, booking, services, payments, customer }` directly to `booking` (`setBooking(data)`), rendering `Booking undefined` and `Invalid Date`.
  2. `/admin/payments`, `/admin/bookings`, and `/admin/invoices` read `b.paidAmount` (which is `undefined`; the property is `paidAmountInr`) and `b.payments` (not joined by `getBookingsAction`), resulting in `₹0` collected and empty payment lists.
- **Impact:** Booking detail page and Payment/Invoice totals are unusable.
- **Recommended resolution:** Unwrap `data.booking` in `/admin/bookings/[id]` and return `payments` + `paidAmountInr` from Prisma queries.

#### F3. [MEDIUM] Failed 24-Hour Passenger Departure Reminders Never Retried
- **What was inspected:** `app/actions/flight-holds.ts:1235-1361`.
- **What actually happens:** `runFlightHoldSchedulerAction` queries `PassengerNotification` with `where: { status: 'PENDING' }` only. Failed notifications (`status: 'FAILED'`) increment `retryCount` but are never picked up for retry.

#### Verified Working in Module F
- **Flight Hold & PNR Workflows (`app/actions/flight-holds.ts`, `/admin/bookings/flights/*`, `/api/tickets/download/[token]`):** Reads/writes directly to Neon Postgres (`FlightHoldPNR`, `FlightHoldActionHistory`, `FlightHoldExtension`, `FlightHoldReminder`, `FlightTicketDocument`, `PassengerNotification`), with 14 PNRs, 15 reminders, 2 ticket PDFs, and 6 passenger notifications verified in staging DB.

---

### Module G: Integrations & Automation

#### G1. [CRITICAL] WhatsApp Webhook Signature & Cron Endpoints Fail Open When Secrets Are Missing
- **What was inspected:** `lib/whatsapp/webhook-handler.ts:36-61`, `app/api/cron/flight-hold-reminders/route.ts:8-17`, `app/api/cron/monthly-lead-report/route.ts:8-16`.
- **What was expected:** Missing `WHATSAPP_APP_SECRET` or `CRON_SECRET` must reject requests (`401`/`500` fail-closed).
- **What actually happens:** `verifyMetaWebhookSignature` returns `{ valid: true }` when `!appSecret`; `getWebhookVerifyToken` falls back to `'varni_meta_webhook_secret_2026'`; both cron routes execute unauthenticated if `!process.env.CRON_SECRET` (and accept `?secret=` in URL query strings).
- **Impact:** Unauthenticated attackers can forge WhatsApp webhook events or trigger cron jobs if env vars are unset.
- **Recommended resolution:** Fail closed (`500`/`401`) whenever `WHATSAPP_APP_SECRET` or `CRON_SECRET` is missing, and remove query-string `?secret=` support.

#### G2. [HIGH] Email & WhatsApp Communication Ledger Pages Always Render Empty
- **What was inspected:** `app/admin/communications/emails/page.tsx:26-27`, `app/admin/communications/whatsapp/page.tsx:26-27`, `app/actions/phase3.ts:325-332`, `app/api/crm/communications/route.ts:4-7`.
- **What was expected:** Communication ledgers should display all sent emails and WhatsApp messages from PostgreSQL.
- **What actually happens:** Both UI pages check `Array.isArray(data)` on `{ success: true, logs }` (always `false`, rendering 0 rows), and `getCommunicationsAction` only queries `crmRepo`, missing `QuotationEmailLog`, `PassengerNotification`, and `WhatsAppMessage`.
- **Impact:** Staff cannot audit sent emails or WhatsApp logs from `/admin/communications/*`.
- **Recommended resolution:** Unwrap `data.logs` and query Prisma communication tables.

#### G3. [MEDIUM] Fake Email Settings Test Ping, `crmRepo`-Only Google Sheets Reconcile, & Unescaped Email HTML
- **What was inspected:** `app/admin/settings/email/page.tsx:20-39`, `lib/integrations/google-sheets.ts:156-237, 948-1013`, `lib/integrations/email-service.ts:127-155, 284-298, 524-548`.
- **What actually happens:**
  1. Email Settings "Test Connection" uses `setTimeout(..., 1000)` and fakes success without calling Resend.
  2. `googleSheetsSync.reconcileFullWorkbook()` and `processSyncJob()` read `crmRepo`, missing all Chatbot/WhatsApp/Manual/Prisma records, and `computeBusinessSummary` ignores modern pipeline stages (`NEW`, `CONTACTED`, `QUOTED`, `WON`, `LOST`).
  3. Email HTML templates interpolate customer names/messages without HTML escaping.

---

### Module H: Security & Access Control

#### H1. [CRITICAL] Hardcoded `SUPER_ADMIN` Fallback in `crm-unified.ts` & `flight-holds.ts` + Zero Auth in Business Server Actions
- **What was inspected:** `app/actions/crm-unified.ts:48-89`, `app/actions/flight-holds.ts:42-107`, `app/actions/phase3.ts`, `app/actions/quotations.ts`, `app/actions/visa.ts`, `app/actions/google-sheets.ts`.
- **What was expected:** Every protected Server Action should call `requireAuth()` / `requirePermission()` from `lib/auth/rbac.ts`, verify `expiresAt > new Date()` and `user.status === 'ACTIVE'`, and reject unauthenticated callers.
- **What actually happens:**
  - `getStaffUserContext()` (`crm-unified.ts:83-88`) and `getStaffUser()` (`flight-holds.ts:79-96`) fall back to a `SUPER_ADMIN` user when no cookie exists, and do not check `session.expiresAt` or `user.status === 'DISABLED'`.
  - `phase3.ts`, `quotations.ts`, `visa.ts`, and `google-sheets.ts` have **zero** session validation and trust client-supplied `actorId`.
- **Impact:** Complete privilege escalation / unauthenticated access to all CRM, PNR, quotation, visa, and Sheets server actions.
- **Recommended resolution:** Enforce `requireAuth()` / `requirePermission()` from `lib/auth/rbac.ts` across all business Server Actions and remove all `SUPER_ADMIN` fallbacks.

#### H2. [CRITICAL] Unauthenticated `/api/*` Endpoints Exposing Sensitive CRM & Customer PII
- **What was inspected:** `app/api/crm/bookings/route.ts:4-7`, `app/api/crm/communications/route.ts:4-7`, `app/api/quotations/[id]/pdf/route.ts:15-194`, `middleware.ts:34-68`.
- **What was expected:** Internal CRM APIs should require authenticated staff sessions (or signed customer tokens for public PDFs); middleware should validate tokens or protect `/api/*`.
- **What actually happens:**
  - `GET /api/crm/bookings` and `GET /api/crm/communications` dump all bookings and customer communications without authentication.
  - `GET /api/quotations/[id]/pdf` streams any customer's quotation PDF (name, phone, email, city, pricing) by ID or enumerable `VH-QUO-YYYYMM-XXXX` reference without auth.
  - `middleware.ts` only checks that `varni.session_token` cookie is non-empty (dummy value `1` passes) and excludes `/api/*`.
- **Recommended resolution:** Require `getSessionUser()` on `/api/crm/*`, add an unguessable token or session check to `/api/quotations/[id]/pdf` (matching `/api/quotations/attachments/[token]`), and validate sessions server-side.

#### H3. [CRITICAL] Hardcoded Cryptographic Fallbacks & Plaintext Legacy Credentials
- **What was inspected:** `lib/auth/session.ts:4-102`, `lib/auth/better-auth.ts:13`, `lib/auth/crypto.ts:9-12, 90`.
- **What actually happens:** Plaintext staff passwords and static salt `'VARNI_HOLIDAYS_SALT_2026'` in `session.ts`; hardcoded fallback secrets in `better-auth.ts` and `crypto.ts` (AES-256-GCM TOTP encryption); unguarded `timingSafeEqual` buffer length in `crypto.ts:90` (throws `RangeError` on non-64-char hashes).
- **Recommended resolution:** Remove hardcoded secret fallbacks (throw if env vars missing in production), remove plaintext passwords from `session.ts`, and guard `Buffer.length` before `timingSafeEqual`.

#### H4. [MEDIUM] Missing Rate Limiting on Public & Document Endpoints
- **What was inspected:** `app/api/enquiries/route.ts`, `app/api/quotations/[id]/pdf/route.ts`, `app/api/tickets/download/[token]/route.ts`, `app/api/quotations/attachments/[token]/route.ts`.
- **What actually happens:** `checkRateLimit` (`lib/auth/rate-limit.ts`) is only used on login/MFA, not on enquiry submission or PDF/token endpoints.

---

## 4. Working Functionality with Evidence

1. **Authentication & RBAC Core (`lib/auth/rbac.ts`, `app/actions/auth.ts`):** `getSessionUser()`, `requireAuth()`, `requirePermission()`, `requireRole()`, TOTP MFA, and `SecurityAuditLog` (236 events in staging DB) are properly implemented and enforced on login/user-management actions.
2. **Website Flight / Package / Visa / Insurance Core Capture (`app/actions/enquiries.ts`):** Successfully captured 13 `WEBSITE_FLIGHT_FORM` leads, 2 `WEBSITE_CHATBOT` leads, and 1 `WEBSITE_PACKAGE_PAGE` lead in staging PostgreSQL.
3. **Admin Flight, Package & Hotel Quotation Creation, PDF & Email (`app/actions/quotations.ts`, `lib/quotations/pdf-generator.ts`, `app/api/quotations/[id]/attachments/route.ts`):** Persists to Neon Postgres with DB-unique `VH-QUO-YYYYMM-XXXX`, generates branded multi-option PDFs, validates/stores private PDF attachments (`%PDF-`, 10MB max, 32-byte tokens), and sends via Resend.
4. **Flight Hold & PNR Operations (`app/actions/flight-holds.ts`, `/admin/bookings/flights/*`, `/api/tickets/download/[token]`):** Full Prisma persistence across 14 PNRs, 15 reminders, 2 ticket PDFs, and 6 passenger notifications (`EMAIL SENT`, `WHATSAPP DELIVERED`).
5. **Admin Customer 360° Quotations & Flight Hold Views (`lib/crm/unified-crm-service.ts`):** Accurately aggregates Prisma `leads`, `quotations`, `followUps`, `staffTasks`, and `flightHolds` for a customer.

---

## 5. Summary Tables: Broken, Incomplete, Disconnected, & Data Risks

### Broken Functionality (Verified)
- Hotel enquiry form (`app/hotels/page.tsx` -> `POST /api/enquiries`): 400 error + fake `HTL-` ref.
- `QuickActionModal` enquiries (`components/admin/QuickActionModal.tsx`): wrong schema keys + swallowed errors.
- `searchCustomersAction` (`app/actions/crm-unified.ts:168`): `normalizedPhone: { contains: "" }` returns all customers on non-numeric searches.
- `/admin/bookings/[id]` (`app/admin/bookings/[id]/page.tsx:47`): unwrapping bug (`Booking undefined`).
- `/admin/payments`, `/admin/bookings`, `/admin/invoices` totals: `paidAmount` vs `paidAmountInr` + missing `payments` join (`₹0` collected).
- `/admin/communications/emails` & `/whatsapp`: `Array.isArray(data)` on `{ success, logs }` always empty.

### Incomplete Functionality (Verified)
- `updateQuotationDraftAction` (`app/actions/quotations.ts:482`): no UI, no `flightDetailsJson` support, fails on Prisma-only quotes.
- Public `/quotation/[id]` acceptance: WhatsApp link only, no DB status transition.
- `StaffTask`: no `/employee/tasks` UI, no Lead Detail integration, no reminder/overdue cron.
- `FollowUp`: no automated reminder delivery, no `MISSED` status transition, no reassignment action, missing create/reschedule/cancel in `/employee/follow-ups`.
- Admin Customer 360: internal notes are local React state only; no basic-info edit form; Visa docs omitted.
- Email Settings "Test Connection" (`app/admin/settings/email/page.tsx`): simulated `setTimeout` ping.
- Failed 24h departure reminders (`flight-holds.ts:1237`): never retried.

### Disconnected Integrations & Data Consistency Risks
- **Split-Brain `crmRepo` vs Prisma:** `phase3.ts` (bookings, payments, employee quotes, `sendCustomerUpdateAction`), `crm.ts` (deduplication, `QuickActionModal` follow-ups, Calendar, Employee Reports), and `google-sheets.ts` (`reconcileFullWorkbook`, `processSyncJob`) still read/write `crmRepo` (`crm_store.json`), completely blind to PostgreSQL records.
- **Unused Tables:** `WhatsAppConversation` / `WhatsAppMessage` (`schema.prisma:1491-1550`) are bypassed by inbound WhatsApp handler (which uses `InboxConversation`), except status updates still query `WhatsAppMessage`.
- **Customer Matching Gaps:** `enquiries.ts` matches by `normalizedPhone` only (ignoring email) and doesn't flag `duplicateWarning` in Prisma; `createQuotationAction` matches first customer on empty phone.

---

## 6. Severity Classification Summary

| Severity | Count | Key Findings |
| :--- | :---: | :--- |
| **CRITICAL** | 11 | Hotel form fake IDs (A1); Hardcoded FK user IDs (A2); QuickActionModal wrong keys (A3); `/employee/leads` no role isolation + legacy stages (B1); Follow-up `crmRepo` vs Prisma split (C1); Deduplication `crmRepo`-only (D1); Employee quotation mutations `crmRepo`-only (E1); `updateQuotationDraftAction` broken/no Flight support (E2); `phase3.ts` bookings/payments `crmRepo`-only (F1); WhatsApp/Cron fail-open secrets (G1); `SUPER_ADMIN` fallback + unauthenticated Server Actions & `/api/crm/*` + hardcoded auth secrets (H1, H2, H3) |
| **HIGH** | 8 | Dual-store enquiry split & non-Kerala overwrite (A4); Inbox search overwrites `SALES_EXECUTIVE` filter (B2); Lead conversion `CONFIRMED` with ₹0 paid (B3); `/employee/follow-ups` race + `referenceId` orphan bug (C2); `StaffTask` missing from Employee/Lead UI (C3); `searchCustomersAction` empty-digit bug (D2); Employee Customer 360 & `sendCustomerUpdateAction` `crmRepo`-only (D3); `createQuotationAction` empty-phone match (E3); `/admin/bookings/[id]` & `/payments` broken (F2); Email/WhatsApp log pages always empty (G2) |
| **MEDIUM** | 7 | `enquirySubmitter` double-submit (A4); WhatsApp repeat/BSUID & no social webhooks (A); Split `crm.ts`/`crm-unified.ts` in lead detail (B); No `FollowUp` reminder cron / `MISSED` transition (C); Customer 360 ephemeral notes & missing Visa docs (D4); Revision/duplicate `QuotationLineItem` omission & hardcoded bank details (E4); Failed departure reminder retry (F3); Fake email test ping, stale Google Sheets reconcile, unescaped email HTML (G3); Missing API rate limiting (H4) |
| **LOW** | 1 | Public `/quotation/[id]` lacks server-side acceptance button (F) |

---

## 7. Dependencies & Recommended Implementation Order

Fix in **5 strict phases** to eliminate security exposure first, then unify persistence on Neon PostgreSQL before fixing downstream UIs:

1. **Phase 1 — Security & Fail-Closed Guardrails (Immediate):**
   - Remove `SUPER_ADMIN` fallbacks in `crm-unified.ts` and `flight-holds.ts`; enforce `requireAuth()` / `requirePermission()` across `crm-unified.ts`, `flight-holds.ts`, `phase3.ts`, `quotations.ts`, `visa.ts`, and `google-sheets.ts`.
   - Check `expiresAt > new Date()` and `user.status === 'ACTIVE'` in all session lookups.
   - Lock down `/api/crm/bookings`, `/api/crm/communications`, and `/api/quotations/[id]/pdf` (token or staff auth); make WhatsApp webhook & Cron routes fail closed when secrets are unset; remove hardcoded auth secrets and guard `timingSafeEqual`.
2. **Phase 2 — Retire `crmRepo` Split-Brain (Single Source of Truth = Neon PostgreSQL):**
   - Migrate `phase3.ts` (bookings, payments, services, `sendCustomerUpdateAction`, employee quotation mutations), `crm.ts` (deduplication/merge, `getFollowUpsAction`, `createFollowUpAction`, `getCustomerTimelineAction`), `QuickActionModal`, Calendar, Employee Reports, and `google-sheets.ts` (`reconcileFullWorkbook`, `processSyncJob`) to **Prisma**.
3. **Phase 3 — Fix Broken Enquiry, Lead, Follow-Up & Task Flows:**
   - Implement `HOTEL` & `CUSTOM_HOLIDAY` in `/api/enquiries` + `app/hotels/page.tsx` (remove fake IDs); fix `QuickActionModal` keys; resolve valid staff UUIDs dynamically; fix non-Kerala package overwrite; switch `/employee/leads` to `getUnifiedLeadsAction` + standard stages; fix `getInboxConversationsList` `AND`/`OR` search; fix `/employee/follow-ups` race and `lead.id` UUID passing; add `/employee/tasks` and `StaffTask` Lead integration.
4. **Phase 4 — Fix Quotations, Bookings, Payments & Communication Ledgers:**
   - Fix `updateQuotationDraftAction` (Prisma + `flightDetailsJson` + Edit UI); fix `/admin/bookings/[id]` unwrapping; fix `/admin/payments`, `/admin/bookings`, `/admin/invoices` (`paidAmountInr` + joined payments); fix `/admin/communications/emails` & `/whatsapp` (`data.logs` + Prisma tables); fix `searchCustomersAction` empty-digit bug; persist Customer 360 internal notes & basic-info edit.
5. **Phase 5 — Reliability, Retries & Hardening:**
   - Add automated retry for `FAILED` `PassengerNotification`s, add `FollowUp`/`StaffTask` reminder cron, HTML-escape email templates, replace fake Email Test Ping with real Resend check, and add rate limiting to public/token routes.

---

## 8. Testing Requirements for Each Fix

- **Security (Phase 1):** Automated unauthenticated `fetch` / Server Action tests asserting `401 Unauthorized` on `/api/crm/*`, `/api/quotations/[id]/pdf` (without token), `/api/cron/*` (without `CRON_SECRET`), `/api/webhooks/whatsapp` (without valid HMAC), and unauthenticated Server Actions; role-isolation test confirming `SALES_EXECUTIVE` cannot read another agent's leads even when `search` is provided.
- **Enquiry & Leads (Phase 3):** Integration test submitting Hotel, Flight, Non-Kerala Package, Visa, Custom Holiday, and Chatbot enquiries and asserting real rows exist in `prisma.lead` + `prisma.customer` with valid `assignedUserId` and zero fake client IDs.
- **Follow-Ups & Tasks (Phase 2–3):** Cross-screen test creating a follow-up in `QuickActionModal` and Lead Detail (`referenceId` URL) and verifying it appears in `/admin/follow-ups`, `/employee/follow-ups`, Operations Calendar, Employee Reports, and Customer 360°.
- **Customer 360 & Deduplication (Phase 2–4):** Test merging two Prisma duplicate customers in `/admin/deduplication` and verifying all `Lead`, `Quotation`, `Booking`, `FollowUp`, and `FlightHoldPNR` records transfer transactionally; verify `searchCustomersAction("Patel")` does not return non-matching rows.
- **Quotations, Bookings & Payments (Phase 2–4):** Test creating & editing a Flight Quotation draft, converting a Prisma quotation to a booking from `/employee/quotations`, recording a `PaymentRecord` in Prisma, and verifying `/admin/bookings/[id]`, `/admin/payments`, `/admin/invoices`, and `/admin/communications/emails` display exact live figures.

---

## 9. Scope Notes: Verified vs. Suspected vs. Not Tested at Runtime

- **Verified Bugs:** All findings in Sections 3–5 were directly verified in source files (`app/`, `lib/`, `components/`, `prisma/schema.prisma`, `middleware.ts`) and cross-checked against read-only PostgreSQL counts/groupings.
- **Not Tested at Runtime (Strict Read-Only Rule):** Live Resend email delivery, live Meta WhatsApp Cloud API delivery, live Google Apps Script webhook HTTP responses, and Vercel production/staging env var values (`WHATSAPP_APP_SECRET`, `CRON_SECRET`, `BETTER_AUTH_SECRET`, `RESEND_API_KEY`) were not mutated or invoked during this read-only audit.
