import { prisma } from '@/lib/prisma';
import { revalidatePath } from 'next/cache';
import { formatIST24 } from '@/lib/flights/timing';
import { buildTicketDownloadUrl } from '@/lib/flights/ticket-document-service';
import {
  buildDepartureReminderEmailHtml,
  buildDepartureReminderWhatsAppText,
  TicketFlightDetails,
} from '@/lib/flights/passenger-care';
import { sendCustomerEmail } from '@/lib/integrations/email-service';
import { sendCustomerWhatsApp } from '@/lib/integrations/whatsapp-service';
import { processFollowUpAndTaskReminders } from '@/lib/crm/reminder-scheduler';

/**
 * Internal server-only flight hold & departure reminder scheduler.
 * Called either by authenticated staff via runFlightHoldSchedulerAction
 * or by the CRON_SECRET-verified /api/cron/flight-hold-reminders endpoint.
 */
export async function executeFlightHoldScheduler() {
  try {
    const now = new Date();

    // A. Auto-Release Expired Holds
    const expiredHolds = await prisma.flightHoldPNR.findMany({
      where: {
        isDeleted: false,
        status: 'ON_HOLD',
        holdTillDateTime: { lte: now },
      },
    });

    let autoReleasedCount = 0;
    for (const hold of expiredHolds) {
      await prisma.flightHoldPNR.update({
        where: { id: hold.id },
        data: {
          status: 'RELEASED_NO_ACTION',
          releasedAt: now,
          releaseReason:
            'Internal hold deadline expired with no issuance or cancellation action.',
        },
      });

      await prisma.flightHoldActionHistory.create({
        data: {
          flightHoldId: hold.id,
          actionType: 'RELEASED',
          details: `Hold automatically marked as RELEASED_NO_ACTION at ${formatIST24(now)} IST because the deadline (${formatIST24(hold.holdTillDateTime)} IST) passed without action. Note: This indicates internal system queue status and does not automatically confirm release on airline/GDS platform.`,
          performedByName: 'Auto-Release Engine',
          performedByRole: 'SYSTEM_SCHEDULER',
        },
      });

      await prisma.flightHoldReminder.updateMany({
        where: { flightHoldId: hold.id, status: 'PENDING' },
        data: { status: 'DISMISSED' },
      });

      autoReleasedCount++;
    }

    // B. Trigger Pending 10-Hour Reminders (Staff Internal)
    const dueReminders = await prisma.flightHoldReminder.findMany({
      where: {
        status: 'PENDING',
        scheduledFor: { lte: now },
        flightHold: {
          status: 'ON_HOLD',
        },
      },
      include: {
        flightHold: true,
      },
    });

    let remindersTriggeredCount = 0;
    for (const reminder of dueReminders) {
      await prisma.flightHoldReminder.update({
        where: { id: reminder.id },
        data: {
          status: 'TRIGGERED',
          triggeredAt: now,
        },
      });

      await prisma.flightHoldActionHistory.create({
        data: {
          flightHoldId: reminder.flightHoldId,
          actionType: 'REMINDER_SENT',
          details: `10-hour urgent issuance alert triggered for PNR ${reminder.flightHold.pnr}. Deadline is within 10 hours (${formatIST24(reminder.flightHold.holdTillDateTime)} IST).`,
          performedByName: 'Issuance Reminder System',
          performedByRole: 'SYSTEM_SCHEDULER',
        },
      });

      remindersTriggeredCount++;
    }

    // C. Trigger Pending (and retryable Failed) 24-Hour Passenger Departure Reminders (Customer Facing)
    const duePassengerReminders = await prisma.passengerNotification.findMany({
      where: {
        type: 'DEPARTURE_REMINDER_24H',
        scheduledFor: { lte: now },
        OR: [
          { status: 'PENDING' },
          { status: 'FAILED', retryCount: { lt: 3 } },
        ],
      },
      include: {
        flightHold: {
          include: {
            ticketDocuments: {
              orderBy: { createdAt: 'desc' },
              take: 1,
            },
          },
        },
      },
    });

    let passengerRemindersTriggeredCount = 0;
    for (const notif of duePassengerReminders) {
      const hold = notif.flightHold;
      if (!hold || hold.status !== 'ISSUED') {
        await prisma.passengerNotification.update({
          where: { id: notif.id },
          data: {
            status: 'CANCELLED',
            failureReason: `Flight hold status is ${hold?.status || 'NOT_FOUND'}`,
          },
        });
        continue;
      }

      const ticketDownloadUrl = hold.ticketDocuments?.[0]?.downloadToken
        ? buildTicketDownloadUrl(hold.ticketDocuments[0].downloadToken)
        : undefined;

      const flightDetails: TicketFlightDetails = {
        pnr: hold.pnr,
        airlineTicketNumber: hold.airlineTicketNumber || undefined,
        passengerName: hold.passengerName || 'Valued Guest',
        passengerEmail: hold.passengerEmail || undefined,
        passengerPhone: hold.passengerPhone,
        airline: hold.airline || undefined,
        flightNumber: hold.flightNumber || undefined,
        travelRoute: hold.travelRoute || undefined,
        origin: hold.originAirport || undefined,
        destination: hold.destinationAirport || undefined,
        departureDateTime: hold.departureDateTime || undefined,
        departureTimezone: hold.departureTimezone || 'Asia/Kolkata',
        pdfDownloadUrl: ticketDownloadUrl,
      };

      try {
        if (notif.channel === 'EMAIL' && notif.recipientEmail) {
          const emailHtml = buildDepartureReminderEmailHtml(flightDetails);
          const emailResult = await sendCustomerEmail({
            to: notif.recipientEmail,
            toName: flightDetails.passengerName,
            subject: `Departure Reminder: Flight ${flightDetails.flightNumber || flightDetails.pnr} departs in 24 Hours – Varni Holidays`,
            customHtml: emailHtml,
          });

          if (emailResult.success) {
            await prisma.passengerNotification.update({
              where: { id: notif.id },
              data: {
                status: 'SENT',
                sentAt: new Date(),
                providerMessageId: emailResult.messageId || null,
              },
            });
            passengerRemindersTriggeredCount++;
          } else {
            await prisma.passengerNotification.update({
              where: { id: notif.id },
              data: {
                status: 'FAILED',
                failedAt: new Date(),
                failureReason: emailResult.error || 'Email dispatch failed',
                retryCount: { increment: 1 },
              },
            });
          }
        } else if (notif.channel === 'WHATSAPP' && notif.recipientPhone) {
          const waText = buildDepartureReminderWhatsAppText(flightDetails);
          const waResult = await sendCustomerWhatsApp({
            phoneNumber: notif.recipientPhone,
            recipientName: flightDetails.passengerName,
            category: 'FLIGHT_CONFIRMED',
            messageText: waText,
          });

          if (waResult.success) {
            await prisma.passengerNotification.update({
              where: { id: notif.id },
              data: {
                status: 'SENT',
                sentAt: new Date(),
                providerMessageId: waResult.messageId || null,
              },
            });
            passengerRemindersTriggeredCount++;
          } else {
            await prisma.passengerNotification.update({
              where: { id: notif.id },
              data: {
                status: 'FAILED',
                failedAt: new Date(),
                failureReason: waResult.error || 'WhatsApp dispatch failed',
                retryCount: { increment: 1 },
              },
            });
          }
        }
      } catch (err: any) {
        console.error(`[Scheduler departure reminder error for notif ${notif.id}]:`, err);
        await prisma.passengerNotification.update({
          where: { id: notif.id },
          data: {
            status: 'FAILED',
            failedAt: new Date(),
            failureReason: err.message || 'Unknown processing error',
            retryCount: { increment: 1 },
          },
        });
      }
    }

    const followUpReminderSummary = await processFollowUpAndTaskReminders();

    try {
      revalidatePath('/admin/bookings/flights');
      revalidatePath('/admin/follow-ups');
      revalidatePath('/employee/follow-ups');
      revalidatePath('/admin/tasks');
      revalidatePath('/employee/tasks');
    } catch {}
    return {
      success: true,
      data: {
        autoReleasedCount,
        remindersTriggeredCount,
        passengerRemindersTriggeredCount,
        followUpReminderSummary,
        processedAt: now.toISOString(),
      },
    };
  } catch (error: any) {
    console.error('[executeFlightHoldScheduler error]:', error);
    return { success: false, error: error.message || 'Scheduler failed' };
  }
}
