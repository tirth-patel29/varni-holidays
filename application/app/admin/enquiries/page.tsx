import React from 'react';
import { redirect } from 'next/navigation';
import UnifiedInquiriesView from '@/components/crm/UnifiedInquiriesView';
import { requirePermission } from '@/lib/auth/rbac';
import { getUnifiedInquiriesPaginated } from '@/lib/crm/unified-crm-service';

export const dynamic = 'force-dynamic';

export default async function AllEnquiriesPage() {
  let staff;
  try {
    staff = await requirePermission('leads.view');
  } catch {
    redirect('/admin/login?next=/admin/enquiries');
  }

  const initialData = await getUnifiedInquiriesPaginated(
    { page: 1, pageSize: 20, sortBy: 'updatedAt', sortDir: 'desc' },
    {
      id: staff.id,
      email: staff.email,
      fullName: staff.fullName,
      role: staff.role as any,
    }
  );

  return (
    <UnifiedInquiriesView
      title="All Inquiries"
      subtitle="Unified inquiry management across Website Packages, Flights, Hotels, Custom Holidays, Visas, Insurance, and WhatsApp."
      defaultSource="ALL"
      initialData={initialData}
    />
  );
}
