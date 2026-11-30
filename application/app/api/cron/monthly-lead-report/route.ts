import { NextRequest, NextResponse } from 'next/server';
import { verifyCronRequest } from '@/lib/auth/cron';
import { generateAndSendMonthlyLeadReport } from '@/lib/reports/monthly-lead-report';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const auth = verifyCronRequest(request);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error || 'Unauthorized' }, { status: auth.status });
  }

  const force = request.nextUrl.searchParams.get('force') === 'true';

  try {
    const result = await generateAndSendMonthlyLeadReport({ force });

    if (!result.success && !result.skippedDuplicate) {
      return NextResponse.json(result, { status: 500 });
    }

    return NextResponse.json(result, { status: 200 });
  } catch (err: any) {
    console.error('[Monthly Report Cron Error]:', err?.message || err);
    return NextResponse.json(
      { success: false, error: 'Internal error' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  return GET(request);
}
