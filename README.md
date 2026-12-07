# SiPadi — Sistem Manajemen Stok & Pesanan Benih Padi

Sistem manajemen stok benih padi yang **ringan, cepat, responsif (mobile-first & desktop)** menggunakan **Next.js (App Router + TypeScript + Tailwind CSS)** dan database SQL (**PostgreSQL / Neon di Vercel** maupun **MySQL** lokal/cloud), siap deploy langsung ke **Vercel**.

## Fitur Utama

1. **Dashboard Stok per Kelompok Tebar (`/`)**
   - Menampilkan stok benih per kelompok tebar secara transparan (contoh: *Tebar 1 Des — Benih IR 64, 100 kg ÷ 10 kg/patok = 10 patok, terbeli 2 patok, sisa 8 patok*).
   - Progress bar penyerapan stok, umur bibit otomatis (HSS), preview pembeli terbaru, dan jadwal daut/kirim 7 hari ke depan.
2. **Pencatatan Tebar Benih & Hitung Umur Bibit (`/tebar`)**
   - Catat tanggal tebar, varietas benih, bobot (kg), kebutuhan kg per 1 patok, konversi bijian/patok (opsional), dan lokasi petak.
   - Menghitung otomatis **umur bibit (HSS)**, status kesiapan (*Masa Semai*, *Siap Daut*, *Segera Daut*), perkiraan tanggal siap daut (usia 20 hari), dan estimasi total stok patok.
3. **Pesanan Pembelian (`/pesanan`)**
   - Input nama pembeli, no. HP & alamat (opsional), pilih kelompok tebar sumber stok.
   - Dropdown luas lahan: **1 Patok**, **½ Patok**, **⅓ Patok**, **¼ Patok**, **Patok Lainnya (angka bebas, misal 2 / 1.5)**, dan **Bijian (isi angka)**.
   - Pencatatan **Harga Total**, **DP** (atau langsung lunas), **Sisa Tagihan**, **Pelunasan/Cicilan** beserta riwayat pembayaran.
   - Input **Tanggal Daut**, **Tanggal Kirim/Ambil**, dan keterangan **Dikirim** atau **Diambil**.
4. **Detail & Jadwal Daut dan Kirim (`/jadwal`)**
   - **Kalender Bulanan Interaktif** bertanda jadwal daut, kirim, dan ambil.
   - Rincian agenda dikelompokkan per tanggal dengan umur bibit saat daut, alamat, kontak, dan tombol 1-klik (*Tandai Sudah Daut*, *Terkirim/Sudah Diambil*, *Lunasi*).
5. **Laporan Penghasilan Harian, Mingguan, Bulanan (`/laporan`)**
   - Rekap **Kas Masuk (DP + Pelunasan)**, **Omzet Pesanan**, **Piutang**, dan **Volume Terjual**.
   - Grafik batang responsif tanpa library berat, rincian per varietas, **Export CSV (Excel)**, dan **Cetak Laporan**.

---

## Cara Deploy ke Vercel + Neon Postgres (Disarankan)

1. Import repository ini di [vercel.com](https://vercel.com) (Framework Preset: **Next.js**).
2. Di halaman project Vercel, buka tab **Storage** → klik **Create Database** → pilih **Neon (Serverless Postgres)** lalu hubungkan ke project Anda.
   - Vercel otomatis mengisi `DATABASE_URL` / `POSTGRES_URL` ke Environment Variables.
3. *(Opsional)* Tambahkan `APP_TIMEZONE=Asia/Jakarta` di **Settings → Environment Variables**.
4. Klik **Deployments → Redeploy**.
5. Buka URL aplikasi Anda — banner kuning di bagian atas menyediakan tombol **1-klik "Buat Tabel Sekarang"** untuk membuat seluruh tabel PostgreSQL otomatis (atau impor manual [`database/schema.postgres.sql`](database/schema.postgres.sql)).

---

## Menjalankan di Komputer Lokal (Laragon / XAMPP / MySQL)

1. Pastikan layanan **MySQL** aktif.
2. Salin `.env.example` menjadi `.env.local` dan sesuaikan kredensial MySQL Anda:
   ```env
   DB_HOST=127.0.0.1
   DB_PORT=3306
   DB_USER=root
   DB_PASSWORD=
   DB_NAME=stok_benih_padi
   DB_SSL=false
   ```
3. Instal dependensi & inisialisasi tabel database:
   ```bash
   npm install
   npm run db:init
   ```
4. *(Opsional)* Masukkan data contoh agar langsung bisa dicoba:
   ```bash
   npm run db:seed
   ```
5. Jalankan server development:
   ```bash
   npm run dev
   ```
   Buka http://localhost:3000 di browser.
