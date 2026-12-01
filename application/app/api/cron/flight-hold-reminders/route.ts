import { NextRequest, NextResponse } from 'next/server';
import { verifyCronRequest } from '@/lib/auth/cron';
import { executeFlightHoldScheduler } from '@/lib/flights/hold-scheduler';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const auth = verifyCronRequest(request);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error || 'Unauthorized' }, { status: auth.status });
  }

  const result = await executeFlightHoldScheduler();

  if (!result.success) {
    return NextResponse.json(result, { status: 500 });
  }

  return NextResponse.json(result, { status: 200 });
}

export async function POST(request: NextRequest) {
  return GET(request);
}
