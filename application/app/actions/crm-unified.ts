'use server';

import { cookies } from 'next/headers';
import { prisma } from '@/lib/prisma';
import { revalidatePath } from 'next/cache';
import { requireAuth, requirePermission } from '@/lib/auth/rbac';
import type { PermissionCode } from '@/lib/auth/rbac';
import {
  UserContext,
  createCustomerRecord,
  updateCustomerPreferences,
  findCustomerDuplicates,
  getCustomer360Profile,
  createLeadRecord,
  getLeadsFiltered,
  updateLeadStageWithReason,
  assignLeadToStaff,
  createFollowUpTask,
  getFollowUpsDashboard,
  completeFollowUpTask,
  rescheduleFollowUpTask,
  cancelFollowUpTask,
  getInboxConversationsList,
  getInboxConversationDetail,
  sendInboxMessageReply,
  createManualEnquiry,
  getCrmAnalyticsMetrics,
  getUnifiedInquiriesPaginated,
  getInquiryDossierById,
  UnifiedInquiriesQuery,
  sanitizeRecord,
  CreateCustomerInput,
  CreateLeadInput,
  CreateFollowUpInput,
  CreateStaffTaskInput,
  getActiveStaffUsersList,
  createStaffTaskRecord,
  getStaffTasksList,
  updateStaffTaskStatus,
  reassignStaffTask,
  getWhatsAppLeadsList,
  updateWhatsAppLeadStatus,
  assignWhatsAppLead,
  convertWhatsAppLeadToCrmLead,
  linkWhatsAppLeadToCustomer,
  getWhatsAppWebhookDiagnostics,
} from '@/lib/crm/unified-crm-service';
import { PipelineStage, PriorityLevel, InboxStatus, TaskStatus } from '@prisma/client';

/**
 * Resolves current authenticated staff user context (strictly fail-closed, no fallback).
 */
export async function getStaffUserContext(requiredPermission?: PermissionCode): Promise<UserContext> {
  const user = requiredPermission
    ? await requirePermission(requiredPermission)
    : await requireAuth();

  return {
    id: user.id,
    fullName: user.fullName,
    email: user.email,
    role: user.role,
  };
}

// ==========================================
// 1. CUSTOMER FOUNDATION & DEDUPLICATION
// ==========================================

export async function findCustomerDuplicatesAction(phone: string, email?: string | null) {
  try {
    const matches = await findCustomerDuplicates(phone, email);
    return { success: true, data: matches };
  } catch (err: any) {
    console.error('[findCustomerDuplicatesAction error]:', err);
    return { success: false, error: err.message || 'Failed to search customer duplicates', data: [] };
  }
}

export async function createCustomerAction(input: CreateCustomerInput) {
  try {
    const staff = await getStaffUserContext();
    const result = await createCustomerRecord(input, staff);
    try {
      revalidatePath('/admin/customers');
    } catch {}
    return { success: true, ...result };
  } catch (err: any) {
    console.error('[createCustomerAction error]:', err);
    return { success: false, error: err.message || 'Failed to create customer record' };
  }
}

export async function updateCustomerPreferencesAction(
  customerId: string,
  data: Partial<CreateCustomerInput>
) {
  try {
    const staff = await getStaffUserContext();
    const customer = await updateCustomerPreferences(customerId, data, staff);
    try {
      revalidatePath(`/admin/customers/${customerId}`);
      revalidatePath('/admin/customers');
    } catch {}
    return { success: true, data: customer };
  } catch (err: any) {
    console.error('[updateCustomerPreferencesAction error]:', err);
    return { success: false, error: err.message || 'Failed to update customer preferences' };
  }
}

export async function getCustomer360Action(customerId: string) {
  try {
    const profile = await getCustomer360Profile(customerId);
    if (!profile) {
      return { success: false, error: 'Customer not found' };
    }
    return { success: true, data: profile };
  } catch (err: any) {
    console.error('[getCustomer360Action error]:', err);
    return { success: false, error: err.message || 'Failed to load customer profile' };
  }
}

export async function searchCustomersAction(query: string) {
  try {
    await getStaffUserContext('customers.view');
    const q = query.trim();
    const digits = q.replace(/\D/g, '');
    if (!q) {
      const recent = await prisma.customer.findMany({
        where: { isDeleted: false, mergedIntoCustomerId: null },
        include: {
          _count: {
            select: { leads: true, bookings: true, flightHolds: true },
          },
        },
        orderBy: { createdAt: 'desc' },
        take: 30,
      });
      return { success: true, data: sanitizeRecord(recent) };
    }

    const orClauses: any[] = [
      { fullName: { contains: q, mode: 'insensitive' } },
      { phoneNumber: { contains: q } },
      { email: { contains: q, mode: 'insensitive' } },
      { city: { contains: q, mode: 'insensitive' } },
    ];
    if (digits.length > 0) {
      orClauses.push({ normalizedPhone: { contains: digits } });
    }

    const customers = await prisma.customer.findMany({
      where: {
        isDeleted: false,
        mergedIntoCustomerId: null,
        OR: orClauses,
      },
      include: {
        _count: {
          select: { leads: true, bookings: true, flightHolds: true },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });

    return { success: true, data: sanitizeRecord(customers) };
  } catch (err: any) {
    console.error('[searchCustomersAction error]:', err);
    return { success: false, error: err.message || 'Failed to search customers', data: [] };
  }
}

export async function addCustomerInternalNoteAction(customerId: string, noteText: string) {
  try {
    const staff = await getStaffUserContext('customers.edit');
    const clean = noteText.trim();
    if (!clean) return { success: false, error: 'Note text is required.' };

    const cust = await prisma.customer.findUnique({
      where: { id: customerId },
      select: { id: true, internalRemarks: true },
    });
    if (!cust) return { success: false, error: 'Customer not found' };

    let existingNotes: Array<{ id: string; text: string; author: string; createdAt: string }> = [];
    if (cust.internalRemarks) {
      try {
        const parsed = JSON.parse(cust.internalRemarks);
        if (Array.isArray(parsed)) existingNotes = parsed;
      } catch {
        existingNotes = [
          {
            id: 'note-legacy',
            text: cust.internalRemarks,
            author: 'Staff',
            createdAt: new Date().toISOString(),
          },
        ];
      }
    }

    const newNote = {
      id: `note-${Date.now()}`,
      text: clean,
      author: staff.fullName,
      createdAt: new Date().toISOString(),
    };
    const updatedNotes = [newNote, ...existingNotes];

    await prisma.customer.update({
      where: { id: customerId },
      data: { internalRemarks: JSON.stringify(updatedNotes) },
    });

    try {
      revalidatePath(`/admin/customers/${customerId}`);
      revalidatePath(`/employee/customers/${customerId}`);
    } catch {}

    return { success: true, notes: updatedNotes };
  } catch (err: any) {
    console.error('[addCustomerInternalNoteAction error]:', err);
    return { success: false, error: err.message || 'Failed to save customer note' };
  }
}

// ==========================================
// 2. LEAD MANAGEMENT & PIPELINE
// ==========================================

export async function createLeadAction(input: CreateLeadInput) {
  try {
    const staff = await getStaffUserContext();
    const lead = await createLeadRecord(input, staff);
    try {
      revalidatePath('/admin/leads');
      revalidatePath('/admin/enquiries');
      revalidatePath('/admin/inbox');
    } catch {}
    return { success: true, data: lead };
  } catch (err: any) {
    console.error('[createLeadAction error]:', err);
    return { success: false, error: err.message || 'Failed to create lead' };
  }
}

export async function getUnifiedLeadsAction(filters: {
  search?: string;
  stage?: string;
  source?: string;
  priority?: string;
  serviceType?: string;
  assignedUserId?: string;
  dateFrom?: string;
  dateTo?: string;
}) {
  try {
    const staff = await getStaffUserContext();
    const leads = await getLeadsFiltered(filters, staff);
    return { success: true, data: leads };
  } catch (err: any) {
    console.error('[getUnifiedLeadsAction error]:', err);
    return { success: false, error: err.message || 'Failed to fetch leads', data: [] };
  }
}

export async function updateLeadStageAction(
  leadId: string,
  newStage: PipelineStage,
  lossReason?: string,
  lossReasonDetail?: string
) {
  try {
    const staff = await getStaffUserContext();
    const updated = await updateLeadStageWithReason(leadId, newStage, lossReason, lossReasonDetail, staff);
    try {
      revalidatePath('/admin/leads');
      revalidatePath('/admin/enquiries');
      revalidatePath('/admin/inbox');
    } catch {}
    return { success: true, data: updated };
  } catch (err: any) {
    console.error('[updateLeadStageAction error]:', err);
    return { success: false, error: err.message || 'Failed to update lead stage' };
  }
}

export async function assignLeadAction(leadId: string, targetUserId: string | null) {
  try {
    const staff = await getStaffUserContext('leads.assign');
    const updated = await assignLeadToStaff(leadId, targetUserId, staff);
    try {
      revalidatePath('/admin/leads');
      revalidatePath('/admin/enquiries');
      revalidatePath('/admin/inbox');
    } catch {}
    return { success: true, data: updated };
  } catch (err: any) {
    console.error('[assignLeadAction error]:', err);
    return { success: false, error: err.message || 'Failed to assign lead' };
  }
}

export async function convertLeadToBookingAction(
  leadId: string,
  bookingDetails: {
    serviceType: string;
    travelDestination: string;
    totalAmountInr: number;
    travelDate: string;
    returnDate?: string;
    passengerCount?: number;
    remarks?: string;
  }
) {
  try {
    const staff = await getStaffUserContext('bookings.create');
    const lead = await prisma.lead.findUnique({
      where: { id: leadId },
      include: { customer: true, booking: true },
    });

    if (!lead) return { success: false, error: 'Lead not found' };

    // Prevent duplicate booking creation
    if (lead.booking) {
      return {
        success: false,
        error: `This lead has already been converted to Booking ${lead.booking.bookingReference}.`,
      };
    }

    if (!lead.customerId) {
      return {
        success: false,
        error: 'Lead must be linked to a verified customer before converting to booking.',
      };
    }

    const travelStart = bookingDetails.travelDate ? new Date(bookingDetails.travelDate) : new Date();
    const travelEnd = bookingDetails.returnDate
      ? new Date(bookingDetails.returnDate)
      : new Date(travelStart.getTime() + 7 * 86400000);

    const bookingRef = `VH-BKG-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${Math.floor(1000 + Math.random() * 9000)}`;

    const booking = await prisma.booking.create({
      data: {
        bookingReference: bookingRef,
        customerId: lead.customerId as string,
        leadId: lead.id,
        managedByUserId: staff.id as string,
        travelStartDate: travelStart,
        travelEndDate: travelEnd,
        totalAmountInr: bookingDetails.totalAmountInr,
        paidAmountInr: 0,
        balanceAmountInr: bookingDetails.totalAmountInr,
        status: 'DRAFT',
      },
    });

    // Move lead stage to WON
    await updateLeadStageWithReason(leadId, 'WON', undefined, undefined, staff);

    try {
      revalidatePath('/admin/leads');
      revalidatePath('/admin/bookings');
      revalidatePath(`/admin/customers/${lead.customerId}`);
    } catch {}

    return { success: true, data: sanitizeRecord(booking) };
  } catch (err: any) {
    console.error('[convertLeadToBookingAction error]:', err);
    return { success: false, error: err.message || 'Failed to convert lead to booking' };
  }
}

// ==========================================
// ACTIVE STAFF DISCOVERY
// ==========================================

export async function getActiveStaffUsersAction() {
  try {
    await getStaffUserContext();
    const staffList = await getActiveStaffUsersList();
    return { success: true, data: staffList };
  } catch (err: any) {
    console.error('[getActiveStaffUsersAction error]:', err);
    return { success: false, error: err.message || 'Failed to retrieve active staff', data: [] };
  }
}

export async function getUnifiedInquiriesAction(query: UnifiedInquiriesQuery = {}) {
  try {
    const staff = await getStaffUserContext('leads.view');
    const data = await getUnifiedInquiriesPaginated(query, staff);
    return { success: true, data };
  } catch (err: any) {
    console.error('[getUnifiedInquiriesAction error]:', err);
    return {
      success: false,
      error: err.message || 'Failed to load inquiries',
      data: { items: [], total: 0, page: 1, pageSize: 20, totalPages: 1 },
    };
  }
}

export async function getInquiryDossierAction(leadId: string) {
  try {
    await getStaffUserContext('leads.view');
    const dossier = await getInquiryDossierById(leadId);
    if (!dossier) return { success: false, error: 'Inquiry not found' };
    return { success: true, data: dossier };
  } catch (err: any) {
    console.error('[getInquiryDossierAction error]:', err);
    return { success: false, error: err.message || 'Failed to load inquiry dossier' };
  }
}

// ==========================================
// 3. FOLLOW-UP TASKS MANAGEMENT
// ==========================================

export async function createFollowUpAction(
  inputOrLeadId: CreateFollowUpInput | string,
  argDueDate?: string,
  argTitleOrNote?: string,
  argAssignedUserId?: string
) {
  try {
    const staff = await getStaffUserContext();
    let input: CreateFollowUpInput;
    if (typeof inputOrLeadId === 'string') {
      input = {
        leadId: inputOrLeadId,
        dueDate: argDueDate,
        title: argTitleOrNote || 'Follow-up checkpoint',
        notes: argTitleOrNote,
        assignedUserId: argAssignedUserId,
      };
    } else {
      input = inputOrLeadId;
    }

    const task = await createFollowUpTask(input, staff);
    try {
      revalidatePath('/admin/follow-ups');
      revalidatePath('/admin/leads');
      if (input.leadId) revalidatePath(`/admin/leads/${input.leadId}`);
    } catch {}
    return { success: true, data: task };
  } catch (err: any) {
    console.error('[createFollowUpAction error]:', err);
    return { success: false, error: err.message || 'Failed to create follow-up task' };
  }
}

export async function getFollowUpsDashboardAction(filters: {
  userId?: string;
  status?: string;
  tab?: 'TODAY' | 'OVERDUE' | 'UPCOMING' | 'COMPLETED';
}) {
  try {
    const staff = await getStaffUserContext();
    const data = await getFollowUpsDashboard(filters, staff);
    return { success: true, data };
  } catch (err: any) {
    console.error('[getFollowUpsDashboardAction error]:', err);
    return {
      success: false,
      error: err.message || 'Failed to fetch follow-ups',
      data: {
        overdue: [],
        today: [],
        upcoming: [],
        completed: [],
        cancelled: [],
        counts: { overdue: 0, today: 0, upcoming: 0, completed: 0, cancelled: 0 },
      },
    };
  }
}

export async function completeFollowUpAction(followUpId: string, notes?: string) {
  try {
    const staff = await getStaffUserContext();
    const task = await completeFollowUpTask(followUpId, notes, staff);
    try {
      revalidatePath('/admin/follow-ups');
    } catch {}
    return { success: true, data: task };
  } catch (err: any) {
    console.error('[completeFollowUpAction error]:', err);
    return { success: false, error: err.message || 'Failed to complete follow-up task' };
  }
}

export async function rescheduleFollowUpAction(
  followUpId: string,
  newDueDate: string,
  rescheduleReason?: string
) {
  try {
    const staff = await getStaffUserContext();
    const task = await rescheduleFollowUpTask(followUpId, newDueDate, rescheduleReason, staff);
    try {
      revalidatePath('/admin/follow-ups');
    } catch {}
    return { success: true, data: task };
  } catch (err: any) {
    console.error('[rescheduleFollowUpAction error]:', err);
    return { success: false, error: err.message || 'Failed to reschedule follow-up' };
  }
}

export async function cancelFollowUpAction(followUpId: string, cancelReason: string) {
  try {
    const staff = await getStaffUserContext();
    const task = await cancelFollowUpTask(followUpId, cancelReason, staff);
    try {
      revalidatePath('/admin/follow-ups');
    } catch {}
    return { success: true, data: task };
  } catch (err: any) {
    console.error('[cancelFollowUpAction error]:', err);
    return { success: false, error: err.message || 'Failed to cancel follow-up' };
  }
}

// ==========================================
// 4. UNIFIED ENQUIRY INBOX
// ==========================================

export async function getInboxConversationsAction(filters: {
  channel?: string;
  status?: string;
  search?: string;
  assignedUserId?: string;
}) {
  try {
    const staff = await getStaffUserContext();
    const list = await getInboxConversationsList(filters, staff);
    return { success: true, data: list };
  } catch (err: any) {
    console.error('[getInboxConversationsAction error]:', err);
    return { success: false, error: err.message || 'Failed to fetch inbox conversations', data: [] };
  }
}

export async function getInboxConversationDetailAction(conversationId: string) {
  try {
    const detail = await getInboxConversationDetail(conversationId);
    if (!detail) return { success: false, error: 'Conversation not found' };
    return { success: true, data: detail };
  } catch (err: any) {
    console.error('[getInboxConversationDetailAction error]:', err);
    return { success: false, error: err.message || 'Failed to load conversation' };
  }
}

export async function sendInboxReplyAction(conversationId: string, messageText: string) {
  try {
    const staff = await getStaffUserContext();
    const msg = await sendInboxMessageReply(conversationId, messageText, staff);
    try {
      revalidatePath('/admin/inbox');
    } catch {}
    return { success: true, data: msg };
  } catch (err: any) {
    console.error('[sendInboxReplyAction error]:', err);
    return { success: false, error: err.message || 'Failed to send reply' };
  }
}

export async function createManualEnquiryAction(input: {
  channel: any;
  senderName: string;
  senderPhone: string;
  senderEmail?: string;
  subject: string;
  details: string;
  priority?: PriorityLevel;
  serviceType?: string;
  origin?: string;
  destination?: string;
  budgetInr?: number;
  assignedUserId?: string;
}) {
  try {
    const staff = await getStaffUserContext();
    const lead = await createManualEnquiry(input, staff);
    try {
      revalidatePath('/admin/inbox');
      revalidatePath('/admin/leads');
      revalidatePath('/admin/enquiries');
    } catch {}
    return { success: true, data: lead };
  } catch (err: any) {
    console.error('[createManualEnquiryAction error]:', err);
    return { success: false, error: err.message || 'Failed to create enquiry' };
  }
}

export async function updateInboxStatusAction(conversationId: string, status: InboxStatus) {
  try {
    const updated = await prisma.inboxConversation.update({
      where: { id: conversationId },
      data: { status },
    });
    try {
      revalidatePath('/admin/inbox');
    } catch {}
    return { success: true, data: sanitizeRecord(updated) };
  } catch (err: any) {
    console.error('[updateInboxStatusAction error]:', err);
    return { success: false, error: err.message || 'Failed to update conversation status' };
  }
}

export async function assignInboxConversationAction(conversationId: string, assignedUserId: string | null) {
  try {
    await getStaffUserContext('leads.assign');
    let validUserId: string | null = null;
    if (assignedUserId && assignedUserId !== 'UNASSIGNED') {
      const targetUser = await prisma.user.findFirst({
        where: { id: assignedUserId, status: 'ACTIVE', isDeleted: false },
        select: { id: true },
      });
      if (!targetUser) {
        return { success: false, error: 'Selected staff member is not active or does not exist.' };
      }
      validUserId = targetUser.id;
    }

    const updated = await prisma.inboxConversation.update({
      where: { id: conversationId },
      data: { assignedUserId: validUserId },
      include: { assignedTo: { select: { id: true, fullName: true, email: true } } },
    });
    try {
      revalidatePath('/admin/inbox');
      revalidatePath('/admin/wp-leads');
    } catch {}
    return { success: true, data: sanitizeRecord(updated) };
  } catch (err: any) {
    console.error('[assignInboxConversationAction error]:', err);
    return { success: false, error: err.message || 'Failed to assign conversation' };
  }
}

export async function assignBookingManagerAction(bookingId: string, managedByUserId: string) {
  try {
    await getStaffUserContext('bookings.edit');
    const targetUser = await prisma.user.findFirst({
      where: { id: managedByUserId, status: 'ACTIVE', isDeleted: false },
      select: { id: true, fullName: true },
    });
    if (!targetUser) {
      return { success: false, error: 'Selected staff member is not active or does not exist.' };
    }
    const updated = await prisma.booking.update({
      where: { id: bookingId },
      data: { managedByUserId: targetUser.id },
      select: { id: true, managedByUserId: true, managedBy: { select: { id: true, fullName: true } } },
    });
    try {
      revalidatePath('/admin/bookings');
      revalidatePath(`/admin/bookings/${bookingId}`);
    } catch {}
    return { success: true, data: sanitizeRecord(updated) };
  } catch (err: any) {
    console.error('[assignBookingManagerAction error]:', err);
    return { success: false, error: err.message || 'Failed to assign booking manager' };
  }
}

export async function addInboxInternalNoteAction(conversationId: string, noteText: string) {
  try {
    const staff = await getStaffUserContext();
    const existing = await prisma.inboxConversation.findUnique({
      where: { id: conversationId },
      select: { internalNotes: true },
    });

    const notesList = Array.isArray(existing?.internalNotes) ? (existing.internalNotes as any[]) : [];
    const newNote = {
      id: `note-${Date.now()}`,
      authorId: staff.id,
      authorName: staff.fullName,
      text: noteText.trim(),
      createdAt: new Date().toISOString(),
    };

    const updated = await prisma.inboxConversation.update({
      where: { id: conversationId },
      data: {
        internalNotes: [newNote, ...notesList],
      },
    });

    try {
      revalidatePath('/admin/inbox');
    } catch {}
    return { success: true, data: sanitizeRecord(updated) };
  } catch (err: any) {
    console.error('[addInboxInternalNoteAction error]:', err);
    return { success: false, error: err.message || 'Failed to add note' };
  }
}

// ==========================================
// 5. CRM DASHBOARD & ANALYTICS
// ==========================================

export async function getCrmDashboardMetricsAction(dateFilter: 'TODAY' | '7D' | '30D' | 'MONTH' | 'ALL' = '30D') {
  try {
    const staff = await getStaffUserContext();
    const metrics = await getCrmAnalyticsMetrics(dateFilter, staff);
    return { success: true, data: metrics };
  } catch (err: any) {
    console.error('[getCrmDashboardMetricsAction error]:', err);
    return { success: false, error: err.message || 'Failed to calculate CRM metrics' };
  }
}

// ==========================================
// 6. STAFF TASK MANAGEMENT ACTIONS
// ==========================================

export async function createStaffTaskAction(input: CreateStaffTaskInput) {
  try {
    const staff = await getStaffUserContext();
    const task = await createStaffTaskRecord(input, staff);
    try {
      revalidatePath('/admin/tasks');
    } catch {}
    return { success: true, data: task };
  } catch (err: any) {
    console.error('[createStaffTaskAction error]:', err);
    return { success: false, error: err.message || 'Failed to create staff task' };
  }
}

export async function getStaffTasksAction(filters: {
  status?: string;
  priority?: string;
  assignedToId?: string;
  viewTab?: 'MY_TASKS' | 'ASSIGNED_BY_ME' | 'TEAM_TASKS' | 'TODAY' | 'UPCOMING' | 'OVERDUE' | 'COMPLETED';
  search?: string;
}) {
  try {
    const staff = await getStaffUserContext();
    const data = await getStaffTasksList(filters, staff);
    return { success: true, data };
  } catch (err: any) {
    console.error('[getStaffTasksAction error]:', err);
    return {
      success: false,
      error: err.message || 'Failed to retrieve tasks',
      data: {
        tasks: [],
        counts: { total: 0, myTasks: 0, assignedByMe: 0, today: 0, overdue: 0, completed: 0 },
      },
    };
  }
}

export async function updateStaffTaskStatusAction(
  taskId: string,
  newStatus: TaskStatus,
  notes?: string
) {
  try {
    const staff = await getStaffUserContext();
    const updated = await updateStaffTaskStatus(taskId, newStatus, notes, staff);
    try {
      revalidatePath('/admin/tasks');
    } catch {}
    return { success: true, data: updated };
  } catch (err: any) {
    console.error('[updateStaffTaskStatusAction error]:', err);
    return { success: false, error: err.message || 'Failed to update task status' };
  }
}

export async function reassignStaffTaskAction(
  taskId: string,
  targetUserId: string,
  notes?: string
) {
  try {
    const staff = await getStaffUserContext();
    const updated = await reassignStaffTask(taskId, targetUserId, notes, staff);
    try {
      revalidatePath('/admin/tasks');
    } catch {}
    return { success: true, data: updated };
  } catch (err: any) {
    console.error('[reassignStaffTaskAction error]:', err);
    return { success: false, error: err.message || 'Failed to reassign task' };
  }
}

// ==========================================
// 7. WHATSAPP LEADS CRM MODULE ACTIONS
// ==========================================

export async function getWhatsAppLeadsAction(filters: {
  status?: string;
  assignedToId?: string;
  search?: string;
  unassignedOnly?: boolean;
}) {
  try {
    const staff = await getStaffUserContext();
    const data = await getWhatsAppLeadsList(filters, staff);
    return { success: true, data };
  } catch (err: any) {
    console.error('[getWhatsAppLeadsAction error]:', err);
    return {
      success: false,
      error: err.message || 'Failed to fetch WhatsApp leads',
      data: {
        conversations: [],
        counts: { all: 0, new: 0, open: 0, pending: 0, converted: 0, resolved: 0, spam: 0, unassigned: 0 },
      },
    };
  }
}

export async function updateWhatsAppLeadStatusAction(
  conversationId: string,
  newStatus: InboxStatus
) {
  try {
    const staff = await getStaffUserContext();
    const data = await updateWhatsAppLeadStatus(conversationId, newStatus, staff);
    try {
      revalidatePath('/admin/wp-leads');
      revalidatePath('/admin/inbox');
    } catch {}
    return { success: true, data };
  } catch (err: any) {
    console.error('[updateWhatsAppLeadStatusAction error]:', err);
    return { success: false, error: err.message || 'Failed to update WhatsApp lead status' };
  }
}

export async function assignWhatsAppLeadAction(
  conversationId: string,
  targetUserId: string | null
) {
  try {
    const staff = await getStaffUserContext();
    const data = await assignWhatsAppLead(conversationId, targetUserId, staff);
    try {
      revalidatePath('/admin/wp-leads');
      revalidatePath('/admin/inbox');
    } catch {}
    return { success: true, data };
  } catch (err: any) {
    console.error('[assignWhatsAppLeadAction error]:', err);
    return { success: false, error: err.message || 'Failed to assign WhatsApp lead' };
  }
}

export async function convertWhatsAppLeadToCrmLeadAction(
  conversationId: string,
  options?: { serviceType?: any; title?: string; destination?: string }
) {
  try {
    const staff = await getStaffUserContext();
    const data = await convertWhatsAppLeadToCrmLead(conversationId, options, staff);
    try {
      revalidatePath('/admin/wp-leads');
      revalidatePath('/admin/leads');
    } catch {}
    return { success: true, data };
  } catch (err: any) {
    console.error('[convertWhatsAppLeadToCrmLeadAction error]:', err);
    return { success: false, error: err.message || 'Failed to convert WhatsApp lead to CRM lead' };
  }
}

export async function linkWhatsAppLeadToCustomerAction(
  conversationId: string,
  customerId: string
) {
  try {
    const staff = await getStaffUserContext();
    const data = await linkWhatsAppLeadToCustomer(conversationId, customerId, staff);
    try {
      revalidatePath('/admin/wp-leads');
      revalidatePath(`/admin/customers/${customerId}`);
    } catch {}
    return { success: true, data };
  } catch (err: any) {
    console.error('[linkWhatsAppLeadToCustomerAction error]:', err);
    return { success: false, error: err.message || 'Failed to link WhatsApp lead to customer' };
  }
}

export async function getWhatsAppWebhookStatusAction() {
  try {
    await getStaffUserContext();
    const data = await getWhatsAppWebhookDiagnostics();

    const token = (
      process.env.WHATSAPP_API_TOKEN ||
      process.env.WHATSAPP_ACCESS_TOKEN ||
      process.env.META_ACCESS_TOKEN ||
      ''
    ).trim();
    const phoneId = (
      process.env.WHATSAPP_PHONE_NUMBER_ID ||
      process.env.META_PHONE_NUMBER_ID ||
      ''
    ).trim();
    const wabaId = (process.env.WHATSAPP_BUSINESS_ACCOUNT_ID || '').trim();
    const tplName = (process.env.WHATSAPP_QUOTATION_TEMPLATE_NAME || 'varni_quotation_pdf').trim();
    const graphVersion = process.env.WHATSAPP_GRAPH_API_VERSION || 'v21.0';

    let businessPhone: { displayPhone?: string; verifiedName?: string; status?: string; qualityRating?: string } | null = null;
    let quotationTemplate: { name: string; status: string; language?: string; category?: string } = {
      name: tplName,
      status: 'UNKNOWN',
    };

    if (token && phoneId) {
      try {
        const pRes = await fetch(
          `https://graph.facebook.com/${graphVersion}/${phoneId}?fields=display_phone_number,verified_name,quality_rating,status`,
          { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(8000) }
        );
        if (pRes.ok) {
          const pJson = await pRes.json();
          businessPhone = {
            displayPhone: pJson.display_phone_number,
            verifiedName: pJson.verified_name,
            status: pJson.status,
            qualityRating: pJson.quality_rating,
          };
        }
      } catch {}
    }

    if (token && wabaId) {
      try {
        const tRes = await fetch(
          `https://graph.facebook.com/${graphVersion}/${wabaId}/message_templates?name=${encodeURIComponent(tplName)}&fields=name,status,language,category`,
          { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(8000) }
        );
        if (tRes.ok) {
          const tJson = await tRes.json();
          const matched = (tJson?.data || []).find((t: any) => t.name === tplName);
          quotationTemplate = {
            name: tplName,
            status: matched?.status || 'NOT_FOUND',
            language: matched?.language || 'en',
            category: matched?.category || 'UTILITY',
          };
        }
      } catch {}
    }

    const lastSuccess = await prisma.whatsAppMessage.findFirst({
      where: {
        direction: 'OUTBOUND',
        status: { in: ['SENT', 'DELIVERED', 'READ'] },
      },
      orderBy: { timestamp: 'desc' },
      select: { timestamp: true },
    });

    return {
      success: true,
      data: {
        ...data,
        businessPhone,
        quotationTemplate,
        lastSuccessfulMessageAt: lastSuccess?.timestamp?.toISOString() || null,
      },
    };
  } catch (err: any) {
    console.error('[getWhatsAppWebhookStatusAction error]:', err);
    return { success: false, error: err.message || 'Failed to inspect WhatsApp webhook status' };
  }
}

/**
 * Owner-exclusive soft-deletion of any enquiry (Lead).
 * Preserves linked Customer, Booking, Quotation, Payment, and Document records.
 */
export async function softDeleteEnquiryAction(leadId: string, reason: string) {
  try {
    const actor = await requirePermission('enquiries.delete');
    if (actor.role !== 'OWNER') {
      return { success: false, error: 'Unauthorized: only the exclusive OWNER account can delete enquiries.' };
    }
    const cleanReason = (reason || '').trim();
    if (cleanReason.length < 3) {
      return { success: false, error: 'Please provide a brief deletion reason (at least 3 characters).' };
    }

    const existing = await prisma.lead.findFirst({
      where: { id: leadId, isDeleted: false },
      select: { id: true, referenceId: true, customerId: true, serviceType: true, stage: true },
    });
    if (!existing) {
      return { success: false, error: 'Enquiry not found or already deleted.' };
    }

    await prisma.$transaction(async (tx) => {
      await tx.lead.update({
        where: { id: existing.id },
        data: {
          isDeleted: true,
          deletedAt: new Date(),
        },
      });
      await tx.auditLog.create({
        data: {
          userId: actor.id,
          action: 'ENQUIRY_SOFT_DELETED',
          entityType: 'LEAD',
          entityId: existing.id,
          beforeDataJson: {
            referenceId: existing.referenceId,
            serviceType: existing.serviceType,
            stage: existing.stage,
            isDeleted: false,
          },
          afterDataJson: {
            referenceId: existing.referenceId,
            isDeleted: true,
            reason: cleanReason,
            deletedByEmail: actor.email,
          },
        },
      });
    });

    revalidatePath('/admin/enquiries');
    revalidatePath('/admin/leads');
    return { success: true, referenceId: existing.referenceId };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Failed to delete enquiry' };
  }
}
