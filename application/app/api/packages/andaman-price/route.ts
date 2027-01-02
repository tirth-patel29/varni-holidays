import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSessionUser } from '@/lib/auth/rbac';
import {
  ANDAMAN_DEFAULT_MAX_PAX,
  ANDAMAN_PRICING_MATRIX,
  calculateAndamanQuotation,
  type AndamanHotelCategoryId,
  type AndamanItineraryId,
  type AndamanRateRow,
} from '@/lib/pricing/andaman';

export const ANDAMAN_CONFIG_SETTING_KEY = 'ANDAMAN_BOOKING_CONFIG';

export interface AndamanAdminConfig {
  maxPaxLimit: number;
  matrixOverride?: Partial<
    Record<AndamanItineraryId, Partial<Record<AndamanHotelCategoryId, AndamanRateRow>>>
  >;
}

export async function getAndamanAdminConfig(): Promise<AndamanAdminConfig> {
  try {
    const row = await prisma.systemSetting.findUnique({
      where: { key: ANDAMAN_CONFIG_SETTING_KEY },
    });
    if (row?.value) {
      const parsed = JSON.parse(row.value) as Partial<AndamanAdminConfig>;
      return {
        maxPaxLimit: Math.max(1, Number(parsed.maxPaxLimit) || ANDAMAN_DEFAULT_MAX_PAX),
        matrixOverride: parsed.matrixOverride,
      };
    }
  } catch {
    // fallback
  }
  return { maxPaxLimit: ANDAMAN_DEFAULT_MAX_PAX };
}

export async function GET() {
  const cfg = await getAndamanAdminConfig();
  return NextResponse.json({
    success: true,
    maxPaxLimit: cfg.maxPaxLimit,
    matrix: cfg.matrixOverride || ANDAMAN_PRICING_MATRIX,
  });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();

    // Admin matrix/restriction update mode
    if (body?.action === 'UPDATE_ADMIN_CONFIG') {
      const user = await getSessionUser();
      if (!user || !['OWNER', 'SUPER_ADMIN', 'ADMIN'].includes(user.role)) {
        return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 403 });
      }
      const nextCfg: AndamanAdminConfig = {
        maxPaxLimit: Math.max(1, Math.min(40, Math.trunc(Number(body.maxPaxLimit) || ANDAMAN_DEFAULT_MAX_PAX))),
        matrixOverride: body.matrixOverride,
      };
      await prisma.systemSetting.upsert({
        where: { key: ANDAMAN_CONFIG_SETTING_KEY },
        update: {
          value: JSON.stringify(nextCfg),
          description: 'Andaman Winter Ready Packages configurable booking limits & rate matrix overrides',
        },
        create: {
          key: ANDAMAN_CONFIG_SETTING_KEY,
          value: JSON.stringify(nextCfg),
          description: 'Andaman Winter Ready Packages configurable booking limits & rate matrix overrides',
        },
      });
      return NextResponse.json({ success: true, config: nextCfg });
    }

    const cfg = await getAndamanAdminConfig();
    const quote = calculateAndamanQuotation(
      {
        itineraryId: body?.itineraryId,
        hotelCategoryId: body?.hotelCategoryId,
        adultsCount: body?.adultsCount,
        childrenWithBedCount: body?.childrenWithBedCount,
        childrenNoBedCount: body?.childrenNoBedCount,
        infantsCount: body?.infantsCount,
        childAges: body?.childAges,
        travelDate: body?.travelDate,
        maxPaxLimit: cfg.maxPaxLimit,
      },
      cfg.matrixOverride
    );

    return NextResponse.json({ success: true, quote });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Failed to calculate Andaman pricing' },
      { status: 400 }
    );
  }
}
