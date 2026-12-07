import mysql, { Pool as MysqlPool, PoolOptions as MysqlPoolOptions } from "mysql2/promise";
import { Pool as PgPool, PoolConfig as PgPoolConfig, types as pgTypes } from "pg";
import { attachDatabasePool } from "@vercel/functions";

// Ensure PostgreSQL returns DATE/TIMESTAMP as ISO strings (preventing timezone drift)
// and BIGINT/NUMERIC as JS numbers (matching mysql2's dateStrings & decimalNumbers)
pgTypes.setTypeParser(1082, (val: string) => val); // DATE -> YYYY-MM-DD
pgTypes.setTypeParser(1114, (val: string) => val); // TIMESTAMP
pgTypes.setTypeParser(1184, (val: string) => val); // TIMESTAMPTZ
pgTypes.setTypeParser(20, (val: string) => Number(val)); // INT8 / BIGINT
pgTypes.setTypeParser(1700, (val: string) => Number(val)); // NUMERIC / DECIMAL

export type DbDialect = "postgres" | "mysql";
export type DbRow = Record<string, unknown>;

export interface DbExecResult {
  insertId: number;
  affectedRows: number;
}

export interface DbConnection {
  dialect: DbDialect;
  query<T = DbRow>(sql: string, params?: unknown[]): Promise<T[]>;
  execute(sql: string, params?: unknown[]): Promise<DbExecResult>;
  beginTransaction(): Promise<void>;
  commit(): Promise<void>;
  rollback(): Promise<void>;
  release(): void;
}

declare global {
  // Reuse connection pools across hot reloads in Next.js dev & warm Vercel instances
  // eslint-disable-next-line no-var
  var __mysqlPool: MysqlPool | undefined;
  // eslint-disable-next-line no-var
  var __pgPool: PgPool | undefined;
}

const PRIORITY_PG_ENV_KEYS = [
  "DATABASE_URL_POOLED",
  "DATABASE_URL",
  "POSTGRES_URL",
  "POSTGRES_PRISMA_URL",
  "DATABASE_URL_UNPOOLED",
  "POSTGRES_URL_NON_POOLING",
] as const;

function isPostgresConnectionString(val: string | undefined): val is string {
  return Boolean(val && /^postgres(ql)?:\/\//i.test(val.trim()));
}

export function resolvePostgresEnv(): { key: string; url: string } | null {
  for (const key of PRIORITY_PG_ENV_KEYS) {
    const val = process.env[key]?.trim();
    if (isPostgresConnectionString(val)) {
      return { key, url: val };
    }
  }

  // Auto-detect custom-prefixed Vercel Storage / Neon env vars (e.g. MYPREFIX_DATABASE_URL, MYPREFIX_POSTGRES_URL, MYPREFIX_URL)
  const candidates: Array<{ key: string; url: string; score: number }> = [];
  for (const [key, rawVal] of Object.entries(process.env)) {
    const val = rawVal?.trim();
    if (!isPostgresConnectionString(val)) continue;
    if (!/(DATABASE_URL|POSTGRES_URL|POSTGRES_PRISMA_URL|_URL)$/i.test(key)) continue;

    let score = 0;
    if (/POOLED/i.test(key) || /-pooler\./i.test(val)) score += 3;
    if (/DATABASE_URL$/i.test(key) || /POSTGRES_URL$/i.test(key)) score += 2;
    if (/UNPOOLED|NON_POOLING/i.test(key)) score -= 2;
    candidates.push({ key, url: val, score });
  }

  if (candidates.length > 0) {
    candidates.sort((a, b) => b.score - a.score);
    return { key: candidates[0].key, url: candidates[0].url };
  }

  return null;
}

function resolvePostgresUrl(): string {
  return resolvePostgresEnv()?.url ?? "";
}

export function getDbConnectionMeta(): {
  dialect: DbDialect;
  matchedEnvKey: string | null;
  hasCloudUrl: boolean;
} {
  const pg = resolvePostgresEnv();
  if (pg) {
    return { dialect: "postgres", matchedEnvKey: pg.key, hasCloudUrl: true };
  }
  const databaseUrl = process.env.DATABASE_URL?.trim();
  if (databaseUrl && /^mysql2?:\/\//i.test(databaseUrl)) {
    return { dialect: "mysql", matchedEnvKey: "DATABASE_URL", hasCloudUrl: true };
  }
  return {
    dialect: "mysql",
    matchedEnvKey: process.env.DB_HOST ? "DB_HOST" : null,
    hasCloudUrl: Boolean(process.env.DB_HOST && !/^(127\.0\.0\.1|localhost)$/i.test(process.env.DB_HOST)),
  };
}

export function getDbDialect(): DbDialect {
  return getDbConnectionMeta().dialect;
}

/**
 * Convert `?` placeholders (outside single-quoted string literals) to PostgreSQL `$1, $2, ...`.
 */
export function toPgPlaceholders(sql: string): string {
  let idx = 0;
  let inSingleQuote = false;
  let out = "";

  for (let i = 0; i < sql.length; i++) {
    const ch = sql[i];
    if (ch === "'") {
      out += ch;
      if (inSingleQuote && sql[i + 1] === "'") {
        // Escaped single quote ''
        out += sql[i + 1];
        i++;
      } else {
        inSingleQuote = !inSingleQuote;
      }
      continue;
    }

    if (ch === "?" && !inSingleQuote) {
      idx += 1;
      out += `$${idx}`;
    } else {
      out += ch;
    }
  }

  return out;
}

function buildPgPoolConfig(connectionString: string): PgPoolConfig {
  const isLocal = /localhost|127\.0\.0\.1/i.test(connectionString);
  const explicitDisableSsl = /sslmode=disable/i.test(connectionString) || process.env.DB_SSL === "false";
  const useSsl = !explicitDisableSsl && (!isLocal || process.env.DB_SSL === "true" || process.env.DB_SSL === "1");

  const config: PgPoolConfig = {
    connectionString,
    max: process.env.VERCEL ? 5 : 10,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 10000,
  };

  if (useSsl) {
    config.ssl = {
      rejectUnauthorized: process.env.DB_SSL_REJECT_UNAUTHORIZED === "true",
    };
  }

  return config;
}

function buildMysqlPoolConfig(): MysqlPoolOptions {
  const databaseUrl = process.env.DATABASE_URL?.trim();
  const isMysqlUrl = Boolean(databaseUrl && /^mysql2?:\/\//i.test(databaseUrl));
  const useSsl =
    process.env.DB_SSL === "true" ||
    process.env.DB_SSL === "1" ||
    (isMysqlUrl && databaseUrl
      ? /ssl=|ssl-mode=REQUIRED|tidbcloud|aivencloud|psdb\.cloud/i.test(databaseUrl)
      : false);

  if (isMysqlUrl && databaseUrl) {
    const parsed = new URL(databaseUrl);
    const config: MysqlPoolOptions = {
      host: parsed.hostname,
      port: parsed.port ? Number(parsed.port) : 3306,
      user: decodeURIComponent(parsed.username),
      password: decodeURIComponent(parsed.password),
      database: parsed.pathname.replace(/^\//, ""),
      waitForConnections: true,
      connectionLimit: process.env.VERCEL ? 5 : 10,
      maxIdle: 5,
      idleTimeout: 30000,
      queueLimit: 0,
      enableKeepAlive: true,
      keepAliveInitialDelay: 10000,
      dateStrings: true,
      decimalNumbers: true,
    };

    if (useSsl) {
      config.ssl = {
        minVersion: "TLSv1.2",
        rejectUnauthorized: process.env.DB_SSL_REJECT_UNAUTHORIZED !== "false",
      };
    }

    return config;
  }

  const config: MysqlPoolOptions = {
    host: process.env.DB_HOST || "127.0.0.1",
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || "root",
    password: process.env.DB_PASSWORD || "",
    database: process.env.DB_NAME || "stok_benih_padi",
    waitForConnections: true,
    connectionLimit: process.env.VERCEL ? 5 : 10,
    maxIdle: 5,
    idleTimeout: 30000,
    queueLimit: 0,
    enableKeepAlive: true,
    keepAliveInitialDelay: 10000,
    dateStrings: true,
    decimalNumbers: true,
  };

  if (useSsl) {
    config.ssl = {
      minVersion: "TLSv1.2",
      rejectUnauthorized: process.env.DB_SSL_REJECT_UNAUTHORIZED !== "false",
    };
  }

  return config;
}

function getPgPool(): PgPool {
  if (!global.__pgPool) {
    const url = resolvePostgresUrl();
    if (!url) {
      throw new Error("DATABASE_URL / POSTGRES_URL belum dikonfigurasi.");
    }
    const pool = new PgPool(buildPgPoolConfig(url));
    attachDatabasePool(pool);
    global.__pgPool = pool;
  }
  return global.__pgPool;
}

function getMysqlPool(): MysqlPool {
  if (!global.__mysqlPool) {
    global.__mysqlPool = mysql.createPool(buildMysqlPoolConfig());
  }
  return global.__mysqlPool;
}

export async function query<T = DbRow>(sql: string, params: unknown[] = []): Promise<T[]> {
  if (getDbDialect() === "postgres") {
    const pool = getPgPool();
    const res =
      params.length > 0
        ? await pool.query(toPgPlaceholders(sql), params)
        : await pool.query(sql);
    return res.rows as T[];
  }
  const pool = getMysqlPool();
  const [rows] = await pool.query(sql, params);
  return rows as T[];
}

export async function execute(sql: string, params: unknown[] = []): Promise<DbExecResult> {
  if (getDbDialect() === "postgres") {
    const pool = getPgPool();
    const isInsert = /^\s*INSERT\s+INTO\b/i.test(sql) && !/\bRETURNING\b/i.test(sql);
    const pgSql = toPgPlaceholders(isInsert ? `${sql.trim().replace(/;$/, "")} RETURNING id` : sql);
    const res = await pool.query(pgSql, params);
    return {
      insertId: Number((res.rows[0] as { id?: unknown } | undefined)?.id ?? 0),
      affectedRows: res.rowCount ?? 0,
    };
  }
  const pool = getMysqlPool();
  const [result] = await pool.execute(sql, params as never[]);
  const header = result as { insertId?: number; affectedRows?: number };
  return {
    insertId: Number(header.insertId ?? 0),
    affectedRows: Number(header.affectedRows ?? 0),
  };
}

export async function getConnection(): Promise<DbConnection> {
  if (getDbDialect() === "postgres") {
    const client = await getPgPool().connect();
    return {
      dialect: "postgres",
      async query<T = DbRow>(sql: string, params: unknown[] = []): Promise<T[]> {
        const res =
          params.length > 0
            ? await client.query(toPgPlaceholders(sql), params)
            : await client.query(sql);
        return res.rows as T[];
      },
      async execute(sql: string, params: unknown[] = []): Promise<DbExecResult> {
        const isInsert = /^\s*INSERT\s+INTO\b/i.test(sql) && !/\bRETURNING\b/i.test(sql);
        const pgSql = toPgPlaceholders(isInsert ? `${sql.trim().replace(/;$/, "")} RETURNING id` : sql);
        const res = await client.query(pgSql, params);
        return {
          insertId: Number((res.rows[0] as { id?: unknown } | undefined)?.id ?? 0),
          affectedRows: res.rowCount ?? 0,
        };
      },
      async beginTransaction() {
        await client.query("BEGIN");
      },
      async commit() {
        await client.query("COMMIT");
      },
      async rollback() {
        await client.query("ROLLBACK");
      },
      release() {
        client.release();
      },
    };
  }

  const conn = await getMysqlPool().getConnection();
  return {
    dialect: "mysql",
    async query<T = DbRow>(sql: string, params: unknown[] = []): Promise<T[]> {
      const [rows] = await conn.query(sql, params);
      return rows as T[];
    },
    async execute(sql: string, params: unknown[] = []): Promise<DbExecResult> {
      const [result] = await conn.execute(sql, params as never[]);
      const header = result as { insertId?: number; affectedRows?: number };
      return {
        insertId: Number(header.insertId ?? 0),
        affectedRows: Number(header.affectedRows ?? 0),
      };
    },
    async beginTransaction() {
      await conn.beginTransaction();
    },
    async commit() {
      await conn.commit();
    },
    async rollback() {
      await conn.rollback();
    },
    release() {
      conn.release();
    },
  };
}

export async function closePools(): Promise<void> {
  if (global.__pgPool) {
    await global.__pgPool.end();
    global.__pgPool = undefined;
  }
  if (global.__mysqlPool) {
    await global.__mysqlPool.end();
    global.__mysqlPool = undefined;
  }
}

/**
 * Helper untuk mengonversi error koneksi database (PostgreSQL / MySQL) menjadi pesan ramah pengguna.
 */
export function formatDbError(err: unknown): { message: string; code?: string; status: number } {
  const e = err as { code?: string; errno?: number; message?: string };
  const meta = getDbConnectionMeta();

  if (process.env.VERCEL && !meta.hasCloudUrl) {
    return {
      status: 503,
      code: e?.code || "MISSING_DATABASE_URL",
      message:
        "Variabel database (DATABASE_URL / POSTGRES_URL) belum terbaca di deployment Vercel ini. Pastikan Neon Postgres sudah di-Connect ke project ini (centang Production) lalu klik Redeploy di Vercel Dashboard.",
    };
  }

  if (
    e?.code === "ECONNREFUSED" ||
    e?.code === "ENOTFOUND" ||
    e?.code === "ETIMEDOUT" ||
    e?.code === "ENETUNREACH" ||
    e?.code === "28P01" ||
    e?.code === "28000"
  ) {
    return {
      status: 503,
      code: e.code,
      message:
        "Tidak dapat terhubung ke server database. Pastikan Neon Postgres (Vercel Storage) atau MySQL sudah terhubung dan variabel lingkungan (DATABASE_URL / .env.local) sudah sesuai.",
    };
  }
  if (
    e?.code === "ER_BAD_DB_ERROR" ||
    e?.code === "ER_NO_SUCH_TABLE" ||
    e?.code === "42P01" ||
    e?.code === "3D000"
  ) {
    return {
      status: 503,
      code: e.code,
      message:
        "Database atau tabel belum diinisialisasi. Klik tombol 'Buat Tabel Sekarang' di banner atas atau jalankan `npm run db:init`.",
    };
  }
  if (e?.code === "ER_ROW_IS_REFERENCED_2" || e?.code === "23503") {
    return {
      status: 409,
      code: e.code,
      message:
        "Kelompok tebar ini masih memiliki pesanan terkait sehingga tidak bisa dihapus. Batalkan atau hapus pesanan terkait terlebih dahulu.",
    };
  }
  return {
    status: 500,
    code: e?.code,
    message: e?.message || "Terjadi kesalahan pada server database.",
  };
}
