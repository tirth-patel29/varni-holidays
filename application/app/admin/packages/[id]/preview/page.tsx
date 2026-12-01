import React from 'react';
import { notFound } from 'next/navigation';
import { requirePermission } from '@/lib/auth/rbac';
import { getAdminPackageById } from '@/lib/packages/package-service';
import UniversalPackageDetailView from '@/components/packages/UniversalPackageDetailView';

export const dynamic = 'force-dynamic';

export default async function PreviewPackagePage({ params }: { params: { id: string } }) {
  await requirePermission('packages.view');
  const pkg = await getAdminPackageById(params.id);
  if (!pkg) notFound();
  return <UniversalPackageDetailView pkg={pkg} isAdminPreview={true} />;
}
