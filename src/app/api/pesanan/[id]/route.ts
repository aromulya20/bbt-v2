import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getApiSession, unauthorizedResponse } from "@/lib/auth";
import { formatDbError, getConnection, type DbConnection, type DbRow } from "@/lib/db";
import { formatPatok, normalizePatok, patokFromSatuan } from "@/lib/format";
import { getPesananById, listPembayaranByPesanan } from "@/lib/queries";

export const dynamic = "force-dynamic";

const updatePesananSchema = z.object({
  kelompok_tebar_id: z.coerce.number().int().positive().optional(),
  nama_pembeli: z.string().trim().min(1).max(120).optional(),
  no_hp: z.string().trim().max(30).optional().nullable(),
  alamat: z.string().trim().max(255).optional().nullable(),
  satuan_pilihan: z
    .enum(["1_patok", "1_2_patok", "1_3_patok", "1_4_patok", "custom_patok", "bijian"])
    .optional(),
  custom_patok: z.coerce.number().optional(),
  jumlah_bijian: z
    .union([z.coerce.number().int().positive(), z.literal(""), z.null(), z.undefined()])
    .transform((v) => (v === undefined ? undefined : typeof v === "number" && v > 0 ? v : null)),
  patok_setara_bijian: z
    .union([z.coerce.number().min(0), z.literal(""), z.null(), z.undefined()])
    .transform((v) => (v === undefined ? undefined : typeof v === "number" ? v : null)),
  harga_total: z.coerce.number().min(0).optional(),
  tanggal_daut: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  tanggal_kirim: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(),
  metode_pengambilan: z.enum(["dikirim", "diambil"]).optional(),
  status_pesanan: z.enum(["terjadwal", "sudah_daut", "selesai", "dibatalkan"]).optional(),
  catatan: z.string().trim().max(1000).optional().nullable(),
});

async function syncBatchStatus(conn: DbConnection, batchId: number) {
  const rows = await conn.query<{ estimasi_patok: number; status: string; terjual: number }>(
    `SELECT kt.estimasi_patok, kt.status,
            COALESCE(SUM(CASE WHEN p.status_pesanan != 'dibatalkan' THEN p.jumlah_patok ELSE 0 END), 0) AS terjual
     FROM kelompok_tebar kt
     LEFT JOIN pesanan p ON p.kelompok_tebar_id = kt.id
     WHERE kt.id = ?
     GROUP BY kt.id`,
    [batchId]
  );
  if (!rows.length) return;
  const r = rows[0];
  if (r.status === "selesai") return;
  const sisa = normalizePatok(Number(r.estimasi_patok || 0) - Number(r.terjual || 0));
  const nextStatus = sisa <= 0.0005 ? "habis" : "aktif";
  if (nextStatus !== r.status) {
    await conn.execute(
      `UPDATE kelompok_tebar SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
      [nextStatus, batchId]
    );
  }
}

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getApiSession(req);
  if (!session) return unauthorizedResponse();

  try {
    const { id } = await context.params;
    const orderId = Number(id);
    if (!Number.isInteger(orderId) || orderId <= 0) {
      return NextResponse.json({ error: "ID pesanan tidak valid." }, { status: 400 });
    }

    const order = await getPesananById(orderId);
    if (!order) {
      return NextResponse.json({ error: "Pesanan tidak ditemukan." }, { status: 404 });
    }

    const pembayaran = await listPembayaranByPesanan(orderId);
    return NextResponse.json({ data: order, pembayaran });
  } catch (err) {
    const formatted = formatDbError(err);
    return NextResponse.json(
      { error: formatted.message, code: formatted.code },
      { status: formatted.status }
    );
  }
}

export async function PUT(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getApiSession(req);
  if (!session) return unauthorizedResponse();

  let conn: DbConnection | null = null;
  let inTx = false;

  try {
    const { id } = await context.params;
    const orderId = Number(id);
    if (!Number.isInteger(orderId) || orderId <= 0) {
      return NextResponse.json({ error: "ID pesanan tidak valid." }, { status: 400 });
    }

    const body = await req.json();
    const parsed = updatePesananSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Data perubahan pesanan tidak valid." },
        { status: 400 }
      );
    }

    conn = await getConnection();
    await conn.beginTransaction();
    inTx = true;

    const existingRows = await conn.query<DbRow>(
      `SELECT * FROM pesanan WHERE id = ? FOR UPDATE`,
      [orderId]
    );
    if (!existingRows.length) {
      await conn.rollback();
      inTx = false;
      return NextResponse.json({ error: "Pesanan tidak ditemukan." }, { status: 404 });
    }
    const existing = existingRows[0];
    const d = parsed.data;

    const targetBatchId = d.kelompok_tebar_id ?? Number(existing.kelompok_tebar_id);
    const oldBatchId = Number(existing.kelompok_tebar_id);

    const batchRows = await conn.query<{
      id: number;
      varietas: string;
      estimasi_patok: number;
      biji_per_patok: number | null;
    }>(
      `SELECT id, varietas, estimasi_patok, biji_per_patok FROM kelompok_tebar WHERE id = ? FOR UPDATE`,
      [targetBatchId]
    );
    if (!batchRows.length) {
      await conn.rollback();
      inTx = false;
      return NextResponse.json({ error: "Kelompok tebar tujuan tidak ditemukan." }, { status: 404 });
    }
    const batch = batchRows[0];

    const newSatuan = (d.satuan_pilihan ?? existing.satuan_pilihan) as
      | "1_patok"
      | "1_2_patok"
      | "1_3_patok"
      | "1_4_patok"
      | "custom_patok"
      | "bijian";
    const newBijian =
      newSatuan === "bijian"
        ? d.jumlah_bijian !== undefined
          ? d.jumlah_bijian
          : (existing.jumlah_bijian as number | null)
        : null;

    let newJumlahPatok = Number(existing.jumlah_patok);
    if (
      d.satuan_pilihan !== undefined ||
      d.custom_patok !== undefined ||
      d.jumlah_bijian !== undefined ||
      d.patok_setara_bijian !== undefined
    ) {
      newJumlahPatok = patokFromSatuan(
        newSatuan,
        d.custom_patok ?? (newSatuan === "custom_patok" ? Number(existing.jumlah_patok) : undefined),
        newBijian ?? undefined,
        batch.biji_per_patok !== null ? Number(batch.biji_per_patok) : null,
        d.patok_setara_bijian !== undefined
          ? d.patok_setara_bijian
          : newSatuan === "bijian"
            ? Number(existing.jumlah_patok)
            : null
      );
    }

    const newStatusPesanan = d.status_pesanan ?? existing.status_pesanan;

    // Cek ketersediaan stok jika pesanan tidak dibatalkan
    if (newStatusPesanan !== "dibatalkan" && newJumlahPatok > 0) {
      const usedRows = await conn.query<{ terjual: number }>(
        `SELECT COALESCE(SUM(jumlah_patok), 0) AS terjual
         FROM pesanan
         WHERE kelompok_tebar_id = ? AND status_pesanan != 'dibatalkan' AND id != ?`,
        [targetBatchId, orderId]
      );
      const estimasi = normalizePatok(Number(batch.estimasi_patok || 0));
      const terjualLain = normalizePatok(Number(usedRows[0]?.terjual || 0));
      const sisaTersedia = normalizePatok(estimasi - terjualLain);

      if (newJumlahPatok > sisaTersedia + 0.002) {
        await conn.rollback();
        inTx = false;
        return NextResponse.json(
          {
            error: `Stok ${batch.varietas} tidak cukup. Tersedia: ${formatPatok(sisaTersedia)}, diminta: ${formatPatok(newJumlahPatok)}.`,
          },
          { status: 400 }
        );
      }
    }

    const newHargaTotal = d.harga_total !== undefined ? Math.round(d.harga_total) : Number(existing.harga_total);
    const totalDibayar = Number(existing.total_dibayar || 0);
    if (newHargaTotal < totalDibayar) {
      await conn.rollback();
      inTx = false;
      return NextResponse.json(
        {
          error: `Total harga baru (Rp ${newHargaTotal.toLocaleString("id-ID")}) tidak boleh lebih kecil dari nominal yang sudah dibayar (Rp ${totalDibayar.toLocaleString("id-ID")}).`,
        },
        { status: 400 }
      );
    }
    let newStatusBayar: "belum_bayar" | "dp" | "lunas" = "belum_bayar";
    if (newHargaTotal > 0 && totalDibayar >= newHargaTotal) {
      newStatusBayar = "lunas";
    } else if (totalDibayar > 0) {
      newStatusBayar = "dp";
    }

    const newTanggalDaut = d.tanggal_daut ?? String(existing.tanggal_daut).slice(0, 10);
    const newTanggalKirim =
      d.tanggal_kirim !== undefined
        ? d.tanggal_kirim || newTanggalDaut
        : existing.tanggal_kirim
          ? String(existing.tanggal_kirim).slice(0, 10)
          : newTanggalDaut;

    await conn.execute(
      `UPDATE pesanan
       SET kelompok_tebar_id = ?,
           nama_pembeli = ?,
           no_hp = ?,
           alamat = ?,
           satuan_pilihan = ?,
           jumlah_patok = ?,
           jumlah_bijian = ?,
           harga_total = ?,
           status_bayar = ?,
           tanggal_daut = ?,
           tanggal_kirim = ?,
           metode_pengambilan = ?,
           status_pesanan = ?,
           catatan = ?,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [
        targetBatchId,
        d.nama_pembeli ?? existing.nama_pembeli,
        d.no_hp !== undefined ? d.no_hp : existing.no_hp,
        d.alamat !== undefined ? d.alamat : existing.alamat,
        newSatuan,
        newJumlahPatok,
        newBijian,
        newHargaTotal,
        newStatusBayar,
        newTanggalDaut,
        newTanggalKirim,
        d.metode_pengambilan ?? existing.metode_pengambilan,
        newStatusPesanan,
        d.catatan !== undefined ? d.catatan : existing.catatan,
        orderId,
      ]
    );

    await syncBatchStatus(conn, targetBatchId);
    if (oldBatchId !== targetBatchId) {
      await syncBatchStatus(conn, oldBatchId);
    }

    await conn.commit();
    inTx = false;
    conn.release();
    conn = null;

    const updated = await getPesananById(orderId);
    return NextResponse.json({ data: updated, message: "Pesanan berhasil diperbarui." });
  } catch (err) {
    if (conn && inTx) {
      try {
        await conn.rollback();
      } catch {
        // ignore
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

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getApiSession(req);
  if (!session) return unauthorizedResponse();

  let conn: DbConnection | null = null;
  let inTx = false;

  try {
    const { id } = await context.params;
    const orderId = Number(id);
    if (!Number.isInteger(orderId) || orderId <= 0) {
      return NextResponse.json({ error: "ID pesanan tidak valid." }, { status: 400 });
    }

    conn = await getConnection();
    await conn.beginTransaction();
    inTx = true;

    const existingRows = await conn.query<{ kelompok_tebar_id: number }>(
      `SELECT kelompok_tebar_id FROM pesanan WHERE id = ? FOR UPDATE`,
      [orderId]
    );
    if (!existingRows.length) {
      await conn.rollback();
      inTx = false;
      return NextResponse.json({ error: "Pesanan tidak ditemukan." }, { status: 404 });
    }

    const batchId = Number(existingRows[0].kelompok_tebar_id);
    await conn.execute(`DELETE FROM pesanan WHERE id = ?`, [orderId]);
    await syncBatchStatus(conn, batchId);

    await conn.commit();
    inTx = false;
    conn.release();
    conn = null;

    return NextResponse.json({ ok: true, message: "Pesanan berhasil dihapus dan stok dikembalikan." });
  } catch (err) {
    if (conn && inTx) {
      try {
        await conn.rollback();
      } catch {
        // ignore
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

