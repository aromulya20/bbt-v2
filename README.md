# SiPadi — Sistem Manajemen Stok & Pesanan Benih Padi

Sistem manajemen stok benih padi yang **ringan, cepat, responsif (mobile-first & desktop)** menggunakan **Next.js (App Router + TypeScript + Tailwind CSS)** dan database **MySQL**, siap deploy langsung ke **Vercel**.

## Fitur Utama

1. **Dashboard Stok per Kelompok Tebar (`/`)**
   - Menampilkan stok benih per kelompok tebar secara transparan (contoh: *Tebar 1 Des — Benih IR 64, 100 kg ÷ 10 kg/patok = 10 patok, terbeli 2 patok, sisa 8 patok*).
   - Progress bar penyerapan stok, umur bibit otomatis (HSS), preview pembeli terbaru, dan jadwal daut/kirim 7 hari ke depan.
2. **Pencatatan Tebar Benih & Hitung Umur Bibit (`/tebar`)**
   - Catat tanggal tebar, varietas benih, bobot (kg), kebutuhan kg per 1 patok, konversi bijian/patok (opsional), dan lokasi petak.
   - Menghitung otomatis **umur bibit (HSS)**, status kesiapan (*Masa Semai*, *Siap Daut*, *Segera Daut*), perkiraan rentang tanggal siap daut (15–20 hari), dan estimasi total stok patok.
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

---

## Cara Deploy ke Vercel + MySQL Cloud

Karena Vercel bersifat *serverless*, gunakan layanan **MySQL Cloud** gratis/terjangkau seperti **TiDB Cloud Serverless** (kompatibel penuh MySQL), **Aiven for MySQL**, atau **Railway MySQL**:

1. Buat database MySQL di penyedia cloud pilihan Anda (misal TiDB Cloud Serverless) lalu salin *connection string* `DATABASE_URL` (atau host/port/user/password).
2. Push repository ini ke GitHub / GitLab / Bitbucket.
3. Import repository di [vercel.com](https://vercel.com) (Framework Preset otomatis terdeteksi: **Next.js**).
4. Di menu **Settings → Environment Variables** Vercel, tambahkan:
   - `DATABASE_URL` = `mysql://user:password@host:port/nama_database`
   - `DB_SSL` = `true`
   - `APP_TIMEZONE` = `Asia/Jakarta`
5. Klik **Deploy**.
6. Setelah aktif, buka URL aplikasi Anda — jika tabel belum dibuat, banner kuning di bagian atas akan menyediakan tombol **1-klik "Buat Tabel Sekarang"** (atau impor manual file [`database/schema.sql`](database/schema.sql)).

