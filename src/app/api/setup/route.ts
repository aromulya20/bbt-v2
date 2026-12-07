import { NextResponse } from "next/server";
import { formatDbError, getPool } from "@/lib/db";

export const dynamic = "force-dynamic";

const STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS kelompok_tebar (
    id INT AUTO_INCREMENT PRIMARY KEY,
    kode_batch VARCHAR(40) NOT NULL,
    tanggal_tebar DATE NOT NULL,
    varietas VARCHAR(100) NOT NULL,
    bobot_kg DECIMAL(10, 2) NOT NULL,
    kg_per_patok DECIMAL(10, 2) NOT NULL,
    estimasi_patok DECIMAL(12, 6) NOT NULL,
    biji_per_patok INT NULL DEFAULT NULL,
    lokasi_lahan VARCHAR(120) NULL DEFAULT NULL,
    status ENUM('aktif', 'habis', 'selesai') NOT NULL DEFAULT 'aktif',
    catatan TEXT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_tebar_tanggal (tanggal_tebar),
    INDEX idx_tebar_status (status),
    INDEX idx_tebar_varietas (varietas)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS pesanan (
    id INT AUTO_INCREMENT PRIMARY KEY,
    kode_pesanan VARCHAR(40) NOT NULL,
    kelompok_tebar_id INT NOT NULL,
    nama_pembeli VARCHAR(120) NOT NULL,
    no_hp VARCHAR(30) NULL DEFAULT NULL,
    alamat VARCHAR(255) NULL DEFAULT NULL,
    satuan_pilihan ENUM('1_patok', '1_2_patok', '1_3_patok', '1_4_patok', 'custom_patok', 'bijian') NOT NULL,
    jumlah_patok DECIMAL(12, 6) NOT NULL DEFAULT 0.000000,
    jumlah_bijian INT NULL DEFAULT NULL,
    harga_total BIGINT NOT NULL DEFAULT 0,
    dp_awal BIGINT NOT NULL DEFAULT 0,
    total_dibayar BIGINT NOT NULL DEFAULT 0,
    status_bayar ENUM('belum_bayar', 'dp', 'lunas') NOT NULL DEFAULT 'belum_bayar',
    tanggal_pesan DATE NOT NULL,
    tanggal_daut DATE NOT NULL,
    tanggal_kirim DATE NULL DEFAULT NULL,
    metode_pengambilan ENUM('dikirim', 'diambil') NOT NULL DEFAULT 'diambil',
    status_pesanan ENUM('terjadwal', 'sudah_daut', 'selesai', 'dibatalkan') NOT NULL DEFAULT 'terjadwal',
    catatan TEXT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_pesanan_tebar
      FOREIGN KEY (kelompok_tebar_id) REFERENCES kelompok_tebar(id)
      ON DELETE RESTRICT
      ON UPDATE CASCADE,
    INDEX idx_pesanan_tebar (kelompok_tebar_id),
    INDEX idx_pesanan_daut (tanggal_daut),
    INDEX idx_pesanan_kirim (tanggal_kirim),
    INDEX idx_pesanan_status (status_pesanan),
    INDEX idx_pesanan_tanggal (tanggal_pesan)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS pembayaran (
    id INT AUTO_INCREMENT PRIMARY KEY,
    pesanan_id INT NOT NULL,
    tanggal_bayar DATE NOT NULL,
    jenis ENUM('dp', 'cicilan', 'pelunasan', 'lunas_langsung') NOT NULL,
    jumlah BIGINT NOT NULL,
    metode ENUM('tunai', 'transfer') NOT NULL DEFAULT 'tunai',
    catatan VARCHAR(255) NULL DEFAULT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_pembayaran_pesanan
      FOREIGN KEY (pesanan_id) REFERENCES pesanan(id)
      ON DELETE CASCADE
      ON UPDATE CASCADE,
    INDEX idx_pembayaran_tanggal (tanggal_bayar),
    INDEX idx_pembayaran_pesanan (pesanan_id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
];

export async function POST() {
  try {
    const pool = getPool();
    for (const sql of STATEMENTS) {
      await pool.query(sql);
    }
    return NextResponse.json({ ok: true, message: "Tabel database berhasil diinisialisasi." });
  } catch (err) {
    const formatted = formatDbError(err);
    return NextResponse.json(
      { ok: false, error: formatted.message, code: formatted.code },
      { status: formatted.status }
    );
  }
}

