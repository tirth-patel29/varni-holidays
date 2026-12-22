/**
 * VARNI HOLIDAYS - Meta WhatsApp Cloud API Service & Fallback Click-to-Chat Adapter
 * Adheres strictly to audit rules:
 * - Real Cloud API calls track delivery states (RECORD_CREATED -> SEND_INITIATED -> PROVIDER_ACCEPTED -> DELIVERED)
 * - Click-to-chat interactions are strictly logged as 'CLICK_TO_CHAT_TRIGGERED', never falsely 'DELIVERED'.
 */

import { UpdateCategory } from '../crm/types';
import { COMPANY_CONTACT } from '../config/contact';
import { BotQuickButton, BotListSection } from '../whatsapp/types';

export interface WhatsAppSendOptions {
  phoneNumber: string; // E.164 formatted, raw digits, or BSUID (e.g. US.13491208655302741918)
  countryCode?: string;
  recipientName: string;
  category: UpdateCategory;
  messageText: string;
  templateName?: string;
  templateParams?: string[];
  buttons?: BotQuickButton[];
  list?: {
    buttonText: string;
    title?: string;
    sections: BotListSection[];
  };
}

export interface WhatsAppDispatchResult {
  success: boolean;
  messageId: string;
  deliveryStatus: 'PROVIDER_ACCEPTED' | 'CLICK_TO_CHAT_TRIGGERED' | 'FAILED';
  deliveryMethod?: 'TEMPLATE' | 'SESSION';
  templateName?: string;
  recipientPhone: string;
  clickToChatUrl?: string;
  dispatchedAt: string;
  error?: string;
}

/**
 * Normalizes phone number into international digits without leading '+' or special chars
 */
export function normalizeWhatsAppNumber(phone: string, countryCode: string = '+91'): string {
  const cleanDigits = phone.replace(/\D/g, '');
  const cleanCode = countryCode.replace(/\D/g, '');

  if (cleanDigits.startsWith(cleanCode)) {
    return cleanDigits;
  }
  return `${cleanCode}${cleanDigits}`;
}

/**
 * Generates the official Varni Holidays company WhatsApp Click-to-Chat URL
 */
export function getCompanyWhatsAppUrl(message?: string): string {
  return COMPANY_CONTACT.whatsapp.buildUrl(message);
}

/**
 * Generates an official WhatsApp Click-to-Chat URL
 */
export function buildClickToChatUrl(phone: string, countryCode: string = '+91', text: string): string {
  const normalizedPhone = normalizeWhatsAppNumber(phone, countryCode);
  const encodedText = encodeURIComponent(text);
  return `https://wa.me/${normalizedPhone}?text=${encodedText}`;
}

/**
 * Dispatches via Meta WhatsApp Cloud API if configured; otherwise generates a Click-to-Chat trigger
 */
export async function sendCustomerWhatsApp(options: WhatsAppSendOptions): Promise<WhatsAppDispatchResult> {
  const token = (
    process.env.WHATSAPP_API_TOKEN ||
    process.env.WHATSAPP_ACCESS_TOKEN ||
    process.env.META_ACCESS_TOKEN ||
    ''
  ).trim();
  const phoneNumberId = (
    process.env.WHATSAPP_PHONE_NUMBER_ID ||
    process.env.META_PHONE_NUMBER_ID ||
    ''
  ).trim();
  const graphVersion = process.env.WHATSAPP_GRAPH_API_VERSION || 'v21.0';
  const now = new Date().toISOString();
  const isBsuid = /[a-zA-Z]/.test(options.phoneNumber || '');
  const normalizedRecipient = isBsuid
    ? options.phoneNumber.trim()
    : normalizeWhatsAppNumber(options.phoneNumber, options.countryCode);

  // If Meta WhatsApp Cloud API is configured
  if (token && phoneNumberId) {
    try {
      const recipientPayload = isBsuid
        ? { recipient: normalizedRecipient }
        : { to: normalizedRecipient };

      let payload: Record<string, any>;

      if (options.list && options.list.sections && options.list.sections.length > 0) {
        payload = {
          messaging_product: 'whatsapp',
          recipient_type: 'individual',
          ...recipientPayload,
          type: 'interactive',
          interactive: {
            type: 'list',
            ...(options.list.title ? { header: { type: 'text', text: options.list.title.slice(0, 60) } } : {}),
            body: {
              text: options.messageText.slice(0, 1024),
            },
            footer: {
              text: 'Varni Holidays • Anand',
            },
            action: {
              button: (options.list.buttonText || 'Choose Option').slice(0, 20),
              sections: options.list.sections.map((sec) => ({
                title: sec.title.slice(0, 24),
                rows: sec.rows.slice(0, 10).map((r) => ({
                  id: r.id.slice(0, 200),
                  title: r.title.slice(0, 24),
                  ...(r.description ? { description: r.description.slice(0, 72) } : {}),
                })),
              })),
            },
          },
        };
      } else if (options.buttons && options.buttons.length > 0) {
        payload = {
          messaging_product: 'whatsapp',
          recipient_type: 'individual',
          ...recipientPayload,
          type: 'interactive',
          interactive: {
            type: 'button',
            body: {
              text: options.messageText.slice(0, 1024),
            },
            footer: {
              text: 'Varni Holidays • Anand',
            },
            action: {
              buttons: options.buttons.slice(0, 3).map((b) => ({
                type: 'reply',
                reply: {
                  id: b.id.slice(0, 256),
                  title: b.title.slice(0, 20),
                },
              })),
            },
          },
        };
      } else {
        payload = {
          messaging_product: 'whatsapp',
          recipient_type: 'individual',
          ...recipientPayload,
          type: 'text',
          text: {
            preview_url: false,
            body: options.messageText,
          },
        };
      }

      const endpoint = `https://graph.facebook.com/${graphVersion}/${phoneNumberId}/messages`;
      let response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });

      // If interactive dispatch fails, immediately fallback to clean text message
      if (!response.ok && payload.type === 'interactive') {
        const interactiveErr = await response.text();
        console.warn('[WhatsApp Cloud API] Interactive send rejected, falling back to text:', interactiveErr);
        response = await fetch(endpoint, {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            messaging_product: 'whatsapp',
            recipient_type: 'individual',
            ...recipientPayload,
            type: 'text',
            text: {
              preview_url: false,
              body: options.messageText,
            },
          }),
        });
      }

      if (!response.ok) {
        const errText = await response.text();
        console.error('[WhatsApp Cloud API Error]', response.status, errText);
        return {
          success: false,
          messageId: `wa_err_${Date.now()}`,
          deliveryStatus: 'FAILED',
          recipientPhone: normalizedRecipient,
          dispatchedAt: now,
          error: `Meta Cloud API error: ${response.statusText} (${errText})`,
        };
      }

      const resData = await response.json();
      const messageId = resData.messages?.[0]?.id || `wa_msg_${Date.now()}`;

      return {
        success: true,
        messageId,
        deliveryStatus: 'PROVIDER_ACCEPTED',
        recipientPhone: normalizedRecipient,
        dispatchedAt: now,
      };
    } catch (err: any) {
      console.error('[WhatsApp Cloud API Exception]', err);
      return {
        success: false,
        messageId: `wa_exc_${Date.now()}`,
        deliveryStatus: 'FAILED',
        recipientPhone: normalizedRecipient,
        dispatchedAt: now,
        error: err.message,
      };
    }
  }

  // Cloud API not configured -> Fallback to Click-to-Chat adapter
  // STRICT COMPLIANCE: Must record delivery status as CLICK_TO_CHAT_TRIGGERED
  if (isBsuid) {
    return {
      success: false,
      messageId: `wa_bsuid_${Date.now()}`,
      deliveryStatus: 'FAILED',
      recipientPhone: normalizedRecipient,
      dispatchedAt: now,
      error: 'Meta WhatsApp Cloud API credentials are required to reply to username/BSUID users (wa.me links require a phone number).',
    };
  }

  const clickToChatUrl = buildClickToChatUrl(options.phoneNumber, options.countryCode, options.messageText);
  const clickId = `wa_c2c_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;

  console.log(`[WhatsApp Click-to-Chat Generated] Recipient: ${normalizedRecipient} | URL: ${clickToChatUrl}`);

  return {
    success: true,
    messageId: clickId,
    deliveryStatus: 'CLICK_TO_CHAT_TRIGGERED',
    recipientPhone: normalizedRecipient,
    clickToChatUrl,
    dispatchedAt: now,
  };
}

export interface WhatsAppDocumentOptions {
  phoneNumber: string;
  countryCode?: string;
  recipientName: string;
  fileBuffer: Buffer;
  filename: string;
  mimeType?: string;
  caption?: string;
  hasActive24hWindow?: boolean;
  templateFallback?: {
    name: string;
    languageCode?: string;
    bodyParams: string[];
  };
}

/**
 * Uploads a PDF buffer to Meta WhatsApp Cloud API /media endpoint and sends it as a document attachment.
 * Never silently falls back to a link when Meta Cloud API credentials are missing or upload fails.
 */
export async function sendCustomerWhatsAppDocument(
  options: WhatsAppDocumentOptions
): Promise<WhatsAppDispatchResult> {
  const token = (
    process.env.WHATSAPP_API_TOKEN ||
    process.env.WHATSAPP_ACCESS_TOKEN ||
    process.env.META_ACCESS_TOKEN ||
    ''
  ).trim();
  const phoneNumberId = (
    process.env.WHATSAPP_PHONE_NUMBER_ID ||
    process.env.META_PHONE_NUMBER_ID ||
    ''
  ).trim();
  const graphVersion = process.env.WHATSAPP_GRAPH_API_VERSION || 'v21.0';
  const now = new Date().toISOString();

  const isBsuid = /[a-zA-Z]/.test(options.phoneNumber || '');
  const normalizedRecipient = isBsuid
    ? options.phoneNumber.trim()
    : normalizeWhatsAppNumber(options.phoneNumber, options.countryCode);

  if (!normalizedRecipient || (!isBsuid && normalizedRecipient.length < 8)) {
    return {
      success: false,
      messageId: `wa_doc_inv_${Date.now()}`,
      deliveryStatus: 'FAILED',
      recipientPhone: normalizedRecipient,
      dispatchedAt: now,
      error: 'Valid customer WhatsApp phone number is required.',
    };
  }

  if (!token || !phoneNumberId) {
    return {
      success: false,
      messageId: `wa_doc_nocfg_${Date.now()}`,
      deliveryStatus: 'FAILED',
      recipientPhone: normalizedRecipient,
      dispatchedAt: now,
      error:
        'Meta WhatsApp Cloud API credentials (WHATSAPP_API_TOKEN and WHATSAPP_PHONE_NUMBER_ID) are not configured. Cannot send PDF document attachment.',
    };
  }

  try {
    // Step 1: Upload PDF to Meta Media Endpoint
    const mimeType = options.mimeType || 'application/pdf';
    const formData = new FormData();
    formData.append('messaging_product', 'whatsapp');
    formData.append('type', mimeType);
    formData.append(
      'file',
      new Blob([new Uint8Array(options.fileBuffer)], { type: mimeType }),
      options.filename
    );

    const mediaEndpoint = `https://graph.facebook.com/${graphVersion}/${phoneNumberId}/media`;
    const mediaRes = await fetch(mediaEndpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
      },
      body: formData,
      signal: AbortSignal.timeout(15000),
    });

    const mediaData = await mediaRes.json().catch(() => ({}));
    if (!mediaRes.ok || !mediaData?.id) {
      const apiErr = mediaData?.error?.message || `Media upload failed (HTTP ${mediaRes.status})`;
      return {
        success: false,
        messageId: `wa_media_err_${Date.now()}`,
        deliveryStatus: 'FAILED',
        recipientPhone: normalizedRecipient,
        dispatchedAt: now,
        error: `WhatsApp PDF upload failed: ${apiErr}`,
      };
    }

    // Step 2: Send via session document if inside 24h window, or via approved DOCUMENT-header template for new/outside-24h numbers
    const recipientPayload = isBsuid
      ? { recipient: normalizedRecipient }
      : { to: normalizedRecipient };

    const msgEndpoint = `https://graph.facebook.com/${graphVersion}/${phoneNumberId}/messages`;
    let msgPayload: Record<string, any>;
    let deliveryMethod: 'TEMPLATE' | 'SESSION' = 'SESSION';
    let usedTemplateName: string | undefined;

    if (options.hasActive24hWindow === true) {
      deliveryMethod = 'SESSION';
      msgPayload = {
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        ...recipientPayload,
        type: 'document',
        document: {
          id: mediaData.id,
          filename: options.filename,
          ...(options.caption ? { caption: options.caption.slice(0, 1024) } : {}),
        },
      };
    } else {
      deliveryMethod = 'TEMPLATE';
      const tplName = (
        options.templateFallback?.name ||
        process.env.WHATSAPP_QUOTATION_TEMPLATE_NAME ||
        'varni_quotation_pdf'
      ).trim();
      usedTemplateName = tplName;
      const tplLang = options.templateFallback?.languageCode || 'en';
      const wabaId = (process.env.WHATSAPP_BUSINESS_ACCOUNT_ID || '').trim();

      let tplStatus = 'UNKNOWN';
      if (wabaId) {
        try {
          const tplCheckRes = await fetch(
            `https://graph.facebook.com/${graphVersion}/${wabaId}/message_templates?name=${encodeURIComponent(tplName)}&fields=name,status,language`,
            {
              headers: { Authorization: `Bearer ${token}` },
              signal: AbortSignal.timeout(10000),
            }
          );
          const tplCheckJson = await tplCheckRes.json().catch(() => ({}));
          const matched = (tplCheckJson?.data || []).find((t: any) => t.name === tplName);
          tplStatus = matched?.status || 'NOT_FOUND';
        } catch {
          tplStatus = 'UNKNOWN';
        }
      }

      if (tplStatus !== 'APPROVED' && wabaId) {
        return {
          success: false,
          messageId: `wa_tpl_${Date.now()}`,
          deliveryStatus: 'FAILED',
          deliveryMethod: 'TEMPLATE',
          templateName: tplName,
          recipientPhone: normalizedRecipient,
          dispatchedAt: now,
          error: `Cannot deliver to +${normalizedRecipient}: this number has not messaged our WhatsApp (+91 63572 00505) in the last 24 hours, and Meta template "${tplName}" is currently ${tplStatus}. Please wait for Meta approval or use Email / copy phone number.`,
        };
      }

      msgPayload = {
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        ...recipientPayload,
        type: 'template',
        template: {
          name: tplName,
          language: { code: tplLang },
          components: [
            {
              type: 'header',
              parameters: [
                {
                  type: 'document',
                  document: {
                    id: mediaData.id,
                    filename: options.filename,
                  },
                },
              ],
            },
            {
              type: 'body',
              parameters: (options.templateFallback?.bodyParams || []).map((val) => ({
                type: 'text',
                text: String(val || '-').slice(0, 1024),
              })),
            },
          ],
        },
      };
    }

    const msgRes = await fetch(msgEndpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(msgPayload),
      signal: AbortSignal.timeout(15000),
    });

    const msgData = await msgRes.json().catch(() => ({}));
    if (!msgRes.ok || !msgData?.messages?.[0]?.id) {
      const code = msgData?.error?.code;
      const apiErr =
        msgRes.status === 429 || code === 130429 || code === 80007
          ? 'Meta WhatsApp API rate limit reached. Please retry in a few moments.'
          : msgData?.error?.message || `Document send failed (HTTP ${msgRes.status})`;
      return {
        success: false,
        messageId: `wa_doc_err_${Date.now()}`,
        deliveryStatus: 'FAILED',
        deliveryMethod,
        templateName: usedTemplateName,
        recipientPhone: normalizedRecipient,
        dispatchedAt: now,
        error: `WhatsApp document dispatch failed: ${apiErr}`,
      };
    }

    return {
      success: true,
      messageId: msgData.messages[0].id,
      deliveryStatus: 'PROVIDER_ACCEPTED',
      deliveryMethod,
      templateName: usedTemplateName,
      recipientPhone: normalizedRecipient,
      dispatchedAt: now,
    };
  } catch (err: any) {
    return {
      success: false,
      messageId: `wa_doc_exc_${Date.now()}`,
      deliveryStatus: 'FAILED',
      recipientPhone: normalizedRecipient,
      dispatchedAt: now,
      error: err?.message || 'Unexpected error while sending WhatsApp PDF document.',
    };
  }
}

