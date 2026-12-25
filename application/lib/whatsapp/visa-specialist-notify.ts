import { prisma } from '@/lib/prisma';
import { sendCustomerWhatsApp } from '@/lib/integrations/whatsapp-service';

export interface VisaSpecialistNotifyInput {
  leadId: string;
  referenceId: string;
  customerName: string;
  customerPhone?: string | null;
  customerEmail?: string | null;
  destinationCountry?: string | null;
  visaType?: string | null;
  travelDate?: string | null;
  travellersText?: string | null;
  requirements?: string | null;
  source?: string | null;
}

export interface VisaSpecialistNotifyResult {
  attempted: boolean;
  sent: boolean;
  skippedReason?: string;
  templateUsed?: string | null;
  messageId?: string | null;
  recipientEmail?: string;
}

let cachedTemplateCheck: {
  templateName: string;
  approved: boolean;
  language: string;
  checkedAt: number;
} | null = null;

function normalizePhoneDigits(raw: string): string {
  const digits = String(raw || '').replace(/[^\d]/g, '');
  if (digits.length === 10) return `91${digits}`;
  return digits;
}

function buildVisaAlertMessage(input: VisaSpecialistNotifyInput): string {
  const lines: string[] = [
    'Hello Jay Sir,',
    '',
    'A new Visa enquiry has been received.',
    '',
    `Enquiry Reference: ${input.referenceId}`,
    `Customer Name: ${input.customerName}`,
  ];

  if (input.customerPhone && input.customerPhone.trim()) {
    lines.push(`Contact Number: ${input.customerPhone.trim()}`);
  }
  if (input.customerEmail && input.customerEmail.trim()) {
    lines.push(`Email: ${input.customerEmail.trim()}`);
  }
  if (input.destinationCountry && input.destinationCountry.trim()) {
    lines.push(`Visa Destination/Country: ${input.destinationCountry.trim()}`);
  }
  if (input.visaType && input.visaType.trim()) {
    lines.push(`Visa Type: ${input.visaType.trim()}`);
  }
  if (input.travelDate && input.travelDate.trim()) {
    lines.push(`Travel Date: ${input.travelDate.trim()}`);
  }
  if (input.travellersText && input.travellersText.trim()) {
    lines.push(`Travellers: ${input.travellersText.trim()}`);
  }
  if (input.requirements && input.requirements.trim()) {
    lines.push(`Requirements: ${input.requirements.trim()}`);
  }

  lines.push('');
  lines.push('Please review and follow up on this enquiry through the Varni Holidays admin portal.');

  return lines.join('\n');
}

async function checkApprovedVisaTemplate(): Promise<{
  configuredName: string | null;
  approved: boolean;
  language: string;
}> {
  const configuredName = (process.env.WHATSAPP_VISA_NOTIFICATION_TEMPLATE_NAME || '').trim();
  if (!configuredName) {
    return { configuredName: null, approved: false, language: 'en' };
  }

  // Return short-lived cache (5 min)
  if (
    cachedTemplateCheck &&
    cachedTemplateCheck.templateName === configuredName &&
    Date.now() - cachedTemplateCheck.checkedAt < 5 * 60 * 1000
  ) {
    return {
      configuredName,
      approved: cachedTemplateCheck.approved,
      language: cachedTemplateCheck.language,
    };
  }

  const token = (process.env.WHATSAPP_API_TOKEN || process.env.WHATSAPP_ACCESS_TOKEN || '').trim();
  const wabaId = (process.env.WHATSAPP_BUSINESS_ACCOUNT_ID || '').trim();
  const graphVersion = process.env.WHATSAPP_GRAPH_API_VERSION || 'v21.0';

  if (!token || !wabaId) {
    return { configuredName, approved: false, language: 'en' };
  }

  try {
    const res = await fetch(
      `https://graph.facebook.com/${graphVersion}/${wabaId}/message_templates?name=${encodeURIComponent(configuredName)}&fields=name,status,language`,
      {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      }
    );
    const data = await res.json();
    const match = Array.isArray(data?.data)
      ? data.data.find((t: any) => t?.name === configuredName && String(t?.status).toUpperCase() === 'APPROVED')
      : null;

    const approved = Boolean(match);
    const language = match?.language || 'en';
    cachedTemplateCheck = {
      templateName: configuredName,
      approved,
      language,
      checkedAt: Date.now(),
    };
    return { configuredName, approved, language };
  } catch {
    return { configuredName, approved: false, language: 'en' };
  }
}

async function hasActive24hWindow(normalizedPhone: string): Promise<boolean> {
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const last10 = normalizedPhone.slice(-10);
  try {
    const recentInbound = await prisma.whatsAppMessage.findFirst({
      where: {
        direction: 'INBOUND',
        timestamp: { gte: since },
        conversation: {
          customerPhone: { endsWith: last10 },
        },
      },
      select: { id: true },
    });
    return Boolean(recentInbound);
  } catch {
    return false;
  }
}

/**
 * Notifies the internal Visa Specialist (Jay Patel, verified from User table)
 * when a NEW Visa enquiry is created.
 *
 * Guarantees:
 * - Only runs for new Visa enquiries (caller must only invoke for VISA).
 * - Deduplicates per leadId so retries never double-send.
 * - Never sends unsupported free-form WhatsApp messages outside 24h window when no approved Meta template exists.
 * - Never throws or fails the underlying enquiry transaction.
 */
export async function notifyVisaSpecialistOnNewEnquiry(
  input: VisaSpecialistNotifyInput
): Promise<VisaSpecialistNotifyResult> {
  const targetEmail = (process.env.VISA_SPECIALIST_EMAIL || 'pjolly1107@gmail.com').trim().toLowerCase();

  try {
    if (!input.leadId || !input.referenceId) {
      return { attempted: false, sent: false, skippedReason: 'MISSING_LEAD_IDENTIFIER' };
    }

    // 1. Deduplication check: never send twice for the same enquiry
    const existingLog = await prisma.leadActivity.findFirst({
      where: {
        leadId: input.leadId,
        activityType: 'INTERNAL_NOTE',
        OR: [
          { details: { contains: `[VISA_WA_NOTIFY:${input.leadId}]` } },
          { details: { contains: `[VISA_WA_SKIP:${input.leadId}]` } },
        ],
      },
      select: { id: true },
    });

    if (existingLog) {
      return { attempted: false, sent: false, skippedReason: 'ALREADY_PROCESSED' };
    }

    // 2. Resolve verified Jay Patel employee account from authorized User records
    const specialist = await prisma.user.findFirst({
      where: {
        email: { equals: targetEmail, mode: 'insensitive' },
        status: 'ACTIVE',
        isDeleted: false,
      },
      select: { id: true, fullName: true, email: true, phone: true },
    });

    if (!specialist || !specialist.phone) {
      await prisma.auditLog
        .create({
          data: {
            userId: specialist?.id || null,
            action: 'VISA_SPECIALIST_WHATSAPP_SKIPPED',
            entityType: 'LEAD',
            entityId: input.leadId,
            afterDataJson: {
              referenceId: input.referenceId,
              reason: `Verified active employee or phone not found for ${targetEmail}.`,
            },
          },
        })
        .catch(() => {});
      return {
        attempted: false,
        sent: false,
        skippedReason: 'SPECIALIST_PHONE_NOT_VERIFIED',
        recipientEmail: targetEmail,
      };
    }

    const normalizedRecipient = normalizePhoneDigits(specialist.phone);
    if (normalizedRecipient.length < 10) {
      return {
        attempted: false,
        sent: false,
        skippedReason: 'INVALID_SPECIALIST_PHONE',
        recipientEmail: specialist.email,
      };
    }

    // 3. Verify Meta template approval OR active 24h customer-service window
    const templateStatus = await checkApprovedVisaTemplate();
    const within24h = templateStatus.approved ? false : await hasActive24hWindow(normalizedRecipient);

    if (!templateStatus.approved && !within24h) {
      const reasonText = templateStatus.configuredName
        ? `Meta template "${templateStatus.configuredName}" is not APPROVED and recipient has no active 24h WhatsApp session.`
        : 'No approved Meta Utility template is configured for Visa enquiry alerts (only varni_quotation_pdf and hello_world are approved on WABA), and recipient has no active 24h WhatsApp session.';

      await prisma.leadActivity
        .create({
          data: {
            leadId: input.leadId,
            userId: specialist.id,
            activityType: 'INTERNAL_NOTE',
            summary: 'Visa Specialist WhatsApp Alert Skipped',
            details: `[VISA_WA_SKIP:${input.leadId}] WhatsApp alert to ${specialist.fullName} not sent: ${reasonText}`,
          },
        })
        .catch(() => {});

      await prisma.auditLog
        .create({
          data: {
            userId: specialist.id,
            action: 'VISA_SPECIALIST_WHATSAPP_SKIPPED',
            entityType: 'LEAD',
            entityId: input.leadId,
            afterDataJson: {
              referenceId: input.referenceId,
              reason: reasonText,
              configuredTemplate: templateStatus.configuredName,
            },
          },
        })
        .catch(() => {});

      return {
        attempted: false,
        sent: false,
        skippedReason: 'NO_APPROVED_VISA_TEMPLATE',
        recipientEmail: specialist.email,
      };
    }

    const messageText = buildVisaAlertMessage(input);

    const dispatchRes = await sendCustomerWhatsApp({
      phoneNumber: normalizedRecipient,
      recipientName: specialist.fullName,
      category: 'VISA_DOCS_REQUIRED',
      messageText,
      templateName: templateStatus.approved && templateStatus.configuredName ? templateStatus.configuredName : undefined,
      templateParams:
        templateStatus.approved && templateStatus.configuredName
          ? [
              input.referenceId,
              input.customerName || 'Traveler',
              input.customerPhone || 'Not provided',
              input.destinationCountry || 'International',
              input.visaType || 'Tourist / Visitor',
              input.travelDate || 'Flexible',
            ]
          : undefined,
    });

    await prisma.leadActivity
      .create({
        data: {
          leadId: input.leadId,
          userId: specialist.id,
          activityType: 'INTERNAL_NOTE',
          summary: dispatchRes.success
            ? 'Visa Specialist Notified via WhatsApp'
            : 'Visa Specialist WhatsApp Alert Failed',
          details: dispatchRes.success
            ? `[VISA_WA_NOTIFY:${input.leadId}] Visa specialist (${specialist.fullName}) notified via WhatsApp (${dispatchRes.deliveryStatus}).`
            : `[VISA_WA_SKIP:${input.leadId}] Visa specialist WhatsApp dispatch failed (${dispatchRes.error || dispatchRes.deliveryStatus}).`,
        },
      })
      .catch(() => {});

    return {
      attempted: true,
      sent: dispatchRes.success,
      skippedReason: dispatchRes.success ? undefined : dispatchRes.error || dispatchRes.deliveryStatus,
      templateUsed: templateStatus.approved ? templateStatus.configuredName : null,
      messageId: dispatchRes.messageId || null,
      recipientEmail: specialist.email,
    };
  } catch (err: any) {
    console.error('[notifyVisaSpecialistOnNewEnquiry error]:', err?.message || err);
    return {
      attempted: false,
      sent: false,
      skippedReason: err?.message || 'INTERNAL_ERROR',
    };
  }
}
