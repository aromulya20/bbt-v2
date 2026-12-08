"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  Calendar,
  Edit3,
  Eye,
  MapPin,
  Plus,
  Search,
  Sprout,
  Trash2,
  CheckCircle2,
} from "lucide-react";
import {
  addDaysISO,
  formatPatok,
  formatRupiah,
  formatTanggalIndo,
  getLabelStatusUmur,
} from "@/lib/format";
import type { KelompokTebar } from "@/lib/types";
import { Modal } from "@/components/Modal";
import { TebarFormModal } from "@/components/TebarFormModal";
import { BatchDetailModal } from "@/components/BatchDetailModal";
import { PesananFormModal } from "@/components/PesananFormModal";

export default function TebarPage() {
  const [batches, setBatches] = useState<KelompokTebar[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState("semua");
  const [search, setSearch] = useState("");
  const [error, setError] = useState<string | null>(null);

  const [openForm, setOpenForm] = useState(false);
  const [editing, setEditing] = useState<KelompokTebar | null>(null);
  const [detailId, setDetailId] = useState<number | null>(null);
  const [orderBatchId, setOrderBatchId] = useState<number | null>(null);
  const [openOrderModal, setOpenOrderModal] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<KelompokTebar | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const loadBatches = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (statusFilter !== "semua") qs.set("status", statusFilter);
      if (search.trim()) qs.set("search", search.trim());
      const res = await fetch(`/api/tebar?${qs.toString()}`, { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Gagal memuat data tebar benih.");
        return;
      }
      setBatches(Array.isArray(json.data) ? json.data : []);
    } catch {
      setError("Gagal terhubung ke server.");
    } finally {
      setLoading(false);
    }
  }, [statusFilter, search]);

  useEffect(() => {
    loadBatches();
  }, [loadBatches]);

  const handleDelete = (batch: KelompokTebar) => {
    setDeleteError(null);
    setDeleteTarget(batch);
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      const res = await fetch(`/api/tebar/${deleteTarget.id}?force=true`, { method: "DELETE" });
      const json = await res.json();
      if (!res.ok) {
        setDeleteError(json.error || "Gagal menghapus kelompok tebar.");
        return;
      }
      setDeleteTarget(null);
      loadBatches();
    } catch {
      setDeleteError("Gagal terhubung ke server saat menghapus.");
    } finally {
      setDeleting(false);
    }
  };

  const handleMarkSelesai = async (batch: KelompokTebar) => {
    setError(null);
    const nextStatus = batch.status === "selesai" ? "aktif" : "selesai";
    try {
      const res = await fetch(`/api/tebar/${batch.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Gagal memperbarui status kelompok tebar.");
        return;
      }
      loadBatches();
    } catch {
      setError("Gagal terhubung ke server saat memperbarui status.");
    }
  };

  const totalBobot = batches.reduce((s, b) => s + b.bobot_kg, 0);
  const totalEstimasi = batches.reduce((s, b) => s + b.estimasi_patok, 0);
  const totalSisa = batches.reduce((s, b) => s + b.sisa_patok, 0);
  const countSiapDaut = batches.filter((b) => b.status !== "selesai" && b.umur_hari >= 20).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#14261c]">
            Pencatatan Tebar Benih
          </h1>
          <p className="text-xs sm:text-sm text-[#586e60] mt-1">
            Catat tanggal tabur, varietas, bobot (kg), dan kebutuhan kg/patok untuk hitung umur
            bibit & stok otomatis.
          </p>
        </div>
        <button
          onClick={() => {
            setEditing(null);
            setOpenForm(true);
          }}
          className="px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-bold inline-flex items-center justify-center gap-1.5 shadow-xs cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Catat Tebar Baru
        </button>
      </div>

      {/* Ringkasan */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl bg-white border border-[#e2eadc] p-4">
          <div className="text-xs text-[#586e60] font-medium">Total Bobot Benih</div>
          <div className="text-xl font-extrabold text-[#14261c] tabular-nums mt-1">
            {totalBobot.toLocaleString("id-ID")} kg
          </div>
          <div className="text-xs text-[#667a6e]">{batches.length} kelompok tebar</div>
        </div>
        <div className="rounded-2xl bg-white border border-[#e2eadc] p-4">
          <div className="text-xs text-[#586e60] font-medium">Estimasi Total Stok</div>
          <div className="text-xl font-extrabold text-[#14261c] tabular-nums mt-1">
            {formatPatok(totalEstimasi)}
          </div>
          <div className="text-xs text-[#667a6e]">Akumulasi kelompok tampil</div>
        </div>
        <div className="rounded-2xl bg-white border border-[#e2eadc] p-4">
          <div className="text-xs text-[#586e60] font-medium">Sisa Stok Tersedia</div>
          <div className="text-xl font-extrabold text-emerald-700 tabular-nums mt-1">
            {formatPatok(totalSisa)}
          </div>
          <div className="text-xs text-[#667a6e]">Siap dipesan pembeli</div>
        </div>
        <div className="rounded-2xl bg-white border border-[#e2eadc] p-4">
          <div className="text-xs text-[#586e60] font-medium">Bibit Siap Daut (≥20 hr)</div>
          <div className="text-xl font-extrabold text-amber-700 tabular-nums mt-1">
            {countSiapDaut} kelompok
          </div>
          <div className="text-xs text-[#667a6e]">Siap daut mulai umur 20 hari</div>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
        <div className="flex flex-wrap gap-1.5">
          {[
            { key: "semua", label: "Semua" },
            { key: "tersedia", label: "Tersedia" },
            { key: "siap_daut", label: "Siap Daut (≥20 hr)" },
            { key: "habis", label: "Habis" },
            { key: "selesai", label: "Selesai" },
          ].map((f) => (
            <button
              key={f.key}
              type="button"
              onClick={() => setStatusFilter(f.key)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer ${
                statusFilter === f.key
                  ? "bg-emerald-700 text-white border-emerald-700"
                  : "bg-white text-[#465b4e] border-[#dbe6d5] hover:bg-emerald-50"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
        <div className="relative sm:w-64">
          <Search className="w-4 h-4 text-[#73877a] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari varietas / kode / lokasi..."
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-[#d9e4d3] bg-white text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600/30"
          />
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-sm text-rose-800">
          {error}
        </div>
      )}

      {/* List */}
      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-32 rounded-2xl bg-white border border-[#e2eadc] animate-pulse" />
          ))}
        </div>
      ) : batches.length === 0 ? (
        <div className="rounded-2xl bg-white border border-dashed border-[#cddbc5] p-10 text-center">
          <Sprout className="w-10 h-10 text-emerald-600/50 mx-auto mb-2" />
          <div className="font-bold text-[#14261c]">Belum ada catatan tebar benih</div>
          <p className="text-xs text-[#586e60] mt-1">
            Klik tombol &quot;Catat Tebar Baru&quot; untuk mulai menambahkan kelompok tebar.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {batches.map((b) => {
            const estimasiSiapDaut = addDaysISO(b.tanggal_tebar, 20);
            const ageColor =
              b.status_umur === "siap_daut"
                ? "bg-amber-100 text-amber-900 border-amber-200"
                : b.status_umur === "segera_daut"
                  ? "bg-rose-100 text-rose-800 border-rose-200"
                  : "bg-emerald-100 text-emerald-800 border-emerald-200";

            return (
              <div
                key={b.id}
                className="rounded-2xl bg-white border border-[#dfe9d8] p-4 sm:p-5 shadow-2xs"
              >
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  {/* Left: Info Varietas & Umur */}
                  <div className="space-y-2 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-mono font-semibold text-[#586e60] bg-[#f2f6ef] px-2 py-0.5 rounded-md">
                        {b.kode_batch}
                      </span>
                      <h2 className="text-lg font-extrabold text-[#14261c]">Benih {b.varietas}</h2>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-xs font-bold border tabular-nums ${ageColor}`}
                      >
                        Umur {b.umur_hari} Hari ({getLabelStatusUmur(b.status_umur)})
                      </span>
                      {b.status !== "aktif" && (
                        <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-slate-200 text-slate-700 uppercase">
                          {b.status}
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#4a5e52]">
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5 text-emerald-700" />
                        Tgl Tebar: <strong>{formatTanggalIndo(b.tanggal_tebar)}</strong>
                      </span>
                      <span>
                        Perkiraan Siap Daut (20 hr):{" "}
                        <strong>{formatTanggalIndo(estimasiSiapDaut, true)}</strong>
                      </span>
                      {b.lokasi_lahan && (
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5 text-emerald-700" />
                          {b.lokasi_lahan}
                        </span>
                      )}
                    </div>

                    <div className="text-xs text-[#586e60] tabular-nums">
                      Bobot: <strong>{b.bobot_kg} kg</strong> • Kebutuhan:{" "}
                      <strong>{b.kg_per_patok} kg/patok</strong>
                      {b.biji_per_patok ? ` • Konversi: ${b.biji_per_patok} bijian/patok` : ""}
                      {" • "}Omzet kelompok: <strong>{formatRupiah(b.total_omzet)}</strong>
                    </div>

                    {b.catatan && (
                      <p className="text-xs text-[#667a6e] italic">&ldquo;{b.catatan}&rdquo;</p>
                    )}
                  </div>

                  {/* Right: Stock Summary & Actions */}
                  <div className="flex flex-col sm:flex-row lg:flex-col items-stretch sm:items-center lg:items-end gap-3 shrink-0">
                    <div className="grid grid-cols-3 gap-2 text-center sm:min-w-[260px]">
                      <div className="rounded-xl bg-[#f7faf5] border border-[#e3ece0] px-2.5 py-2">
                        <div className="text-xs text-[#667a6e]">Total</div>
                        <div className="text-sm font-extrabold text-[#14261c] tabular-nums">
                          {formatPatok(b.estimasi_patok, false)}
                        </div>
                      </div>
                      <div className="rounded-xl bg-amber-50 border border-amber-200 px-2.5 py-2">
                        <div className="text-xs text-amber-800">Terjual</div>
                        <div className="text-sm font-extrabold text-amber-900 tabular-nums">
                          {formatPatok(b.terjual_patok, false)}
                        </div>
                      </div>
                      <div className="rounded-xl bg-emerald-50 border border-emerald-300 px-2.5 py-2">
                        <div className="text-xs text-emerald-800 font-bold">Sisa</div>
                        <div className="text-sm font-extrabold text-emerald-800 tabular-nums">
                          {formatPatok(b.sisa_patok, false)}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setDetailId(b.id)}
                        className="px-3 py-1.5 rounded-xl border border-[#d6e1cf] text-xs font-bold text-[#2d4235] hover:bg-slate-50 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        Detail ({b.jumlah_pesanan})
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditing(b);
                          setOpenForm(true);
                        }}
                        className="px-3 py-1.5 rounded-xl border border-[#d6e1cf] text-xs font-bold text-[#2d4235] hover:bg-slate-50 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleMarkSelesai(b)}
                        className="px-3 py-1.5 rounded-xl border border-[#d6e1cf] text-xs font-bold text-emerald-800 hover:bg-emerald-50 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {b.status === "selesai" ? "Aktifkan" : "Tutup"}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(b)}
                        aria-label="Hapus kelompok"
                        className="px-3 py-1.5 rounded-xl border border-rose-200 text-xs font-bold text-rose-700 hover:bg-rose-50 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Hapus
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <TebarFormModal
        open={openForm}
        onClose={() => setOpenForm(false)}
        onSuccess={loadBatches}
        initialData={editing}
      />

      <BatchDetailModal
        open={detailId !== null}
        onClose={() => setDetailId(null)}
        batchId={detailId}
        onAddOrder={(id) => {
          setOrderBatchId(id);
          setOpenOrderModal(true);
        }}
        onDeleted={loadBatches}
      />

      <PesananFormModal
        open={openOrderModal}
        onClose={() => setOpenOrderModal(false)}
        onSuccess={loadBatches}
        batches={batches}
        defaultBatchId={orderBatchId}
      />

      <Modal
        open={deleteTarget !== null}
        onClose={() => !deleting && setDeleteTarget(null)}
        title="Hapus Kelompok Tebar Benih?"
        subtitle={
          deleteTarget
            ? `Benih ${deleteTarget.varietas} • Tebar ${formatTanggalIndo(deleteTarget.tanggal_tebar, true)}`
            : undefined
        }
        size="md"
      >
        {deleteTarget && (
          <div className="space-y-4">
            {deleteError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs">
                {deleteError}
              </div>
            )}

            {deleteTarget.jumlah_pesanan > 0 ? (
              <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 text-xs flex items-start gap-2.5">
                <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <div className="font-bold">
                    Kelompok tebar ini memiliki {deleteTarget.jumlah_pesanan} pesanan terkait!
                  </div>
                  <p className="mt-1 text-amber-900">
                    Jika Anda melanjutkan hapus, data bibit beserta seluruh pesanan dan riwayat
                    pembayarannya pada kelompok ini akan <strong>ikut terhapus permanen</strong>.
                  </p>
                </div>
              </div>
            ) : (
              <p className="text-sm text-[#3a5042]">
                Yakin ingin menghapus data tebar <strong>Benih {deleteTarget.varietas}</strong> (
                {deleteTarget.kode_batch})? Data yang sudah dihapus tidak dapat dikembalikan.
              </p>
            )}

            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-[#e8efe3]">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 rounded-xl border border-[#d6e1cf] text-sm font-semibold text-[#3a5042] hover:bg-slate-50 cursor-pointer disabled:opacity-60"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={confirmDelete}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <Trash2 className="w-4 h-4" />
                {deleting
                  ? "Menghapus..."
                  : deleteTarget.jumlah_pesanan > 0
                    ? "Hapus Bibit & Pesanannya"
                    : "Ya, Hapus Bibit"}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

