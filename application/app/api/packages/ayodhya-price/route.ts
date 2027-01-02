import { NextRequest, NextResponse } from 'next/server';
import { calculateAyodhyaQuotation } from '@/lib/pricing/ayodhya';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const quote = calculateAyodhyaQuotation({
      adultsCount: body?.adultsCount,
      childrenCount: body?.childrenCount,
      childAges: body?.childAges,
      travelDate: body?.travelDate,
    });
    return NextResponse.json({ success: true, quote });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Failed to calculate Ayodhya pricing' },
      { status: 400 }
    );
  }
}
