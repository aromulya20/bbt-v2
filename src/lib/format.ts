import type { SatuanPilihan } from "./types";

const TZ = process.env.APP_TIMEZONE || "Asia/Jakarta";

/**
 * Tanggal hari ini (YYYY-MM-DD) dalam zona waktu Indonesia (WIB default)
 */
export function getTodayISO(): string {
  const now = new Date();
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  return formatter.format(now);
}

/**
 * Hitung selisih hari (targetDate - baseDate) untuk YYYY-MM-DD tanpa masalah timezone
 */
export function diffDays(baseDateISO: string, targetDateISO: string): number {
  const [by, bm, bd] = baseDateISO.slice(0, 10).split("-").map(Number);
  const [ty, tm, td] = targetDateISO.slice(0, 10).split("-").map(Number);
  const baseUtc = Date.UTC(by, bm - 1, bd);
  const targetUtc = Date.UTC(ty, tm - 1, td);
  return Math.round((targetUtc - baseUtc) / 86400000);
}

export function addDaysISO(dateISO: string, days: number): string {
  const [y, m, d] = dateISO.slice(0, 10).split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

export const UMUR_SIAP_DAUT = 20;

export function getStatusUmur(umurHari: number): "muda" | "siap_daut" | "segera_daut" {
  if (umurHari < UMUR_SIAP_DAUT) return "muda";
  if (umurHari <= 25) return "siap_daut";
  return "segera_daut";
}

export function getLabelStatusUmur(status: "muda" | "siap_daut" | "segera_daut"): string {
  switch (status) {
    case "muda":
      return "Masa Semai";
    case "siap_daut":
      return "Siap Daut";
    case "segera_daut":
      return "Segera Daut";
  }
}

/**
 * Bulatkan pecahan patok yang dekat dengan 1/3, 2/3, 1/4, 1/2, 3/4, bilangan bulat
 * agar 1 - (1/3 + 1/3 + 1/3) = 0 dengan bersih.
 */
export function normalizePatok(val: number): number {
  if (!Number.isFinite(val)) return 0;
  const roundedInt = Math.round(val);
  if (Math.abs(val - roundedInt) < 0.0015) return roundedInt;
  const whole = Math.floor(val);
  const frac = val - whole;
  const commonFracs = [0.25, 1 / 3, 0.5, 2 / 3, 0.75];
  for (const cf of commonFracs) {
    if (Math.abs(frac - cf) < 0.0015) {
      return Number((whole + cf).toFixed(6));
    }
  }
  return Number(val.toFixed(4));
}

/**
 * Format nilai patok menjadi ramah petani: 10 -> "10 patok", 0.5 -> "½ patok", 2.3333 -> "2⅓ patok"
 */
export function formatPatok(val: number, withUnit = true): string {
  const clean = normalizePatok(val);
  if (Math.abs(clean) < 0.0005) return withUnit ? "0 patok" : "0";

  const sign = clean < 0 ? "-" : "";
  const abs = Math.abs(clean);
  const whole = Math.floor(abs);
  const frac = abs - whole;

  let fracStr = "";
  if (frac < 0.0015) {
    fracStr = "";
  } else if (Math.abs(frac - 0.25) < 0.002) {
    fracStr = "¼";
  } else if (Math.abs(frac - 1 / 3) < 0.002) {
    fracStr = "⅓";
  } else if (Math.abs(frac - 0.5) < 0.002) {
    fracStr = "½";
  } else if (Math.abs(frac - 2 / 3) < 0.002) {
    fracStr = "⅔";
  } else if (Math.abs(frac - 0.75) < 0.002) {
    fracStr = "¾";
  } else {
    const formatted = abs.toLocaleString("id-ID", {
      minimumFractionDigits: 0,
      maximumFractionDigits: 2,
    });
    return withUnit ? `${sign}${formatted} patok` : `${sign}${formatted}`;
  }

  const wholePart = whole > 0 ? `${whole}` : "";
  const combined = `${sign}${wholePart}${fracStr}`;
  return withUnit ? `${combined} patok` : combined;
}

export function formatJumlahPesanan(
  satuan: SatuanPilihan,
  jumlahPatok: number,
  jumlahBijian: number | null
): string {
  if (satuan === "bijian") {
    const bijiText = `${(jumlahBijian || 0).toLocaleString("id-ID")} bijian`;
    if (jumlahPatok > 0.0005) {
      return `${bijiText} (${formatPatok(jumlahPatok)})`;
    }
    return bijiText;
  }
  return formatPatok(jumlahPatok);
}

export function patokFromSatuan(
  satuan: SatuanPilihan,
  customPatok?: number,
  jumlahBijian?: number,
  bijiPerPatok?: number | null,
  patokOverride?: number | null
): number {
  switch (satuan) {
    case "1_patok":
      return 1;
    case "1_2_patok":
      return 0.5;
    case "1_3_patok":
      return Number((1 / 3).toFixed(6));
    case "1_4_patok":
      return 0.25;
    case "custom_patok":
      return normalizePatok(Number(customPatok || 0));
    case "bijian":
      if (patokOverride !== undefined && patokOverride !== null && patokOverride >= 0) {
        return normalizePatok(Number(patokOverride));
      }
      if (bijiPerPatok && bijiPerPatok > 0 && jumlahBijian && jumlahBijian > 0) {
        return normalizePatok(jumlahBijian / bijiPerPatok);
      }
      return 0;
  }
}

export function formatRupiah(nominal: number): string {
  const safe = Number.isFinite(nominal) ? Math.round(nominal) : 0;
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(safe);
}

export function formatTanggalIndo(dateISO: string | null | undefined, compact = false): string {
  if (!dateISO) return "-";
  const clean = dateISO.slice(0, 10);
  const [y, m, d] = clean.split("-").map(Number);
  if (!y || !m || !d) return dateISO;
  const date = new Date(Date.UTC(y, m - 1, d));
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "UTC",
    day: "numeric",
    month: compact ? "short" : "long",
    year: "numeric",
  }).format(date);
}

export function formatHariTanggalIndo(dateISO: string | null | undefined): string {
  if (!dateISO) return "-";
  const clean = dateISO.slice(0, 10);
  const [y, m, d] = clean.split("-").map(Number);
  if (!y || !m || !d) return dateISO;
  const date = new Date(Date.UTC(y, m - 1, d));
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "UTC",
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date);
}

export const SATUAN_OPTIONS: { value: SatuanPilihan; label: string; hint: string }[] = [
  { value: "1_patok", label: "1 Patok", hint: "1,00 patok" },
  { value: "1_2_patok", label: "½ Patok", hint: "0,50 patok" },
  { value: "1_3_patok", label: "⅓ Patok", hint: "0,33 patok" },
  { value: "1_4_patok", label: "¼ Patok", hint: "0,25 patok" },
  { value: "custom_patok", label: "Patok Lainnya (Isi Angka, misal 2)", hint: "Bebas (cth: 1.5, 2, 3)" },
  { value: "bijian", label: "Bijian (Isi Angka)", hint: "Satuan biji / ikat / unting" },
];

export const VARIETAS_SUGGESTIONS = [
  "IR 64",
  "Inpari 32",
  "Ciherang",
  "Mekongga",
  "Situ Bagendit",
  "Logawa",
  "Mapan 05",
  "Ketan",
];

