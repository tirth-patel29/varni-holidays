import React from 'react';
import { headers } from 'next/headers';
import Link from 'next/link';
import AdminLayoutWrapper from '@/components/admin/AdminLayoutWrapper';
import { getSessionUser, canAccessAdminPath } from '@/lib/auth/rbac';
import { getActiveStaffUsersList } from '@/lib/crm/unified-crm-service';

// Force dynamic rendering for all admin routes — prevents static prerender
// errors caused by useSearchParams() usage in AdminSidebar and page components.
export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Admin CRM | Varni Holidays',
  description: 'Executive Management, Rate Governance, Deduplication, and Operations Audit for Varni Holidays.',
};

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await getSessionUser();
  const hdrs = headers();
  const pathname = hdrs.get('x-pathname') || '/admin';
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
        isSuperAdmin: user.role === 'SUPER_ADMIN',
        isAdmin: user.role === 'SUPER_ADMIN' || user.role === 'ADMIN',
      }
    : null;

  const isPathAllowed = !user || canAccessAdminPath(pathname, user.role);

  return (
    <AdminLayoutWrapper
      initialAuthUser={initialAuthUser}
      initialStaffList={initialStaffList}
    >
      {isPathAllowed ? (
        children
      ) : (
        <div className="p-8 max-w-xl mx-auto mt-12 bg-white border border-[#E5E8ED] text-center space-y-3">
          <h1 className="text-lg font-bold text-[#002037]">Access Restricted</h1>
          <p className="text-xs text-[#718096]">
            Your role (<span className="font-mono font-bold text-[#153650]">{user.role}</span>) does not have permission to access <span className="font-mono">{pathname}</span>.
          </p>
          <div className="pt-2">
            <Link
              href="/admin"
              className="inline-block px-4 py-2 bg-[#002037] hover:bg-[#24689B] text-white text-xs font-bold"
            >
              Return to Overview
            </Link>
          </div>
        </div>
      )}
    </AdminLayoutWrapper>
  );
}
