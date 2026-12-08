import React from 'react';
import AdminLayoutWrapper from '@/components/admin/AdminLayoutWrapper';
import { getSessionUser } from '@/lib/auth/rbac';
import { getActiveStaffUsersList } from '@/lib/crm/unified-crm-service';

// Force dynamic rendering for all admin routes — prevents static prerender
// errors caused by useSearchParams() usage in AdminSidebar and page components.
export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Super Admin Portal | Varni Holidays',
  description: 'Executive Management, Rate Governance, Deduplication, and Operations Audit for Varni Holidays.',
};

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await getSessionUser();
  const initialStaffList = user ? await getActiveStaffUsersList().catch(() => []) : [];

  const initialAuthUser = user
    ? {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        role: user.role,
        phone: user.phone,
        avatarUrl: user.avatarUrl,
        status: user.status,
        twoFactorEnabled: user.twoFactorEnabled,
        permissions: user.permissions,
        isSuperAdmin: user.role === 'OWNER' || user.role === 'SUPER_ADMIN',
        isAdmin: user.role === 'OWNER' || user.role === 'SUPER_ADMIN' || user.role === 'ADMIN',
      }
    : null;

  return (
    <AdminLayoutWrapper
      initialAuthUser={initialAuthUser}
      initialStaffList={initialStaffList}
    >
      {children}
    </AdminLayoutWrapper>
  );
}
