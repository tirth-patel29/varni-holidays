import { NextResponse } from 'next/server';
import { crmRepo } from '@/lib/crm/store';
import { getSessionUser, hasPermission } from '@/lib/auth/rbac';

export const dynamic = 'force-dynamic';

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  if (
    user.role !== 'OWNER' &&
    user.role !== 'SUPER_ADMIN' &&
    !hasPermission(user.permissions, 'customers.view')
  ) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const logs = crmRepo.getCommunicationLogs();
  return NextResponse.json({ success: true, logs });
}
