import fs from "node:fs";
import path from "node:path";
import dotenv from "dotenv";
import mysql from "mysql2/promise";
import { ensureDefaultAdmin } from "../src/lib/auth";
import { closePools, getDbDialect, query } from "../src/lib/db";

// Muat .env.local lebih dulu, lalu fallback ke .env
dotenv.config({ path: path.resolve(process.cwd(), ".env.local") });
dotenv.config({ path: path.resolve(process.cwd(), ".env") });

async function initPostgres() {
  const schemaPath = path.resolve(process.cwd(), "database", "schema.postgres.sql");
  const schemaSql = fs.readFileSync(schemaPath, "utf8");
  console.log("Menghubungkan ke PostgreSQL (Neon / Vercel Postgres)...");
  try {
    await query(schemaSql);
    const admin = await ensureDefaultAdmin();
    console.log(
      `Skema database PostgreSQL berhasil diinisialisasi!${admin.created ? ` Akun admin (${admin.email}) dibuat.` : ""}`
    );
  } finally {
    await closePools();
  }
}

async function initMysql() {
  const schemaPath = path.resolve(process.cwd(), "database", "schema.sql");
  const schemaSql = fs.readFileSync(schemaPath, "utf8");

  const databaseUrl = process.env.DATABASE_URL?.trim();
  const isMysqlUrl = Boolean(databaseUrl && /^mysql2?:\/\//i.test(databaseUrl));
  const useSsl =
    process.env.DB_SSL === "true" ||
    process.env.DB_SSL === "1" ||
    (isMysqlUrl && databaseUrl
      ? /ssl=|ssl-mode=REQUIRED|tidbcloud|aivencloud|psdb\.cloud/i.test(databaseUrl)
      : false);

  let host = process.env.DB_HOST || "127.0.0.1";
  let port = Number(process.env.DB_PORT || 3306);
  let user = process.env.DB_USER || "root";
  let password = process.env.DB_PASSWORD || "";
  let dbName = process.env.DB_NAME || "stok_benih_padi";

  if (isMysqlUrl && databaseUrl) {
    const parsed = new URL(databaseUrl);
    host = parsed.hostname;
    port = parsed.port ? Number(parsed.port) : 3306;
    user = decodeURIComponent(parsed.username);
    password = decodeURIComponent(parsed.password);
    dbName = parsed.pathname.replace(/^\//, "");
  }

  console.log(`Menghubungkan ke MySQL ${host}:${port} (database: ${dbName})...`);

  const baseConn = await mysql.createConnection({
    host,
    port,
    user,
    password,
    multipleStatements: true,
    ...(useSsl
      ? { ssl: { minVersion: "TLSv1.2", rejectUnauthorized: process.env.DB_SSL_REJECT_UNAUTHORIZED !== "false" } }
      : {}),
  });

  try {
    await baseConn.query(
      `CREATE DATABASE IF NOT EXISTS \`${dbName}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
    );
    await baseConn.query(`USE \`${dbName}\``);
    await baseConn.query(schemaSql);
    console.log(`Skema database '${dbName}' berhasil diinisialisasi!`);
  } finally {
    await baseConn.end();
  }

  try {
    const admin = await ensureDefaultAdmin();
    if (admin.created) {
      console.log(`Akun admin (${admin.email}) berhasil dibuat!`);
    }
  } finally {
    await closePools();
  }
}

async function main() {
  if (getDbDialect() === "postgres") {
    await initPostgres();
  } else {
    await initMysql();
  }
}

main().catch((err) => {
  console.error("Gagal inisialisasi database:", err);
  process.exit(1);
});
