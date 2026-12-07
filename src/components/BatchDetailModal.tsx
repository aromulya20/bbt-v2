"use client";

import React, { useEffect, useState } from "react";
import { AlertTriangle, Calendar, Plus, Sprout, Store, Trash2, Truck, MapPin } from "lucide-react";
import { Modal } from "./Modal";
import {
  formatJumlahPesanan,
  formatPatok,
  formatRupiah,
  formatTanggalIndo,
  getLabelStatusUmur,
} from "@/lib/format";
import type { KelompokTebar, Pesanan } from "@/lib/types";

interface BatchDetailModalProps {
  open: boolean;
  onClose: () => void;
  batchId: number | null;
  onAddOrder: (batchId: number) => void;
  onPayOrder?: (order: Pesanan) => void;
  onDeleted?: () => void;
}

export function BatchDetailModal({
  open,
  onClose,
  batchId,
  onAddOrder,
  onPayOrder,
  onDeleted,
}: BatchDetailModalProps) {
  const [batch, setBatch] = useState<KelompokTebar | null>(null);
  const [orders, setOrders] = useState<Pesanan[]>([]);
  const [loading, setLoading] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !batchId) return;
    setLoading(true);
    setConfirmingDelete(false);
    setDeleteError(null);
    fetch(`/api/tebar/${batchId}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((json) => {
        setBatch(json.data || null);
        setOrders(Array.isArray(json.pesanan) ? json.pesanan : []);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [open, batchId]);

  const handleConfirmDelete = async () => {
    if (!batch) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      const res = await fetch(`/api/tebar/${batch.id}?force=true`, { method: "DELETE" });
      const json = await res.json();
      if (!res.ok) {
        setDeleteError(json.error || "Gagal menghapus kelompok tebar.");
        return;
      }
      setConfirmingDelete(false);
      onClose();
      onDeleted?.();
    } catch {
      setDeleteError("Gagal terhubung ke server saat menghapus.");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={batch ? `Kelompok Tebar: ${batch.varietas}` : "Detail Kelompok Tebar"}
      subtitle={
        batch
          ? `${batch.kode_batch} • Tebar ${formatTanggalIndo(batch.tanggal_tebar)}`
          : "Memuat detail kelompok tebar..."
      }
      size="xl"
    >
      {loading || !batch ? (
        <div className="py-10 text-center text-sm text-slate-500">Memuat data kelompok tebar...</div>
      ) : (
        <div className="space-y-5">
          {/* Header Metric Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="rounded-xl bg-[#f6faf4] border border-[#dce7d5] p-3">
              <div className="text-xs text-[#586e60]">Total Stok</div>
              <div className="text-lg font-extrabold text-[#14261c] tabular-nums">
                {formatPatok(batch.estimasi_patok)}
              </div>
              <div className="text-xs text-[#667a6e] tabular-nums">
                {batch.bobot_kg} kg ({batch.kg_per_patok} kg/patok)
              </div>
            </div>
            <div className="rounded-xl bg-amber-50/80 border border-amber-200 p-3">
              <div className="text-xs text-amber-800">Terjual / Dipesan</div>
              <div className="text-lg font-extrabold text-amber-900 tabular-nums">
                {formatPatok(batch.terjual_patok)}
              </div>
              <div className="text-xs text-amber-800/80 tabular-nums">
                {batch.jumlah_pesanan} pesanan
                {batch.terjual_bijian > 0 ? ` (+${batch.terjual_bijian} biji)` : ""}
              </div>
            </div>
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3">
              <div className="text-xs text-emerald-800">Sisa Stok</div>
              <div className="text-lg font-extrabold text-emerald-800 tabular-nums">
                {formatPatok(batch.sisa_patok)}
              </div>
              <div className="text-xs text-emerald-700 tabular-nums">
                {(100 - batch.persen_terjual).toFixed(0)}% tersedia
              </div>
            </div>
            <div className="rounded-xl bg-white border border-[#dce7d5] p-3">
              <div className="text-xs text-[#586e60]">Umur Bibit</div>
              <div className="text-lg font-extrabold text-[#14261c] tabular-nums flex items-center gap-1.5">
                <Sprout className="w-4 h-4 text-emerald-600" />
                {batch.umur_hari} hr
              </div>
              <div className="text-xs font-semibold text-emerald-700">
                {getLabelStatusUmur(batch.status_umur)}
              </div>
            </div>
          </div>

          {/* Info Tambahan */}
          {(batch.lokasi_lahan || batch.catatan) && (
            <div className="rounded-xl bg-[#fafcf8] border border-[#e3ece0] px-4 py-3 text-xs text-[#42594b] space-y-1">
              {batch.lokasi_lahan && (
                <div className="flex items-center gap-1.5 font-semibold">
                  <MapPin className="w-3.5 h-3.5 text-emerald-700" />
                  Lokasi: {batch.lokasi_lahan}
                </div>
              )}
              {batch.catatan && <p className="text-[#5c7163]">{batch.catatan}</p>}
            </div>
          )}

          {/* Progress Bar */}
          <div>
            <div className="flex justify-between text-xs font-medium text-[#4a5e52] mb-1.5">
              <span>Penyerapan Stok</span>
              <span className="tabular-nums font-bold">{batch.persen_terjual}% terjual</span>
            </div>
            <div className="h-2.5 w-full rounded-full bg-[#e6eee1] overflow-hidden">
              <div
                className="h-full rounded-full bg-emerald-600 transition-all"
                style={{ width: `${Math.min(100, batch.persen_terjual)}%` }}
              />
            </div>
          </div>

          {/* Daftar Pesanan di Kelompok Tebar Ini */}
          <div>
            <div className="flex items-center justify-between gap-2 mb-3">
              <h3 className="text-sm font-bold text-[#14261c]">
                Daftar Pembeli dari Kelompok Ini ({orders.length})
              </h3>
              {batch.status !== "selesai" && batch.sisa_patok > 0.0005 && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onAddOrder(batch.id);
                  }}
                  className="px-3 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Pesan dari Kelompok Ini
                </button>
              )}
            </div>

            {orders.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[#cedbc7] p-6 text-center text-xs text-[#667a6e]">
                Belum ada pesanan yang dialokasikan dari kelompok tebar ini.
              </div>
            ) : (
              <div className="space-y-2.5">
                {orders.map((o) => (
                  <div
                    key={o.id}
                    className={`rounded-xl border p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                      o.status_pesanan === "dibatalkan"
                        ? "bg-slate-50 border-slate-200 opacity-65"
                        : "bg-white border-[#e0eadb]"
                    }`}
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-sm text-[#14261c]">{o.nama_pembeli}</span>
                        <span className="px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 text-xs font-bold tabular-nums">
                          {formatJumlahPesanan(o.satuan_pilihan, o.jumlah_patok, o.jumlah_bijian)}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-semibold ${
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
                      </div>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#586e60]">
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="w-3.5 h-3.5" />
                          Daut: <strong>{formatTanggalIndo(o.tanggal_daut, true)}</strong>
                        </span>
                        {o.tanggal_kirim !== o.tanggal_daut && (
                          <span>
                            Kirim: <strong>{formatTanggalIndo(o.tanggal_kirim, true)}</strong>
                          </span>
                        )}
                        <span className="capitalize">Status: {o.status_pesanan.replace("_", " ")}</span>
                      </div>
                    </div>

                    <div className="flex sm:flex-col items-center sm:items-end justify-between gap-1 shrink-0">
                      <div className="text-sm font-bold text-[#14261c] tabular-nums">
                        {formatRupiah(o.harga_total)}
                      </div>
                      <div className="flex items-center gap-2">
                        <span
                          className={`text-xs font-bold px-2 py-0.5 rounded-md ${
                            o.status_bayar === "lunas"
                              ? "bg-emerald-100 text-emerald-800"
                              : o.status_bayar === "dp"
                                ? "bg-amber-100 text-amber-800"
                                : "bg-rose-100 text-rose-800"
                          }`}
                        >
                          {o.status_bayar === "lunas"
                            ? "Lunas"
                            : o.status_bayar === "dp"
                              ? `DP • Sisa ${formatRupiah(o.sisa_bayar)}`
                              : "Belum Bayar"}
                        </span>
                        {onPayOrder && o.sisa_bayar > 0 && o.status_pesanan !== "dibatalkan" && (
                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              onPayOrder(o);
                            }}
                            className="text-xs font-semibold text-emerald-700 hover:underline cursor-pointer"
                          >
                            Lunasi
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
          {/* Hapus Kelompok Tebar */}
          {onDeleted && (
            <div className="pt-4 border-t border-[#e8efe3]">
              {deleteError && (
                <div className="mb-3 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs">
                  {deleteError}
                </div>
              )}
              {!confirmingDelete ? (
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => setConfirmingDelete(true)}
                    className="px-3.5 py-2 rounded-xl border border-rose-200 text-rose-700 hover:bg-rose-50 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                    Hapus Kelompok Tebar Ini
                  </button>
                </div>
              ) : (
                <div className="rounded-xl bg-rose-50 border border-rose-200 p-3.5 space-y-3">
                  <div className="flex items-start gap-2 text-xs text-rose-900">
                    <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                    <span>
                      {batch.jumlah_pesanan > 0
                        ? `Kelompok tebar ini punya ${batch.jumlah_pesanan} pesanan terkait. Yakin hapus bibit beserta seluruh pesanannya?`
                        : `Yakin hapus kelompok tebar Benih ${batch.varietas}? Data tidak dapat dikembalikan.`}
                    </span>
                  </div>
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      disabled={deleting}
                      onClick={() => setConfirmingDelete(false)}
                      className="px-3 py-1.5 rounded-lg bg-white border border-rose-200 text-xs font-semibold text-slate-700 cursor-pointer"
                    >
                      Batal
                    </button>
                    <button
                      type="button"
                      disabled={deleting}
                      onClick={handleConfirmDelete}
                      className="px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      {deleting ? "Menghapus..." : "Ya, Hapus Permanen"}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}

