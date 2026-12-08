"use client";

import React from "react";
import Link from "next/link";
import {
  ArrowRight,
  Bell,
  BellOff,
  BellRing,
  CheckCircle2,
  MapPin,
  Scissors,
  Store,
  Truck,
} from "lucide-react";
import { Modal } from "./Modal";
import { formatJumlahPesanan, formatPatok, formatTanggalIndo } from "@/lib/format";
import type { Pesanan } from "@/lib/types";

export interface NotifikasiData {
  today: string;
  tomorrow: string;
  h1: Pesanan[];
  hari_ini: Pesanan[];
  summary: {
    count_h1: number;
    patok_h1: number;
    count_hari_ini: number;
    patok_hari_ini: number;
  };
}

interface DautNotifModalProps {
  open: boolean;
  onClose: () => void;
  data: NotifikasiData | null;
  permission: NotificationPermission | "unsupported";
  onRequestPermission: () => Promise<void>;
  onSendTestNotification: () => Promise<void>;
  testSentMessage: string | null;
}

export function DautNotifModal({
  open,
  onClose,
  data,
  permission,
  onRequestPermission,
  onSendTestNotification,
  testSentMessage,
}: DautNotifModalProps) {
  const h1List = data?.h1 || [];
  const todayList = data?.hari_ini || [];

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Notifikasi Pengingat Daut (H-1)"
      subtitle="Pengingat otomatis 1 hari sebelum jadwal cabut bibit (daut)."
      size="lg"
    >
      <div className="space-y-5">
        {/* Status Notifikasi Browser / Chrome */}
        <div className="rounded-2xl border border-[#dce7d5] bg-[#f7faf5] p-4 space-y-2.5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              {permission === "granted" ? (
                <BellRing className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
              ) : permission === "denied" ? (
                <BellOff className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
              ) : (
                <Bell className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              )}
              <div>
                <div className="text-sm font-bold text-[#14261c]">
                  {permission === "granted"
                    ? "Notifikasi Chrome / HP Aktif"
                    : permission === "denied"
                      ? "Notifikasi Chrome Diblokir"
                      : permission === "unsupported"
                        ? "Browser Tidak Mendukung Notifikasi Sistem"
                        : "Aktifkan Notifikasi Chrome / HP"}
                </div>
                <p className="text-xs text-[#586e60] mt-0.5">
                  {permission === "granted"
                    ? "Pengingat H-1 otomatis muncul di notifikasi HP/Chrome saat ada jadwal daut besok."
                    : permission === "denied"
                      ? "Buka ikon gembok/setelan di bilah alamat Chrome → izinkan Notifikasi, lalu muat ulang halaman."
                      : permission === "unsupported"
                        ? "Pengingat H-1 tetap tampil otomatis sebagai banner kuning di dalam aplikasi."
                        : "Izinkan notifikasi agar muncul pemberitahuan otomatis di layar HP/Chrome saat ada jadwal daut besok."}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {permission === "default" && (
                <button
                  type="button"
                  onClick={onRequestPermission}
                  className="px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <BellRing className="w-4 h-4" />
                  Aktifkan Sekarang
                </button>
              )}
              {permission === "granted" && (
                <button
                  type="button"
                  onClick={onSendTestNotification}
                  className="px-3.5 py-2 rounded-xl bg-white border border-emerald-300 hover:bg-emerald-50 text-emerald-800 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Bell className="w-4 h-4" />
                  Tes Notifikasi
                </button>
              )}
            </div>
          </div>

          {testSentMessage && (
            <div className="text-xs font-semibold text-emerald-800 flex items-center gap-1.5 pt-1">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{testSentMessage}</span>
            </div>
          )}
        </div>

        {/* Bagian Utama: Pengingat H-1 (Besok) */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="px-2.5 py-0.5 rounded-lg bg-amber-500 text-white text-xs font-extrabold">
                H-1 (BESOK)
              </span>
              <span className="text-sm font-extrabold text-[#14261c]">
                {data?.tomorrow ? formatTanggalIndo(data.tomorrow) : "Besok"}
              </span>
            </div>
            <span className="text-xs font-bold text-[#4a5e52] tabular-nums">
              {h1List.length} jadwal • {formatPatok(data?.summary.patok_h1 || 0)}
            </span>
          </div>

          {h1List.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#cddbc5] p-4 text-center text-xs text-[#586e60]">
              Tidak ada jadwal daut untuk besok (H-1).
            </div>
          ) : (
            <div className="space-y-2">
              {h1List.map((o) => (
                <div
                  key={o.id}
                  className="rounded-xl border border-amber-300 bg-amber-50/70 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-extrabold text-sm text-[#14261c]">
                        {o.nama_pembeli}
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-900 text-xs font-bold tabular-nums">
                        {formatJumlahPesanan(o.satuan_pilihan, o.jumlah_patok, o.jumlah_bijian)}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-bold ${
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
                    <div className="text-xs text-[#3a5042] flex flex-wrap items-center gap-x-3 gap-y-0.5">
                      <span className="inline-flex items-center gap-1">
                        <Scissors className="w-3.5 h-3.5 text-emerald-700" />
                        Benih <strong>{o.varietas}</strong>
                      </span>
                      {o.alamat && (
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5 text-emerald-700" />
                          {o.alamat}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Bagian Tambahan: Daut Hari Ini (jika ada yang belum didaut) */}
        {todayList.length > 0 && (
          <div className="space-y-2.5 pt-2 border-t border-[#e8efe3]">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="px-2.5 py-0.5 rounded-lg bg-rose-600 text-white text-xs font-extrabold">
                  HARI INI
                </span>
                <span className="text-sm font-extrabold text-[#14261c]">
                  Belum Didaut ({data?.today ? formatTanggalIndo(data.today, true) : "Hari Ini"})
                </span>
              </div>
              <span className="text-xs font-bold text-rose-700 tabular-nums">
                {todayList.length} jadwal • {formatPatok(data?.summary.patok_hari_ini || 0)}
              </span>
            </div>
            <div className="space-y-2">
              {todayList.map((o) => (
                <div
                  key={o.id}
                  className="rounded-xl border border-rose-200 bg-rose-50/60 p-3 text-xs flex flex-wrap items-center justify-between gap-2"
                >
                  <div>
                    <strong className="text-[#14261c]">{o.nama_pembeli}</strong> • Benih{" "}
                    <strong>{o.varietas}</strong>
                  </div>
                  <span className="font-bold text-emerald-800 tabular-nums">
                    {formatJumlahPesanan(o.satuan_pilihan, o.jumlah_patok, o.jumlah_bijian)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Footer CTA */}
        <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-[#e8efe3]">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-[#d6e1cf] text-sm font-semibold text-[#3a5042] hover:bg-slate-50 cursor-pointer"
          >
            Tutup
          </button>
          <Link
            href="/jadwal?range=besok"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-bold inline-flex items-center gap-1.5"
          >
            Lihat Jadwal Besok
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </div>
    </Modal>
  );
}
