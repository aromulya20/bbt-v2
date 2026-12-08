"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  CalendarClock,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  MapPin,
  Phone,
  Scissors,
  Store,
  Truck,
  Wallet,
  X,
} from "lucide-react";
import {
  addDaysISO,
  formatHariTanggalIndo,
  formatJumlahPesanan,
  formatPatok,
  formatRupiah,
  formatTanggalIndo,
  getTodayISO,
} from "@/lib/format";
import type { Pesanan, StatusPesanan } from "@/lib/types";
import { BayarModal } from "@/components/BayarModal";

interface DateSummaryEntry {
  dautCount: number;
  kirimCount: number;
  ambilCount: number;
  totalPatok: number;
}

const BULAN_NAMA = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];

const HARI_SINGKAT = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"];

function shiftMonth(ym: string, delta: number): string {
  const [y, m] = ym.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}`;
}

export default function JadwalPage() {
  const initialToday = getTodayISO();
  const [today, setToday] = useState(initialToday);
  const [month, setMonth] = useState(initialToday.slice(0, 7));
  const [metode, setMetode] = useState<"semua" | "dikirim" | "diambil">("semua");
  const [status, setStatus] = useState<"aktif" | "semua" | "terjadwal" | "sudah_daut" | "selesai">(
    "aktif"
  );
  const [rangeMode, setRangeMode] = useState<"hari_ini_besok" | "hari_ini" | "besok" | "7_hari" | "semua">(
    "hari_ini_besok"
  );
  const [selectedDate, setSelectedDate] = useState<string | null>(null);

  const [orders, setOrders] = useState<Pesanan[]>([]);
  const [dateSummary, setDateSummary] = useState<Record<string, DateSummaryEntry>>({});
  const [counters, setCounters] = useState({
    hari_ini: 0,
    besok: 0,
    minggu_ini: 0,
    dikirim: 0,
    diambil: 0,
    terlambat: 0,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [bayarOrder, setBayarOrder] = useState<Pesanan | null>(null);
  const [updatingId, setUpdatingId] = useState<number | null>(null);

  const loadJadwal = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({ month, metode, status });
      const res = await fetch(`/api/jadwal?${qs.toString()}`, { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Gagal memuat jadwal.");
        return;
      }
      if (json.today) setToday(json.today);
      setOrders(Array.isArray(json.data) ? json.data : []);
      setDateSummary(json.date_summary || {});
      if (json.counters) setCounters(json.counters);
    } catch {
      setError("Gagal terhubung ke server.");
    } finally {
      setLoading(false);
    }
  }, [month, metode, status]);

  useEffect(() => {
    loadJadwal();
  }, [loadJadwal]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const range = params.get("range");
    if (
      range === "hari_ini_besok" ||
      range === "hari_ini" ||
      range === "besok" ||
      range === "7_hari" ||
      range === "semua"
    ) {
      setSelectedDate(null);
      setRangeMode(range);
    }
  }, []);

  const handleUpdateStatus = async (order: Pesanan, nextStatus: StatusPesanan) => {
    setUpdatingId(order.id);
    setError(null);
    try {
      const res = await fetch(`/api/pesanan/${order.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status_pesanan: nextStatus }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Gagal memperbarui status jadwal.");
        return;
      }
      loadJadwal();
    } catch {
      setError("Gagal terhubung ke server saat memperbarui status.");
    } finally {
      setUpdatingId(null);
    }
  };

  // Kalender Bulanan
  const calendarCells = useMemo(() => {
    const [y, m] = month.split("-").map(Number);
    const firstDay = new Date(Date.UTC(y, m - 1, 1));
    const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
    // Monday=0 .. Sunday=6
    const startOffset = (firstDay.getUTCDay() + 6) % 7;

    const cells: Array<{ dateISO: string | null; dayNum: number | null }> = [];
    for (let i = 0; i < startOffset; i++) {
      cells.push({ dateISO: null, dayNum: null });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push({
        dateISO: `${month}-${String(d).padStart(2, "0")}`,
        dayNum: d,
      });
    }
    return cells;
  }, [month]);

  const tomorrow = addDaysISO(today, 1);
  const next7 = addDaysISO(today, 7);

  // Filter berdasarkan tanggal yang diklik di kalender atau rentang Hari Ini & Besok (default)
  const displayedOrders = useMemo(() => {
    if (selectedDate) {
      return orders.filter(
        (o) => o.tanggal_daut === selectedDate || o.tanggal_kirim === selectedDate
      );
    }
    if (rangeMode === "hari_ini") {
      return orders.filter((o) => o.tanggal_daut === today || o.tanggal_kirim === today);
    }
    if (rangeMode === "besok") {
      return orders.filter((o) => o.tanggal_daut === tomorrow || o.tanggal_kirim === tomorrow);
    }
    if (rangeMode === "hari_ini_besok") {
      return orders.filter(
        (o) =>
          o.tanggal_daut === today ||
          o.tanggal_kirim === today ||
          o.tanggal_daut === tomorrow ||
          o.tanggal_kirim === tomorrow
      );
    }
    if (rangeMode === "7_hari") {
      return orders.filter(
        (o) =>
          (o.tanggal_daut >= today && o.tanggal_daut <= next7) ||
          (o.tanggal_kirim >= today && o.tanggal_kirim <= next7)
      );
    }
    return orders;
  }, [orders, selectedDate, rangeMode, today, tomorrow, next7]);

  // Kelompokkan per tanggal (khusus Hari Ini & Besok, pisahkan secara tegas ke Hari Ini dan Besok)
  const groupedByDate = useMemo(() => {
    if (!selectedDate && rangeMode === "hari_ini_besok") {
      const todayItems = orders.filter((o) => o.tanggal_daut === today || o.tanggal_kirim === today);
      const tomorrowItems = orders.filter(
        (o) => o.tanggal_daut === tomorrow || o.tanggal_kirim === tomorrow
      );
      const groups: Array<[string, Pesanan[]]> = [];
      if (todayItems.length > 0) groups.push([today, todayItems]);
      if (tomorrowItems.length > 0) groups.push([tomorrow, tomorrowItems]);
      return groups;
    }

    const map = new Map<string, Pesanan[]>();
    for (const o of displayedOrders) {
      const key =
        selectedDate ||
        (rangeMode === "hari_ini"
          ? today
          : rangeMode === "besok"
            ? tomorrow
            : o.tanggal_daut);
      const list = map.get(key) || [];
      list.push(o);
      map.set(key, list);
    }
    return Array.from(map.entries()).sort(([a], [b]) => a.localeCompare(b));
  }, [displayedOrders, orders, selectedDate, rangeMode, today, tomorrow]);

  const [yearNum, monthNum] = month.split("-").map(Number);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#14261c]">
          Detail & Jadwal Daut dan Kirim
        </h1>
        <p className="text-xs sm:text-sm text-[#586e60] mt-1">
          Pantau tanggal daut (cabut bibit) serta jadwal kirim atau ambil tiap pembeli. Klik tanggal
          pada kalender untuk melihat detail hari tersebut.
        </p>
      </div>

      {/* Ringkasan Hitungan */}
      <div className="grid grid-cols-3 sm:grid-cols-6 gap-2.5">
        <button
          type="button"
          onClick={() => {
            setSelectedDate(null);
            setRangeMode("hari_ini");
          }}
          className={`rounded-2xl bg-amber-50 border p-3 text-center cursor-pointer transition-all ${
            !selectedDate && rangeMode === "hari_ini"
              ? "border-amber-500 ring-2 ring-amber-400/40"
              : "border-amber-200 hover:border-amber-400"
          }`}
        >
          <div className="text-xs font-semibold text-amber-800">Hari Ini</div>
          <div className="text-xl font-extrabold text-amber-900 tabular-nums mt-0.5">
            {counters.hari_ini}
          </div>
        </button>
        <button
          type="button"
          onClick={() => {
            setSelectedDate(null);
            setRangeMode("besok");
          }}
          className={`rounded-2xl bg-white border p-3 text-center cursor-pointer transition-all ${
            !selectedDate && rangeMode === "besok"
              ? "border-emerald-600 ring-2 ring-emerald-500/30"
              : "border-[#e2eadc] hover:border-emerald-400"
          }`}
        >
          <div className="text-xs font-semibold text-[#586e60]">Besok</div>
          <div className="text-xl font-extrabold text-[#14261c] tabular-nums mt-0.5">
            {counters.besok}
          </div>
        </button>
        <button
          type="button"
          onClick={() => {
            setSelectedDate(null);
            setRangeMode("7_hari");
          }}
          className={`rounded-2xl bg-white border p-3 text-center cursor-pointer transition-all ${
            !selectedDate && rangeMode === "7_hari"
              ? "border-emerald-600 ring-2 ring-emerald-500/30"
              : "border-[#e2eadc] hover:border-emerald-400"
          }`}
        >
          <div className="text-xs font-semibold text-[#586e60]">7 Hari</div>
          <div className="text-xl font-extrabold text-emerald-800 tabular-nums mt-0.5">
            {counters.minggu_ini}
          </div>
        </button>
        <div className="rounded-2xl bg-sky-50 border border-sky-200 p-3 text-center">
          <div className="text-xs font-semibold text-sky-800">Dikirim</div>
          <div className="text-xl font-extrabold text-sky-900 tabular-nums mt-0.5">
            {counters.dikirim}
          </div>
        </div>
        <div className="rounded-2xl bg-white border border-[#e2eadc] p-3 text-center">
          <div className="text-xs font-semibold text-[#586e60]">Diambil</div>
          <div className="text-xl font-extrabold text-[#14261c] tabular-nums mt-0.5">
            {counters.diambil}
          </div>
        </div>
        <div className="rounded-2xl bg-rose-50 border border-rose-200 p-3 text-center">
          <div className="text-xs font-semibold text-rose-800">Lewat Tgl</div>
          <div className="text-xl font-extrabold text-rose-800 tabular-nums mt-0.5">
            {counters.terlambat}
          </div>
        </div>
      </div>

      {/* Main Split: Kalender + Agenda Detail */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Kalender Bulanan (5 cols) */}
        <div className="lg:col-span-5 rounded-2xl bg-white border border-[#e2eadc] p-4 shadow-2xs">
          <div className="flex items-center justify-between mb-4">
            <button
              type="button"
              onClick={() => {
                setMonth((m) => shiftMonth(m, -1));
                setSelectedDate(null);
              }}
              aria-label="Bulan sebelumnya"
              className="p-2 rounded-xl border border-[#dce6d6] hover:bg-slate-50 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <div className="text-center">
              <div className="text-sm sm:text-base font-extrabold text-[#14261c]">
                {BULAN_NAMA[(monthNum || 1) - 1]} {yearNum}
              </div>
              <button
                type="button"
                onClick={() => {
                  setMonth(today.slice(0, 7));
                  setSelectedDate(today);
                }}
                className="text-xs font-semibold text-emerald-700 hover:underline cursor-pointer"
              >
                Loncat ke Hari Ini
              </button>
            </div>
            <button
              type="button"
              onClick={() => {
                setMonth((m) => shiftMonth(m, 1));
                setSelectedDate(null);
              }}
              aria-label="Bulan berikutnya"
              className="p-2 rounded-xl border border-[#dce6d6] hover:bg-slate-50 cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center mb-1.5">
            {HARI_SINGKAT.map((h) => (
              <div key={h} className="text-xs font-bold text-[#667a6e] py-1">
                {h}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1">
            {calendarCells.map((cell, idx) => {
              if (!cell.dateISO) {
                return <div key={`empty-${idx}`} className="h-14 sm:h-16" />;
              }
              const info = dateSummary[cell.dateISO];
              const isToday = cell.dateISO === today;
              const isSelected = cell.dateISO === selectedDate;
              const hasEvents = Boolean(
                info && (info.dautCount > 0 || info.kirimCount > 0 || info.ambilCount > 0)
              );

              return (
                <button
                  key={cell.dateISO}
                  type="button"
                  onClick={() =>
                    setSelectedDate((prev) => (prev === cell.dateISO ? null : cell.dateISO))
                  }
                  className={`h-14 sm:h-16 rounded-xl border flex flex-col items-center justify-between p-1 transition-all cursor-pointer ${
                    isSelected
                      ? "bg-emerald-700 text-white border-emerald-700 shadow-xs"
                      : isToday
                        ? "bg-amber-50 border-amber-400 text-amber-950 font-bold"
                        : hasEvents
                          ? "bg-[#f4f9f1] border-emerald-300 text-[#14261c] hover:bg-emerald-50"
                          : "bg-white border-[#edf2e9] text-[#586e60] hover:bg-slate-50"
                  }`}
                >
                  <span className="text-xs font-bold tabular-nums leading-none mt-0.5">
                    {cell.dayNum}
                  </span>
                  {hasEvents && info ? (
                    <div className="flex items-center gap-0.5">
                      {info.dautCount > 0 && (
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            isSelected ? "bg-amber-300" : "bg-emerald-600"
                          }`}
                          title={`${info.dautCount} daut`}
                        />
                      )}
                      {info.kirimCount > 0 && (
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            isSelected ? "bg-sky-200" : "bg-sky-500"
                          }`}
                          title={`${info.kirimCount} kirim`}
                        />
                      )}
                      {info.ambilCount > 0 && (
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            isSelected ? "bg-white" : "bg-amber-500"
                          }`}
                          title={`${info.ambilCount} diambil`}
                        />
                      )}
                    </div>
                  ) : (
                    <span className="h-1.5" />
                  )}
                </button>
              );
            })}
          </div>

          <div className="mt-4 pt-3 border-t border-[#edf2e9] flex flex-wrap items-center justify-between gap-2 text-xs text-[#586e60]">
            <div className="flex items-center gap-3">
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-emerald-600" /> Daut
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-sky-500" /> Dikirim
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-amber-500" /> Diambil
              </span>
            </div>
            {selectedDate && (
              <button
                type="button"
                onClick={() => setSelectedDate(null)}
                className="inline-flex items-center gap-1 font-bold text-rose-700 hover:underline cursor-pointer"
              >
                <X className="w-3 h-3" />
                Reset Tgl
              </button>
            )}
          </div>
        </div>

        {/* Agenda Detail per Tanggal (7 cols) */}
        <div className="lg:col-span-7 space-y-4">
          {/* Quick Range Tabs (Default: Hari Ini & Besok) */}
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { k: "hari_ini_besok", l: `Hari Ini & Besok (${counters.hari_ini + counters.besok})` },
                { k: "hari_ini", l: `Hari Ini (${counters.hari_ini})` },
                { k: "besok", l: `Besok (${counters.besok})` },
                { k: "7_hari", l: `7 Hari (${counters.minggu_ini})` },
                { k: "semua", l: "Semua Jadwal" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.k}
                type="button"
                onClick={() => {
                  setSelectedDate(null);
                  setRangeMode(tab.k);
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                  !selectedDate && rangeMode === tab.k
                    ? "bg-emerald-700 text-white border-emerald-700"
                    : "bg-white text-[#3a5042] border-[#dce6d6] hover:bg-emerald-50"
                }`}
              >
                {tab.l}
              </button>
            ))}
          </div>

          {/* Filter Bar */}
          <div className="rounded-2xl bg-white border border-[#e2eadc] p-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { k: "semua", l: "Semua" },
                  { k: "dikirim", l: "Dikirim" },
                  { k: "diambil", l: "Diambil" },
                ] as const
              ).map((m) => (
                <button
                  key={m.k}
                  type="button"
                  onClick={() => setMetode(m.k)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
                    metode === m.k
                      ? "bg-emerald-700 text-white border-emerald-700"
                      : "bg-white text-[#465b4e] border-[#dce6d6] hover:bg-emerald-50"
                  }`}
                >
                  {m.l}
                </button>
              ))}
            </div>

            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as typeof status)}
              className="px-3 py-1.5 rounded-xl border border-[#dce6d6] bg-white text-xs font-semibold text-[#2d4235]"
            >
              <option value="aktif">Jadwal Aktif (Belum Selesai)</option>
              <option value="terjadwal">Belum Daut (Terjadwal)</option>
              <option value="sudah_daut">Sudah Daut (Siap Kirim/Ambil)</option>
              <option value="selesai">Sudah Selesai</option>
              <option value="semua">Semua Status</option>
            </select>
          </div>

          {selectedDate && (
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 flex items-center justify-between text-xs text-emerald-900">
              <span>
                Menampilkan jadwal daut / kirim pada{" "}
                <strong>{formatHariTanggalIndo(selectedDate)}</strong> ({displayedOrders.length}{" "}
                pesanan)
              </span>
              <button
                type="button"
                onClick={() => setSelectedDate(null)}
                className="font-bold text-emerald-800 hover:underline cursor-pointer"
              >
                Lihat Semua Tanggal
              </button>
            </div>
          )}

          {error && (
            <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-sm text-rose-800">
              {error}
            </div>
          )}

          {loading ? (
            <div className="space-y-3">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-32 rounded-2xl bg-white border border-[#e2eadc] animate-pulse" />
              ))}
            </div>
          ) : groupedByDate.length === 0 ? (
            <div className="rounded-2xl bg-white border border-dashed border-[#cddbc5] p-10 text-center">
              <CalendarClock className="w-10 h-10 text-emerald-600/50 mx-auto mb-2" />
              <div className="font-bold text-[#14261c]">Tidak ada jadwal daut / kirim</div>
              <p className="text-xs text-[#586e60] mt-1">
                {selectedDate
                  ? "Tidak ada jadwal tercatat pada tanggal ini."
                  : rangeMode === "hari_ini_besok"
                    ? "Tidak ada jadwal daut atau kirim untuk hari ini dan besok. Pilih 'Semua Jadwal' atau klik tanggal di kalender untuk melihat tanggal lainnya."
                    : rangeMode === "hari_ini"
                      ? "Tidak ada jadwal daut atau kirim untuk hari ini."
                      : rangeMode === "besok"
                        ? "Tidak ada jadwal daut atau kirim untuk besok."
                        : "Semua jadwal aktif sudah selesai atau belum ada pesanan masuk."}
              </p>
            </div>
          ) : (
            <div className="space-y-5">
              {groupedByDate.map(([dateKey, items]) => {
                const isToday = dateKey === today;
                const isTomorrow = dateKey === tomorrow;
                const isPast = dateKey < today;
                const totalPatokHari = items.reduce((s, o) => s + o.jumlah_patok, 0);

                return (
                  <div key={dateKey} className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2 px-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="text-sm font-extrabold text-[#14261c]">
                          {formatHariTanggalIndo(dateKey)}
                        </h3>
                        {isToday && (
                          <span className="px-2 py-0.5 rounded-full bg-amber-500 text-white text-xs font-extrabold">
                            HARI INI
                          </span>
                        )}
                        {isTomorrow && (
                          <span className="px-2 py-0.5 rounded-full bg-emerald-600 text-white text-xs font-extrabold">
                            BESOK
                          </span>
                        )}
                        {isPast && (
                          <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 text-xs font-extrabold">
                            LEWAT TANGGAL
                          </span>
                        )}
                      </div>
                      <span className="text-xs font-semibold text-[#586e60] tabular-nums">
                        {items.length} pesanan • {formatPatok(totalPatokHari)}
                      </span>
                    </div>

                    <div className="space-y-2.5">
                      {items.map((o) => (
                        <div
                          key={o.id}
                          className={`rounded-2xl bg-white border p-4 shadow-2xs ${
                            isToday ? "border-amber-300" : "border-[#dfe9d8]"
                          }`}
                        >
                          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                            <div className="space-y-1.5 min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-base font-extrabold text-[#14261c]">
                                  {o.nama_pembeli}
                                </span>
                                <span className="px-2 py-0.5 rounded-lg bg-emerald-100 text-emerald-900 text-xs font-extrabold tabular-nums">
                                  {formatJumlahPesanan(
                                    o.satuan_pilihan,
                                    o.jumlah_patok,
                                    o.jumlah_bijian
                                  )}
                                </span>
                                <span
                                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-xs font-bold ${
                                    o.metode_pengambilan === "dikirim"
                                      ? "bg-sky-100 text-sky-900"
                                      : "bg-slate-100 text-slate-700"
                                  }`}
                                >
                                  {o.metode_pengambilan === "dikirim" ? (
                                    <Truck className="w-3 h-3" />
                                  ) : (
                                    <Store className="w-3 h-3" />
                                  )}
                                  {o.metode_pengambilan === "dikirim"
                                    ? "Dikirim ke Lokasi"
                                    : "Diambil Pembeli"}
                                </span>
                              </div>

                              <div className="text-xs text-[#3a5042]">
                                Benih <strong>{o.varietas}</strong> (Tebar{" "}
                                {formatTanggalIndo(o.tanggal_tebar, true)})
                                {o.umur_saat_daut !== undefined && (
                                  <span className="text-emerald-800 font-semibold">
                                    {" "}
                                    • Umur saat daut: {o.umur_saat_daut} hr
                                  </span>
                                )}
                              </div>

                              {/* Detail Tanggal Daut & Kirim */}
                              <div className="flex flex-wrap gap-2 text-xs pt-0.5">
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#f4f8f1] border border-[#dce7d5] text-[#284031]">
                                  <Scissors className="w-3.5 h-3.5 text-emerald-700" />
                                  Daut: <strong>{formatTanggalIndo(o.tanggal_daut, true)}</strong>
                                </span>
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-50 border border-sky-200 text-sky-900">
                                  {o.metode_pengambilan === "dikirim" ? (
                                    <Truck className="w-3.5 h-3.5" />
                                  ) : (
                                    <Store className="w-3.5 h-3.5" />
                                  )}
                                  {o.metode_pengambilan === "dikirim" ? "Kirim" : "Ambil"}:{" "}
                                  <strong>{formatTanggalIndo(o.tanggal_kirim, true)}</strong>
                                </span>
                              </div>

                              {(o.alamat || o.no_hp || o.catatan) && (
                                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#5c7163] pt-0.5">
                                  {o.alamat && (
                                    <span className="inline-flex items-center gap-1">
                                      <MapPin className="w-3.5 h-3.5 text-emerald-700" />
                                      {o.alamat}
                                    </span>
                                  )}
                                  {o.no_hp && (
                                    <span className="inline-flex items-center gap-1">
                                      <Phone className="w-3.5 h-3.5 text-emerald-700" />
                                      {o.no_hp}
                                    </span>
                                  )}
                                  {o.catatan && <span className="italic">&ldquo;{o.catatan}&rdquo;</span>}
                                </div>
                              )}
                            </div>

                            {/* Status & Action Buttons */}
                            <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0 border-t sm:border-t-0 pt-2.5 sm:pt-0 border-[#edf2e9]">
                              <div className="text-xs font-bold tabular-nums">
                                {o.sisa_bayar > 0 ? (
                                  <span className="px-2 py-0.5 rounded-md bg-amber-100 text-amber-900">
                                    Sisa {formatRupiah(o.sisa_bayar)}
                                  </span>
                                ) : (
                                  <span className="px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800">
                                    Lunas
                                  </span>
                                )}
                              </div>

                              <div className="flex flex-wrap items-center gap-1.5">
                                {o.sisa_bayar > 0 && (
                                  <button
                                    type="button"
                                    onClick={() => setBayarOrder(o)}
                                    className="px-2.5 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                                  >
                                    <Wallet className="w-3.5 h-3.5" />
                                    Lunasi
                                  </button>
                                )}
                                {o.status_pesanan === "terjadwal" && (
                                  <button
                                    type="button"
                                    disabled={updatingId === o.id}
                                    onClick={() => handleUpdateStatus(o, "sudah_daut")}
                                    className="px-2.5 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 text-emerald-900 text-xs font-bold cursor-pointer disabled:opacity-60"
                                  >
                                    Tandai Sudah Daut
                                  </button>
                                )}
                                {o.status_pesanan !== "selesai" && (
                                  <button
                                    type="button"
                                    disabled={updatingId === o.id}
                                    onClick={() => handleUpdateStatus(o, "selesai")}
                                    className="px-2.5 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-60"
                                  >
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                    {o.metode_pengambilan === "dikirim"
                                      ? "Terkirim"
                                      : "Sudah Diambil"}
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <BayarModal
        open={bayarOrder !== null}
        onClose={() => setBayarOrder(null)}
        onSuccess={loadJadwal}
        pesanan={bayarOrder}
      />
    </div>
  );
}

