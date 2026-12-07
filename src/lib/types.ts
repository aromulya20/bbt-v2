export type SatuanPilihan =
  | "1_patok"
  | "1_2_patok"
  | "1_3_patok"
  | "1_4_patok"
  | "custom_patok"
  | "bijian";

export type MetodePengambilan = "dikirim" | "diambil";
export type StatusBayar = "belum_bayar" | "dp" | "lunas";
export type StatusPesanan = "terjadwal" | "sudah_daut" | "selesai" | "dibatalkan";
export type StatusBatch = "aktif" | "habis" | "selesai";
export type JenisPembayaran = "dp" | "cicilan" | "pelunasan" | "lunas_langsung";
export type MetodeBayar = "tunai" | "transfer";

export interface KelompokTebar {
  id: number;
  kode_batch: string;
  tanggal_tebar: string; // YYYY-MM-DD
  varietas: string;
  bobot_kg: number;
  kg_per_patok: number;
  estimasi_patok: number;
  biji_per_patok: number | null;
  lokasi_lahan: string | null;
  status: StatusBatch;
  catatan: string | null;
  created_at: string;
  updated_at: string;
  // Computed fields
  umur_hari: number;
  status_umur: "muda" | "siap_daut" | "segera_daut";
  terjual_patok: number;
  terjual_bijian: number;
  sisa_patok: number;
  jumlah_pesanan: number;
  total_omzet: number;
  total_dibayar: number;
  persen_terjual: number;
}

export interface Pesanan {
  id: number;
  kode_pesanan: string;
  kelompok_tebar_id: number;
  nama_pembeli: string;
  no_hp: string | null;
  alamat: string | null;
  satuan_pilihan: SatuanPilihan;
  jumlah_patok: number;
  jumlah_bijian: number | null;
  harga_total: number;
  dp_awal: number;
  total_dibayar: number;
  sisa_bayar: number;
  status_bayar: StatusBayar;
  tanggal_pesan: string;
  tanggal_daut: string;
  tanggal_kirim: string;
  metode_pengambilan: MetodePengambilan;
  status_pesanan: StatusPesanan;
  catatan: string | null;
  created_at: string;
  // Joined fields from kelompok_tebar
  kode_batch?: string;
  varietas?: string;
  tanggal_tebar?: string;
  umur_saat_daut?: number;
  umur_sekarang?: number;
}

export interface Pembayaran {
  id: number;
  pesanan_id: number;
  tanggal_bayar: string;
  jenis: JenisPembayaran;
  jumlah: number;
  metode: MetodeBayar;
  catatan: string | null;
  created_at: string;
  // Joined
  kode_pesanan?: string;
  nama_pembeli?: string;
  varietas?: string;
}

export interface DashboardSummary {
  total_batch_aktif: number;
  total_stok_estimasi: number;
  total_stok_terjual: number;
  total_stok_sisa: number;
  total_bijian_terjual: number;
  pesanan_aktif: number;
  jadwal_hari_ini: number;
  jadwal_besok: number;
  jadwal_minggu_ini: number;
  kas_masuk_hari_ini: number;
  kas_masuk_bulan_ini: number;
  omzet_bulan_ini: number;
  total_piutang: number;
  batch_siap_daut: number;
}

export interface LaporanPeriodItem {
  label: string;
  key: string;
  kas_masuk: number;
  omzet: number;
  jumlah_pesanan: number;
  total_patok: number;
  total_bijian: number;
}

export interface LaporanResponse {
  periode: "harian" | "mingguan" | "bulanan";
  start_date: string;
  end_date: string;
  ringkasan: {
    kas_masuk: number;
    omzet: number;
    piutang_periode: number;
    total_piutang_semua: number;
    jumlah_pesanan: number;
    jumlah_pembayaran: number;
    total_patok: number;
    total_bijian: number;
  };
  series: LaporanPeriodItem[];
  per_varietas: {
    varietas: string;
    jumlah_pesanan: number;
    total_patok: number;
    total_bijian: number;
    omzet: number;
    terbayar: number;
  }[];
  transaksi_pembayaran: Pembayaran[];
  daftar_pesanan: Pesanan[];
}

