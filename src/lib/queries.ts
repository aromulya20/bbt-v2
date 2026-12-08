import { query, type DbRow } from "./db";
import { diffDays, getStatusUmur, getTodayISO, normalizePatok } from "./format";
import type { KelompokTebar, Pembayaran, Pesanan } from "./types";

interface RawBatchRow extends DbRow {
  id: number;
  kode_batch: string;
  tanggal_tebar: string;
  varietas: string;
  bobot_kg: number;
  kg_per_patok: number;
  estimasi_patok: number;
  biji_per_patok: number | null;
  lokasi_lahan: string | null;
  status: "aktif" | "habis" | "selesai";
  catatan: string | null;
  created_at: string;
  updated_at: string;
  terjual_patok: number;
  terjual_bijian: number;
  jumlah_pesanan: number;
  total_omzet: number;
  total_dibayar: number;
}

interface RawOrderRow extends DbRow {
  id: number;
  kode_pesanan: string;
  kelompok_tebar_id: number;
  nama_pembeli: string;
  no_hp: string | null;
  alamat: string | null;
  satuan_pilihan: Pesanan["satuan_pilihan"];
  jumlah_patok: number;
  jumlah_bijian: number | null;
  harga_total: number;
  dp_awal: number;
  total_dibayar: number;
  status_bayar: Pesanan["status_bayar"];
  tanggal_pesan: string;
  tanggal_daut: string;
  tanggal_kirim: string | null;
  metode_pengambilan: Pesanan["metode_pengambilan"];
  status_pesanan: Pesanan["status_pesanan"];
  catatan: string | null;
  created_at: string;
  kode_batch?: string;
  varietas?: string;
  tanggal_tebar?: string;
}

interface RawPaymentRow extends DbRow {
  id: number;
  pesanan_id: number;
  tanggal_bayar: string;
  jenis: Pembayaran["jenis"];
  jumlah: number;
  metode: Pembayaran["metode"];
  catatan: string | null;
  created_at: string;
  kode_pesanan?: string;
  nama_pembeli?: string;
  varietas?: string;
}

export function mapBatchRow(row: RawBatchRow, todayISO = getTodayISO()): KelompokTebar {
  const tanggalTebar = String(row.tanggal_tebar).slice(0, 10);
  const umurHari = Math.max(0, diffDays(tanggalTebar, todayISO));
  const estimasiPatok = normalizePatok(Number(row.estimasi_patok || 0));
  const terjualPatok = normalizePatok(Number(row.terjual_patok || 0));
  const sisaRaw = normalizePatok(estimasiPatok - terjualPatok);
  const sisaPatok = sisaRaw < 0 ? 0 : sisaRaw;
  const persenTerjual =
    estimasiPatok > 0 ? Math.min(100, Math.round((terjualPatok / estimasiPatok) * 1000) / 10) : 0;

  let effectiveStatus = row.status;
  if (effectiveStatus === "aktif" && sisaPatok <= 0.0005 && estimasiPatok > 0) {
    effectiveStatus = "habis";
  }

  return {
    id: Number(row.id),
    kode_batch: row.kode_batch,
    tanggal_tebar: tanggalTebar,
    varietas: row.varietas,
    bobot_kg: Number(row.bobot_kg),
    kg_per_patok: Number(row.kg_per_patok),
    estimasi_patok: estimasiPatok,
    biji_per_patok: row.biji_per_patok !== null ? Number(row.biji_per_patok) : null,
    lokasi_lahan: row.lokasi_lahan,
    status: effectiveStatus,
    catatan: row.catatan,
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
    umur_hari: umurHari,
    status_umur: getStatusUmur(umurHari),
    terjual_patok: terjualPatok,
    terjual_bijian: Number(row.terjual_bijian || 0),
    sisa_patok: sisaPatok,
    jumlah_pesanan: Number(row.jumlah_pesanan || 0),
    total_omzet: Number(row.total_omzet || 0),
    total_dibayar: Number(row.total_dibayar || 0),
    persen_terjual: persenTerjual,
  };
}

export function mapOrderRow(row: RawOrderRow, todayISO = getTodayISO()): Pesanan {
  const hargaTotal = Number(row.harga_total || 0);
  const totalDibayar = Number(row.total_dibayar || 0);
  const tanggalDaut = String(row.tanggal_daut).slice(0, 10);
  const tanggalKirim = row.tanggal_kirim ? String(row.tanggal_kirim).slice(0, 10) : tanggalDaut;
  const tanggalTebar = row.tanggal_tebar ? String(row.tanggal_tebar).slice(0, 10) : undefined;

  return {
    id: Number(row.id),
    kode_pesanan: row.kode_pesanan,
    kelompok_tebar_id: Number(row.kelompok_tebar_id),
    nama_pembeli: row.nama_pembeli,
    no_hp: row.no_hp,
    alamat: row.alamat,
    satuan_pilihan: row.satuan_pilihan,
    jumlah_patok: normalizePatok(Number(row.jumlah_patok || 0)),
    jumlah_bijian: row.jumlah_bijian !== null ? Number(row.jumlah_bijian) : null,
    harga_total: hargaTotal,
    dp_awal: Number(row.dp_awal || 0),
    total_dibayar: totalDibayar,
    sisa_bayar: Math.max(0, hargaTotal - totalDibayar),
    status_bayar: row.status_bayar,
    tanggal_pesan: String(row.tanggal_pesan).slice(0, 10),
    tanggal_daut: tanggalDaut,
    tanggal_kirim: tanggalKirim,
    metode_pengambilan: row.metode_pengambilan,
    status_pesanan: row.status_pesanan,
    catatan: row.catatan,
    created_at: String(row.created_at),
    kode_batch: row.kode_batch,
    varietas: row.varietas,
    tanggal_tebar: tanggalTebar,
    umur_saat_daut: tanggalTebar ? Math.max(0, diffDays(tanggalTebar, tanggalDaut)) : undefined,
    umur_sekarang: tanggalTebar ? Math.max(0, diffDays(tanggalTebar, todayISO)) : undefined,
  };
}

export function mapPaymentRow(row: RawPaymentRow): Pembayaran {
  return {
    id: Number(row.id),
    pesanan_id: Number(row.pesanan_id),
    tanggal_bayar: String(row.tanggal_bayar).slice(0, 10),
    jenis: row.jenis,
    jumlah: Number(row.jumlah || 0),
    metode: row.metode,
    catatan: row.catatan,
    created_at: String(row.created_at),
    kode_pesanan: row.kode_pesanan,
    nama_pembeli: row.nama_pembeli,
    varietas: row.varietas,
  };
}

const BATCH_SELECT_SQL = `
  SELECT
    kt.*,
    COALESCE(SUM(CASE WHEN p.status_pesanan != 'dibatalkan' THEN p.jumlah_patok ELSE 0 END), 0) AS terjual_patok,
    COALESCE(SUM(CASE WHEN p.status_pesanan != 'dibatalkan' THEN COALESCE(p.jumlah_bijian, 0) ELSE 0 END), 0) AS terjual_bijian,
    COUNT(CASE WHEN p.status_pesanan != 'dibatalkan' THEN p.id END) AS jumlah_pesanan,
    COALESCE(SUM(CASE WHEN p.status_pesanan != 'dibatalkan' THEN p.harga_total ELSE 0 END), 0) AS total_omzet,
    COALESCE(SUM(CASE WHEN p.status_pesanan != 'dibatalkan' THEN p.total_dibayar ELSE 0 END), 0) AS total_dibayar
  FROM kelompok_tebar kt
  LEFT JOIN pesanan p ON p.kelompok_tebar_id = kt.id
`;

export async function listKelompokTebar(filters?: {
  status?: string;
  search?: string;
}): Promise<KelompokTebar[]> {
  const where: string[] = [];
  const params: unknown[] = [];

  if (filters?.search?.trim()) {
    where.push(
      "(LOWER(COALESCE(kt.varietas, '')) LIKE LOWER(?) OR LOWER(COALESCE(kt.kode_batch, '')) LIKE LOWER(?) OR LOWER(COALESCE(kt.lokasi_lahan, '')) LIKE LOWER(?))"
    );
    const term = `%${filters.search.trim()}%`;
    params.push(term, term, term);
  }

  const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";
  const sql = `
    ${BATCH_SELECT_SQL}
    ${whereSql}
    GROUP BY kt.id
    ORDER BY kt.tanggal_tebar DESC, kt.id DESC
  `;

  const rows = await query<RawBatchRow>(sql, params);
  const todayISO = getTodayISO();
  let items = rows.map((r) => mapBatchRow(r, todayISO));

  if (filters?.status && filters.status !== "semua") {
    if (filters.status === "tersedia") {
      items = items.filter((b) => b.status === "aktif" && b.sisa_patok > 0.0005);
    } else if (filters.status === "siap_daut") {
      items = items.filter((b) => b.status !== "selesai" && b.umur_hari >= 20);
    } else {
      items = items.filter((b) => b.status === filters.status);
    }
  }

  return items;
}

export async function getKelompokTebarById(id: number): Promise<KelompokTebar | null> {
  const sql = `
    ${BATCH_SELECT_SQL}
    WHERE kt.id = ?
    GROUP BY kt.id
  `;
  const rows = await query<RawBatchRow>(sql, [id]);
  if (!rows.length) return null;
  return mapBatchRow(rows[0]);
}

export async function listPesanan(filters?: {
  kelompok_tebar_id?: number;
  status_pesanan?: string;
  status_bayar?: string;
  metode_pengambilan?: string;
  search?: string;
  start_daut?: string;
  end_daut?: string;
}): Promise<Pesanan[]> {
  const where: string[] = [];
  const params: unknown[] = [];

  if (filters?.kelompok_tebar_id) {
    where.push("p.kelompok_tebar_id = ?");
    params.push(filters.kelompok_tebar_id);
  }
  if (filters?.status_pesanan && filters.status_pesanan !== "semua") {
    where.push("p.status_pesanan = ?");
    params.push(filters.status_pesanan);
  }
  if (filters?.status_bayar && filters.status_bayar !== "semua") {
    where.push("p.status_bayar = ?");
    params.push(filters.status_bayar);
  }
  if (filters?.metode_pengambilan && filters.metode_pengambilan !== "semua") {
    where.push("p.metode_pengambilan = ?");
    params.push(filters.metode_pengambilan);
  }
  if (filters?.search?.trim()) {
    where.push(
      "(LOWER(COALESCE(p.nama_pembeli, '')) LIKE LOWER(?) OR LOWER(COALESCE(p.kode_pesanan, '')) LIKE LOWER(?) OR LOWER(COALESCE(kt.varietas, '')) LIKE LOWER(?) OR LOWER(COALESCE(p.alamat, '')) LIKE LOWER(?))"
    );
    const term = `%${filters.search.trim()}%`;
    params.push(term, term, term, term);
  }
  if (filters?.start_daut) {
    where.push("p.tanggal_daut >= ?");
    params.push(filters.start_daut);
  }
  if (filters?.end_daut) {
    where.push("p.tanggal_daut <= ?");
    params.push(filters.end_daut);
  }

  const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";
  const sql = `
    SELECT
      p.*,
      kt.kode_batch,
      kt.varietas,
      kt.tanggal_tebar
    FROM pesanan p
    JOIN kelompok_tebar kt ON kt.id = p.kelompok_tebar_id
    ${whereSql}
    ORDER BY p.tanggal_daut ASC, p.id DESC
  `;

  const rows = await query<RawOrderRow>(sql, params);
  const todayISO = getTodayISO();
  return rows.map((r) => mapOrderRow(r, todayISO));
}

export async function getPesananById(id: number): Promise<Pesanan | null> {
  const sql = `
    SELECT
      p.*,
      kt.kode_batch,
      kt.varietas,
      kt.tanggal_tebar
    FROM pesanan p
    JOIN kelompok_tebar kt ON kt.id = p.kelompok_tebar_id
    WHERE p.id = ?
  `;
  const rows = await query<RawOrderRow>(sql, [id]);
  if (!rows.length) return null;
  return mapOrderRow(rows[0]);
}

export async function listPembayaranByPesanan(pesananId: number): Promise<Pembayaran[]> {
  const rows = await query<RawPaymentRow>(
    `
    SELECT pb.*, p.kode_pesanan, p.nama_pembeli, kt.varietas
    FROM pembayaran pb
    JOIN pesanan p ON p.id = pb.pesanan_id
    JOIN kelompok_tebar kt ON kt.id = p.kelompok_tebar_id
    WHERE pb.pesanan_id = ?
    ORDER BY pb.tanggal_bayar DESC, pb.id DESC
    `,
    [pesananId]
  );
  return rows.map(mapPaymentRow);
}

export async function generateKodeBatch(tanggalTebar: string): Promise<string> {
  const compact = tanggalTebar.replace(/-/g, "");
  const prefix = `TBR-${compact}-`;
  const rows = await query<{ kode_batch: string }>(
    `SELECT kode_batch FROM kelompok_tebar WHERE kode_batch LIKE ?`,
    [`${prefix}%`]
  );
  let maxSeq = 0;
  for (const r of rows) {
    const num = Number(String(r.kode_batch || "").slice(prefix.length));
    if (Number.isInteger(num) && num > maxSeq) maxSeq = num;
  }
  return `${prefix}${String(maxSeq + 1).padStart(2, "0")}`;
}

export async function generateKodePesanan(tanggalPesan: string): Promise<string> {
  const compact = tanggalPesan.replace(/-/g, "");
  const prefix = `PSN-${compact}-`;
  const rows = await query<{ kode_pesanan: string }>(
    `SELECT kode_pesanan FROM pesanan WHERE kode_pesanan LIKE ?`,
    [`${prefix}%`]
  );
  let maxSeq = 0;
  for (const r of rows) {
    const num = Number(String(r.kode_pesanan || "").slice(prefix.length));
    if (Number.isInteger(num) && num > maxSeq) maxSeq = num;
  }
  return `${prefix}${String(maxSeq + 1).padStart(3, "0")}`;
}

