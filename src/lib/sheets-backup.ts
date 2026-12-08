import { formatJumlahPesanan, getTodayISO } from "./format";
import { listKelompokTebar, listPesanan } from "./queries";

export interface SheetsBackupResult {
  ok: boolean;
  skipped?: boolean;
  message: string;
  syncedAt: string;
  pesananCount: number;
  tebarCount: number;
  sheetUrl?: string | null;
}

export function getSheetsBackupConfig() {
  const webhookUrl = process.env.GOOGLE_SHEETS_WEBHOOK_URL?.trim() || "";
  const secret = process.env.GOOGLE_SHEETS_WEBHOOK_SECRET?.trim() || "";
  const sheetUrl = process.env.GOOGLE_SHEETS_URL?.trim() || null;
  return {
    configured: Boolean(webhookUrl),
    webhookUrl,
    secret,
    sheetUrl,
  };
}

function formatWibTimestamp(): string {
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: process.env.APP_TIMEZONE || "Asia/Jakarta",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).format(new Date()) + " WIB";
}

export async function runGoogleSheetsBackup(
  trigger: "schedule" | "manual",
  executionId?: string
): Promise<SheetsBackupResult> {
  const cfg = getSheetsBackupConfig();
  const syncedAt = formatWibTimestamp();

  if (!cfg.configured) {
    const runtimeEnv = process.env.VERCEL_ENV || (process.env.VERCEL ? "vercel" : "local");
    const relatedKeys = Object.keys(process.env).filter((k) => /SHEET|BACKUP/i.test(k));
    return {
      ok: false,
      skipped: true,
      message: `GOOGLE_SHEETS_WEBHOOK_URL belum terbaca di environment "${runtimeEnv}" (key terkait yang terbaca: ${relatedKeys.length ? relatedKeys.join(", ") : "tidak ada"}). Pastikan variabel dicentang untuk Production & Preview di Vercel lalu Redeploy, dan buka domain Vercel (bukan localhost).`,
      syncedAt,
      pesananCount: 0,
      tebarCount: 0,
      sheetUrl: cfg.sheetUrl,
    };
  }

  if (!cfg.webhookUrl.includes("script.google.com/macros/s/") || !cfg.webhookUrl.endsWith("/exec")) {
    throw new Error(
      "Format GOOGLE_SHEETS_WEBHOOK_URL salah. Harus URL Web App Google Apps Script yang diawali https://script.google.com/macros/s/... dan berakhiran /exec (bukan link spreadsheet)."
    );
  }

  const [orders, batches] = await Promise.all([listPesanan(), listKelompokTebar()]);

  const pesananHeaders = [
    "Kode Pesanan",
    "Tanggal Pesan",
    "Nama Pembeli",
    "No. HP",
    "Alamat",
    "Varietas Benih",
    "Kode Tebar",
    "Tanggal Tebar",
    "Jumlah Pesanan",
    "Jumlah Patok",
    "Jumlah Bijian",
    "Harga Total (Rp)",
    "DP Awal (Rp)",
    "Total Dibayar (Rp)",
    "Sisa Bayar (Rp)",
    "Status Bayar",
    "Tanggal Daut",
    "Tanggal Kirim/Ambil",
    "Pengambilan",
    "Status Pesanan",
    "Catatan",
  ];

  const pesananRows = orders.map((o) => [
    o.kode_pesanan,
    o.tanggal_pesan,
    o.nama_pembeli,
    o.no_hp || "",
    o.alamat || "",
    o.varietas || "",
    o.kode_batch || "",
    o.tanggal_tebar || "",
    formatJumlahPesanan(o.satuan_pilihan, o.jumlah_patok, o.jumlah_bijian),
    o.jumlah_patok,
    o.jumlah_bijian ?? "",
    o.harga_total,
    o.dp_awal,
    o.total_dibayar,
    o.sisa_bayar,
    o.status_bayar,
    o.tanggal_daut,
    o.tanggal_kirim,
    o.metode_pengambilan,
    o.status_pesanan,
    o.catatan || "",
  ]);

  const tebarHeaders = [
    "Kode Batch",
    "Tanggal Tebar",
    "Varietas",
    "Bobot (kg)",
    "Kg / Patok",
    "Stok Awal (Patok)",
    "Terbeli (Patok)",
    "Terbeli (Bijian)",
    "Sisa Stok (Patok)",
    "Umur (Hari)",
    "Status Umur",
    "Jumlah Pesanan",
    "Total Omzet (Rp)",
    "Total Terbayar (Rp)",
    "Lokasi Lahan",
    "Status",
    "Catatan",
  ];

  const tebarRows = batches.map((b) => [
    b.kode_batch,
    b.tanggal_tebar,
    b.varietas,
    b.bobot_kg,
    b.kg_per_patok,
    b.estimasi_patok,
    b.terjual_patok,
    b.terjual_bijian,
    b.sisa_patok,
    b.umur_hari,
    b.status_umur,
    b.jumlah_pesanan,
    b.total_omzet,
    b.total_dibayar,
    b.lokasi_lahan || "",
    b.status,
    b.catatan || "",
  ]);

  const payload = {
    secret: cfg.secret || undefined,
    trigger,
    executionId: executionId || null,
    backupDate: getTodayISO(),
    syncedAt,
    pesanan: {
      headers: pesananHeaders,
      rows: pesananRows,
    },
    tebar: {
      headers: tebarHeaders,
      rows: tebarRows,
    },
  };

  const res = await fetch(cfg.webhookUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
    redirect: "follow",
  });

  const text = await res.text();
  let parsed: { ok?: boolean; error?: string; sheetUrl?: string } | null = null;
  try {
    parsed = JSON.parse(text);
  } catch {
    parsed = null;
  }

  if (!res.ok || !parsed || parsed.ok !== true) {
    if (!parsed) {
      throw new Error(
        `Google Apps Script tidak mengembalikan JSON (HTTP ${res.status}). Pastikan di Apps Script → Deploy → Manage deployments, "Who has access" dipilih "Anyone" (Siapa saja), lalu Redeploy.`
      );
    }
    throw new Error(
      parsed.error ||
        `Gagal mengirim backup ke Google Sheets (HTTP ${res.status}). Periksa GOOGLE_SHEETS_WEBHOOK_URL dan GOOGLE_SHEETS_WEBHOOK_SECRET.`
    );
  }

  return {
    ok: true,
    message: `Backup berhasil! ${orders.length} pesanan & ${batches.length} kelompok tebar telah menimpa Google Sheets (${syncedAt}).`,
    syncedAt,
    pesananCount: orders.length,
    tebarCount: batches.length,
    sheetUrl: parsed?.sheetUrl || cfg.sheetUrl,
  };
}

