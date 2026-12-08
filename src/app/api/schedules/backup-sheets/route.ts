import { handleSchedule } from "@vercel/schedules";
import { runGoogleSheetsBackup } from "@/lib/sheets-backup";

export const dynamic = "force-dynamic";

export const POST = handleSchedule(async (metadata) => {
  const result = await runGoogleSheetsBackup("schedule", metadata.executionId);
  if (result.skipped) {
    console.warn(`[daily-sheets-backup] dilewati: ${result.message}`);
    return;
  }
  console.log(
    `[daily-sheets-backup] ${metadata.executionId}: ${result.pesananCount} pesanan & ${result.tebarCount} tebar berhasil di-backup ke Google Sheets (${result.syncedAt}).`
  );
});

