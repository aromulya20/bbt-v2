"use client";

import React, { useEffect, useState } from "react";
import { CheckCircle2, History, Wallet } from "lucide-react";
import { Modal } from "./Modal";
import { formatRupiah, formatTanggalIndo, getTodayISO } from "@/lib/format";
import type { Pembayaran, Pesanan } from "@/lib/types";

interface BayarModalProps {
  open: boolean;
  onClose: () => void;
  onSuccess: () => void;
  pesanan: Pesanan | null;
}

export function BayarModal({ open, onClose, onSuccess, pesanan }: BayarModalProps) {
  const today = getTodayISO();
  const [jumlah, setJumlah] = useState("");
  const [tanggalBayar, setTanggalBayar] = useState(today);
  const [metode, setMetode] = useState<"tunai" | "transfer">("tunai");
  const [catatan, setCatatan] = useState("");
  const [history, setHistory] = useState<Pembayaran[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !pesanan) return;
    setError(null);
    setJumlah(String(pesanan.sisa_bayar));
    setTanggalBayar(today);
    setMetode("tunai");
    setCatatan("");
    setLoadingHistory(true);

    fetch(`/api/pesanan/${pesanan.id}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((json) => {
        if (Array.isArray(json.pembayaran)) setHistory(json.pembayaran);
      })
      .catch(() => {})
      .finally(() => setLoadingHistory(false));
  }, [open, pesanan, today]);

  if (!pesanan) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const res = await fetch(`/api/pesanan/${pesanan.id}/bayar`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          jumlah: Number(jumlah),
          tanggal_bayar: tanggalBayar,
          metode,
          catatan: catatan.trim() || null,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Gagal mencatat pembayaran.");
        return;
      }
      onSuccess();
      onClose();
    } catch {
      setError("Terjadi kesalahan jaringan.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Pembayaran — ${pesanan.nama_pembeli}`}
      subtitle={`${pesanan.kode_pesanan} • ${pesanan.varietas || ""}`}
      size="md"
    >
      <div className="space-y-4">
        <div className="grid grid-cols-3 gap-2.5 text-center">
          <div className="rounded-xl bg-[#f7faf5] border border-[#dfe9d8] p-2.5">
            <div className="text-xs text-[#586e60]">Total Harga</div>
            <div className="text-sm font-bold text-[#14261c] tabular-nums mt-0.5">
              {formatRupiah(pesanan.harga_total)}
            </div>
          </div>
          <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-2.5">
            <div className="text-xs text-emerald-800">Sudah Bayar</div>
            <div className="text-sm font-bold text-emerald-800 tabular-nums mt-0.5">
              {formatRupiah(pesanan.total_dibayar)}
            </div>
          </div>
          <div className="rounded-xl bg-amber-50 border border-amber-200 p-2.5">
            <div className="text-xs text-amber-800">Sisa Tagihan</div>
            <div className="text-sm font-bold text-amber-800 tabular-nums mt-0.5">
              {formatRupiah(pesanan.sisa_bayar)}
            </div>
          </div>
        </div>

        {pesanan.sisa_bayar > 0 ? (
          <form onSubmit={handleSubmit} className="space-y-3.5 border-t border-[#e8efe3] pt-3.5">
            {error && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs">
                {error}
              </div>
            )}

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-semibold text-[#2d4235]">
                  Nominal Bayar (Rp) *
                </label>
                <button
                  type="button"
                  onClick={() => setJumlah(String(pesanan.sisa_bayar))}
                  className="text-xs font-semibold text-emerald-700 hover:underline cursor-pointer"
                >
                  Isi Penuh ({formatRupiah(pesanan.sisa_bayar)})
                </button>
              </div>
              <input
                type="number"
                inputMode="numeric"
                required
                min="1"
                max={pesanan.sisa_bayar}
                step="1"
                value={jumlah}
                onChange={(e) => setJumlah(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#d6e1cf] bg-white text-sm font-semibold tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-600"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#2d4235] mb-1.5">
                  Tanggal Bayar
                </label>
                <input
                  type="date"
                  required
                  value={tanggalBayar}
                  onChange={(e) => setTanggalBayar(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-[#d6e1cf] bg-white text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-600"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#2d4235] mb-1.5">
                  Metode
                </label>
                <select
                  value={metode}
                  onChange={(e) => setMetode(e.target.value as "tunai" | "transfer")}
                  className="w-full px-3 py-2.5 rounded-xl border border-[#d6e1cf] bg-white text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-600"
                >
                  <option value="tunai">Tunai</option>
                  <option value="transfer">Transfer</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#2d4235] mb-1.5">
                Catatan (opsional)
              </label>
              <input
                type="text"
                placeholder="Contoh: Pelunasan saat kirim"
                value={catatan}
                onChange={(e) => setCatatan(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl border border-[#d6e1cf] bg-white text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-600"
              />
            </div>

            <button
              type="submit"
              disabled={saving}
              className="w-full py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
            >
              <Wallet className="w-4 h-4" />
              {saving ? "Menyimpan..." : "Simpan Pembayaran"}
            </button>
          </form>
        ) : (
          <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm font-semibold flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5" />
            Pesanan ini sudah LUNAS sepenuhnya.
          </div>
        )}

        {/* Riwayat Pembayaran */}
        <div className="border-t border-[#e8efe3] pt-3.5">
          <div className="flex items-center gap-1.5 text-xs font-bold text-[#3a5042] mb-2">
            <History className="w-3.5 h-3.5" />
            Riwayat Pembayaran
          </div>
          {loadingHistory ? (
            <div className="text-xs text-slate-500 py-2">Memuat riwayat...</div>
          ) : history.length === 0 ? (
            <div className="text-xs text-slate-500 py-2">Belum ada catatan pembayaran masuk.</div>
          ) : (
            <div className="space-y-2">
              {history.map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#fafcf8] border border-[#e3ece0] text-xs"
                >
                  <div>
                    <div className="font-semibold text-[#14261c] capitalize">
                      {p.jenis.replace("_", " ")} ({p.metode})
                    </div>
                    <div className="text-xs text-[#667a6e]">
                      {formatTanggalIndo(p.tanggal_bayar, true)}
                      {p.catatan ? ` • ${p.catatan}` : ""}
                    </div>
                  </div>
                  <div className="font-bold text-emerald-700 tabular-nums">
                    +{formatRupiah(p.jumlah)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}

