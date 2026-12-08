"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Truck, Store, Wallet, AlertCircle } from "lucide-react";
import { Modal } from "./Modal";
import {
  addDaysISO,
  diffDays,
  formatPatok,
  formatRupiah,
  formatTanggalIndo,
  getTodayISO,
  patokFromSatuan,
  SATUAN_OPTIONS,
} from "@/lib/format";
import type { KelompokTebar, MetodePengambilan, Pesanan, SatuanPilihan } from "@/lib/types";

interface PesananFormModalProps {
  open: boolean;
  onClose: () => void;
  onSuccess: () => void;
  batches: KelompokTebar[];
  defaultBatchId?: number | null;
  initialData?: Pesanan | null;
}

export function PesananFormModal({
  open,
  onClose,
  onSuccess,
  batches,
  defaultBatchId,
  initialData,
}: PesananFormModalProps) {
  const today = getTodayISO();

  const [batchId, setBatchId] = useState<string>("");
  const [namaPembeli, setNamaPembeli] = useState("");
  const [noHp, setNoHp] = useState("");
  const [alamat, setAlamat] = useState("");
  const [satuanPilihan, setSatuanPilihan] = useState<SatuanPilihan>("1_patok");
  const [customPatok, setCustomPatok] = useState("2");
  const [jumlahBijian, setJumlahBijian] = useState("25");
  const [patokSetaraBijian, setPatokSetaraBijian] = useState("");
  const [hargaTotal, setHargaTotal] = useState("");
  const [dpAwal, setDpAwal] = useState("");
  const [bayarLunas, setBayarLunas] = useState(false);
  const [metodeBayar, setMetodeBayar] = useState<"tunai" | "transfer">("tunai");
  const [tanggalDaut, setTanggalDaut] = useState(addDaysISO(today, 3));
  const [tanggalKirim, setTanggalKirim] = useState(addDaysISO(today, 3));
  const [kirimTersendiri, setKirimTersendiri] = useState(false);
  const [metodePengambilan, setMetodePengambilan] = useState<MetodePengambilan>("diambil");
  const [catatan, setCatatan] = useState("");
  const [dautManuallyEdited, setDautManuallyEdited] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const prevOpenRef = useRef(false);

  const availableBatches = useMemo(() => {
    return batches.filter((b) => {
      if (initialData && b.id === initialData.kelompok_tebar_id) return true;
      return b.status !== "selesai";
    });
  }, [batches, initialData]);

  useEffect(() => {
    const justOpened = open && !prevOpenRef.current;
    prevOpenRef.current = open;
    if (!justOpened) return;

    setError(null);
    setDautManuallyEdited(false);
    const nowISO = getTodayISO();

    if (initialData) {
      setBatchId(String(initialData.kelompok_tebar_id));
      setNamaPembeli(initialData.nama_pembeli);
      setNoHp(initialData.no_hp || "");
      setAlamat(initialData.alamat || "");
      setSatuanPilihan(initialData.satuan_pilihan);
      setCustomPatok(
        initialData.satuan_pilihan === "custom_patok" ? String(initialData.jumlah_patok) : "2"
      );
      setJumlahBijian(initialData.jumlah_bijian ? String(initialData.jumlah_bijian) : "25");
      setPatokSetaraBijian(
        initialData.satuan_pilihan === "bijian" ? String(initialData.jumlah_patok) : ""
      );
      setHargaTotal(String(initialData.harga_total));
      setDpAwal(String(initialData.dp_awal));
      setBayarLunas(initialData.status_bayar === "lunas");
      setTanggalDaut(initialData.tanggal_daut);
      setTanggalKirim(initialData.tanggal_kirim);
      setKirimTersendiri(initialData.tanggal_kirim !== initialData.tanggal_daut);
      setMetodePengambilan(initialData.metode_pengambilan);
      setCatatan(initialData.catatan || "");
    } else {
      const preferred =
        (defaultBatchId && availableBatches.find((b) => b.id === defaultBatchId)) ||
        availableBatches.find((b) => b.sisa_patok > 0.0005) ||
        availableBatches[0];
      setBatchId(preferred ? String(preferred.id) : "");
      setNamaPembeli("");
      setNoHp("");
      setAlamat("");
      setSatuanPilihan("1_patok");
      setCustomPatok("2");
      setJumlahBijian("25");
      setPatokSetaraBijian("");
      setHargaTotal("");
      setDpAwal("");
      setBayarLunas(false);
      setMetodeBayar("tunai");

      const suggestedDaut =
        preferred && preferred.umur_hari < 20
          ? addDaysISO(preferred.tanggal_tebar, 20)
          : addDaysISO(nowISO, 1);
      setTanggalDaut(suggestedDaut);
      setTanggalKirim(suggestedDaut);
      setKirimTersendiri(false);
      setMetodePengambilan("diambil");
      setCatatan("");
    }
  }, [open, initialData, defaultBatchId, availableBatches]);

  const selectedBatch = useMemo(
    () => batches.find((b) => b.id === Number(batchId)) || null,
    [batches, batchId]
  );

  // Sisa stok yang bisa digunakan (saat edit, tambahkan kembali porsi pesanan ini sendiri)
  const effectiveAvailablePatok = useMemo(() => {
    if (!selectedBatch) return 0;
    if (
      initialData &&
      initialData.kelompok_tebar_id === selectedBatch.id &&
      initialData.status_pesanan !== "dibatalkan"
    ) {
      return selectedBatch.sisa_patok + initialData.jumlah_patok;
    }
    return selectedBatch.sisa_patok;
  }, [selectedBatch, initialData]);

  const estimatedPatokOrder = useMemo(() => {
    const bijianNum = Number(jumlahBijian) || 0;
    const overrideNum =
      satuanPilihan === "bijian" && patokSetaraBijian.trim() !== ""
        ? Number(patokSetaraBijian)
        : null;
    return patokFromSatuan(
      satuanPilihan,
      Number(customPatok) || 0,
      bijianNum,
      selectedBatch?.biji_per_patok ?? null,
      overrideNum
    );
  }, [satuanPilihan, customPatok, jumlahBijian, patokSetaraBijian, selectedBatch]);

  const overStock =
    selectedBatch !== null &&
    estimatedPatokOrder > 0 &&
    estimatedPatokOrder > effectiveAvailablePatok + 0.002;

  const hargaNum = Math.max(0, Number(hargaTotal) || 0);
  const dpNum = bayarLunas ? hargaNum : Math.max(0, Number(dpAwal) || 0);
  const dpMelebihiHarga = !initialData && !bayarLunas && dpNum > hargaNum;
  const sisaTagihan = Math.max(0, hargaNum - dpNum);
  const umurSaatDaut =
    selectedBatch && tanggalDaut ? Math.max(0, diffDays(selectedBatch.tanggal_tebar, tanggalDaut)) : null;

  const handleBatchChange = (nextId: string) => {
    setBatchId(nextId);
    if (!initialData && !dautManuallyEdited) {
      const nextBatch = batches.find((b) => b.id === Number(nextId));
      if (nextBatch) {
        const suggested =
          nextBatch.umur_hari < 20
            ? addDaysISO(nextBatch.tanggal_tebar, 20)
            : addDaysISO(today, 1);
        setTanggalDaut(suggested);
        if (!kirimTersendiri) {
          setTanggalKirim(suggested);
        }
      }
    }
  };

  const handleTanggalDautChange = (val: string) => {
    setDautManuallyEdited(true);
    setTanggalDaut(val);
    if (!kirimTersendiri) {
      setTanggalKirim(val);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!batchId) {
      setError("Pilih kelompok tebar benih terlebih dahulu.");
      return;
    }
    if (overStock) {
      setError(
        `Stok ${selectedBatch?.varietas} tersisa ${formatPatok(effectiveAvailablePatok)}, tidak cukup untuk ${formatPatok(estimatedPatokOrder)}.`
      );
      return;
    }
    if (dpMelebihiHarga) {
      setError("Nominal DP tidak boleh melebihi total harga pesanan.");
      return;
    }

    setSaving(true);
    try {
      const payload: Record<string, unknown> = {
        kelompok_tebar_id: Number(batchId),
        nama_pembeli: namaPembeli.trim(),
        no_hp: noHp.trim() || null,
        alamat: alamat.trim() || null,
        satuan_pilihan: satuanPilihan,
        custom_patok: satuanPilihan === "custom_patok" ? Number(customPatok) : undefined,
        jumlah_bijian: satuanPilihan === "bijian" ? Number(jumlahBijian) : null,
        patok_setara_bijian:
          satuanPilihan === "bijian" && patokSetaraBijian.trim() !== ""
            ? Number(patokSetaraBijian)
            : null,
        harga_total: hargaNum,
        tanggal_daut: tanggalDaut,
        tanggal_kirim: kirimTersendiri ? tanggalKirim : tanggalDaut,
        metode_pengambilan: metodePengambilan,
        catatan: catatan.trim() || null,
      };

      if (!initialData) {
        payload.dp_awal = dpNum;
        payload.bayar_lunas = bayarLunas;
        payload.metode_bayar = metodeBayar;
      }

      const url = initialData ? `/api/pesanan/${initialData.id}` : "/api/pesanan";
      const method = initialData ? "PUT" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Gagal menyimpan pesanan.");
        return;
      }
      onSuccess();
      onClose();
    } catch {
      setError("Terjadi kesalahan jaringan saat menyimpan pesanan.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={initialData ? "Edit Pesanan Pembelian" : "Catat Pesanan Pembelian Baru"}
      subtitle="Stok kelompok tebar akan terpotong otomatis sesuai luas lahan / jumlah pesanan."
      size="xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-sm flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {/* Pilih Kelompok Tebar */}
        <div>
          <label className="block text-xs font-semibold text-[#2d4235] mb-1.5">
            Ambil dari Kelompok Tebar Benih *
          </label>
          <select
            required
            value={batchId}
            onChange={(e) => handleBatchChange(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl border border-[#d6e1cf] bg-white text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-600"
          >
            <option value="">-- Pilih Kelompok Tebar --</option>
            {availableBatches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.varietas} — Tebar {formatTanggalIndo(b.tanggal_tebar, true)} (Umur {b.umur_hari}{" "}
                hr) • Sisa {formatPatok(b.sisa_patok)} dari {formatPatok(b.estimasi_patok)}
              </option>
            ))}
          </select>
          {selectedBatch && (
            <div className="mt-2 px-3 py-2 rounded-xl bg-[#f5f9f2] border border-[#dce7d5] flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-[#3a5042]">
                <strong>{selectedBatch.varietas}</strong> ({selectedBatch.bobot_kg} kg •{" "}
                {selectedBatch.kg_per_patok} kg/patok)
              </span>
              <span
                className={`font-bold tabular-nums ${
                  overStock ? "text-rose-700" : "text-emerald-700"
                }`}
              >
                Sisa tersedia: {formatPatok(effectiveAvailablePatok)}
              </span>
            </div>
          )}
        </div>

        {/* Data Pembeli */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          <div className="sm:col-span-1">
            <label className="block text-xs font-semibold text-[#2d4235] mb-1.5">
              Nama Pembeli *
            </label>
            <input
              type="text"
              required
              placeholder="Contoh: Pak Slamet"
              value={namaPembeli}
              onChange={(e) => setNamaPembeli(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#d6e1cf] bg-white text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-600"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#2d4235] mb-1.5">
              No. HP / WA (opsional)
            </label>
            <input
              type="text"
              placeholder="0812-xxxx-xxxx"
              value={noHp}
              onChange={(e) => setNoHp(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#d6e1cf] bg-white text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-600"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#2d4235] mb-1.5">
              Alamat / Blok Sawah (opsional)
            </label>
            <input
              type="text"
              placeholder="Desa / Dusun / Lokasi"
              value={alamat}
              onChange={(e) => setAlamat(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#d6e1cf] bg-white text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-600"
            />
          </div>
        </div>

        {/* Luas Lahan / Satuan */}
        <div className="rounded-2xl bg-[#fafcf8] border border-[#dfe9d8] p-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-[#2d4235] mb-1.5">
                Luas Lahan / Satuan Pembelian *
              </label>
              <select
                value={satuanPilihan}
                onChange={(e) => setSatuanPilihan(e.target.value as SatuanPilihan)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#d6e1cf] bg-white text-sm font-medium focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-600"
              >
                {SATUAN_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            {satuanPilihan === "custom_patok" && (
              <div>
                <label className="block text-xs font-semibold text-[#2d4235] mb-1.5">
                  Jumlah Patok (Angka) *
                </label>
                <input
                  type="number"
                  inputMode="decimal"
                  step="any"
                  min="0.01"
                  required
                  value={customPatok}
                  onChange={(e) => setCustomPatok(e.target.value)}
                  placeholder="Contoh: 2 atau 1.5"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#d6e1cf] bg-white text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-600"
                />
              </div>
            )}

            {satuanPilihan === "bijian" && (
              <div>
                <label className="block text-xs font-semibold text-[#2d4235] mb-1.5">
                  Jumlah Bijian (Angka) *
                </label>
                <input
                  type="number"
                  step="1"
                  min="1"
                  required
                  value={jumlahBijian}
                  onChange={(e) => setJumlahBijian(e.target.value)}
                  placeholder="Contoh: 25"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#d6e1cf] bg-white text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-600"
                />
              </div>
            )}

            {satuanPilihan !== "custom_patok" && satuanPilihan !== "bijian" && (
              <div className="flex flex-col justify-end">
                <div className="px-3.5 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900">
                  Potong stok otomatis:{" "}
                  <strong className="tabular-nums">{formatPatok(estimatedPatokOrder)}</strong>
                </div>
              </div>
            )}
          </div>

          {satuanPilihan === "bijian" && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-1">
              <div>
                <label className="block text-xs font-semibold text-[#2d4235] mb-1">
                  Potong Stok Setara Patok{" "}
                  <span className="font-normal text-[#6b7f72]">(opsional)</span>
                </label>
                <input
                  type="number"
                  inputMode="decimal"
                  step="any"
                  min="0"
                  value={patokSetaraBijian}
                  onChange={(e) => setPatokSetaraBijian(e.target.value)}
                  placeholder={
                    selectedBatch?.biji_per_patok
                      ? `Otomatis: ${(Number(jumlahBijian || 0) / selectedBatch.biji_per_patok).toFixed(2)} patok`
                      : "Kosongkan = tidak potong patok"
                  }
                  className="w-full px-3.5 py-2 rounded-xl border border-[#d6e1cf] bg-white text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-600"
                />
              </div>
              <div className="flex items-end">
                <p className="text-xs text-[#5c7163] leading-relaxed">
                  {selectedBatch?.biji_per_patok
                    ? `Kelompok tebar ini punya konversi 1 patok = ${selectedBatch.biji_per_patok} bijian. Estimasi potong stok: ${formatPatok(estimatedPatokOrder)}.`
                    : "Isi angka jika ingin memotong estimasi stok patok, atau kosongkan agar tercatat khusus sebagai penjualan bijian."}
                </p>
              </div>
            </div>
          )}

          {overStock && (
            <div className="text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 px-3 py-2 rounded-xl">
              Jumlah pesanan ({formatPatok(estimatedPatokOrder)}) melebihi sisa stok tersedia (
              {formatPatok(effectiveAvailablePatok)})!
            </div>
          )}
        </div>

        {/* Harga & DP */}
        <div className="rounded-2xl bg-[#fafcf8] border border-[#dfe9d8] p-4 space-y-3">
          <div className="flex items-center gap-2 text-xs font-bold text-[#1f3a2b]">
            <Wallet className="w-4 h-4 text-emerald-700" />
            Harga & Pembayaran (DP / Lunas)
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-[#2d4235] mb-1.5">
                Total Harga (Rp) *
              </label>
              <input
                type="number"
                inputMode="numeric"
                min="0"
                step="1"
                required
                placeholder="Contoh: 350000"
                value={hargaTotal}
                onChange={(e) => setHargaTotal(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#d6e1cf] bg-white text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-600"
              />
            </div>

            {!initialData ? (
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-semibold text-[#2d4235]">
                    Nominal DP / Bayar Awal (Rp)
                  </label>
                  <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={bayarLunas}
                      onChange={(e) => {
                        setBayarLunas(e.target.checked);
                        if (e.target.checked) setDpAwal(hargaTotal);
                      }}
                      className="rounded accent-emerald-700"
                    />
                    Langsung Lunas
                  </label>
                </div>
                <input
                  type="number"
                  inputMode="numeric"
                  min="0"
                  step="1"
                  disabled={bayarLunas}
                  placeholder="0 jika belum bayar / isi nominal DP"
                  value={bayarLunas ? hargaTotal : dpAwal}
                  onChange={(e) => setDpAwal(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#d6e1cf] bg-white text-sm tabular-nums disabled:bg-emerald-50 disabled:text-emerald-900 focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-600"
                />
              </div>
            ) : (
              <div className="flex flex-col justify-end">
                <div className="px-3.5 py-2.5 rounded-xl bg-white border border-[#dce7d5] text-xs">
                  Sudah dibayar:{" "}
                  <strong className="text-emerald-700 tabular-nums">
                    {formatRupiah(initialData.total_dibayar)}
                  </strong>
                  <div className="text-xs text-[#667a6e] mt-0.5">
                    Untuk tambah pembayaran/pelunasan gunakan tombol &quot;Bayar / Lunasi&quot;.
                  </div>
                </div>
              </div>
            )}
          </div>

          {dpMelebihiHarga && (
            <div className="text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 px-3 py-2 rounded-xl">
              Nominal DP ({formatRupiah(dpNum)}) tidak boleh melebihi total harga ({formatRupiah(hargaNum)}).
            </div>
          )}

          {!initialData && (
            <div className="flex flex-wrap items-center justify-between gap-3 pt-1 text-xs">
              <div className="flex items-center gap-2">
                <span className="text-[#586e60] font-medium">Metode bayar:</span>
                <button
                  type="button"
                  onClick={() => setMetodeBayar("tunai")}
                  className={`px-2.5 py-1 rounded-lg font-semibold border cursor-pointer ${
                    metodeBayar === "tunai"
                      ? "bg-emerald-700 text-white border-emerald-700"
                      : "bg-white text-[#3a5042] border-[#d6e1cf]"
                  }`}
                >
                  Tunai
                </button>
                <button
                  type="button"
                  onClick={() => setMetodeBayar("transfer")}
                  className={`px-2.5 py-1 rounded-lg font-semibold border cursor-pointer ${
                    metodeBayar === "transfer"
                      ? "bg-emerald-700 text-white border-emerald-700"
                      : "bg-white text-[#3a5042] border-[#d6e1cf]"
                  }`}
                >
                  Transfer
                </button>
              </div>
              <div className="tabular-nums">
                Sisa tagihan:{" "}
                <strong
                  className={sisaTagihan > 0 ? "text-amber-700" : "text-emerald-700"}
                >
                  {formatRupiah(sisaTagihan)}
                </strong>
              </div>
            </div>
          )}
        </div>

        {/* Jadwal Daut & Metode Kirim / Ambil */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-[#2d4235] mb-1.5">
              Tanggal Daut (Cabut Bibit) *
            </label>
            <input
              type="date"
              required
              value={tanggalDaut}
              onChange={(e) => handleTanggalDautChange(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#d6e1cf] bg-white text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-600"
            />
            {umurSaatDaut !== null && (
              <div className="text-xs text-emerald-700 font-medium mt-1">
                Umur bibit saat tanggal daut: <strong>{umurSaatDaut} hari (HSS)</strong>
              </div>
            )}
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-semibold text-[#2d4235]">
                Tanggal Kirim / Ambil
              </label>
              <label className="inline-flex items-center gap-1.5 text-xs font-medium text-[#586e60] cursor-pointer">
                <input
                  type="checkbox"
                  checked={kirimTersendiri}
                  onChange={(e) => {
                    setKirimTersendiri(e.target.checked);
                    if (!e.target.checked) setTanggalKirim(tanggalDaut);
                  }}
                  className="rounded accent-emerald-700"
                />
                Beda hari dgn daut
              </label>
            </div>
            <input
              type="date"
              disabled={!kirimTersendiri}
              value={kirimTersendiri ? tanggalKirim : tanggalDaut}
              onChange={(e) => setTanggalKirim(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#d6e1cf] bg-white text-sm disabled:bg-slate-50 disabled:text-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-600"
            />
          </div>
        </div>

        {/* Keterangan Dikirim atau Diambil */}
        <div>
          <label className="block text-xs font-semibold text-[#2d4235] mb-1.5">
            Keterangan Pengambilan *
          </label>
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setMetodePengambilan("dikirim")}
              className={`flex items-center justify-center gap-2 py-3 px-4 rounded-xl border-2 text-sm font-bold transition-all cursor-pointer ${
                metodePengambilan === "dikirim"
                  ? "border-sky-600 bg-sky-50 text-sky-900 shadow-xs"
                  : "border-[#dce7d5] bg-white text-[#4f6356] hover:bg-slate-50"
              }`}
            >
              <Truck className="w-4 h-4" />
              Dikirim ke Pembeli
            </button>
            <button
              type="button"
              onClick={() => setMetodePengambilan("diambil")}
              className={`flex items-center justify-center gap-2 py-3 px-4 rounded-xl border-2 text-sm font-bold transition-all cursor-pointer ${
                metodePengambilan === "diambil"
                  ? "border-emerald-600 bg-emerald-50 text-emerald-900 shadow-xs"
                  : "border-[#dce7d5] bg-white text-[#4f6356] hover:bg-slate-50"
              }`}
            >
              <Store className="w-4 h-4" />
              Diambil Sendiri
            </button>
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#2d4235] mb-1.5">
            Catatan Pesanan (opsional)
          </label>
          <textarea
            rows={2}
            value={catatan}
            onChange={(e) => setCatatan(e.target.value)}
            placeholder="Jam kirim, patokan sawah, permintaan khusus, dll."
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
            disabled={saving || overStock || dpMelebihiHarga}
            className="px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold shadow-xs disabled:opacity-60 cursor-pointer"
          >
            {saving
              ? "Menyimpan..."
              : initialData
                ? "Simpan Perubahan"
                : "Simpan Pesanan"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

