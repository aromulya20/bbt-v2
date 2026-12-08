"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Edit3,
  Phone,
  Plus,
  Search,
  ShoppingBag,
  Store,
  Trash2,
  Truck,
  Wallet,
} from "lucide-react";
import {
  formatJumlahPesanan,
  formatRupiah,
  formatTanggalIndo,
} from "@/lib/format";
import type { KelompokTebar, Pesanan, StatusPesanan } from "@/lib/types";
import { Modal } from "@/components/Modal";
import { PesananFormModal } from "@/components/PesananFormModal";
import { BayarModal } from "@/components/BayarModal";

const STATUS_BADGE: Record<StatusPesanan, { label: string; cls: string }> = {
  terjadwal: { label: "Terjadwal", cls: "bg-sky-100 text-sky-800" },
  sudah_daut: { label: "Sudah Daut", cls: "bg-amber-100 text-amber-900" },
  selesai: { label: "Selesai", cls: "bg-emerald-100 text-emerald-800" },
  dibatalkan: { label: "Dibatalkan", cls: "bg-slate-200 text-slate-600" },
};

export default function PesananPage() {
  const [orders, setOrders] = useState<Pesanan[]>([]);
  const [batches, setBatches] = useState<KelompokTebar[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [filterBayar, setFilterBayar] = useState("semua");
  const [filterMetode, setFilterMetode] = useState("semua");
  const [filterStatus, setFilterStatus] = useState("semua");
  const [filterBatch, setFilterBatch] = useState("");

  const [openForm, setOpenForm] = useState(false);
  const [editing, setEditing] = useState<Pesanan | null>(null);
  const [bayarTarget, setBayarTarget] = useState<Pesanan | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Pesanan | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [updatingId, setUpdatingId] = useState<number | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (search.trim()) qs.set("search", search.trim());
      if (filterBayar !== "semua") qs.set("status_bayar", filterBayar);
      if (filterMetode !== "semua") qs.set("metode_pengambilan", filterMetode);
      if (filterStatus !== "semua") qs.set("status_pesanan", filterStatus);
      if (filterBatch) qs.set("kelompok_tebar_id", filterBatch);

      const [resOrd, resBatch] = await Promise.all([
        fetch(`/api/pesanan?${qs.toString()}`, { cache: "no-store" }),
        fetch("/api/tebar", { cache: "no-store" }),
      ]);
      const jsonOrd = await resOrd.json();
      const jsonBatch = await resBatch.json();
      if (!resOrd.ok) {
        setError(jsonOrd.error || "Gagal memuat daftar pesanan.");
        return;
      }
      setOrders(Array.isArray(jsonOrd.data) ? jsonOrd.data : []);
      setBatches(Array.isArray(jsonBatch.data) ? jsonBatch.data : []);
    } catch {
      setError("Tidak dapat terhubung ke server.");
    } finally {
      setLoading(false);
    }
  }, [search, filterBayar, filterMetode, filterStatus, filterBatch]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleStatusChange = async (order: Pesanan, nextStatus: StatusPesanan) => {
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
        setError(json.error || "Gagal memperbarui status pesanan.");
        return;
      }
      loadData();
    } catch {
      setError("Gagal terhubung ke server saat memperbarui status pesanan.");
    } finally {
      setUpdatingId(null);
    }
  };

  const handleDelete = (order: Pesanan) => {
    setDeleteError(null);
    setDeleteTarget(order);
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      const res = await fetch(`/api/pesanan/${deleteTarget.id}`, { method: "DELETE" });
      const json = await res.json();
      if (!res.ok) {
        setDeleteError(json.error || "Gagal menghapus pesanan.");
        return;
      }
      setDeleteTarget(null);
      loadData();
    } catch {
      setDeleteError("Gagal terhubung ke server saat menghapus pesanan.");
    } finally {
      setDeleting(false);
    }
  };

  const activeOrders = orders.filter((o) => o.status_pesanan !== "dibatalkan");
  const totalOmzet = activeOrders.reduce((s, o) => s + o.harga_total, 0);
  const totalMasuk = activeOrders.reduce((s, o) => s + o.total_dibayar, 0);
  const totalPiutang = activeOrders.reduce((s, o) => s + o.sisa_bayar, 0);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#14261c]">
            Pesanan Pembelian
          </h1>
          <p className="text-xs sm:text-sm text-[#586e60] mt-1">
            Catat pesanan (1, ½, ⅓, ¼ patok, angka bebas, atau bijian), DP, harga, tanggal daut &
            status dikirim/diambil.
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
          Tambah Pesanan
        </button>
      </div>

      {/* Ringkasan Cepat */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl bg-white border border-[#e2eadc] p-3.5">
          <div className="text-xs text-[#586e60]">Pesanan Ditampilkan</div>
          <div className="text-xl font-extrabold text-[#14261c] tabular-nums mt-0.5">
            {activeOrders.length}
          </div>
        </div>
        <div className="rounded-2xl bg-white border border-[#e2eadc] p-3.5">
          <div className="text-xs text-[#586e60]">Total Nilai Pesanan</div>
          <div className="text-lg sm:text-xl font-extrabold text-[#14261c] tabular-nums mt-0.5 truncate">
            {formatRupiah(totalOmzet)}
          </div>
        </div>
        <div className="rounded-2xl bg-white border border-[#e2eadc] p-3.5">
          <div className="text-xs text-[#586e60]">Sudah Terbayar</div>
          <div className="text-lg sm:text-xl font-extrabold text-emerald-700 tabular-nums mt-0.5 truncate">
            {formatRupiah(totalMasuk)}
          </div>
        </div>
        <div className="rounded-2xl bg-white border border-[#e2eadc] p-3.5">
          <div className="text-xs text-[#586e60]">Sisa Belum Lunas</div>
          <div className="text-lg sm:text-xl font-extrabold text-amber-700 tabular-nums mt-0.5 truncate">
            {formatRupiah(totalPiutang)}
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="rounded-2xl bg-white border border-[#e2eadc] p-3.5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
        <div className="relative">
          <Search className="w-4 h-4 text-[#73877a] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari pembeli / varietas..."
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-[#d9e4d3] text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600/30"
          />
        </div>

        <select
          value={filterBatch}
          onChange={(e) => setFilterBatch(e.target.value)}
          className="px-3 py-2 rounded-xl border border-[#d9e4d3] bg-white text-xs sm:text-sm"
        >
          <option value="">Semua Kelompok Tebar</option>
          {batches.map((b) => (
            <option key={b.id} value={b.id}>
              {b.varietas} ({formatTanggalIndo(b.tanggal_tebar, true)})
            </option>
          ))}
        </select>

        <select
          value={filterBayar}
          onChange={(e) => setFilterBayar(e.target.value)}
          className="px-3 py-2 rounded-xl border border-[#d9e4d3] bg-white text-xs sm:text-sm"
        >
          <option value="semua">Semua Status Bayar</option>
          <option value="lunas">Lunas</option>
          <option value="dp">Sudah DP</option>
          <option value="belum_bayar">Belum Bayar</option>
        </select>

        <select
          value={filterMetode}
          onChange={(e) => setFilterMetode(e.target.value)}
          className="px-3 py-2 rounded-xl border border-[#d9e4d3] bg-white text-xs sm:text-sm"
        >
          <option value="semua">Dikirim & Diambil</option>
          <option value="dikirim">Dikirim</option>
          <option value="diambil">Diambil</option>
        </select>

        <select
          value={filterStatus}
          onChange={(e) => setFilterStatus(e.target.value)}
          className="px-3 py-2 rounded-xl border border-[#d9e4d3] bg-white text-xs sm:text-sm"
        >
          <option value="semua">Semua Status Proses</option>
          <option value="terjadwal">Terjadwal</option>
          <option value="sudah_daut">Sudah Daut</option>
          <option value="selesai">Selesai</option>
          <option value="dibatalkan">Dibatalkan</option>
        </select>
      </div>

      {error && (
        <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-sm text-rose-800">
          {error}
        </div>
      )}

      {/* Orders List */}
      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-28 rounded-2xl bg-white border border-[#e2eadc] animate-pulse" />
          ))}
        </div>
      ) : orders.length === 0 ? (
        <div className="rounded-2xl bg-white border border-dashed border-[#cddbc5] p-10 text-center">
          <ShoppingBag className="w-10 h-10 text-emerald-600/50 mx-auto mb-2" />
          <div className="font-bold text-[#14261c]">Belum ada pesanan sesuai filter</div>
          <p className="text-xs text-[#586e60] mt-1">
            Klik &quot;Tambah Pesanan&quot; untuk mencatat pesanan pembelian bibit padi baru.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {orders.map((o) => {
            const st = STATUS_BADGE[o.status_pesanan];
            return (
              <div
                key={o.id}
                className={`rounded-2xl bg-white border p-4 shadow-2xs ${
                  o.status_pesanan === "dibatalkan"
                    ? "border-slate-200 opacity-65"
                    : "border-[#dfe9d8]"
                }`}
              >
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  {/* Left: Pembeli, Varietas, Jumlah, Jadwal */}
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-extrabold text-base text-[#14261c]">
                        {o.nama_pembeli}
                      </span>
                      <span className="px-2.5 py-0.5 rounded-lg bg-emerald-100 text-emerald-900 text-xs font-extrabold tabular-nums">
                        {formatJumlahPesanan(o.satuan_pilihan, o.jumlah_patok, o.jumlah_bijian)}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-xs font-bold ${
                          o.metode_pengambilan === "dikirim"
                            ? "bg-sky-100 text-sky-800"
                            : "bg-slate-100 text-slate-700"
                        }`}
                      >
                        {o.metode_pengambilan === "dikirim" ? (
                          <Truck className="w-3 h-3" />
                        ) : (
                          <Store className="w-3 h-3" />
                        )}
                        {o.metode_pengambilan === "dikirim" ? "Dikirim" : "Diambil"}
                      </span>
                      <span className={`px-2 py-0.5 rounded-lg text-xs font-bold ${st.cls}`}>
                        {st.label}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 text-xs text-[#4a5e52]">
                      <span>
                        Benih: <strong>{o.varietas}</strong> (Tebar{" "}
                        {formatTanggalIndo(o.tanggal_tebar, true)})
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5 text-emerald-700" />
                        Daut: <strong>{formatTanggalIndo(o.tanggal_daut, true)}</strong>
                        {o.umur_saat_daut !== undefined ? ` (umur ${o.umur_saat_daut} hr)` : ""}
                      </span>
                      {o.tanggal_kirim !== o.tanggal_daut && (
                        <span className="text-sky-800 font-semibold">
                          Kirim/Ambil: {formatTanggalIndo(o.tanggal_kirim, true)}
                        </span>
                      )}
                    </div>

                    {(o.no_hp || o.alamat || o.catatan) && (
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-[#667a6e]">
                        {o.no_hp && (
                          <span className="inline-flex items-center gap-1">
                            <Phone className="w-3 h-3" />
                            {o.no_hp}
                          </span>
                        )}
                        {o.alamat && <span>Alamat: {o.alamat}</span>}
                        {o.catatan && <span className="italic">Catatan: {o.catatan}</span>}
                      </div>
                    )}
                  </div>

                  {/* Right: Harga, DP, Sisa & Tombol Aksi */}
                  <div className="flex flex-col sm:flex-row lg:flex-col items-start sm:items-center lg:items-end justify-between gap-2.5 shrink-0 border-t lg:border-t-0 pt-3 lg:pt-0 border-[#edf2e9]">
                    <div className="text-left lg:text-right">
                      <div className="text-base font-extrabold text-[#14261c] tabular-nums">
                        {formatRupiah(o.harga_total)}
                      </div>
                      <div className="flex flex-wrap items-center lg:justify-end gap-1.5 mt-0.5 text-xs tabular-nums">
                        {o.status_bayar === "lunas" ? (
                          <span className="px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 font-bold">
                            Lunas
                          </span>
                        ) : o.status_bayar === "dp" ? (
                          <>
                            <span className="text-[#586e60]">
                              Bayar: {formatRupiah(o.total_dibayar)}
                            </span>
                            <span className="px-2 py-0.5 rounded-md bg-amber-100 text-amber-900 font-bold">
                              Sisa {formatRupiah(o.sisa_bayar)}
                            </span>
                          </>
                        ) : (
                          <span className="px-2 py-0.5 rounded-md bg-rose-100 text-rose-800 font-bold">
                            Belum Bayar
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {o.status_pesanan !== "dibatalkan" && (
                        <button
                          type="button"
                          onClick={() => setBayarTarget(o)}
                          className={`px-2.5 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1 cursor-pointer ${
                            o.sisa_bayar > 0
                              ? "bg-amber-500 hover:bg-amber-600 text-white"
                              : "border border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                          }`}
                        >
                          <Wallet className="w-3.5 h-3.5" />
                          {o.sisa_bayar > 0 ? "Bayar / Lunasi" : "Riwayat Bayar"}
                        </button>
                      )}

                      {o.status_pesanan === "terjadwal" && (
                        <button
                          type="button"
                          disabled={updatingId === o.id}
                          onClick={() => handleStatusChange(o, "sudah_daut")}
                          className="px-2.5 py-1.5 rounded-xl border border-amber-300 bg-amber-50 text-amber-900 text-xs font-bold hover:bg-amber-100 cursor-pointer disabled:opacity-60"
                        >
                          Sudah Daut
                        </button>
                      )}

                      {o.status_pesanan === "sudah_daut" && (
                        <button
                          type="button"
                          disabled={updatingId === o.id}
                          onClick={() => handleStatusChange(o, "selesai")}
                          className="px-2.5 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-60"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Selesai
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          setEditing(o);
                          setOpenForm(true);
                        }}
                        aria-label="Edit pesanan"
                        className="px-2.5 py-1.5 rounded-xl border border-[#d6e1cf] text-xs font-bold text-[#3a5042] hover:bg-slate-50 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(o)}
                        aria-label="Hapus pesanan"
                        className="px-2.5 py-1.5 rounded-xl border border-rose-200 text-xs font-bold text-rose-700 hover:bg-rose-50 inline-flex items-center gap-1 cursor-pointer"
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

      <PesananFormModal
        open={openForm}
        onClose={() => setOpenForm(false)}
        onSuccess={loadData}
        batches={batches}
        initialData={editing}
      />

      <BayarModal
        open={bayarTarget !== null}
        onClose={() => setBayarTarget(null)}
        onSuccess={loadData}
        pesanan={bayarTarget}
      />

      <Modal
        open={deleteTarget !== null}
        onClose={() => !deleting && setDeleteTarget(null)}
        title="Hapus Pesanan Pembelian?"
        subtitle={
          deleteTarget
            ? `${deleteTarget.nama_pembeli} • ${deleteTarget.kode_pesanan}`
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

            <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 text-xs flex items-start gap-2.5">
              <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <div className="font-bold">
                  Hapus pesanan {deleteTarget.nama_pembeli} (
                  {formatJumlahPesanan(
                    deleteTarget.satuan_pilihan,
                    deleteTarget.jumlah_patok,
                    deleteTarget.jumlah_bijian
                  )}
                  )?
                </div>
                <p className="mt-1 text-amber-900">
                  Stok bibit akan <strong>otomatis dikembalikan</strong> ke kelompok tebar dan
                  riwayat pembayaran pesanan ini akan ikut terhapus permanen.
                </p>
              </div>
            </div>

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
                {deleting ? "Menghapus..." : "Ya, Hapus Pesanan"}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

