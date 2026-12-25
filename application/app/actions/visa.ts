'use server';

import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import {
  VisaApplicationRecord,
  VisaApplicationStatusCode,
  VisaDocumentRecord,
} from '@/lib/crm/types';
import { VISA_EMAIL_TEMPLATES, renderVisaEmail } from '@/lib/visa/templates';
import { sendCustomerEmail } from '@/lib/integrations/email-service';
import { prisma } from '@/lib/prisma';
import { getSessionUser, hasPermission, requirePermission } from '@/lib/auth/rbac';
import { PipelineStage, VisaApplicationStatus, VisaCategory } from '@prisma/client';
import { notifyVisaSpecialistOnNewEnquiry } from '@/lib/whatsapp/visa-specialist-notify';

// Secure Document Vault Root
const isServerless = Boolean(
  process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME || process.env.LAMBDA_TASK_ROOT
);
const VAULT_ROOT = isServerless ? path.join('/tmp', 'varni_vault') : path.join(process.cwd(), 'data', 'vault');

function mapLeadStageToVisaAppStatus(stage?: string | null): VisaApplicationStatusCode {
  switch ((stage || 'NEW').toUpperCase()) {
    case 'CONTACTED':
    case 'NEGOTIATION':
      return 'UNDER_PROCESSING';
    case 'QUOTED':
      return 'FILE_SUBMITTED';
    case 'WON':
    case 'CONVERTED':
      return 'VISA_APPROVED';
    case 'LOST':
    case 'CLOSED':
      return 'VISA_REJECTED';
    default:
      return 'INQUIRY_RECEIVED';
  }
}

function mapVisaAppStatusToLeadStage(status: VisaApplicationStatusCode): PipelineStage {
  switch (status) {
    case 'INQUIRY_RECEIVED':
      return 'NEW';
    case 'DOCUMENTS_RECEIVED':
    case 'DOCUMENTS_UNDER_REVIEW':
    case 'UNDER_PROCESSING':
    case 'ADDITIONAL_INFORMATION_REQUIRED':
      return 'CONTACTED';
    case 'FILE_SUBMITTED':
      return 'QUOTED';
    case 'VISA_APPROVED':
    case 'COMPLETED':
      return 'WON';
    case 'VISA_REJECTED':
      return 'LOST';
    default:
      return 'NEW';
  }
}

function normalizePhoneDigits(raw: string): string {
  const d = (raw || '').replace(/\D/g, '');
  if (!d) return '';
  if (d.length === 10) return `+91${d}`;
  if (d.startsWith('91') && d.length === 12) return `+${d}`;
  return `+${d}`;
}

function toVisaCategoryEnum(cat?: string | null): VisaCategory {
  const up = (cat || 'TOURIST').toUpperCase();
  if (up === 'BUSINESS' || up === 'TRANSIT' || up === 'STUDENT' || up === 'WORK' || up === 'OTHER') {
    return up;
  }
  return 'TOURIST';
}

function mapDbAppToRecord(app: any): VisaApplicationRecord & { isDossier: boolean } {
  const customerPhone =
    app.lead?.contactPhone ||
    app.customer?.normalizedPhone ||
    (app.customer ? `${app.customer.phoneCountryCode || ''}${app.customer.phoneNumber || ''}` : '');

  return {
    id: app.id,
    isDossier: true,
    applicationReference: app.applicationReference,
    leadId: app.leadId || null,
    customerId: app.customerId,
    customerName: app.lead?.contactName || app.customer?.fullName || 'Unknown Applicant',
    customerEmail: app.lead?.contactEmail || app.customer?.email || '',
    customerPhone,
    assignedUserId: app.assignedUserId || null,
    assignedUserName: app.assignedTo?.fullName || 'Unassigned',
    assignedUserEmail: app.assignedTo?.email || null,
    assignedUserPhone: app.assignedTo?.phone || null,
    destinationCountry: app.destinationCountry,
    visaType: app.visaType,
    visaCategory: app.visaCategory || 'TOURIST',
    applicantCount: app.applicantCount || 1,
    travelPlannedDate: app.travelPlannedDate ? app.travelPlannedDate.toISOString() : null,
    stayDurationDays: app.stayDurationDays || null,
    status: app.status as VisaApplicationStatusCode,
    officialReferenceNo: app.officialReferenceNo || null,
    inquiryDate: (app.inquiryDate || app.createdAt).toISOString(),
    documentReceivedDate: app.documentReceivedDate ? app.documentReceivedDate.toISOString() : null,
    submissionDate: app.submissionDate ? app.submissionDate.toISOString() : null,
    decisionDate: app.decisionDate ? app.decisionDate.toISOString() : null,
    completionDate: app.completionDate ? app.completionDate.toISOString() : null,
    internalNotes: app.internalNotes || null,
    specialInstructions: app.specialInstructions || null,
    isDeleted: Boolean(app.isDeleted),
    createdAt: app.createdAt.toISOString(),
    updatedAt: app.updatedAt.toISOString(),
  };
}

function mapUnconvertedLeadToRecord(lead: any): VisaApplicationRecord & { isDossier: boolean } {
  const customerPhone =
    lead.contactPhone ||
    lead.customer?.normalizedPhone ||
    (lead.customer ? `${lead.customer.phoneCountryCode || ''}${lead.customer.phoneNumber || ''}` : '');

  return {
    id: `lead-${lead.id}`,
    isDossier: false,
    applicationReference: lead.referenceId,
    leadId: lead.id,
    customerId: lead.customerId,
    customerName: lead.contactName || lead.customer?.fullName || 'Unknown Applicant',
    customerEmail: lead.contactEmail || lead.customer?.email || '',
    customerPhone,
    assignedUserId: lead.assignedUserId || null,
    assignedUserName: lead.assignedTo?.fullName || 'Unassigned',
    assignedUserEmail: lead.assignedTo?.email || null,
    assignedUserPhone: lead.assignedTo?.phone || null,
    destinationCountry: lead.visaDetail?.destinationCountry || lead.destination || 'International',
    visaType: lead.visaDetail?.visaType || 'Tourist Visa',
    visaCategory: lead.visaDetail?.visaCategory || 'TOURIST',
    applicantCount: lead.visaDetail?.applicantCount || lead.passengerCount || 1,
    travelPlannedDate: lead.visaDetail?.plannedTravelDate
      ? lead.visaDetail.plannedTravelDate.toISOString()
      : lead.travelStartDate
      ? lead.travelStartDate.toISOString()
      : null,
    stayDurationDays: lead.visaDetail?.stayDurationDays || null,
    status: mapLeadStageToVisaAppStatus(lead.stage),
    officialReferenceNo: null,
    inquiryDate: lead.createdAt.toISOString(),
    documentReceivedDate: null,
    submissionDate: null,
    decisionDate: null,
    completionDate: null,
    internalNotes: lead.visaDetail?.specialCircumstances || lead.notes || null,
    specialInstructions: null,
    isDeleted: false,
    createdAt: lead.createdAt.toISOString(),
    updatedAt: lead.updatedAt.toISOString(),
  };
}

async function materializeLeadToDossierTx(tx: any, leadId: string, actorId: string) {
  const existing = await tx.visaApplication.findFirst({
    where: { leadId, isDeleted: false },
    include: { customer: true, assignedTo: true, lead: true },
  });
  if (existing) return existing;

  const lead = await tx.lead.findUnique({
    where: { id: leadId },
    include: { customer: true, visaDetail: true },
  });
  if (!lead || lead.isDeleted) {
    throw new Error('Visa enquiry record not found');
  }

  const baseRef = `VH-VIS-${lead.referenceId.replace(/^VIS-/i, '')}`;
  const conflict = await tx.visaApplication.findUnique({ where: { applicationReference: baseRef } });
  const appRef = conflict ? `${baseRef}-${crypto.randomBytes(2).toString('hex').toUpperCase()}` : baseRef;

  const created = await tx.visaApplication.create({
    data: {
      applicationReference: appRef,
      leadId: lead.id,
      customerId: lead.customerId,
      assignedUserId: lead.assignedUserId || actorId || null,
      destinationCountry: lead.visaDetail?.destinationCountry || lead.destination || 'International',
      visaType: lead.visaDetail?.visaType || 'Tourist Visa',
      visaCategory: toVisaCategoryEnum(lead.visaDetail?.visaCategory),
      applicantCount: lead.visaDetail?.applicantCount || lead.passengerCount || 1,
      travelPlannedDate: lead.visaDetail?.plannedTravelDate || lead.travelStartDate || null,
      stayDurationDays: lead.visaDetail?.stayDurationDays || null,
      status: mapLeadStageToVisaAppStatus(lead.stage) as VisaApplicationStatus,
      inquiryDate: lead.createdAt,
      internalNotes: lead.visaDetail?.specialCircumstances || lead.notes || null,
    },
    include: { customer: true, assignedTo: true, lead: true },
  });

  await tx.visaStatusHistory.create({
    data: {
      visaApplicationId: created.id,
      fromStatus: null,
      toStatus: created.status,
      changedByUserId: actorId,
      notes: `Converted from Visa Enquiry (${lead.referenceId}) into official Visa Dossier.`,
    },
  });

  await tx.leadActivity.create({
    data: {
      leadId: lead.id,
      userId: actorId,
      activityType: 'INTERNAL_NOTE',
      summary: `Converted to Visa Dossier ${created.applicationReference}`,
      details: `Visa dossier ${created.applicationReference} created from enquiry ${lead.referenceId}.`,
    },
  });

  return created;
}

export async function getActiveVisaCounselorsAction() {
  try {
    await requirePermission('visa.view');
    const users = await prisma.user.findMany({
      where: {
        isDeleted: false,
        status: 'ACTIVE',
      },
      include: {
        userRoles: {
          include: { role: true },
        },
      },
      orderBy: { fullName: 'asc' },
    });

    const counselors = users
      .map((u) => {
        const primaryRole = u.userRoles?.[0]?.role;
        return {
          id: u.id,
          fullName: u.fullName,
          email: u.email,
          phone: u.phone || '',
          roleName: primaryRole?.name || 'Staff',
          roleCode: primaryRole?.code || 'STAFF',
        };
      })
      .filter((u) => u.fullName && u.id);

    return { success: true, counselors };
  } catch (err: any) {
    console.error('getActiveVisaCounselorsAction error:', err);
    return { success: false, counselors: [] };
  }
}

export async function getVisaDashboardAction(filters?: {
  status?: VisaApplicationStatusCode;
  search?: string;
  country?: string;
  assignedUserId?: string;
}) {
  try {
    const actor = await requirePermission('visa.view');
    const canViewAll =
      actor.role === 'SUPER_ADMIN' ||
      actor.role === 'ADMIN' ||
      hasPermission(actor.permissions, 'leads.view.all') ||
      hasPermission(actor.permissions, 'visa.manage');

    const [dbApps, unconvertedLeads] = await Promise.all([
      prisma.visaApplication.findMany({
        where: {
          isDeleted: false,
          ...(canViewAll ? {} : { assignedUserId: actor.id }),
        },
        include: {
          customer: true,
          assignedTo: true,
          lead: true,
        },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.lead.findMany({
        where: {
          serviceType: 'VISA',
          isDeleted: false,
          visaApplications: { none: { isDeleted: false } },
          ...(canViewAll ? {} : { assignedUserId: actor.id }),
        },
        include: {
          customer: true,
          assignedTo: true,
          visaDetail: true,
        },
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    const combined = [
      ...dbApps.map(mapDbAppToRecord),
      ...unconvertedLeads.map(mapUnconvertedLeadToRecord),
    ].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    // Apply non-status filters before computing stage counters so status pills show accurate totals
    const preStatusFiltered = combined.filter((item) => {
      if (filters?.country && filters.country !== 'ALL') {
        if (item.destinationCountry.toLowerCase() !== filters.country.toLowerCase()) return false;
      }
      if (filters?.assignedUserId && filters.assignedUserId !== 'ALL') {
        if (item.assignedUserId !== filters.assignedUserId) return false;
      }
      if (filters?.search && filters.search.trim()) {
        const q = filters.search.trim().toLowerCase();
        const hay = [
          item.applicationReference,
          item.officialReferenceNo || '',
          item.customerName,
          item.customerPhone,
          item.customerEmail,
          item.destinationCountry,
          item.visaType,
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const counts: Record<VisaApplicationStatusCode, number> = {
      INQUIRY_RECEIVED: 0,
      DOCUMENTS_RECEIVED: 0,
      DOCUMENTS_UNDER_REVIEW: 0,
      FILE_SUBMITTED: 0,
      UNDER_PROCESSING: 0,
      ADDITIONAL_INFORMATION_REQUIRED: 0,
      VISA_APPROVED: 0,
      VISA_REJECTED: 0,
      COMPLETED: 0,
    };

    for (const item of preStatusFiltered) {
      counts[item.status] = (counts[item.status] || 0) + 1;
    }

    const applications = filters?.status
      ? preStatusFiltered.filter((item) => item.status === filters.status)
      : preStatusFiltered;

    const dossierCount = preStatusFiltered.filter((i) => i.isDossier).length;
    const enquiryCount = preStatusFiltered.filter((i) => !i.isDossier).length;

    return {
      success: true,
      applications,
      stats: {
        total: preStatusFiltered.length,
        dossierCount,
        enquiryCount,
        counts,
        activeProcessing:
          counts.DOCUMENTS_RECEIVED +
          counts.DOCUMENTS_UNDER_REVIEW +
          counts.FILE_SUBMITTED +
          counts.UNDER_PROCESSING +
          counts.ADDITIONAL_INFORMATION_REQUIRED,
        approvedCount: counts.VISA_APPROVED + counts.COMPLETED,
        recentApplications: preStatusFiltered.slice(0, 5),
      },
    };
  } catch (err: any) {
    console.error('getVisaDashboardAction error:', err);
    return {
      success: false,
      error: err.message || 'Failed to fetch visa applications',
      applications: [],
      stats: {
        total: 0,
        dossierCount: 0,
        enquiryCount: 0,
        counts: {} as any,
        activeProcessing: 0,
        approvedCount: 0,
        recentApplications: [],
      },
    };
  }
}

export async function getVisaApplicationDetailsAction(id: string) {
  try {
    await requirePermission('visa.view');

    const rawLeadId = id.startsWith('lead-') ? id.slice(5) : null;

    let app = !rawLeadId
      ? await prisma.visaApplication.findFirst({
          where: { id, isDeleted: false },
          include: {
            customer: true,
            assignedTo: true,
            lead: true,
            statusHistory: { orderBy: { createdAt: 'desc' } },
            documents: { orderBy: { uploadedAt: 'desc' } },
            communicationLogs: { orderBy: { sentAt: 'desc' } },
          },
        })
      : null;

    if (!app && rawLeadId) {
      app = await prisma.visaApplication.findFirst({
        where: { leadId: rawLeadId, isDeleted: false },
        include: {
          customer: true,
          assignedTo: true,
          lead: true,
          statusHistory: { orderBy: { createdAt: 'desc' } },
          documents: { orderBy: { uploadedAt: 'desc' } },
          communicationLogs: { orderBy: { sentAt: 'desc' } },
        },
      });
    }

    if (app) {
      const userIds = Array.from(
        new Set(app.statusHistory.map((h) => h.changedByUserId).filter(Boolean) as string[])
      );
      const users = userIds.length
        ? await prisma.user.findMany({ where: { id: { in: userIds } }, select: { id: true, fullName: true } })
        : [];
      const userMap = new Map(users.map((u) => [u.id, u.fullName]));

      return {
        success: true,
        isDossier: true,
        application: mapDbAppToRecord(app),
        statusHistory: app.statusHistory.map((h) => ({
          id: h.id,
          visaApplicationId: h.visaApplicationId,
          fromStatus: h.fromStatus as VisaApplicationStatusCode | null,
          toStatus: h.toStatus as VisaApplicationStatusCode,
          changedByUserId: h.changedByUserId || '',
          changedByName: h.changedByName || (h.changedByUserId && userMap.get(h.changedByUserId)) || 'System',
          notes: h.notes || undefined,
          changedAt: h.createdAt.toISOString(),
          createdAt: h.createdAt.toISOString(),
        })),
        documents: app.documents.map((d) => ({
          id: d.id,
          visaApplicationId: d.visaApplicationId,
          documentType: d.documentType as VisaDocumentRecord['documentType'],
          fileName: d.fileName,
          fileSize: d.fileSize || 0,
          mimeType: d.mimeType || 'application/pdf',
          fileDataUrl: d.fileDataUrl || undefined,
          isVerified: d.isVerified,
          verifiedAt: d.verifiedAt ? d.verifiedAt.toISOString() : null,
          uploadedByUserId: d.uploadedByUserId || '',
          uploadedByName: 'Staff',
          uploadedAt: d.uploadedAt.toISOString(),
        })),
        communicationLogs: app.communicationLogs.map((l) => ({
          id: l.id,
          visaApplicationId: l.visaApplicationId,
          applicationReference: app!.applicationReference,
          templateCode: l.templateCode || '',
          recipientEmail: l.recipientEmail,
          recipientName: l.recipientName || '',
          subject: l.subject,
          messageHtml: l.messageHtml,
          messageText: l.messageText || '',
          status: l.status as any,
          resendMessageId: l.resendMessageId,
          errorMessage: l.errorMessage,
          attachmentNames: l.attachmentNames || [],
          sentByUserId: l.sentByUserId || '',
          sentByName: l.sentByName || 'Staff',
          sentAt: l.sentAt.toISOString(),
        })),
      };
    }

    // Fallback: look up unconverted VISA Lead
    const leadIdToFind = rawLeadId || id;
    const lead = await prisma.lead.findFirst({
      where: { id: leadIdToFind, serviceType: 'VISA', isDeleted: false },
      include: {
        customer: true,
        assignedTo: true,
        visaDetail: true,
        activities: {
          include: { user: { select: { fullName: true } } },
          orderBy: { createdAt: 'desc' },
        },
      },
    });

    if (!lead) {
      return { success: false, error: 'Visa application not found' };
    }

    return {
      success: true,
      isDossier: false,
      application: mapUnconvertedLeadToRecord(lead),
      statusHistory: lead.activities.map((act) => ({
        id: act.id,
        visaApplicationId: `lead-${lead.id}`,
        fromStatus: null,
        toStatus: mapLeadStageToVisaAppStatus(lead.stage),
        changedByUserId: act.userId || '',
        changedByName: act.user?.fullName || 'System',
        notes: act.details || act.summary,
        changedAt: act.createdAt.toISOString(),
        createdAt: act.createdAt.toISOString(),
      })),
      documents: [],
      communicationLogs: [],
    };
  } catch (err: any) {
    console.error('getVisaApplicationDetailsAction error:', err);
    return { success: false, error: err.message || 'Failed to fetch visa dossier' };
  }
}

export async function convertLeadToVisaDossierAction(leadId: string) {
  try {
    const actor = await requirePermission('visa.manage');
    const cleanLeadId = leadId.startsWith('lead-') ? leadId.slice(5) : leadId;

    const dossier = await prisma.$transaction(async (tx) => {
      return materializeLeadToDossierTx(tx, cleanLeadId, actor.id);
    });

    return {
      success: true,
      application: mapDbAppToRecord(dossier),
    };
  } catch (err: any) {
    console.error('convertLeadToVisaDossierAction error:', err);
    return { success: false, error: err.message || 'Failed to convert enquiry to visa dossier' };
  }
}

export async function assignVisaCounselorAction(id: string, assignedUserId: string | null) {
  try {
    const actor = await requirePermission('visa.manage');

    let assigneeName = 'Unassigned';
    if (assignedUserId) {
      const user = await prisma.user.findFirst({
        where: { id: assignedUserId, isDeleted: false, status: 'ACTIVE' },
        select: { id: true, fullName: true },
      });
      if (!user) {
        return { success: false, error: 'Selected counselor is not active or not found.' };
      }
      assigneeName = user.fullName;
    }

    const rawLeadId = id.startsWith('lead-') ? id.slice(5) : null;

    await prisma.$transaction(async (tx) => {
      if (rawLeadId) {
        const existingApp = await tx.visaApplication.findFirst({
          where: { leadId: rawLeadId, isDeleted: false },
        });
        if (existingApp) {
          await tx.visaApplication.update({
            where: { id: existingApp.id },
            data: { assignedUserId: assignedUserId || null },
          });
        }
        await tx.lead.update({
          where: { id: rawLeadId },
          data: { assignedUserId: assignedUserId || null },
        });
        await tx.leadActivity.create({
          data: {
            leadId: rawLeadId,
            userId: actor.id,
            activityType: 'ASSIGNMENT_CHANGE',
            summary: `Visa counselor assigned: ${assigneeName}`,
            details: `${actor.fullName} assigned ${assigneeName} to this visa file.`,
          },
        });
      } else {
        const app = await tx.visaApplication.findUnique({ where: { id } });
        if (!app || app.isDeleted) throw new Error('Visa application not found');

        await tx.visaApplication.update({
          where: { id: app.id },
          data: { assignedUserId: assignedUserId || null },
        });

        if (app.leadId) {
          await tx.lead.update({
            where: { id: app.leadId },
            data: { assignedUserId: assignedUserId || null },
          });
          await tx.leadActivity.create({
            data: {
              leadId: app.leadId,
              userId: actor.id,
              activityType: 'ASSIGNMENT_CHANGE',
              summary: `Visa counselor assigned: ${assigneeName}`,
              details: `${actor.fullName} assigned ${assigneeName} to dossier ${app.applicationReference}.`,
            },
          });
        }
      }
    });

    return { success: true, assignedUserId, assignedUserName: assigneeName };
  } catch (err: any) {
    console.error('assignVisaCounselorAction error:', err);
    return { success: false, error: err.message || 'Failed to assign visa counselor' };
  }
}

export async function createVisaApplicationAction(
  payload: Partial<VisaApplicationRecord>,
  _actorId?: string
) {
  try {
    const actor = await requirePermission('visa.manage');
    if (!payload.customerName?.trim() || !payload.destinationCountry?.trim() || !payload.visaType?.trim()) {
      return { success: false, error: 'Customer name, destination country, and visa type are required.' };
    }
    if (!payload.customerPhone?.trim()) {
      return { success: false, error: 'Customer mobile number is required.' };
    }

    const normalizedPhone = normalizePhoneDigits(payload.customerPhone);
    const normalizedEmail = payload.customerEmail?.trim().toLowerCase() || null;

    const created = await prisma.$transaction(async (tx) => {
      // If converting from an existing leadId, return existing dossier if already present
      if (payload.leadId) {
        const existingForLead = await tx.visaApplication.findFirst({
          where: { leadId: payload.leadId, isDeleted: false },
          include: { customer: true, assignedTo: true, lead: true },
        });
        if (existingForLead) {
          return existingForLead;
        }
      }

      // Resolve or create Customer in PostgreSQL without overwriting existing customer details
      let customerId = payload.customerId || '';
      if (customerId) {
        const found = await tx.customer.findFirst({ where: { id: customerId, isDeleted: false } });
        if (!found) customerId = '';
      }

      if (!customerId) {
        const existingCust = await tx.customer.findFirst({
          where: {
            isDeleted: false,
            mergedIntoCustomerId: null,
            OR: [
              ...(normalizedPhone ? [{ normalizedPhone }] : []),
              ...(normalizedEmail ? [{ normalizedEmail }] : []),
            ],
          },
        });

        if (existingCust) {
          customerId = existingCust.id;
        } else {
          const digitsOnly = payload.customerPhone!.replace(/\D/g, '');
          const local10 = digitsOnly.length > 10 ? digitsOnly.slice(-10) : digitsOnly;
          const newCust = await tx.customer.create({
            data: {
              fullName: payload.customerName!.trim(),
              email: payload.customerEmail?.trim() || null,
              normalizedEmail,
              phoneCountryCode: '+91',
              phoneNumber: local10 || digitsOnly || '0000000000',
              normalizedPhone: normalizedPhone || `+91${local10}`,
            },
          });
          customerId = newCust.id;
        }
      }

      // Prevent accidental rapid duplicate dossier creation for same customer + destination (last 2 mins)
      if (!payload.leadId) {
        const twoMinsAgo = new Date(Date.now() - 2 * 60 * 1000);
        const recentDup = await tx.visaApplication.findFirst({
          where: {
            customerId,
            destinationCountry: payload.destinationCountry!.trim(),
            isDeleted: false,
            createdAt: { gte: twoMinsAgo },
          },
          include: { customer: true, assignedTo: true, lead: true },
        });
        if (recentDup) {
          return recentDup;
        }
      }

      // Validate counselor ID against real active PostgreSQL users
      let validAssignedUserId: string | null = null;
      if (payload.assignedUserId) {
        const u = await tx.user.findFirst({
          where: { id: payload.assignedUserId, isDeleted: false, status: 'ACTIVE' },
          select: { id: true },
        });
        if (u) validAssignedUserId = u.id;
      }
      if (!validAssignedUserId) {
        const actorUser = await tx.user.findFirst({
          where: { id: actor.id, isDeleted: false },
          select: { id: true },
        });
        validAssignedUserId = actorUser?.id || null;
      }

      // Ensure a CRM Lead exists for unified enquiries visibility
      let leadId = payload.leadId || null;
      if (!leadId) {
        const now = new Date();
        const ymd = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(
          now.getDate()
        ).padStart(2, '0')}`;
        const randHex = crypto.randomBytes(3).toString('hex').toUpperCase();
        const leadRef = `VIS-${ymd}-${randHex}`;

        const createdLead = await tx.lead.create({
          data: {
            referenceId: leadRef,
            customerId,
            assignedUserId: validAssignedUserId,
            serviceType: 'VISA',
            source: 'ADMIN_VISA_DOSSIER',
            stage: 'NEW',
            contactName: payload.customerName!.trim(),
            contactEmail: payload.customerEmail?.trim() || null,
            contactPhone: payload.customerPhone!.trim(),
            destination: payload.destinationCountry!.trim(),
            travelStartDate: payload.travelPlannedDate ? new Date(payload.travelPlannedDate) : null,
            passengerCount: Number(payload.applicantCount) || 1,
            description: payload.internalNotes?.trim() || null,
            visaDetail: {
              create: {
                destinationCountry: payload.destinationCountry!.trim(),
                visaType: payload.visaType!.trim(),
                visaCategory: toVisaCategoryEnum(payload.visaCategory),
                applicantCount: Number(payload.applicantCount) || 1,
                plannedTravelDate: payload.travelPlannedDate ? new Date(payload.travelPlannedDate) : null,
                stayDurationDays: payload.stayDurationDays ? Number(payload.stayDurationDays) : null,
                specialCircumstances: payload.internalNotes?.trim() || null,
              },
            },
          },
        });
        leadId = createdLead.id;
      }

      const now = new Date();
      const ym = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}`;
      const appRef = `VH-VIS-${ym}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

      const app = await tx.visaApplication.create({
        data: {
          applicationReference: appRef,
          leadId,
          customerId,
          assignedUserId: validAssignedUserId,
          destinationCountry: payload.destinationCountry!.trim(),
          visaType: payload.visaType!.trim(),
          visaCategory: toVisaCategoryEnum(payload.visaCategory),
          applicantCount: Number(payload.applicantCount) || 1,
          travelPlannedDate: payload.travelPlannedDate ? new Date(payload.travelPlannedDate) : null,
          stayDurationDays: payload.stayDurationDays ? Number(payload.stayDurationDays) : null,
          status: 'INQUIRY_RECEIVED',
          officialReferenceNo: payload.officialReferenceNo?.trim() || null,
          internalNotes: payload.internalNotes?.trim() || null,
          specialInstructions: payload.specialInstructions?.trim() || null,
        },
        include: { customer: true, assignedTo: true, lead: true },
      });

      await tx.visaStatusHistory.create({
        data: {
          visaApplicationId: app.id,
          fromStatus: null,
          toStatus: 'INQUIRY_RECEIVED',
          changedByUserId: actor.id,
          notes: `Visa dossier ${app.applicationReference} registered by ${actor.fullName}.`,
        },
      });

      if (leadId) {
        await tx.leadActivity.create({
          data: {
            leadId,
            userId: actor.id,
            activityType: 'INTERNAL_NOTE',
            summary: `Visa Dossier Registered (${app.applicationReference})`,
            details: `${actor.fullName} registered Visa Dossier ${app.applicationReference} for ${app.destinationCountry}.`,
          },
        });
      }

      return app;
    });

    if (created?.leadId) {
      await notifyVisaSpecialistOnNewEnquiry({
        leadId: created.leadId,
        referenceId: created.lead?.referenceId || created.applicationReference,
        customerName: created.customer?.fullName || payload.customerName || 'Traveler',
        customerPhone: created.customer?.phoneNumber || payload.customerPhone || null,
        customerEmail: created.customer?.email || payload.customerEmail || null,
        destinationCountry: created.destinationCountry,
        visaType: [created.visaCategory, created.visaType].filter(Boolean).join(' - '),
        travelDate: created.travelPlannedDate ? created.travelPlannedDate.toISOString().split('T')[0] : 'Flexible',
        travellersText: `${created.applicantCount || 1} Applicant${(created.applicantCount || 1) === 1 ? '' : 's'}`,
        requirements: created.specialInstructions || created.internalNotes || null,
        source: 'ADMIN_VISA_DOSSIER',
      }).catch(() => {});
    }

    return {
      success: true,
      application: mapDbAppToRecord(created),
    };
  } catch (err: any) {
    console.error('createVisaApplicationAction error:', err);
    return { success: false, error: err.message || 'Failed to register visa inquiry' };
  }
}

export async function updateVisaStatusAction(
  id: string,
  newStatus: VisaApplicationStatusCode,
  notes?: string,
  officialRef?: string,
  _actorId?: string
) {
  try {
    const actor = await requirePermission('visa.manage');
    const rawLeadId = id.startsWith('lead-') ? id.slice(5) : null;

    const updated = await prisma.$transaction(async (tx) => {
      let existingApp = rawLeadId
        ? await materializeLeadToDossierTx(tx, rawLeadId, actor.id)
        : await tx.visaApplication.findFirst({
            where: { id, isDeleted: false },
            include: { customer: true, assignedTo: true, lead: true },
          });

      if (!existingApp) {
        throw new Error('Visa application not found');
      }

      const prevStatus = existingApp.status as VisaApplicationStatus;
      const now = new Date();

      const app = await tx.visaApplication.update({
        where: { id: existingApp.id },
        data: {
          status: newStatus as VisaApplicationStatus,
          ...(officialRef !== undefined && officialRef.trim() ? { officialReferenceNo: officialRef.trim() } : {}),
          ...(notes && notes.trim() ? { internalNotes: notes.trim() } : {}),
          ...(newStatus === 'DOCUMENTS_RECEIVED' && !existingApp.documentReceivedDate
            ? { documentReceivedDate: now }
            : {}),
          ...(newStatus === 'FILE_SUBMITTED' && !existingApp.submissionDate ? { submissionDate: now } : {}),
          ...((newStatus === 'VISA_APPROVED' || newStatus === 'VISA_REJECTED') && !existingApp.decisionDate
            ? { decisionDate: now }
            : {}),
          ...(newStatus === 'COMPLETED' && !existingApp.completionDate ? { completionDate: now } : {}),
        },
        include: { customer: true, assignedTo: true, lead: true },
      });

      await tx.visaStatusHistory.create({
        data: {
          visaApplicationId: app.id,
          fromStatus: prevStatus,
          toStatus: newStatus as VisaApplicationStatus,
          changedByUserId: actor.id,
          notes: notes?.trim() || `Status updated from ${prevStatus} to ${newStatus} by ${actor.fullName}.`,
        },
      });

      if (app.leadId) {
        const nextLeadStage = mapVisaAppStatusToLeadStage(newStatus);
        await tx.lead.update({
          where: { id: app.leadId },
          data: { stage: nextLeadStage },
        });
        await tx.leadActivity.create({
          data: {
            leadId: app.leadId,
            userId: actor.id,
            activityType: 'STAGE_CHANGE',
            summary: `Visa Dossier status → ${newStatus}`,
            details: `${actor.fullName} updated Visa Dossier ${app.applicationReference} to ${newStatus} (Lead stage: ${nextLeadStage}).`,
          },
        });
      }

      return app;
    });

    return {
      success: true,
      application: mapDbAppToRecord(updated),
    };
  } catch (err: any) {
    console.error('updateVisaStatusAction error:', err);
    return { success: false, error: err.message || 'Failed to update status' };
  }
}

export async function uploadVisaDocumentAction(payload: {
  visaApplicationId: string;
  documentType:
    | 'PASSPORT_FRONT'
    | 'PASSPORT_BACK'
    | 'PHOTO'
    | 'FINANCIAL_PROOF'
    | 'EMPLOYMENT_PROOF'
    | 'APPROVED_VISA'
    | 'OTHER';
  fileName: string;
  fileSize?: number;
  mimeType?: string;
  fileDataUrl?: string;
  actorId?: string;
}) {
  try {
    const actor = await requirePermission('visa.manage');
    if (!payload.fileName || !payload.fileDataUrl) {
      return { success: false, error: 'File name and file content are required' };
    }

    const rawLeadId = payload.visaApplicationId.startsWith('lead-')
      ? payload.visaApplicationId.slice(5)
      : null;

    const app = await prisma.$transaction(async (tx) => {
      return rawLeadId
        ? materializeLeadToDossierTx(tx, rawLeadId, actor.id)
        : tx.visaApplication.findFirst({ where: { id: payload.visaApplicationId, isDeleted: false } });
    });

    if (!app) {
      return { success: false, error: 'Visa application not found' };
    }

    let mimeType = payload.mimeType;
    if (!mimeType || mimeType === 'application/octet-stream') {
      const ext = path.extname(payload.fileName).toLowerCase();
      if (ext === '.pdf') mimeType = 'application/pdf';
      else if (ext === '.jpg' || ext === '.jpeg') mimeType = 'image/jpeg';
      else if (ext === '.png') mimeType = 'image/png';
      else if (ext === '.webp') mimeType = 'image/webp';
      else mimeType = 'application/pdf';
    }

    const base64Data = payload.fileDataUrl.includes('base64,')
      ? payload.fileDataUrl.split('base64,')[1]
      : payload.fileDataUrl;

    const computedSize =
      payload.fileSize && payload.fileSize > 0
        ? payload.fileSize
        : Math.round((base64Data.length * 3) / 4);

    try {
      const appVaultDir = path.join(VAULT_ROOT, app.id);
      if (!fs.existsSync(appVaultDir)) {
        fs.mkdirSync(appVaultDir, { recursive: true });
      }
      const safeName = `${Date.now()}_${payload.fileName.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
      const savedFilePath = path.join(appVaultDir, safeName);
      fs.writeFileSync(savedFilePath, Buffer.from(base64Data, 'base64'));
    } catch (fsErr) {
      console.warn('[Vault Disk Storage Warning]:', fsErr);
    }

    const isApprovedVisa = payload.documentType === 'APPROVED_VISA';

    const doc = await prisma.visaDocument.create({
      data: {
        visaApplicationId: app.id,
        documentType: payload.documentType,
        fileName: payload.fileName,
        fileSize: computedSize,
        mimeType,
        fileDataUrl: payload.fileDataUrl,
        isVerified: isApprovedVisa,
        verifiedAt: isApprovedVisa ? new Date() : null,
        uploadedByUserId: actor.id,
      },
    });

    return {
      success: true,
      document: {
        id: doc.id,
        visaApplicationId: doc.visaApplicationId,
        documentType: doc.documentType as VisaDocumentRecord['documentType'],
        fileName: doc.fileName,
        fileSize: doc.fileSize || 0,
        mimeType: doc.mimeType || 'application/pdf',
        fileDataUrl: doc.fileDataUrl || undefined,
        isVerified: doc.isVerified,
        verifiedAt: doc.verifiedAt ? doc.verifiedAt.toISOString() : null,
        uploadedByUserId: doc.uploadedByUserId || actor.id,
        uploadedByName: actor.fullName,
        uploadedAt: doc.uploadedAt.toISOString(),
      },
    };
  } catch (err: any) {
    console.error('uploadVisaDocumentAction error:', err);
    return { success: false, error: err.message || 'Failed to record document' };
  }
}

export async function verifyVisaDocumentAction(docId: string, isVerified: boolean, _actorId?: string) {
  try {
    await requirePermission('visa.manage');
    const doc = await prisma.visaDocument.update({
      where: { id: docId },
      data: {
        isVerified,
        verifiedAt: isVerified ? new Date() : null,
      },
    });
    return { success: true, document: doc };
  } catch (err: any) {
    console.error('verifyVisaDocumentAction error:', err);
    return { success: false, error: err.message || 'Failed to verify document' };
  }
}

export async function sendVisaEmailAction(payload: {
  applicationId: string;
  templateCode: string;
  recipientEmail: string;
  subject: string;
  customMessage?: string;
  attachApprovedVisa?: boolean;
  selectedDocumentId?: string;
  actorId?: string;
}) {
  try {
    const actor = await requirePermission('visa.manage');
    const rawLeadId = payload.applicationId.startsWith('lead-') ? payload.applicationId.slice(5) : null;

    const app = await prisma.$transaction(async (tx) => {
      return rawLeadId
        ? materializeLeadToDossierTx(tx, rawLeadId, actor.id)
        : tx.visaApplication.findFirst({
            where: { id: payload.applicationId, isDeleted: false },
            include: { customer: true, assignedTo: true, lead: true },
          });
    });

    if (!app) {
      return { success: false, error: 'Visa application not found' };
    }

    const mappedApp = mapDbAppToRecord(app);

    const context = {
      customer_name: mappedApp.customerName,
      customer_email: payload.recipientEmail,
      customer_phone: mappedApp.customerPhone,
      destination_country: mappedApp.destinationCountry,
      visa_type: mappedApp.visaType,
      application_reference: mappedApp.applicationReference,
      official_reference: mappedApp.officialReferenceNo || 'Under Consular File Allocation',
      inquiry_date: mappedApp.inquiryDate,
      document_received_date: mappedApp.documentReceivedDate || mappedApp.createdAt,
      submission_date: mappedApp.submissionDate || mappedApp.updatedAt,
      approval_date: mappedApp.decisionDate || new Date().toISOString(),
      decision_date: mappedApp.decisionDate || new Date().toISOString(),
      employee_name: actor.fullName,
      employee_email: actor.email,
      employee_phone: actor.phone || undefined,
    };

    const rendered = renderVisaEmail(payload.templateCode, context, payload.customMessage);

    const attachments: Array<{ filename: string; content: string }> = [];
    const attachmentNames: string[] = [];

    if (payload.attachApprovedVisa) {
      const approvedDocs = await prisma.visaDocument.findMany({
        where: { visaApplicationId: app.id, documentType: 'APPROVED_VISA' },
        orderBy: { uploadedAt: 'asc' },
      });

      if (approvedDocs.length === 0) {
        return {
          success: false,
          error: 'No approved visa document found in vault for this dossier. Please upload one first.',
        };
      }

      const targetDoc = payload.selectedDocumentId
        ? approvedDocs.find((d) => d.id === payload.selectedDocumentId)
        : approvedDocs[approvedDocs.length - 1];

      if (!targetDoc) {
        return {
          success: false,
          error: 'Selected document is not an authorized approved visa document for this dossier.',
        };
      }

      let base64Data = '';
      if (targetDoc.fileDataUrl) {
        base64Data = targetDoc.fileDataUrl.includes('base64,')
          ? targetDoc.fileDataUrl.split('base64,')[1]
          : targetDoc.fileDataUrl;
      }

      if (!base64Data) {
        return {
          success: false,
          error: `Document "${targetDoc.fileName}" content is empty or unreadable in vault.`,
        };
      }

      const approxBytes = Math.round((base64Data.length * 3) / 4);
      if (approxBytes > 10 * 1024 * 1024) {
        return {
          success: false,
          error: `Document attachment (${Math.round(approxBytes / 1024 / 1024)} MB) exceeds maximum allowed size of 10 MB.`,
        };
      }

      attachments.push({
        filename: targetDoc.fileName || `Official_Approved_Visa_${mappedApp.destinationCountry}.pdf`,
        content: base64Data,
      });
      attachmentNames.push(targetDoc.fileName);
    }

    const sendResult = await sendCustomerEmail({
      to: payload.recipientEmail,
      toName: mappedApp.customerName,
      subject: payload.subject || rendered.subject,
      customHtml: rendered.html,
      attachments: attachments.length > 0 ? attachments : undefined,
    });

    const log = await prisma.visaCommunicationLog.create({
      data: {
        visaApplicationId: app.id,
        templateCode: payload.templateCode,
        recipientEmail: payload.recipientEmail,
        recipientName: mappedApp.customerName,
        subject: payload.subject || rendered.subject,
        messageHtml: rendered.html,
        messageText: rendered.text,
        status: sendResult.success ? (sendResult.providerStatus === 'SIMULATED' ? 'SIMULATED' : 'SENT') : 'FAILED',
        resendMessageId: sendResult.messageId || null,
        errorMessage: sendResult.error || null,
        attachmentNames,
        sentByUserId: actor.id,
        sentByName: actor.fullName,
      },
    });

    if (!sendResult.success) {
      return {
        success: false,
        error: sendResult.error || 'Failed to dispatch email via Resend.',
        log,
      };
    }

    return {
      success: true,
      messageId: sendResult.messageId,
      providerStatus: sendResult.providerStatus,
      log,
    };
  } catch (err: any) {
    console.error('sendVisaEmailAction error:', err);
    return { success: false, error: err.message || 'Failed to dispatch visa email' };
  }
}

export async function getVisaTemplatesAction() {
  await requirePermission('visa.view');
  return {
    success: true,
    templates: Object.values(VISA_EMAIL_TEMPLATES),
  };
}

export async function searchCustomersForVisaAction(query: string) {
  try {
    await requirePermission('visa.view');
    const q = (query || '').trim();
    if (q.length < 2) return { success: true, customers: [] };

    const digits = q.replace(/\D/g, '');
    const customers = await prisma.customer.findMany({
      where: {
        isDeleted: false,
        mergedIntoCustomerId: null,
        OR: [
          { fullName: { contains: q, mode: 'insensitive' } },
          { email: { contains: q, mode: 'insensitive' } },
          { phoneNumber: { contains: q } },
          ...(digits.length >= 3 ? [{ normalizedPhone: { contains: digits } }] : []),
        ],
      },
      select: {
        id: true,
        fullName: true,
        email: true,
        phoneCountryCode: true,
        phoneNumber: true,
        normalizedPhone: true,
      },
      orderBy: { updatedAt: 'desc' },
      take: 10,
    });

    return {
      success: true,
      customers: customers.map((c) => ({
        id: c.id,
        fullName: c.fullName,
        email: c.email || '',
        phone: c.normalizedPhone || `${c.phoneCountryCode || '+91'}${c.phoneNumber}`,
      })),
    };
  } catch (err: any) {
    console.error('searchCustomersForVisaAction error:', err);
    return { success: false, customers: [], error: err.message || 'Failed to search customers' };
  }
}

export type VisaWorkspaceLifecycleStatus =
  | 'ENQUIRY'
  | 'IN_PROGRESS'
  | 'SUBMITTED'
  | 'APPROVED'
  | 'REJECTED';

export interface VisaWorkspaceRow {
  id: string;
  leadId: string | null;
  visaApplicationId: string | null;
  referenceId: string;
  customerId: string;
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  destinationCountry: string;
  visaCategory: string;
  visaType: string;
  travelDate: string | null;
  applicantCount: number;
  specialNotes: string;
  visaStatus: VisaWorkspaceLifecycleStatus;
  leadStage: string;
  createdAt: string;
}

function mapDbVisaStatusToLifecycle(
  appStatus?: string | null,
  leadStage?: string | null
): VisaWorkspaceLifecycleStatus {
  if (appStatus) {
    switch (appStatus) {
      case 'INQUIRY_RECEIVED':
        return 'ENQUIRY';
      case 'DOCUMENTS_RECEIVED':
      case 'DOCUMENTS_UNDER_REVIEW':
      case 'UNDER_PROCESSING':
      case 'ADDITIONAL_INFORMATION_REQUIRED':
        return 'IN_PROGRESS';
      case 'FILE_SUBMITTED':
        return 'SUBMITTED';
      case 'VISA_APPROVED':
      case 'COMPLETED':
        return 'APPROVED';
      case 'VISA_REJECTED':
        return 'REJECTED';
    }
  }
  switch ((leadStage || 'NEW').toUpperCase()) {
    case 'WON':
      return 'APPROVED';
    case 'LOST':
      return 'REJECTED';
    case 'QUOTED':
    case 'PROPOSAL_SENT':
      return 'SUBMITTED';
    case 'CONTACTED':
    case 'QUALIFIED':
    case 'NEGOTIATION':
      return 'IN_PROGRESS';
    default:
      return 'ENQUIRY';
  }
}

function mapLifecycleToDbStatuses(status: VisaWorkspaceLifecycleStatus): {
  appStatus:
    | 'INQUIRY_RECEIVED'
    | 'UNDER_PROCESSING'
    | 'FILE_SUBMITTED'
    | 'VISA_APPROVED'
    | 'VISA_REJECTED';
  leadStage: 'NEW' | 'CONTACTED' | 'QUOTED' | 'WON' | 'LOST';
} {
  switch (status) {
    case 'ENQUIRY':
      return { appStatus: 'INQUIRY_RECEIVED', leadStage: 'NEW' };
    case 'IN_PROGRESS':
      return { appStatus: 'UNDER_PROCESSING', leadStage: 'CONTACTED' };
    case 'SUBMITTED':
      return { appStatus: 'FILE_SUBMITTED', leadStage: 'QUOTED' };
    case 'APPROVED':
      return { appStatus: 'VISA_APPROVED', leadStage: 'WON' };
    case 'REJECTED':
      return { appStatus: 'VISA_REJECTED', leadStage: 'LOST' };
  }
}

const VALID_VISA_TRANSITIONS: Record<
  VisaWorkspaceLifecycleStatus,
  VisaWorkspaceLifecycleStatus[]
> = {
  ENQUIRY: ['ENQUIRY', 'IN_PROGRESS', 'SUBMITTED', 'REJECTED'],
  IN_PROGRESS: ['IN_PROGRESS', 'ENQUIRY', 'SUBMITTED', 'APPROVED', 'REJECTED'],
  SUBMITTED: ['SUBMITTED', 'IN_PROGRESS', 'APPROVED', 'REJECTED'],
  APPROVED: ['APPROVED'],
  REJECTED: ['REJECTED', 'IN_PROGRESS'],
};

/**
 * Fetches all Visa Assistance enquiries (Lead serviceType=VISA) and VisaApplication records from PostgreSQL.
 */
export async function getVisaApplicationsWorkspaceAction(): Promise<{
  success: boolean;
  items: VisaWorkspaceRow[];
  error?: string;
}> {
  try {
    const user = await getSessionUser();
    if (!user) {
      return { success: false, items: [], error: 'Unauthorized' };
    }
    const canView =
      user.role === 'SUPER_ADMIN' ||
      hasPermission(user.permissions, 'visa.view') ||
      hasPermission(user.permissions, 'leads.view') ||
      hasPermission(user.permissions, 'bookings.view');
    if (!canView) {
      return { success: false, items: [], error: 'Forbidden' };
    }

    const [visaLeads, standaloneApps] = await Promise.all([
      prisma.lead.findMany({
        where: {
          serviceType: 'VISA',
          isDeleted: false,
        },
        include: {
          customer: {
            select: {
              id: true,
              fullName: true,
              phoneCountryCode: true,
              phoneNumber: true,
              email: true,
            },
          },
          visaDetail: true,
          visaApplications: {
            orderBy: { createdAt: 'desc' },
            take: 1,
          },
        },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.visaApplication.findMany({
        where: { leadId: null },
        include: {
          customer: {
            select: {
              id: true,
              fullName: true,
              phoneCountryCode: true,
              phoneNumber: true,
              email: true,
            },
          },
        },
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    const rows: VisaWorkspaceRow[] = [];

    for (const lead of visaLeads) {
      const linkedApp = lead.visaApplications[0] || null;
      const vd = lead.visaDetail;
      const phone =
        lead.contactPhone ||
        `${lead.customer?.phoneCountryCode || '+91'} ${lead.customer?.phoneNumber || ''}`.trim();

      rows.push({
        id: linkedApp?.id || lead.id,
        leadId: lead.id,
        visaApplicationId: linkedApp?.id || null,
        referenceId: lead.referenceId,
        customerId: lead.customerId,
        customerName: lead.contactName || lead.customer?.fullName || 'Traveler',
        customerPhone: phone || 'N/A',
        customerEmail: lead.contactEmail || lead.customer?.email || '',
        destinationCountry:
          vd?.destinationCountry || linkedApp?.destinationCountry || lead.destination || 'International',
        visaCategory: String(vd?.visaCategory || linkedApp?.visaCategory || 'TOURIST'),
        visaType: vd?.visaType || linkedApp?.visaType || 'Tourist Visa',
        travelDate:
          vd?.plannedTravelDate?.toISOString() ||
          linkedApp?.travelPlannedDate?.toISOString() ||
          lead.travelStartDate?.toISOString() ||
          null,
        applicantCount: vd?.applicantCount || linkedApp?.applicantCount || lead.passengerCount || 1,
        specialNotes: vd?.specialCircumstances || lead.description || '',
        visaStatus: mapDbVisaStatusToLifecycle(linkedApp?.status, lead.stage),
        leadStage: lead.stage,
        createdAt: lead.createdAt.toISOString(),
      });
    }

    for (const app of standaloneApps) {
      const phone = `${app.customer?.phoneCountryCode || '+91'} ${app.customer?.phoneNumber || ''}`.trim();
      rows.push({
        id: app.id,
        leadId: null,
        visaApplicationId: app.id,
        referenceId: app.applicationReference,
        customerId: app.customerId,
        customerName: app.customer?.fullName || 'Traveler',
        customerPhone: phone || 'N/A',
        customerEmail: app.customer?.email || '',
        destinationCountry: app.destinationCountry,
        visaCategory: String(app.visaCategory || 'TOURIST'),
        visaType: app.visaType || 'Tourist Visa',
        travelDate: app.travelPlannedDate?.toISOString() || null,
        applicantCount: app.applicantCount || 1,
        specialNotes: app.internalNotes || '',
        visaStatus: mapDbVisaStatusToLifecycle(app.status, null),
        leadStage: 'NEW',
        createdAt: app.createdAt.toISOString(),
      });
    }

    return { success: true, items: rows };
  } catch (err: any) {
    console.error('[getVisaApplicationsWorkspaceAction Error]:', err);
    return { success: false, items: [], error: err?.message || 'Failed to load visa applications.' };
  }
}

/**
 * Updates Visa Application lifecycle status in PostgreSQL (VisaApplication + Lead.stage + VisaStatusHistory + LeadActivity).
 */
export async function updateVisaEnquiryStatusAction(input: {
  leadId?: string | null;
  visaApplicationId?: string | null;
  newStatus: VisaWorkspaceLifecycleStatus;
}) {
  try {
    const actor = await getSessionUser();
    if (!actor) return { success: false, error: 'Unauthorized' };
    const canManage =
      actor.role === 'SUPER_ADMIN' ||
      hasPermission(actor.permissions, 'visa.manage') ||
      hasPermission(actor.permissions, 'leads.edit');
    if (!canManage) {
      return { success: false, error: 'Forbidden: Missing visa.manage or leads.edit permission.' };
    }

    const { newStatus } = input;
    const mapped = mapLifecycleToDbStatuses(newStatus);

    const result = await prisma.$transaction(async (tx) => {
      let existingApp = input.visaApplicationId
        ? await tx.visaApplication.findUnique({ where: { id: input.visaApplicationId } })
        : null;

      const lead = input.leadId
        ? await tx.lead.findUnique({
            where: { id: input.leadId },
            include: { visaDetail: true, visaApplications: { take: 1, orderBy: { createdAt: 'desc' } } },
          })
        : null;

      if (!existingApp && lead?.visaApplications?.[0]) {
        existingApp = lead.visaApplications[0];
      }

      if (!existingApp && !lead) {
        throw new Error('Visa enquiry or application record not found.');
      }

      const currentStatus = mapDbVisaStatusToLifecycle(existingApp?.status, lead?.stage);
      const allowed = VALID_VISA_TRANSITIONS[currentStatus] || [];
      if (!allowed.includes(newStatus)) {
        throw new Error(
          `Invalid status transition from "${currentStatus}" to "${newStatus}". Please move through In Progress / Submitted first.`
        );
      }

      const now = new Date();
      const previousDbStatus = existingApp?.status ?? null;
      if (!existingApp && lead) {
        const ref = `VH-VIS-${lead.referenceId.replace(/^VIS-/i, '')}`;
        existingApp = await tx.visaApplication.create({
          data: {
            applicationReference: ref,
            leadId: lead.id,
            customerId: lead.customerId,
            assignedUserId: lead.assignedUserId || actor.id,
            destinationCountry: lead.visaDetail?.destinationCountry || lead.destination || 'International',
            visaType: lead.visaDetail?.visaType || 'Tourist Visa',
            visaCategory: lead.visaDetail?.visaCategory || 'TOURIST',
            applicantCount: lead.visaDetail?.applicantCount || lead.passengerCount || 1,
            travelPlannedDate: lead.visaDetail?.plannedTravelDate || lead.travelStartDate || null,
            stayDurationDays: lead.visaDetail?.stayDurationDays || null,
            status: mapped.appStatus,
            submissionDate: newStatus === 'SUBMITTED' ? now : null,
            decisionDate: newStatus === 'APPROVED' || newStatus === 'REJECTED' ? now : null,
          },
        });
      } else if (existingApp) {
        existingApp = await tx.visaApplication.update({
          where: { id: existingApp.id },
          data: {
            status: mapped.appStatus,
            ...(newStatus === 'SUBMITTED' && !existingApp.submissionDate ? { submissionDate: now } : {}),
            ...(newStatus === 'APPROVED' || newStatus === 'REJECTED' ? { decisionDate: now } : {}),
          },
        });
      }

      if (existingApp) {
        await tx.visaStatusHistory.create({
          data: {
            visaApplicationId: existingApp.id,
            fromStatus: previousDbStatus,
            toStatus: mapped.appStatus,
            changedByUserId: actor.id,
            notes: `Status updated from ${currentStatus} to ${newStatus} by ${actor.fullName}.`,
          },
        });
      }

      if (lead) {
        await tx.lead.update({
          where: { id: lead.id },
          data: { stage: mapped.leadStage },
        });
        await tx.leadActivity.create({
          data: {
            leadId: lead.id,
            userId: actor.id,
            activityType: 'STAGE_CHANGE',
            summary: `Visa Status updated to ${newStatus}`,
            details: `${actor.fullName} changed Visa status from ${currentStatus} to ${newStatus} (Lead stage synced to ${mapped.leadStage}).`,
          },
        });
      }

      return { visaApplicationId: existingApp?.id || null, status: newStatus };
    });

    return { success: true, ...result };
  } catch (err: any) {
    console.error('[updateVisaEnquiryStatusAction Error]:', err);
    return { success: false, error: err?.message || 'Failed to update visa status.' };
  }
}
