import { google } from 'googleapis';
import { prisma } from '../prisma';
import { crmRepo } from '../crm/store';
import { SyncJobRecord, GoogleSheetsConfig } from '../crm/types';
import { DEFAULT_USERS } from '../auth/session';

export const NEW_GOOGLE_SHEET_ID = '1tgaAWXlJ6QEw-RTrF02N7h_vhr1bTNwb68-WxOA1N0U';

// Tab Headers defined strictly in accordance with Phase 2.1 SRS
export const ALL_LEADS_HEADERS = [
  'Lead ID',
  'Enquiry Date',
  'Customer Name',
  'Phone Number',
  'Email',
  'Service Category',
  'Destination / Package',
  'Travel Date',
  'Lead Stage',
  'Priority',
  'Assigned Employee',
  'Last Contacted Date',
  'Next Follow-Up',
  'Updated Timestamp',
  'Package ID',
  'Departure Date',
  'Hotel Option',
  'Selected Hotels',
  'Adults',
  'Children',
  'Price Per Person (INR)',
  'Estimated Total (INR)',
];

export const QUOTATIONS_HEADERS = [
  'Quotation Reference',
  'Lead Reference',
  'Customer Name',
  'Phone Number',
  'Proposal Title',
  'Total Amount (INR)',
  'Status',
  'Valid Until',
  'Created By',
  'Created Date',
];

export const FOLLOW_UPS_HEADERS = [
  'Follow-up ID',
  'Lead ID',
  'Customer',
  'Assigned Employee',
  'Due Date',
  'Follow-up Status',
  'Completion Timestamp',
];

export const BOOKINGS_HEADERS = [
  'Booking Reference',
  'Customer',
  'Service Category',
  'Related Lead ID',
  'Assigned Employee',
  'Travel Dates',
  'Booking Status',
  'Booking Creation Date',
];

// In-Memory Simulated Google Sheets State for offline development / test environments
interface SimulatedSheet {
  headers: string[];
  rows: Array<Record<string, any>>;
}

class SimulatedGoogleSheetsStore {
  public tabs: {
    ALL_LEADS: SimulatedSheet;
    QUOTATIONS: SimulatedSheet;
    FOLLOW_UPS: SimulatedSheet;
    BOOKINGS: SimulatedSheet;
    BUSINESS_SUMMARY: Array<Array<string | number>>;
  } = {
    ALL_LEADS: { headers: ALL_LEADS_HEADERS, rows: [] },
    QUOTATIONS: { headers: QUOTATIONS_HEADERS, rows: [] },
    FOLLOW_UPS: { headers: FOLLOW_UPS_HEADERS, rows: [] },
    BOOKINGS: { headers: BOOKINGS_HEADERS, rows: [] },
    BUSINESS_SUMMARY: [],
  };

  public reset() {
    this.tabs.ALL_LEADS.rows = [];
    this.tabs.QUOTATIONS.rows = [];
    this.tabs.FOLLOW_UPS.rows = [];
    this.tabs.BOOKINGS.rows = [];
    this.tabs.BUSINESS_SUMMARY = [];
  }
}

export const simulatedSheets = new SimulatedGoogleSheetsStore();

// ----------------------------------------------------
// GOOGLE SHEETS API CLIENT & SYNCHRONIZATION ENGINE
// ----------------------------------------------------

export class GoogleSheetsSyncEngine {
  private getAuthClient() {
    const clientEmail = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL;
    const privateKey = process.env.GOOGLE_PRIVATE_KEY
      ? process.env.GOOGLE_PRIVATE_KEY.replace(/\\n/g, '\n')
      : undefined;

    if (!clientEmail || !privateKey) {
      return null;
    }

    try {
      return new google.auth.JWT({
        email: clientEmail,
        key: privateKey,
        scopes: ['https://www.googleapis.com/auth/spreadsheets'],
      });
    } catch (e) {
      console.warn('Failed to construct Google Sheets JWT client:', e);
      return null;
    }
  }

  public isLiveCredentialsConfigured(): boolean {
    const config = crmRepo.getGoogleSheetsConfig();
    return !!(
      (process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL && process.env.GOOGLE_PRIVATE_KEY) ||
      process.env.GOOGLE_SHEETS_WEBHOOK_URL ||
      config.webhookUrl
    );
  }

  private async sendWebhookRequest(payload: any): Promise<boolean> {
    const config = crmRepo.getGoogleSheetsConfig();
    const webhookUrl = process.env.GOOGLE_SHEETS_WEBHOOK_URL || config.webhookUrl;
    if (!webhookUrl) return false;
    try {
      const res = await fetch(webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      return res.ok;
    } catch (e: any) {
      console.warn('Google Sheets Webhook sync error:', e.message);
      return false;
    }
  }

  /**
   * Reconciles all tabs from the database in a full batch sync.
   */
  public async reconcileFullWorkbook(): Promise<{
    success: boolean;
    syncedLeads: number;
    syncedQuotations: number;
    syncedFollowUps: number;
    syncedBookings: number;
    error?: string;
  }> {
    const config = crmRepo.getGoogleSheetsConfig();
    const [leads, quotations, followUps, bookings] = await Promise.all([
      prisma.lead.findMany({
        include: {
          customer: true,
          assignedTo: true,
          packageDetail: true,
          followUps: {
            where: { status: 'PENDING' },
            orderBy: { dueDate: 'asc' },
            take: 1,
          },
        },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.quotation.findMany({
        include: {
          customer: true,
          lead: true,
          createdByUser: true,
        },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.followUp.findMany({
        include: {
          lead: { include: { customer: true } },
          user: true,
        },
        orderBy: { dueDate: 'desc' },
      }),
      prisma.booking.findMany({
        include: {
          customer: true,
          lead: true,
          managedBy: true,
        },
        orderBy: { createdAt: 'desc' },
      }),
    ]);
    const summary = await this.computeBusinessSummary();

    const formattedLeads = leads.map((l) => ({
      leadId: l.referenceId || l.id,
      enquiryDate: l.createdAt.toISOString(),
      customerName: l.customer?.fullName || 'Guest',
      phoneNumber: l.customer?.phoneNumber || '',
      email: l.customer?.email || '',
      serviceCategory: l.serviceType,
      destinationOrPackage: l.destination || l.title || '',
      travelDate: l.travelStartDate ? l.travelStartDate.toISOString().split('T')[0] : 'Flexible',
      stage: l.stage,
      priority: l.priorityLevel,
      assignedEmployee: l.assignedTo?.fullName || 'Unassigned',
      lastContactedDate: l.updatedAt.toISOString(),
      nextFollowUp: l.followUps?.[0]?.dueDate ? l.followUps[0].dueDate.toISOString() : '',
      updatedAt: l.updatedAt.toISOString(),
      packageId: (l.packageDetail?.priceSnapshotJson as any)?.packageId || '',
      departureDate: l.packageDetail?.preferredTravelDate ? l.packageDetail.preferredTravelDate.toISOString().split('T')[0] : '',
      hotelOption: l.packageDetail?.variantName || '',
      selectedHotels: l.packageDetail?.preferredHotelCategory || '',
      adultsCount: l.packageDetail?.adultsCount ?? '',
      childrenCount: l.packageDetail ? (l.packageDetail.childrenWithBedCount + l.packageDetail.childrenNoBedCount) : '',
      pricePerPerson: l.packageDetail?.quotedUnitPriceInr ? Number(l.packageDetail.quotedUnitPriceInr) : '',
      estimatedTotal: l.packageDetail?.quotedTotalPriceInr ? Number(l.packageDetail.quotedTotalPriceInr) : '',
    }));

    const formattedQuotations = quotations.map((q) => ({
      quotationReference: q.quotationReference || q.id,
      leadReference: q.lead?.referenceId || q.leadId || '',
      customerName: q.customer?.fullName || 'Guest',
      customerPhone: q.customer?.phoneNumber || '',
      title: q.title,
      totalAmount: Number(q.totalAmountInr || 0),
      status: q.status,
      validUntil: q.validUntil ? q.validUntil.toISOString().split('T')[0] : '',
      createdBy: q.createdByUser?.fullName || 'Staff',
      createdAt: q.createdAt.toISOString(),
    }));

    const formattedFollowUps = followUps.map((f) => ({
      followUpId: f.id,
      leadId: f.lead?.referenceId || f.leadId || '',
      customer: f.lead?.customer?.fullName || 'Guest',
      assignedEmployee: f.user?.fullName || 'Unassigned',
      dueDate: f.dueDate.toISOString(),
      status: f.status,
      completionTimestamp: f.completedAt ? f.completedAt.toISOString() : '',
    }));

    const formattedBookings = bookings.map((b) => ({
      bookingReference: b.bookingReference || b.id,
      customer: b.customer?.fullName || 'Guest',
      serviceCategory: b.lead?.serviceType || 'PACKAGE',
      relatedLeadId: b.lead?.referenceId || b.leadId || '',
      assignedEmployee: b.managedBy?.fullName || 'Unassigned',
      travelDates: b.travelStartDate ? b.travelStartDate.toISOString().split('T')[0] : 'TBD',
      bookingStatus: b.status,
      bookingCreationDate: b.createdAt.toISOString(),
    }));

    // Prepare rows for all tabs
    const leadsRows = [
      ALL_LEADS_HEADERS,
      ...formattedLeads.map((row) => [
        row.leadId,
        row.enquiryDate,
        row.customerName,
        row.phoneNumber,
        row.email,
        row.serviceCategory,
        row.destinationOrPackage,
        row.travelDate,
        row.stage,
        row.priority,
        row.assignedEmployee,
        row.lastContactedDate,
        row.nextFollowUp,
        row.updatedAt,
        row.packageId,
        row.departureDate,
        row.hotelOption,
        row.selectedHotels,
        row.adultsCount,
        row.childrenCount,
        row.pricePerPerson,
        row.estimatedTotal,
      ]),
    ];

    const quotationRows = [
      QUOTATIONS_HEADERS,
      ...formattedQuotations.map((row) => [
        row.quotationReference,
        row.leadReference,
        row.customerName,
        row.customerPhone,
        row.title,
        row.totalAmount,
        row.status,
        row.validUntil,
        row.createdBy,
        row.createdAt,
      ]),
    ];

    const followUpRows = [
      FOLLOW_UPS_HEADERS,
      ...formattedFollowUps.map((row) => [
        row.followUpId,
        row.leadId,
        row.customer,
        row.assignedEmployee,
        row.dueDate,
        row.status,
        row.completionTimestamp,
      ]),
    ];

    const bookingRows = [
      BOOKINGS_HEADERS,
      ...formattedBookings.map((row) => [
        row.bookingReference,
        row.customer,
        row.serviceCategory,
        row.relatedLeadId,
        row.assignedEmployee,
        row.travelDates,
        row.bookingStatus,
        row.bookingCreationDate,
      ]),
    ];

    // 1. Live Google Sheets API sync if service account credentials configured
    const auth = this.getAuthClient();
    if (auth && config.spreadsheetId) {
      try {
        const sheets = google.sheets({ version: 'v4', auth });

        // Ensure tabs exist
        await this.ensureSheetTabsExist(sheets, config.spreadsheetId);

        // A. ALL_LEADS
        await sheets.spreadsheets.values.update({
          spreadsheetId: config.spreadsheetId,
          range: 'ALL_LEADS!A1:N',
          valueInputOption: 'USER_ENTERED',
          requestBody: { values: leadsRows },
        });

        // B. QUOTATIONS
        await sheets.spreadsheets.values.update({
          spreadsheetId: config.spreadsheetId,
          range: 'QUOTATIONS!A1:J',
          valueInputOption: 'USER_ENTERED',
          requestBody: { values: quotationRows },
        });

        // C. FOLLOW_UPS
        await sheets.spreadsheets.values.update({
          spreadsheetId: config.spreadsheetId,
          range: 'FOLLOW_UPS!A1:G',
          valueInputOption: 'USER_ENTERED',
          requestBody: { values: followUpRows },
        });

        // D. BOOKINGS
        await sheets.spreadsheets.values.update({
          spreadsheetId: config.spreadsheetId,
          range: 'BOOKINGS!A1:H',
          valueInputOption: 'USER_ENTERED',
          requestBody: { values: bookingRows },
        });

        // E. BUSINESS_SUMMARY
        await sheets.spreadsheets.values.update({
          spreadsheetId: config.spreadsheetId,
          range: 'BUSINESS_SUMMARY!A1:E',
          valueInputOption: 'USER_ENTERED',
          requestBody: { values: summary },
        });

        crmRepo.updateGoogleSheetsConfig({
          status: 'CONNECTED',
          lastSuccessfulSyncAt: new Date().toISOString(),
          lastSyncError: null,
          totalSyncedEvents: config.totalSyncedEvents + 1,
        });

        return {
          success: true,
          syncedLeads: leads.length,
          syncedQuotations: quotations.length,
          syncedFollowUps: followUps.length,
          syncedBookings: bookings.length,
        };
      } catch (err: any) {
        console.error('Google Sheets API Live Sync Error:', err.message);
        crmRepo.updateGoogleSheetsConfig({
          lastSyncError: `Google Sheets API Error: ${err.message}`,
        });
        return {
          success: false,
          syncedLeads: 0,
          syncedQuotations: 0,
          syncedFollowUps: 0,
          syncedBookings: 0,
          error: err.message,
        };
      }
    }

    // 2. Google Apps Script Webhook support if configured
    await this.sendWebhookRequest({
      action: 'FULL_RECONCILE',
      spreadsheetId: config.spreadsheetId,
      tabs: {
        ALL_LEADS: leadsRows,
        QUOTATIONS: quotationRows,
        FOLLOW_UPS: followUpRows,
        BOOKINGS: bookingRows,
        BUSINESS_SUMMARY: summary,
      },
    });

    // 3. Simulated Offline Mirror (for local dev/testing)
    simulatedSheets.tabs.ALL_LEADS.rows = formattedLeads;
    simulatedSheets.tabs.QUOTATIONS.rows = formattedQuotations;
    simulatedSheets.tabs.FOLLOW_UPS.rows = formattedFollowUps;
    simulatedSheets.tabs.BOOKINGS.rows = formattedBookings;
    simulatedSheets.tabs.BUSINESS_SUMMARY = summary;

    crmRepo.updateGoogleSheetsConfig({
      lastSuccessfulSyncAt: new Date().toISOString(),
      lastSyncError: null,
      totalSyncedEvents: config.totalSyncedEvents + 1,
    });

    return {
      success: true,
      syncedLeads: leads.length,
      syncedQuotations: quotations.length,
      syncedFollowUps: followUps.length,
      syncedBookings: bookings.length,
    };
  }

  /**
   * Idempotent single job processor from the Outbox Queue
   */
  public async processSyncJob(job: SyncJobRecord): Promise<{ success: boolean; error?: string }> {
    try {
      const config = crmRepo.getGoogleSheetsConfig();
      const auth = this.getAuthClient();

      if (!config.spreadsheetId) {
        return {
          success: false,
          error: 'Google Sheets synchronization spreadsheetId is not configured.',
        };
      }

      if (job.targetTab === 'ALL_LEADS') {
        const lead = crmRepo.getLeadById(job.entityId);
        if (!lead) return { success: true }; // already removed

        const row = crmRepo.formatLeadForSync(lead);

        if (auth && config.spreadsheetId) {
          const sheets = google.sheets({ version: 'v4', auth });
          await this.upsertGoogleSheetsRow(
            sheets,
            config.spreadsheetId,
            'ALL_LEADS',
            row.leadId,
            [
              row.leadId,
              row.enquiryDate,
              row.customerName,
              row.phoneNumber,
              row.email,
              row.serviceCategory,
              row.destinationOrPackage,
              row.travelDate,
              row.stage,
              row.priority,
              row.assignedEmployee,
              row.lastContactedDate,
              row.nextFollowUp,
              row.updatedAt,
            ]
          );
        } else {
          await this.sendWebhookRequest({
            action: 'UPSERT_ROW',
            spreadsheetId: config.spreadsheetId,
            tabName: 'ALL_LEADS',
            primaryKey: row.leadId,
            rowValues: [
              row.leadId,
              row.enquiryDate,
              row.customerName,
              row.phoneNumber,
              row.email,
              row.serviceCategory,
              row.destinationOrPackage,
              row.travelDate,
              row.stage,
              row.priority,
              row.assignedEmployee,
              row.lastContactedDate,
              row.nextFollowUp,
              row.updatedAt,
            ],
          });

          // Update simulated mirror
          const existingIdx = simulatedSheets.tabs.ALL_LEADS.rows.findIndex(
            (r) => r.leadId === row.leadId
          );
          if (existingIdx >= 0) {
            simulatedSheets.tabs.ALL_LEADS.rows[existingIdx] = row;
          } else {
            simulatedSheets.tabs.ALL_LEADS.rows.push(row);
          }
        }
      } else if (job.targetTab === 'QUOTATIONS') {
        const quotation = crmRepo.getQuotationById(job.entityId);
        if (!quotation) return { success: true };

        const row = crmRepo.formatQuotationForSync(quotation);
        const rowValues = [
          row.quotationReference,
          row.leadReference,
          row.customerName,
          row.customerPhone,
          row.title,
          row.totalAmount,
          row.status,
          row.validUntil,
          row.createdBy,
          row.createdAt,
        ];

        if (auth && config.spreadsheetId) {
          const sheets = google.sheets({ version: 'v4', auth });
          await this.upsertGoogleSheetsRow(
            sheets,
            config.spreadsheetId,
            'QUOTATIONS',
            row.quotationReference,
            rowValues
          );
        } else {
          await this.sendWebhookRequest({
            action: 'UPSERT_ROW',
            spreadsheetId: config.spreadsheetId,
            tabName: 'QUOTATIONS',
            primaryKey: row.quotationReference,
            rowValues,
          });

          const existingIdx = simulatedSheets.tabs.QUOTATIONS.rows.findIndex(
            (r) => r.quotationReference === row.quotationReference
          );
          if (existingIdx >= 0) {
            simulatedSheets.tabs.QUOTATIONS.rows[existingIdx] = row;
          } else {
            simulatedSheets.tabs.QUOTATIONS.rows.push(row);
          }
        }
      } else if (job.targetTab === 'FOLLOW_UPS') {
        const followUps = crmRepo.getFollowUps();
        const f = followUps.find((item) => item.id === job.entityId);
        if (!f) return { success: true };

        const row = crmRepo.formatFollowUpForSync(f);
        const rowValues = [
          row.followUpId,
          row.leadId,
          row.customer,
          row.assignedEmployee,
          row.dueDate,
          row.status,
          row.completionTimestamp,
        ];

        if (auth && config.spreadsheetId) {
          const sheets = google.sheets({ version: 'v4', auth });
          await this.upsertGoogleSheetsRow(
            sheets,
            config.spreadsheetId,
            'FOLLOW_UPS',
            row.followUpId,
            rowValues
          );
        } else {
          await this.sendWebhookRequest({
            action: 'UPSERT_ROW',
            spreadsheetId: config.spreadsheetId,
            tabName: 'FOLLOW_UPS',
            primaryKey: row.followUpId,
            rowValues,
          });

          const existingIdx = simulatedSheets.tabs.FOLLOW_UPS.rows.findIndex(
            (r) => r.followUpId === row.followUpId
          );
          if (existingIdx >= 0) {
            simulatedSheets.tabs.FOLLOW_UPS.rows[existingIdx] = row;
          } else {
            simulatedSheets.tabs.FOLLOW_UPS.rows.push(row);
          }
        }
      } else if (job.targetTab === 'BOOKINGS') {
        const booking = crmRepo.getBookingById(job.entityId);
        if (!booking) return { success: true };

        const row = crmRepo.formatBookingForSync(booking);
        const rowValues = [
          row.bookingReference,
          row.customer,
          row.serviceCategory,
          row.relatedLeadId,
          row.assignedEmployee,
          row.travelDates,
          row.bookingStatus,
          row.bookingCreationDate,
        ];

        if (auth && config.spreadsheetId) {
          const sheets = google.sheets({ version: 'v4', auth });
          await this.upsertGoogleSheetsRow(
            sheets,
            config.spreadsheetId,
            'BOOKINGS',
            row.bookingReference,
            rowValues
          );
        } else {
          await this.sendWebhookRequest({
            action: 'UPSERT_ROW',
            spreadsheetId: config.spreadsheetId,
            tabName: 'BOOKINGS',
            primaryKey: row.bookingReference,
            rowValues,
          });

          const existingIdx = simulatedSheets.tabs.BOOKINGS.rows.findIndex(
            (r) => r.bookingReference === row.bookingReference
          );
          if (existingIdx >= 0) {
            simulatedSheets.tabs.BOOKINGS.rows[existingIdx] = row;
          } else {
            simulatedSheets.tabs.BOOKINGS.rows.push(row);
          }
        }
      } else if (job.targetTab === 'BUSINESS_SUMMARY') {
        const summary = await this.computeBusinessSummary();
        if (auth && config.spreadsheetId) {
          const sheets = google.sheets({ version: 'v4', auth });
          await sheets.spreadsheets.values.update({
            spreadsheetId: config.spreadsheetId,
            range: 'BUSINESS_SUMMARY!A1:E',
            valueInputOption: 'USER_ENTERED',
            requestBody: { values: summary },
          });
        } else {
          simulatedSheets.tabs.BUSINESS_SUMMARY = summary;
        }
      }

      crmRepo.updateGoogleSheetsConfig({
        lastSuccessfulSyncAt: new Date().toISOString(),
        lastSyncError: null,
      });

      return { success: true };
    } catch (err: any) {
      console.warn(`Sync job ${job.id} failed:`, err.message);
      return { success: false, error: err.message };
    }
  }

  /**
   * Idempotent row upsert: checks if primary key exists in column A.
   * If exists, updates that specific row range. If not, appends.
   */
  private async upsertGoogleSheetsRow(
    sheets: any,
    spreadsheetId: string,
    tabName: string,
    primaryKey: string,
    rowValues: any[]
  ) {
    try {
      const getRes = await sheets.spreadsheets.values.get({
        spreadsheetId,
        range: `${tabName}!A:A`,
      });

      const existingColA = getRes.data.values || [];
      let rowIndex = -1;

      for (let i = 0; i < existingColA.length; i++) {
        if (existingColA[i][0] === primaryKey) {
          rowIndex = i + 1; // 1-based index in sheets
          break;
        }
      }

      if (rowIndex > 0) {
        // Update existing row
        await sheets.spreadsheets.values.update({
          spreadsheetId,
          range: `${tabName}!A${rowIndex}`,
          valueInputOption: 'USER_ENTERED',
          requestBody: { values: [rowValues] },
        });
      } else {
        // Append new row
        await sheets.spreadsheets.values.append({
          spreadsheetId,
          range: `${tabName}!A1`,
          valueInputOption: 'USER_ENTERED',
          requestBody: { values: [rowValues] },
        });
      }
    } catch (err: any) {
      throw new Error(`Failed to upsert row in ${tabName}: ${err.message}`);
    }
  }

  /**
   * Resolves the target tab for storing leads.
   * If 'ALL_LEADS' exists, uses it.
   * If not, checks if any tab exists (e.g. 'Sheet1') and initializes headers if empty.
   */
  public async resolveTargetLeadTab(sheets: any, spreadsheetId: string): Promise<string> {
    try {
      const meta = await sheets.spreadsheets.get({ spreadsheetId });
      const titles: string[] = (meta.data.sheets || []).map((s: any) => s.properties?.title);

      if (titles.includes('ALL_LEADS')) {
        return 'ALL_LEADS';
      }

      if (titles.length > 0) {
        const firstTab = titles[0];
        try {
          const res = await sheets.spreadsheets.values.get({
            spreadsheetId,
            range: `${firstTab}!A1:N1`,
          });
          if (!res.data.values || res.data.values.length === 0) {
            await sheets.spreadsheets.values.update({
              spreadsheetId,
              range: `${firstTab}!A1`,
              valueInputOption: 'USER_ENTERED',
              requestBody: { values: [ALL_LEADS_HEADERS] },
            });
          }
        } catch {}
        return firstTab;
      }
    } catch (e: any) {
      console.warn('Could not inspect sheet tabs, defaulting to ALL_LEADS:', e.message);
    }
    return 'ALL_LEADS';
  }

  /**
   * Directly appends/upserts an enquiry lead to the configured Google Sheet
   */
  public async appendEnquiryLead(data: {
    referenceId: string;
    submittedAt?: Date | string | null;
    customerName: string;
    phoneNumber: string;
    email?: string | null;
    serviceCategory: string;
    destinationOrPackage?: string | null;
    travelDate?: string | null;
    stage?: string | null;
    priority?: string | null;
    assignedEmployee?: string | null;
    notes?: string | null;
    packageId?: string | null;
    departureDate?: string | null;
    hotelOption?: string | null;
    selectedHotels?: string | null;
    adultsCount?: number | null;
    childrenCount?: number | null;
    pricePerPerson?: number | null;
    estimatedTotal?: number | null;
  }): Promise<{ success: boolean; error?: string }> {
    try {
      const config = crmRepo.getGoogleSheetsConfig();
      const spreadsheetId = config.spreadsheetId || NEW_GOOGLE_SHEET_ID;
      const auth = this.getAuthClient();

      const submittedAtFormatted = data.submittedAt
        ? new Date(data.submittedAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })
        : new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' });

      const rowValues = [
        data.referenceId,
        submittedAtFormatted,
        data.customerName,
        data.phoneNumber,
        data.email || '',
        data.serviceCategory,
        data.destinationOrPackage || 'General Enquiry',
        data.travelDate || 'TBD',
        data.stage || 'NEW',
        data.priority || 'MEDIUM',
        data.assignedEmployee || 'Unassigned',
        submittedAtFormatted,
        'None Scheduled',
        data.notes || '',
        data.packageId || '',
        data.departureDate || '',
        data.hotelOption || '',
        data.selectedHotels || '',
        data.adultsCount ?? '',
        data.childrenCount ?? '',
        data.pricePerPerson ?? '',
        data.estimatedTotal ?? '',
      ];

      let synced = false;
      if (auth && spreadsheetId) {
        const sheets = google.sheets({ version: 'v4', auth });
        const targetTab = await this.resolveTargetLeadTab(sheets, spreadsheetId);
        await this.upsertGoogleSheetsRow(
          sheets,
          spreadsheetId,
          targetTab,
          data.referenceId,
          rowValues
        );
        synced = true;
      }

      const webhookOk = await this.sendWebhookRequest({
        action: 'UPSERT_ROW',
        spreadsheetId,
        tabName: 'ALL_LEADS',
        primaryKey: data.referenceId,
        rowValues,
      });

      if (!synced && !webhookOk) {
        return { success: false, error: 'Google Sheets credentials (GOOGLE_SERVICE_ACCOUNT_EMAIL / GOOGLE_PRIVATE_KEY or GOOGLE_SHEETS_WEBHOOK_URL) not configured' };
      }

      return { success: true };
    } catch (err: any) {
      console.warn('[Google Sheets] appendEnquiryLead notice:', err.message);
      return { success: false, error: err.message };
    }
  }

  /**
   * Directly appends/upserts a quotation to the configured Google Sheet
   */
  public async appendQuotation(data: {
    quotationReference: string;
    leadReference?: string | null;
    customerName: string;
    customerPhone: string;
    proposalTitle: string;
    totalAmount: number | string;
    status: string;
    validUntil?: Date | string | null;
    createdBy?: string | null;
    createdAt?: Date | string | null;
  }): Promise<{ success: boolean; error?: string }> {
    try {
      const config = crmRepo.getGoogleSheetsConfig();
      const spreadsheetId = config.spreadsheetId || NEW_GOOGLE_SHEET_ID;
      const auth = this.getAuthClient();

      const validUntilFormatted = data.validUntil
        ? new Date(data.validUntil).toLocaleDateString('en-IN')
        : 'Open';
      const createdAtFormatted = data.createdAt
        ? new Date(data.createdAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })
        : new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' });

      const rowValues = [
        data.quotationReference,
        data.leadReference || 'Direct Proposal',
        data.customerName,
        data.customerPhone,
        data.proposalTitle,
        typeof data.totalAmount === 'number' ? data.totalAmount : parseFloat(String(data.totalAmount)) || 0,
        data.status,
        validUntilFormatted,
        data.createdBy || 'Staff Specialist',
        createdAtFormatted,
      ];

      if (auth && spreadsheetId) {
        const sheets = google.sheets({ version: 'v4', auth });
        await this.ensureSheetTabsExist(sheets, spreadsheetId);
        await this.upsertGoogleSheetsRow(
          sheets,
          spreadsheetId,
          'QUOTATIONS',
          data.quotationReference,
          rowValues
        );
      }

      // Also trigger webhook if configured
      await this.sendWebhookRequest({
        action: 'UPSERT_ROW',
        spreadsheetId,
        tabName: 'QUOTATIONS',
        primaryKey: data.quotationReference,
        rowValues,
      });

      // Mirror to in-memory simulated sheet
      const existingIdx = simulatedSheets.tabs.QUOTATIONS.rows.findIndex(
        (r) => r.quotationReference === data.quotationReference
      );
      const simulatedRow = {
        quotationReference: data.quotationReference,
        leadReference: data.leadReference || '',
        customerName: data.customerName,
        customerPhone: data.customerPhone,
        title: data.proposalTitle,
        totalAmount: data.totalAmount,
        status: data.status,
        validUntil: validUntilFormatted,
        createdBy: data.createdBy || '',
        createdAt: createdAtFormatted,
      };
      if (existingIdx >= 0) {
        simulatedSheets.tabs.QUOTATIONS.rows[existingIdx] = simulatedRow;
      } else {
        simulatedSheets.tabs.QUOTATIONS.rows.push(simulatedRow);
      }

      return { success: true };
    } catch (err: any) {
      console.warn('[Google Sheets] appendQuotation notice:', err.message);
      return { success: false, error: err.message };
    }
  }

  /**
   * Directly appends/upserts a follow-up to the configured Google Sheet
   */
  public async appendFollowUp(data: {
    followUpId: string;
    leadId?: string | null;
    customerName: string;
    assignedEmployee?: string | null;
    dueDate: Date | string;
    status: string;
    completedAt?: Date | string | null;
  }): Promise<{ success: boolean; error?: string }> {
    try {
      const config = crmRepo.getGoogleSheetsConfig();
      const spreadsheetId = config.spreadsheetId || NEW_GOOGLE_SHEET_ID;
      const auth = this.getAuthClient();

      const dueDateFormatted = new Date(data.dueDate).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' });
      const completedAtFormatted = data.completedAt
        ? new Date(data.completedAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })
        : (data.status === 'COMPLETED' ? new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) : '-');

      const rowValues = [
        data.followUpId,
        data.leadId || 'Direct Dossier',
        data.customerName,
        data.assignedEmployee || 'Unassigned',
        dueDateFormatted,
        data.status,
        completedAtFormatted,
      ];

      if (auth && spreadsheetId) {
        const sheets = google.sheets({ version: 'v4', auth });
        await this.ensureSheetTabsExist(sheets, spreadsheetId);
        await this.upsertGoogleSheetsRow(
          sheets,
          spreadsheetId,
          'FOLLOW_UPS',
          data.followUpId,
          rowValues
        );
      }

      // Also trigger webhook if configured
      await this.sendWebhookRequest({
        action: 'UPSERT_ROW',
        spreadsheetId,
        tabName: 'FOLLOW_UPS',
        primaryKey: data.followUpId,
        rowValues,
      });

      // Mirror to simulated
      const existingIdx = simulatedSheets.tabs.FOLLOW_UPS.rows.findIndex(
        (r: any) => r.id === data.followUpId
      );
      const simulatedRow = {
        id: data.followUpId,
        leadId: data.leadId || '',
        customer: data.customerName,
        assignedEmployee: data.assignedEmployee || '',
        dueDate: dueDateFormatted,
        status: data.status,
        completedAt: completedAtFormatted,
      };
      if (existingIdx >= 0) {
        simulatedSheets.tabs.FOLLOW_UPS.rows[existingIdx] = simulatedRow;
      } else {
        simulatedSheets.tabs.FOLLOW_UPS.rows.push(simulatedRow);
      }

      return { success: true };
    } catch (err: any) {
      console.warn('[Google Sheets] appendFollowUp notice:', err.message);
      return { success: false, error: err.message };
    }
  }

  private async ensureSheetTabsExist(sheets: any, spreadsheetId: string) {
    const requiredTabs = ['ALL_LEADS', 'QUOTATIONS', 'FOLLOW_UPS', 'BOOKINGS', 'BUSINESS_SUMMARY'];
    try {
      const meta = await sheets.spreadsheets.get({ spreadsheetId });
      const currentTitles = (meta.data.sheets || []).map((s: any) => s.properties?.title);

      const requests: any[] = [];
      for (const tab of requiredTabs) {
        if (!currentTitles.includes(tab)) {
          requests.push({
            addSheet: {
              properties: { title: tab },
            },
          });
        }
      }

      if (requests.length > 0) {
        await sheets.spreadsheets.batchUpdate({
          spreadsheetId,
          requestBody: { requests },
        });
      }
    } catch (e: any) {
      console.warn('Could not verify/create tabs automatically:', e.message);
    }
  }

  /**
   * Computes the real-time BUSINESS_SUMMARY table.
   * Strict Rule: Never report estimated package prices as actual revenue.
   */
  public async computeBusinessSummary(): Promise<Array<Array<string | number>>> {
    const [leads, followUps, bookings, users] = await Promise.all([
      prisma.lead.findMany({
        select: {
          serviceType: true,
          stage: true,
          assignedUserId: true,
          source: true,
        },
      }),
      prisma.followUp.findMany({
        select: {
          status: true,
          dueDate: true,
        },
      }),
      prisma.booking.findMany({
        select: {
          status: true,
        },
      }),
      prisma.user.findMany({
        where: { status: 'ACTIVE', isDeleted: false },
        select: {
          id: true,
          fullName: true,
        },
      }),
    ]);

    const totalEnquiries = leads.length;
    const flightEnquiries = leads.filter((l) => l.serviceType === 'FLIGHT').length;
    const hotelEnquiries = leads.filter((l) => l.source === 'WEBSITE_HOTEL_FORM').length;
    const packageEnquiries = leads.filter(
      (l) =>
        l.serviceType === 'PACKAGE' ||
        (l.serviceType === 'CUSTOM_HOLIDAY' && l.source !== 'WEBSITE_HOTEL_FORM')
    ).length;
    const visaEnquiries = leads.filter((l) => l.serviceType === 'VISA').length;
    const insuranceEnquiries = leads.filter((l) => l.serviceType === 'TRAVEL_INSURANCE').length;

    const requestsCount = leads.filter((l) => l.stage === 'NEW' || l.stage === 'REQUESTS').length;
    const generalCount = leads.filter(
      (l) => l.stage === 'CONTACTED' || l.stage === 'GENERAL'
    ).length;
    const priorityCount = leads.filter(
      (l) => l.stage === 'QUOTED' || l.stage === 'NEGOTIATION' || l.stage === 'PRIORITY'
    ).length;
    const convertedCount = leads.filter((l) => l.stage === 'WON' || l.stage === 'CONVERTED').length;
    const closedCount = leads.filter((l) => l.stage === 'LOST' || l.stage === 'CLOSED').length;

    const pendingFollowUps = followUps.filter((f) => f.status === 'PENDING').length;
    const now = new Date();
    const overdueFollowUps = followUps.filter(
      (f) => f.status === 'PENDING' && new Date(f.dueDate).getTime() < now.getTime()
    ).length;

    const confirmedBookings = bookings.filter((b) => b.status === 'CONFIRMED').length;

    const rows: Array<Array<string | number>> = [
      ['VARNI HOLIDAYS - EXECUTIVE BUSINESS SUMMARY', '', '', '', ''],
      ['Proprietor / Super Admin: Neel Patel', '', 'Data Mode: PostgreSQL Live Outbox Sync', '', ''],
      [`Report Generated (IST): ${new Date().toLocaleString('en-IN')}`, '', '', '', ''],
      ['----------------------------------------', '-----------', '---------------------------------------------------', '', ''],
      ['SECTION 1: PIPELINE FUNNEL METRICS', 'COUNT', 'BUSINESS CALCULATION DEFINITION', '', ''],
      ['Total Enquiries Received', totalEnquiries, 'All customer inquiries across Flight, Package, Hotel, Visa & Insurance'],
      ['Flight Enquiries', flightEnquiries, 'Air ticket consultation and itinerary inquiries'],
      ['Package & Custom Holiday Enquiries', packageEnquiries, 'Domestic and international verified package requests'],
      ['Hotel Enquiries', hotelEnquiries, 'Resort and hotel accommodation requests'],
      ['Visa Assistance Enquiries', visaEnquiries, 'Immigration and tourist visa file consultation'],
      ['Travel Insurance Enquiries', insuranceEnquiries, 'Travel insurance consultation requests'],
      ['Stage: New / Fresh Requests', requestsCount, 'Inquiries awaiting initial employee outreach and qualification'],
      ['Stage: Contacted / Discussions', generalCount, 'Contacted inquiries actively reviewing destinations or dates'],
      ['Stage: Quoted / Negotiation', priorityCount, 'High-intent clients reviewing or negotiating quotes'],
      ['Stage: Won / Converted to Booking', convertedCount, 'Formally converted inquiries resulting in bookings'],
      ['Stage: Lost / Closed', closedCount, 'Unresponsive, cancelled, or lost to competitor'],
      ['', '', '', '', ''],
      ['SECTION 2: OPERATIONAL & CLIENT HEALTH', 'COUNT', 'GOVERNANCE BENCHMARK', '', ''],
      ['Pending Client Follow-Ups', pendingFollowUps, 'Upcoming scheduled reminder calls and tasks'],
      ['Overdue Follow-Ups', overdueFollowUps, 'Action items past scheduled execution timestamp'],
      ['Confirmed Bookings', confirmedBookings, 'Formally accepted bookings with deposit/payment authorization'],
      ['', '', '', '', ''],
      ['SECTION 3: EMPLOYEE PERFORMANCE MATRIX', 'ACTIVE LEADS', 'CONVERTED LEADS', 'CONVERSION RATE (%)', 'ROLE'],
    ];

    const staffList = users.length > 0 ? users : DEFAULT_USERS;
    staffList.forEach((user) => {
      const empLeads = leads.filter((l) => l.assignedUserId === user.id);
      const empConverted = empLeads.filter((l) => l.stage === 'WON' || l.stage === 'CONVERTED').length;
      const rate = empLeads.length > 0 ? Math.round((empConverted / empLeads.length) * 100) : 0;
      const roleLabel = DEFAULT_USERS.find((u) => u.id === user.id)?.role?.replace('_', ' ') || 'CRM STAFF';
      rows.push([user.fullName, empLeads.length, empConverted, `${rate}%`, roleLabel]);
    });

    rows.push(['', '', '', '', '']);
    rows.push(['SECTION 4: SERVICE CONVERSION EFFICIENCY', 'TOTAL LEADS', 'CONVERTED', 'CONVERSION RATE (%)', 'NOTES']);

    const services = [
      { name: 'Flight Enquiries', codes: ['FLIGHT'] },
      { name: 'Package & Custom Holidays', codes: ['PACKAGE', 'CUSTOM_HOLIDAY'] },
      { name: 'Visa Assistance', codes: ['VISA'] },
      { name: 'Travel Insurance', codes: ['TRAVEL_INSURANCE'] },
    ];

    services.forEach((s) => {
      const sLeads = leads.filter((l) => s.codes.includes(l.serviceType));
      const sConverted = sLeads.filter((l) => l.stage === 'WON' || l.stage === 'CONVERTED').length;
      const rate = sLeads.length > 0 ? Math.round((sConverted / sLeads.length) * 100) : 0;
      rows.push([s.name, sLeads.length, sConverted, `${rate}%`, 'Excludes closed/unresponsive']);
    });

    rows.push(['', '', '', '', '']);
    rows.push(['SECTION 5: DATA GOVERNANCE & INTEGRITY', '', '', '', '']);
    rows.push(['Primary System of Record', 'PostgreSQL (Varni CRM)', '', '', '']);
    rows.push(['Synchronization Flow', 'PostgreSQL → Outbox Queue → Google Sheets (Strictly One-Way Read-Only)', '', '', '']);
    rows.push(['Viewer Privilege', 'Neel Patel (neel@varniholidays.com) - Read-Only Viewer', '', '', '']);
    rows.push(['Confidential Data Protection', 'Passport numbers, DOB, supplier net rates, and margins strictly excluded', '', '', '']);

    return rows;
  }
}

export const googleSheetsSync = new GoogleSheetsSyncEngine();

