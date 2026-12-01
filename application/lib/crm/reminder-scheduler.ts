import { prisma } from '@/lib/prisma';

/**
 * Idempotent scheduler for FollowUp overdue/MISSED transitions and StaffTask reminder tracking.
 * Safe to retry; never duplicates reminder audit events.
 */
export async function processFollowUpAndTaskReminders() {
  const now = new Date();
  const startOfToday = new Date(now);
  startOfToday.setHours(0, 0, 0, 0);

  // 1. Mark PENDING follow-ups whose dueDate is strictly before today as MISSED
  // (only if not already reminder-processed / missed)
  const missedResult = await prisma.followUp.updateMany({
    where: {
      status: 'PENDING',
      dueDate: { lt: startOfToday },
    },
    data: {
      status: 'MISSED',
    },
  });

  // 2. Count overdue active StaffTasks for operational telemetry (idempotent)
  const overdueTasksCount = await prisma.staffTask.count({
    where: {
      status: { in: ['NEW', 'ASSIGNED', 'IN_PROGRESS', 'ON_HOLD'] },
      dueDate: { lt: now },
    },
  });

  return {
    followUpsMarkedMissed: missedResult.count,
    overdueTasksCount,
    processedAt: now.toISOString(),
  };
}
