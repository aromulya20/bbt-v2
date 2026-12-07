"use client";

import React, { useEffect, useState } from "react";
import { Calculator, Calendar, Sprout } from "lucide-react";
import { Modal } from "./Modal";
import {
  addDaysISO,
  diffDays,
  formatPatok,
  formatTanggalIndo,
  getTodayISO,
  VARIETAS_SUGGESTIONS,
} from "@/lib/format";
import type { KelompokTebar } from "@/lib/types";

interface TebarFormModalProps {
  open: boolean;
  onClose: () => void;
  onSuccess: () => void;
  initialData?: KelompokTebar | null;
}

export function TebarFormModal({
  open,
  onClose,
  onSuccess,
  initialData,
}: TebarFormModalProps) {
  const today = getTodayISO();
  const [tanggalTebar, setTanggalTebar] = useState(today);
  const [varietas, setVarietas] = useState("");
  const [bobotKg, setBobotKg] = useState("100");
  const [kgPerPatok, setKgPerPatok] = useState("10");
  const [bijiPerPatok, setBijiPerPatok] = useState("100");
  const [lokasiLahan, setLokasiLahan] = useState("");
  const [catatan, setCatatan] = useState("");
  const [status, setStatus] = useState<"aktif" | "habis" | "selesai">("aktif");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (initialData) {
      setTanggalTebar(initialData.tanggal_tebar);
      setVarietas(initialData.varietas);
      setBobotKg(String(initialData.bobot_kg));
      setKgPerPatok(String(initialData.kg_per_patok));
      setBijiPerPatok(initialData.biji_per_patok ? String(initialData.biji_per_patok) : "");
      setLokasiLahan(initialData.lokasi_lahan || "");
      setCatatan(initialData.catatan || "");
      setStatus(initialData.status);
    } else {
      setTanggalTebar(today);
      setVarietas("");
      setBobotKg("100");
      setKgPerPatok("10");
      setBijiPerPatok("100");
      setLokasiLahan("");
      setCatatan("");
      setStatus("aktif");
    }
  }, [open, initialData, today]);

  const bobotNum = Number(bobotKg) || 0;
  const kgPatokNum = Number(kgPerPatok) || 0;
  const estimasiPatok = bobotNum > 0 && kgPatokNum > 0 ? bobotNum / kgPatokNum : 0;
  const umurHari = tanggalTebar ? Math.max(0, diffDays(tanggalTebar, today)) : 0;
  const tglSiapAwal = tanggalTebar ? addDaysISO(tanggalTebar, 15) : "";
  const tglSiapAkhir = tanggalTebar ? addDaysISO(tanggalTebar, 20) : "";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const payload = {
        tanggal_tebar: tanggalTebar,
        varietas: varietas.trim(),
        bobot_kg: Number(bobotKg),
        kg_per_patok: Number(kgPerPatok),
        biji_per_patok: bijiPerPatok.trim() ? Number(bijiPerPatok) : null,
        lokasi_lahan: lokasiLahan.trim() || null,
        catatan: catatan.trim() || null,
        ...(initialData ? { status } : {}),
      };

      const url = initialData ? `/api/tebar/${initialData.id}` : "/api/tebar";
      const method = initialData ? "PUT" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Gagal menyimpan data tebar benih.");
        return;
      }
      onSuccess();
      onClose();
    } catch {
      setError("Terjadi kesalahan jaringan saat menyimpan.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={initialData ? "Edit Kelompok Tebar Benih" : "Catat Tebar Benih Baru"}
      subtitle="Hitung otomatis umur bibit (HSS) dan perkiraan stok patok dari bobot benih."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-sm">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-[#2d4235] mb-1.5">
              Tanggal Tebar *
            </label>
            <input
              type="date"
              required
              value={tanggalTebar}
              onChange={(e) => setTanggalTebar(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#d6e1cf] bg-white text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-600"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#2d4235] mb-1.5">
              Varietas Benih Padi *
            </label>
            <input
              type="text"
              required
              placeholder="Contoh: IR 64, Inpari 32, Ciherang"
              value={varietas}
              onChange={(e) => setVarietas(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#d6e1cf] bg-white text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-600"
            />
          </div>
        </div>

        {/* Pilihan Cepat Varietas */}
        <div>
          <div className="text-xs font-medium text-[#5c7163] mb-1.5">Pilih cepat varietas:</div>
          <div className="flex flex-wrap gap-1.5">
            {VARIETAS_SUGGESTIONS.map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => setVarietas(v)}
                className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                  varietas === v
                    ? "bg-emerald-700 text-white border-emerald-700"
                    : "bg-[#f6f9f4] text-[#324a3b] border-[#dce6d6] hover:bg-emerald-50"
                }`}
              >
                {v}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold text-[#2d4235] mb-1.5">
              Bobot Benih (kg) *
            </label>
            <input
              type="number"
              inputMode="decimal"
              step="any"
              min="0.1"
              required
              value={bobotKg}
              onChange={(e) => setBobotKg(e.target.value)}
              placeholder="100"
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#d6e1cf] bg-white text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-600"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#2d4235] mb-1.5">
              Kebutuhan / 1 Patok (kg) *
            </label>
            <input
              type="number"
              inputMode="decimal"
              step="any"
              min="0.1"
              required
              value={kgPerPatok}
              onChange={(e) => setKgPerPatok(e.target.value)}
              placeholder="10"
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#d6e1cf] bg-white text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-600"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#2d4235] mb-1.5">
              Konversi Bijian / Patok
              <span className="font-normal text-[#6b7f72]"> (opsional)</span>
            </label>
            <input
              type="number"
              min="1"
              step="1"
              value={bijiPerPatok}
              onChange={(e) => setBijiPerPatok(e.target.value)}
              placeholder="Contoh: 100"
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#d6e1cf] bg-white text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-600"
            />
          </div>
        </div>

        {/* Live Calculation Preview */}
        <div className="rounded-2xl bg-emerald-50/90 border border-emerald-200 p-4">
          <div className="flex items-center gap-2 text-xs font-bold text-emerald-900 uppercase tracking-wide mb-2.5">
            <Calculator className="w-4 h-4 text-emerald-700" />
            Perkiraan Stok & Umur Bibit Otomatis
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="bg-white rounded-xl p-3 border border-emerald-200/70">
              <div className="text-xs text-[#586e60]">Estimasi Total Stok</div>
              <div className="text-lg font-extrabold text-emerald-800 tabular-nums mt-0.5">
                {estimasiPatok > 0 ? formatPatok(estimasiPatok) : "-"}
              </div>
              <div className="text-xs text-[#667a6e] mt-0.5 tabular-nums">
                {bobotNum} kg ÷ {kgPatokNum} kg/patok
              </div>
            </div>
            <div className="bg-white rounded-xl p-3 border border-emerald-200/70">
              <div className="text-xs text-[#586e60]">Umur Bibit Saat Ini</div>
              <div className="text-lg font-extrabold text-[#14261c] tabular-nums mt-0.5 flex items-center gap-1.5">
                <Sprout className="w-4 h-4 text-emerald-600" />
                {umurHari} hari
              </div>
              <div className="text-xs text-[#667a6e] mt-0.5">Hari Setelah Semai (HSS)</div>
            </div>
            <div className="bg-white rounded-xl p-3 border border-emerald-200/70">
              <div className="text-xs text-[#586e60]">Perkiraan Siap Daut</div>
              <div className="text-xs font-bold text-amber-800 mt-1 flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5 shrink-0" />
                <span>{tglSiapAwal ? formatTanggalIndo(tglSiapAwal, true) : "-"}</span>
              </div>
              <div className="text-xs text-[#667a6e] mt-0.5">
                s/d {tglSiapAkhir ? formatTanggalIndo(tglSiapAkhir, true) : "-"} (15–20 hr)
              </div>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-[#2d4235] mb-1.5">
              Lokasi / Petak Semai (opsional)
            </label>
            <input
              type="text"
              value={lokasiLahan}
              onChange={(e) => setLokasiLahan(e.target.value)}
              placeholder="Contoh: Petak Timur 1"
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#d6e1cf] bg-white text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-600"
            />
          </div>

          {initialData && (
            <div>
              <label className="block text-xs font-semibold text-[#2d4235] mb-1.5">
                Status Kelompok Tebar
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as "aktif" | "habis" | "selesai")}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#d6e1cf] bg-white text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-600"
              >
                <option value="aktif">Aktif (Tersedia)</option>
                <option value="habis">Stok Habis</option>
                <option value="selesai">Selesai / Ditutup</option>
              </select>
            </div>
          )}
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#2d4235] mb-1.5">
            Catatan Tambahan (opsional)
          </label>
          <textarea
            rows={2}
            value={catatan}
            onChange={(e) => setCatatan(e.target.value)}
            placeholder="Kondisi benih, perlakuan rendaman, pupuk semai, dll."
            className="w-full px-3.5 py-2.5 rounded-xl border border-[#d6e1cf] bg-white text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-600"
          />
        </div>

        <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-[#e8efe3]">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl border border-[#d6e1cf] text-sm font-semibold text-[#3a5042] hover:bg-slate-50 cursor-pointer"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold shadow-xs disabled:opacity-60 cursor-pointer"
          >
            {saving
              ? "Menyimpan..."
              : initialData
                ? "Simpan Perubahan"
                : "Simpan Catatan Tebar"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

