export type UserRoleCode =
  | 'OWNER'
  | 'SUPER_ADMIN'
  | 'ADMIN'
  | 'SALES'
  | 'TRAVEL_SPECIALIST';

export type LegacyOrCanonicalRoleCode =
  | UserRoleCode
  | 'OWNER'
  | 'MANAGER'
  | 'FLIGHTS_AGENT'
  | 'PACKAGES_AGENT'
  | 'VISA_AGENT'
  | 'ACCOUNTANT'
  | 'OPERATIONS'
  | 'SALES_MANAGER'
  | 'SALES_EXECUTIVE'
  | 'OPERATIONS_MANAGER'
  | 'OPERATIONS_EXECUTIVE';

export type ServiceTypeCode = 'FLIGHT' | 'PACKAGE' | 'VISA' | 'GENERAL' | 'CUSTOM_HOLIDAY' | 'TRAVEL_INSURANCE';

export type PipelineStageCode =
  | 'NEW'
  | 'CONTACTED'
  | 'QUOTED'
  | 'NEGOTIATION'
  | 'WON'
  | 'LOST'
  | 'REQUESTS'
  | 'GENERAL'
  | 'PRIORITY'
  | 'CONVERTED'
  | 'CLOSED';

export type PriorityLevelCode = 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';

export interface UserSession {
  id: string;
  email: string;
  fullName: string;
  role: UserRoleCode;
  phone?: string;
  avatarUrl?: string;
  servicePermissions: ServiceTypeCode[];
  canViewSupplierCosts: boolean;
  canApprovePricing: boolean;
  canMergeCustomers: boolean;
  canManageUsers: boolean;
  canViewAuditLogs: boolean;
}

