import { NextResponse } from "next/server";
import { getApprovedTemporaryUsdToInrRate } from "@/lib/pricing/exchange-rate";

export const dynamic = "force-dynamic";

export async function GET() {
  const config = await getApprovedTemporaryUsdToInrRate();
  return NextResponse.json({
    success: true,
    ...config,
  });
}
