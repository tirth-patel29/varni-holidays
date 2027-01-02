export const TEMP_USD_TO_INR_SETTING_KEY = "APPROVED_TEMP_USD_TO_INR_RATE";

export interface TemporaryInrConversionResult {
  configured: boolean;
  originalUsd: number;
  approvedRate: number | null;
  inrAmount: number | null;
  pricingVersion: string;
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
