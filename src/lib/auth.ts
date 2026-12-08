import crypto from "node:crypto";
import { createPool as createMysqlCallbackPool } from "mysql2";
import { betterAuth } from "better-auth";
import { hashPassword } from "better-auth/crypto";
import { nextCookies } from "better-auth/next-js";
import { NextResponse } from "next/server";
import {
  buildMysqlPoolConfig,
  getConnection,
  getDbDialect,
  getPgPool,
  resolvePostgresEnv,
  type DbConnection,
} from "./db";

export function getDefaultAdminConfig() {
  return {
    name: process.env.ADMIN_NAME?.trim() || "Admin SiPadi",
    email: (process.env.ADMIN_EMAIL?.trim() || "admin@sipadi.id").toLowerCase(),
    password: process.env.ADMIN_PASSWORD?.trim() || "Sipadi#2026",
  };
}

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
      disableSignUp: true,
      minPasswordLength: 6,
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

/**
 * Membuat akun admin default secara otomatis jika belum ada user sama sekali di database.
 */
export async function ensureDefaultAdmin(): Promise<{ created: boolean; email: string }> {
  const dialect = getDbDialect();
  const admin = getDefaultAdminConfig();

  let conn: DbConnection | null = null;
  let inTx = false;

  try {
    conn = await getConnection();
    await conn.beginTransaction();
    inTx = true;

    const countRows = await conn.query<{ cnt: number }>(
      dialect === "postgres" ? `SELECT COUNT(*) AS cnt FROM "user"` : "SELECT COUNT(*) AS cnt FROM `user`"
    );
    if (Number(countRows[0]?.cnt || 0) > 0) {
      await conn.commit();
      inTx = false;
      return { created: false, email: admin.email };
    }

    const userId = crypto.randomUUID();
    const accountId = crypto.randomUUID();
    const passwordHash = await hashPassword(admin.password);
    const now = new Date();
    let userInserted = false;

    if (dialect === "postgres") {
      const inserted = await conn.query<{ id: string }>(
        `INSERT INTO "user" (id, name, email, "emailVerified", "createdAt", "updatedAt")
         VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT (email) DO NOTHING
         RETURNING id`,
        [userId, admin.name, admin.email, true, now, now]
      );
      if (inserted.length > 0) {
        userInserted = true;
        await conn.query(
          `INSERT INTO "account" (id, "accountId", "providerId", "userId", password, "createdAt", "updatedAt")
           VALUES (?, ?, 'credential', ?, ?, ?, ?)`,
          [accountId, userId, userId, passwordHash, now, now]
        );
      }
    } else {
      const res = await conn.execute(
        "INSERT IGNORE INTO `user` (id, name, email, emailVerified, createdAt, updatedAt) VALUES (?, ?, ?, ?, ?, ?)",
        [userId, admin.name, admin.email, true, now, now]
      );
      if (res.affectedRows > 0) {
        userInserted = true;
        await conn.execute(
          "INSERT INTO `account` (id, accountId, providerId, userId, password, createdAt, updatedAt) VALUES (?, ?, 'credential', ?, ?, ?, ?)",
          [accountId, userId, userId, passwordHash, now, now]
        );
      }
    }

    await conn.commit();
    inTx = false;
    return { created: userInserted, email: admin.email };
  } catch (err) {
    if (conn && inTx) {
      try {
        await conn.rollback();
      } catch {
        // ignore rollback error
      }
    }
    throw err;
  } finally {
    if (conn) conn.release();
  }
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
