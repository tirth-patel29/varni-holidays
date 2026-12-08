'use client';

import React, { useState } from 'react';
import { usePathname } from 'next/navigation';
import { CrmProvider, type InitialAuthUser, type StaffMember } from '@/components/crm/CrmContext';
import AdminSidebar from './AdminSidebar';
import AdminHeader from './AdminHeader';

const AUTH_PATHS = [
  '/admin/login',
  '/admin/mfa',
  '/admin/forgot-password',
  '/admin/reset-password',
  '/admin/onboarding',
];

interface AdminLayoutWrapperProps {
  children: React.ReactNode;
  initialAuthUser?: InitialAuthUser | null;
  initialStaffList?: StaffMember[];
}

export default function AdminLayoutWrapper({
  children,
  initialAuthUser = null,
  initialStaffList = [],
}: AdminLayoutWrapperProps) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const isAuthPage = AUTH_PATHS.some((p) => pathname?.startsWith(p));

  if (isAuthPage) {
    return <div className="min-h-screen bg-[#F7F8FA]">{children}</div>;
  }

  return (
    <CrmProvider initialAuthUser={initialAuthUser} initialStaffList={initialStaffList}>
      <div className="flex h-screen max-h-screen bg-[#F7F8FA] text-[#172B45] font-sans antialiased selection:bg-[#E9B95E]/30 selection:text-[#153650] overflow-hidden">
        {/* Sharp Light Theme Sidebar */}
        <AdminSidebar
          collapsed={collapsed}
          onToggleCollapse={() => setCollapsed(!collapsed)}
          mobileOpen={mobileOpen}
          onCloseMobile={() => setMobileOpen(false)}
        />

        {/* Main Content Viewport */}
        <div className="flex-1 flex flex-col min-w-0 h-full overflow-y-auto overflow-x-hidden bg-[#F7F8FA] crm-scrollbar">
          <AdminHeader onToggleMobileMenu={() => setMobileOpen(true)} />
          <div className="flex-1 flex flex-col min-w-0">{children}</div>
        </div>
      </div>
    </CrmProvider>
  );
}
