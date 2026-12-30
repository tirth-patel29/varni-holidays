import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getSessionUser } from '@/lib/auth/rbac';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }

    const counter = await prisma.siteVisitorCounter.findUnique({
      where: { id: 'global' },
      select: { totalVisits: true, updatedAt: true },
    });

    return NextResponse.json({
      success: true,
      totalVisits: counter?.totalVisits ?? 0,
      updatedAt: counter?.updatedAt ?? null,
    });
  } catch (err: any) {
    console.error('[GET /api/admin/visitors error]:', err?.message || err);
    return NextResponse.json({ error: 'Failed to load visitor count' }, { status: 500 });
  }
}
