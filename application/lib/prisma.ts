import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
  p12Materialized: boolean | undefined;
};

function getClientP12Path(): string {
  return process.platform === "win32"
    ? path.join(os.tmpdir(), "varni-client.p12")
    : "/tmp/varni-client.p12";
}

function materializeClientCertificate(databaseUrl: string): string {
  const b64Raw = process.env.PG_CLIENT_P12_B64;
  const targetPath = getClientP12Path();
  const expectsIdentity = databaseUrl.includes("sslidentity=");

  if (!b64Raw || !b64Raw.trim()) {
    if (expectsIdentity && !fs.existsSync(targetPath)) {
      throw new Error("Missing PG_CLIENT_P12_B64 environment variable required for mTLS sslidentity.");
    }
    return databaseUrl;
  }

  const cleaned = b64Raw.replace(/\s+/g, "");
  if (!/^[A-Za-z0-9+/=]+$/.test(cleaned) || cleaned.length % 4 !== 0) {
    throw new Error("Invalid PG_CLIENT_P12_B64 configuration: malformed base64 payload.");
  }

  const buf = Buffer.from(cleaned, "base64");
  if (buf.length < 64) {
    throw new Error("Invalid PG_CLIENT_P12_B64 configuration: decoded PKCS#12 payload is empty or too short.");
  }

  if (!globalForPrisma.p12Materialized || !fs.existsSync(targetPath) || fs.statSync(targetPath).size !== buf.length) {
    const tmpPath = `${targetPath}.${process.pid}.${Date.now()}.tmp`;
    try {
      fs.writeFileSync(tmpPath, buf, { mode: 0o600, flag: "wx" });
      fs.renameSync(tmpPath, targetPath);
      fs.chmodSync(targetPath, 0o600);
      globalForPrisma.p12Materialized = true;
    } catch (err) {
      try {
        if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
      } catch {
        // Ignore cleanup failure on temp file
      }
      throw new Error(
        `Failed to materialize client PKCS#12 certificate: ${err instanceof Error ? err.message : "unknown error"}`
      );
    }
  }

  let resolvedUrl = databaseUrl;
  if (process.platform === "win32" && resolvedUrl.includes("sslidentity=/tmp/varni-client.p12")) {
    resolvedUrl = resolvedUrl.replace("sslidentity=/tmp/varni-client.p12", `sslidentity=${targetPath.replace(/\\/g, "/")}`);
  }

  const p12Pass = process.env.PG_CLIENT_P12_PASS;
  if (p12Pass && !resolvedUrl.includes("sslpassword=")) {
    const sep = resolvedUrl.includes("?") ? "&" : "?";
    resolvedUrl = `${resolvedUrl}${sep}sslpassword=${encodeURIComponent(p12Pass)}`;
  }

  return resolvedUrl;
}

function normalizeDatabaseUrl(databaseUrl: string): string {
  let resolvedUrl = materializeClientCertificate(databaseUrl);

  if (!resolvedUrl.includes("pgbouncer=")) {
    const sep = resolvedUrl.includes("?") ? "&" : "?";
    resolvedUrl = `${resolvedUrl}${sep}pgbouncer=true`;
  }
  if (!resolvedUrl.includes("connection_limit=")) {
    const sep = resolvedUrl.includes("?") ? "&" : "?";
    resolvedUrl = `${resolvedUrl}${sep}connection_limit=1`;
  }
  if (!resolvedUrl.includes("pool_timeout=")) {
    const sep = resolvedUrl.includes("?") ? "&" : "?";
    resolvedUrl = `${resolvedUrl}${sep}pool_timeout=15`;
  }

  return resolvedUrl;
}

function createPrismaClient(): { client: PrismaClient | null; initError: Error | null } {
  try {
    const rawUrl = process.env.DATABASE_URL;
    if (!rawUrl) {
      const err = new Error("DATABASE_URL is not defined in environment.");
      console.error("[Prisma Init Error]: DATABASE_URL is missing.");
      return { client: null, initError: err };
    }
    const effectiveUrl = normalizeDatabaseUrl(rawUrl);
    const client = new PrismaClient({
      datasources: { db: { url: effectiveUrl } },
      log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
    });
    return { client, initError: null };
  } catch (err) {
    const initErr = err instanceof Error ? err : new Error("Prisma initialization error");
    console.error("[Prisma Init Error]:", initErr.message);
    return { client: null, initError: initErr };
  }
}

function createUnavailablePrismaProxy(initError: Error): PrismaClient {
  const rejectWithInitError = () => Promise.reject(initError);
  const modelProxy: any = new Proxy(rejectWithInitError, {
    get: (_target, prop) => {
      if (prop === "then") return undefined;
      return modelProxy;
    },
    apply: () => rejectWithInitError(),
  });
  return new Proxy({} as PrismaClient, {
    get: (_target, prop) => {
      if (prop === "then") return undefined;
      return modelProxy;
    },
  });
}

const initResult = globalForPrisma.prisma
  ? { client: globalForPrisma.prisma, initError: null }
  : createPrismaClient();

if (initResult.client) {
  globalForPrisma.prisma = initResult.client;
}

export const prisma: PrismaClient =
  initResult.client ??
  createUnavailablePrismaProxy(initResult.initError ?? new Error("Database client unavailable."));

export default prisma;
