'use server';

import fs from 'fs';
import path from 'path';
import { crmRepo } from '@/lib/crm/store';
import {
  VisaApplicationRecord,
  VisaApplicationStatusCode,
  VisaDocumentRecord,
} from '@/lib/crm/types';
import { VISA_EMAIL_TEMPLATES, renderVisaEmail } from '@/lib/visa/templates';
import { sendCustomerEmail } from '@/lib/integrations/email-service';
import { prisma } from '@/lib/prisma';
import { getSessionUser, hasPermission, requirePermission } from '@/lib/auth/rbac';

// Secure Document Vault Root
const isServerless = Boolean(
  process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME || process.env.LAMBDA_TASK_ROOT
);
const VAULT_ROOT = isServerless ? path.join('/tmp', 'varni_vault') : path.join(process.cwd(), 'data', 'vault');

export async function getVisaDashboardAction(filters?: {
  status?: VisaApplicationStatusCode;
  search?: string;
  country?: string;
  assignedUserId?: string;
}) {
  try {
    await requirePermission('visa.view');
    const applications = crmRepo.getVisaApplications(filters);
    const stats = crmRepo.getVisaDashboardStats();

    return {
      success: true,
      applications,
      stats,
    };
  } catch (err: any) {
    console.error('getVisaDashboardAction error:', err);
    return {
      success: false,
      error: err.message || 'Failed to fetch visa applications',
      applications: [],
      stats: {
        total: 0,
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
    const application = crmRepo.getVisaApplicationById(id);
    if (!application) {
      return { success: false, error: 'Visa application not found' };
    }

    const statusHistory = crmRepo.getVisaStatusHistory(id);
    const documents = crmRepo.getVisaDocuments(id);
    const communicationLogs = crmRepo.getVisaCommunicationLogs(id);

    return {
      success: true,
      application,
      statusHistory,
      documents,
      communicationLogs,
    };
  } catch (err: any) {
    console.error('getVisaApplicationDetailsAction error:', err);
    return { success: false, error: err.message || 'Failed to fetch visa dossier' };
  }
}

export async function createVisaApplicationAction(
  payload: Partial<VisaApplicationRecord>,
  _actorId?: string
) {
  try {
    const actor = await requirePermission('visa.manage');
    if (!payload.customerName || !payload.destinationCountry || !payload.visaType) {
      return { success: false, error: 'Customer name, destination country, and visa type are required.' };
    }

    // Auto-create or link customer if email/phone provided
    let customerId = payload.customerId;
    if (!customerId && (payload.customerEmail || payload.customerPhone)) {
      const existing = crmRepo.findCustomerByPhoneOrEmail(
        payload.customerPhone || '',
        payload.customerEmail || ''
      );

      if (existing) {
        customerId = existing.id;
      } else {
        const createdCustomer = crmRepo.createCustomer({
          fullName: payload.customerName,
          phoneNumber: payload.customerPhone || '9999999999',
          email: payload.customerEmail || '',
        });
        customerId = createdCustomer.id;
      }
    }

    const application = crmRepo.createVisaApplication(
      {
        ...payload,
        customerId: customerId || 'cust-direct',
      },
      actor.id
    );

    return {
      success: true,
      application,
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
    const updated = crmRepo.updateVisaApplicationStatus(id, newStatus, actor.id, notes, officialRef);
    if (!updated) {
      return { success: false, error: 'Visa application not found' };
    }

    return {
      success: true,
      application: updated,
    };
  } catch (err: any) {
    console.error('updateVisaStatusAction error:', err);
    return { success: false, error: err.message || 'Failed to update status' };
  }
}

export async function uploadVisaDocumentAction(payload: {
  visaApplicationId: string;
  documentType: 'PASSPORT_FRONT' | 'PASSPORT_BACK' | 'PHOTO' | 'FINANCIAL_PROOF' | 'EMPLOYMENT_PROOF' | 'APPROVED_VISA' | 'OTHER';
  fileName: string;
  fileSize?: number;
  mimeType?: string;
  fileDataUrl?: string;
  actorId?: string;
}) {
  try {
    const actor = await requirePermission('visa.manage');
    const app = crmRepo.getVisaApplicationById(payload.visaApplicationId);
    if (!app) {
      return { success: false, error: 'Visa application not found' };
    }

    if (!payload.fileName || !payload.fileDataUrl) {
      return { success: false, error: 'File name and file content are required' };
    }

    // Compute accurate MIME type and file size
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

    // Save physical file copy into secure vault directory on server
    let savedFilePath: string | undefined = undefined;
    try {
      const appVaultDir = path.join(VAULT_ROOT, payload.visaApplicationId);
      if (!fs.existsSync(appVaultDir)) {
        fs.mkdirSync(appVaultDir, { recursive: true });
      }
      const safeName = `${Date.now()}_${payload.fileName.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
      savedFilePath = path.join(appVaultDir, safeName);
      fs.writeFileSync(savedFilePath, Buffer.from(base64Data, 'base64'));
    } catch (fsErr) {
      console.warn('[Vault Disk Storage Warning]:', fsErr);
    }

    // Auto-verify approved visa uploads by authorized staff
    const isApprovedVisa = payload.documentType === 'APPROVED_VISA';

    const doc = crmRepo.addVisaDocument({
      visaApplicationId: payload.visaApplicationId,
      documentType: payload.documentType,
      fileName: payload.fileName,
      fileSize: computedSize,
      mimeType,
      fileDataUrl: payload.fileDataUrl,
      filePath: savedFilePath,
      isVerified: isApprovedVisa,
      verifiedAt: isApprovedVisa ? new Date().toISOString() : null,
      uploadedByUserId: actor.id,
      uploadedByName: actor.fullName,
    });

    return {
      success: true,
      document: doc,
    };
  } catch (err: any) {
    console.error('uploadVisaDocumentAction error:', err);
    return { success: false, error: err.message || 'Failed to record document' };
  }
}

export async function verifyVisaDocumentAction(
  docId: string,
  isVerified: boolean,
  _actorId?: string
) {
  try {
    const actor = await requirePermission('visa.manage');
    const doc = crmRepo.verifyVisaDocument(docId, isVerified, actor.id);
    if (!doc) {
      return { success: false, error: 'Document not found' };
    }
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
    const app = crmRepo.getVisaApplicationById(payload.applicationId);
    if (!app) {
      return { success: false, error: 'Visa application not found' };
    }

    // Context preparation
    const context = {
      customer_name: app.customerName,
      customer_email: payload.recipientEmail,
      customer_phone: app.customerPhone,
      destination_country: app.destinationCountry,
      visa_type: app.visaType,
      application_reference: app.applicationReference,
      official_reference: app.officialReferenceNo || 'Under Consular File Allocation',
      inquiry_date: app.inquiryDate,
      document_received_date: app.documentReceivedDate || app.createdAt,
      submission_date: app.submissionDate || app.updatedAt,
      approval_date: app.decisionDate || new Date().toISOString(),
      decision_date: app.decisionDate || new Date().toISOString(),
      employee_name: actor.fullName,
      employee_email: actor.email,
      employee_phone: actor.phone || undefined,
    };

    const rendered = renderVisaEmail(payload.templateCode, context, payload.customMessage);

    // Attachments handling
    const attachments: Array<{ filename: string; content: string }> = [];
    const attachmentNames: string[] = [];

    if (payload.attachApprovedVisa) {
      // Find verified APPROVED_VISA documents for this specific application
      const docs = crmRepo.getVisaDocuments(app.id);
      const approvedDocs = docs.filter((d) => d.documentType === 'APPROVED_VISA');

      if (approvedDocs.length === 0) {
        return {
          success: false,
          error: 'No approved visa document found in vault for this dossier. Please upload one first.',
        };
      }

      // Security check: verify selected document belongs to this application
      let targetDoc: VisaDocumentRecord | undefined;
      if (payload.selectedDocumentId) {
        targetDoc = approvedDocs.find((d) => d.id === payload.selectedDocumentId);
        if (!targetDoc) {
          return {
            success: false,
            error: 'Selected document is not an authorized approved visa document for this dossier.',
          };
        }
      } else {
        // Default to latest approved visa document
        targetDoc = approvedDocs[approvedDocs.length - 1];
      }

      // Retrieve binary content securely
      let base64Data = '';
      if (targetDoc.fileDataUrl) {
        base64Data = targetDoc.fileDataUrl.includes('base64,')
          ? targetDoc.fileDataUrl.split('base64,')[1]
          : targetDoc.fileDataUrl;
      } else if (targetDoc.filePath && fs.existsSync(targetDoc.filePath)) {
        base64Data = fs.readFileSync(targetDoc.filePath).toString('base64');
      }

      if (!base64Data) {
        return {
          success: false,
          error: `Document "${targetDoc.fileName}" content is empty or unreadable in vault.`,
        };
      }

      // Validate attachment size (< 10 MB)
      const approxBytes = Math.round((base64Data.length * 3) / 4);
      if (approxBytes > 10 * 1024 * 1024) {
        return {
          success: false,
          error: `Document attachment (${Math.round(approxBytes / 1024 / 1024)} MB) exceeds maximum allowed size of 10 MB.`,
        };
      }

      attachments.push({
        filename: targetDoc.fileName || `Official_Approved_Visa_${app.destinationCountry}.pdf`,
        content: base64Data,
      });
      attachmentNames.push(targetDoc.fileName);
    }

    // Dispatch via Resend
    const sendResult = await sendCustomerEmail({
      to: payload.recipientEmail,
      toName: app.customerName,
      subject: payload.subject || rendered.subject,
      customHtml: rendered.html,
      attachments: attachments.length > 0 ? attachments : undefined,
    });

    // Record in communication log
    const log = crmRepo.addVisaCommunicationLog({
      visaApplicationId: app.id,
      applicationReference: app.applicationReference,
      templateCode: payload.templateCode,
      recipientEmail: payload.recipientEmail,
      recipientName: app.customerName,
      subject: payload.subject || rendered.subject,
      messageHtml: rendered.html,
      messageText: rendered.text,
      status: sendResult.success ? (sendResult.providerStatus === 'SIMULATED' ? 'SIMULATED' : 'SENT') : 'FAILED',
      resendMessageId: sendResult.messageId || null,
      errorMessage: sendResult.error || null,
      attachmentNames,
      sentByUserId: actor.id,
      sentByName: actor.fullName,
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
    if (!query || query.trim().length < 2) return { success: true, customers: [] };
    const q = query.toLowerCase().trim();
    const customers = crmRepo.getCustomers()
      .filter(
        (c) =>
          c.fullName.toLowerCase().includes(q) ||
          (c.email && c.email.toLowerCase().includes(q)) ||
          (c.phoneNumber && c.phoneNumber.includes(q))
      )
      .slice(0, 8);

    return { success: true, customers };
  } catch (err: any) {
    return { success: false, customers: [] };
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
