import { NextResponse } from "next/server";
import {
  getUsdToInrExchangeRate,
  updateUsdToInrConfig,
} from "@/lib/pricing/exchange-rate";
import { getSessionUser } from "@/lib/auth/rbac";

export const dynamic = "force-dynamic";

export async function GET() {
  const config = await getUsdToInrExchangeRate();
  return NextResponse.json({
    success: true,
    ...config,
  });
}

export async function POST(req: Request) {
  try {
    const session = await getSessionUser();
    if (!session || !["OWNER", "SUPER_ADMIN", "ADMIN"].includes(session.role)) {
      return NextResponse.json(
        { success: false, error: "Unauthorized. Admin permission required." },
        { status: 403 }
      );
    }

    const body = await req.json();
    const updated = await updateUsdToInrConfig({
      provider: typeof body?.provider === "string" ? body.provider : undefined,
      providerUrl:
        body?.providerUrl === null || typeof body?.providerUrl === "string"
          ? body.providerUrl
          : undefined,
      refreshIntervalMinutes:
        body?.refreshIntervalMinutes !== undefined
          ? Number(body.refreshIntervalMinutes)
          : undefined,
      markupPercent:
        body?.markupPercent !== undefined ? Number(body.markupPercent) : undefined,
      markupBufferInr:
        body?.markupBufferInr !== undefined ? Number(body.markupBufferInr) : undefined,
      manualOverrideRate:
        body?.manualOverrideRate === null
          ? null
          : body?.manualOverrideRate !== undefined
          ? Number(body.manualOverrideRate)
          : undefined,
      forceRefresh: Boolean(body?.forceRefresh),
    });

    return NextResponse.json({
      success: true,
      ...updated,
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to update exchange rate configuration" },
      { status: 400 }
    );
  }
}
