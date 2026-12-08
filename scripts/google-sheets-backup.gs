/**
 * Google Apps Script — Backup Harian Otomatis SiPadi (Menimpa 1 File Google Sheets)
 *
 * CARA PASANG (2 MENIT):
 * 1. Buat 1 file Google Sheets baru di Google Drive (misal beri nama: "Backup Pesanan SiPadi").
 * 2. Klik menu: Extensions (Ekstensi) -> Apps Script.
 * 3. Hapus semua isi bawaan, lalu TEMPEL (paste) seluruh kode ini.
 * 4. (Disarankan) Ganti nilai BACKUP_SECRET di bawah dengan kode rahasia bebas
 *    (harus sama dengan GOOGLE_SHEETS_WEBHOOK_SECRET di Vercel Environment Variables).
 * 5. Klik Simpan (Ctrl+S), lalu klik Deploy -> New deployment -> pilih jenis "Web app":
 *    - Execute as: Me (Saya)
 *    - Who has access: Anyone (Siapa saja)
 * 6. Klik Deploy -> Authorize access -> salin URL Web App yang berakhir dengan "/exec".
 * 7. Di Vercel Dashboard -> Project bbt-v2 -> Settings -> Environment Variables, tambahkan:
 *    - GOOGLE_SHEETS_WEBHOOK_URL = <URL Web App /exec tadi>
 *    - GOOGLE_SHEETS_WEBHOOK_SECRET = <isi BACKUP_SECRET di bawah>
 *    - GOOGLE_SHEETS_URL = <URL Google Sheets Anda, opsional agar ada tombol "Buka Sheets">
 * 8. Redeploy di Vercel. Selesai! Setiap hari jam 22.00 WIB (atau lewat tombol "Backup ke Sheets")
 *    isi file ini akan otomatis ditimpa dengan data terbaru.
 */

const BACKUP_SECRET = "ganti-dengan-kode-rahasia-sipadi";

function jsonResponse(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(
    ContentService.MimeType.JSON
  );
}

function doGet() {
  return jsonResponse({
    ok: true,
    message: "SiPadi Google Sheets Backup Webhook aktif.",
  });
}

function writeTableSheet(ss, sheetName, headers, rows, syncedAt, currencyCols) {
  let sheet = ss.getSheetByName(sheetName);
  if (!sheet) {
    sheet = ss.insertSheet(sheetName);
  }

  // Bersihkan seluruh isi lama agar selalu menimpa (tetap 1 file & tidak duplikat)
  sheet.clear();

  // Baris 1: Info waktu backup terakhir
  sheet.getRange(1, 1).setValue("Backup Terakhir SiPadi: " + (syncedAt || new Date().toLocaleString("id-ID")));
  sheet.getRange(1, 1).setFontWeight("bold").setFontColor("#166534");

  // Baris 2: Header tabel
  const colCount = headers.length;
  const headerRange = sheet.getRange(2, 1, 1, colCount);
  headerRange.setValues([headers]);
  headerRange
    .setFontWeight("bold")
    .setBackground("#0f3d26")
    .setFontColor("#ffffff")
    .setHorizontalAlignment("center");

  // Baris 3+: Data
  if (rows && rows.length > 0) {
    sheet.getRange(3, 1, rows.length, colCount).setValues(rows);

    // Format kolom angka Rupiah
    if (currencyCols && currencyCols.length > 0) {
      currencyCols.forEach(function (colIndex) {
        sheet.getRange(3, colIndex, rows.length, 1).setNumberFormat("#,##0");
      });
    }
  }

  sheet.setFrozenRows(2);
  sheet.autoResizeColumns(1, colCount);
}

function doPost(e) {
  try {
    const raw = e && e.postData && e.postData.contents ? e.postData.contents : "{}";
    const body = JSON.parse(raw);

    if (BACKUP_SECRET && body.secret !== BACKUP_SECRET) {
      return jsonResponse({
        ok: false,
        error: "Secret tidak cocok. Periksa GOOGLE_SHEETS_WEBHOOK_SECRET.",
      });
    }

    const ss = SpreadsheetApp.getActiveSpreadsheet();

    if (body.pesanan && body.pesanan.headers) {
      writeTableSheet(
        ss,
        "Pesanan",
        body.pesanan.headers,
        body.pesanan.rows || [],
        body.syncedAt,
        [12, 13, 14, 15] // Kolom Harga Total, DP Awal, Total Dibayar, Sisa Bayar
      );
    }

    if (body.tebar && body.tebar.headers) {
      writeTableSheet(
        ss,
        "Stok Tebar",
        body.tebar.headers,
        body.tebar.rows || [],
        body.syncedAt,
        [13, 14] // Kolom Total Omzet, Total Terbayar
      );
    }

    // Hapus tab kosong bawaan "Sheet1" jika sudah ada tab Pesanan
    const defaultSheet = ss.getSheetByName("Sheet1");
    if (defaultSheet && ss.getSheets().length > 1 && defaultSheet.getLastRow() === 0) {
      ss.deleteSheet(defaultSheet);
    }

    return jsonResponse({
      ok: true,
      syncedAt: body.syncedAt,
      pesananCount: body.pesanan && body.pesanan.rows ? body.pesanan.rows.length : 0,
      tebarCount: body.tebar && body.tebar.rows ? body.tebar.rows.length : 0,
      sheetUrl: ss.getUrl(),
    });
  } catch (err) {
    return jsonResponse({
      ok: false,
      error: err && err.message ? err.message : String(err),
    });
  }
}

