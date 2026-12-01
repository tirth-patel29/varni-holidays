'use server';

import { prisma } from '@/lib/prisma';
import { crmRepo } from '@/lib/crm/store';
import {
  QuotationRecord,
  BookingRecord,
  BookingServiceComponent,
  PaymentRecord,
  UpdateCategory,
  CommunicationChannel,
} from '@/lib/crm/types';
import { sendCustomerEmail, buildVarniEmailHtml } from '@/lib/integrations/email-service';
import { sendCustomerWhatsApp, buildClickToChatUrl } from '@/lib/integrations/whatsapp-service';
import { revalidatePath } from 'next/cache';
import { getSessionUser, requirePermission } from '@/lib/auth/rbac';
import { verifyQuotationAccessToken } from '@/lib/quotations/access-token';

// ----------------------------------------------------
// 1. QUOTATION ACTIONS (PRISMA-FIRST)
// ----------------------------------------------------

export async function createQuotationAction(formData: {
  leadId: string;
  customerId: string;
  createdByUserId: string;
  createdByName: string;
  title: string;
  subtotalInr: number;
  taxesInr: number;
  discountInr: number;
  totalAmountInr: number;
  supplierNetCostInr?: number;
  validUntil: string;
  terms: string;
  inclusions?: string[];
  exclusions?: string[];
  internalNotes?: string;
  lineItems: Array<{
    itemOrder: number;
    description: string;
    serviceCategory: string;
    quantity: number;
    unitPriceInr: number;
    supplierCostInr?: number;
    totalAmountInr: number;
  }>;
}) {
  try {
    const staff = await requirePermission('quotations.create');
    const quote = crmRepo.createQuotation({
      ...formData,
      createdByUserId: staff.id,
      createdByName: staff.fullName,
    });
    revalidatePath('/employee/quotations');
    revalidatePath(`/employee/leads/${formData.leadId}`);
    return { success: true, quotation: quote };
  } catch (err: any) {
    return { success: false, error: err.message };
  }
}

export async function updateQuotationStatusAction(
  quotationId: string,
  status: QuotationRecord['status'],
  _actorId?: string,
  notes?: string
) {
  try {
    const staff = await requirePermission('quotations.create');
    const existing = await prisma.quotation.findFirst({
      where: { OR: [{ id: quotationId }, { quotationReference: quotationId }], isDeleted: false },
    });
    if (existing) {
      await prisma.quotation.update({
        where: { id: existing.id },
        data: {
          status: status as any,
          sentAt: status === 'SENT' ? new Date() : undefined,
          customerAcceptedAt: status === 'ACCEPTED' ? new Date() : undefined,
          customerRejectedAt: status === 'REJECTED' ? new Date() : undefined,
          rejectionReason: status === 'REJECTED' && notes ? notes : undefined,
        },
      });
    }
    try {
      crmRepo.updateQuotationStatus(quotationId, status, staff.id, notes);
    } catch {}
    revalidatePath('/employee/quotations');
    revalidatePath(`/employee/quotations/${quotationId}`);
    return { success: true, quotation: { id: existing?.id || quotationId, status } };
  } catch (err: any) {
    return { success: false, error: err.message };
  }
}

export async function convertQuotationToBookingAction(quotationId: string, _actorId?: string) {
  try {
    const staff = await requirePermission('bookings.create');

    const dbQuo = await prisma.quotation.findFirst({
      where: { OR: [{ id: quotationId }, { quotationReference: quotationId }], isDeleted: false },
      include: { booking: true },
    });

    if (dbQuo) {
      if (dbQuo.packageId) {
        const linkedPkg = await prisma.package.findUnique({
          where: { id: dbQuo.packageId },
          select: { status: true, isDeleted: true },
        });
        if (linkedPkg && (linkedPkg.isDeleted || linkedPkg.status === 'ARCHIVED')) {
          return {
            success: false,
            error: 'Cannot create a new booking for an archived package. Historical records remain accessible.',
          };
        }
      }
      if (dbQuo.booking) {
        return {
          success: true,
          booking: {
            id: dbQuo.booking.id,
            bookingReference: dbQuo.booking.bookingReference,
            status: dbQuo.booking.status,
          },
        };
      }

      const bookingRef = `VH-BKG-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${Math.floor(1000 + Math.random() * 9000)}`;
      const pkgOptions = Array.isArray(dbQuo.packageOptionsJson) ? (dbQuo.packageOptionsJson as any[]) : [];
      const chosenOpt =
        dbQuo.selectedOptionIndex !== null && dbQuo.selectedOptionIndex !== undefined
          ? pkgOptions[dbQuo.selectedOptionIndex] || null
          : null;
      const totalAmt = Number((chosenOpt?.priceInr > 0 ? chosenOpt.priceInr : dbQuo.totalAmountInr) || 0);
      const startDate = dbQuo.travelStartDate || new Date();
      const endDate =
        dbQuo.travelEndDate ||
        new Date(startDate.getTime() + Math.max(1, dbQuo.durationNights || 7) * 86400000);
      const paxCount = Math.max(1, (dbQuo.adultsCount || 2) + (dbQuo.childrenCount || 0));

      const dbBooking = await prisma.$transaction(
        async (tx) => {
          // Enforce fixed-departure capacity atomically to prevent overbooking
          if (dbQuo.packageDepartureId) {
            const dep = await tx.packageDeparture.findUnique({
              where: { id: dbQuo.packageDepartureId },
            });
            if (dep && dep.departureType === 'FIXED' && dep.availableSeats !== null) {
              if (dep.availableSeats < paxCount) {
                throw new Error(
                  `Insufficient seats on fixed departure (${dep.availableSeats} available, ${paxCount} requested).`
                );
              }
              const nextSeats = dep.availableSeats - paxCount;
              await tx.packageDeparture.update({
                where: { id: dep.id },
                data: {
                  availableSeats: nextSeats,
                  status: nextSeats === 0 ? 'SOLD_OUT' : nextSeats <= 5 ? 'LIMITED' : dep.status,
                },
              });
            }
          }

          const snapshot = {
            title: dbQuo.title,
            destination: dbQuo.destination,
            durationNights: dbQuo.durationNights,
            durationDays: dbQuo.durationDays,
            selectedOption: chosenOpt,
            hotelCategory: chosenOpt?.hotelCategory || dbQuo.hotelCategory,
            transportType: chosenOpt?.transportType || dbQuo.transportType,
            mealPlan: chosenOpt?.mealPlan || dbQuo.mealPlan,
            itinerary: dbQuo.itineraryJson || [],
            inclusions: dbQuo.inclusions || [],
            exclusions: dbQuo.exclusions || [],
            cancellationPolicy: dbQuo.cancellationPolicy || null,
          };

          const created = await tx.booking.create({
            data: {
              bookingReference: bookingRef,
              quotationId: dbQuo.id,
              leadId: dbQuo.leadId,
              customerId: dbQuo.customerId,
              managedByUserId: staff.id,
              packageId: dbQuo.packageId || null,
              packageVariantId: dbQuo.packageVariantId || null,
              packageDepartureId: dbQuo.packageDepartureId || null,
              passengerCount: paxCount,
              packageSnapshotJson: snapshot as any,
              specialRequests: dbQuo.customerNotes || null,
              status: 'DRAFT',
              travelStartDate: startDate,
              travelEndDate: endDate,
              totalAmountInr: totalAmt,
              paidAmountInr: 0,
              balanceAmountInr: totalAmt,
            },
          });

          if (dbQuo.quotationType === 'PACKAGE') {
            await tx.bookingServiceComponent.createMany({
              data: [
                {
                  bookingId: created.id,
                  category: 'HOTELS',
                  serviceName: `Accommodation (${snapshot.hotelCategory || 'Configured Tier'})`,
                  serviceStatus: 'REQUESTED',
                  costAmountInr: 0,
                  sellingAmountInr: totalAmt,
                  startDate,
                  endDate,
                },
                {
                  bookingId: created.id,
                  category: 'TRANSFERS',
                  serviceName: `Transport (${snapshot.transportType || 'As per itinerary'})`,
                  serviceStatus: 'REQUESTED',
                  costAmountInr: 0,
                  sellingAmountInr: 0,
                  startDate,
                  endDate,
                },
              ],
            });
          }

          await tx.quotation.update({
            where: { id: dbQuo.id },
            data: {
              status: 'ACCEPTED',
              customerAcceptedAt: dbQuo.customerAcceptedAt || new Date(),
            },
          });

          if (dbQuo.leadId) {
            await tx.lead.update({
              where: { id: dbQuo.leadId },
              data: { stage: 'WON' },
            });
          }

          return created;
        },
        { maxWait: 10000, timeout: 30000 }
      );

      revalidatePath('/employee/quotations');
      revalidatePath('/employee/bookings');
      revalidatePath('/admin/bookings');
      revalidatePath('/employee/leads');
      return {
        success: true,
        booking: {
          ...dbBooking,
          totalAmountInr: Number(dbBooking.totalAmountInr),
          paidAmountInr: Number(dbBooking.paidAmountInr),
          balanceAmountInr: Number(dbBooking.balanceAmountInr),
        },
      };
    }

    const booking = crmRepo.convertQuotationToBooking(quotationId, staff.id);
    revalidatePath('/employee/quotations');
    revalidatePath('/employee/bookings');
    revalidatePath('/employee/leads');
    return { success: true, booking };
  } catch (err: any) {
    return { success: false, error: err.message };
  }
}

// ----------------------------------------------------
// 2. BOOKING ACTIONS (PRISMA-FIRST)
// ----------------------------------------------------

export async function createManualBookingAction(data: {
  customerId: string;
  leadId?: string;
  serviceType: 'FLIGHT' | 'PACKAGE' | 'VISA' | 'GENERAL';
  managedByUserId: string;
  travelStartDate: string;
  travelEndDate: string;
  totalAmountInr: number;
  initialPaidAmountInr?: number;
  status?: BookingRecord['status'];
}) {
  try {
    const staff = await requirePermission('bookings.create');
    const bookingRef = `VH-BKG-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${Math.floor(1000 + Math.random() * 9000)}`;
    const totalAmt = Math.max(0, Number(data.totalAmountInr) || 0);
    const paidAmt = Math.max(0, Math.min(totalAmt, Number(data.initialPaidAmountInr) || 0));
    const balanceAmt = Math.max(0, totalAmt - paidAmt);

    const dbBooking = await prisma.booking.create({
      data: {
        bookingReference: bookingRef,
        customerId: data.customerId,
        leadId: data.leadId || null,
        managedByUserId: staff.id,
        status: paidAmt >= totalAmt && totalAmt > 0 ? 'CONFIRMED' : paidAmt > 0 ? 'PENDING' : 'DRAFT',
        travelStartDate: new Date(data.travelStartDate),
        travelEndDate: new Date(data.travelEndDate),
        totalAmountInr: totalAmt,
        paidAmountInr: paidAmt,
        balanceAmountInr: balanceAmt,
      },
    });

    revalidatePath('/employee/bookings');
    revalidatePath('/admin/bookings');
    return {
      success: true,
      booking: {
        ...dbBooking,
        totalAmountInr: Number(dbBooking.totalAmountInr),
        paidAmountInr: Number(dbBooking.paidAmountInr),
        balanceAmountInr: Number(dbBooking.balanceAmountInr),
      },
    };
  } catch (err: any) {
    return { success: false, error: err.message };
  }
}

export async function updateBookingStatusAction(
  bookingId: string,
  status: BookingRecord['status'],
  _actorId?: string,
  notes?: string
) {
  try {
    const staff = await requirePermission('bookings.edit');
    const existing = await prisma.booking.findFirst({
      where: { OR: [{ id: bookingId }, { bookingReference: bookingId }], isDeleted: false },
    });
    if (existing) {
      const updated = await prisma.booking.update({
        where: { id: existing.id },
        data: { status: status as any },
      });
      await prisma.auditLog.create({
        data: {
          userId: staff.id,
          action: 'BOOKING_STATUS_UPDATED',
          entityType: 'Booking',
          entityId: existing.id,
          afterDataJson: { status, notes },
        },
      });
      revalidatePath('/employee/bookings');
      revalidatePath('/admin/bookings');
      revalidatePath(`/admin/bookings/${existing.id}`);
      revalidatePath(`/employee/bookings/${existing.id}`);
      return {
        success: true,
        booking: {
          ...updated,
          totalAmountInr: Number(updated.totalAmountInr),
          paidAmountInr: Number(updated.paidAmountInr),
          balanceAmountInr: Number(updated.balanceAmountInr),
        },
      };
    }

    const booking = crmRepo.updateBookingStatus(bookingId, status, staff.id, notes);
    revalidatePath('/employee/bookings');
    revalidatePath(`/employee/bookings/${bookingId}`);
    return { success: true, booking };
  } catch (err: any) {
    return { success: false, error: err.message };
  }
}

export async function updateBookingServiceComponentAction(
  serviceId: string,
  updates: Partial<BookingServiceComponent>,
  _actorId?: string
) {
  try {
    const staff = await requirePermission('bookings.edit');
    const existing = await prisma.bookingServiceComponent.findUnique({ where: { id: serviceId } });
    if (existing) {
      const updated = await prisma.bookingServiceComponent.update({
        where: { id: serviceId },
        data: {
          serviceStatus: (updates.status ?? undefined) as any,
          supplierName: updates.supplierName ?? undefined,
          supplierConfirmationReference: updates.internalReference ?? undefined,
          customerConfirmationReference: updates.customerConfirmationRef ?? undefined,
        },
      });
      revalidatePath('/employee/bookings');
      revalidatePath('/admin/bookings');
      return { success: true, component: updated };
    }
    const component = crmRepo.updateBookingService(serviceId, updates, staff.id);
    revalidatePath('/employee/bookings');
    return { success: true, component };
  } catch (err: any) {
    return { success: false, error: err.message };
  }
}

export async function addBookingServiceComponentAction(arg1: any, arg2?: any) {
  try {
    const staff = await requirePermission('bookings.edit');
    const bId: string = typeof arg1 === 'string' ? arg1 : arg1.bookingId;
    const comp: any = typeof arg1 === 'string' ? arg2 : arg1;

    const dbBooking = await prisma.booking.findFirst({
      where: { OR: [{ id: bId }, { bookingReference: bId }], isDeleted: false },
    });
    if (dbBooking) {
      const created = await prisma.bookingServiceComponent.create({
        data: {
          bookingId: dbBooking.id,
          category: (comp.serviceCategory || 'OTHER') as any,
          serviceName: comp.serviceName || 'Travel Service',
          supplierName: comp.supplierName || null,
          supplierConfirmationReference: comp.internalReference || null,
          customerConfirmationReference: comp.customerConfirmationRef || null,
          serviceStatus: (comp.status || 'REQUESTED') as any,
          costAmountInr: Number(comp.costAmountInr || 0),
          sellingAmountInr: Number(comp.sellingAmountInr || 0),
        },
      });
      revalidatePath(`/employee/bookings/${dbBooking.id}`);
      revalidatePath(`/admin/bookings/${dbBooking.id}`);
      return { success: true, component: created };
    }

    const created = crmRepo.addBookingService({ ...comp, bookingId: bId });
    revalidatePath(`/employee/bookings/${bId}`);
    return { success: true, component: created };
  } catch (err: any) {
    return { success: false, error: err.message };
  }
}

// ----------------------------------------------------
// 3. PAYMENT & REFUND ACTIONS (PRISMA-FIRST)
// ----------------------------------------------------

export async function recordPaymentAction(data: {
  bookingId: string;
  amountInr: number;
  paymentMethod: PaymentRecord['paymentMethod'];
  bankTransactionRef?: string;
  upiRef?: string;
  chequeDetails?: string;
  internalNotes?: string;
  recordedByUserId?: string;
}) {
  try {
    const staff = await requirePermission('payments.record');
    const dbBooking = await prisma.booking.findFirst({
      where: {
        OR: [{ id: data.bookingId }, { bookingReference: data.bookingId }],
        isDeleted: false,
      },
    });

    if (dbBooking) {
      const amount = Math.max(0, Number(data.amountInr) || 0);
      if (amount <= 0) return { success: false, error: 'Payment amount must be greater than zero.' };

      const paymentRef = `VH-PAY-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${Math.floor(1000 + Math.random() * 9000)}`;
      const payment = await prisma.paymentRecord.create({
        data: {
          paymentReference: paymentRef,
          bookingId: dbBooking.id,
          recordedByUserId: staff.id,
          amount: amount,
          paymentMethod: data.paymentMethod as any,
          transactionReference: data.bankTransactionRef || data.upiRef || null,
          paymentStatus: 'COMPLETED',
          receivedDate: new Date(),
          notes: data.internalNotes || null,
        },
      });

      const allCompleted = await prisma.paymentRecord.findMany({
        where: { bookingId: dbBooking.id, paymentStatus: 'COMPLETED' },
        select: { amount: true },
      });
      const totalPaid = allCompleted.reduce((acc, p) => acc + Number(p.amount || 0), 0);
      const totalAmt = Number(dbBooking.totalAmountInr || 0);
      const nextBalance = Math.max(0, totalAmt - totalPaid);
      const nextStatus =
        totalPaid >= totalAmt && totalAmt > 0
          ? 'CONFIRMED'
          : totalPaid > 0
          ? 'PENDING_CONFIRMATION'
          : dbBooking.status;

      await prisma.booking.update({
        where: { id: dbBooking.id },
        data: {
          paidAmountInr: totalPaid,
          balanceAmountInr: nextBalance,
          status: nextStatus as any,
          ...(nextStatus === 'CONFIRMED' ? { confirmedAt: new Date(), confirmedByUserId: staff.id } : {}),
        },
      });

      // Idempotent balance payment reminder task
      if (nextBalance > 0) {
        const existingTask = await prisma.staffTask.findFirst({
          where: {
            bookingId: dbBooking.id,
            status: { in: ['NEW', 'ASSIGNED', 'IN_PROGRESS'] },
            title: { contains: 'Balance payment' },
          },
          select: { id: true },
        });
        if (!existingTask) {
          await prisma.staffTask
            .create({
              data: {
                taskNumber: `TSK-${Date.now().toString().slice(-6)}-${Math.floor(10 + Math.random() * 89)}`,
                title: `Balance payment follow-up: ${dbBooking.bookingReference}`,
                description: `Remaining balance ₹${nextBalance.toLocaleString('en-IN')} due before departure.`,
                priority: 'HIGH',
                status: 'ASSIGNED',
                bookingId: dbBooking.id,
                customerId: dbBooking.customerId,
                createdById: staff.id,
                assignedToId: dbBooking.managedByUserId,
                dueDate: new Date(
                  Math.max(Date.now() + 86400000, dbBooking.travelStartDate.getTime() - 7 * 86400000)
                ),
              },
            })
            .catch(() => {});
        }
      }

      revalidatePath('/admin/bookings');
      revalidatePath(`/admin/bookings/${dbBooking.id}`);
      revalidatePath('/admin/payments');
      revalidatePath('/admin/invoices');
      revalidatePath('/employee/bookings');
      revalidatePath(`/employee/bookings/${dbBooking.id}`);
      return { success: true, payment: { ...payment, amount: Number(payment.amount), amountInr: Number(payment.amount) } };
    }

    const payment = crmRepo.recordPayment({
      ...data,
      recordedByUserId: staff.id,
    });
    revalidatePath('/employee/bookings');
    revalidatePath(`/employee/bookings/${data.bookingId}`);
    return { success: true, payment };
  } catch (err: any) {
    return { success: false, error: err.message };
  }
}

export async function recordRefundAction(
  paymentId: string,
  refundAmount: number,
  refundReference: string,
  _actorId?: string
) {
  try {
    const staff = await requirePermission('payments.record');
    const existing = await prisma.paymentRecord.findUnique({ where: { id: paymentId } });
    if (existing) {
      const updated = await prisma.paymentRecord.update({
        where: { id: paymentId },
        data: {
          paymentStatus: 'REFUNDED',
          refundReference,
          refundedAmount: refundAmount,
          refundedAt: new Date(),
          notes: `${existing.notes ? `${existing.notes} | ` : ''}Refund ₹${refundAmount} (Ref: ${refundReference})`,
        },
      });
      const allCompleted = await prisma.paymentRecord.findMany({
        where: { bookingId: existing.bookingId, paymentStatus: 'COMPLETED' },
        select: { amount: true },
      });
      const booking = await prisma.booking.findUnique({ where: { id: existing.bookingId } });
      if (booking) {
        const totalPaid = allCompleted.reduce((acc, p) => acc + Number(p.amount || 0), 0);
        await prisma.booking.update({
          where: { id: booking.id },
          data: {
            paidAmountInr: totalPaid,
            balanceAmountInr: Math.max(0, Number(booking.totalAmountInr) - totalPaid),
          },
        });
      }
      revalidatePath('/admin/payments');
      revalidatePath('/admin/bookings');
      revalidatePath('/employee/bookings');
      return { success: true, payment: { ...updated, amount: Number(updated.amount), amountInr: Number(updated.amount) } };
    }

    const payment = crmRepo.recordRefund(paymentId, refundAmount, refundReference, staff.id);
    revalidatePath('/employee/bookings');
    return { success: true, payment };
  } catch (err: any) {
    return { success: false, error: err.message };
  }
}

// ----------------------------------------------------
// 4. CUSTOMER UPDATE COMPOSER ACTIONS (PRISMA-FIRST)
// ----------------------------------------------------

export async function sendCustomerUpdateAction(payload: {
  customerId: string;
  leadId?: string;
  bookingId?: string;
  quotationId?: string;
  senderUserId?: string;
  senderUserName?: string;
  channel: CommunicationChannel;
  category: UpdateCategory;
  templateTitle: string;
  subject?: string;
  content: string;
  recipientContact: string;
}) {
  try {
    const staff = await requirePermission('customers.view');
    let customerName = 'Valued Traveler';
    const dbCust = await prisma.customer.findUnique({ where: { id: payload.customerId } }).catch(() => null);
    if (dbCust?.fullName) {
      customerName = dbCust.fullName;
    } else {
      const crmCustomer = crmRepo.getCustomerById(payload.customerId);
      if (crmCustomer?.fullName) customerName = crmCustomer.fullName;
    }

    let deliveryStatus: 'SENT' | 'DELIVERED' | 'FAILED' | 'SIMULATED' = 'SENT';
    let providerMessageId: string | undefined;
    let errorMessage: string | undefined;

    if (payload.channel === 'EMAIL') {
      const emailSubject = payload.subject || `${payload.templateTitle} – Varni Holidays`;
      const emailHtml = buildVarniEmailHtml({
        to: payload.recipientContact,
        toName: customerName,
        subject: emailSubject,
        headline: payload.templateTitle || 'Travel Itinerary & Concierge Update',
        bodyHtml: payload.content.replace(/\n/g, '<br/>'),
        bookingRef: payload.bookingId,
        quotationRef: payload.quotationId,
      });

      const emailRes = await sendCustomerEmail({
        to: payload.recipientContact,
        toName: customerName,
        subject: emailSubject,
        customHtml: emailHtml,
      });

      deliveryStatus = emailRes.success
        ? emailRes.providerStatus === 'SIMULATED'
          ? 'SIMULATED'
          : 'SENT'
        : 'FAILED';
      providerMessageId = emailRes.messageId;
      errorMessage = emailRes.error;
    } else if (payload.channel === 'WHATSAPP') {
      const waRes = await sendCustomerWhatsApp({
        phoneNumber: payload.recipientContact,
        recipientName: customerName,
        category: payload.category,
        messageText: payload.content,
      });

      deliveryStatus = waRes.success
        ? waRes.deliveryStatus === 'CLICK_TO_CHAT_TRIGGERED'
          ? 'SIMULATED'
          : 'SENT'
        : 'FAILED';
      providerMessageId = waRes.messageId;
      errorMessage = waRes.error;
    }

    if (dbCust) {
      await prisma.customerUpdate.create({
        data: {
          customerId: dbCust.id,
          leadId: payload.leadId || null,
          sentByUserId: staff.id,
          channel: payload.channel as any,
          category: String(payload.category),
          subject: payload.subject || payload.templateTitle,
          messageContent: payload.content,
          status: deliveryStatus === 'SIMULATED' ? 'SENT' : (deliveryStatus as any),
          providerMessageId: providerMessageId || null,
          failureReason: errorMessage || null,
        },
      }).catch((e) => console.warn('[CustomerUpdate Prisma Log warning]:', e));
    }

    const log = crmRepo.logCommunication({
      customerId: payload.customerId,
      customerName,
      customerContact: payload.recipientContact,
      leadId: payload.leadId,
      bookingId: payload.bookingId,
      quotationId: payload.quotationId,
      senderUserId: staff.id,
      senderUserName: staff.fullName,
      templateKey: payload.category,
      templateTitle: payload.templateTitle,
      channel: payload.channel,
      subject: payload.subject || payload.templateTitle,
      content: payload.content,
      providerRef: providerMessageId,
      deliveryStatus: deliveryStatus === 'SIMULATED' ? 'SENT' : deliveryStatus,
      errorDetails: errorMessage || null,
    });

    revalidatePath(`/employee/customers/${payload.customerId}`);
    revalidatePath(`/admin/customers/${payload.customerId}`);
    revalidatePath('/admin/communications/emails');
    revalidatePath('/admin/communications/whatsapp');

    const whatsappUrl = payload.channel === 'WHATSAPP'
      ? buildClickToChatUrl(payload.recipientContact, payload.content, customerName)
      : undefined;

    return {
      success: deliveryStatus !== 'FAILED',
      log,
      deliveryStatus,
      whatsappUrl,
      clickToChatUrl: whatsappUrl,
      error: errorMessage,
    };
  } catch (err: any) {
    return { success: false, error: err.message };
  }
}

// ----------------------------------------------------
// 5. READ QUERIES (PRISMA-FIRST)
// ----------------------------------------------------

export async function getBookingsAction(customerId?: string) {
  try {
    await requirePermission('bookings.view');
    const dbBookings = await prisma.booking.findMany({
      where: {
        isDeleted: false,
        ...(customerId ? { customerId } : {}),
      },
      include: {
        customer: { select: { id: true, fullName: true, phoneNumber: true, email: true } },
        managedBy: { select: { id: true, fullName: true } },
        lead: { select: { id: true, referenceId: true, serviceType: true, destination: true, title: true } },
        payments: { orderBy: { createdAt: 'desc' } },
      },
      orderBy: { createdAt: 'desc' },
    });

    const mapped = dbBookings.map((b) => ({
      id: b.id,
      bookingReference: b.bookingReference,
      customerId: b.customerId,
      customerName: b.customer?.fullName || 'Client',
      customerPhone: b.customer?.phoneNumber || '',
      customer: b.customer,
      leadId: b.leadId,
      serviceType: b.lead?.serviceType || 'PACKAGE',
      destination: b.lead?.destination || b.lead?.title || 'Travel Booking',
      managedByUserId: b.managedByUserId,
      managedByName: b.managedBy?.fullName || 'Staff',
      status: b.status,
      travelStartDate: b.travelStartDate.toISOString(),
      travelEndDate: b.travelEndDate.toISOString(),
      totalAmountInr: Number(b.totalAmountInr || 0),
      totalAmount: Number(b.totalAmountInr || 0),
      paidAmountInr: Number(b.paidAmountInr || 0),
      paidAmount: Number(b.paidAmountInr || 0),
      balanceAmountInr: Number(b.balanceAmountInr || 0),
      payments: b.payments.map((p) => ({
        id: p.id,
        paymentReference: p.paymentReference,
        amount: Number(p.amount || 0),
        amountInr: Number(p.amount || 0),
        method: p.paymentMethod,
        paymentMethod: p.paymentMethod,
        transactionRef: p.transactionReference,
        status: p.paymentStatus,
        createdAt: p.createdAt.toISOString(),
      })),
      createdAt: b.createdAt.toISOString(),
    }));

    return { success: true, bookings: mapped };
  } catch (err: any) {
    return { success: false, error: err.message, bookings: [] };
  }
}

export async function getCommunicationsAction(filter?: {
  customerId?: string;
  leadId?: string;
  bookingId?: string;
  channel?: string;
}) {
  try {
    await requirePermission('customers.view');
    const results: any[] = [];
    const wantEmail = !filter?.channel || filter.channel === 'EMAIL';
    const wantWhatsApp = !filter?.channel || filter.channel === 'WHATSAPP';

    const updates = await prisma.customerUpdate.findMany({
      where: {
        ...(filter?.customerId ? { customerId: filter.customerId } : {}),
        ...(filter?.leadId ? { leadId: filter.leadId } : {}),
        ...(filter?.channel ? { channel: filter.channel as any } : {}),
      },
      include: {
        customer: { select: { fullName: true, email: true, phoneNumber: true } },
        sentBy: { select: { fullName: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });

    for (const u of updates) {
      results.push({
        id: u.id,
        channel: u.channel,
        category: u.category,
        customerId: u.customerId,
        customerName: u.customer?.fullName || 'Client',
        recipientContact: u.channel === 'EMAIL' ? u.customer?.email || '' : u.customer?.phoneNumber || '',
        subject: u.subject,
        content: u.messageContent,
        deliveryStatus: u.status,
        sentByName: u.sentBy?.fullName || 'Staff',
        createdAt: u.createdAt.toISOString(),
      });
    }

    if (wantEmail) {
      const qLogs = await prisma.quotationEmailLog.findMany({
        include: {
          quotation: { select: { customerId: true, leadId: true, quotationReference: true } },
        },
        orderBy: { sentAt: 'desc' },
        take: 100,
      });
      for (const q of qLogs) {
        if (filter?.customerId && q.quotation.customerId !== filter.customerId) continue;
        results.push({
          id: `quo-mail-${q.id}`,
          channel: 'EMAIL',
          category: 'QUOTATION_PREPARED',
          customerId: q.quotation.customerId,
          customerName: q.recipientName || 'Client',
          recipientContact: q.recipientEmail,
          subject: q.subject,
          content: q.messageBody || `Quotation ${q.quotation.quotationReference}`,
          deliveryStatus: q.status,
          sentByName: 'Quotation Desk',
          createdAt: q.sentAt.toISOString(),
        });
      }
    }

    const pNotifs = await prisma.passengerNotification.findMany({
      where: {
        ...(filter?.customerId ? { customerId: filter.customerId } : {}),
        ...(filter?.channel ? { channel: filter.channel as any } : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });

    for (const pn of pNotifs) {
      if ((pn.channel === 'EMAIL' && !wantEmail) || (pn.channel === 'WHATSAPP' && !wantWhatsApp)) continue;
      const meta = (pn.metadata as Record<string, any> | null) || {};
      results.push({
        id: `pn-${pn.id}`,
        channel: pn.channel,
        category: pn.type,
        customerId: pn.customerId,
        customerName: 'Passenger',
        recipientContact: pn.channel === 'EMAIL' ? pn.recipientEmail : pn.recipientPhone,
        subject: meta.subject || pn.type,
        content: meta.messagePreview || `${pn.type} notification`,
        deliveryStatus: pn.status,
        sentByName: 'Flight Operations',
        createdAt: pn.createdAt.toISOString(),
      });
    }

    if (wantWhatsApp) {
      const waMsgs = await prisma.whatsAppMessage.findMany({
        orderBy: { timestamp: 'desc' },
        take: 100,
      });
      for (const wm of waMsgs) {
        results.push({
          id: `wa-${wm.id}`,
          channel: 'WHATSAPP',
          category: wm.direction,
          recipientContact: wm.senderId,
          subject: `WhatsApp (${wm.direction})`,
          content: wm.content,
          deliveryStatus: wm.status,
          sentByName: wm.direction === 'OUTBOUND' ? 'Staff' : 'Customer',
          createdAt: wm.timestamp.toISOString(),
        });
      }
    }

    results.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    return { success: true, logs: results };
  } catch (err: any) {
    return { success: false, error: err.message, logs: [] };
  }
}

export async function getCustomerTimelineAction(customerId: string) {
  try {
    await requirePermission('customers.view');
    const timeline = crmRepo.getCustomerTimeline(customerId);
    return { success: true, timeline };
  } catch (err: any) {
    return { success: false, error: err.message, timeline: [] };
  }
}

export async function getBookingDetailsAction(bookingId: string) {
  try {
    await requirePermission('bookings.view');
    const dbBooking = await prisma.booking.findFirst({
      where: {
        OR: [{ id: bookingId }, { bookingReference: bookingId }],
        isDeleted: false,
      },
      include: {
        customer: true,
        lead: true,
        managedBy: { select: { id: true, fullName: true } },
        payments: { orderBy: { createdAt: 'desc' } },
      },
    });

    if (dbBooking) {
      const serviceComponents = await prisma.bookingServiceComponent.findMany({
        where: { bookingId: dbBooking.id },
        orderBy: { createdAt: 'asc' },
      });
      const booking = {
        ...dbBooking,
        serviceType: dbBooking.lead?.serviceType || 'PACKAGE',
        destination: dbBooking.lead?.destination || dbBooking.lead?.title || 'Travel Reservation',
        customerName: dbBooking.customer?.fullName || 'Client',
        totalAmountInr: Number(dbBooking.totalAmountInr || 0),
        totalAmount: Number(dbBooking.totalAmountInr || 0),
        paidAmountInr: Number(dbBooking.paidAmountInr || 0),
        paidAmount: Number(dbBooking.paidAmountInr || 0),
        balanceAmountInr: Number(dbBooking.balanceAmountInr || 0),
      };
      const payments = dbBooking.payments.map((p) => ({
        ...p,
        amountInr: Number(p.amount || 0),
        amount: Number(p.amount || 0),
      }));
      return {
        success: true,
        booking,
        services: serviceComponents,
        payments,
        customer: dbBooking.customer,
      };
    }

    const booking = crmRepo.getBookingById(bookingId);
    if (!booking) return { success: false, error: 'Booking not found' };
    const services = crmRepo.getBookingServices(booking.id);
    const payments = crmRepo.getPayments(booking.id);
    const customer = crmRepo.getCustomerById(booking.customerId);
    return { success: true, booking, services, payments, customer };
  } catch (err: any) {
    return { success: false, error: err.message };
  }
}

export async function getQuotationDetailsAction(quotationId: string, accessToken?: string) {
  try {
    const staff = await getSessionUser();
    const hasValidToken = verifyQuotationAccessToken(quotationId, accessToken);
    if (!staff && !hasValidToken) {
      return { success: false, error: 'Unauthorized quotation access.' };
    }

    const dbQuo = await prisma.quotation.findFirst({
      where: {
        OR: [{ id: quotationId }, { quotationReference: quotationId }],
      },
      include: {
        customer: true,
        lead: true,
        lineItems: true,
        createdByUser: true,
        attachments: {
          select: {
            id: true,
            quotationId: true,
            fileName: true,
            fileSize: true,
            mimeType: true,
            downloadToken: true,
            createdAt: true,
          },
          orderBy: { createdAt: 'asc' },
        },
      },
    });

    if (dbQuo) {
      const snap = dbQuo.pricingSnapshotJson as any;
      const flightDetails = (dbQuo.flightDetailsJson as any) || undefined;
      const lineItems = dbQuo.lineItems.map((li) => ({
        itemOrder: li.itemOrder,
        description: li.title || li.description || 'Travel Service',
        serviceCategory: li.serviceType,
        quantity: li.quantity,
        unitPriceInr: Number(li.unitPriceInr),
        totalPriceInr: Number(li.totalPriceInr),
      }));

      return {
        success: true,
        quotation: {
          id: dbQuo.id,
          quotationNumber: dbQuo.quotationReference,
          quotationType: dbQuo.quotationType || 'PACKAGE',
          leadId: dbQuo.leadId,
          customerId: dbQuo.customerId,
          createdByUserId: dbQuo.createdByUserId,
          createdByName: dbQuo.createdByUser?.fullName || 'Neel Patel',
          status: dbQuo.status,
          title: dbQuo.title || snap?.title || dbQuo.customerNotes || 'Customized Travel Quotation',
          destination: dbQuo.destination,
          durationNights: dbQuo.durationNights,
          durationDays: dbQuo.durationDays,
          travelStartDate: dbQuo.travelStartDate?.toISOString() || null,
          travelEndDate: dbQuo.travelEndDate?.toISOString() || null,
          hotelCategory: dbQuo.hotelCategory,
          mealPlan: dbQuo.mealPlan,
          transportType: dbQuo.transportType,
          adultsCount: flightDetails?.adultsCount || dbQuo.adultsCount || 2,
          childrenCount: flightDetails?.childrenCount ?? dbQuo.childrenCount ?? 0,
          infantsCount: flightDetails?.infantsCount ?? 0,
          roomsCount: dbQuo.roomsCount || 1,
          currency: flightDetails?.currency || dbQuo.currency || 'INR',
          flightDetails,
          packageOptions: (dbQuo.packageOptionsJson as any) || [],
          selectedOptionIndex: dbQuo.selectedOptionIndex ?? null,
          itineraryDays: (dbQuo.itineraryJson as any) || [],
          hotelDetails: (dbQuo.hotelDetailsJson as any) || undefined,
          cancellationPolicy: dbQuo.cancellationPolicy || null,
          customerModificationRequest: dbQuo.customerModificationRequest || null,
          customerNotes: dbQuo.customerNotes || null,
          attachments: dbQuo.attachments.map((a) => ({
            ...a,
            createdAt: a.createdAt.toISOString(),
          })),
          subtotalInr: Number(dbQuo.subtotalAmountInr || dbQuo.totalAmountInr),
          taxesInr: Number(dbQuo.taxAmountInr || 0),
          discountInr: Number(dbQuo.discountAmountInr || 0),
          totalAmountInr: Number(dbQuo.totalAmountInr),
          validUntil: dbQuo.validUntil.toISOString(),
          terms: dbQuo.termsAndConditions || '50% advance for booking confirmation. Balance due 7 days prior to travel.',
          inclusions: snap?.inclusions || (dbQuo as any).inclusions || ['Accommodation with breakfast', 'Private AC Vehicle & Chauffeur', 'Tolls, parking, and driver allowances'],
          exclusions: snap?.exclusions || (dbQuo as any).exclusions || ['Airfare (unless specified)', 'Personal expenses', 'Monument entry fees'],
          lineItems,
          createdAt: dbQuo.createdAt.toISOString(),
        },
        customer: dbQuo.customer,
        lead: dbQuo.lead,
        lineItems,
      };
    }

    const quotation = crmRepo.getQuotationById(quotationId);
    if (!quotation) return { success: false, error: 'Quotation not found' };
    const customer = crmRepo.getCustomerById(quotation.customerId);
    const lead = crmRepo.getLeadById(quotation.leadId);
    return {
      success: true,
      quotation,
      customer,
      lead,
      lineItems: quotation.lineItems,
    };
  } catch (err: any) {
    return { success: false, error: err.message };
  }
}

export async function selectQuotationOptionByTokenAction(
  quotationId: string,
  accessToken: string,
  optionIndex: number
) {
  try {
    if (!verifyQuotationAccessToken(quotationId, accessToken)) {
      return { success: false, error: 'Invalid or expired quotation access token.' };
    }
    const existing = await prisma.quotation.findFirst({
      where: {
        OR: [{ id: quotationId }, { quotationReference: quotationId }],
        isDeleted: false,
      },
    });
    if (!existing) return { success: false, error: 'Quotation not found.' };
    if (existing.status === 'EXPIRED' || existing.validUntil < new Date()) {
      return { success: false, error: 'This quotation has expired and can no longer be modified.' };
    }
    if (!['DRAFT', 'SENT'].includes(existing.status)) {
      return { success: false, error: `Quotation in status "${existing.status}" cannot be modified.` };
    }
    const options = Array.isArray(existing.packageOptionsJson)
      ? (existing.packageOptionsJson as any[])
      : [];
    const chosen = options[optionIndex];
    if (!chosen) return { success: false, error: 'Invalid option selected.' };

    const nextPrice = Number(chosen.priceInr || 0);
    await prisma.quotation.update({
      where: { id: existing.id },
      data: {
        selectedOptionIndex: optionIndex,
        hotelCategory: chosen.hotelCategory || existing.hotelCategory,
        transportType: chosen.transportType || existing.transportType,
        mealPlan: chosen.mealPlan || existing.mealPlan,
        ...(nextPrice > 0 ? { totalAmountInr: nextPrice } : {}),
      },
    });

    return {
      success: true,
      selectedOptionIndex: optionIndex,
      totalAmountInr: nextPrice > 0 ? nextPrice : Number(existing.totalAmountInr),
    };
  } catch (err: any) {
    return { success: false, error: err.message || 'Failed to save option selection.' };
  }
}

export async function acceptQuotationByTokenAction(
  quotationId: string,
  accessToken: string,
  selectedOptionIndex?: number
) {
  try {
    if (!verifyQuotationAccessToken(quotationId, accessToken)) {
      return { success: false, error: 'Invalid or expired quotation access token.' };
    }
    const existing = await prisma.quotation.findFirst({
      where: {
        OR: [{ id: quotationId }, { quotationReference: quotationId }],
        isDeleted: false,
      },
      select: {
        id: true,
        quotationReference: true,
        status: true,
        validUntil: true,
        customerId: true,
        leadId: true,
        createdByUserId: true,
        packageOptionsJson: true,
        selectedOptionIndex: true,
        totalAmountInr: true,
      },
    });
    if (!existing) {
      return { success: false, error: 'Quotation not found.' };
    }
    if (existing.status === 'ACCEPTED') {
      return { success: true, alreadyAccepted: true, status: 'ACCEPTED' };
    }
    if (existing.status === 'EXPIRED' || existing.validUntil < new Date()) {
      return { success: false, error: 'This quotation has expired and cannot be accepted.' };
    }
    if (!['DRAFT', 'SENT'].includes(existing.status)) {
      return { success: false, error: `Quotation in status "${existing.status}" cannot be accepted.` };
    }

    const options = Array.isArray(existing.packageOptionsJson)
      ? (existing.packageOptionsJson as any[])
      : [];
    const finalOptionIdx =
      selectedOptionIndex !== undefined ? selectedOptionIndex : existing.selectedOptionIndex;
    const chosenOpt =
      finalOptionIdx !== null && finalOptionIdx !== undefined ? options[finalOptionIdx] : null;
    const nextTotal =
      chosenOpt && Number(chosenOpt.priceInr || 0) > 0
        ? Number(chosenOpt.priceInr)
        : Number(existing.totalAmountInr);

    await prisma.quotation.update({
      where: { id: existing.id },
      data: {
        status: 'ACCEPTED',
        customerAcceptedAt: new Date(),
        ...(finalOptionIdx !== null && finalOptionIdx !== undefined
          ? { selectedOptionIndex: finalOptionIdx }
          : {}),
        totalAmountInr: nextTotal,
      },
    });

    // Idempotent booking-processing StaffTask
    const existingTask = await prisma.staffTask.findFirst({
      where: {
        quotationId: existing.id,
        status: { in: ['NEW', 'ASSIGNED', 'IN_PROGRESS'] },
      },
      select: { id: true },
    });
    if (!existingTask) {
      await prisma.staffTask
        .create({
          data: {
            taskNumber: `TSK-${Date.now().toString().slice(-6)}-${Math.floor(10 + Math.random() * 89)}`,
            title: `Process booking for accepted quotation ${existing.quotationReference}`,
            description: `Customer accepted proposal${chosenOpt ? ` (${chosenOpt.label})` : ''}. Convert to booking and collect advance.`,
            priority: 'HIGH',
            status: 'ASSIGNED',
            quotationId: existing.id,
            leadId: existing.leadId,
            customerId: existing.customerId,
            createdById: existing.createdByUserId,
            assignedToId: existing.createdByUserId,
            dueDate: new Date(Date.now() + 24 * 60 * 60 * 1000),
          },
        })
        .catch(() => {});
    }

    await prisma.auditLog.create({
      data: {
        action: 'QUOTATION_ACCEPTED',
        entityType: 'Quotation',
        entityId: existing.id,
        afterDataJson: {
          quotationReference: existing.quotationReference,
          status: 'ACCEPTED',
          selectedOptionIndex: finalOptionIdx ?? null,
          totalAmountInr: nextTotal,
          via: 'PUBLIC_TOKEN',
        },
      },
    });

    return { success: true, status: 'ACCEPTED', selectedOptionIndex: finalOptionIdx ?? null };
  } catch (err: any) {
    return { success: false, error: err.message || 'Failed to accept quotation.' };
  }
}

export async function requestQuotationChangesByTokenAction(
  quotationId: string,
  accessToken: string,
  message: string
) {
  try {
    if (!verifyQuotationAccessToken(quotationId, accessToken)) {
      return { success: false, error: 'Invalid or expired quotation access token.' };
    }
    const cleanMsg = (message || '').trim();
    if (cleanMsg.length < 3) {
      return { success: false, error: 'Please describe the changes or clarification you need.' };
    }
    const existing = await prisma.quotation.findFirst({
      where: {
        OR: [{ id: quotationId }, { quotationReference: quotationId }],
        isDeleted: false,
      },
    });
    if (!existing) return { success: false, error: 'Quotation not found.' };
    if (existing.status === 'EXPIRED' || existing.validUntil < new Date()) {
      return { success: false, error: 'This quotation has expired and can no longer be modified.' };
    }
    if (!['DRAFT', 'SENT'].includes(existing.status)) {
      return { success: false, error: `Quotation in status "${existing.status}" cannot be modified.` };
    }

    await prisma.quotation.update({
      where: { id: existing.id },
      data: { customerModificationRequest: cleanMsg },
    });

    await prisma.staffTask
      .create({
        data: {
          taskNumber: `TSK-${Date.now().toString().slice(-6)}-${Math.floor(10 + Math.random() * 89)}`,
          title: `Modification requested on ${existing.quotationReference}`,
          description: cleanMsg,
          priority: 'HIGH',
          status: 'ASSIGNED',
          quotationId: existing.id,
          leadId: existing.leadId,
          customerId: existing.customerId,
          createdById: existing.createdByUserId,
          assignedToId: existing.createdByUserId,
          dueDate: new Date(Date.now() + 12 * 60 * 60 * 1000),
        },
      })
      .catch(() => {});

    return { success: true };
  } catch (err: any) {
    return { success: false, error: err.message || 'Failed to submit change request.' };
  }
}

export async function testEmailConnectionAction(): Promise<{
  success: boolean;
  mode: 'LIVE' | 'UNCONFIGURED';
  message: string;
}> {
  try {
    await requirePermission('settings.manage');

    const apiKey = process.env.RESEND_API_KEY?.trim();
    if (!apiKey) {
      return {
        success: false,
        mode: 'UNCONFIGURED',
        message: 'RESEND_API_KEY is not configured in the server environment.',
      };
    }

    const res = await fetch('https://api.resend.com/domains', {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${apiKey}`,
      },
    });

    if (!res.ok) {
      return {
        success: false,
        mode: 'LIVE',
        message: `Resend API responded with status ${res.status}. Verify API key permissions and domain configuration.`,
      };
    }

    const payload = await res.json().catch(() => ({}));
    const domains = Array.isArray(payload?.data) ? payload.data : [];
    const verifiedDomains = domains
      .filter((d: any) => d?.status === 'verified')
      .map((d: any) => d.name)
      .filter(Boolean);

    return {
      success: true,
      mode: 'LIVE',
      message:
        verifiedDomains.length > 0
          ? `Resend API connection verified. Verified sender domain(s): ${verifiedDomains.join(', ')}.`
          : `Resend API connection verified (${domains.length} domain record(s) found).`,
    };
  } catch (err: any) {
    return {
      success: false,
      mode: 'UNCONFIGURED',
      message: err?.message || 'Unable to verify Resend API connection.',
    };
  }
}
