import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getApiSession, unauthorizedResponse } from "@/lib/auth";
import { formatDbError, getConnection, type DbConnection } from "@/lib/db";
import { getTodayISO } from "@/lib/format";
import { getPesananById, listPembayaranByPesanan } from "@/lib/queries";

export const dynamic = "force-dynamic";

const bayarSchema = z.object({
  jumlah: z.coerce.number().positive("Nominal pembayaran harus lebih dari 0"),
  tanggal_bayar: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  metode: z.enum(["tunai", "transfer"]).default("tunai"),
  catatan: z.string().trim().max(255).optional().nullable(),
});

export async function POST(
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
    const parsed = bayarSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Data pembayaran tidak valid." },
        { status: 400 }
      );
    }

    conn = await getConnection();
    await conn.beginTransaction();
    inTx = true;

    const rows = await conn.query<{
      id: number;
      harga_total: number;
      total_dibayar: number;
      status_bayar: string;
      status_pesanan: string;
    }>(
      `SELECT id, harga_total, total_dibayar, status_bayar, status_pesanan
       FROM pesanan WHERE id = ? FOR UPDATE`,
      [orderId]
    );
    if (!rows.length) {
      await conn.rollback();
      inTx = false;
      return NextResponse.json({ error: "Pesanan tidak ditemukan." }, { status: 404 });
    }

    const order = rows[0];
    if (order.status_pesanan === "dibatalkan") {
      await conn.rollback();
      inTx = false;
      return NextResponse.json(
        { error: "Pesanan yang dibatalkan tidak bisa menerima pembayaran." },
        { status: 400 }
      );
    }

    const hargaTotal = Number(order.harga_total || 0);
    const sudahBayar = Number(order.total_dibayar || 0);
    const sisa = Math.max(0, hargaTotal - sudahBayar);

    if (sisa <= 0) {
      await conn.rollback();
      inTx = false;
      return NextResponse.json({ error: "Pesanan ini sudah lunas." }, { status: 400 });
    }

    const jumlahBayar = Math.round(parsed.data.jumlah);
    if (jumlahBayar > sisa) {
      await conn.rollback();
      inTx = false;
      return NextResponse.json(
        { error: `Nominal pembayaran melebihi sisa tagihan (Rp ${sisa.toLocaleString("id-ID")}).` },
        { status: 400 }
      );
    }

    const newTotalDibayar = sudahBayar + jumlahBayar;
    const isNowLunas = newTotalDibayar >= hargaTotal;
    const jenis: "dp" | "cicilan" | "pelunasan" =
      sudahBayar === 0 && !isNowLunas ? "dp" : isNowLunas ? "pelunasan" : "cicilan";
    const nextStatusBayar = isNowLunas ? "lunas" : "dp";
    const tanggalBayar = parsed.data.tanggal_bayar || getTodayISO();

    await conn.execute(
      `INSERT INTO pembayaran (pesanan_id, tanggal_bayar, jenis, jumlah, metode, catatan)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        orderId,
        tanggalBayar,
        jenis,
        jumlahBayar,
        parsed.data.metode,
        parsed.data.catatan || (isNowLunas ? "Pelunasan tagihan" : "Tambahan pembayaran"),
      ]
    );

    await conn.execute(
      `UPDATE pesanan SET total_dibayar = ?, status_bayar = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
      [newTotalDibayar, nextStatusBayar, orderId]
    );

    await conn.commit();
    inTx = false;
    conn.release();
    conn = null;

    const [updatedOrder, pembayaran] = await Promise.all([
      getPesananById(orderId),
      listPembayaranByPesanan(orderId),
    ]);

    return NextResponse.json({
      data: updatedOrder,
      pembayaran,
      message: isNowLunas ? "Pembayaran lunas berhasil dicatat." : "Pembayaran berhasil ditambahkan.",
    });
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

