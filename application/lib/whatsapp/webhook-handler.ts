import crypto from 'crypto';
import { prisma } from '@/lib/prisma';
import { googleSheetsSync } from '@/lib/integrations/google-sheets';
import { createLeadWithUniqueReference } from '@/lib/crm/reference-generator';
import { sendCustomerWhatsApp } from '@/lib/integrations/whatsapp-service';
import { processIncomingWhatsAppMessage } from './bot-engine';
import { buildWhatsAppPartialSummary, syncWhatsAppPartialProgressToDb } from './crm-db-sync';
import { waSessionStore } from './session-store';
import type {
  BotProcessingResult,
  MetaWebhookCall,
  MetaWebhookChangeValue,
  MetaWebhookContact,
  MetaWebhookMessage,
  MetaWebhookPayload,
  MetaWebhookStatus,
} from './types';

export interface ParsedWhatsAppPhone {
  countryCode: string;
  localNumber: string;
  normalizedPhone: string;
  rawDigits: string;
  searchTail: string;
}

export interface WebhookProcessingSummary {
  status: 'ok' | 'ignored';
  eventsProcessed: number;
  messagesProcessed: number;
  statusesProcessed: number;
  echoesProcessed: number;
  callsProcessed: number;
  systemEventsProcessed: number;
  duplicatesSkipped: number;
  errors: Array<{ id?: string; reason: string }>;
}

/**
 * Resolves webhook verify token supporting both WHATSAPP_VERIFY_TOKEN and META_WEBHOOK_VERIFY_TOKEN
 */
export function getWebhookVerifyToken(): string | undefined {
  const token =
    process.env.WHATSAPP_VERIFY_TOKEN ||
    process.env.META_WEBHOOK_VERIFY_TOKEN;
  return token ? token.trim() : undefined;
}

/**
 * Resolves app secret supporting both WHATSAPP_APP_SECRET and META_APP_SECRET
 */
export function getWebhookAppSecret(): string | undefined {
  const secret = process.env.WHATSAPP_APP_SECRET || process.env.META_APP_SECRET;
  return secret ? secret.trim() : undefined;
}

/**
 * Constant-time HMAC SHA-256 verification for Meta X-Hub-Signature-256 header.
 * Strictly fails closed if appSecret is not configured.
 */
export function verifyMetaWebhookSignature(
  rawBody: string,
  signatureHeader: string | null,
  appSecret: string | undefined
): { valid: boolean; reason?: string } {
  if (!appSecret) {
    return { valid: false, reason: 'Webhook app secret is not configured' };
  }

  if (!signatureHeader) {
    return { valid: false, reason: 'Missing x-hub-signature-256 header' };
  }

  if (!signatureHeader.startsWith('sha256=')) {
    return { valid: false, reason: 'Malformed x-hub-signature-256 header' };
  }

  const expectedSignature = `sha256=${crypto
    .createHmac('sha256', appSecret)
    .update(rawBody, 'utf8')
    .digest('hex')}`;

  const sigBuf = Buffer.from(signatureHeader, 'utf8');
  const expectedBuf = Buffer.from(expectedSignature, 'utf8');

  if (sigBuf.length !== expectedBuf.length) {
    return { valid: false, reason: 'Invalid webhook signature' };
  }

  const isMatch = crypto.timingSafeEqual(sigBuf, expectedBuf);
  return isMatch ? { valid: true } : { valid: false, reason: 'Invalid webhook signature' };
}

/**
 * Parses an international WhatsApp phone number (without forcing +91 on foreign numbers)
 */
export function parseWhatsAppPhoneIdentity(rawPhone?: string | null): ParsedWhatsAppPhone | null {
  if (!rawPhone) return null;
  const trimmed = String(rawPhone).trim();
  // BSUIDs start with region code + dot (e.g. "US.13491208655302741918") or contain letters
  if (!trimmed || /[a-zA-Z]/.test(trimmed)) {
    return null;
  }

  const digits = trimmed.replace(/\D/g, '');
  if (digits.length < 7) {
    return null;
  }

  if (digits.length === 10) {
    return {
      countryCode: '+91',
      localNumber: digits,
      normalizedPhone: `+91${digits}`,
      rawDigits: digits,
      searchTail: digits,
    };
  }

  if (digits.startsWith('91') && digits.length === 12) {
    return {
      countryCode: '+91',
      localNumber: digits.slice(2),
      normalizedPhone: `+${digits}`,
      rawDigits: digits,
      searchTail: digits.slice(2),
    };
  }

  if (digits.startsWith('1') && digits.length === 11) {
    return {
      countryCode: '+1',
      localNumber: digits.slice(1),
      normalizedPhone: `+${digits}`,
      rawDigits: digits,
      searchTail: digits.slice(1),
    };
  }

  const localLen = Math.min(10, digits.length - 1);
  const codePart = digits.slice(0, digits.length - localLen);
  const localPart = digits.slice(digits.length - localLen);

  return {
    countryCode: `+${codePart}`,
    localNumber: localPart,
    normalizedPhone: `+${digits}`,
    rawDigits: digits,
    searchTail: digits.slice(-10),
  };
}

/**
 * Extracts normalized readable text and structured metadata across all Meta message types
 */
export function extractMetaMessageContent(message: MetaWebhookMessage): {
  textContent: string;
  mediaUrl: string | null;
  messageType: string;
  extraMetadata: Record<string, any>;
} {
  const type = message.type || 'text';
  const extraMetadata: Record<string, any> = {
    metaTimestamp: message.timestamp,
  };

  if (message.context) {
    extraMetadata.replyContext = message.context;
  }
  if (message.referral) {
    extraMetadata.adReferral = message.referral;
  }
  if (message.from_user_id) {
    extraMetadata.bsuid = message.from_user_id;
  }

  let textContent = '';
  let mediaUrl: string | null = null;

  switch (type) {
    case 'text':
      textContent = message.text?.body || '';
      break;

    case 'interactive': {
      const inter = message.interactive;
      if (inter?.button_reply) {
        textContent = inter.button_reply.title || `[Button: ${inter.button_reply.id}]`;
        extraMetadata.interactive = inter;
      } else if (inter?.list_reply) {
        textContent = inter.list_reply.description
          ? `${inter.list_reply.title} — ${inter.list_reply.description}`
          : inter.list_reply.title || `[List: ${inter.list_reply.id}]`;
        extraMetadata.interactive = inter;
      } else if (inter?.nfm_reply) {
        textContent = inter.nfm_reply.body || `[WhatsApp Flow Response: ${inter.nfm_reply.name || 'flow'}]`;
        extraMetadata.interactive = inter;
      } else {
        textContent = '[Interactive response]';
        extraMetadata.interactive = inter;
      }
      break;
    }

    case 'button':
      textContent = message.button?.text || message.button?.payload || '[Quick Reply Button]';
      extraMetadata.button = message.button;
      break;

    case 'image':
    case 'video':
    case 'audio':
    case 'voice':
    case 'document':
    case 'sticker': {
      const mediaObj = (message as any)[type];
      mediaUrl = mediaObj?.link || null;
      const caption = mediaObj?.caption ? `: ${mediaObj.caption}` : '';
      const fileLabel = mediaObj?.filename ? ` (${mediaObj.filename})` : '';
      textContent = `[${type.toUpperCase()}${fileLabel} received${caption}]`;
      extraMetadata.media = {
        type,
        id: mediaObj?.id,
        mimeType: mediaObj?.mime_type,
        sha256: mediaObj?.sha256,
        filename: mediaObj?.filename,
      };
      break;
    }

    case 'location': {
      const loc = message.location;
      const label = [loc?.name, loc?.address].filter(Boolean).join(', ');
      textContent = loc
        ? `📍 Location shared${label ? ` (${label})` : ''}: ${loc.latitude}, ${loc.longitude}`
        : '[Location shared]';
      extraMetadata.location = loc;
      break;
    }

    case 'contacts': {
      const names = (message.contacts || [])
        .map((c) => {
          const name = c.name?.formatted_name || c.name?.first_name || 'Contact';
          const ph = c.phones?.[0]?.phone || c.phones?.[0]?.wa_id || '';
          return ph ? `${name} (${ph})` : name;
        })
        .filter(Boolean);
      textContent = names.length > 0 ? `👤 Contact(s) shared: ${names.join(', ')}` : '[Contact card shared]';
      extraMetadata.sharedContacts = message.contacts;
      break;
    }

    case 'reaction':
      textContent = message.reaction?.emoji
        ? `Reacted with ${message.reaction.emoji}`
        : 'Removed message reaction';
      extraMetadata.reaction = message.reaction;
      break;

    case 'order': {
      const count = message.order?.product_items?.length || 0;
      textContent = `🛒 Catalog Order (${count} item${count === 1 ? '' : 's'})${
        message.order?.text ? `: ${message.order.text}` : ''
      }`;
      extraMetadata.order = message.order;
      break;
    }

    case 'system':
      textContent = message.system?.body || `[System notice: ${message.system?.type || 'update'}]`;
      extraMetadata.system = message.system;
      break;

    case 'unsupported':
      textContent = `[Unsupported message type]${
        message.errors?.[0]?.title ? `: ${message.errors[0].title}` : ''
      }`;
      extraMetadata.errors = message.errors;
      break;

    default:
      textContent = `[${type} received]`;
      break;
  }

  return {
    textContent: textContent || `[${type} message]`,
    mediaUrl,
    messageType: type,
    extraMetadata,
  };
}

/**
 * Parse Unix seconds timestamp safely
 */
function parseMetaTimestamp(ts?: string | number): Date {
  if (!ts) return new Date();
  const num = Number(ts);
  if (!Number.isFinite(num) || num <= 0) return new Date();
  // Meta sends Unix timestamps in seconds (10 digits); guard ms too
  const ms = num < 10_000_000_000 ? num * 1000 : num;
  const d = new Date(ms);
  return Number.isNaN(d.getTime()) ? new Date() : d;
}

/**
 * Checks whether a webhook event was already persisted (idempotency guard)
 */
async function isEventAlreadyRecorded(metaEventId: string): Promise<boolean> {
  const existing = await prisma.whatsAppWebhookEvent.findUnique({
    where: { metaEventId },
    select: { id: true, processed: true },
  });
  return Boolean(existing?.processed);
}

/**
 * Records a webhook event safely, swallowing duplicate unique constraint errors
 */
async function recordWebhookEvent(params: {
  metaEventId: string;
  eventType: string;
  fromPhone?: string | null;
  payload: any;
  processed: boolean;
  error?: string | null;
}) {
  try {
    await prisma.whatsAppWebhookEvent.upsert({
      where: { metaEventId: params.metaEventId },
      create: {
        metaEventId: params.metaEventId,
        eventType: params.eventType,
        fromPhone: params.fromPhone || null,
        payload: params.payload as any,
        processed: params.processed,
        processedAt: params.processed ? new Date() : null,
        error: params.error || null,
      },
      update: {
        processed: params.processed,
        processedAt: params.processed ? new Date() : null,
        error: params.error || null,
      },
    });
  } catch (err: any) {
    if (err?.code !== 'P2002') {
      console.warn('[WhatsAppWebhookEvent log notice]:', err?.message || err);
    }
  }
}

/**
 * Matches contact entry from Meta's `contacts` array using phone (wa_id) or BSUID (user_id)
 */
function findMatchingContact(
  contacts: MetaWebhookContact[] | undefined,
  fromPhone?: string,
  fromUserId?: string
): MetaWebhookContact | undefined {
  if (!contacts || contacts.length === 0) return undefined;
  return (
    contacts.find(
      (c) =>
        (fromPhone && c.wa_id === fromPhone) ||
        (fromUserId && c.user_id === fromUserId)
    ) || (contacts.length === 1 ? contacts[0] : undefined)
  );
}

/**
 * Finds an existing WhatsApp InboxConversation by phone variants, exact senderIdentity, or BSUID in metadata
 */
async function findWhatsAppConversation(
  senderIdentity: string,
  parsedPhone: ParsedWhatsAppPhone | null,
  bsuid?: string
) {
  const candidates = new Set<string>([senderIdentity]);
  if (parsedPhone) {
    candidates.add(parsedPhone.rawDigits);
    candidates.add(parsedPhone.normalizedPhone);
    candidates.add(parsedPhone.localNumber);
    candidates.add(parsedPhone.searchTail);
  }
  if (bsuid) {
    candidates.add(bsuid);
  }

  const orConditions: any[] = [
    { senderIdentity: { in: Array.from(candidates).filter(Boolean) } },
  ];
  if (parsedPhone?.searchTail) {
    orConditions.push({ senderIdentity: { endsWith: parsedPhone.searchTail } });
  }
  if (bsuid) {
    orConditions.push({
      metadata: {
        path: ['bsuid'],
        equals: bsuid,
      },
    });
  }

  return prisma.inboxConversation.findFirst({
    where: {
      channel: 'WHATSAPP',
      OR: orConditions,
    },
    orderBy: { updatedAt: 'desc' },
  });
}

/**
 * Processes an outbound delivery status update (sent / delivered / read / failed)
 */
async function processMessageStatusUpdate(
  statusObj: MetaWebhookStatus,
  summary: WebhookProcessingSummary
) {
  const wamid = statusObj.id;
  if (!wamid) return;

  const rawStatus = String(statusObj.status || '').toLowerCase();
  const statusEventId = `status:${wamid}:${rawStatus}:${statusObj.timestamp || ''}`;

  if (await isEventAlreadyRecorded(statusEventId)) {
    summary.duplicatesSkipped += 1;
    return;
  }

  const inboxStatus =
    rawStatus === 'delivered'
      ? 'DELIVERED'
      : rawStatus === 'read'
      ? 'READ'
      : rawStatus === 'failed'
      ? 'FAILED'
      : 'SENT';

  const errorDetails = statusObj.errors?.length
    ? statusObj.errors
        .map((e) => `${e.code ? `[${e.code}] ` : ''}${e.title}${e.message ? `: ${e.message}` : ''}${e.error_data?.details ? ` (${e.error_data.details})` : ''}`)
        .join('; ')
    : null;

  const eventTimestamp = parseMetaTimestamp(statusObj.timestamp);
  const customerUpdateStatus =
    rawStatus === 'delivered' || rawStatus === 'read'
      ? 'DELIVERED'
      : rawStatus === 'failed'
      ? 'FAILED'
      : 'SENT';

  await Promise.all([
    prisma.inboxMessage.updateMany({
      where: { providerMessageId: wamid },
      data: {
        status: inboxStatus as any,
      },
    }),
    prisma.whatsAppMessage.updateMany({
      where: { metaMessageId: wamid },
      data: {
        status: inboxStatus as any,
        ...(errorDetails ? { errorMessage: errorDetails } : {}),
      },
    }),
    prisma.passengerNotification.updateMany({
      where: { providerMessageId: wamid },
      data: {
        status: inboxStatus === 'READ' ? 'DELIVERED' : inboxStatus,
        ...(rawStatus === 'sent' ? { sentAt: eventTimestamp } : {}),
        ...(rawStatus === 'delivered' || rawStatus === 'read' ? { deliveredAt: eventTimestamp } : {}),
        ...(rawStatus === 'failed' ? { failedAt: eventTimestamp, failureReason: errorDetails || 'Meta delivery failure' } : {}),
      },
    }),
    prisma.customerUpdate.updateMany({
      where: { providerMessageId: wamid },
      data: {
        status: customerUpdateStatus as any,
        ...(rawStatus === 'sent' ? { sentAt: eventTimestamp } : {}),
        ...(rawStatus === 'delivered' || rawStatus === 'read' ? { deliveredAt: eventTimestamp } : {}),
        ...(rawStatus === 'failed' ? { failedAt: eventTimestamp, failureReason: errorDetails || 'Meta delivery failure' } : {}),
      },
    }),
    recordWebhookEvent({
      metaEventId: statusEventId,
      eventType: 'status',
      fromPhone: statusObj.recipient_id || statusObj.recipient_user_id || null,
      payload: statusObj,
      processed: true,
      error: errorDetails,
    }),
  ]);

  summary.statusesProcessed += 1;
  summary.eventsProcessed += 1;
}

/**
 * Processes a single inbound message (from Meta Cloud API or flat bridge JSON)
 */
async function processInboundMessage(params: {
  messageId: string;
  rawPhone?: string;
  bsuid?: string;
  contactName?: string;
  textContent: string;
  mediaUrl?: string | null;
  messageType: string;
  timestamp?: string | number;
  metadata?: Record<string, any>;
  rawPayload: any;
  summary: WebhookProcessingSummary;
}) {
  const { messageId, rawPhone, bsuid, contactName, textContent, mediaUrl, messageType, timestamp, metadata, rawPayload, summary } = params;

  const eventId = `msg:${messageId}`;

  const parsedPhone = parseWhatsAppPhoneIdentity(rawPhone);
  const senderIdentity = parsedPhone?.rawDigits || (rawPhone && rawPhone.trim()) || bsuid || '';

  if (!senderIdentity) {
    await recordWebhookEvent({
      metaEventId: eventId,
      eventType: 'message',
      payload: rawPayload,
      processed: false,
      error: 'Missing both sender phone (from/wa_id) and BSUID (from_user_id/user_id)',
    });
    summary.errors.push({ id: messageId, reason: 'Missing sender identity' });
    return;
  }

  // Parallel read batch: dual idempotency guard + existing conversation + customer
  const [alreadyRecorded, existingMsg, existingConversation, initialCustomer] = await Promise.all([
    isEventAlreadyRecorded(eventId),
    prisma.inboxMessage.findUnique({
      where: { providerMessageId: messageId },
      select: { id: true },
    }),
    findWhatsAppConversation(senderIdentity, parsedPhone, bsuid),
    parsedPhone
      ? prisma.customer.findFirst({
          where: {
            isDeleted: false,
            mergedIntoCustomerId: null,
            OR: [
              { normalizedPhone: parsedPhone.normalizedPhone },
              { normalizedPhone: { endsWith: parsedPhone.searchTail } },
              { phoneNumber: parsedPhone.localNumber },
            ],
          },
          orderBy: { createdAt: 'asc' },
        })
      : Promise.resolve(null),
  ]);

  if (alreadyRecorded || existingMsg) {
    summary.duplicatesSkipped += 1;
    return;
  }

  const displayName = (contactName || '').trim() || (parsedPhone ? `WhatsApp ${parsedPhone.localNumber}` : `WhatsApp User (${senderIdentity})`);
  const isUsernameUser = !parsedPhone && Boolean(bsuid);
  const messageDate = parseMetaTimestamp(timestamp);

  const mergedMetadata: Record<string, any> = {
    ...(typeof existingConversation?.metadata === 'object' && existingConversation?.metadata
      ? (existingConversation.metadata as any)
      : {}),
    ...(metadata || {}),
    ...(bsuid ? { bsuid } : {}),
    ...(isUsernameUser ? { isUsernameUser: true } : { isUsernameUser: false }),
  };

  // Compute conversational bot reply immediately before heavy CRM/DB writes
  const isBridgeOnly = Boolean(metadata?.bridgePayload);
  const botDisabled = process.env.WHATSAPP_BOT_AUTO_REPLY === 'false';
  const replyRecipient = parsedPhone?.normalizedPhone || rawPhone || bsuid;
  let botResult: BotProcessingResult | null = null;

  if (!isBridgeOnly && !botDisabled && replyRecipient) {
    try {
      const interactive = metadata?.interactive;
      const buttonReply = interactive?.button_reply;
      const listReply = interactive?.list_reply;
      botResult = await processIncomingWhatsAppMessage({
        fromPhone: String(replyRecipient),
        senderName: displayName,
        messageId,
        text: textContent,
        interactiveType: buttonReply ? 'button_reply' : listReply ? 'list_reply' : undefined,
        buttonId: buttonReply?.id,
        buttonTitle: buttonReply?.title,
        listId: listReply?.id,
        listTitle: listReply?.title,
        timestamp: messageDate.getTime(),
        initialSession: mergedMetadata?.botSession,
        skipSessionSave: true,
      });
    } catch (botErr: any) {
      console.error('[WhatsApp Bot Reply Error]:', botErr?.message || botErr);
    }
  }

  const updatedMeta: Record<string, any> = {
    ...mergedMetadata,
    ...(botResult ? { botSession: botResult.sessionState } : {}),
  };
  const isMidFlow = Boolean(botResult && !botResult.leadReferenceId && botResult.sessionState?.flow !== 'IDLE');
  const progressSubject =
    isMidFlow && botResult ? buildWhatsAppPartialSummary(botResult.sessionState).summaryTitle : null;

  // Dispatch reply to Meta Cloud API immediately in parallel with CRM/DB persistence
  const dispatchPromise =
    botResult?.reply?.text && replyRecipient
      ? sendCustomerWhatsApp({
          phoneNumber: String(replyRecipient),
          recipientName: displayName,
          category: 'WELCOME',
          messageText: botResult.reply.text,
          buttons: botResult.reply.buttons,
          list: botResult.reply.list,
        }).catch((err: any) => {
          console.error('[WhatsApp Bot Dispatch Error]:', err?.message || err);
          return null;
        })
      : Promise.resolve(null);

  const persistInboundPromise = (async () => {
    let customer: any = initialCustomer;
    if (parsedPhone && !customer) {
      if (botResult?.leadReferenceId) {
        customer = await prisma.customer.findFirst({
          where: {
            isDeleted: false,
            mergedIntoCustomerId: null,
            OR: [
              { normalizedPhone: parsedPhone.normalizedPhone },
              { normalizedPhone: { endsWith: parsedPhone.searchTail } },
              { phoneNumber: parsedPhone.localNumber },
            ],
          },
          orderBy: { createdAt: 'asc' },
        });
      }
      if (!customer) {
        customer = await prisma.customer.create({
          data: {
            fullName: displayName,
            phoneCountryCode: parsedPhone.countryCode,
            phoneNumber: parsedPhone.localNumber,
            normalizedPhone: parsedPhone.normalizedPhone,
            marketingConsent: true,
            preferredChannel: 'WHATSAPP',
          },
        });
      }
    }

    let conversation = existingConversation;
    if (!conversation) {
      let leadId: string | null = null;
      if (botResult?.leadReferenceId) {
        const existingLead = await prisma.lead.findUnique({
          where: { referenceId: botResult.leadReferenceId },
          select: { id: true },
        });
        leadId = existingLead?.id || null;
      } else if (customer) {
        const lead = await createLeadWithUniqueReference('WP-LEAD', () => ({
          data: {
            serviceType: 'GENERAL',
            stage: 'NEW',
            priorityLevel: 'MEDIUM',
            source: 'WHATSAPP',
            customerId: customer.id,
            title: `WhatsApp Enquiry - ${displayName}`,
            description: textContent,
          },
        }));
        leadId = lead.id;

        // Best-effort real-time Google Sheets sync for new WhatsApp lead
        try {
          googleSheetsSync
            .appendEnquiryLead({
              referenceId: lead.referenceId,
              customerName: customer.fullName,
              phoneNumber: `${customer.phoneCountryCode} ${customer.phoneNumber}`,
              email: customer.email,
              serviceCategory: 'GENERAL',
              destinationOrPackage: `WhatsApp Enquiry - ${displayName}`,
              stage: 'NEW',
              priority: 'MEDIUM',
              assignedEmployee: 'Unassigned',
              notes: textContent,
            })
            .catch((e: any) => console.warn('[WhatsApp Lead Sheets Sync Notice]:', e?.message));
        } catch {}
      }

      conversation = await prisma.inboxConversation.create({
        data: {
          channel: 'WHATSAPP',
          externalThreadId: messageId,
          senderIdentity,
          senderName: displayName,
          subject: progressSubject || `WhatsApp Enquiry - ${displayName}`,
          status: 'NEW',
          priority: 'MEDIUM',
          customerId: customer?.id || null,
          leadId,
          unreadCount: 1,
          lastMessageAt: messageDate,
          lastMessageSnippet: textContent,
          metadata: updatedMeta as any,
        },
      });
    } else {
      conversation = await prisma.inboxConversation.update({
        where: { id: conversation.id },
        data: {
          ...(customer && !conversation.customerId ? { customerId: customer.id } : {}),
          ...(parsedPhone && conversation.senderIdentity !== senderIdentity && conversation.metadata && (conversation.metadata as any).isUsernameUser
            ? { senderIdentity }
            : {}),
          ...(contactName && conversation.senderName.startsWith('WhatsApp ') ? { senderName: contactName } : {}),
          ...(progressSubject ? { subject: progressSubject } : {}),
          lastMessageAt: messageDate,
          lastMessageSnippet: textContent,
          unreadCount: { increment: 1 },
          status: conversation.status === 'RESOLVED' ? 'OPEN' : conversation.status,
          metadata: updatedMeta as any,
        },
      });
    }

    await Promise.all([
      prisma.inboxMessage.create({
        data: {
          conversationId: conversation.id,
          direction: 'INBOUND',
          senderType: 'CUSTOMER',
          senderId: senderIdentity,
          senderName: displayName,
          messageType: messageType || 'text',
          content: textContent,
          mediaUrl: mediaUrl || null,
          providerMessageId: messageId,
          status: 'RECEIVED',
          metadata: {
            ...(metadata || {}),
            ...(bsuid ? { bsuid } : {}),
          } as any,
        },
      }),
      recordWebhookEvent({
        metaEventId: eventId,
        eventType: 'message',
        fromPhone: senderIdentity,
        payload: rawPayload,
        processed: true,
      }),
      botResult ? waSessionStore.saveSession(botResult.sessionState) : Promise.resolve(),
      isMidFlow && botResult
        ? syncWhatsAppPartialProgressToDb({
            leadId: conversation.leadId,
            conversationId: conversation.id,
            session: botResult.sessionState,
            skipConversationSubjectUpdate: true,
          })
        : Promise.resolve(),
    ]);

    return conversation;
  })();

  const [dispatch, conversation] = await Promise.all([dispatchPromise, persistInboundPromise]);

  if (dispatch && botResult?.reply?.text) {
    await prisma.inboxMessage.create({
      data: {
        conversationId: conversation.id,
        direction: 'OUTBOUND',
        senderType: 'BOT',
        senderId: 'VARNI_WHATSAPP_BOT',
        senderName: 'Varni Holidays Bot',
        messageType: botResult.reply.list
          ? 'interactive'
          : botResult.reply.buttons
          ? 'interactive'
          : 'text',
        content: botResult.reply.text,
        providerMessageId: dispatch.messageId,
        status: dispatch.success ? 'SENT' : 'FAILED',
        metadata: {
          actionTaken: botResult.actionTaken,
          deliveryStatus: dispatch.deliveryStatus,
          ...(dispatch.error ? { error: dispatch.error } : {}),
        } as any,
      },
    });
  }

  summary.messagesProcessed += 1;
  summary.eventsProcessed += 1;
}

/**
 * Handles smb_message_echoes (outbound messages sent from WhatsApp Business App or linked devices)
 */
async function processSmbMessageEcho(
  echoMsg: MetaWebhookMessage,
  value: MetaWebhookChangeValue,
  summary: WebhookProcessingSummary
) {
  const msgId = echoMsg.id;
  if (!msgId) return;

  const eventId = `echo:${msgId}`;
  if (await isEventAlreadyRecorded(eventId)) {
    summary.duplicatesSkipped += 1;
    return;
  }

  // Echo recipients may appear in contacts or echoMsg.to / echoMsg.from
  const recipientPhoneOrId = (echoMsg as any).to || value.contacts?.[0]?.wa_id || value.contacts?.[0]?.user_id || echoMsg.from || '';
  const parsedPhone = parseWhatsAppPhoneIdentity(recipientPhoneOrId);
  const bsuid = (echoMsg as any).to_user_id || value.contacts?.[0]?.user_id;
  const senderIdentity = parsedPhone?.rawDigits || recipientPhoneOrId || bsuid || '';

  const extracted = extractMetaMessageContent(echoMsg);
  const messageDate = parseMetaTimestamp(echoMsg.timestamp);

  if (senderIdentity) {
    const conversation = await findWhatsAppConversation(senderIdentity, parsedPhone, bsuid);
    if (conversation) {
      const existing = await prisma.inboxMessage.findUnique({
        where: { providerMessageId: msgId },
        select: { id: true },
      });

      if (!existing) {
        await prisma.inboxMessage.create({
          data: {
            conversationId: conversation.id,
            direction: 'OUTBOUND',
            senderType: 'HUMAN_AGENT',
            senderId: value.metadata?.display_phone_number || 'whatsapp-business-app',
            senderName: 'WhatsApp Business App',
            messageType: extracted.messageType,
            content: extracted.textContent,
            mediaUrl: extracted.mediaUrl,
            providerMessageId: msgId,
            status: 'SENT',
            metadata: { echo: true, ...extracted.extraMetadata } as any,
          },
        });

        await prisma.inboxConversation.update({
          where: { id: conversation.id },
          data: {
            lastMessageAt: messageDate,
            lastMessageSnippet: extracted.textContent,
            status: conversation.status === 'NEW' ? 'OPEN' : conversation.status,
          },
        });
      }
    }
  }

  await recordWebhookEvent({
    metaEventId: eventId,
    eventType: 'smb_message_echoes',
    fromPhone: senderIdentity || null,
    payload: echoMsg,
    processed: true,
  });

  summary.echoesProcessed += 1;
  summary.eventsProcessed += 1;
}

/**
 * Handles Meta WhatsApp Calling API webhook events
 */
async function processCallEvent(
  callObj: MetaWebhookCall,
  summary: WebhookProcessingSummary
) {
  const callId = callObj.id || `call_${Date.now()}`;
  const eventState = callObj.event || callObj.status || 'event';
  const eventId = `call:${callId}:${eventState}:${callObj.timestamp || ''}`;

  if (await isEventAlreadyRecorded(eventId)) {
    summary.duplicatesSkipped += 1;
    return;
  }

  const remoteId = callObj.direction === 'BUSINESS_INITIATED' ? callObj.to : callObj.from;
  const parsedPhone = parseWhatsAppPhoneIdentity(remoteId);

  if (remoteId) {
    const conversation = await findWhatsAppConversation(parsedPhone?.rawDigits || remoteId, parsedPhone);
    if (conversation) {
      const callMsgId = `${callId}:${eventState}:${callObj.timestamp || Date.now()}`;
      try {
        await prisma.inboxMessage.create({
          data: {
            conversationId: conversation.id,
            direction: callObj.direction === 'BUSINESS_INITIATED' ? 'OUTBOUND' : 'INBOUND',
            senderType: 'CUSTOMER',
            senderId: remoteId,
            senderName: conversation.senderName,
            messageType: 'call',
            content: `📞 WhatsApp Call (${callObj.direction || 'USER_INITIATED'}): ${eventState}`,
            providerMessageId: callMsgId,
            status: 'RECEIVED',
            metadata: callObj as any,
          },
        });
      } catch {}
    }
  }

  await recordWebhookEvent({
    metaEventId: eventId,
    eventType: 'calls',
    fromPhone: remoteId || null,
    payload: callObj,
    processed: true,
  });

  summary.callsProcessed += 1;
  summary.eventsProcessed += 1;
}

/**
 * Handles template updates and account/system webhook fields (all remaining Meta fields)
 */
async function processSystemOrTemplateField(
  field: string,
  entryId: string,
  value: MetaWebhookChangeValue,
  summary: WebhookProcessingSummary
) {
  const payloadHash = crypto
    .createHash('sha256')
    .update(JSON.stringify({ field, entryId, value }))
    .digest('hex')
    .slice(0, 24);
  const eventId = `${field}:${entryId}:${payloadHash}`;

  if (await isEventAlreadyRecorded(eventId)) {
    summary.duplicatesSkipped += 1;
    return;
  }

  // Sync WhatsAppTemplate status/category if applicable
  if (
    value.message_template_name &&
    (field === 'message_template_status_update' || field === 'template_category_update')
  ) {
    try {
      const mappedStatus =
        value.event === 'APPROVED'
          ? 'APPROVED'
          : value.event === 'REJECTED' || value.event === 'DISABLED'
          ? 'REJECTED'
          : value.event === 'PENDING' || value.event === 'IN_APPEAL'
          ? 'PENDING'
          : undefined;

      await prisma.whatsAppTemplate.updateMany({
        where: { name: String(value.message_template_name) },
        data: {
          ...(mappedStatus ? { status: mappedStatus } : {}),
          ...(value.new_category ? { category: String(value.new_category).toUpperCase() } : {}),
        },
      });
    } catch {}
  }

  // Record security, account, and template events in AuditLog for admin visibility
  try {
    await prisma.auditLog.create({
      data: {
        action: `WHATSAPP_${field.toUpperCase()}`,
        entityType: 'WhatsAppWebhook',
        entityId: String(value.message_template_id || value.message_template_name || entryId || ''),
        afterDataJson: {
          field,
          entryId,
          event: value.event,
          reason: value.reason,
          templateName: value.message_template_name,
          newQualityScore: value.new_quality_score,
          newCategory: value.new_category,
        } as any,
      },
    });
  } catch {}

  await recordWebhookEvent({
    metaEventId: eventId,
    eventType: field,
    fromPhone: value.metadata?.display_phone_number || null,
    payload: value,
    processed: true,
  });

  summary.systemEventsProcessed += 1;
  summary.eventsProcessed += 1;
}

/**
 * Main entrypoint for Meta WhatsApp Business Platform webhooks and direct webhook payloads
 */
export async function processWhatsAppWebhookPayload(rawPayload: any): Promise<WebhookProcessingSummary> {
  const summary: WebhookProcessingSummary = {
    status: 'ok',
    eventsProcessed: 0,
    messagesProcessed: 0,
    statusesProcessed: 0,
    echoesProcessed: 0,
    callsProcessed: 0,
    systemEventsProcessed: 0,
    duplicatesSkipped: 0,
    errors: [],
  };

  // 1. Standard Meta Cloud API Webhook (`object: 'whatsapp_business_account'` or `entry[]`)
  if (rawPayload && Array.isArray(rawPayload.entry)) {
    const metaPayload = rawPayload as MetaWebhookPayload;

    for (const entry of metaPayload.entry) {
      const entryId = entry.id || 'unknown_waba';
      const changes = Array.isArray(entry.changes) ? entry.changes : [];

      for (const change of changes) {
        const field = change.field || 'messages';
        const value: MetaWebhookChangeValue = change.value || {};
        const businessMetadata = value.metadata
          ? {
              wabaId: entryId,
              displayPhoneNumber: value.metadata.display_phone_number,
              phoneNumberId: value.metadata.phone_number_id,
            }
          : { wabaId: entryId };

        try {
          if (field === 'messages') {
            // A. Outbound message delivery statuses (may batch multiple)
            if (Array.isArray(value.statuses)) {
              for (const statusObj of value.statuses) {
                try {
                  await processMessageStatusUpdate(statusObj, summary);
                } catch (err: any) {
                  summary.errors.push({ id: statusObj?.id, reason: err?.message || 'Status update failed' });
                }
              }
            }

            // B. Inbound customer messages (may batch multiple)
            if (Array.isArray(value.messages)) {
              for (const msg of value.messages) {
                try {
                  const contact = findMatchingContact(value.contacts, msg.from, msg.from_user_id);
                  const contactName = contact?.profile?.name;
                  const bsuid = msg.from_user_id || contact?.user_id;
                  const rawPhone = msg.from || contact?.wa_id;
                  const extracted = extractMetaMessageContent(msg);

                  await processInboundMessage({
                    messageId: msg.id,
                    rawPhone,
                    bsuid,
                    contactName,
                    textContent: extracted.textContent,
                    mediaUrl: extracted.mediaUrl,
                    messageType: extracted.messageType,
                    timestamp: msg.timestamp,
                    metadata: {
                      ...businessMetadata,
                      ...extracted.extraMetadata,
                    },
                    rawPayload: msg,
                    summary,
                  });
                } catch (err: any) {
                  summary.errors.push({ id: msg?.id, reason: err?.message || 'Inbound message failed' });
                }
              }
            }

            // C. Payload-level errors (e.g. webhook error alerts on messages field)
            if (Array.isArray(value.errors) && value.errors.length > 0 && !value.messages?.length && !value.statuses?.length) {
              await processSystemOrTemplateField('messages_error', entryId, value, summary);
            }
          } else if (field === 'smb_message_echoes') {
            const echoes = value.message_echoes || value.messages || [];
            for (const echoMsg of echoes) {
              try {
                await processSmbMessageEcho(echoMsg, value, summary);
              } catch (err: any) {
                summary.errors.push({ id: echoMsg?.id, reason: err?.message || 'Echo processing failed' });
              }
            }
          } else if (field === 'calls') {
            const calls = value.calls || [];
            if (calls.length > 0) {
              for (const callObj of calls) {
                try {
                  await processCallEvent(callObj, summary);
                } catch (err: any) {
                  summary.errors.push({ id: callObj?.id, reason: err?.message || 'Call processing failed' });
                }
              }
            } else {
              await processSystemOrTemplateField(field, entryId, value, summary);
            }
          } else {
            // All other official Meta webhook fields (account_alerts, account_update, template updates, history, security, etc.)
            await processSystemOrTemplateField(field, entryId, value, summary);
          }
        } catch (changeErr: any) {
          summary.errors.push({ id: entryId, reason: changeErr?.message || `Failed handling field ${field}` });
        }
      }
    }

    return summary;
  }

  // 2. Direct / Bridge Webhook JSON fallback ({ phone / sender / from / from_user_id, name, message, messageId })
  if (rawPayload && (rawPayload.phone || rawPayload.sender || rawPayload.from || rawPayload.from_user_id || rawPayload.user_id)) {
    const rawPhone = rawPayload.phone || rawPayload.sender || rawPayload.from;
    const bsuid = rawPayload.from_user_id || rawPayload.user_id;
    const contactName = rawPayload.name || rawPayload.profileName || rawPayload.senderName;
    const textContent = String(rawPayload.message || rawPayload.text || rawPayload.body || '').trim() || '[WhatsApp message]';
    const messageId = String(
      rawPayload.messageId ||
        rawPayload.id ||
        `wp-${Date.now()}-${Math.floor(Math.random() * 10000)}`
    );

    await processInboundMessage({
      messageId,
      rawPhone: rawPhone ? String(rawPhone) : undefined,
      bsuid: bsuid ? String(bsuid) : undefined,
      contactName: contactName ? String(contactName) : undefined,
      textContent,
      mediaUrl: rawPayload.mediaUrl || null,
      messageType: rawPayload.messageType || 'text',
      timestamp: rawPayload.timestamp,
      metadata: { bridgePayload: true },
      rawPayload,
      summary,
    });

    return summary;
  }

  summary.status = 'ignored';
  return summary;
}
