import { NextRequest, NextResponse } from "next/server";
import { getApiSession, unauthorizedResponse } from "@/lib/auth";
import { formatDbError } from "@/lib/db";
import { addDaysISO, getTodayISO } from "@/lib/format";
import { listPesanan } from "@/lib/queries";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const session = await getApiSession(req);
  if (!session) return unauthorizedResponse();

  try {
    const { searchParams } = new URL(req.url);
    const today = getTodayISO();
    const rawMonth = searchParams.get("month") || "";
    const month = /^\d{4}-(0[1-9]|1[0-2])$/.test(rawMonth) ? rawMonth : today.slice(0, 7); // YYYY-MM
    const metode = searchParams.get("metode") || "semua"; // semua | dikirim | diambil
    const status = searchParams.get("status") || "aktif"; // aktif | semua | terjadwal | sudah_daut | selesai

    const orders = await listPesanan({
      metode_pengambilan: metode !== "semua" ? metode : undefined,
    });

    const filtered = orders.filter((o) => {
      if (o.status_pesanan === "dibatalkan") return false;
      if (status === "aktif") return o.status_pesanan !== "selesai";
      if (status !== "semua") return o.status_pesanan === status;
      return true;
    });

    // Ringkasan tanggal untuk tampilan kalender bulanan (berdasarkan tanggal daut & tanggal kirim)
    const dateSummary: Record<
      string,
      { dautCount: number; kirimCount: number; ambilCount: number; totalPatok: number }
    > = {};

    const ensureDate = (dt: string) => {
      if (!dateSummary[dt]) {
        dateSummary[dt] = { dautCount: 0, kirimCount: 0, ambilCount: 0, totalPatok: 0 };
      }
      return dateSummary[dt];
    };

    for (const o of filtered) {
      if (o.tanggal_daut.startsWith(month)) {
        const entry = ensureDate(o.tanggal_daut);
        entry.dautCount += 1;
        entry.totalPatok += o.jumlah_patok;
      }
      if (o.tanggal_kirim.startsWith(month)) {
        const entry = ensureDate(o.tanggal_kirim);
        if (o.metode_pengambilan === "dikirim") {
          entry.kirimCount += 1;
        } else {
          entry.ambilCount += 1;
        }
      }
    }

    const tomorrow = addDaysISO(today, 1);
    const next7 = addDaysISO(today, 7);

    const counters = {
      hari_ini: filtered.filter((o) => o.tanggal_daut === today || o.tanggal_kirim === today).length,
      besok: filtered.filter((o) => o.tanggal_daut === tomorrow || o.tanggal_kirim === tomorrow).length,
      minggu_ini: filtered.filter(
        (o) =>
          (o.tanggal_daut >= today && o.tanggal_daut <= next7) ||
          (o.tanggal_kirim >= today && o.tanggal_kirim <= next7)
      ).length,
      dikirim: filtered.filter((o) => o.metode_pengambilan === "dikirim").length,
      diambil: filtered.filter((o) => o.metode_pengambilan === "diambil").length,
      terlambat: filtered.filter(
        (o) => o.status_pesanan === "terjadwal" && o.tanggal_daut < today
      ).length,
    };

    return NextResponse.json({
      today,
      month,
      counters,
      date_summary: dateSummary,
      data: filtered,
    });
  } catch (err) {
    const formatted = formatDbError(err);
    return NextResponse.json(
      { error: formatted.message, code: formatted.code },
      { status: formatted.status }
    );
  }
}

