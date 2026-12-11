'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname, useSearchParams } from 'next/navigation';
import { useCrm } from '@/components/crm/CrmContext';
import {
  AdminNavCategory,
  resolveActiveAdminNav,
} from '@/lib/admin/navigation';
import {
  LayoutDashboard,
  Users,
  Layers,
  Clock,
  BookmarkCheck,
  Compass,
  FileText,
  CreditCard,
  MessageSquare,
  BarChart3,
  Settings,
  ChevronDown,
  ChevronRight,
  ChevronLeft,
  Mail,
  ShieldAlert,
  GitMerge,
  Table,
  Plane,
  Building2,
  Stamp,
  Shield,
  PhoneCall,
  Calendar,
  Send,
  UserCheck,
  Briefcase,
  DollarSign,
  TrendingUp,
  Inbox,
  Sparkles,
} from 'lucide-react';

type NavCategory = AdminNavCategory<any>;

interface AdminSidebarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export default function AdminSidebar({
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
}: AdminSidebarProps) {
  return (
    <React.Suspense fallback={null}>
      <AdminSidebarInner
        collapsed={collapsed}
        onToggleCollapse={onToggleCollapse}
        mobileOpen={mobileOpen}
        onCloseMobile={onCloseMobile}
      />
    </React.Suspense>
  );
}

function AdminSidebarInner({
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
}: AdminSidebarProps) {
  const pathname = usePathname() || '';
  const searchParams = useSearchParams();
  const { currentUser } = useCrm();

  const roleStr = (currentUser.role as string) || 'TRAVEL_SPECIALIST';
  const isSuperAdmin = roleStr === 'SUPER_ADMIN' || roleStr === 'OWNER';
  const isAdminOrAbove = isSuperAdmin || roleStr === 'ADMIN' || roleStr === 'OPERATIONS_MANAGER';
  const isSalesOrAbove = isAdminOrAbove || roleStr === 'SALES' || roleStr === 'SALES_MANAGER' || roleStr === 'ACCOUNTANT';
  const isTravelSpecialistOnly = !isSalesOrAbove;

  const canSeeUsers = isAdminOrAbove;
  const canSeeAudit = isAdminOrAbove || Boolean(currentUser.canViewAuditLogs);
  const canSeeMerge = isAdminOrAbove || Boolean(currentUser.canMergeCustomers);

  // 4-Role Filtered Navigation Hierarchy (TRAVEL_SPECIALIST sees ONLY Overview, Bookings, Inquiries)
  const rawCategories: NavCategory[] = [
    {
      id: 'overview',
      label: 'Overview',
      icon: LayoutDashboard,
      defaultHref: '/admin',
      children: [
        { id: 'overview-business', label: 'Business Overview', href: '/admin', exactOnly: true },
        { id: 'overview-tasks', label: 'Staff Tasks', href: '/admin/tasks', requiredPermission: !isTravelSpecialistOnly },
        { id: 'overview-inbox', label: 'Priority Inbox', href: '/admin?tab=inbox', requiredPermission: !isTravelSpecialistOnly },
        { id: 'overview-activity', label: 'Recent Activity', href: '/admin?tab=activity', requiredPermission: !isTravelSpecialistOnly },
      ],
    },
    {
      id: 'crm',
      label: isTravelSpecialistOnly ? 'Inquiries' : 'Customers & CRM',
      icon: Users,
      defaultHref: '/admin/enquiries',
      children: [
        { id: 'crm-enquiries', label: 'All Enquiries', href: '/admin/enquiries' },
        { id: 'crm-leads', label: 'Lead Pipeline', href: '/admin/leads' },
        { id: 'crm-customers', label: 'All Customers', href: '/admin/customers', requiredPermission: !isTravelSpecialistOnly },
        { id: 'crm-inbox', label: 'Unified Inbox', href: '/admin/inbox', requiredPermission: !isTravelSpecialistOnly },
        { id: 'crm-wp-leads', label: 'WP Leads', href: '/admin/wp-leads', requiredPermission: !isTravelSpecialistOnly },
        { id: 'crm-follow-ups', label: 'Follow-ups & Reminders', href: '/admin/follow-ups', requiredPermission: !isTravelSpecialistOnly },
        { id: 'crm-segments', label: 'Customer Segments', href: '/admin/customers/segments', requiredPermission: !isTravelSpecialistOnly },
      ],
    },
    {
      id: 'bookings',
      label: isTravelSpecialistOnly ? 'Bookings' : 'Bookings & Operations',
      icon: BookmarkCheck,
      defaultHref: '/admin/bookings',
      children: [
        { id: 'bookings-all', label: 'All Bookings', href: '/admin/bookings' },
        { id: 'bookings-flights', label: 'Flight Bookings', href: '/admin/bookings/flights', requiredPermission: !isTravelSpecialistOnly },
        { id: 'bookings-flight-hold-queue', label: 'Flight Hold Queue', href: '/admin/bookings/flights/hold-queue', requiredPermission: !isTravelSpecialistOnly },
        { id: 'bookings-flight-reminders', label: 'Issuance Reminders', href: '/admin/bookings/flights/reminders', requiredPermission: !isTravelSpecialistOnly },
        { id: 'bookings-hotel', label: 'Hotel Bookings', href: '/admin/bookings?service=HOTEL', requiredPermission: !isTravelSpecialistOnly },
        { id: 'bookings-package', label: 'Tour Package Bookings', href: '/admin/bookings?service=PACKAGE', requiredPermission: !isTravelSpecialistOnly },
        { id: 'bookings-visa', label: 'Visa Applications', href: '/admin/bookings?service=VISA', requiredPermission: !isTravelSpecialistOnly },
        { id: 'bookings-insurance', label: 'Travel Insurance', href: '/admin/bookings?service=INSURANCE', requiredPermission: !isTravelSpecialistOnly },
        { id: 'bookings-departures', label: 'Upcoming Departures', href: '/admin/operations/departures', requiredPermission: !isTravelSpecialistOnly },
        { id: 'bookings-calendar', label: 'Booking Calendar', href: '/admin/operations/calendar', requiredPermission: !isTravelSpecialistOnly },
      ],
    },
    {
      id: 'sales',
      label: 'Sales & Finance',
      icon: CreditCard,
      defaultHref: '/admin/quotations',
      requiredPermission: isSalesOrAbove,
      children: [
        { id: 'sales-quotations', label: 'Quotations', href: '/admin/quotations' },
        { id: 'sales-invoices', label: 'Invoices', href: '/admin/invoices' },
        { id: 'sales-payments', label: 'Payments', href: '/admin/payments', exactOnly: true },
        { id: 'sales-payments-pending', label: 'Pending Payments', href: '/admin/payments/pending' },
        { id: 'sales-revenue', label: 'Revenue Overview', href: '/admin/finance/revenue' },
        { id: 'sales-transactions', label: 'Financial Transactions', href: '/admin/finance/transactions' },
      ],
    },
    {
      id: 'communications',
      label: 'Communications',
      icon: MessageSquare,
      defaultHref: '/admin/communications/visa',
      requiredPermission: isSalesOrAbove,
      children: [
        { id: 'comm-visa', label: 'Visa Management', href: '/admin/communications/visa' },
        { id: 'comm-visa-templates', label: 'Visa Email Templates', href: '/admin/communications/visa/templates', requiredPermission: isAdminOrAbove },
        { id: 'comm-history', label: 'Communication History', href: '/admin/communications', exactOnly: true },
        { id: 'comm-emails', label: 'Email Records', href: '/admin/communications/emails' },
        { id: 'comm-whatsapp', label: 'WhatsApp Records', href: '/admin/communications/whatsapp' },
        { id: 'comm-calls', label: 'Call Logs', href: '/admin/communications/calls' },
        { id: 'comm-templates', label: 'Templates', href: '/admin/communications/templates', requiredPermission: isAdminOrAbove },
        { id: 'comm-subscribers', label: 'Newsletter Subscribers', href: '/admin/subscribers', requiredPermission: isAdminOrAbove },
      ],
    },
    {
      id: 'reports',
      label: 'Reports & Analytics',
      icon: BarChart3,
      defaultHref: '/admin/reports',
      requiredPermission: isAdminOrAbove,
      children: [
        { id: 'reports-business', label: 'Business Performance', href: '/admin/reports', exactOnly: true },
        { id: 'reports-enquiries', label: 'Enquiry Analytics', href: '/admin/reports/enquiries' },
        { id: 'reports-sales', label: 'Sales Analytics', href: '/admin/reports/sales' },
        { id: 'reports-bookings', label: 'Booking Analytics', href: '/admin/reports/bookings' },
        { id: 'reports-revenue', label: 'Revenue Reports', href: '/admin/reports/revenue' },
        { id: 'reports-employees', label: 'Employee Performance', href: '/admin/reports/employees' },
        { id: 'reports-customers', label: 'Customer Insights', href: '/admin/reports/customers' },
      ],
    },
    {
      id: 'settings',
      label: 'Settings & Packages',
      icon: Settings,
      defaultHref: '/admin/packages',
      requiredPermission: isSalesOrAbove,
      children: [
        { id: 'settings-packages', label: 'Package Builder & Catalog', href: '/admin/packages' },
        { id: 'settings-users', label: 'Team Members', href: '/admin/users', requiredPermission: canSeeUsers },
        { id: 'settings-security', label: 'Security & Sessions', href: '/admin/settings/security', requiredPermission: isSuperAdmin },
        { id: 'settings-roles', label: 'Roles & Permissions', href: '/admin/settings/roles', requiredPermission: isSuperAdmin },
        { id: 'settings-profile', label: 'Business Profile', href: '/admin/settings/profile', requiredPermission: isAdminOrAbove },
        { id: 'settings-email', label: 'Email Configuration', href: '/admin/settings/email', requiredPermission: isAdminOrAbove },
        { id: 'settings-whatsapp', label: 'WhatsApp Configuration', href: '/admin/settings/whatsapp', requiredPermission: isAdminOrAbove },
        { id: 'settings-sheets', label: 'Google Sheets Integration', href: '/admin/google-sheets', requiredPermission: isAdminOrAbove },
        { id: 'settings-dedup', label: 'Customer Deduplication', href: '/admin/deduplication', requiredPermission: canSeeMerge },
        { id: 'settings-audit', label: 'System Activity Logs', href: '/admin/audit-logs', requiredPermission: canSeeAudit },
      ],
    },
  ];

  const categories: NavCategory[] = rawCategories
    .filter((cat) => cat.requiredPermission !== false)
    .map((cat) => ({
      ...cat,
      children: cat.children.filter((child) => child.requiredPermission !== false),
    }))
    .filter((cat) => cat.children.length > 0);

  const { activeItemId, activeCategoryId } = resolveActiveAdminNav(
    categories,
    pathname,
    searchParams
  );

  // State to track expanded category IDs — initialize with only the active category
  const [expandedCategories, setExpandedCategories] = useState<Record<string, boolean>>(() =>
    activeCategoryId ? { [activeCategoryId]: true } : { overview: true }
  );

  // Automatically expand the category containing the active route on navigation
  useEffect(() => {
    if (activeCategoryId) {
      setExpandedCategories((prev) =>
        prev[activeCategoryId] ? prev : { ...prev, [activeCategoryId]: true }
      );
    }
  }, [activeCategoryId]);

  const toggleCategory = (categoryId: string) => {
    setExpandedCategories((prev) => ({
      ...prev,
      [categoryId]: !prev[categoryId],
    }));
  };

  const sidebarContent = (
    <div className="flex flex-col h-full bg-[#FFFFFF] text-[#172B45] select-none border-r border-[#E5E8ED]">
      {/* Branding Header */}
      <div className="h-16 px-4 border-b border-[#E5E8ED] flex items-center justify-between shrink-0 bg-[#FFFFFF]">
        <Link
          href="/admin"
          onClick={onCloseMobile}
          className="flex items-center gap-2.5 min-w-0 group"
          aria-label="Varni Holidays Admin Portal"
        >
          {collapsed ? (
            <div className="w-8 h-8 flex items-center justify-center overflow-hidden shrink-0">
              <Image
                src="/logo.webp"
                alt="Varni Holidays"
                width={32}
                height={32}
                priority
                className="w-8 h-8 object-contain object-left"
              />
            </div>
          ) : (
            <Image
              src="/logo.webp"
              alt="Varni Holidays"
              width={160}
              height={88}
              priority
              className="h-8 w-auto object-contain transition-transform group-hover:scale-102"
            />
          )}
        </Link>

        {/* Desktop Collapse Toggle */}
        <button
          onClick={onToggleCollapse}
          className="hidden lg:flex w-6 h-6 items-center justify-center text-[#718096] hover:text-[#153650] hover:bg-[#F4F6F9] rounded-none border border-[#E5E8ED] transition-colors"
          title={collapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
          aria-label="Toggle sidebar"
        >
          {collapsed ? <ChevronRight size={14} /> : <ChevronLeft size={14} />}
        </button>
      </div>

      {/* Navigation Tree */}
      <div className="flex-1 overflow-y-auto px-2 py-3 space-y-1.5 crm-scrollbar">
        {categories.map((category) => {
          const isExpanded = !!expandedCategories[category.id];
          const hasActiveChild = activeCategoryId === category.id;
          const Icon = category.icon;

          if (collapsed) {
            // Compact Mode: Click navigates to defaultHref, hover tooltip
            return (
              <Link
                key={category.id}
                href={category.defaultHref}
                onClick={onCloseMobile}
                title={category.label}
                className={`flex items-center justify-center w-10 h-10 mx-auto rounded-none transition-colors ${
                  hasActiveChild
                    ? 'bg-[#153650] text-[#E9B95E]'
                    : 'text-[#667085] hover:bg-[#F4F6F9] hover:text-[#153650]'
                }`}
              >
                <Icon size={18} />
              </Link>
            );
          }

          return (
            <div key={category.id} className="space-y-0.5">
              {/* Category Parent Button with Dropdown Chevron */}
              <button
                type="button"
                onClick={() => toggleCategory(category.id)}
                className={`w-full flex items-center justify-between px-2.5 py-2 text-xs font-bold uppercase tracking-wider rounded-none transition-colors border-l-2 ${
                  hasActiveChild
                    ? 'text-[#153650] bg-[#F7F8FA] border-[#24689B]'
                    : 'text-[#667085] hover:text-[#153650] hover:bg-[#FAFBFD] border-transparent'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <Icon
                    size={16}
                    className={`shrink-0 ${
                      hasActiveChild ? 'text-[#24689B]' : 'text-[#718096]'
                    }`}
                  />
                  <span className="truncate">{category.label}</span>
                </div>
                <div className="text-[#718096] shrink-0 ml-1">
                  {isExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                </div>
              </button>

              {/* Expandable Children */}
              {isExpanded && (
                <div className="pl-6 pr-1 py-0.5 space-y-0.5 border-l border-[#E5E8ED] ml-4">
                  {category.children.map((child) => {
                    const active = activeItemId === child.id;
                    return (
                      <Link
                        key={child.id}
                        href={child.href}
                        onClick={onCloseMobile}
                        className={`block px-2.5 py-2 text-xs font-medium rounded-none transition-colors ${
                          active
                            ? 'bg-[#153650] text-[#FFFFFF] font-semibold border-l-2 border-[#E9B95E]'
                            : 'text-[#4A5568] hover:text-[#153650] hover:bg-[#F4F6F9]'
                        }`}
                      >
                        <span className="truncate block">{child.label}</span>
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Mountain Landscape Graphic & Office Profile Footer */}
      <div className="p-3 border-t border-[#E5E8ED] bg-[#FAFBFD] shrink-0 relative overflow-hidden">
        {!collapsed && (
          <div className="relative z-10 mb-2">
            <div className="flex items-center justify-between text-[11px] font-semibold text-[#153650]">
              <span className="flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 bg-[#168653] inline-block" />
                <span>Anand HQ Desk</span>
              </span>
              <span className="text-[10px] text-[#718096] font-mono">v2.0</span>
            </div>
            <p className="text-[10px] text-[#718096] mt-0.5 truncate">
              {currentUser.role.replace('_', ' ')}: {currentUser.fullName}
            </p>
          </div>
        )}

        {/* Mountain Landscape Decorative Vector */}
        <div className="w-full h-7 opacity-35 overflow-hidden pointer-events-none mt-1">
          <svg
            viewBox="0 0 200 35"
            className="w-full h-full text-[#94A3B8]"
            fill="none"
            preserveAspectRatio="none"
          >
            <path
              d="M0,28 L25,14 L50,22 L80,9 L110,18 L140,6 L165,16 L200,8 L200,35 L0,35 Z"
              fill="currentColor"
              fillOpacity="0.3"
            />
            <path
              d="M0,32 L35,22 L65,27 L95,17 L130,24 L155,13 L180,20 L200,15 L200,35 L0,35 Z"
              fill="currentColor"
              fillOpacity="0.5"
            />
            <polyline
              points="0,28 25,14 50,22 80,9 110,18 140,6 165,16 200,8"
              stroke="#24689B"
              strokeWidth="0.8"
              fill="none"
              strokeOpacity="0.6"
            />
          </svg>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Sidebar */}
      <aside
        className={`hidden lg:block shrink-0 h-screen transition-all duration-200 z-30 ${
          collapsed ? 'w-[64px]' : 'w-64'
        }`}
      >
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-[#153650]/40 backdrop-blur-xs transition-opacity animate-in fade-in"
            onClick={onCloseMobile}
          />
          <div className="relative w-64 max-w-[85vw] h-full shadow-2xl z-10 animate-in slide-in-from-left duration-200">
            {sidebarContent}
          </div>
        </div>
      )}
    </>
  );
}
