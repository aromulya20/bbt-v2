import { NextResponse } from "next/server";
import { formatDbError, getDbConnectionMeta, query } from "@/lib/db";

export const dynamic = "force-dynamic";

const REQUIRED_TABLES = [
  "kelompok_tebar",
  "pesanan",
  "pembayaran",
  "user",
  "session",
  "account",
  "verification",
] as const;

export async function GET() {
  const meta = getDbConnectionMeta();
  const { dialect, matchedEnvKey } = meta;
  try {
    await query("SELECT 1 AS ok");
    const tables = await query<{ table_name?: string; TABLE_NAME?: string }>(
      dialect === "postgres"
        ? `SELECT table_name FROM information_schema.tables WHERE table_schema = current_schema() AND table_name IN ('kelompok_tebar', 'pesanan', 'pembayaran', 'user', 'session', 'account', 'verification')`
        : `SELECT table_name FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name IN ('kelompok_tebar', 'pesanan', 'pembayaran', 'user', 'session', 'account', 'verification')`
    );
    const foundNames = tables.map((t) => String(t.table_name || t.TABLE_NAME));
    const missingTables = REQUIRED_TABLES.filter((name) => !foundNames.includes(name));
    const initialized = missingTables.length === 0;
    return NextResponse.json({
      ok: true,
      dialect,
      matchedEnvKey,
      initialized,
      tables: foundNames,
      missingTables,
    });
  } catch (err) {
    const formatted = formatDbError(err);
    return NextResponse.json(
      {
        ok: false,
        dialect,
        matchedEnvKey,
        initialized: false,
        error: formatted.message,
        code: formatted.code,
      },
      { status: formatted.status }
    );
  }
}
