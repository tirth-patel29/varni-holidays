import { NextRequest } from 'next/server';
import prisma from '@/lib/prisma';
import { getSessionUser, hasPermission } from '@/lib/auth/rbac';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) {
    return new Response('Unauthorized', { status: 401 });
  }
  if (user.role !== 'SUPER_ADMIN' && !hasPermission(user.permissions, 'leads.view')) {
    return new Response('Forbidden', { status: 403 });
  }

  const canSeeAll = ['SUPER_ADMIN', 'ADMIN', 'SALES'].includes(user.role);
  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    start(controller) {
      let lastChecked = new Date();
      let closed = false;

      const sendEvent = (event: string, data: any) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
        } catch {
          closed = true;
        }
      };

      sendEvent('connected', { ok: true, serverTime: lastChecked.toISOString() });

      const pollInterval = setInterval(async () => {
        if (closed) return;
        try {
          const fresh = await prisma.adminNotification.findMany({
            where: {
              createdAt: { gt: lastChecked },
              ...(canSeeAll ? {} : { OR: [{ assignedUserId: user.id }, { assignedUserId: null }] }),
            },
            orderBy: { createdAt: 'asc' },
            take: 10,
          });

          if (fresh.length > 0) {
            lastChecked = fresh[fresh.length - 1].createdAt;
            for (const item of fresh) {
              sendEvent('new_enquiry', {
                id: item.id,
                leadId: item.leadId,
                referenceId: item.referenceId,
                serviceType: item.serviceType,
                contactName: item.contactName,
                createdAt: item.createdAt.toISOString(),
                isRead: false,
              });
            }
          }
        } catch {
          // Keep stream alive across transient pool hiccups
        }
      }, 3000);

      const heartbeatInterval = setInterval(() => {
        sendEvent('heartbeat', { ts: Date.now() });
      }, 20000);

      req.signal.addEventListener('abort', () => {
        closed = true;
        clearInterval(pollInterval);
        clearInterval(heartbeatInterval);
        try {
          controller.close();
        } catch {
          // Ignore already closed stream
        }
      });
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
    },
  });
}
