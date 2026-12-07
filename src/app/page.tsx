"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  CalendarClock,
  Eye,
  Plus,
  RefreshCw,
  Search,
  ShoppingBag,
  Sprout,
  Store,
  Truck,
  Wallet,
  AlertCircle,
} from "lucide-react";
import {
  formatJumlahPesanan,
  formatPatok,
  formatRupiah,
  formatTanggalIndo,
  getLabelStatusUmur,
} from "@/lib/format";
import type { DashboardSummary, KelompokTebar, Pesanan } from "@/lib/types";
import { TebarFormModal } from "@/components/TebarFormModal";
import { PesananFormModal } from "@/components/PesananFormModal";
import { BatchDetailModal } from "@/components/BatchDetailModal";
import { BayarModal } from "@/components/BayarModal";

interface BatchWithPreview extends KelompokTebar {
  pesanan_terbaru: Pesanan[];
}

export default function DashboardPage() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [today, setToday] = useState("");
  const [tomorrow, setTomorrow] = useState("");
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [batches, setBatches] = useState<BatchWithPreview[]>([]);
  const [jadwalHariIni, setJadwalHariIni] = useState<Pesanan[]>([]);
  const [jadwalBesok, setJadwalBesok] = useState<Pesanan[]>([]);

  const [filter, setFilter] = useState<"semua" | "tersedia" | "siap_daut" | "habis">("semua");
  const [search, setSearch] = useState("");

  const [openTebarModal, setOpenTebarModal] = useState(false);
  const [openPesananModal, setOpenPesananModal] = useState(false);
  const [selectedBatchForOrder, setSelectedBatchForOrder] = useState<number | null>(null);
  const [detailBatchId, setDetailBatchId] = useState<number | null>(null);
  const [bayarOrder, setBayarOrder] = useState<Pesanan | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/dashboard", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Gagal memuat dashboard.");
        return;
      }
      setToday(json.today || "");
      setTomorrow(json.tomorrow || "");
      setSummary(json.summary || null);
      setBatches(Array.isArray(json.batches) ? json.batches : []);
      setJadwalHariIni(Array.isArray(json.jadwal_hari_ini) ? json.jadwal_hari_ini : []);
      setJadwalBesok(Array.isArray(json.jadwal_besok) ? json.jadwal_besok : []);
    } catch {
      setError("Tidak dapat terhubung ke server.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const filteredBatches = useMemo(() => {
    return batches.filter((b) => {
      if (filter === "tersedia" && !(b.status === "aktif" && b.sisa_patok > 0.0005)) return false;
      if (filter === "siap_daut" && !(b.status !== "selesai" && b.umur_hari >= 20)) return false;
      if (filter === "habis" && b.status !== "habis") return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          b.varietas.toLowerCase().includes(q) ||
          b.kode_batch.toLowerCase().includes(q) ||
          (b.lokasi_lahan || "").toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [batches, filter, search]);

  const openOrderForBatch = (batchId: number) => {
    setSelectedBatchForOrder(batchId);
    setOpenPesananModal(true);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#14261c]">
            Dashboard Stok Benih
          </h1>
          <p className="text-xs sm:text-sm text-[#586e60] mt-1">
            Pantau sisa stok per kelompok tebar, umur bibit, dan jadwal daut/kirim
            {today ? ` • ${formatTanggalIndo(today)}` : ""}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setOpenTebarModal(true)}
            className="flex-1 sm:flex-none px-4 py-2.5 rounded-xl bg-white hover:bg-emerald-50 border border-emerald-700/30 text-emerald-800 text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 shadow-2xs cursor-pointer"
          >
            <Sprout className="w-4 h-4" />
            Catat Tebar
          </button>
          <button
            onClick={() => {
              setSelectedBatchForOrder(null);
              setOpenPesananModal(true);
            }}
            className="flex-1 sm:flex-none px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 shadow-xs cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Pesanan Baru
          </button>
          <button
            onClick={loadData}
            aria-label="Muat ulang"
            className="p-2.5 rounded-xl bg-white border border-[#dce6d6] text-[#4a5e52] hover:bg-slate-50 cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-2xl bg-rose-50 border border-rose-200 p-4 text-sm text-rose-800 flex items-center gap-2.5">
          <AlertCircle className="w-5 h-5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="rounded-2xl bg-white border border-[#e2eadc] p-4 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#586e60]">Sisa Stok Tersedia</span>
            <div className="w-8 h-8 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
              <Sprout className="w-4 h-4" />
            </div>
          </div>
          <div className="text-xl sm:text-2xl font-extrabold text-emerald-800 tabular-nums mt-2">
            {summary ? formatPatok(summary.total_stok_sisa) : "-"}
          </div>
          <div className="text-xs text-[#667a6e] mt-1 tabular-nums">
            Dari {summary ? formatPatok(summary.total_stok_estimasi) : "-"} •{" "}
            {summary?.total_batch_aktif ?? 0} kelompok aktif
          </div>
        </div>

        <div className="rounded-2xl bg-white border border-[#e2eadc] p-4 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#586e60]">Jadwal Daut & Kirim</span>
            <div className="w-8 h-8 rounded-xl bg-sky-100 text-sky-700 flex items-center justify-center">
              <CalendarClock className="w-4 h-4" />
            </div>
          </div>
          <div className="text-xl sm:text-2xl font-extrabold text-[#14261c] tabular-nums mt-2">
            {summary?.jadwal_hari_ini ?? 0}{" "}
            <span className="text-xs font-semibold text-[#586e60]">hari ini</span>
          </div>
          <div className="text-xs text-[#667a6e] mt-1">
            {summary?.jadwal_besok ?? 0} besok • {summary?.jadwal_minggu_ini ?? 0} dalam 7 hari
          </div>
        </div>

        <div className="rounded-2xl bg-white border border-[#e2eadc] p-4 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#586e60]">Kas Masuk Bulan Ini</span>
            <div className="w-8 h-8 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center">
              <Wallet className="w-4 h-4" />
            </div>
          </div>
          <div className="text-lg sm:text-2xl font-extrabold text-[#14261c] tabular-nums mt-2 truncate">
            {summary ? formatRupiah(summary.kas_masuk_bulan_ini) : "-"}
          </div>
          <div className="text-xs text-[#667a6e] mt-1 tabular-nums truncate">
            Omzet bulan ini: {summary ? formatRupiah(summary.omzet_bulan_ini) : "-"}
          </div>
        </div>

        <div className="rounded-2xl bg-white border border-[#e2eadc] p-4 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#586e60]">Sisa Piutang (DP)</span>
            <div className="w-8 h-8 rounded-xl bg-rose-100 text-rose-700 flex items-center justify-center">
              <ShoppingBag className="w-4 h-4" />
            </div>
          </div>
          <div className="text-lg sm:text-2xl font-extrabold text-rose-700 tabular-nums mt-2 truncate">
            {summary ? formatRupiah(summary.total_piutang) : "-"}
          </div>
          <div className="text-xs text-[#667a6e] mt-1">
            {summary?.pesanan_aktif ?? 0} pesanan masih berjalan
          </div>
        </div>
      </div>

      {/* Main Content Grid: Stok per Kelompok Tebar + Jadwal Terdekat */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Stok Benih per Kelompok Tebar (8 cols on xl) */}
        <section className="xl:col-span-8 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-extrabold text-[#14261c]">
                Stok Benih per Kelompok Tebar
              </h2>
              <p className="text-xs text-[#586e60]">
                Sisa stok otomatis berkurang setiap ada pesanan masuk.
              </p>
            </div>
            <div className="relative sm:w-60">
              <Search className="w-4 h-4 text-[#73877a] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari varietas / petak..."
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-[#d9e4d3] bg-white text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600/30"
              />
            </div>
          </div>

          {/* Filter Pills */}
          <div className="flex flex-wrap gap-1.5">
            {[
              { key: "semua", label: `Semua (${batches.length})` },
              {
                key: "tersedia",
                label: `Masih Tersedia (${batches.filter((b) => b.status === "aktif" && b.sisa_patok > 0.0005).length})`,
              },
              {
                key: "siap_daut",
                label: `Siap Daut ≥20 hr (${batches.filter((b) => b.status !== "selesai" && b.umur_hari >= 20).length})`,
              },
              {
                key: "habis",
                label: `Stok Habis (${batches.filter((b) => b.status === "habis").length})`,
              },
            ].map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setFilter(tab.key as typeof filter)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                  filter === tab.key
                    ? "bg-emerald-700 text-white border-emerald-700"
                    : "bg-white text-[#465b4e] border-[#dbe6d5] hover:bg-emerald-50"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {loading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {[1, 2, 3, 4].map((i) => (
                <div
                  key={i}
                  className="h-56 rounded-2xl bg-white border border-[#e2eadc] animate-pulse"
                />
              ))}
            </div>
          ) : filteredBatches.length === 0 ? (
            <div className="rounded-2xl bg-white border border-dashed border-[#cddbc5] p-10 text-center">
              <Sprout className="w-10 h-10 text-emerald-600/50 mx-auto mb-3" />
              <div className="font-bold text-[#14261c]">Belum ada kelompok tebar ditemukan</div>
              <p className="text-xs text-[#5c7163] mt-1 max-w-md mx-auto">
                Catat tebar benih pertama Anda (misal tanggal 1 tebar benih 64 seberat 100 kg, 10
                kg/patok) untuk memantau sisa stok secara otomatis.
              </p>
              <button
                onClick={() => setOpenTebarModal(true)}
                className="mt-4 px-4 py-2 rounded-xl bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Catat Tebar Benih
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredBatches.map((b) => {
                const umurBadgeClass =
                  b.status_umur === "siap_daut"
                    ? "bg-amber-100 text-amber-900 border-amber-200"
                    : b.status_umur === "segera_daut"
                      ? "bg-rose-100 text-rose-800 border-rose-200"
                      : "bg-emerald-100 text-emerald-800 border-emerald-200";

                const isHabis = b.sisa_patok <= 0.0005 || b.status === "habis";

                return (
                  <div
                    key={b.id}
                    className={`rounded-2xl bg-white border p-4 shadow-2xs flex flex-col justify-between transition-shadow hover:shadow-md ${
                      isHabis ? "border-slate-200 opacity-90" : "border-[#dde8d6]"
                    }`}
                  >
                    <div>
                      {/* Card Header */}
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <h3 className="text-base font-extrabold text-[#14261c] truncate">
                              Benih {b.varietas}
                            </h3>
                            {b.status === "selesai" && (
                              <span className="px-2 py-0.5 rounded-md text-xs font-bold bg-slate-200 text-slate-700 uppercase">
                                Selesai
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-[#586e60] mt-0.5">
                            Tebar <strong>{formatTanggalIndo(b.tanggal_tebar, true)}</strong>
                            {b.lokasi_lahan ? ` • ${b.lokasi_lahan}` : ""}
                          </div>
                        </div>

                        <span
                          className={`px-2.5 py-1 rounded-xl text-xs font-bold border shrink-0 tabular-nums ${umurBadgeClass}`}
                        >
                          {b.umur_hari} hr • {getLabelStatusUmur(b.status_umur)}
                        </span>
                      </div>

                      {/* Formula Ringkas */}
                      <div className="mt-2.5 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#f4f8f1] text-xs text-[#465b4e] tabular-nums">
                        <span>
                          Bobot <strong>{b.bobot_kg} kg</strong>
                        </span>
                        <span>÷</span>
                        <span>
                          <strong>{b.kg_per_patok} kg</strong>/patok
                        </span>
                        <span>=</span>
                        <strong className="text-[#14261c]">{formatPatok(b.estimasi_patok)}</strong>
                      </div>

                      {/* 3 Angka Utama: Total | Terjual | Sisa */}
                      <div className="grid grid-cols-3 gap-2 mt-3">
                        <div className="rounded-xl bg-[#f8faf7] border border-[#e6efe0] px-2.5 py-2 text-center">
                          <div className="text-xs font-medium text-[#667a6e] uppercase tracking-wide">
                            Stok Awal
                          </div>
                          <div className="text-sm sm:text-base font-extrabold text-[#14261c] tabular-nums mt-0.5">
                            {formatPatok(b.estimasi_patok, false)}
                          </div>
                          <div className="text-xs text-[#667a6e]">patok</div>
                        </div>
                        <div className="rounded-xl bg-amber-50/70 border border-amber-200/70 px-2.5 py-2 text-center">
                          <div className="text-xs font-medium text-amber-800 uppercase tracking-wide">
                            Terbeli
                          </div>
                          <div className="text-sm sm:text-base font-extrabold text-amber-900 tabular-nums mt-0.5">
                            {formatPatok(b.terjual_patok, false)}
                          </div>
                          <div className="text-xs text-amber-800/80">
                            {b.terjual_bijian > 0 ? `+${b.terjual_bijian} biji` : "patok"}
                          </div>
                        </div>
                        <div
                          className={`rounded-xl border px-2.5 py-2 text-center ${
                            isHabis
                              ? "bg-slate-100 border-slate-200"
                              : "bg-emerald-50 border-emerald-300"
                          }`}
                        >
                          <div
                            className={`text-xs font-bold uppercase tracking-wide ${
                              isHabis ? "text-slate-600" : "text-emerald-800"
                            }`}
                          >
                            Sisa Stok
                          </div>
                          <div
                            className={`text-sm sm:text-base font-extrabold tabular-nums mt-0.5 ${
                              isHabis ? "text-slate-600" : "text-emerald-800"
                            }`}
                          >
                            {formatPatok(b.sisa_patok, false)}
                          </div>
                          <div
                            className={`text-xs font-semibold ${
                              isHabis ? "text-slate-500" : "text-emerald-700"
                            }`}
                          >
                            {isHabis ? "habis" : "patok"}
                          </div>
                        </div>
                      </div>

                      {/* Progress Bar */}
                      <div className="mt-3">
                        <div className="h-2 rounded-full bg-[#e8efe3] overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all ${
                              isHabis ? "bg-slate-400" : "bg-emerald-600"
                            }`}
                            style={{ width: `${Math.min(100, b.persen_terjual)}%` }}
                          />
                        </div>
                        <div className="flex justify-between text-xs text-[#667a6e] mt-1 tabular-nums">
                          <span>{b.jumlah_pesanan} pesanan tercatat</span>
                          <span>{b.persen_terjual}% terjual</span>
                        </div>
                      </div>

                      {/* Preview Pembeli Ringkas */}
                      {b.pesanan_terbaru && b.pesanan_terbaru.length > 0 && (
                        <div className="mt-3 pt-2.5 border-t border-[#edf2e9] space-y-1.5">
                          <div className="text-xs font-semibold text-[#586e60]">
                            Pembeli terbaru:
                          </div>
                          {b.pesanan_terbaru.slice(0, 2).map((o) => (
                            <div
                              key={o.id}
                              className="flex items-center justify-between text-xs bg-[#fafcf8] px-2.5 py-1.5 rounded-lg border border-[#ebf1e6]"
                            >
                              <span className="font-medium text-[#1e3528] truncate pr-2">
                                {o.nama_pembeli}
                              </span>
                              <span className="text-xs font-bold text-emerald-800 shrink-0 tabular-nums">
                                {formatJumlahPesanan(o.satuan_pilihan, o.jumlah_patok, o.jumlah_bijian)}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Card Actions */}
                    <div className="mt-4 pt-3 border-t border-[#edf2e9] flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setDetailBatchId(b.id)}
                        className="flex-1 py-2 px-3 rounded-xl border border-[#d6e1cf] bg-white hover:bg-slate-50 text-[#2d4235] text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        Detail
                      </button>
                      {!isHabis && b.status !== "selesai" && (
                        <button
                          type="button"
                          onClick={() => openOrderForBatch(b.id)}
                          className="flex-1 py-2 px-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          Catat Pesanan
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Jadwal Daut & Kirim Hari Ini & Besok (4 cols on xl) */}
        <aside className="xl:col-span-4 space-y-3">
          <div className="rounded-2xl bg-white border border-[#e2eadc] p-4 shadow-2xs">
            <div className="flex items-center justify-between gap-2 mb-3">
              <div>
                <h2 className="text-base font-extrabold text-[#14261c]">
                  Jadwal Daut & Kirim
                </h2>
                <p className="text-xs text-[#586e60]">
                  Agenda cabut bibit, kirim & ambil hari ini & besok
                </p>
              </div>
              <Link
                href="/jadwal"
                className="text-xs font-bold text-emerald-700 hover:underline inline-flex items-center gap-1 shrink-0"
              >
                Semua
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            {loading ? (
              <div className="space-y-2.5">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="h-20 rounded-xl bg-slate-100 animate-pulse" />
                ))}
              </div>
            ) : jadwalHariIni.length === 0 && jadwalBesok.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#d5e1ce] p-6 text-center text-xs text-[#667a6e]">
                Tidak ada jadwal daut atau kirim untuk hari ini dan besok.
              </div>
            ) : (
              <div className="space-y-4">
                {[
                  {
                    key: "hari_ini",
                    badge: "HARI INI",
                    dateLabel: today ? formatTanggalIndo(today, true) : "",
                    items: jadwalHariIni,
                    badgeClass: "bg-amber-500 text-white",
                    cardClass: "bg-amber-50/70 border-amber-300",
                    emptyText: "Tidak ada jadwal untuk hari ini.",
                  },
                  {
                    key: "besok",
                    badge: "BESOK",
                    dateLabel: tomorrow ? formatTanggalIndo(tomorrow, true) : "",
                    items: jadwalBesok,
                    badgeClass: "bg-emerald-600 text-white",
                    cardClass: "bg-[#fafcf8] border-emerald-200",
                    emptyText: "Tidak ada jadwal untuk besok.",
                  },
                ].map((section) => (
                  <div key={section.key} className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span
                          className={`px-2 py-0.5 rounded-md text-xs font-extrabold ${section.badgeClass}`}
                        >
                          {section.badge}
                        </span>
                        {section.dateLabel && (
                          <span className="text-xs font-semibold text-[#4a5e52]">
                            {section.dateLabel}
                          </span>
                        )}
                      </div>
                      <span className="text-xs font-bold text-[#586e60] tabular-nums">
                        {section.items.length} jadwal
                      </span>
                    </div>

                    {section.items.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-[#dce6d6] px-3 py-2.5 text-xs text-[#667a6e]">
                        {section.emptyText}
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {section.items.map((o) => (
                          <div
                            key={`${section.key}-${o.id}`}
                            className={`rounded-xl border p-3 transition-colors ${section.cardClass}`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <div className="font-bold text-sm text-[#14261c] truncate">
                                  {o.nama_pembeli}
                                </div>
                                <div className="text-xs text-[#586e60] mt-0.5">
                                  {o.varietas} •{" "}
                                  <strong className="text-emerald-800">
                                    {formatJumlahPesanan(
                                      o.satuan_pilihan,
                                      o.jumlah_patok,
                                      o.jumlah_bijian
                                    )}
                                  </strong>
                                </div>
                              </div>
                              <span
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-bold shrink-0 ${
                                  o.metode_pengambilan === "dikirim"
                                    ? "bg-sky-100 text-sky-800"
                                    : "bg-slate-200 text-slate-700"
                                }`}
                              >
                                {o.metode_pengambilan === "dikirim" ? (
                                  <Truck className="w-3 h-3" />
                                ) : (
                                  <Store className="w-3 h-3" />
                                )}
                                {o.metode_pengambilan === "dikirim" ? "Dikirim" : "Diambil"}
                              </span>
                            </div>

                            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-[#4a5e52]">
                              <div>
                                Daut: <strong>{formatTanggalIndo(o.tanggal_daut, true)}</strong>
                                {o.tanggal_kirim !== o.tanggal_daut && (
                                  <span className="ml-1.5 text-sky-800">
                                    • Kirim: <strong>{formatTanggalIndo(o.tanggal_kirim, true)}</strong>
                                  </span>
                                )}
                              </div>
                              {o.sisa_bayar > 0 ? (
                                <button
                                  type="button"
                                  onClick={() => setBayarOrder(o)}
                                  className="font-bold text-amber-800 hover:underline cursor-pointer tabular-nums"
                                >
                                  Sisa {formatRupiah(o.sisa_bayar)}
                                </button>
                              ) : (
                                <span className="font-bold text-emerald-700">Lunas</span>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Tautan Cepat Laporan */}
          <Link
            href="/laporan"
            className="block rounded-2xl bg-[#0f3d26] text-white p-4 shadow-xs hover:bg-[#134c30] transition-colors"
          >
            <div className="flex items-center justify-between">
              <div>
                <div className="text-xs text-emerald-200 font-semibold">Laporan Keuangan</div>
                <div className="text-base font-extrabold mt-0.5">
                  Penghasilan Harian, Mingguan & Bulanan
                </div>
                <div className="text-xs text-emerald-100/75 mt-1">
                  Lihat grafik kas masuk, omzet, piutang & export Excel (CSV).
                </div>
              </div>
              <ArrowRight className="w-5 h-5 text-emerald-300 shrink-0" />
            </div>
          </Link>
        </aside>
      </div>

      {/* Modals */}
      <TebarFormModal
        open={openTebarModal}
        onClose={() => setOpenTebarModal(false)}
        onSuccess={loadData}
      />

      <PesananFormModal
        open={openPesananModal}
        onClose={() => setOpenPesananModal(false)}
        onSuccess={loadData}
        batches={batches}
        defaultBatchId={selectedBatchForOrder}
      />

      <BatchDetailModal
        open={detailBatchId !== null}
        onClose={() => setDetailBatchId(null)}
        batchId={detailBatchId}
        onAddOrder={(id) => openOrderForBatch(id)}
        onPayOrder={(order) => setBayarOrder(order)}
        onDeleted={loadData}
      />

      <BayarModal
        open={bayarOrder !== null}
        onClose={() => setBayarOrder(null)}
        onSuccess={loadData}
        pesanan={bayarOrder}
      />
    </div>
  );
}

