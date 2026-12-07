import crypto from "node:crypto";
import { createPool as createMysqlCallbackPool } from "mysql2";
import { betterAuth } from "better-auth";
import { nextCookies } from "better-auth/next-js";
import { NextResponse } from "next/server";
import { buildMysqlPoolConfig, getDbDialect, getPgPool, resolvePostgresEnv } from "./db";

function resolveAuthSecret(): string {
  const explicit = process.env.BETTER_AUTH_SECRET?.trim();
  if (explicit && explicit.length >= 16) return explicit;

  // Safe deterministic fallback derived from the cloud DB credential if BETTER_AUTH_SECRET
  // has not been set yet in Vercel Environment Variables.
  const pgUrl = resolvePostgresEnv()?.url;
  const dbSeed =
    pgUrl ||
    process.env.DATABASE_URL?.trim() ||
    `${process.env.DB_HOST || "127.0.0.1"}:${process.env.DB_USER || "root"}:${process.env.DB_PASSWORD || ""}:${process.env.DB_NAME || "stok_benih_padi"}`;

  return crypto.createHash("sha256").update(`sipadi-better-auth:${dbSeed}`).digest("hex");
}

function resolveTrustedOrigins(): string[] {
  const origins = new Set<string>([
    "http://localhost:3000",
    "http://127.0.0.1:3000",
    "https://*.vercel.app",
  ]);
  if (process.env.BETTER_AUTH_URL?.trim()) {
    origins.add(process.env.BETTER_AUTH_URL.trim().replace(/\/$/, ""));
  }
  if (process.env.VERCEL_URL?.trim()) {
    origins.add(`https://${process.env.VERCEL_URL.trim()}`);
  }
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim()) {
    origins.add(`https://${process.env.VERCEL_PROJECT_PRODUCTION_URL.trim()}`);
  }
  return Array.from(origins);
}

function createAuthInstance() {
  const dialect = getDbDialect();
  const database =
    dialect === "postgres" ? getPgPool() : createMysqlCallbackPool(buildMysqlPoolConfig());

  return betterAuth({
    secret: resolveAuthSecret(),
    baseURL: process.env.BETTER_AUTH_URL?.trim() || undefined,
    database,
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 6,
      autoSignIn: true,
    },
    session: {
      expiresIn: 60 * 60 * 24 * 7, // 7 hari
      updateAge: 60 * 60 * 24, // refresh tiap 1 hari
      cookieCache: {
        enabled: true,
        maxAge: 5 * 60, // 5 menit — hemat query DB di Vercel serverless
      },
    },
    trustedOrigins: resolveTrustedOrigins(),
    plugins: [nextCookies()], // wajib paling terakhir
  });
}

type AuthInstance = ReturnType<typeof createAuthInstance>;

declare global {
  // eslint-disable-next-line no-var
  var __sipadiAuth: AuthInstance | undefined;
}

export function getAuth(): AuthInstance {
  if (!global.__sipadiAuth) {
    global.__sipadiAuth = createAuthInstance();
  }
  return global.__sipadiAuth;
}

export async function getApiSession(req: Request) {
  try {
    return await getAuth().api.getSession({ headers: req.headers });
  } catch {
    return null;
  }
}

export function unauthorizedResponse() {
  return NextResponse.json(
    { error: "Sesi login tidak ditemukan atau sudah berakhir. Silakan login kembali." },
    { status: 401 }
  );
}

