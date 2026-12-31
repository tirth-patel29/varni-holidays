import { NextRequest, NextResponse } from 'next/server';
import { calculateBaliQuotation, BaliQuotationInput } from '@/lib/pricing/bali';

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as BaliQuotationInput;
    const result = calculateBaliQuotation(body);
    return NextResponse.json({ success: true, data: result });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to calculate Bali package price' },
      { status: 400 }
    );
  }
}

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const packageId = searchParams.get('packageId') || undefined;
  const hotelOptionId = searchParams.get('hotelOptionId') || undefined;
  const departureDate = searchParams.get('departureDate') || undefined;
  const customerCategory = searchParams.get('customerCategory') || undefined;
  const adultsCount = parseInt(searchParams.get('adults') || '2', 10);
  const childrenCount = parseInt(searchParams.get('children') || '0', 10);
  const roomsCount = searchParams.get('rooms')
    ? parseInt(searchParams.get('rooms') || '1', 10)
    : undefined;

  const result = calculateBaliQuotation({
    packageId,
    hotelOptionId,
    departureDate,
    customerCategory,
    adultsCount,
    childrenCount,
    roomsCount,
  });

  return NextResponse.json({ success: true, data: result });
}
