import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getSessionUser, hasPermission } from '@/lib/auth/rbac';
import { maskEmailAddress, maskPhoneNumber } from '@/lib/security/travel-doc-crypto';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }

    const canSearch =
      user.role === 'SUPER_ADMIN' ||
      hasPermission(user.permissions, 'customers.view') ||
      hasPermission(user.permissions, 'leads.view');

    if (!canSearch) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const q = (req.nextUrl.searchParams.get('q') || '').trim();
    if (q.length < 2) {
      return NextResponse.json({ customers: [] });
    }

    const digitsOnly = q.replace(/\D/g, '');
    const orConditions: any[] = [
      { fullName: { contains: q, mode: 'insensitive' } },
      { email: { contains: q, mode: 'insensitive' } },
      { phoneNumber: { contains: q } },
    ];
    if (digitsOnly.length >= 3) {
      orConditions.push({ normalizedPhone: { contains: digitsOnly } });
      orConditions.push({ phoneNumber: { contains: digitsOnly } });
    }

    const rows = await prisma.customer.findMany({
      where: {
        isDeleted: false,
        OR: orConditions,
      },
      select: {
        id: true,
        fullName: true,
        email: true,
        phoneCountryCode: true,
        phoneNumber: true,
        city: true,
        preferredAirlines: true,
        preferredCabinClass: true,
        preferredSeat: true,
        windowOrAisle: true,
        mealPreference: true,
        specialAssistance: true,
        wheelchairRequired: true,
        frequentFlyerAirline: true,
        frequentFlyerNumber: true,
      },
      orderBy: { updatedAt: 'desc' },
      take: 10,
    });

    // Never expose passport numbers, PAN, or encrypted travel documents in search suggestions
    const customers = rows.map((c) => ({
      id: c.id,
      fullName: c.fullName,
      email: c.email || '',
      maskedEmail: maskEmailAddress(c.email),
      phoneCountryCode: c.phoneCountryCode || '+91',
      phoneNumber: c.phoneNumber,
      maskedPhone: maskPhoneNumber(c.phoneCountryCode, c.phoneNumber),
      city: c.city || '',
      preferredAirlines: c.preferredAirlines || '',
      preferredCabinClass: c.preferredCabinClass || '',
      preferredSeat: c.preferredSeat || '',
      windowOrAisle: c.windowOrAisle || '',
      mealPreference: c.mealPreference || '',
      specialAssistance: c.specialAssistance || '',
      wheelchairRequired: Boolean(c.wheelchairRequired),
      frequentFlyerAirline: c.frequentFlyerAirline || '',
      frequentFlyerNumber: c.frequentFlyerNumber || '',
    }));

    return NextResponse.json({ customers });
  } catch (err) {
    console.error('[CustomerQuickSearch API Error]:', err);
    return NextResponse.json({ error: 'Search failed' }, { status: 500 });
  }
}
