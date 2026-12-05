'use client';

import React, { createContext, useContext, useState, useEffect } from 'react';
import { UserSession } from '@/lib/auth/types';
import { getCurrentAuthUserAction } from '@/app/actions/auth';
import { getActiveStaffUsersAction } from '@/app/actions/crm-unified';
import { clearUserCrmCache } from '@/lib/crm/client-cache';

interface CrmContextType {
  currentUser: UserSession;
  allUsers: Array<{
    id: string;
    email: string;
    fullName: string;
    phone: string;
    role: string;
    avatarUrl: string;
  }>;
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

const CrmContext = createContext<CrmContextType | undefined>(undefined);

export function CrmProvider({ children }: { children: React.ReactNode }) {
  const [currentUser, setCurrentUser] = useState<UserSession>(DEFAULT_FALLBACK_USER);
  const [allUsers, setAllUsers] = useState<Array<{
    id: string;
    email: string;
    fullName: string;
    phone: string;
    role: string;
    avatarUrl: string;
  }>>([]);
  const [staffLoading, setStaffLoading] = useState(true);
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
    let active = true;
    async function loadAuth() {
      const [authRes, staffRes] = await Promise.all([
        getCurrentAuthUserAction().catch(() => null),
        getActiveStaffUsersAction().catch((err: any) => ({ success: false, error: err?.message, data: [] })),
      ]);

      if (!active) return;

      if (authRes) {
        setCurrentUser((prev) => {
          if (prev.id && prev.id !== authRes.id) {
            clearUserCrmCache(prev.id);
          }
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
  }, []);

  const isSuperAdmin = currentUser.role === 'OWNER' || (currentUser.role as any) === 'SUPER_ADMIN';
  const isAdmin = isSuperAdmin || currentUser.role === 'ADMIN';

  const hasServiceAccess = (service: 'FLIGHT' | 'PACKAGE' | 'VISA' | 'GENERAL') => {
    if (isSuperAdmin || currentUser.role === 'MANAGER') return true;
    return currentUser.servicePermissions.includes(service);
  };

  return (
    <CrmContext.Provider
      value={{
        currentUser,
        allUsers,
        setCurrentUserId: () => {},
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
  const context = useContext(CrmContext);
  if (!context) {
    throw new Error('useCrm must be used within a CrmProvider');
  }
  return context;
}

