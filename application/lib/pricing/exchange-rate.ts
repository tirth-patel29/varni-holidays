import { prisma } from "@/lib/prisma";

export const TEMP_USD_TO_INR_SETTING_KEY = "APPROVED_TEMP_USD_TO_INR_RATE";
export const USD_TO_INR_SETTING_KEY = "USD_TO_INR_EXCHANGE_RATE_CONFIG";

export const INITIAL_USD_TO_INR_RATE = 93.56;
export const INITIAL_USD_TO_INR_TIMESTAMP = "2027-01-02T00:00:00.000Z";
export const DEFAULT_REFRESH_INTERVAL_MINUTES = 30;

export type ExchangeRateProvider =
  | "OPEN_ER_API"
  | "FRANKFURTER"
  | "CUSTOM_URL"
  | "MANUAL"
  | "INITIAL_BASELINE";

export interface StoredExchangeRateConfig {
  rawRate: number;
  effectiveRate: number;
  provider: string;
  providerUrl?: string | null;
  lastFetchedAt: string;
  refreshIntervalMinutes: number;
  markupPercent: number;
  markupBufferInr: number;
  manualOverrideRate?: number | null;
}

export interface TemporaryExchangeRateConfig {
  configured: boolean;
  rate: number;
  rawRate: number;
  source: "LIVE_API" | "CACHED_DB" | "INITIAL_BASELINE" | "MANUAL_OVERRIDE" | "SYSTEM_SETTING" | "ENV";
  provider: string;
  effectiveDate: string;
  lastFetchedAt: string;
  refreshIntervalMinutes: number;
  markupPercent: number;
  markupBufferInr: number;
  manualOverrideRate: number | null;
  pricingVersion: string;
}

export interface TemporaryInrConversionResult {
  configured: boolean;
  originalUsd: number;
  approvedRate: number | null;
  inrAmount: number | null;
  pricingVersion: string;
}

interface MemoryRateCache {
  config: TemporaryExchangeRateConfig;
  checkedAtMs: number;
}

let memoryRateCache: MemoryRateCache | null = null;

function parsePositiveRate(raw?: string | number | null): number | null {
  if (raw === null || raw === undefined) return null;
  const num = Number(String(raw).trim());
  if (!Number.isFinite(num) || num <= 0) return null;
  return Number(num.toFixed(4));
}

function computeEffectiveRate(
  rawRate: number,
  markupPercent: number,
  markupBufferInr: number
): number {
  const safePct = Number.isFinite(markupPercent) ? markupPercent : 0;
  const safeBuf = Number.isFinite(markupBufferInr) ? markupBufferInr : 0;
  const computed = rawRate * (1 + safePct / 100) + safeBuf;
  return Number(Math.max(1, computed).toFixed(4));
}

async function fetchFromProvider(
  provider: string,
  customUrl?: string | null
): Promise<{ rate: number; provider: string } | null> {
  const attempts: Array<{ name: string; url: string; extract: (d: any) => unknown }> = [];

  if (provider === "CUSTOM_URL" && customUrl) {
    attempts.push({
      name: "CUSTOM_URL",
      url: customUrl,
      extract: (d) => d?.rates?.INR ?? d?.rate ?? d?.inr,
    });
  }

  if (provider === "FRANKFURTER") {
    attempts.push({
      name: "FRANKFURTER",
      url: "https://api.frankfurter.app/latest?from=USD&to=INR",
      extract: (d) => d?.rates?.INR,
    });
    attempts.push({
      name: "OPEN_ER_API",
      url: "https://open.er-api.com/v6/latest/USD",
      extract: (d) => d?.rates?.INR,
    });
  } else {
    attempts.push({
      name: "OPEN_ER_API",
      url: "https://open.er-api.com/v6/latest/USD",
      extract: (d) => d?.rates?.INR,
    });
    attempts.push({
      name: "FRANKFURTER",
      url: "https://api.frankfurter.app/latest?from=USD&to=INR",
      extract: (d) => d?.rates?.INR,
    });
  }

  for (const attempt of attempts) {
    try {
      const res = await fetch(attempt.url, {
        cache: "no-store",
        signal: AbortSignal.timeout(5000),
      });
      if (!res.ok) continue;
      const data = await res.json();
      const parsed = parsePositiveRate(attempt.extract(data) as number);
      if (parsed !== null && parsed > 10 && parsed < 500) {
        return { rate: parsed, provider: attempt.name };
      }
    } catch {
      // Try next provider
    }
  }

  return null;
}

async function readStoredConfigFromDb(): Promise<StoredExchangeRateConfig | null> {
  try {
    const row = await prisma.systemSetting.findUnique({
      where: { key: USD_TO_INR_SETTING_KEY },
    });
    if (row?.value) {
      const parsed = JSON.parse(row.value) as Partial<StoredExchangeRateConfig>;
      const rawRate = parsePositiveRate(parsed.rawRate);
      if (rawRate !== null) {
        const markupPercent = Number(parsed.markupPercent ?? 0) || 0;
        const markupBufferInr = Number(parsed.markupBufferInr ?? 0) || 0;
        const manualOverrideRate = parsePositiveRate(parsed.manualOverrideRate ?? null);
        const effectiveRate =
          manualOverrideRate ??
          parsePositiveRate(parsed.effectiveRate) ??
          computeEffectiveRate(rawRate, markupPercent, markupBufferInr);
        return {
          rawRate,
          effectiveRate,
          provider: String(parsed.provider || "CACHED_DB"),
          providerUrl: parsed.providerUrl || null,
          lastFetchedAt: String(
            parsed.lastFetchedAt || row.updatedAt?.toISOString() || INITIAL_USD_TO_INR_TIMESTAMP
          ),
          refreshIntervalMinutes: Math.max(
            1,
            Number(parsed.refreshIntervalMinutes ?? DEFAULT_REFRESH_INTERVAL_MINUTES) ||
              DEFAULT_REFRESH_INTERVAL_MINUTES
          ),
          markupPercent,
          markupBufferInr,
          manualOverrideRate,
        };
      }
    }
  } catch {
    // Ignore DB parse/read errors and fall through
  }

  // Backward-compatible read of legacy APPROVED_TEMP_USD_TO_INR_RATE if present
  try {
    const legacy = await prisma.systemSetting.findUnique({
      where: { key: TEMP_USD_TO_INR_SETTING_KEY },
    });
    if (legacy?.value) {
      let parsedRate: number | null = null;
      let effectiveDate = legacy.updatedAt?.toISOString() || INITIAL_USD_TO_INR_TIMESTAMP;
      try {
        const json = JSON.parse(legacy.value);
        if (typeof json === "number") parsedRate = parsePositiveRate(json);
        else if (json && typeof json === "object") {
          parsedRate = parsePositiveRate(json.rate ?? null);
          if (json.effectiveDate) effectiveDate = String(json.effectiveDate);
        }
      } catch {
        parsedRate = parsePositiveRate(legacy.value);
      }
      if (parsedRate !== null) {
        return {
          rawRate: parsedRate,
          effectiveRate: parsedRate,
          provider: "SYSTEM_SETTING",
          lastFetchedAt: effectiveDate,
          refreshIntervalMinutes: DEFAULT_REFRESH_INTERVAL_MINUTES,
          markupPercent: 0,
          markupBufferInr: 0,
          manualOverrideRate: null,
        };
      }
    }
  } catch {
    // Ignore
  }

  return null;
}

async function saveConfigToDb(cfg: StoredExchangeRateConfig): Promise<void> {
  try {
    await prisma.systemSetting.upsert({
      where: { key: USD_TO_INR_SETTING_KEY },
      update: {
        value: JSON.stringify(cfg),
        description: "Live USD-to-INR exchange rate cache, provider, refresh interval, and markup configuration",
      },
      create: {
        key: USD_TO_INR_SETTING_KEY,
        value: JSON.stringify(cfg),
        description: "Live USD-to-INR exchange rate cache, provider, refresh interval, and markup configuration",
      },
    });
  } catch {
    // Non-fatal if DB write fails during build/read-only mode
  }
}

function toPublicConfig(
  cfg: StoredExchangeRateConfig,
  source: TemporaryExchangeRateConfig["source"]
): TemporaryExchangeRateConfig {
  const effective =
    cfg.manualOverrideRate ??
    computeEffectiveRate(cfg.rawRate, cfg.markupPercent, cfg.markupBufferInr);
  return {
    configured: true,
    rate: effective,
    rawRate: cfg.rawRate,
    source,
    provider: cfg.manualOverrideRate ? "MANUAL_OVERRIDE" : cfg.provider,
    effectiveDate: cfg.lastFetchedAt,
    lastFetchedAt: cfg.lastFetchedAt,
    refreshIntervalMinutes: cfg.refreshIntervalMinutes,
    markupPercent: cfg.markupPercent,
    markupBufferInr: cfg.markupBufferInr,
    manualOverrideRate: cfg.manualOverrideRate ?? null,
    pricingVersion: "LIVE_USD_TO_INR_V1",
  };
}

/**
 * Authoritative backend USD-to-INR exchange-rate resolver.
 * - Uses in-memory + SystemSetting cache with configurable refresh interval (default 30 min).
 * - Fetches live rate from configured provider (Open ER-API / Frankfurter / Custom URL).
 * - On any API failure, falls back to the last successful cached rate or initial 93.56 baseline.
 * - Never returns null or 0.
 */
export async function getUsdToInrExchangeRate(options?: {
  forceRefresh?: boolean;
}): Promise<TemporaryExchangeRateConfig> {
  const forceRefresh = Boolean(options?.forceRefresh);
  const envRefreshMins = Number(process.env.USD_TO_INR_REFRESH_MINUTES || "");
  const defaultRefreshMins =
    Number.isFinite(envRefreshMins) && envRefreshMins >= 1
      ? envRefreshMins
      : DEFAULT_REFRESH_INTERVAL_MINUTES;

  if (!forceRefresh && memoryRateCache) {
    const ttlMs = Math.max(1, memoryRateCache.config.refreshIntervalMinutes) * 60_000;
    if (Date.now() - memoryRateCache.checkedAtMs < ttlMs) {
      return memoryRateCache.config;
    }
  }

  const dbCfg = await readStoredConfigFromDb();
  const refreshIntervalMinutes = dbCfg?.refreshIntervalMinutes ?? defaultRefreshMins;
  const preferredProvider =
    dbCfg?.provider && dbCfg.provider !== "INITIAL_BASELINE" && dbCfg.provider !== "CACHED_DB"
      ? dbCfg.provider
      : process.env.USD_TO_INR_PROVIDER || "OPEN_ER_API";
  const providerUrl = dbCfg?.providerUrl || process.env.USD_TO_INR_API_URL || null;
  const markupPercent = dbCfg?.markupPercent ?? 0;
  const markupBufferInr = dbCfg?.markupBufferInr ?? 0;
  const manualOverrideRate = dbCfg?.manualOverrideRate ?? null;

  // Honor explicit manual override if configured
  if (manualOverrideRate && manualOverrideRate > 0) {
    const cfg: StoredExchangeRateConfig = {
      rawRate: dbCfg?.rawRate ?? manualOverrideRate,
      effectiveRate: manualOverrideRate,
      provider: "MANUAL_OVERRIDE",
      providerUrl,
      lastFetchedAt: dbCfg?.lastFetchedAt || new Date().toISOString(),
      refreshIntervalMinutes,
      markupPercent,
      markupBufferInr,
      manualOverrideRate,
    };
    const publicCfg = toPublicConfig(cfg, "MANUAL_OVERRIDE");
    memoryRateCache = { config: publicCfg, checkedAtMs: Date.now() };
    return publicCfg;
  }

  // Return DB cache if still within refresh interval
  if (!forceRefresh && dbCfg) {
    const lastFetchedMs = Date.parse(dbCfg.lastFetchedAt);
    const isFresh =
      Number.isFinite(lastFetchedMs) &&
      Date.now() - lastFetchedMs < refreshIntervalMinutes * 60_000 &&
      dbCfg.provider !== "INITIAL_BASELINE";
    if (isFresh) {
      const publicCfg = toPublicConfig(dbCfg, "CACHED_DB");
      memoryRateCache = { config: publicCfg, checkedAtMs: Date.now() };
      return publicCfg;
    }
  }

  // Fetch live rate from API (unless provider is MANUAL)
  if (preferredProvider !== "MANUAL") {
    const live = await fetchFromProvider(preferredProvider, providerUrl);
    if (live) {
      const nowIso = new Date().toISOString();
      const effectiveRate = computeEffectiveRate(live.rate, markupPercent, markupBufferInr);
      const nextCfg: StoredExchangeRateConfig = {
        rawRate: live.rate,
        effectiveRate,
        provider: live.provider,
        providerUrl,
        lastFetchedAt: nowIso,
        refreshIntervalMinutes,
        markupPercent,
        markupBufferInr,
        manualOverrideRate: null,
      };
      await saveConfigToDb(nextCfg);
      const publicCfg = toPublicConfig(nextCfg, "LIVE_API");
      memoryRateCache = { config: publicCfg, checkedAtMs: Date.now() };
      return publicCfg;
    }
  }

  // API failed: fall back to last successful DB cache, or ENV, or INITIAL_USD_TO_INR_RATE (93.56)
  if (dbCfg) {
    const publicCfg = toPublicConfig(dbCfg, "CACHED_DB");
    // Retry in 5 minutes instead of waiting full 30 mins when API failed
    const backoffCheckedAt = Date.now() - Math.max(0, refreshIntervalMinutes - 5) * 60_000;
    memoryRateCache = { config: publicCfg, checkedAtMs: backoffCheckedAt };
    return publicCfg;
  }

  const envRate = parsePositiveRate(
    process.env.APPROVED_TEMP_USD_TO_INR_RATE ||
      process.env.NEXT_PUBLIC_APPROVED_TEMP_USD_TO_INR_RATE
  );
  const seedRawRate = envRate ?? INITIAL_USD_TO_INR_RATE;
  const seedCfg: StoredExchangeRateConfig = {
    rawRate: seedRawRate,
    effectiveRate: computeEffectiveRate(seedRawRate, markupPercent, markupBufferInr),
    provider: envRate ? "ENV" : "INITIAL_BASELINE",
    providerUrl,
    lastFetchedAt: INITIAL_USD_TO_INR_TIMESTAMP,
    refreshIntervalMinutes,
    markupPercent,
    markupBufferInr,
    manualOverrideRate: null,
  };
  await saveConfigToDb(seedCfg);
  const publicCfg = toPublicConfig(seedCfg, envRate ? "ENV" : "INITIAL_BASELINE");
  const backoffCheckedAt = Date.now() - Math.max(0, refreshIntervalMinutes - 5) * 60_000;
  memoryRateCache = { config: publicCfg, checkedAtMs: backoffCheckedAt };
  return publicCfg;
}

/**
 * Allows authorised admins to update provider, refresh interval, markup/buffer, or manual override.
 */
export async function updateUsdToInrConfig(patch: {
  provider?: string;
  providerUrl?: string | null;
  refreshIntervalMinutes?: number;
  markupPercent?: number;
  markupBufferInr?: number;
  manualOverrideRate?: number | null;
  forceRefresh?: boolean;
}): Promise<TemporaryExchangeRateConfig> {
  const currentDb = await readStoredConfigFromDb();
  const baseRaw = currentDb?.rawRate ?? INITIAL_USD_TO_INR_RATE;
  const markupPercent =
    patch.markupPercent !== undefined ? Number(patch.markupPercent) || 0 : currentDb?.markupPercent ?? 0;
  const markupBufferInr =
    patch.markupBufferInr !== undefined
      ? Number(patch.markupBufferInr) || 0
      : currentDb?.markupBufferInr ?? 0;
  const refreshIntervalMinutes =
    patch.refreshIntervalMinutes !== undefined
      ? Math.max(1, Math.trunc(Number(patch.refreshIntervalMinutes) || DEFAULT_REFRESH_INTERVAL_MINUTES))
      : currentDb?.refreshIntervalMinutes ?? DEFAULT_REFRESH_INTERVAL_MINUTES;
  const provider = patch.provider ?? currentDb?.provider ?? "OPEN_ER_API";
  const providerUrl =
    patch.providerUrl !== undefined ? patch.providerUrl : currentDb?.providerUrl ?? null;
  const manualOverrideRate =
    patch.manualOverrideRate !== undefined
      ? parsePositiveRate(patch.manualOverrideRate)
      : currentDb?.manualOverrideRate ?? null;

  const updated: StoredExchangeRateConfig = {
    rawRate: baseRaw,
    effectiveRate:
      manualOverrideRate ?? computeEffectiveRate(baseRaw, markupPercent, markupBufferInr),
    provider,
    providerUrl,
    lastFetchedAt: currentDb?.lastFetchedAt ?? INITIAL_USD_TO_INR_TIMESTAMP,
    refreshIntervalMinutes,
    markupPercent,
    markupBufferInr,
    manualOverrideRate,
  };

  await saveConfigToDb(updated);
  memoryRateCache = null;
  return getUsdToInrExchangeRate({ forceRefresh: Boolean(patch.forceRefresh) });
}

/**
 * Backward-compatible alias used across Kailash pricing, enquiry handlers, and APIs.
 */
export async function getApprovedTemporaryUsdToInrRate(): Promise<TemporaryExchangeRateConfig> {
  return getUsdToInrExchangeRate();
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
      pricingVersion: "LIVE_USD_TO_INR_V1",
    };
  }

  const exactInr = Math.round((amountUsd * approvedRate + Number.EPSILON) * 100) / 100;
  const roundedInr = Math.round(exactInr);

  return {
    configured: true,
    originalUsd: amountUsd,
    approvedRate,
    inrAmount: roundedInr,
    pricingVersion: "LIVE_USD_TO_INR_V1",
  };
}
