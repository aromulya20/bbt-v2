import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getApiSession, unauthorizedResponse } from "@/lib/auth";
import { execute, formatDbError, getConnection, type DbConnection } from "@/lib/db";
import { normalizePatok } from "@/lib/format";
import { getKelompokTebarById, listPesanan } from "@/lib/queries";

export const dynamic = "force-dynamic";

const updateBatchSchema = z.object({
  tanggal_tebar: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  varietas: z.string().trim().min(1).max(100).optional(),
  bobot_kg: z.coerce.number().positive().optional(),
  kg_per_patok: z.coerce.number().positive().optional(),
  biji_per_patok: z
    .union([z.coerce.number().int().positive(), z.literal(""), z.null(), z.undefined()])
    .transform((v) => (v === undefined ? undefined : typeof v === "number" && v > 0 ? v : null)),
  lokasi_lahan: z.string().trim().max(120).optional().nullable(),
  status: z.enum(["aktif", "habis", "selesai"]).optional(),
  catatan: z.string().trim().max(1000).optional().nullable(),
});

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getApiSession(req);
  if (!session) return unauthorizedResponse();

  try {
    const { id } = await context.params;
    const batchId = Number(id);
    if (!Number.isInteger(batchId) || batchId <= 0) {
      return NextResponse.json({ error: "ID kelompok tebar tidak valid." }, { status: 400 });
    }

    const batch = await getKelompokTebarById(batchId);
    if (!batch) {
      return NextResponse.json({ error: "Kelompok tebar tidak ditemukan." }, { status: 404 });
    }

    const pesanan = await listPesanan({ kelompok_tebar_id: batchId });
    return NextResponse.json({ data: batch, pesanan });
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

  try {
    const { id } = await context.params;
    const batchId = Number(id);
    if (!Number.isInteger(batchId) || batchId <= 0) {
      return NextResponse.json({ error: "ID kelompok tebar tidak valid." }, { status: 400 });
    }

    const existing = await getKelompokTebarById(batchId);
    if (!existing) {
      return NextResponse.json({ error: "Kelompok tebar tidak ditemukan." }, { status: 404 });
    }

    const body = await req.json();
    const parsed = updateBatchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Data perubahan tidak valid." },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const newBobot = d.bobot_kg ?? existing.bobot_kg;
    const newKgPerPatok = d.kg_per_patok ?? existing.kg_per_patok;
    const newEstimasi = normalizePatok(newBobot / newKgPerPatok);

    if (newEstimasi + 0.001 < existing.terjual_patok) {
      return NextResponse.json(
        {
          error: `Estimasi stok baru (${newEstimasi.toFixed(2)} patok) lebih kecil dari yang sudah dipesan (${existing.terjual_patok.toFixed(2)} patok).`,
        },
        { status: 400 }
      );
    }

    const isHabis = newEstimasi - existing.terjual_patok <= 0.0005;
    const newStatus =
      d.status === "selesai"
        ? "selesai"
        : d.status === "habis"
          ? "habis"
          : d.status === "aktif"
            ? isHabis
              ? "habis"
              : "aktif"
            : existing.status === "selesai"
              ? "selesai"
              : isHabis
                ? "habis"
                : "aktif";

    await execute(
      `UPDATE kelompok_tebar
       SET tanggal_tebar = ?,
           varietas = ?,
           bobot_kg = ?,
           kg_per_patok = ?,
           estimasi_patok = ?,
           biji_per_patok = ?,
           lokasi_lahan = ?,
           status = ?,
           catatan = ?,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [
        d.tanggal_tebar ?? existing.tanggal_tebar,
        d.varietas ?? existing.varietas,
        newBobot,
        newKgPerPatok,
        newEstimasi,
        d.biji_per_patok !== undefined ? d.biji_per_patok : existing.biji_per_patok,
        d.lokasi_lahan !== undefined ? d.lokasi_lahan : existing.lokasi_lahan,
        newStatus,
        d.catatan !== undefined ? d.catatan : existing.catatan,
        batchId,
      ]
    );

    const updated = await getKelompokTebarById(batchId);
    return NextResponse.json({ data: updated, message: "Kelompok tebar berhasil diperbarui." });
  } catch (err) {
    const formatted = formatDbError(err);
    return NextResponse.json(
      { error: formatted.message, code: formatted.code },
      { status: formatted.status }
    );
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
    const batchId = Number(id);
    if (!Number.isInteger(batchId) || batchId <= 0) {
      return NextResponse.json({ error: "ID kelompok tebar tidak valid." }, { status: 400 });
    }

    const { searchParams } = new URL(req.url);
    const force = searchParams.get("force") === "true" || searchParams.get("force") === "1";

    conn = await getConnection();
    await conn.beginTransaction();
    inTx = true;

    const existingRows = await conn.query<{ id: number }>(
      "SELECT id FROM kelompok_tebar WHERE id = ? FOR UPDATE",
      [batchId]
    );
    if (!existingRows.length) {
      await conn.rollback();
      inTx = false;
      return NextResponse.json({ error: "Kelompok tebar tidak ditemukan." }, { status: 404 });
    }

    const orderCountRows = await conn.query<{ cnt: number; active_cnt: number }>(
      `SELECT
         COUNT(*) AS cnt,
         COUNT(CASE WHEN status_pesanan != 'dibatalkan' THEN 1 END) AS active_cnt
       FROM pesanan
       WHERE kelompok_tebar_id = ?`,
      [batchId]
    );
    const totalOrders = Number(orderCountRows[0]?.cnt || 0);
    const activeOrders = Number(orderCountRows[0]?.active_cnt || 0);

    if (activeOrders > 0 && !force) {
      await conn.rollback();
      inTx = false;
      return NextResponse.json(
        {
          error: `Kelompok tebar ini masih memiliki ${activeOrders} pesanan terkait. Konfirmasi hapus paksa untuk menghapus bibit beserta pesanan terkaitnya.`,
          hasOrders: true,
          orderCount: activeOrders,
        },
        { status: 409 }
      );
    }

    // Hapus pesanan terkait (otomatis cascade menghapus riwayat pembayaran) jika force=true atau hanya tersisa pesanan dibatalkan
    if (totalOrders > 0) {
      await conn.execute("DELETE FROM pesanan WHERE kelompok_tebar_id = ?", [batchId]);
    }

    await conn.execute("DELETE FROM kelompok_tebar WHERE id = ?", [batchId]);
    await conn.commit();
    inTx = false;

    return NextResponse.json({
      ok: true,
      message:
        totalOrders > 0
          ? `Kelompok tebar dan ${totalOrders} pesanan terkait berhasil dihapus.`
          : "Kelompok tebar berhasil dihapus.",
    });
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

