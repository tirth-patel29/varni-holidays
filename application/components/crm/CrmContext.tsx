'use client';

import React, { createContext, useContext, useState, useEffect } from 'react';
import { UserSession } from '@/lib/auth/types';
import { getCurrentAuthUserAction } from '@/app/actions/auth';
import { getActiveStaffUsersAction } from '@/app/actions/crm-unified';
import { clearUserCrmCache } from '@/lib/crm/client-cache';

export interface StaffMember {
  id: string;
  email: string;
  fullName: string;
  phone: string;
  role: string;
  avatarUrl: string;
}

export interface InitialAuthUser {
  id: string;
  email: string;
  fullName: string;
  role: string;
  phone?: string | null;
  avatarUrl?: string | null;
  status?: string;
  twoFactorEnabled?: boolean;
  permissions: string[];
  isSuperAdmin: boolean;
  isAdmin: boolean;
}

interface CrmContextType {
  currentUser: UserSession;
  allUsers: StaffMember[];
  setCurrentUserId: (id: string) => void;
  staffLoading: boolean;
  staffError: string | null;
  refreshStaff: () => Promise<void>;
  isSuperAdmin: boolean;
  isAdmin: boolean;
  hasServiceAccess: (service: 'FLIGHT' | 'PACKAGE' | 'VISA' | 'GENERAL') => boolean;
}

const DEFAULT_FALLBACK_USER: UserSession = {
  id: '',
  email: '',
  fullName: 'Authenticating...',
  role: 'SALES_EXECUTIVE',
  servicePermissions: ['FLIGHT', 'PACKAGE', 'VISA', 'GENERAL'],
  canViewSupplierCosts: false,
  canApprovePricing: false,
  canMergeCustomers: false,
  canManageUsers: false,
  canViewAuditLogs: false,
};

function mapAuthUserToSession(authRes: InitialAuthUser): UserSession {
  return {
    id: authRes.id,
    email: authRes.email,
    fullName: authRes.fullName,
    role: authRes.role as any,
    phone: authRes.phone || '',
    avatarUrl: authRes.avatarUrl || '',
    servicePermissions: ['FLIGHT', 'PACKAGE', 'VISA', 'GENERAL', 'CUSTOM_HOLIDAY', 'TRAVEL_INSURANCE'],
    canViewSupplierCosts: authRes.isSuperAdmin || authRes.role === 'ADMIN',
    canApprovePricing: authRes.isSuperAdmin,
    canMergeCustomers: authRes.isSuperAdmin || authRes.role === 'ADMIN',
    canManageUsers: authRes.isSuperAdmin,
    canViewAuditLogs: authRes.isSuperAdmin || authRes.permissions.includes('audit_logs.view'),
  };
}

const CrmContext = createContext<CrmContextType | undefined>(undefined);

export function CrmProvider({
  children,
  initialAuthUser = null,
  initialStaffList = [],
}: {
  children: React.ReactNode;
  initialAuthUser?: InitialAuthUser | null;
  initialStaffList?: StaffMember[];
}) {
  const [currentUser, setCurrentUser] = useState<UserSession>(() =>
    initialAuthUser ? mapAuthUserToSession(initialAuthUser) : DEFAULT_FALLBACK_USER
  );
  const [allUsers, setAllUsers] = useState<StaffMember[]>(initialStaffList);
  const [staffLoading, setStaffLoading] = useState(
    !(initialAuthUser && initialStaffList.length > 0)
  );
  const [staffError, setStaffError] = useState<string | null>(null);

  const loadStaffList = async () => {
    setStaffLoading(true);
    setStaffError(null);
    try {
      const staffRes = await getActiveStaffUsersAction();
      if (staffRes.success && Array.isArray(staffRes.data)) {
        setAllUsers(staffRes.data);
      } else {
        setStaffError(staffRes.error || 'Unable to load assignable staff');
      }
    } catch (err: any) {
      setStaffError(err?.message || 'Unable to load assignable staff');
    } finally {
      setStaffLoading(false);
    }
  };

  useEffect(() => {
    // Sync state if SSR props arrive/update
    if (initialAuthUser) {
      setCurrentUser(mapAuthUserToSession(initialAuthUser));
    }
    if (initialStaffList.length > 0) {
      setAllUsers(initialStaffList);
      setStaffLoading(false);
      setStaffError(null);
    }
  }, [initialAuthUser, initialStaffList]);

  useEffect(() => {
    // Skip redundant client Server Actions if SSR already provided authenticated user & staff
    if (initialAuthUser && initialStaffList.length > 0) {
      return;
    }

    let active = true;
    async function loadAuth() {
      const [authRes, staffRes] = await Promise.all([
        initialAuthUser ? Promise.resolve(initialAuthUser) : getCurrentAuthUserAction().catch(() => null),
        initialStaffList.length > 0
          ? Promise.resolve({ success: true, data: initialStaffList })
          : getActiveStaffUsersAction().catch((err: any) => ({ success: false, error: err?.message, data: [] })),
      ]);

      if (!active) return;

      if (authRes) {
        setCurrentUser((prev) => {
          if (prev.id && prev.id !== authRes.id) {
            clearUserCrmCache(prev.id);
          }
          return mapAuthUserToSession(authRes);
        });
      }

      if (staffRes.success && Array.isArray(staffRes.data)) {
        setAllUsers(staffRes.data);
        setStaffError(null);
      } else {
        setStaffError((staffRes as any)?.error || 'Unable to load assignable staff');
      }
      setStaffLoading(false);
    }
    loadAuth();
    return () => {
      active = false;
    };
  }, [initialAuthUser, initialStaffList]);

  const isSuperAdmin = currentUser.role === 'OWNER' || (currentUser.role as any) === 'SUPER_ADMIN';
  const isAdmin = isSuperAdmin || currentUser.role === 'ADMIN';

  const setCurrentUserId = (id: string) => {
    const found = allUsers.find((u) => u.id === id);
    if (found) {
      setCurrentUser((prev) => ({
        ...prev,
        id: found.id,
        email: found.email,
        fullName: found.fullName,
        role: found.role as any,
      }));
    }
  };

  const hasServiceAccess = (_service: 'FLIGHT' | 'PACKAGE' | 'VISA' | 'GENERAL') => {
    return true;
  };

  return (
    <CrmContext.Provider
      value={{
        currentUser,
        allUsers,
        setCurrentUserId,
        staffLoading,
        staffError,
        refreshStaff: loadStaffList,
        isSuperAdmin,
        isAdmin,
        hasServiceAccess,
      }}
    >
      {children}
    </CrmContext.Provider>
  );
}

export function useCrm() {
  const ctx = useContext(CrmContext);
  if (!ctx) {
    throw new Error('useCrm must be used within a CrmProvider');
  }
  return ctx;
}
