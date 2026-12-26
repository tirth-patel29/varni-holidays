import { sendCustomerWhatsApp } from '@/lib/integrations/whatsapp-service';

export interface OwnerEnquiryAlertInput {
  referenceId: string;
  serviceType: string;
  customerName: string;
  customerPhone: string;
  customerEmail?: string | null;
  summary: string;
}

/**
 * Sends a WhatsApp notification to the owner/admin monitor number (default: +91 9313566463)
 * whenever a new enquiry is created. Never throws or fails the underlying enquiry.
 */
export async function notifyOwnerOnNewEnquiry(input: OwnerEnquiryAlertInput): Promise<void> {
  const targetPhone = (process.env.OWNER_WHATSAPP_ALERT_PHONE || '919313566463').trim();
  if (!targetPhone) return;

  try {
    const lines = [
      `*New ${input.serviceType} Enquiry*`,
      `Ref: ${input.referenceId}`,
      `Customer: ${input.customerName}`,
      `Phone: ${input.customerPhone}`,
    ];
    if (input.customerEmail) {
      lines.push(`Email: ${input.customerEmail}`);
    }
    if (input.summary) {
      lines.push(`Details: ${input.summary}`);
    }

    const res = await sendCustomerWhatsApp({
      phoneNumber: targetPhone,
      recipientName: 'Tirth Patel',
      category: 'WELCOME',
      messageText: lines.join('\n'),
    });

    if (!res.success) {
      console.warn(
        `[Owner WhatsApp Alert] ${input.referenceId} -> ${targetPhone} not delivered (${res.deliveryStatus}): ${res.error || 'unknown'}`
      );
    }
  } catch (err: any) {
    console.warn('[Owner WhatsApp Alert] error:', err?.message || err);
  }
}
