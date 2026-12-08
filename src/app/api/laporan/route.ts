import { NextRequest, NextResponse } from "next/server";
import { getApiSession, unauthorizedResponse } from "@/lib/auth";
import { formatDbError, query, type DbRow } from "@/lib/db";
import { addDaysISO, getTodayISO, normalizePatok } from "@/lib/format";
import { mapOrderRow, mapPaymentRow } from "@/lib/queries";
import type { LaporanPeriodItem, LaporanResponse } from "@/lib/types";

export const dynamic = "force-dynamic";

const BULAN_INDO = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "Mei",
  "Jun",
  "Jul",
  "Agu",
  "Sep",
  "Okt",
  "Nov",
  "Des",
];

function getWeekStartMonday(dateISO: string): string {
  const [y, m, d] = dateISO.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const day = dt.getUTCDay(); // 0=Sun..6=Sat
  const diff = day === 0 ? -6 : 1 - day;
  dt.setUTCDate(dt.getUTCDate() + diff);
  return dt.toISOString().slice(0, 10);
}

function formatShortDayMonth(dateISO: string): string {
  const [, m, d] = dateISO.split("-").map(Number);
  return `${d} ${BULAN_INDO[(m || 1) - 1]}`;
}

export async function GET(req: NextRequest) {
  const session = await getApiSession(req);
  if (!session) return unauthorizedResponse();

  try {
    const { searchParams } = new URL(req.url);
    const today = getTodayISO();
    const periodeParam = searchParams.get("periode") || "harian";
    const periode: "harian" | "mingguan" | "bulanan" =
      periodeParam === "mingguan" || periodeParam === "bulanan" ? periodeParam : "harian";

    let startDate: string;
    let endDate: string;
    const buckets: LaporanPeriodItem[] = [];

    if (periode === "harian") {
      // Default: bulan terpilih (YYYY-MM), pecah per tanggal
      const rawMonth = searchParams.get("month") || "";
      const monthStr = /^\d{4}-(0[1-9]|1[0-2])$/.test(rawMonth) ? rawMonth : today.slice(0, 7);
      const [y, m] = monthStr.split("-").map(Number);
      const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
      startDate = `${monthStr}-01`;
      endDate = `${monthStr}-${String(daysInMonth).padStart(2, "0")}`;

      for (let d = 1; d <= daysInMonth; d++) {
        const key = `${monthStr}-${String(d).padStart(2, "0")}`;
        buckets.push({
          key,
          label: `${d} ${BULAN_INDO[m - 1]}`,
          kas_masuk: 0,
          omzet: 0,
          jumlah_pesanan: 0,
          total_patok: 0,
          total_bijian: 0,
        });
      }
    } else if (periode === "mingguan") {
      // Default: 8 minggu terakhir sampai minggu ini (atau sesuai parameter anchor/end)
      const parsedWeeks = Number(searchParams.get("weeks") || 8);
      const weeksCount = Number.isFinite(parsedWeeks) ? Math.min(24, Math.max(4, Math.round(parsedWeeks))) : 8;
      const rawEnd = searchParams.get("end") || "";
      const endAnchor = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(rawEnd) ? rawEnd : today;
      const lastWeekStart = getWeekStartMonday(endAnchor);
      const firstWeekStart = addDaysISO(lastWeekStart, -(weeksCount - 1) * 7);
      startDate = firstWeekStart;
      endDate = addDaysISO(lastWeekStart, 6);

      for (let i = 0; i < weeksCount; i++) {
        const ws = addDaysISO(firstWeekStart, i * 7);
        const we = addDaysISO(ws, 6);
        buckets.push({
          key: ws,
          label: `${formatShortDayMonth(ws)} – ${formatShortDayMonth(we)}`,
          kas_masuk: 0,
          omzet: 0,
          jumlah_pesanan: 0,
          total_patok: 0,
          total_bijian: 0,
        });
      }
    } else {
      // bulanan: 1 tahun penuh (Jan..Des)
      const rawYear = searchParams.get("year") || "";
      const yearStr = /^\d{4}$/.test(rawYear) ? rawYear : today.slice(0, 4);
      startDate = `${yearStr}-01-01`;
      endDate = `${yearStr}-12-31`;

      for (let m = 1; m <= 12; m++) {
        const key = `${yearStr}-${String(m).padStart(2, "0")}`;
        buckets.push({
          key,
          label: `${BULAN_INDO[m - 1]} ${yearStr}`,
          kas_masuk: 0,
          omzet: 0,
          jumlah_pesanan: 0,
          total_patok: 0,
          total_bijian: 0,
        });
      }
    }

    const [paymentRows, orderRows, piutangAllRows] = await Promise.all([
      query<DbRow>(
        `SELECT pb.*, p.kode_pesanan, p.nama_pembeli, kt.varietas
         FROM pembayaran pb
         JOIN pesanan p ON p.id = pb.pesanan_id
         JOIN kelompok_tebar kt ON kt.id = p.kelompok_tebar_id
         WHERE p.status_pesanan != 'dibatalkan'
           AND pb.tanggal_bayar BETWEEN ? AND ?
         ORDER BY pb.tanggal_bayar DESC, pb.id DESC`,
        [startDate, endDate]
      ),
      query<DbRow>(
        `SELECT p.*, kt.kode_batch, kt.varietas, kt.tanggal_tebar
         FROM pesanan p
         JOIN kelompok_tebar kt ON kt.id = p.kelompok_tebar_id
         WHERE p.status_pesanan != 'dibatalkan'
           AND p.tanggal_pesan BETWEEN ? AND ?
         ORDER BY p.tanggal_pesan DESC, p.id DESC`,
        [startDate, endDate]
      ),
      query<{ total: number }>(
        `SELECT COALESCE(SUM(GREATEST(0, harga_total - total_dibayar)), 0) AS total
         FROM pesanan
         WHERE status_pesanan != 'dibatalkan' AND status_bayar != 'lunas'`
      ),
    ]);

    const pembayaran = paymentRows.map((r) => mapPaymentRow(r as never));
    const pesanan = orderRows.map((r) => mapOrderRow(r as never, today));

    const bucketMap = new Map<string, LaporanPeriodItem>(buckets.map((b) => [b.key, b]));

    const getBucketKey = (dateISO: string): string => {
      if (periode === "harian") return dateISO.slice(0, 10);
      if (periode === "mingguan") return getWeekStartMonday(dateISO.slice(0, 10));
      return dateISO.slice(0, 7);
    };

    for (const pay of pembayaran) {
      const b = bucketMap.get(getBucketKey(pay.tanggal_bayar));
      if (b) b.kas_masuk += pay.jumlah;
    }

    const varietasMap = new Map<
      string,
      {
        varietas: string;
        jumlah_pesanan: number;
        total_patok: number;
        total_bijian: number;
        omzet: number;
        terbayar: number;
      }
    >();

    for (const ord of pesanan) {
      const b = bucketMap.get(getBucketKey(ord.tanggal_pesan));
      if (b) {
        b.omzet += ord.harga_total;
        b.jumlah_pesanan += 1;
        b.total_patok = normalizePatok(b.total_patok + ord.jumlah_patok);
        b.total_bijian += ord.jumlah_bijian || 0;
      }

      const vName = ord.varietas || "Lainnya";
      const vEntry = varietasMap.get(vName) || {
        varietas: vName,
        jumlah_pesanan: 0,
        total_patok: 0,
        total_bijian: 0,
        omzet: 0,
        terbayar: 0,
      };
      vEntry.jumlah_pesanan += 1;
      vEntry.total_patok = normalizePatok(vEntry.total_patok + ord.jumlah_patok);
      vEntry.total_bijian += ord.jumlah_bijian || 0;
      vEntry.omzet += ord.harga_total;
      vEntry.terbayar += ord.total_dibayar;
      varietasMap.set(vName, vEntry);
    }

    const totalKasMasuk = pembayaran.reduce((s, p) => s + p.jumlah, 0);
    const totalOmzet = pesanan.reduce((s, o) => s + o.harga_total, 0);
    const piutangPeriode = pesanan.reduce((s, o) => s + o.sisa_bayar, 0);
    const totalPatok = normalizePatok(pesanan.reduce((s, o) => s + o.jumlah_patok, 0));
    const totalBijian = pesanan.reduce((s, o) => s + (o.jumlah_bijian || 0), 0);

    const response: LaporanResponse = {
      periode,
      start_date: startDate,
      end_date: endDate,
      ringkasan: {
        kas_masuk: totalKasMasuk,
        omzet: totalOmzet,
        piutang_periode: piutangPeriode,
        total_piutang_semua: Number(piutangAllRows[0]?.total || 0),
        jumlah_pesanan: pesanan.length,
        jumlah_pembayaran: pembayaran.length,
        total_patok: totalPatok,
        total_bijian: totalBijian,
      },
      series: buckets,
      per_varietas: Array.from(varietasMap.values()).sort((a, b) => b.omzet - a.omzet),
      transaksi_pembayaran: pembayaran,
      daftar_pesanan: pesanan,
    };

    return NextResponse.json(response);
  } catch (err) {
    const formatted = formatDbError(err);
    return NextResponse.json(
      { error: formatted.message, code: formatted.code },
      { status: formatted.status }
    );
  }
}

