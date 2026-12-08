/**
 * VARNI HOLIDAYS - WhatsApp Cloud API & AI Chatbot Types
 * Single source of truth for Webhook payloads, conversations, messages, and state machine.
 */

export type WhatsAppConversationStatus =
  | 'BOT_ACTIVE'
  | 'REQUIRES_HUMAN'
  | 'HUMAN_ACTIVE'
  | 'CLOSED';

export type WhatsAppFlowType =
  | 'NONE'
  | 'TOUR_PACKAGE'
  | 'HOTEL'
  | 'VISA'
  | 'BOOKING_LOOKUP'
  | 'HUMAN_REQUEST';

export type WhatsAppMessageDirection = 'INBOUND' | 'OUTBOUND';

export type WhatsAppSenderType = 'CUSTOMER' | 'BOT' | 'HUMAN_AGENT';

export type WhatsAppMessageStatus =
  | 'RECEIVED'
  | 'SENT'
  | 'DELIVERED'
  | 'READ'
  | 'FAILED';

export interface WhatsAppConversationRecord {
  id: string; // e.g. wac-916357050505
  customerPhone: string; // E.164 digits without + (e.g. 916357050505)
  customerName: string;
  customerId?: string | null;
  leadId?: string | null;

  status: WhatsAppConversationStatus;
  currentFlow: WhatsAppFlowType;
  flowStep: string; // e.g. "INITIAL", "SELECT_DESTINATION", "AWAIT_DATES", "AWAIT_PAX", "AWAIT_BUDGET"
  collectedData: Record<string, any>; // Stores accumulated user preferences (destination, dates, party size, etc.)

  assignedUserId: string; // Staff member assigned (defaults to relevant desk or superadmin)
  assignedUserName: string;

  unreadCount: number;
  lastCustomerMessageAt: string | null; // ISO string used to compute 24-hour Meta service window
  lastBotMessageAt: string | null;
  internalNotes: Array<{
    id: string;
    authorId: string;
    authorName: string;
    text: string;
    createdAt: string;
  }>;

  createdAt: string;
  updatedAt: string;
}

export interface WhatsAppMessageRecord {
  id: string; // e.g. wam-1794726...
  conversationId: string;
  metaMessageId?: string | null; // e.g. wamid.HBg...
  direction: WhatsAppMessageDirection;
  senderType: WhatsAppSenderType;
  senderId: string; // phone number or staff user ID
  senderName: string;

  messageType: 'text' | 'interactive' | 'image' | 'document' | 'template' | 'button';
  content: string; // Plain body text or description
  interactiveData?: any; // For button replies, list row selections, or template params
  mediaUrl?: string | null;
  mediaType?: string | null;

  status: WhatsAppMessageStatus;
  errorMessage?: string | null;
  timestamp: string; // ISO string
  rawPayload?: any;
}

export interface WhatsAppWebhookEventRecord {
  id: string;
  metaEventId: string; // Used for deduplication
  eventType: 'message' | 'status';
  fromPhone?: string;
  payload: any;
  processed: boolean;
  processedAt?: string | null;
  error?: string | null;
  receivedAt: string;
}

export interface WhatsAppTemplateRecord {
  id: string;
  name: string;
  category: 'UTILITY' | 'MARKETING' | 'AUTHENTICATION';
  language: string;
  status: 'APPROVED' | 'PENDING' | 'REJECTED';
  headerText?: string;
  bodyText: string;
  footerText?: string;
  buttonsJson?: Array<{
    type: 'QUICK_REPLY' | 'URL' | 'PHONE_NUMBER';
    text: string;
    url?: string;
    phone_number?: string;
  }>;
  exampleVariables: string[];
  updatedAt: string;
}

// ----------------------------------------------------
// Meta WhatsApp Cloud API Raw Webhook Structures
// ----------------------------------------------------

export type MetaWebhookField =
  | 'account_alerts'
  | 'account_review_update'
  | 'account_update'
  | 'automatic_events'
  | 'business_capability_update'
  | 'calls'
  | 'history'
  | 'message_template_components_update'
  | 'message_template_quality_update'
  | 'message_template_status_update'
  | 'messages'
  | 'partner_solutions'
  | 'payment_configuration_update'
  | 'phone_number_name_update'
  | 'phone_number_quality_update'
  | 'security'
  | 'smb_app_state_sync'
  | 'smb_message_echoes'
  | 'template_category_update'
  | 'user_preferences'
  | (string & {});

export interface MetaWebhookContact {
  profile?: {
    name?: string;
  };
  wa_id?: string;
  /** Business-Scoped User ID (BSUID), e.g. "US.13491208655302741918" */
  user_id?: string;
}

export interface MetaWebhookMediaObject {
  id: string;
  mime_type?: string;
  sha256?: string;
  caption?: string;
  filename?: string;
  link?: string;
  voice?: boolean;
}

export interface MetaWebhookMessage {
  from?: string;
  /** Business-Scoped User ID (BSUID) when provided / when phone is omitted for username users */
  from_user_id?: string;
  id: string;
  timestamp: string;
  type:
    | 'text'
    | 'interactive'
    | 'image'
    | 'video'
    | 'audio'
    | 'voice'
    | 'document'
    | 'sticker'
    | 'button'
    | 'location'
    | 'contacts'
    | 'reaction'
    | 'order'
    | 'system'
    | 'unsupported'
    | (string & {});
  text?: {
    body: string;
  };
  interactive?: {
    type: 'button_reply' | 'list_reply' | 'nfm_reply' | string;
    button_reply?: {
      id: string;
      title: string;
    };
    list_reply?: {
      id: string;
      title: string;
      description?: string;
    };
    nfm_reply?: {
      name?: string;
      body?: string;
      response_json?: string;
    };
  };
  image?: MetaWebhookMediaObject;
  video?: MetaWebhookMediaObject;
  audio?: MetaWebhookMediaObject;
  voice?: MetaWebhookMediaObject;
  document?: MetaWebhookMediaObject;
  sticker?: MetaWebhookMediaObject;
  button?: {
    payload?: string;
    text?: string;
  };
  location?: {
    latitude: number;
    longitude: number;
    name?: string;
    address?: string;
    url?: string;
  };
  contacts?: Array<{
    name?: { formatted_name?: string; first_name?: string; last_name?: string };
    phones?: Array<{ phone?: string; wa_id?: string; type?: string }>;
  }>;
  reaction?: {
    message_id: string;
    emoji?: string;
  };
  order?: {
    catalog_id?: string;
    text?: string;
    product_items?: Array<{
      product_retailer_id: string;
      quantity: number;
      item_price?: number;
      currency?: string;
    }>;
  };
  system?: {
    body?: string;
    type?: string;
    wa_id?: string;
    user_id?: string;
    customer?: string;
  };
  context?: {
    from?: string;
    id?: string;
    forwarded?: boolean;
    frequently_forwarded?: boolean;
  };
  referral?: {
    source_url?: string;
    source_id?: string;
    source_type?: string;
    headline?: string;
    body?: string;
    ctwa_clid?: string;
  };
  errors?: Array<{
    code: number;
    title: string;
    message?: string;
    error_data?: { details?: string };
  }>;
}

export interface MetaWebhookStatus {
  id: string;
  status: 'sent' | 'delivered' | 'read' | 'failed' | string;
  timestamp: string;
  recipient_id?: string;
  recipient_user_id?: string;
  conversation?: {
    id: string;
    origin?: { type?: string };
    expiration_timestamp?: string;
  };
  pricing?: {
    billable?: boolean;
    pricing_model?: string;
    category?: string;
  };
  errors?: Array<{
    code: number;
    title: string;
    message?: string;
    error_data?: { details?: string };
  }>;
}

export interface MetaWebhookCall {
  id: string;
  from?: string;
  to?: string;
  event?: string;
  status?: string;
  direction?: string;
  timestamp?: string;
  session?: { sdp_type?: string };
}

export interface MetaWebhookChangeValue {
  messaging_product?: 'whatsapp' | string;
  metadata?: {
    display_phone_number?: string;
    phone_number_id?: string;
  };
  contacts?: MetaWebhookContact[];
  messages?: MetaWebhookMessage[];
  message_echoes?: MetaWebhookMessage[];
  statuses?: MetaWebhookStatus[];
  calls?: MetaWebhookCall[];
  errors?: Array<{
    code: number;
    title: string;
    message?: string;
    error_data?: { details?: string };
  }>;
  // Template / Account update fields
  event?: string;
  message_template_id?: string | number;
  message_template_name?: string;
  message_template_language?: string;
  reason?: string;
  new_quality_score?: string;
  previous_quality_score?: string;
  new_category?: string;
  previous_category?: string;
  [key: string]: any;
}

export interface MetaWebhookPayload {
  object: string;
  entry: Array<{
    id: string;
    time?: number;
    changes: Array<{
      value: MetaWebhookChangeValue;
      field: MetaWebhookField;
    }>;
  }>;
}

// ----------------------------------------------------
// Chatbot Engine Types
// ----------------------------------------------------

export type WhatsAppIntent =
  | 'GREETING'
  | 'TOUR_PACKAGES'
  | 'HOTEL_RESERVATIONS'
  | 'VISA_ASSISTANCE'
  | 'FLIGHT_ENQUIRY'
  | 'EXISTING_BOOKING'
  | 'SPEAK_TO_HUMAN'
  | 'OPT_OUT'
  | 'UNKNOWN';

export interface ChatbotContext {
  conversation: WhatsAppConversationRecord;
  incomingText: string;
  senderPhone: string;
  senderName: string;
  interactiveReplyId?: string;
  mediaType?: string;
}

export interface ChatbotResponsePayload {
  text?: string;
  buttons?: Array<{ id: string; title: string }>;
  headerText?: string;
  footerText?: string;
  list?: {
    buttonText: string;
    sections: Array<{
      title: string;
      rows: Array<{
        id: string;
        title: string;
        description?: string;
      }>;
    }>;
  };
  document?: {
    url: string;
    filename: string;
    caption?: string;
  };
}

// ----------------------------------------------------
// Interactive Conversational Flow Engine Types
// ----------------------------------------------------

export type BotFlowType =
  | 'IDLE'
  | 'PACKAGE_BOOKING'
  | 'FLIGHT_BOOKING'
  | 'VISA_ENQUIRY'
  | 'TRACK_STATUS'
  | 'FAQ_HELP';

export interface WhatsAppSessionData {
  phone: string; // E.164 digits e.g. "916357050505"
  customerName?: string;
  customerEmail?: string;
  flow: BotFlowType;
  step: string;
  data: Record<string, any>;
  lastActivityAt: number;
}

export interface BotIncomingMessage {
  fromPhone: string;
  senderName?: string;
  messageId: string;
  text?: string;
  interactiveType?: 'button_reply' | 'list_reply';
  buttonId?: string;
  buttonTitle?: string;
  listId?: string;
  listTitle?: string;
  timestamp: number;
  initialSession?: WhatsAppSessionData;
  skipSessionSave?: boolean;
}

export interface BotQuickButton {
  id: string;
  title: string;
}

export interface BotListSectionItem {
  id: string;
  title: string;
  description?: string;
}

export interface BotListSection {
  title: string;
  rows: BotListSectionItem[];
}

export interface BotOutgoingMessage {
  toPhone: string;
  text: string;
  buttons?: BotQuickButton[];
  list?: {
    buttonText: string;
    title: string;
    sections: BotListSection[];
  };
}

export interface BotProcessingResult {
  reply: BotOutgoingMessage;
  actionTaken?: string;
  leadReferenceId?: string;
  bookingReferenceId?: string;
  sessionState: WhatsAppSessionData;
}
