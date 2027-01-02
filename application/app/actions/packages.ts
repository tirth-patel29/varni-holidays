'use server';

import {
  revalidatePath
} from "next/cache";
import { requirePermission } from '@/lib/auth/rbac';
import { ensureNewPackagesInDb } from '@/lib/packages/new-packages-db-sync';
import {
  duplicatePackage,
  getAdminPackageById,
  listAdminPackages,
  publishPackage,
  savePackageDraft,
  setPackageStatus,
} from '@/lib/packages/package-service';

export async function listAdminPackagesAction(filters?: {
  status?: string;
  category?: string;
  search?: string;
}) {
  try {
    await requirePermission('packages.view');
    await ensureNewPackagesInDb();
    const data = await listAdminPackages(filters);
    return { success: true, ...data };
  } catch (err: any) {
    return {
      success: false,
      error: err?.message || 'Unauthorized or failed to load packages',
      packages: [],
      counts: { total: 0, published: 0, draft: 0, unpublished: 0, archived: 0 },
    };
  }
}

export async function getAdminPackageByIdAction(id: string) {
  try {
    await requirePermission('packages.view');
    const pkg = await getAdminPackageById(id);
    if (!pkg) return { success: false, error: 'Package not found' };
    return { success: true, package: pkg };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Unauthorized' };
  }
}

export async function savePackageDraftAction(input: unknown) {
  try {
    const staff = await requirePermission('packages.manage');
    const res = await savePackageDraft(input, staff.id);
    if (res.success && res.package) {
      revalidatePath('/admin/packages');
      revalidatePath('/packages');
      revalidatePath(`/packages/${res.package.slug}`);
    }
    return res;
  } catch (err: any) {
    return { success: false, package: undefined, error: err?.message || 'Failed to save package draft' };
  }
}

export async function publishPackageAction(id: string) {
  try {
    const staff = await requirePermission('packages.manage');
    const res = await publishPackage(id, staff.id);
    if (res.success && res.package) {
      revalidatePath('/admin/packages');
      revalidatePath('/packages');
      revalidatePath(`/packages/${res.package.slug}`);
    }
    return res;
  } catch (err: any) {
    return { success: false, package: undefined, errors: [err?.message || 'Failed to publish package'] };
  }
}

export async function unpublishPackageAction(id: string) {
  try {
    const staff = await requirePermission('packages.manage');
    const res = await setPackageStatus(id, 'UNPUBLISHED', staff.id);
    if (res.success && res.package) {
      revalidatePath('/admin/packages');
      revalidatePath('/packages');
      revalidatePath(`/packages/${res.package.slug}`);
    }
    return res;
  } catch (err: any) {
    return { success: false, error: err?.message || 'Failed to unpublish package' };
  }
}

export async function archivePackageAction(id: string) {
  try {
    const staff = await requirePermission('packages.manage');
    const res = await setPackageStatus(id, 'ARCHIVED', staff.id);
    if (res.success && res.package) {
      revalidatePath('/admin/packages');
      revalidatePath('/packages');
      revalidatePath(`/packages/${res.package.slug}`);
    }
    return res;
  } catch (err: any) {
    return { success: false, error: err?.message || 'Failed to archive package' };
  }
}

export async function duplicatePackageAction(id: string) {
  try {
    const staff = await requirePermission('packages.manage');
    const res = await duplicatePackage(id, staff.id);
    if (res.success) {
      revalidatePath('/admin/packages');
    }
    return res;
  } catch (err: any) {
    return { success: false, error: err?.message || 'Failed to duplicate package' };
  }
}
