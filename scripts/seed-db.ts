import path from "node:path";
import dotenv from "dotenv";
import type { RowDataPacket } from "mysql2/promise";
import { getPool } from "../src/lib/db";
import { addDaysISO, getTodayISO } from "../src/lib/format";

dotenv.config({ path: path.resolve(process.cwd(), ".env.local") });
dotenv.config({ path: path.resolve(process.cwd(), ".env") });

async function seed() {
  const pool = getPool();
  const today = getTodayISO();

  const [existing] = await pool.query<RowDataPacket[]>(
    "SELECT COUNT(*) AS cnt FROM kelompok_tebar"
  );
  if (Number(existing[0]?.cnt || 0) > 0) {
    console.log("Database sudah berisi data contoh. Lewati proses seed.");
    await pool.end();
    return;
  }

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    // Tanggal relatif dari hari ini agar contoh selalu terasa segar & relevan
    const tglBatch1 = addDaysISO(today, -6); // Umur 6 hari (contoh persis: 100kg IR 64, 10kg/patok -> 10 patok, beli 2 patok -> sisa 8 patok!)
    const tglBatch2 = addDaysISO(today, -17); // Umur 17 hari (Siap Daut!)
    const tglBatch3 = addDaysISO(today, -21); // Umur 21 hari (Siap Daut / hampir habis)
    const tglBatch4 = addDaysISO(today, -2); // Baru tebar 2 hari

    // 1. Kelompok Tebar
    const [b1] = await conn.execute(
      `INSERT INTO kelompok_tebar
        (kode_batch, tanggal_tebar, varietas, bobot_kg, kg_per_patok, estimasi_patok, biji_per_patok, lokasi_lahan, status, catatan)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'aktif', ?)`,
      [
        `TBR-${tglBatch1.replace(/-/g, "")}-01`,
        tglBatch1,
        "IR 64",
        100,
        10,
        10,
        100,
        "Petak Timur 1",
        "Benih IR 64 unggulan, rendaman 24 jam, kecambah merata.",
      ]
    );
    const b1Id = (b1 as { insertId: number }).insertId;

    const [b2] = await conn.execute(
      `INSERT INTO kelompok_tebar
        (kode_batch, tanggal_tebar, varietas, bobot_kg, kg_per_patok, estimasi_patok, biji_per_patok, lokasi_lahan, status, catatan)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'aktif', ?)`,
      [
        `TBR-${tglBatch2.replace(/-/g, "")}-01`,
        tglBatch2,
        "Inpari 32",
        80,
        8,
        10,
        100,
        "Petak Barat 2",
        "Tahan wereng, siap daut minggu ini.",
      ]
    );
    const b2Id = (b2 as { insertId: number }).insertId;

    const [b3] = await conn.execute(
      `INSERT INTO kelompok_tebar
        (kode_batch, tanggal_tebar, varietas, bobot_kg, kg_per_patok, estimasi_patok, biji_per_patok, lokasi_lahan, status, catatan)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'aktif', ?)`,
      [
        `TBR-${tglBatch3.replace(/-/g, "")}-01`,
        tglBatch3,
        "Ciherang",
        60,
        10,
        6,
        100,
        "Petak Selatan",
        "Pertumbuhan cepat, cocok untuk sawah irigasi.",
      ]
    );
    const b3Id = (b3 as { insertId: number }).insertId;

    const [b4] = await conn.execute(
      `INSERT INTO kelompok_tebar
        (kode_batch, tanggal_tebar, varietas, bobot_kg, kg_per_patok, estimasi_patok, biji_per_patok, lokasi_lahan, status, catatan)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'aktif', ?)`,
      [
        `TBR-${tglBatch4.replace(/-/g, "")}-01`,
        tglBatch4,
        "Mekongga",
        50,
        10,
        5,
        100,
        "Petak Utara",
        "Baru ditabur, pantau kelembapan air.",
      ]
    );
    const b4Id = (b4 as { insertId: number }).insertId;

    // 2. Pesanan & Pembayaran
    const orders = [
      // Dari Batch 1 (IR 64 - 10 patok): beli 2 patok -> sisa tepat 8 patok!
      {
        kode: `PSN-${addDaysISO(today, -3).replace(/-/g, "")}-001`,
        batchId: b1Id,
        nama: "Pak Slamet Riyadi",
        hp: "0812-3456-7801",
        alamat: "Desa Sukamaju RT 02",
        satuan: "custom_patok",
        patok: 2,
        bijian: null,
        harga: 700000,
        dp: 300000,
        dibayar: 300000,
        statusBayar: "dp",
        tglPesan: addDaysISO(today, -3),
        tglDaut: addDaysISO(today, 11),
        tglKirim: addDaysISO(today, 11),
        metode: "dikirim",
        status: "terjadwal",
        catatan: "Minta kirim pagi jam 06.30 ke sawah utara masjid",
        payments: [
          { tgl: addDaysISO(today, -3), jenis: "dp", jumlah: 300000, metode: "tunai", cat: "DP awal saat pesan" },
        ],
      },
      // Dari Batch 2 (Inpari 32 - 10 patok, siap daut hari ini & besok!)
      {
        kode: `PSN-${addDaysISO(today, -10).replace(/-/g, "")}-001`,
        batchId: b2Id,
        nama: "Pak Harto",
        hp: "0857-2231-4410",
        alamat: "Dusun Krajan",
        satuan: "1_patok",
        patok: 1,
        bijian: null,
        harga: 350000,
        dp: 150000,
        dibayar: 350000,
        statusBayar: "lunas",
        tglPesan: addDaysISO(today, -10),
        tglDaut: today,
        tglKirim: today,
        metode: "dikirim",
        status: "terjadwal",
        catatan: "Antar pakai pick-up ke pinggir jalan desa",
        payments: [
          { tgl: addDaysISO(today, -10), jenis: "dp", jumlah: 150000, metode: "tunai", cat: "DP" },
          { tgl: today, jenis: "pelunasan", jumlah: 200000, metode: "tunai", cat: "Pelunasan saat daut" },
        ],
      },
      {
        kode: `PSN-${addDaysISO(today, -8).replace(/-/g, "")}-002`,
        batchId: b2Id,
        nama: "Bu Siti Aminah",
        hp: "0813-9088-1122",
        alamat: "Desa Karanganyar",
        satuan: "1_2_patok",
        patok: 0.5,
        bijian: null,
        harga: 180000,
        dp: 180000,
        dibayar: 180000,
        statusBayar: "lunas",
        tglPesan: addDaysISO(today, -8),
        tglDaut: today,
        tglKirim: addDaysISO(today, 1),
        metode: "diambil",
        status: "sudah_daut",
        catatan: "Daut sore ini, diambil besok pagi",
        payments: [
          { tgl: addDaysISO(today, -8), jenis: "lunas_langsung", jumlah: 180000, metode: "transfer", cat: "Transfer lunas" },
        ],
      },
      {
        kode: `PSN-${addDaysISO(today, -5).replace(/-/g, "")}-003`,
        batchId: b2Id,
        nama: "Mas Agus Widodo",
        hp: "0821-7765-3309",
        alamat: "Blok Sawah Wetan",
        satuan: "1_3_patok",
        patok: Number((1 / 3).toFixed(6)),
        bijian: null,
        harga: 125000,
        dp: 50000,
        dibayar: 50000,
        statusBayar: "dp",
        tglPesan: addDaysISO(today, -5),
        tglDaut: addDaysISO(today, 1),
        tglKirim: addDaysISO(today, 1),
        metode: "dikirim",
        status: "terjadwal",
        catatan: "Kirim sekalian rute timur",
        payments: [
          { tgl: addDaysISO(today, -5), jenis: "dp", jumlah: 50000, metode: "tunai", cat: "DP awal" },
        ],
      },
      {
        kode: `PSN-${addDaysISO(today, -2).replace(/-/g, "")}-004`,
        batchId: b2Id,
        nama: "Pak Karto (Eceran)",
        hp: "0856-4112-9000",
        alamat: "RT 04 / RW 01",
        satuan: "bijian",
        patok: 0.25,
        bijian: 25,
        harga: 95000,
        dp: 95000,
        dibayar: 95000,
        statusBayar: "lunas",
        tglPesan: addDaysISO(today, -2),
        tglDaut: addDaysISO(today, 2),
        tglKirim: addDaysISO(today, 2),
        metode: "diambil",
        status: "terjadwal",
        catatan: "Tambahan sulam 25 bijian",
        payments: [
          { tgl: addDaysISO(today, -2), jenis: "lunas_langsung", jumlah: 95000, metode: "tunai", cat: "Tunai lunas" },
        ],
      },
      // Dari Batch 3 (Ciherang - 6 patok)
      {
        kode: `PSN-${addDaysISO(today, -14).replace(/-/g, "")}-001`,
        batchId: b3Id,
        nama: "Haji Ahmad Fauzi",
        hp: "0811-2345-6677",
        alamat: "Desa Sumberagung",
        satuan: "custom_patok",
        patok: 3,
        bijian: null,
        harga: 1050000,
        dp: 500000,
        dibayar: 1050000,
        statusBayar: "lunas",
        tglPesan: addDaysISO(today, -14),
        tglDaut: addDaysISO(today, -2),
        tglKirim: addDaysISO(today, -2),
        metode: "dikirim",
        status: "selesai",
        catatan: "Sudah terkirim dan diterima dengan baik",
        payments: [
          { tgl: addDaysISO(today, -14), jenis: "dp", jumlah: 500000, metode: "transfer", cat: "DP transfer" },
          { tgl: addDaysISO(today, -2), jenis: "pelunasan", jumlah: 550000, metode: "tunai", cat: "Lunas saat kirim" },
        ],
      },
      {
        kode: `PSN-${addDaysISO(today, -4).replace(/-/g, "")}-002`,
        batchId: b3Id,
        nama: "Pak Bambang",
        hp: "0878-5543-2211",
        alamat: "Dusun Sidomulyo",
        satuan: "1_4_patok",
        patok: 0.25,
        bijian: null,
        harga: 95000,
        dp: 0,
        dibayar: 0,
        statusBayar: "belum_bayar",
        tglPesan: addDaysISO(today, -4),
        tglDaut: addDaysISO(today, 1),
        tglKirim: addDaysISO(today, 1),
        metode: "diambil",
        status: "terjadwal",
        catatan: "Bayar tunai waktu ambil bibit",
        payments: [],
      },
      // Dari Batch 4 (Mekongga - 5 patok)
      {
        kode: `PSN-${today.replace(/-/g, "")}-001`,
        batchId: b4Id,
        nama: "Pak Joko Santoso",
        hp: "0812-8876-5432",
        alamat: "Desa Ngemplak",
        satuan: "1_patok",
        patok: 1,
        bijian: null,
        harga: 360000,
        dp: 100000,
        dibayar: 100000,
        statusBayar: "dp",
        tglPesan: today,
        tglDaut: addDaysISO(today, 15),
        tglKirim: addDaysISO(today, 15),
        metode: "dikirim",
        status: "terjadwal",
        catatan: "Booking awal Mekongga",
        payments: [
          { tgl: today, jenis: "dp", jumlah: 100000, metode: "tunai", cat: "DP booking" },
        ],
      },
    ];

    for (const o of orders) {
      const [res] = await conn.execute(
        `INSERT INTO pesanan (
          kode_pesanan, kelompok_tebar_id, nama_pembeli, no_hp, alamat,
          satuan_pilihan, jumlah_patok, jumlah_bijian,
          harga_total, dp_awal, total_dibayar, status_bayar,
          tanggal_pesan, tanggal_daut, tanggal_kirim,
          metode_pengambilan, status_pesanan, catatan
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          o.kode,
          o.batchId,
          o.nama,
          o.hp,
          o.alamat,
          o.satuan,
          o.patok,
          o.bijian,
          o.harga,
          o.dp,
          o.dibayar,
          o.statusBayar,
          o.tglPesan,
          o.tglDaut,
          o.tglKirim,
          o.metode,
          o.status,
          o.catatan,
        ]
      );
      const pesananId = (res as { insertId: number }).insertId;

      for (const pay of o.payments) {
        await conn.execute(
          `INSERT INTO pembayaran (pesanan_id, tanggal_bayar, jenis, jumlah, metode, catatan)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [pesananId, pay.tgl, pay.jenis, pay.jumlah, pay.metode, pay.cat]
        );
      }
    }

    await conn.commit();
    console.log("Data contoh berhasil dimasukkan ke database MySQL!");
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
    await pool.end();
  }
}

seed().catch((err) => {
  console.error("Gagal memasukkan data seed:", err);
  process.exit(1);
});
