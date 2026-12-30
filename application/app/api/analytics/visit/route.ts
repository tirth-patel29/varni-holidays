import { NextRequest, NextResponse } from 'next/server';
import { randomUUID } from 'node:crypto';
import prisma from '@/lib/prisma';

export const dynamic = 'force-dynamic';

const VISITOR_COOKIE_NAME = 'vh_visitor_sid';
const SESSION_TIMEOUT_MS = 30 * 60 * 1000; // 30-minute inactivity timeout

const BOT_UA_REGEX =
  /bot|crawler|spider|slurp|bingpreview|facebookexternalhit|whatsapp|lighthouse|pagespeed|pingdom|uptime|headless|puppeteer|playwright|python-requests|curl|wget|axios|node-fetch|go-http-client|ahrefs|semrush|mj12bot|dotbot|yandex|baidu|duckduckbot/i;

export async function POST(req: NextRequest) {
  try {
    const userAgent = (req.headers.get('user-agent') || '').trim();
    if (!userAgent || BOT_UA_REGEX.test(userAgent)) {
      return NextResponse.json({ ok: true, counted: false });
    }

    let pathname = '/';
    try {
      const body = await req.json().catch(() => null);
      if (body && typeof body.path === 'string') {
        pathname = body.path;
      }
    } catch {
      // Ignore malformed body
    }

    if (
      pathname.startsWith('/admin') ||
      pathname.startsWith('/employee') ||
      pathname.startsWith('/api')
    ) {
      return NextResponse.json({ ok: true, counted: false });
    }

    const existingSid = req.cookies.get(VISITOR_COOKIE_NAME)?.value?.trim();
    const now = new Date();
    const nextExpiry = new Date(now.getTime() + SESSION_TIMEOUT_MS);

    const result = await prisma.$transaction(async (tx) => {
      if (existingSid) {
        const activeSession = await tx.siteVisitSession.findUnique({
          where: { sessionToken: existingSid },
          select: { id: true, expiresAt: true },
        });

        if (activeSession && activeSession.expiresAt > now) {
          await tx.siteVisitSession.update({
            where: { id: activeSession.id },
            data: { expiresAt: nextExpiry, lastActiveAt: now },
          });
          return { counted: false, sessionToken: existingSid };
        }
      }

      const freshToken = randomUUID();
      await tx.siteVisitSession.create({
        data: {
          sessionToken: freshToken,
          startedAt: now,
          lastActiveAt: now,
          expiresAt: nextExpiry,
        },
      });

      await tx.siteVisitorCounter.upsert({
        where: { id: 'global' },
        create: { id: 'global', totalVisits: 1 },
        update: { totalVisits: { increment: 1 } },
      });

      return { counted: true, sessionToken: freshToken };
    });

    // Probabilistic cleanup of expired sessions to keep table compact
    if (result.counted && Math.random() < 0.05) {
      prisma.siteVisitSession
        .deleteMany({ where: { expiresAt: { lt: now } } })
        .catch(() => {});
    }

    const res = NextResponse.json({ ok: true, counted: result.counted });
    res.cookies.set(VISITOR_COOKIE_NAME, result.sessionToken, {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      maxAge: Math.floor(SESSION_TIMEOUT_MS / 1000),
      secure: process.env.NODE_ENV === 'production',
    });

    return res;
  } catch (err: any) {
    console.warn('[VisitorTrack] non-fatal error:', err?.message || err);
    return NextResponse.json({ ok: false, counted: false }, { status: 200 });
  }
}
