import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getSessionUser, hasPermission } from '@/lib/auth/rbac';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const user = await getSessionUser();
    if (!user) return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    if (user.role !== 'SUPER_ADMIN' && !hasPermission(user.permissions, 'leads.view')) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const canSeeAll = ['SUPER_ADMIN', 'ADMIN', 'SALES'].includes(user.role);
    const where = canSeeAll
      ? {}
      : { OR: [{ assignedUserId: user.id }, { assignedUserId: null }] };

    const items = await prisma.adminNotification.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: 25,
      include: {
        reads: {
          where: { userId: user.id },
          select: { readAt: true },
        },
      },
    });

    const notifications = items.map((n) => ({
      id: n.id,
      leadId: n.leadId,
      referenceId: n.referenceId,
      serviceType: n.serviceType,
      contactName: n.contactName,
      createdAt: n.createdAt.toISOString(),
      isRead: n.reads.length > 0,
    }));

    const unreadCount = notifications.filter((n) => !n.isRead).length;
    return NextResponse.json({ notifications, unreadCount });
  } catch (err) {
    console.error('[Notifications GET Error]:', err);
    return NextResponse.json({ error: 'Failed to load notifications' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getSessionUser();
    if (!user) return NextResponse.json({ error: 'Authentication required' }, { status: 401 });

    const body = await req.json();
    if (body?.markAll) {
      const canSeeAll = ['SUPER_ADMIN', 'ADMIN', 'SALES'].includes(user.role);
      const recent = await prisma.adminNotification.findMany({
        where: canSeeAll ? {} : { OR: [{ assignedUserId: user.id }, { assignedUserId: null }] },
        orderBy: { createdAt: 'desc' },
        take: 50,
        select: { id: true },
      });
      if (recent.length > 0) {
        await prisma.adminNotificationRead.createMany({
          data: recent.map((n) => ({ notificationId: n.id, userId: user.id })),
          skipDuplicates: true,
        });
      }
      return NextResponse.json({ success: true });
    }

    if (body?.notificationId) {
      await prisma.adminNotificationRead.upsert({
        where: {
          notificationId_userId: {
            notificationId: String(body.notificationId),
            userId: user.id,
          },
        },
        update: {},
        create: {
          notificationId: String(body.notificationId),
          userId: user.id,
        },
      });
      return NextResponse.json({ success: true });
    }

    return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
  } catch (err) {
    console.error('[Notifications POST Error]:', err);
    return NextResponse.json({ error: 'Failed to update notifications' }, { status: 500 });
  }
}
