'use server';

import { crmRepo } from '@/lib/crm/store';
import { googleSheetsSync, simulatedSheets } from '@/lib/integrations/google-sheets';
import { runSyncQueueInternal } from '@/lib/integrations/google-sheets-queue';
import { GoogleSheetsConfig } from '@/lib/crm/types';
import { requirePermission } from '@/lib/auth/rbac';

export async function getGoogleSheetsStatusAction() {
  try {
    await requirePermission('settings.manage');
    const config = crmRepo.getGoogleSheetsConfig() || {
      spreadsheetId: '',
      spreadsheetUrl: '',
      webhookUrl: '',
      status: 'DISCONNECTED',
      lastSyncedAt: null,
      totalSyncedEvents: 0,
      autoSync: true,
      syncIntervalMinutes: 5,
    };
    const allJobs = crmRepo.getSyncJobs ? (crmRepo.getSyncJobs(50) || []) : [];
    const pendingJobs = allJobs.filter((j) => j?.status === 'PENDING');
    const failedJobs = allJobs.filter((j) => j?.status === 'FAILED');
    const completedJobs = allJobs.filter((j) => j?.status === 'COMPLETED');
    const isLive = Boolean(googleSheetsSync?.isLiveCredentialsConfigured?.());

    return {
      config,
      isLive,
      counts: {
        total: allJobs.length,
        pending: pendingJobs.length,
        failed: failedJobs.length,
        completed: completedJobs.length,
      },
      outbox: {
        total: allJobs.length,
        pending: pendingJobs.length,
        failed: failedJobs.length,
        completed: completedJobs.length,
      },
      recentJobs: allJobs.slice(0, 20),
      simulatedStats: {
        leadsCount: simulatedSheets?.tabs?.ALL_LEADS?.rows?.length ?? 0,
        quotationsCount: simulatedSheets?.tabs?.QUOTATIONS?.rows?.length ?? 0,
        followUpsCount: simulatedSheets?.tabs?.FOLLOW_UPS?.rows?.length ?? 0,
        bookingsCount: simulatedSheets?.tabs?.BOOKINGS?.rows?.length ?? 0,
      },
    };
  } catch (err: any) {
    console.error('getGoogleSheetsStatusAction error:', err);
    return {
      config: {
        spreadsheetId: '',
        spreadsheetUrl: '',
        webhookUrl: '',
        status: 'ERROR' as const,
        lastSyncedAt: null,
        totalSyncedEvents: 0,
        autoSync: false,
        syncIntervalMinutes: 5,
      },
      isLive: false,
      counts: { total: 0, pending: 0, failed: 0, completed: 0 },
      outbox: { total: 0, pending: 0, failed: 0, completed: 0 },
      recentJobs: [],
      simulatedStats: { leadsCount: 0, quotationsCount: 0, followUpsCount: 0, bookingsCount: 0 },
    };
  }
}

export async function processSyncQueueAction() {
  await requirePermission('settings.manage');
  return runSyncQueueInternal();
}

export async function triggerImmediateBackgroundSync() {
  try {
    await requirePermission('settings.manage');
    await runSyncQueueInternal();
  } catch (err: any) {
    console.warn('Background Google Sheets sync execution notice:', err.message);
  }
}

export async function triggerManualSyncAction() {
  try {
    const staff = await requirePermission('settings.manage');
    // Reconcile full workbook across ALL_LEADS, FOLLOW_UPS, BOOKINGS, and BUSINESS_SUMMARY
    const result = await googleSheetsSync.reconcileFullWorkbook();

    // Also drain any pending queue items
    await runSyncQueueInternal();

    // Audit Log
    crmRepo.addAuditLog({
      userId: staff.id,
      userEmail: staff.email,
      action: 'GOOGLE_SHEETS_MANUAL_SYNC',
      entityType: 'INTEGRATION',
      entityId: crmRepo.getGoogleSheetsConfig()?.spreadsheetId || 'default',
      details: `Manual Google Sheets reconciliation executed by ${staff.fullName}. Results: ${result?.syncedLeads ?? 0} leads, ${result?.syncedFollowUps ?? 0} follow-ups, ${result?.syncedBookings ?? 0} bookings synced.`,
      ipAddress: 'Internal Portal',
    });

    return result;
  } catch (err: any) {
    console.error('triggerManualSyncAction error:', err);
    return {
      success: false,
      syncedLeads: 0,
      syncedFollowUps: 0,
      syncedBookings: 0,
      error: err.message || 'Failed to trigger manual sync',
    };
  }
}

export async function retryFailedJobsAction() {
  try {
    await requirePermission('settings.manage');
    const retriedCount = crmRepo.retryFailedSyncJobs();
    const processResult = await runSyncQueueInternal();

    return {
      retriedCount,
      processResult,
    };
  } catch (err: any) {
    console.error('retryFailedJobsAction error:', err);
    return {
      retriedCount: 0,
      processResult: { processed: 0, successCount: 0, failCount: 0 },
    };
  }
}

export async function testGoogleSheetsConnectionAction() {
  try {
    await requirePermission('settings.manage');
    const config = crmRepo.getGoogleSheetsConfig() || {
      spreadsheetId: '',
      spreadsheetUrl: '',
    };
    const isLive = Boolean(googleSheetsSync?.isLiveCredentialsConfigured?.());

    if (!isLive) {
      return {
        success: true,
        mode: 'SIMULATION',
        message: 'Operating in Development Simulation Mode. Local mirror active. Real Google API keys can be configured in .env.',
        spreadsheetUrl: config.spreadsheetUrl || '',
      };
    }

    const res = await googleSheetsSync.reconcileFullWorkbook();
    if (res?.success) {
      return {
        success: true,
        mode: 'LIVE',
        message: 'Successfully authenticated with Google Sheets API and validated workbook permissions.',
        spreadsheetUrl: config.spreadsheetUrl || '',
      };
    } else {
      return {
        success: false,
        mode: 'LIVE',
        message: `Connection failed: ${res?.error || 'Unknown error'}`,
        spreadsheetUrl: config.spreadsheetUrl || '',
      };
    }
  } catch (e: any) {
    return {
      success: false,
      mode: 'LIVE',
      message: `Google Sheets API Error: ${e.message}`,
      spreadsheetUrl: '',
    };
  }
}

export async function updateGoogleSheetsSettingsAction(updates: Partial<GoogleSheetsConfig>) {
  try {
    const staff = await requirePermission('settings.manage');
    const updated = crmRepo.updateGoogleSheetsConfig({
      ...updates,
      spreadsheetUrl: updates.spreadsheetId
        ? `https://docs.google.com/spreadsheets/d/${updates.spreadsheetId}/edit`
        : undefined,
    });

    crmRepo.addAuditLog({
      userId: staff.id,
      userEmail: staff.email,
      action: 'GOOGLE_SHEETS_SETTINGS_UPDATED',
      entityType: 'INTEGRATION',
      entityId: updated?.spreadsheetId || 'default',
      details: `Google Sheets integration settings updated by ${staff.fullName}.`,
      ipAddress: 'Internal Portal',
    });

    return updated;
  } catch (err: any) {
    console.error('updateGoogleSheetsSettingsAction error:', err);
    return null;
  }
}

export async function disconnectGoogleSheetsAction() {
  try {
    const staff = await requirePermission('settings.manage');
    const updated = crmRepo.updateGoogleSheetsConfig({
      status: 'DISCONNECTED',
    });

    crmRepo.addAuditLog({
      userId: staff.id,
      userEmail: staff.email,
      action: 'GOOGLE_SHEETS_DISCONNECTED',
      entityType: 'INTEGRATION',
      entityId: updated?.spreadsheetId || 'default',
      details: `Google Sheets live synchronization disconnected by ${staff.fullName}.`,
      ipAddress: 'Internal Portal',
    });

    return updated;
  } catch (err: any) {
    console.error('disconnectGoogleSheetsAction error:', err);
    return null;
  }
}

