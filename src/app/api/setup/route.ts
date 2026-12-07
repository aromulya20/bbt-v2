import { NextResponse } from "next/server";
import { formatDbError, getDbDialect, query } from "@/lib/db";

export const dynamic = "force-dynamic";

const MYSQL_STATEMENTS = [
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

const POSTGRES_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS kelompok_tebar (
    id SERIAL PRIMARY KEY,
    kode_batch VARCHAR(40) NOT NULL,
    tanggal_tebar DATE NOT NULL,
    varietas VARCHAR(100) NOT NULL,
    bobot_kg NUMERIC(10, 2) NOT NULL,
    kg_per_patok NUMERIC(10, 2) NOT NULL,
    estimasi_patok NUMERIC(12, 6) NOT NULL,
    biji_per_patok INTEGER NULL DEFAULT NULL,
    lokasi_lahan VARCHAR(120) NULL DEFAULT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'aktif' CHECK (status IN ('aktif', 'habis', 'selesai')),
    catatan TEXT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE INDEX IF NOT EXISTS idx_tebar_tanggal ON kelompok_tebar (tanggal_tebar)`,
  `CREATE INDEX IF NOT EXISTS idx_tebar_status ON kelompok_tebar (status)`,
  `CREATE INDEX IF NOT EXISTS idx_tebar_varietas ON kelompok_tebar (varietas)`,
  `CREATE TABLE IF NOT EXISTS pesanan (
    id SERIAL PRIMARY KEY,
    kode_pesanan VARCHAR(40) NOT NULL,
    kelompok_tebar_id INTEGER NOT NULL REFERENCES kelompok_tebar(id) ON DELETE RESTRICT ON UPDATE CASCADE,
    nama_pembeli VARCHAR(120) NOT NULL,
    no_hp VARCHAR(30) NULL DEFAULT NULL,
    alamat VARCHAR(255) NULL DEFAULT NULL,
    satuan_pilihan VARCHAR(20) NOT NULL CHECK (satuan_pilihan IN ('1_patok', '1_2_patok', '1_3_patok', '1_4_patok', 'custom_patok', 'bijian')),
    jumlah_patok NUMERIC(12, 6) NOT NULL DEFAULT 0.000000,
    jumlah_bijian INTEGER NULL DEFAULT NULL,
    harga_total BIGINT NOT NULL DEFAULT 0,
    dp_awal BIGINT NOT NULL DEFAULT 0,
    total_dibayar BIGINT NOT NULL DEFAULT 0,
    status_bayar VARCHAR(20) NOT NULL DEFAULT 'belum_bayar' CHECK (status_bayar IN ('belum_bayar', 'dp', 'lunas')),
    tanggal_pesan DATE NOT NULL,
    tanggal_daut DATE NOT NULL,
    tanggal_kirim DATE NULL DEFAULT NULL,
    metode_pengambilan VARCHAR(20) NOT NULL DEFAULT 'diambil' CHECK (metode_pengambilan IN ('dikirim', 'diambil')),
    status_pesanan VARCHAR(20) NOT NULL DEFAULT 'terjadwal' CHECK (status_pesanan IN ('terjadwal', 'sudah_daut', 'selesai', 'dibatalkan')),
    catatan TEXT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE INDEX IF NOT EXISTS idx_pesanan_tebar ON pesanan (kelompok_tebar_id)`,
  `CREATE INDEX IF NOT EXISTS idx_pesanan_daut ON pesanan (tanggal_daut)`,
  `CREATE INDEX IF NOT EXISTS idx_pesanan_kirim ON pesanan (tanggal_kirim)`,
  `CREATE INDEX IF NOT EXISTS idx_pesanan_status ON pesanan (status_pesanan)`,
  `CREATE INDEX IF NOT EXISTS idx_pesanan_tanggal ON pesanan (tanggal_pesan)`,
  `CREATE TABLE IF NOT EXISTS pembayaran (
    id SERIAL PRIMARY KEY,
    pesanan_id INTEGER NOT NULL REFERENCES pesanan(id) ON DELETE CASCADE ON UPDATE CASCADE,
    tanggal_bayar DATE NOT NULL,
    jenis VARCHAR(20) NOT NULL CHECK (jenis IN ('dp', 'cicilan', 'pelunasan', 'lunas_langsung')),
    jumlah BIGINT NOT NULL,
    metode VARCHAR(20) NOT NULL DEFAULT 'tunai' CHECK (metode IN ('tunai', 'transfer')),
    catatan VARCHAR(255) NULL DEFAULT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE INDEX IF NOT EXISTS idx_pembayaran_tanggal ON pembayaran (tanggal_bayar)`,
  `CREATE INDEX IF NOT EXISTS idx_pembayaran_pesanan ON pembayaran (pesanan_id)`,
];

export async function POST() {
  const dialect = getDbDialect();
  try {
    const statements = dialect === "postgres" ? POSTGRES_STATEMENTS : MYSQL_STATEMENTS;
    for (const sql of statements) {
      await query(sql);
    }
    return NextResponse.json({
      ok: true,
      dialect,
      message: `Tabel database (${dialect === "postgres" ? "PostgreSQL" : "MySQL"}) berhasil diinisialisasi.`,
    });
  } catch (err) {
    const formatted = formatDbError(err);
    return NextResponse.json(
      { ok: false, dialect, error: formatted.message, code: formatted.code },
      { status: formatted.status }
    );
  }
}
