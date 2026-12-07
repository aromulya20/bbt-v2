import { NextResponse } from "next/server";
import type { RowDataPacket } from "mysql2/promise";
import { formatDbError, query } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await query<RowDataPacket[]>("SELECT 1 AS ok");
    const tables = await query<RowDataPacket[]>(
      `SELECT table_name FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name IN ('kelompok_tebar', 'pesanan', 'pembayaran')`
    );
    const initialized = tables.length === 3;
    return NextResponse.json({
      ok: true,
      initialized,
      tables: tables.map((t) => t.table_name || t.TABLE_NAME),
    });
  } catch (err) {
    const formatted = formatDbError(err);
    return NextResponse.json(
      { ok: false, initialized: false, error: formatted.message, code: formatted.code },
      { status: formatted.status }
    );
  }
}

