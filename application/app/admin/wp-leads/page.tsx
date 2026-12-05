'use client';

import React from 'react';
import UnifiedInquiriesView from '@/components/crm/UnifiedInquiriesView';

export default function WhatsAppLeadsPage() {
  return (
    <UnifiedInquiriesView
      title="WhatsApp Inquiries"
      subtitle="Structured inquiry management for inbound WhatsApp & Bot enquiries. Full WhatsApp message history is preserved inside each Inquiry Dossier."
      defaultSource="WHATSAPP_ALL"
    />
  );
}
