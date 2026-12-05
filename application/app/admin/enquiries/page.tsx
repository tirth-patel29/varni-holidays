'use client';

import React from 'react';
import UnifiedInquiriesView from '@/components/crm/UnifiedInquiriesView';

export default function AllEnquiriesPage() {
  return (
    <UnifiedInquiriesView
      title="All Inquiries"
      subtitle="Unified inquiry management across Website Packages, Flights, Hotels, Custom Holidays, Visas, Insurance, and WhatsApp."
      defaultSource="ALL"
    />
  );
}
