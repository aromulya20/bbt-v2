import { NextRequest, NextResponse } from "next/server";
import { getApiSession, unauthorizedResponse } from "@/lib/auth";
import { formatDbError } from "@/lib/db";
import { addDaysISO, getTodayISO, normalizePatok } from "@/lib/format";
import { listPesanan } from "@/lib/queries";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const session = await getApiSession(req);
  if (!session) return unauthorizedResponse();

  try {
    const today = getTodayISO();
    const tomorrow = addDaysISO(today, 1);

    const orders = await listPesanan({
      start_daut: today,
      end_daut: tomorrow,
    });

    // Fokus pengingat untuk pesanan yang belum didaut (status terjadwal)
    const pendingDaut = orders.filter((o) => o.status_pesanan === "terjadwal");
    const besokH1 = pendingDaut.filter((o) => o.tanggal_daut === tomorrow);
    const hariIni = pendingDaut.filter((o) => o.tanggal_daut === today);

    return NextResponse.json({
      today,
      tomorrow,
      h1: besokH1,
      hari_ini: hariIni,
      summary: {
        count_h1: besokH1.length,
        patok_h1: normalizePatok(besokH1.reduce((s, o) => s + o.jumlah_patok, 0)),
        count_hari_ini: hariIni.length,
        patok_hari_ini: normalizePatok(hariIni.reduce((s, o) => s + o.jumlah_patok, 0)),
      },
    });
  } catch (err) {
    const formatted = formatDbError(err);
    return NextResponse.json(
      { error: formatted.message, code: formatted.code },
      { status: formatted.status }
    );
  }
}
