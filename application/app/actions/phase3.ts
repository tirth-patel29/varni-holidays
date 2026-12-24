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
import { resolveLeadDisplayDetails } from '@/lib/crm/lead-display';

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
      const fd = dbQuo.flightDetailsJson as any;
      const selectedOpt =
        fd?.options?.find((o: any) => o.isSelectedByCustomer || o.id === fd?.selectedOptionId) ||
        fd?.options?.find((o: any) => o.isRecommended || o.id === fd?.recommendedOptionId) ||
        fd?.options?.[0] ||
        null;

      const totalAmt = selectedOpt?.pricing?.totalAmountInr
        ? Number(selectedOpt.pricing.totalAmountInr)
        : Number(dbQuo.totalAmountInr || 0);
      const paxCount =
        (dbQuo.adultsCount || 1) + (dbQuo.childrenCount || 0) + (Number(fd?.infantsCount) || 0);
      const startDate = dbQuo.travelStartDate || new Date();
      const endDate = dbQuo.travelEndDate || new Date(startDate.getTime() + 7 * 86400000);

      const bookingSnapshot =
        dbQuo.quotationType === 'FLIGHT' && fd
          ? {
              sourceQuotationReference: dbQuo.quotationReference,
              quotationType: 'FLIGHT',
              selectedOptionId: selectedOpt?.id || null,
              selectedOptionLabel: selectedOpt?.optionLabel || null,
              tripType: fd.tripType,
              currency: fd.currency || dbQuo.currency || 'INR',
              adultsCount: fd.adultsCount || dbQuo.adultsCount,
              childrenCount: fd.childrenCount ?? dbQuo.childrenCount,
              infantsCount: fd.infantsCount ?? 0,
              selectedOption: selectedOpt,
              ticketingStatus: 'PENDING_TICKET_ISSUANCE',
            }
          : {
              sourceQuotationReference: dbQuo.quotationReference,
              quotationType: dbQuo.quotationType,
              title: dbQuo.title,
              destination: dbQuo.destination,
            };

      const dbBooking = await prisma.booking.create({
        data: {
          bookingReference: bookingRef,
          quotationId: dbQuo.id,
          leadId: dbQuo.leadId,
          customerId: dbQuo.customerId,
          managedByUserId: staff.id,
          status: 'DRAFT',
          passengerCount: paxCount,
          packageSnapshotJson: bookingSnapshot as any,
          specialRequests:
            dbQuo.quotationType === 'FLIGHT'
              ? `Converted from Flight Quotation ${dbQuo.quotationReference}${selectedOpt ? ` (${selectedOpt.optionLabel})` : ''}. Pending airline ticket issuance — seat/ticket not yet issued.`
              : `Converted from Quotation ${dbQuo.quotationReference}.`,
          travelStartDate: startDate,
          travelEndDate: endDate,
          totalAmountInr: totalAmt,
          paidAmountInr: 0,
          balanceAmountInr: totalAmt,
        },
      });

      await prisma.quotation.update({
        where: { id: dbQuo.id },
        data: { status: 'ACCEPTED', customerAcceptedAt: new Date() },
      });

      if (dbQuo.leadId) {
        await prisma.lead.update({
          where: { id: dbQuo.leadId },
          data: { stage: 'WON' },
        }).catch(() => {});
      }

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

export async function getCustomerEnquiriesForBookingAction(customerId: string) {
  try {
    await requirePermission('bookings.create');
    if (!customerId) return { success: true, enquiries: [] };

    const leads = await prisma.lead.findMany({
      where: {
        customerId,
        isDeleted: false,
      },
      include: {
        assignedTo: { select: { id: true, fullName: true } },
        flightDetail: { include: { segments: { orderBy: { segmentOrder: 'asc' } } } },
        packageDetail: { include: { package: { select: { id: true, title: true, destination: true } } } },
        visaDetail: true,
        customHolidayDetail: true,
        insuranceDetail: true,
        quotations: {
          where: { isDeleted: false },
          select: { id: true, quotationReference: true, totalAmountInr: true, flightDetailsJson: true },
          orderBy: { createdAt: 'desc' },
          take: 1,
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 25,
    });

    const enquiries = leads.map((lead) => {
      const resolved = resolveLeadDisplayDetails(lead);
      return {
        id: lead.id,
        referenceId: lead.referenceId,
        serviceType: lead.serviceType,
        stage: lead.stage,
        routeOrDestination: resolved.routeOrDestination,
        travelStartDate: resolved.departureDate || (lead.travelStartDate ? lead.travelStartDate.toISOString().slice(0, 10) : ''),
        travelEndDate: resolved.returnDate || (lead.travelEndDate ? lead.travelEndDate.toISOString().slice(0, 10) : ''),
        passengerCount: resolved.totalPassengers || lead.passengerCount || 1,
        assignedUserId: lead.assignedUserId || null,
        assignedUserName: lead.assignedTo?.fullName || 'Unassigned',
        contactName: lead.contactName || '',
        contactPhone: lead.contactPhone || '',
        contactEmail: lead.contactEmail || '',
        createdAt: lead.createdAt.toISOString(),
        latestQuoteAmountInr: lead.quotations?.[0]?.totalAmountInr ? Number(lead.quotations[0].totalAmountInr) : null,
      };
    });

    return { success: true, enquiries };
  } catch (err: any) {
    console.error('getCustomerEnquiriesForBookingAction error:', err);
    return { success: false, enquiries: [], error: err?.message || 'Failed to load enquiries' };
  }
}

export async function createManualBookingAction(data: {
  customerId?: string;
  manualCustomer?: { fullName: string; phone: string; email?: string };
  leadId?: string | null;
  serviceType: 'FLIGHT' | 'PACKAGE' | 'VISA' | 'HOTEL' | 'GENERAL';
  managedByUserId?: string;
  travelStartDate: string;
  travelEndDate?: string;
  totalAmountInr: number;
  initialPaidAmountInr?: number;
  paymentMethod?: string;
  notes?: string;
  status?: BookingRecord['status'];
}) {
  try {
    const staff = await requirePermission('bookings.create');
    const totalAmt = Math.max(0, Number(data.totalAmountInr) || 0);
    const paidAmt = Math.max(0, Number(data.initialPaidAmountInr) || 0);

    if (totalAmt <= 0) {
      return { success: false, error: 'Total booking amount must be greater than ₹0.' };
    }
    if (paidAmt > totalAmt) {
      return {
        success: false,
        error: `Initial payment (₹${paidAmt.toLocaleString('en-IN')}) cannot exceed total booking amount (₹${totalAmt.toLocaleString('en-IN')}).`,
      };
    }

    const balanceAmt = Math.max(0, totalAmt - paidAmt);
    const bookingRef = `VH-BKG-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${Math.floor(1000 + Math.random() * 9000)}`;

    const startDt = data.travelStartDate ? new Date(data.travelStartDate) : new Date();
    const safeStart = Number.isNaN(startDt.getTime()) ? new Date() : startDt;
    const endDt = data.travelEndDate ? new Date(data.travelEndDate) : safeStart;
    const safeEnd = Number.isNaN(endDt.getTime()) ? safeStart : endDt;

    const result = await prisma.$transaction(async (tx) => {
      let customer = data.customerId
        ? await tx.customer.findFirst({ where: { id: data.customerId, isDeleted: false } })
        : null;

      if (!customer && data.manualCustomer?.fullName && data.manualCustomer?.phone) {
        const digits = data.manualCustomer.phone.replace(/\D/g, '');
        const local10 = digits.length > 10 ? digits.slice(-10) : digits;
        const normPhone = digits.length === 10 ? `+91${digits}` : `+${digits}`;
        customer = await tx.customer.findFirst({
          where: {
            isDeleted: false,
            mergedIntoCustomerId: null,
            OR: [
              ...(normPhone ? [{ normalizedPhone: normPhone }] : []),
              ...(local10 ? [{ phoneNumber: local10 }] : []),
            ],
          },
        });
        if (!customer) {
          customer = await tx.customer.create({
            data: {
              fullName: data.manualCustomer.fullName.trim(),
              phoneCountryCode: '+91',
              phoneNumber: local10 || digits || '0000000000',
              normalizedPhone: normPhone || `+91${local10}`,
              email: data.manualCustomer.email?.trim() || null,
              normalizedEmail: data.manualCustomer.email?.trim().toLowerCase() || null,
            },
          });
        }
      }

      if (!customer) {
        throw new Error('Customer record not found. Please select or enter a valid customer.');
      }

      const linkedLead = data.leadId
        ? await tx.lead.findFirst({ where: { id: data.leadId, isDeleted: false } })
        : null;

      const managerId = linkedLead?.assignedUserId || data.managedByUserId || staff.id;

      const dbBooking = await tx.booking.create({
        data: {
          bookingReference: bookingRef,
          customerId: customer.id,
          leadId: linkedLead?.id || null,
          managedByUserId: managerId,
          status: paidAmt >= totalAmt ? 'CONFIRMED' : paidAmt > 0 ? 'PENDING' : 'DRAFT',
          travelStartDate: safeStart,
          travelEndDate: safeEnd,
          totalAmountInr: totalAmt,
          paidAmountInr: paidAmt,
          balanceAmountInr: balanceAmt,
          specialRequests: data.notes?.trim() || null,
        },
      });

      if (paidAmt > 0) {
        const payMethod = (data.paymentMethod || 'UPI').toUpperCase();
        const mappedMethod =
          payMethod === 'BANK_TRANSFER' || payMethod === 'CARD' || payMethod === 'CASH' || payMethod === 'UPI'
            ? payMethod
            : 'UPI';
        await tx.paymentRecord.create({
          data: {
            paymentReference: `VH-PAY-${Date.now().toString().slice(-6)}`,
            bookingId: dbBooking.id,
            recordedByUserId: staff.id,
            amount: paidAmt,
            currency: 'INR',
            paymentMethod: mappedMethod,
            paymentStatus: 'COMPLETED',
            receivedDate: new Date(),
            notes: `Initial payment recorded during Quick Actions booking creation (${bookingRef}).`,
          },
        });
      }

      if (linkedLead) {
        await tx.lead.update({
          where: { id: linkedLead.id },
          data: {
            stage: 'WON',
            closeReason: 'Converted / Won',
            closedAt: new Date(),
          },
        });
        await tx.leadActivity.create({
          data: {
            leadId: linkedLead.id,
            userId: staff.id,
            activityType: 'STAGE_CHANGE',
            summary: `Booking Confirmed: ${bookingRef}`,
            details: `${staff.fullName} created booking ${bookingRef} (Total ₹${totalAmt.toLocaleString('en-IN')}, Paid ₹${paidAmt.toLocaleString('en-IN')}) from enquiry ${linkedLead.referenceId}.`,
          },
        });
      }

      await tx.customerUpdate.create({
        data: {
          customerId: customer.id,
          leadId: linkedLead?.id || null,
          sentByUserId: staff.id,
          category: 'CONFIRMATION',
          channel: 'EMAIL',
          subject: `Booking Created: ${bookingRef}`,
          messageContent: `${data.serviceType} booking ${bookingRef} registered${linkedLead ? ` (linked to ${linkedLead.referenceId})` : ' (manual booking)'}. Total: ₹${totalAmt.toLocaleString('en-IN')}, Paid: ₹${paidAmt.toLocaleString('en-IN')}, Balance: ₹${balanceAmt.toLocaleString('en-IN')}.`,
        },
      });

      return {
        dbBooking,
        customerName: customer.fullName,
        customerPhone: customer.normalizedPhone || customer.phoneNumber,
        leadReference: linkedLead?.referenceId || null,
      };
    });

    revalidatePath('/employee/bookings');
    revalidatePath('/admin/bookings');
    revalidatePath('/admin/enquiries');
    revalidatePath('/admin/customers');
    return {
      success: true,
      booking: {
        ...result.dbBooking,
        totalAmountInr: Number(result.dbBooking.totalAmountInr),
        paidAmountInr: Number(result.dbBooking.paidAmountInr),
        balanceAmountInr: Number(result.dbBooking.balanceAmountInr),
        customerName: result.customerName,
        customerPhone: result.customerPhone,
        leadReference: result.leadReference,
        serviceType: data.serviceType,
      },
    };
  } catch (err: any) {
    console.error('createManualBookingAction error:', err);
    return { success: false, error: err.message || 'Failed to create booking' };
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
      const nextStatus = totalPaid >= totalAmt && totalAmt > 0 ? 'CONFIRMED' : totalPaid > 0 ? 'PENDING' : dbBooking.status;

      await prisma.booking.update({
        where: { id: dbBooking.id },
        data: {
          paidAmountInr: totalPaid,
          balanceAmountInr: nextBalance,
          status: nextStatus as any,
        },
      });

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
        payments: {
          select: { id: true, paymentReference: true, transactionReference: true, amount: true, paymentMethod: true, paymentStatus: true, receivedDate: true, createdAt: true },
          orderBy: { createdAt: 'desc' },
          take: 10,
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 150,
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
          adultsCount: flightDetails?.adultsCount || dbQuo.adultsCount || 2,
          childrenCount: flightDetails?.childrenCount ?? dbQuo.childrenCount ?? 0,
          infantsCount: flightDetails?.infantsCount ?? 0,
          currency: flightDetails?.currency || 'INR',
          flightDetails,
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

export async function acceptQuotationByTokenAction(quotationId: string, accessToken: string) {
  try {
    if (!verifyQuotationAccessToken(quotationId, accessToken)) {
      return { success: false, error: 'Invalid or expired quotation access token.' };
    }
    const existing = await prisma.quotation.findFirst({
      where: {
        OR: [{ id: quotationId }, { quotationReference: quotationId }],
        isDeleted: false,
      },
      select: { id: true, quotationReference: true, status: true },
    });
    if (!existing) {
      return { success: false, error: 'Quotation not found.' };
    }
    if (existing.status === 'ACCEPTED') {
      return { success: true, alreadyAccepted: true, status: 'ACCEPTED' };
    }
    if (!['DRAFT', 'SENT'].includes(existing.status)) {
      return { success: false, error: `Quotation in status "${existing.status}" cannot be accepted.` };
    }

    await prisma.quotation.update({
      where: { id: existing.id },
      data: {
        status: 'ACCEPTED',
        customerAcceptedAt: new Date(),
      },
    });

    await prisma.auditLog.create({
      data: {
        action: 'QUOTATION_ACCEPTED',
        entityType: 'Quotation',
        entityId: existing.id,
        afterDataJson: { quotationReference: existing.quotationReference, status: 'ACCEPTED', via: 'PUBLIC_TOKEN' },
      },
    });

    return { success: true, status: 'ACCEPTED' };
  } catch (err: any) {
    return { success: false, error: err.message || 'Failed to accept quotation.' };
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
