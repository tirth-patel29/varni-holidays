import { crmRepo } from '@/lib/crm/store';
import { googleSheetsSync } from '@/lib/integrations/google-sheets';

/**
 * Internal server-only sync queue processor (used by public enquiry submissions
 * and authenticated Google Sheets management actions).
 */
export async function runSyncQueueInternal() {
  const pending = crmRepo.getPendingSyncJobs();
  let successCount = 0;
  let failCount = 0;

  for (const job of pending) {
    job.status = 'PROCESSING';
    crmRepo.updateSyncJob(job.id, { status: 'PROCESSING' });

    const result = await googleSheetsSync.processSyncJob(job);

    if (result.success) {
      crmRepo.updateSyncJob(job.id, {
        status: 'COMPLETED',
        processedAt: new Date().toISOString(),
        error: null,
      });
      successCount++;
    } else {
      const newRetry = (job.retryCount || 0) + 1;
      const willFail = newRetry >= (job.maxRetries || 5);
      crmRepo.updateSyncJob(job.id, {
        status: willFail ? 'FAILED' : 'PENDING',
        retryCount: newRetry,
        error: result.error || 'Unknown sync error',
      });
      failCount++;
    }
  }

  return {
    processed: pending.length,
    successCount,
    failCount,
  };
}
