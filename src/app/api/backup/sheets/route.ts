import { NextRequest, NextResponse } from "next/server";
import { getApiSession, unauthorizedResponse } from "@/lib/auth";
import { getSheetsBackupConfig, runGoogleSheetsBackup } from "@/lib/sheets-backup";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const session = await getApiSession(req);
  if (!session) return unauthorizedResponse();

  const cfg = getSheetsBackupConfig();
  return NextResponse.json({
    configured: cfg.configured,
    sheetUrl: cfg.sheetUrl,
    schedule: "Setiap hari jam 22.00 WIB (menimpa 1 file yang sama)",
  });
}

export async function POST(req: NextRequest) {
  const session = await getApiSession(req);
  if (!session) return unauthorizedResponse();

  try {
    const result = await runGoogleSheetsBackup("manual");
    if (!result.ok) {
      return NextResponse.json(
        { ok: false, error: result.message, configured: false },
        { status: 400 }
      );
    }
    return NextResponse.json(result);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Gagal menjalankan backup ke Google Sheets.";
    return NextResponse.json({ ok: false, error: msg }, { status: 500 });
  }
}

