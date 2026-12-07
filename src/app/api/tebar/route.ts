import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getApiSession, unauthorizedResponse } from "@/lib/auth";
import { execute, formatDbError } from "@/lib/db";
import { normalizePatok } from "@/lib/format";
import { generateKodeBatch, getKelompokTebarById, listKelompokTebar } from "@/lib/queries";

export const dynamic = "force-dynamic";

const createBatchSchema = z.object({
  tanggal_tebar: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Format tanggal tebar tidak valid"),
  varietas: z.string().trim().min(1, "Varietas benih wajib diisi").max(100),
  bobot_kg: z.coerce.number().positive("Bobot benih (kg) harus lebih dari 0"),
  kg_per_patok: z.coerce.number().positive("Kebutuhan kg per patok harus lebih dari 0"),
  biji_per_patok: z
    .union([z.coerce.number().int().positive(), z.literal(""), z.null(), z.undefined()])
    .transform((v) => (typeof v === "number" && v > 0 ? v : null)),
  lokasi_lahan: z.string().trim().max(120).optional().nullable(),
  catatan: z.string().trim().max(1000).optional().nullable(),
});

export async function GET(req: NextRequest) {
  const session = await getApiSession(req);
  if (!session) return unauthorizedResponse();

  try {
    const { searchParams } = new URL(req.url);
    const status = searchParams.get("status") || "semua";
    const search = searchParams.get("search") || "";
    const data = await listKelompokTebar({ status, search });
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

  try {
    const body = await req.json();
    const parsed = createBatchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Data tebar tidak valid." },
        { status: 400 }
      );
    }

    const { tanggal_tebar, varietas, bobot_kg, kg_per_patok, biji_per_patok, lokasi_lahan, catatan } =
      parsed.data;
    const estimasiPatok = normalizePatok(bobot_kg / kg_per_patok);
    const kodeBatch = await generateKodeBatch(tanggal_tebar);

    const res = await execute(
      `INSERT INTO kelompok_tebar
        (kode_batch, tanggal_tebar, varietas, bobot_kg, kg_per_patok, estimasi_patok, biji_per_patok, lokasi_lahan, status, catatan)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'aktif', ?)`,
      [
        kodeBatch,
        tanggal_tebar,
        varietas,
        bobot_kg,
        kg_per_patok,
        estimasiPatok,
        biji_per_patok,
        lokasi_lahan || null,
        catatan || null,
      ]
    );

    const created = await getKelompokTebarById(res.insertId);
    return NextResponse.json({ data: created, message: "Catatan tebar benih berhasil disimpan." }, { status: 201 });
  } catch (err) {
    const formatted = formatDbError(err);
    return NextResponse.json(
      { error: formatted.message, code: formatted.code },
      { status: formatted.status }
    );
  }
}

