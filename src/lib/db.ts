import mysql, { Pool, PoolOptions, RowDataPacket, ResultSetHeader } from "mysql2/promise";

declare global {
  // Reuse connection pool across hot reloads in Next.js dev & warm Vercel lambdas
  // eslint-disable-next-line no-var
  var __mysqlPool: Pool | undefined;
}

function buildPoolConfig(): PoolOptions {
  const databaseUrl = process.env.DATABASE_URL?.trim();
  const useSsl =
    process.env.DB_SSL === "true" ||
    process.env.DB_SSL === "1" ||
    (databaseUrl ? /ssl=|ssl-mode=REQUIRED|tidbcloud|aivencloud|psdb\.cloud/i.test(databaseUrl) : false);

  if (databaseUrl) {
    const parsed = new URL(databaseUrl);
    const config: PoolOptions = {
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
      dateStrings: true, // Always return DATE/DATETIME as YYYY-MM-DD strings (no timezone drift!)
      decimalNumbers: true, // Return DECIMAL columns as JS numbers
    };

    if (useSsl) {
      config.ssl = {
        minVersion: "TLSv1.2",
        rejectUnauthorized: process.env.DB_SSL_REJECT_UNAUTHORIZED !== "false",
      };
    }

    return config;
  }

  const config: PoolOptions = {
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

export function getPool(): Pool {
  if (!global.__mysqlPool) {
    global.__mysqlPool = mysql.createPool(buildPoolConfig());
  }
  return global.__mysqlPool;
}

export async function query<T extends RowDataPacket[]>(
  sql: string,
  params: unknown[] = []
): Promise<T> {
  const pool = getPool();
  const [rows] = await pool.query<T>(sql, params);
  return rows;
}

export async function execute(
  sql: string,
  params: Parameters<Pool["execute"]>[1] = []
): Promise<ResultSetHeader> {
  const pool = getPool();
  const [result] = await pool.execute<ResultSetHeader>(sql, params);
  return result;
}

/**
 * Helper untuk mengonversi error koneksi MySQL menjadi pesan yang ramah pengguna.
 */
export function formatDbError(err: unknown): { message: string; code?: string; status: number } {
  const e = err as { code?: string; errno?: number; message?: string };
  if (e?.code === "ECONNREFUSED" || e?.code === "ENOTFOUND" || e?.code === "ETIMEDOUT") {
    return {
      status: 503,
      code: e.code,
      message:
        "Tidak dapat terhubung ke server MySQL. Pastikan layanan MySQL aktif dan variabel lingkungan (.env.local / Vercel Env) sudah sesuai.",
    };
  }
  if (e?.code === "ER_BAD_DB_ERROR" || e?.code === "ER_NO_SUCH_TABLE") {
    return {
      status: 503,
      code: e.code,
      message:
        "Database atau tabel belum diinisialisasi. Jalankan `npm run db:init` atau klik tombol Inisialisasi Tabel di halaman Pengaturan/Banner.",
    };
  }
  if (e?.code === "ER_ROW_IS_REFERENCED_2") {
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
