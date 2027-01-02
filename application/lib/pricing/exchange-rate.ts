import { prisma } from "@/lib/prisma";

export const TEMP_USD_TO_INR_SETTING_KEY = "APPROVED_TEMP_USD_TO_INR_RATE";

export interface TemporaryExchangeRateConfig {
  configured: boolean;
  rate: number | null;
  source: "SYSTEM_SETTING" | "ENV" | "UNCONFIGURED";
  effectiveDate: string | null;
  pricingVersion: string;
}

export interface TemporaryInrConversionResult {
  configured: boolean;
  originalUsd: number;
  approvedRate: number | null;
  inrAmount: number | null;
  pricingVersion: string;
}

function parsePositiveRate(raw?: string | null): number | null {
  if (!raw) return null;
  const num = Number(String(raw).trim());
  if (!Number.isFinite(num) || num <= 0) return null;
  return Number(num.toFixed(4));
}

/**
 * Resolves the approved temporary USD-to-INR exchange rate from SystemSetting or ENV.
 * Never invents a fallback rate if none has been explicitly approved/configured.
 */
export async function getApprovedTemporaryUsdToInrRate(): Promise<TemporaryExchangeRateConfig> {
  try {
    const row = await prisma.systemSetting.findUnique({
      where: { key: TEMP_USD_TO_INR_SETTING_KEY },
    });
    if (row?.value) {
      let parsedRate: number | null = null;
      let effectiveDate: string | null = row.updatedAt?.toISOString() || null;
      try {
        const json = JSON.parse(row.value);
        if (typeof json === "number") {
          parsedRate = parsePositiveRate(String(json));
        } else if (json && typeof json === "object") {
          parsedRate = parsePositiveRate(String(json.rate ?? ""));
          if (json.effectiveDate) effectiveDate = String(json.effectiveDate);
        }
      } catch {
        parsedRate = parsePositiveRate(row.value);
      }

      if (parsedRate !== null) {
        return {
          configured: true,
          rate: parsedRate,
          source: "SYSTEM_SETTING",
          effectiveDate,
          pricingVersion: "TEMP_USD_TO_INR_V1",
        };
      }
    }
  } catch {
    // Fall through to env check
  }

  const envRate = parsePositiveRate(
    process.env.APPROVED_TEMP_USD_TO_INR_RATE ||
      process.env.NEXT_PUBLIC_APPROVED_TEMP_USD_TO_INR_RATE
  );
  if (envRate !== null) {
    return {
      configured: true,
      rate: envRate,
      source: "ENV",
      effectiveDate: null,
      pricingVersion: "TEMP_USD_TO_INR_V1",
    };
  }

  return {
    configured: false,
    rate: null,
    source: "UNCONFIGURED",
    effectiveDate: null,
    pricingVersion: "TEMP_USD_TO_INR_V1",
  };
}

export function convertUsdToInrTemporary(
  amountUsd: number,
  approvedRate: number | null | undefined
): TemporaryInrConversionResult {
  if (!approvedRate || !Number.isFinite(approvedRate) || approvedRate <= 0) {
    return {
      configured: false,
      originalUsd: amountUsd,
      approvedRate: null,
      inrAmount: null,
      pricingVersion: "TEMP_USD_TO_INR_V1",
    };
  }

  const exactInr = Math.round((amountUsd * approvedRate + Number.EPSILON) * 100) / 100;
  const roundedInr = Math.round(exactInr);

  return {
    configured: true,
    originalUsd: amountUsd,
    approvedRate,
    inrAmount: roundedInr,
    pricingVersion: "TEMP_USD_TO_INR_V1",
  };
}
