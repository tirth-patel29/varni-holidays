export const SOURCE_LABELS: Record<string, string> = {
  WEBSITE: 'Website',
  WEBSITE_PACKAGE: 'Website Package',
  WEBSITE_PACKAGE_PAGE: 'Package Page',
  WEBSITE_FLIGHT: 'Flight Page',
  WEBSITE_FLIGHT_FORM: 'Flight Form',
  WEBSITE_HOTEL: 'Hotel Page',
  WEBSITE_HOTEL_FORM: 'Hotel Form',
  WEBSITE_CUSTOM: 'Custom Planner',
  WEBSITE_CUSTOM_PLANNER: 'Custom Planner',
  WEBSITE_VISA: 'Visa Page',
  WEBSITE_VISA_PAGE: 'Visa Form',
  WEBSITE_INSURANCE: 'Insurance',
  WEBSITE_TRAVEL_INSURANCE: 'Insurance Form',
  WEBSITE_CONTACT_FORM: 'Contact Form',
  WEBSITE_CHATBOT: 'Website Chatbot',
  WHATSAPP: 'WhatsApp',
  WHATSAPP_BOT: 'WhatsApp Bot',
  CRM_MANUAL: 'Manual CRM',
  INSTAGRAM: 'Instagram',
  FACEBOOK: 'Facebook',
  GOOGLE: 'Google',
  REFERRAL: 'Referral',
  WALK_IN: 'Walk-in',
  TELEPHONE: 'Phone Call',
  PHONE_CALL: 'Phone Call',
  OTHER: 'Other',
};

export const SERVICE_LABELS: Record<string, string> = {
  FLIGHT: 'Flight Booking',
  PACKAGE: 'Tour Package',
  VISA: 'Visa Assistance',
  CUSTOM_HOLIDAY: 'Custom Holiday',
  TRAVEL_INSURANCE: 'Travel Insurance',
  GENERAL: 'General Enquiry',
  HOTEL: 'Hotel Stay',
};

export const STAGE_LABELS: Record<string, string> = {
  REQUESTS: 'New Request',
  NEW: 'New Enquiry',
  CONTACTED: 'Contacted',
  QUOTED: 'Quoted',
  NEGOTIATION: 'Negotiation',
  FOLLOW_UP: 'Follow-Up',
  CALLBACK_REQUESTED: 'Callback Requested',
  PROPOSAL_SENT: 'Proposal Sent',
  WON: 'Won',
  CONVERTED: 'Converted',
  LOST: 'Lost',
};

function toTitleWords(raw: string): string {
  return raw
    .toLowerCase()
    .split('_')
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

export function formatSourceLabel(source?: string | null): string {
  if (!source) return 'Website';
  const key = source.trim().toUpperCase();
  return SOURCE_LABELS[key] || toTitleWords(key);
}

export function formatServiceLabel(service?: string | null): string {
  if (!service) return 'General';
  const key = service.trim().toUpperCase();
  return SERVICE_LABELS[key] || toTitleWords(key);
}

export function formatStageLabel(stage?: string | null): string {
  if (!stage) return 'New';
  const key = stage.trim().toUpperCase();
  return STAGE_LABELS[key] || toTitleWords(key);
}

export function formatDateIn(dateInput?: string | Date | null): string {
  if (!dateInput) return '—';
  const d = typeof dateInput === 'string' ? new Date(dateInput) : dateInput;
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}
