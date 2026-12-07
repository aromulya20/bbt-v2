-- Skema Database PostgreSQL: Sistem Manajemen Stok Benih Padi (SiPadi)
-- Kompatibel dengan Neon Postgres (Vercel Marketplace), Supabase, Prisma Postgres, dan PostgreSQL 14+

CREATE TABLE IF NOT EXISTS kelompok_tebar (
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
);

CREATE INDEX IF NOT EXISTS idx_tebar_tanggal ON kelompok_tebar (tanggal_tebar);
CREATE INDEX IF NOT EXISTS idx_tebar_status ON kelompok_tebar (status);
CREATE INDEX IF NOT EXISTS idx_tebar_varietas ON kelompok_tebar (varietas);

CREATE TABLE IF NOT EXISTS pesanan (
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
);

CREATE INDEX IF NOT EXISTS idx_pesanan_tebar ON pesanan (kelompok_tebar_id);
CREATE INDEX IF NOT EXISTS idx_pesanan_daut ON pesanan (tanggal_daut);
CREATE INDEX IF NOT EXISTS idx_pesanan_kirim ON pesanan (tanggal_kirim);
CREATE INDEX IF NOT EXISTS idx_pesanan_status ON pesanan (status_pesanan);
CREATE INDEX IF NOT EXISTS idx_pesanan_tanggal ON pesanan (tanggal_pesan);

CREATE TABLE IF NOT EXISTS pembayaran (
  id SERIAL PRIMARY KEY,
  pesanan_id INTEGER NOT NULL REFERENCES pesanan(id) ON DELETE CASCADE ON UPDATE CASCADE,
  tanggal_bayar DATE NOT NULL,
  jenis VARCHAR(20) NOT NULL CHECK (jenis IN ('dp', 'cicilan', 'pelunasan', 'lunas_langsung')),
  jumlah BIGINT NOT NULL,
  metode VARCHAR(20) NOT NULL DEFAULT 'tunai' CHECK (metode IN ('tunai', 'transfer')),
  catatan VARCHAR(255) NULL DEFAULT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_pembayaran_tanggal ON pembayaran (tanggal_bayar);
CREATE INDEX IF NOT EXISTS idx_pembayaran_pesanan ON pembayaran (pesanan_id);


-- Tabel Autentikasi (Better Auth)
CREATE TABLE IF NOT EXISTS "user" (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  "emailVerified" BOOLEAN NOT NULL DEFAULT FALSE,
  image TEXT NULL,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS "session" (
  id TEXT PRIMARY KEY,
  "expiresAt" TIMESTAMPTZ NOT NULL,
  token TEXT NOT NULL UNIQUE,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "ipAddress" TEXT NULL,
  "userAgent" TEXT NULL,
  "userId" TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_session_userid ON "session" ("userId");

CREATE TABLE IF NOT EXISTS "account" (
  id TEXT PRIMARY KEY,
  "accountId" TEXT NOT NULL,
  "providerId" TEXT NOT NULL,
  "userId" TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  "accessToken" TEXT NULL,
  "refreshToken" TEXT NULL,
  "idToken" TEXT NULL,
  "accessTokenExpiresAt" TIMESTAMPTZ NULL,
  "refreshTokenExpiresAt" TIMESTAMPTZ NULL,
  scope TEXT NULL,
  password TEXT NULL,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_account_userid ON "account" ("userId");

CREATE TABLE IF NOT EXISTS "verification" (
  id TEXT PRIMARY KEY,
  identifier TEXT NOT NULL,
  value TEXT NOT NULL,
  "expiresAt" TIMESTAMPTZ NOT NULL,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_verification_identifier ON "verification" (identifier);
