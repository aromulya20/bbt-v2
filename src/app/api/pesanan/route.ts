import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getApiSession, unauthorizedResponse } from "@/lib/auth";
import { formatDbError, getConnection, type DbConnection } from "@/lib/db";
import { formatPatok, getTodayISO, normalizePatok, patokFromSatuan } from "@/lib/format";
import { generateKodePesanan, getPesananById, listPesanan } from "@/lib/queries";

export const dynamic = "force-dynamic";

const createPesananSchema = z.object({
  kelompok_tebar_id: z.coerce.number().int().positive("Pilih kelompok tebar benih terlebih dahulu"),
  nama_pembeli: z.string().trim().min(1, "Nama pembeli wajib diisi").max(120),
  no_hp: z.string().trim().max(30).optional().nullable(),
  alamat: z.string().trim().max(255).optional().nullable(),
  satuan_pilihan: z.enum([
    "1_patok",
    "1_2_patok",
    "1_3_patok",
    "1_4_patok",
    "custom_patok",
    "bijian",
  ]),
  custom_patok: z.coerce.number().optional(),
  jumlah_bijian: z
    .union([z.coerce.number().int().positive(), z.literal(""), z.null(), z.undefined()])
    .transform((v) => (typeof v === "number" && v > 0 ? v : null)),
  patok_setara_bijian: z
    .union([z.coerce.number().min(0), z.literal(""), z.null(), z.undefined()])
    .transform((v) => (typeof v === "number" ? v : null)),
  harga_total: z.coerce.number().min(0, "Harga total tidak boleh negatif"),
  dp_awal: z.coerce.number().min(0, "DP tidak boleh negatif").default(0),
  bayar_lunas: z.boolean().optional().default(false),
  metode_bayar: z.enum(["tunai", "transfer"]).optional().default("tunai"),
  tanggal_pesan: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  tanggal_daut: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Tanggal daut wajib diisi"),
  tanggal_kirim: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional()
    .nullable(),
  metode_pengambilan: z.enum(["dikirim", "diambil"]),
  catatan: z.string().trim().max(1000).optional().nullable(),
});

export async function GET(req: NextRequest) {
  const session = await getApiSession(req);
  if (!session) return unauthorizedResponse();

  try {
    const { searchParams } = new URL(req.url);
    const batchIdParam = searchParams.get("kelompok_tebar_id");
    const data = await listPesanan({
      kelompok_tebar_id: batchIdParam ? Number(batchIdParam) : undefined,
      status_pesanan: searchParams.get("status_pesanan") || undefined,
      status_bayar: searchParams.get("status_bayar") || undefined,
      metode_pengambilan: searchParams.get("metode_pengambilan") || undefined,
      search: searchParams.get("search") || undefined,
      start_daut: searchParams.get("start_daut") || undefined,
      end_daut: searchParams.get("end_daut") || undefined,
    });
    return NextResponse.json({ data });
  } catch (err) {
    const formatted = formatDbError(err);
    return NextResponse.json(
      { error: formatted.message, code: formatted.code },
      { status: formatted.status }
    );
  }
}

export async function POST(req: NextRequest) {
  const session = await getApiSession(req);
  if (!session) return unauthorizedResponse();

  let conn: DbConnection | null = null;
  let inTx = false;

  try {
    const body = await req.json();
    const parsed = createPesananSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Data pesanan tidak valid." },
        { status: 400 }
      );
    }

    const d = parsed.data;
    if (d.satuan_pilihan === "custom_patok" && (!d.custom_patok || d.custom_patok <= 0)) {
      return NextResponse.json({ error: "Isi jumlah patok yang valid (> 0)." }, { status: 400 });
    }
    if (d.satuan_pilihan === "bijian" && (!d.jumlah_bijian || d.jumlah_bijian <= 0)) {
      return NextResponse.json({ error: "Isi jumlah bijian yang valid (> 0)." }, { status: 400 });
    }

    const hargaTotal = Math.round(d.harga_total);
    const initialPay = d.bayar_lunas ? hargaTotal : Math.round(d.dp_awal);

    if (initialPay > hargaTotal && hargaTotal > 0) {
      return NextResponse.json(
        { error: "Nominal DP tidak boleh melebihi total harga pesanan." },
        { status: 400 }
      );
    }

    conn = await getConnection();
    await conn.beginTransaction();
    inTx = true;

    // Lock batch row to ensure accurate stock deduction
    const batchRows = await conn.query<{
      id: number;
      varietas: string;
      estimasi_patok: number;
      biji_per_patok: number | null;
      status: string;
    }>(
      `SELECT id, varietas, estimasi_patok, biji_per_patok, status
       FROM kelompok_tebar WHERE id = ? FOR UPDATE`,
      [d.kelompok_tebar_id]
    );

    if (!batchRows.length) {
      await conn.rollback();
      inTx = false;
      return NextResponse.json({ error: "Kelompok tebar tidak ditemukan." }, { status: 404 });
    }

    const batch = batchRows[0];
    if (batch.status === "selesai") {
      await conn.rollback();
      inTx = false;
      return NextResponse.json(
        { error: "Kelompok tebar ini sudah berstatus selesai dan tidak bisa menerima pesanan baru." },
        { status: 400 }
      );
    }

    const jumlahPatok = patokFromSatuan(
      d.satuan_pilihan,
      d.custom_patok,
      d.jumlah_bijian ?? undefined,
      batch.biji_per_patok !== null ? Number(batch.biji_per_patok) : null,
      d.patok_setara_bijian
    );

    const usedRows = await conn.query<{ terjual: number }>(
      `SELECT COALESCE(SUM(jumlah_patok), 0) AS terjual
       FROM pesanan
       WHERE kelompok_tebar_id = ? AND status_pesanan != 'dibatalkan'`,
      [d.kelompok_tebar_id]
    );

    const estimasi = normalizePatok(Number(batch.estimasi_patok || 0));
    const terjual = normalizePatok(Number(usedRows[0]?.terjual || 0));
    const sisa = normalizePatok(estimasi - terjual);

    if (jumlahPatok > 0 && jumlahPatok > sisa + 0.002) {
      await conn.rollback();
      inTx = false;
      return NextResponse.json(
        {
          error: `Stok kelompok tebar ${batch.varietas} tidak mencukupi. Sisa stok saat ini: ${formatPatok(sisa)}, diminta: ${formatPatok(jumlahPatok)}.`,
        },
        { status: 400 }
      );
    }

    const tanggalPesan = d.tanggal_pesan || getTodayISO();
    const tanggalKirim = d.tanggal_kirim || d.tanggal_daut;
    const kodePesanan = await generateKodePesanan(tanggalPesan);

    let statusBayar: "belum_bayar" | "dp" | "lunas" = "belum_bayar";
    if (hargaTotal > 0 && initialPay >= hargaTotal) {
      statusBayar = "lunas";
    } else if (initialPay > 0) {
      statusBayar = "dp";
    } else if (hargaTotal === 0 && d.bayar_lunas) {
      statusBayar = "lunas";
    }

    const insertRes = await conn.execute(
      `INSERT INTO pesanan (
        kode_pesanan, kelompok_tebar_id, nama_pembeli, no_hp, alamat,
        satuan_pilihan, jumlah_patok, jumlah_bijian,
        harga_total, dp_awal, total_dibayar, status_bayar,
        tanggal_pesan, tanggal_daut, tanggal_kirim,
        metode_pengambilan, status_pesanan, catatan
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'terjadwal', ?)`,
      [
        kodePesanan,
        d.kelompok_tebar_id,
        d.nama_pembeli,
        d.no_hp || null,
        d.alamat || null,
        d.satuan_pilihan,
        jumlahPatok,
        d.satuan_pilihan === "bijian" ? d.jumlah_bijian : null,
        hargaTotal,
        initialPay,
        initialPay,
        statusBayar,
        tanggalPesan,
        d.tanggal_daut,
        tanggalKirim,
        d.metode_pengambilan,
        d.catatan || null,
      ]
    );

    const pesananId = insertRes.insertId;

    if (initialPay > 0) {
      const jenis = statusBayar === "lunas" ? "lunas_langsung" : "dp";
      await conn.execute(
        `INSERT INTO pembayaran (pesanan_id, tanggal_bayar, jenis, jumlah, metode, catatan)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [
          pesananId,
          tanggalPesan,
          jenis,
          initialPay,
          d.metode_bayar,
          jenis === "lunas_langsung" ? "Pembayaran lunas saat pesan" : "DP awal saat pesan",
        ]
      );
    }

    // Sinkronkan status batch jika sisa habis
    const newSisa = normalizePatok(sisa - jumlahPatok);
    if (newSisa <= 0.0005) {
      await conn.execute(
        `UPDATE kelompok_tebar SET status = 'habis', updated_at = CURRENT_TIMESTAMP WHERE id = ? AND status = 'aktif'`,
        [d.kelompok_tebar_id]
      );
    }

    await conn.commit();
    inTx = false;
    conn.release();
    conn = null;

    const created = await getPesananById(pesananId);
    return NextResponse.json(
      { data: created, message: "Pesanan pembelian berhasil dicatat." },
      { status: 201 }
    );
  } catch (err) {
    if (conn && inTx) {
      try {
        await conn.rollback();
      } catch {
        // ignore rollback error
      }
    }
    const formatted = formatDbError(err);
    return NextResponse.json(
      { error: formatted.message, code: formatted.code },
      { status: formatted.status }
    );
  } finally {
    if (conn) conn.release();
  }
}

