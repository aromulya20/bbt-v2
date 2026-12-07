import { NextRequest, NextResponse } from "next/server";
import { getApiSession, unauthorizedResponse } from "@/lib/auth";
import { formatDbError, query } from "@/lib/db";
import { addDaysISO, getTodayISO, normalizePatok } from "@/lib/format";
import { listKelompokTebar, listPesanan } from "@/lib/queries";
import type { DashboardSummary } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const session = await getApiSession(req);
  if (!session) return unauthorizedResponse();

  try {
    const today = getTodayISO();
    const tomorrow = addDaysISO(today, 1);
    const next7 = addDaysISO(today, 7);
    const monthStart = `${today.slice(0, 7)}-01`;
    const [yearNum, monthNum] = today.slice(0, 7).split("-").map(Number);
    const lastDay = new Date(Date.UTC(yearNum, monthNum, 0)).getUTCDate();
    const monthEnd = `${today.slice(0, 7)}-${String(lastDay).padStart(2, "0")}`;

    const [batches, allOrders, payTodayRows, payMonthRows, omzetMonthRows, piutangRows] =
      await Promise.all([
        listKelompokTebar(),
        listPesanan(),
        query<{ total: number }>(
          `SELECT COALESCE(SUM(pb.jumlah), 0) AS total
           FROM pembayaran pb
           JOIN pesanan p ON p.id = pb.pesanan_id
           WHERE p.status_pesanan != 'dibatalkan' AND pb.tanggal_bayar = ?`,
          [today]
        ),
        query<{ total: number }>(
          `SELECT COALESCE(SUM(pb.jumlah), 0) AS total
           FROM pembayaran pb
           JOIN pesanan p ON p.id = pb.pesanan_id
           WHERE p.status_pesanan != 'dibatalkan' AND pb.tanggal_bayar BETWEEN ? AND ?`,
          [monthStart, monthEnd]
        ),
        query<{ total: number }>(
          `SELECT COALESCE(SUM(harga_total), 0) AS total
           FROM pesanan
           WHERE status_pesanan != 'dibatalkan' AND tanggal_pesan BETWEEN ? AND ?`,
          [monthStart, monthEnd]
        ),
        query<{ total: number }>(
          `SELECT COALESCE(SUM(GREATEST(0, harga_total - total_dibayar)), 0) AS total
           FROM pesanan
           WHERE status_pesanan != 'dibatalkan' AND status_bayar != 'lunas'`
        ),
      ]);

    const activeOrders = allOrders.filter((o) => o.status_pesanan !== "dibatalkan");
    const activeBatches = batches.filter((b) => b.status !== "selesai");

    const jadwalHariIni = activeOrders.filter(
      (o) =>
        o.status_pesanan !== "selesai" &&
        (o.tanggal_daut === today || o.tanggal_kirim === today)
    );
    const jadwalBesok = activeOrders.filter(
      (o) =>
        o.status_pesanan !== "selesai" &&
        (o.tanggal_daut === tomorrow || o.tanggal_kirim === tomorrow)
    );
    const jadwalMingguIni = activeOrders.filter(
      (o) =>
        o.status_pesanan !== "selesai" &&
        ((o.tanggal_daut >= today && o.tanggal_daut <= next7) ||
          (o.tanggal_kirim >= today && o.tanggal_kirim <= next7))
    );

    // Group active orders by batch for preview inside dashboard cards
    const ordersByBatch: Record<number, typeof activeOrders> = {};
    for (const o of activeOrders) {
      if (!ordersByBatch[o.kelompok_tebar_id]) ordersByBatch[o.kelompok_tebar_id] = [];
      ordersByBatch[o.kelompok_tebar_id].push(o);
    }

    const summary: DashboardSummary = {
      total_batch_aktif: activeBatches.length,
      total_stok_estimasi: normalizePatok(
        activeBatches.reduce((acc, b) => acc + b.estimasi_patok, 0)
      ),
      total_stok_terjual: normalizePatok(
        activeBatches.reduce((acc, b) => acc + b.terjual_patok, 0)
      ),
      total_stok_sisa: normalizePatok(
        activeBatches.reduce((acc, b) => acc + b.sisa_patok, 0)
      ),
      total_bijian_terjual: activeBatches.reduce((acc, b) => acc + b.terjual_bijian, 0),
      pesanan_aktif: activeOrders.filter((o) => o.status_pesanan !== "selesai").length,
      jadwal_hari_ini: jadwalHariIni.length,
      jadwal_besok: jadwalBesok.length,
      jadwal_minggu_ini: jadwalMingguIni.length,
      kas_masuk_hari_ini: Number(payTodayRows[0]?.total || 0),
      kas_masuk_bulan_ini: Number(payMonthRows[0]?.total || 0),
      omzet_bulan_ini: Number(omzetMonthRows[0]?.total || 0),
      total_piutang: Number(piutangRows[0]?.total || 0),
      batch_siap_daut: activeBatches.filter((b) => b.umur_hari >= 14 && b.sisa_patok > 0.0005)
        .length,
    };

    const batchesWithPreview = batches.map((b) => ({
      ...b,
      pesanan_terbaru: (ordersByBatch[b.id] || []).slice(0, 4),
    }));

    const seenTodayTomorrow = new Set<number>();
    const jadwalHariIniBesok = [...jadwalHariIni, ...jadwalBesok].filter((o) => {
      if (seenTodayTomorrow.has(o.id)) return false;
      seenTodayTomorrow.add(o.id);
      return true;
    });

    return NextResponse.json({
      today,
      tomorrow,
      summary,
      batches: batchesWithPreview,
      jadwal_hari_ini: jadwalHariIni,
      jadwal_besok: jadwalBesok,
      jadwal_terdekat: jadwalHariIniBesok,
    });
  } catch (err) {
    const formatted = formatDbError(err);
    return NextResponse.json(
      { error: formatted.message, code: formatted.code },
      { status: formatted.status }
    );
  }
}

