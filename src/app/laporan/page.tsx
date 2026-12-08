"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  BarChart3,
  CheckCircle2,
  Download,
  ExternalLink,
  FileSpreadsheet,
  Printer,
  RefreshCw,
  ShoppingBag,
  Sprout,
  TrendingUp,
  Wallet,
} from "lucide-react";
import {
  formatJumlahPesanan,
  formatPatok,
  formatRupiah,
  formatTanggalIndo,
  getTodayISO,
} from "@/lib/format";
import type { LaporanResponse } from "@/lib/types";

export default function LaporanPage() {
  const today = getTodayISO();
  const [periode, setPeriode] = useState<"harian" | "mingguan" | "bulanan">("harian");
  const [month, setMonth] = useState(today.slice(0, 7)); // YYYY-MM
  const [weeks, setWeeks] = useState("8");
  const [year, setYear] = useState(today.slice(0, 4));
  const [detailTab, setDetailTab] = useState<"periode" | "kas" | "pesanan">("periode");

  const [data, setData] = useState<LaporanResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [sheetsStatus, setSheetsStatus] = useState<{
    configured: boolean;
    sheetUrl: string | null;
  }>({ configured: false, sheetUrl: null });
  const [backingUp, setBackingUp] = useState(false);
  const [backupMessage, setBackupMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const loadLaporan = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({ periode });
      if (periode === "harian") qs.set("month", month);
      if (periode === "mingguan") qs.set("weeks", weeks);
      if (periode === "bulanan") qs.set("year", year);

      const res = await fetch(`/api/laporan?${qs.toString()}`, { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Gagal memuat laporan penghasilan.");
        return;
      }
      setData(json);
    } catch {
      setError("Tidak dapat terhubung ke server.");
    } finally {
      setLoading(false);
    }
  }, [periode, month, weeks, year]);

  useEffect(() => {
    loadLaporan();
  }, [loadLaporan]);

  useEffect(() => {
    fetch("/api/backup/sheets", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (json) {
          setSheetsStatus({
            configured: Boolean(json.configured),
            sheetUrl: json.sheetUrl || null,
          });
        }
      })
      .catch(() => {});
  }, []);

  const handleBackupSheets = async () => {
    setBackingUp(true);
    setBackupMessage(null);
    try {
      const res = await fetch("/api/backup/sheets", { method: "POST" });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setBackupMessage({
          ok: false,
          text: json.error || "Gagal melakukan backup ke Google Sheets.",
        });
        return;
      }
      if (json.sheetUrl) {
        setSheetsStatus((prev) => ({ ...prev, configured: true, sheetUrl: json.sheetUrl }));
      }
      setBackupMessage({
        ok: true,
        text: json.message || "Backup ke Google Sheets berhasil!",
      });
    } catch {
      setBackupMessage({
        ok: false,
        text: "Tidak dapat terhubung ke server saat backup Google Sheets.",
      });
    } finally {
      setBackingUp(false);
    }
  };

  const handleExportCsv = () => {
    if (!data) return;
    const rows: string[][] = [
      ["Periode", "Kas Masuk (Rp)", "Omzet Pesanan (Rp)", "Jumlah Pesanan", "Total Patok", "Total Bijian"],
      ...data.series.map((s) => [
        s.label,
        String(s.kas_masuk),
        String(s.omzet),
        String(s.jumlah_pesanan),
        String(s.total_patok),
        String(s.total_bijian),
      ]),
    ];
    const csv = rows.map((r) => r.map((v) => `"${v.replace(/"/g, '""')}"`).join(",")).join("\n");
    const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `laporan-penghasilan-${periode}-${data.start_date}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const maxChartValue = Math.max(
    1,
    ...(data?.series.map((s) => Math.max(s.kas_masuk, s.omzet)) || [1])
  );

  // Untuk tampilan harian yang punya hingga 31 hari, tampilkan hanya hari yang ada transaksi di tabel jika terlalu panjang,
  // atau tetap tampilkan semua di chart!
  const activeSeriesRows = data?.series.filter(
    (s) => s.kas_masuk > 0 || s.omzet > 0 || s.jumlah_pesanan > 0
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#14261c]">
            Laporan Penghasilan
          </h1>
          <p className="text-xs sm:text-sm text-[#586e60] mt-1">
            Rekap kas masuk (DP + pelunasan), omzet pesanan, piutang, dan penjualan benih per
            varietas secara harian, mingguan, dan bulanan.
          </p>
        </div>

        <div className="no-print flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleBackupSheets}
            disabled={backingUp}
            className="px-3.5 py-2.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 text-emerald-900 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            {backingUp ? (
              <RefreshCw className="w-4 h-4 animate-spin text-emerald-700" />
            ) : (
              <FileSpreadsheet className="w-4 h-4 text-emerald-700" />
            )}
            {backingUp ? "Membackup..." : "Backup ke Sheets"}
          </button>
          {sheetsStatus.sheetUrl && (
            <a
              href={sheetsStatus.sheetUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3.5 py-2.5 rounded-xl bg-white hover:bg-emerald-50 border border-[#d6e1cf] text-[#2d4235] text-xs font-bold inline-flex items-center gap-1.5"
            >
              <ExternalLink className="w-4 h-4 text-emerald-700" />
              Buka Sheets
            </a>
          )}
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={!data}
            className="px-3.5 py-2.5 rounded-xl bg-white hover:bg-emerald-50 border border-[#d6e1cf] text-[#2d4235] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Download className="w-4 h-4 text-emerald-700" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="px-3.5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            Cetak
          </button>
        </div>
      </div>

      {/* Info & Status Backup Harian Google Sheets */}
      {backupMessage && (
        <div
          className={`no-print p-3.5 rounded-2xl border text-xs sm:text-sm flex items-start gap-2.5 ${
            backupMessage.ok
              ? "bg-emerald-50 border-emerald-300 text-emerald-900"
              : "bg-amber-50 border-amber-300 text-amber-950"
          }`}
        >
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{backupMessage.text}</span>
        </div>
      )}

      {/* Period Controls */}
      <div className="no-print rounded-2xl bg-white border border-[#e2eadc] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="grid grid-cols-3 sm:inline-flex gap-1.5 bg-[#f2f6ef] p-1 rounded-xl">
          {(
            [
              { k: "harian", l: "Harian" },
              { k: "mingguan", l: "Mingguan" },
              { k: "bulanan", l: "Bulanan" },
            ] as const
          ).map((p) => (
            <button
              key={p.k}
              type="button"
              onClick={() => setPeriode(p.k)}
              className={`px-4 py-2 rounded-lg text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                periode === p.k
                  ? "bg-emerald-700 text-white shadow-xs"
                  : "text-[#4a5e52] hover:text-[#14261c]"
              }`}
            >
              {p.l}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          {periode === "harian" && (
            <div className="flex items-center gap-2">
              <label className="text-xs font-semibold text-[#586e60]">Pilih Bulan:</label>
              <input
                type="month"
                value={month}
                onChange={(e) => setMonth(e.target.value)}
                className="px-3 py-2 rounded-xl border border-[#d6e1cf] bg-white text-sm font-semibold"
              />
            </div>
          )}

          {periode === "mingguan" && (
            <div className="flex items-center gap-2">
              <label className="text-xs font-semibold text-[#586e60]">Rentang:</label>
              <select
                value={weeks}
                onChange={(e) => setWeeks(e.target.value)}
                className="px-3 py-2 rounded-xl border border-[#d6e1cf] bg-white text-sm font-semibold"
              >
                <option value="4">4 Minggu Terakhir</option>
                <option value="8">8 Minggu Terakhir</option>
                <option value="12">12 Minggu Terakhir</option>
                <option value="16">16 Minggu Terakhir</option>
              </select>
            </div>
          )}

          {periode === "bulanan" && (
            <div className="flex items-center gap-2">
              <label className="text-xs font-semibold text-[#586e60]">Tahun:</label>
              <select
                value={year}
                onChange={(e) => setYear(e.target.value)}
                className="px-3 py-2 rounded-xl border border-[#d6e1cf] bg-white text-sm font-semibold"
              >
                {[Number(today.slice(0, 4)) - 1, Number(today.slice(0, 4)), Number(today.slice(0, 4)) + 1].map(
                  (y) => (
                    <option key={y} value={String(y)}>
                      {y}
                    </option>
                  )
                )}
              </select>
            </div>
          )}
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-sm text-rose-800">
          {error}
        </div>
      )}

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="rounded-2xl bg-emerald-800 text-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-emerald-100">
            <span className="text-xs font-semibold">Kas Masuk (DP + Pelunasan)</span>
            <Wallet className="w-4 h-4 text-emerald-300" />
          </div>
          <div className="text-lg sm:text-2xl font-extrabold tabular-nums mt-2 truncate">
            {data ? formatRupiah(data.ringkasan.kas_masuk) : "-"}
          </div>
          <div className="text-xs text-emerald-200 mt-1">
            {data?.ringkasan.jumlah_pembayaran ?? 0} transaksi pembayaran
          </div>
        </div>

        <div className="rounded-2xl bg-white border border-[#e2eadc] p-4 shadow-2xs">
          <div className="flex items-center justify-between text-[#586e60]">
            <span className="text-xs font-semibold">Total Omzet Pesanan</span>
            <TrendingUp className="w-4 h-4 text-emerald-700" />
          </div>
          <div className="text-lg sm:text-2xl font-extrabold text-[#14261c] tabular-nums mt-2 truncate">
            {data ? formatRupiah(data.ringkasan.omzet) : "-"}
          </div>
          <div className="text-xs text-[#667a6e] mt-1">
            {data?.ringkasan.jumlah_pesanan ?? 0} pesanan pada periode ini
          </div>
        </div>

        <div className="rounded-2xl bg-white border border-[#e2eadc] p-4 shadow-2xs">
          <div className="flex items-center justify-between text-[#586e60]">
            <span className="text-xs font-semibold">Piutang Belum Lunas</span>
            <ShoppingBag className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-lg sm:text-2xl font-extrabold text-amber-700 tabular-nums mt-2 truncate">
            {data ? formatRupiah(data.ringkasan.piutang_periode) : "-"}
          </div>
          <div className="text-xs text-[#667a6e] mt-1 tabular-nums truncate">
            Total semua piutang: {data ? formatRupiah(data.ringkasan.total_piutang_semua) : "-"}
          </div>
        </div>

        <div className="rounded-2xl bg-white border border-[#e2eadc] p-4 shadow-2xs">
          <div className="flex items-center justify-between text-[#586e60]">
            <span className="text-xs font-semibold">Volume Terjual</span>
            <Sprout className="w-4 h-4 text-emerald-700" />
          </div>
          <div className="text-lg sm:text-2xl font-extrabold text-[#14261c] tabular-nums mt-2">
            {data ? formatPatok(data.ringkasan.total_patok) : "-"}
          </div>
          <div className="text-xs text-[#667a6e] mt-1 tabular-nums">
            {data?.ringkasan.total_bijian
              ? `+ ${data.ringkasan.total_bijian.toLocaleString("id-ID")} bijian`
              : "Periode terpilih"}
          </div>
        </div>
      </div>

      {/* Grafik Penghasilan + Per Varietas */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Grafik Batang Responsif (8 cols) */}
        <div className="xl:col-span-8 rounded-2xl bg-white border border-[#e2eadc] p-4 sm:p-5 shadow-2xs">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="text-base font-extrabold text-[#14261c] flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-emerald-700" />
                Grafik Penghasilan {periode.charAt(0).toUpperCase() + periode.slice(1)}
              </h2>
              {data && (
                <p className="text-xs text-[#586e60] mt-0.5">
                  {formatTanggalIndo(data.start_date, true)} s/d{" "}
                  {formatTanggalIndo(data.end_date, true)}
                </p>
              )}
            </div>
            <div className="flex items-center gap-3 text-xs font-semibold">
              <span className="inline-flex items-center gap-1.5 text-[#2d4235]">
                <span className="w-3 h-3 rounded-xs bg-emerald-600" />
                Kas Masuk
              </span>
              <span className="inline-flex items-center gap-1.5 text-[#2d4235]">
                <span className="w-3 h-3 rounded-xs bg-amber-400" />
                Omzet Pesanan
              </span>
            </div>
          </div>

          {loading ? (
            <div className="h-56 rounded-xl bg-slate-100 animate-pulse" />
          ) : !data || data.series.length === 0 ? (
            <div className="h-56 flex items-center justify-center text-xs text-slate-500">
              Belum ada data untuk ditampilkan.
            </div>
          ) : (
            <div className="overflow-x-auto pb-2">
              <div
                className="flex items-end gap-1.5 sm:gap-2 h-56 pt-4 px-1"
                style={{ minWidth: periode === "harian" ? "740px" : "500px" }}
              >
                {data.series.map((item) => {
                  const kasPct = Math.round((item.kas_masuk / maxChartValue) * 100);
                  const omzetPct = Math.round((item.omzet / maxChartValue) * 100);
                  const hasVal = item.kas_masuk > 0 || item.omzet > 0;

                  return (
                    <div
                      key={item.key}
                      className="flex-1 flex flex-col items-center justify-end h-full group relative min-w-[16px]"
                    >
                      {/* Hover tooltip */}
                      {hasVal && (
                        <div className="pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity absolute -top-2 z-10 bg-[#14261c] text-white text-xs rounded-lg px-2 py-1.5 whitespace-nowrap shadow-lg">
                          <div className="font-bold">{item.label}</div>
                          <div>Kas: {formatRupiah(item.kas_masuk)}</div>
                          <div>Omzet: {formatRupiah(item.omzet)}</div>
                        </div>
                      )}

                      <div className="w-full flex items-end justify-center gap-0.5 h-44 border-b border-[#e5ede0]">
                        <div
                          className="w-1/2 max-w-[14px] rounded-t-sm bg-emerald-600 transition-all"
                          style={{ height: `${item.kas_masuk > 0 ? Math.max(4, kasPct) : 0}%` }}
                          title={`Kas Masuk ${item.label}: ${formatRupiah(item.kas_masuk)}`}
                        />
                        <div
                          className="w-1/2 max-w-[14px] rounded-t-sm bg-amber-400 transition-all"
                          style={{ height: `${item.omzet > 0 ? Math.max(4, omzetPct) : 0}%` }}
                          title={`Omzet ${item.label}: ${formatRupiah(item.omzet)}`}
                        />
                      </div>

                      <div className="text-xs text-[#5c7163] font-medium mt-1.5 truncate max-w-full text-center">
                        {periode === "harian"
                          ? item.label.split(" ")[0]
                          : periode === "bulanan"
                            ? item.label.split(" ")[0]
                            : item.label.split(" – ")[0]}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Ringkasan per Varietas (4 cols) */}
        <div className="xl:col-span-4 rounded-2xl bg-white border border-[#e2eadc] p-4 sm:p-5 shadow-2xs">
          <h2 className="text-base font-extrabold text-[#14261c] mb-1">
            Penjualan per Varietas
          </h2>
          <p className="text-xs text-[#586e60] mb-4">Kontribusi tiap varietas benih pada periode ini</p>

          {loading ? (
            <div className="space-y-2.5">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-14 rounded-xl bg-slate-100 animate-pulse" />
              ))}
            </div>
          ) : !data || data.per_varietas.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#d6e1cf] p-6 text-center text-xs text-[#667a6e]">
              Belum ada penjualan benih pada periode ini.
            </div>
          ) : (
            <div className="space-y-2.5">
              {data.per_varietas.map((v) => {
                const pct =
                  data.ringkasan.omzet > 0
                    ? Math.round((v.omzet / data.ringkasan.omzet) * 100)
                    : 0;
                return (
                  <div
                    key={v.varietas}
                    className="rounded-xl bg-[#fafcf8] border border-[#e4ede0] p-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-sm text-[#14261c]">Benih {v.varietas}</span>
                      <span className="font-extrabold text-sm text-emerald-800 tabular-nums">
                        {formatRupiah(v.omzet)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-xs text-[#5c7163] mt-1 tabular-nums">
                      <span>
                        {formatPatok(v.total_patok)}
                        {v.total_bijian > 0 ? ` + ${v.total_bijian} biji` : ""} ({v.jumlah_pesanan}{" "}
                        pesanan)
                      </span>
                      <span>{pct}%</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-[#e6eee1] mt-2 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-emerald-600"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Detail Tables */}
      <div className="rounded-2xl bg-white border border-[#e2eadc] overflow-hidden shadow-2xs">
        <div className="px-4 pt-3.5 pb-0 border-b border-[#e8efe3] flex flex-wrap items-center gap-2">
          {[
            { k: "periode", l: `Rekap per ${periode === "harian" ? "Tanggal" : periode === "mingguan" ? "Minggu" : "Bulan"}` },
            { k: "kas", l: `Riwayat Kas Masuk (${data?.transaksi_pembayaran.length ?? 0})` },
            { k: "pesanan", l: `Daftar Pesanan (${data?.daftar_pesanan.length ?? 0})` },
          ].map((t) => (
            <button
              key={t.k}
              type="button"
              onClick={() => setDetailTab(t.k as typeof detailTab)}
              className={`px-3.5 py-2.5 text-xs sm:text-sm font-bold border-b-2 transition-colors cursor-pointer ${
                detailTab === t.k
                  ? "border-emerald-700 text-emerald-800"
                  : "border-transparent text-[#586e60] hover:text-[#14261c]"
              }`}
            >
              {t.l}
            </button>
          ))}
        </div>

        <div className="overflow-x-auto">
          {detailTab === "periode" && (
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="bg-[#f7faf5] text-[#4a5e52] text-xs border-b border-[#e6efe0]">
                <tr>
                  <th className="px-4 py-3 font-bold">Periode</th>
                  <th className="px-4 py-3 font-bold text-right">Kas Masuk</th>
                  <th className="px-4 py-3 font-bold text-right">Omzet Pesanan</th>
                  <th className="px-4 py-3 font-bold text-right">Pesanan</th>
                  <th className="px-4 py-3 font-bold text-right">Volume</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#edf2e9]">
                {!activeSeriesRows || activeSeriesRows.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-xs text-[#667a6e]">
                      Belum ada transaksi tercatat pada periode ini.
                    </td>
                  </tr>
                ) : (
                  activeSeriesRows.map((row) => (
                    <tr key={row.key} className="hover:bg-[#fafcf8]">
                      <td className="px-4 py-3 font-semibold text-[#14261c]">{row.label}</td>
                      <td className="px-4 py-3 text-right font-bold text-emerald-700 tabular-nums">
                        {formatRupiah(row.kas_masuk)}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold text-[#14261c] tabular-nums">
                        {formatRupiah(row.omzet)}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">{row.jumlah_pesanan}</td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        {formatPatok(row.total_patok)}
                        {row.total_bijian > 0 ? ` (+${row.total_bijian} biji)` : ""}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}

          {detailTab === "kas" && (
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="bg-[#f7faf5] text-[#4a5e52] text-xs border-b border-[#e6efe0]">
                <tr>
                  <th className="px-4 py-3 font-bold">Tanggal Bayar</th>
                  <th className="px-4 py-3 font-bold">Pembeli</th>
                  <th className="px-4 py-3 font-bold">Benih</th>
                  <th className="px-4 py-3 font-bold">Jenis / Metode</th>
                  <th className="px-4 py-3 font-bold text-right">Nominal Masuk</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#edf2e9]">
                {!data || data.transaksi_pembayaran.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-xs text-[#667a6e]">
                      Belum ada kas masuk pada periode ini.
                    </td>
                  </tr>
                ) : (
                  data.transaksi_pembayaran.map((p) => (
                    <tr key={p.id} className="hover:bg-[#fafcf8]">
                      <td className="px-4 py-3 whitespace-nowrap">
                        {formatTanggalIndo(p.tanggal_bayar, true)}
                      </td>
                      <td className="px-4 py-3 font-semibold text-[#14261c]">
                        {p.nama_pembeli}
                        <div className="text-xs font-normal text-[#667a6e]">
                          {p.kode_pesanan}
                        </div>
                      </td>
                      <td className="px-4 py-3">{p.varietas}</td>
                      <td className="px-4 py-3 capitalize">
                        {p.jenis.replace("_", " ")} • {p.metode}
                      </td>
                      <td className="px-4 py-3 text-right font-bold text-emerald-700 tabular-nums">
                        +{formatRupiah(p.jumlah)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}

          {detailTab === "pesanan" && (
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="bg-[#f7faf5] text-[#4a5e52] text-xs border-b border-[#e6efe0]">
                <tr>
                  <th className="px-4 py-3 font-bold">Tgl Pesan</th>
                  <th className="px-4 py-3 font-bold">Pembeli</th>
                  <th className="px-4 py-3 font-bold">Benih & Jumlah</th>
                  <th className="px-4 py-3 font-bold text-right">Harga</th>
                  <th className="px-4 py-3 font-bold text-right">Dibayar</th>
                  <th className="px-4 py-3 font-bold text-right">Sisa</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#edf2e9]">
                {!data || data.daftar_pesanan.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-xs text-[#667a6e]">
                      Belum ada pesanan tercatat pada periode ini.
                    </td>
                  </tr>
                ) : (
                  data.daftar_pesanan.map((o) => (
                    <tr key={o.id} className="hover:bg-[#fafcf8]">
                      <td className="px-4 py-3 whitespace-nowrap">
                        {formatTanggalIndo(o.tanggal_pesan, true)}
                      </td>
                      <td className="px-4 py-3 font-semibold text-[#14261c]">{o.nama_pembeli}</td>
                      <td className="px-4 py-3">
                        {o.varietas} •{" "}
                        <strong>
                          {formatJumlahPesanan(o.satuan_pilihan, o.jumlah_patok, o.jumlah_bijian)}
                        </strong>
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        {formatRupiah(o.harga_total)}
                      </td>
                      <td className="px-4 py-3 text-right text-emerald-700 font-semibold tabular-nums">
                        {formatRupiah(o.total_dibayar)}
                      </td>
                      <td className="px-4 py-3 text-right text-amber-800 font-semibold tabular-nums">
                        {formatRupiah(o.sisa_bayar)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}

