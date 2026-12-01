import React from 'react';
import { notFound } from 'next/navigation';
import { requirePermission } from '@/lib/auth/rbac';
import { getAdminPackageById } from '@/lib/packages/package-service';
import PackageBuilderWizard from '@/components/admin/packages/PackageBuilderWizard';

export const dynamic = 'force-dynamic';

export default async function EditPackagePage({ params }: { params: { id: string } }) {
  await requirePermission('packages.manage');
  const pkg = await getAdminPackageById(params.id);
  if (!pkg) notFound();
  return <PackageBuilderWizard initialData={pkg} />;
}
