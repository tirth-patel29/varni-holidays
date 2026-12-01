import React from 'react';
import { requirePermission } from '@/lib/auth/rbac';
import PackageBuilderWizard from '@/components/admin/packages/PackageBuilderWizard';

export const dynamic = 'force-dynamic';

export default async function NewPackagePage() {
  await requirePermission('packages.manage');
  return <PackageBuilderWizard />;
}
