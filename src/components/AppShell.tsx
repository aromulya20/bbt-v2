"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ArrowRight,
  BarChart3,
  Bell,
  BellRing,
  CalendarClock,
  Database,
  LayoutDashboard,
  LogOut,
  RefreshCw,
  ShoppingBag,
  Sprout,
  AlertTriangle,
  CheckCircle2,
  Type,
  User,
  X,
} from "lucide-react";
import { authClient } from "@/lib/auth-client";
import { formatJumlahPesanan, formatPatok, formatTanggalIndo } from "@/lib/format";
import { DautNotifModal, type NotifikasiData } from "@/components/DautNotifModal";

type FontScale = "normal" | "besar" | "ekstra";
const FONT_SCALE_KEY = "sipadi_font_scale";

const FONT_SCALE_OPTIONS: Array<{ key: FontScale; label: string; short: string }> = [
  { key: "normal", label: "Normal", short: "A" },
  { key: "besar", label: "Besar", short: "A+" },
  { key: "ekstra", label: "Ekstra", short: "A++" },
];

const NAV_ITEMS = [
  { href: "/", label: "Dashboard", shortLabel: "Beranda", icon: LayoutDashboard },
  { href: "/tebar", label: "Tebar Benih", shortLabel: "Tebar", icon: Sprout },
  { href: "/pesanan", label: "Pesanan", shortLabel: "Pesanan", icon: ShoppingBag },
  { href: "/jadwal", label: "Jadwal Daut & Kirim", shortLabel: "Jadwal", icon: CalendarClock },
  { href: "/laporan", label: "Laporan Penghasilan", shortLabel: "Laporan", icon: BarChart3 },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const isAuthPage = pathname === "/login";

  const { data: session, isPending: sessionPending } = authClient.useSession();
  const [signingOut, setSigningOut] = useState(false);
  const [fontScale, setFontScale] = useState<FontScale>("besar");

  const [notifData, setNotifData] = useState<NotifikasiData | null>(null);
  const [notifOpen, setNotifOpen] = useState(false);
  const [bannerDismissedKey, setBannerDismissedKey] = useState<string | null>(null);
  const [notifPermission, setNotifPermission] = useState<NotificationPermission | "unsupported">(
    "default"
  );
  const [testSentMessage, setTestSentMessage] = useState<string | null>(null);

  const applyFontScale = (scale: FontScale) => {
    setFontScale(scale);
    if (typeof document !== "undefined") {
      document.documentElement.setAttribute("data-font-scale", scale);
    }
    try {
      window.localStorage.setItem(FONT_SCALE_KEY, scale);
    } catch {
      // ignore storage errors
    }
  };

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(FONT_SCALE_KEY) as FontScale | null;
      if (saved === "normal" || saved === "besar" || saved === "ekstra") {
        setFontScale(saved);
        document.documentElement.setAttribute("data-font-scale", saved);
        return;
      }
    } catch {
      // ignore
    }
    document.documentElement.setAttribute("data-font-scale", "besar");
  }, []);

  const cycleFontScale = () => {
    const order: FontScale[] = ["normal", "besar", "ekstra"];
    const next = order[(order.indexOf(fontScale) + 1) % order.length];
    applyFontScale(next);
  };

  const [dbState, setDbState] = useState<{
    checked: boolean;
    ok: boolean;
    initialized: boolean;
    dialect?: "postgres" | "mysql";
    error?: string;
  }>({ checked: false, ok: true, initialized: true });
  const [settingUp, setSettingUp] = useState(false);
  const [setupMessage, setSetupMessage] = useState<string | null>(null);

  const dbLabel =
    dbState.dialect === "postgres"
      ? "PostgreSQL"
      : dbState.dialect === "mysql"
        ? "MySQL"
        : "Database";

  const checkHealth = async () => {
    try {
      const res = await fetch("/api/health", { cache: "no-store" });
      const data = await res.json();
      setDbState({
        checked: true,
        ok: Boolean(data.ok),
        initialized: Boolean(data.initialized),
        dialect: data.dialect,
        error: data.error,
      });
    } catch {
      setDbState({
        checked: true,
        ok: false,
        initialized: false,
        error: "Gagal menghubungi server API.",
      });
    }
  };

  const showSystemNotification = useCallback(
    async (title: string, body: string, tag: string, url = "/jadwal?range=besok") => {
      if (typeof window === "undefined" || !("Notification" in window)) return false;
      if (Notification.permission !== "granted") return false;

      const options: NotificationOptions = {
        body,
        icon: "/icon-192.png",
        badge: "/favicon-32x32.png",
        tag,
        data: { url },
      };

      try {
        if ("serviceWorker" in navigator) {
          const reg = await navigator.serviceWorker.ready;
          if (reg && "showNotification" in reg) {
            await reg.showNotification(title, options);
            return true;
          }
        }
      } catch {
        // fallback ke Notification langsung
      }

      try {
        const n = new Notification(title, options);
        n.onclick = () => {
          window.focus();
          router.push(url);
          n.close();
        };
        return true;
      } catch {
        return false;
      }
    },
    [router]
  );

  const checkNotifications = useCallback(async () => {
    try {
      const res = await fetch("/api/notifikasi", { cache: "no-store" });
      if (!res.ok) return;
      const data: NotifikasiData = await res.json();
      setNotifData(data);

      // Kirim notifikasi sistem Chrome otomatis sekali per hari/kombinasi jadwal H-1
      if (data.h1.length > 0 && typeof window !== "undefined" && "Notification" in window) {
        const idsKey = data.h1
          .map((o) => o.id)
          .sort((a, b) => a - b)
          .join(",");
        const sentKey = `sipadi_notif_h1_sent_${data.tomorrow}_${idsKey}`;
        let alreadySent = false;
        try {
          alreadySent = window.localStorage.getItem(sentKey) === "1";
        } catch {
          alreadySent = false;
        }

        if (Notification.permission === "granted" && !alreadySent) {
          const preview = data.h1
            .slice(0, 3)
            .map(
              (o) =>
                `${o.nama_pembeli} (${formatJumlahPesanan(o.satuan_pilihan, o.jumlah_patok, o.jumlah_bijian)} ${o.varietas || ""})`
            )
            .join(", ");
          const more = data.h1.length > 3 ? ` +${data.h1.length - 3} lainnya` : "";
          const sent = await showSystemNotification(
            `Pengingat H-1: ${data.h1.length} Jadwal Daut Besok`,
            `Besok (${formatTanggalIndo(data.tomorrow, true)}): ${preview}${more} • Total ${formatPatok(data.summary.patok_h1)}`,
            `sipadi-h1-${data.tomorrow}`,
            "/jadwal?range=besok"
          );
          if (sent) {
            try {
              window.localStorage.setItem(sentKey, "1");
            } catch {
              // ignore
            }
          }
        }
      }
    } catch {
      // ignore background notification check errors
    }
  }, [showSystemNotification]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!("Notification" in window)) {
      setNotifPermission("unsupported");
    } else {
      setNotifPermission(Notification.permission);
    }

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }
  }, []);

  useEffect(() => {
    if (!isAuthPage) {
      checkHealth();
    }
  }, [isAuthPage]);

  useEffect(() => {
    if (isAuthPage || !session?.user) return;
    checkNotifications();

    const interval = window.setInterval(checkNotifications, 5 * 60 * 1000);
    const onVisible = () => {
      if (document.visibilityState === "visible") {
        checkNotifications();
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [isAuthPage, session?.user, pathname, checkNotifications]);

  const h1Fingerprint =
    notifData && notifData.h1.length > 0
      ? `sipadi_h1_dismiss_${notifData.tomorrow}_${notifData.h1
          .map((o) => o.id)
          .sort((a, b) => a - b)
          .join(",")}`
      : null;

  useEffect(() => {
    if (!h1Fingerprint || typeof window === "undefined") {
      setBannerDismissedKey(null);
      return;
    }
    try {
      if (window.localStorage.getItem(h1Fingerprint) === "1") {
        setBannerDismissedKey(h1Fingerprint);
      } else {
        setBannerDismissedKey(null);
      }
    } catch {
      setBannerDismissedKey(null);
    }
  }, [h1Fingerprint]);

  const handleDismissH1Banner = () => {
    if (!h1Fingerprint) return;
    setBannerDismissedKey(h1Fingerprint);
    try {
      window.localStorage.setItem(h1Fingerprint, "1");
    } catch {
      // ignore
    }
  };

  const handleRequestNotifPermission = async () => {
    if (typeof window === "undefined" || !("Notification" in window)) return;
    setTestSentMessage(null);
    const result = await Notification.requestPermission();
    setNotifPermission(result);
    if (result === "granted") {
      if (notifData && notifData.h1.length > 0) {
        const preview = notifData.h1
          .slice(0, 3)
          .map((o) => `${o.nama_pembeli} (${o.varietas || ""})`)
          .join(", ");
        await showSystemNotification(
          `Pengingat H-1: ${notifData.h1.length} Jadwal Daut Besok`,
          `Besok (${formatTanggalIndo(notifData.tomorrow, true)}): ${preview} • Total ${formatPatok(notifData.summary.patok_h1)}`,
          `sipadi-h1-${notifData.tomorrow}`,
          "/jadwal?range=besok"
        );
        setTestSentMessage("Notifikasi aktif! Pengingat jadwal daut besok sudah dikirim.");
      } else {
        await showSystemNotification(
          "Notifikasi H-1 SiPadi Aktif",
          "Pengingat otomatis akan muncul setiap ada jadwal daut untuk besok (H-1).",
          "sipadi-h1-ready",
          "/jadwal?range=besok"
        );
        setTestSentMessage("Notifikasi aktif! Saat ini belum ada jadwal daut untuk besok.");
      }
    }
  };

  const handleSendTestNotification = async () => {
    setTestSentMessage(null);
    if (notifData && notifData.h1.length > 0) {
      const preview = notifData.h1
        .slice(0, 3)
        .map((o) => `${o.nama_pembeli} (${o.varietas || ""})`)
        .join(", ");
      await showSystemNotification(
        `Pengingat H-1: ${notifData.h1.length} Jadwal Daut Besok`,
        `Besok (${formatTanggalIndo(notifData.tomorrow, true)}): ${preview} • Total ${formatPatok(notifData.summary.patok_h1)}`,
        `sipadi-h1-test-${Date.now()}`,
        "/jadwal?range=besok"
      );
      setTestSentMessage("Notifikasi H-1 jadwal daut besok berhasil dikirim.");
    } else {
      await showSystemNotification(
        "Tes Notifikasi H-1 SiPadi",
        "Notifikasi berjalan normal. Jika ada jadwal daut besok (H-1), pengingat akan otomatis tampil.",
        `sipadi-h1-test-${Date.now()}`,
        "/jadwal?range=besok"
      );
      setTestSentMessage("Tes notifikasi berhasil dikirim ke Chrome/HP Anda.");
    }
  };

  const totalNotifCount = (notifData?.summary.count_h1 || 0) + (notifData?.summary.count_hari_ini || 0);
  const showH1Banner = Boolean(
    notifData && notifData.h1.length > 0 && h1Fingerprint && bannerDismissedKey !== h1Fingerprint
  );

  useEffect(() => {
    if (!isAuthPage && !sessionPending && !session?.user) {
      router.replace("/login");
    }
  }, [isAuthPage, sessionPending, session, router]);

  const handleInitTables = async () => {
    setSettingUp(true);
    setSetupMessage(null);
    try {
      const res = await fetch("/api/setup", { method: "POST" });
      const data = await res.json();
      if (res.ok && data.ok) {
        setSetupMessage(`Tabel ${dbLabel} berhasil dibuat! Memuat ulang halaman...`);
        await checkHealth();
        window.location.reload();
      } else {
        setSetupMessage(data.error || "Gagal menginisialisasi tabel.");
      }
    } catch {
      setSetupMessage("Gagal menjalankan inisialisasi tabel.");
    } finally {
      setSettingUp(false);
    }
  };

  const handleLogout = async () => {
    setSigningOut(true);
    try {
      await authClient.signOut();
      router.replace("/login");
      router.refresh();
    } finally {
      setSigningOut(false);
    }
  };

  if (isAuthPage) {
    return <>{children}</>;
  }

  return (
    <div className="min-h-screen flex flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside className="no-print hidden lg:flex lg:flex-col lg:w-72 lg:fixed lg:inset-y-0 bg-[#0f3d26] text-white border-r border-emerald-950/40 z-30">
        <div className="px-5 py-5 border-b border-white/10 flex items-center gap-3">
          <img
            src="/icon.svg"
            alt="Logo SiPadi"
            width={42}
            height={42}
            className="w-10 h-10 rounded-xl shadow-xs shrink-0"
          />
          <div className="min-w-0">
            <div className="font-bold text-lg leading-tight tracking-tight">SiPadi</div>
            <div className="text-xs text-emerald-200/80 truncate">Stok & Pesanan Benih</div>
          </div>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                  active
                    ? "bg-emerald-500/20 text-white border border-emerald-400/30 shadow-xs"
                    : "text-emerald-100/75 hover:bg-white/5 hover:text-white"
                }`}
              >
                <Icon
                  className={`w-4 h-4 shrink-0 ${active ? "text-emerald-300" : "text-emerald-200/70"}`}
                />
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="p-4 border-t border-white/10 space-y-3">
          {/* Tombol Notifikasi H-1 Daut */}
          <button
            type="button"
            onClick={() => {
              setTestSentMessage(null);
              setNotifOpen(true);
            }}
            className={`w-full rounded-xl border px-3.5 py-2.5 text-xs font-bold flex items-center justify-between gap-2 transition-colors cursor-pointer ${
              totalNotifCount > 0
                ? "bg-amber-500/20 border-amber-400/50 text-amber-100 hover:bg-amber-500/30"
                : "bg-white/5 border-white/10 text-emerald-100/85 hover:bg-white/10"
            }`}
          >
            <span className="inline-flex items-center gap-2">
              {totalNotifCount > 0 ? (
                <BellRing className="w-4 h-4 text-amber-300" />
              ) : (
                <Bell className="w-4 h-4 text-emerald-300" />
              )}
              Pengingat H-1 Daut
            </span>
            {totalNotifCount > 0 ? (
              <span className="px-2 py-0.5 rounded-full bg-amber-500 text-white text-xs font-extrabold tabular-nums">
                {totalNotifCount}
              </span>
            ) : (
              <span className="text-emerald-200/70">0</span>
            )}
          </button>

          {/* Pilihan Ukuran Huruf */}
          <div className="rounded-xl bg-white/5 border border-white/10 px-3.5 py-2.5 text-xs space-y-2">
            <div className="flex items-center gap-1.5 text-emerald-100/85 font-semibold">
              <Type className="w-3.5 h-3.5" />
              Ukuran Huruf
            </div>
            <div className="grid grid-cols-3 gap-1">
              {FONT_SCALE_OPTIONS.map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => applyFontScale(opt.key)}
                  className={`py-1.5 px-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                    fontScale === opt.key
                      ? "bg-emerald-500 text-white"
                      : "bg-white/10 text-emerald-100 hover:bg-white/20"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* User Account & Logout */}
          {session?.user && (
            <div className="rounded-xl bg-white/5 border border-white/10 px-3.5 py-2.5 text-xs space-y-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-emerald-500/25 text-emerald-200 flex items-center justify-center shrink-0">
                  <User className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="font-semibold text-white truncate">{session.user.name}</div>
                  <div className="text-xs text-emerald-200/80 truncate">
                    {session.user.email}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={handleLogout}
                disabled={signingOut}
                className="w-full py-2 px-2.5 rounded-lg bg-white/10 hover:bg-rose-500/25 text-emerald-100 hover:text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60"
              >
                <LogOut className="w-4 h-4" />
                {signingOut ? "Keluar..." : "Keluar"}
              </button>
            </div>
          )}

          {/* DB Status */}
          <div className="rounded-xl bg-white/5 border border-white/10 px-3.5 py-3 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-emerald-100/85 font-medium">
                <Database className="w-4 h-4" />
                {dbLabel}
              </span>
              {dbState.checked ? (
                dbState.ok && dbState.initialized ? (
                  <span className="inline-flex items-center gap-1 text-emerald-300 font-semibold">
                    <span className="w-2 h-2 rounded-full bg-emerald-400" />
                    Aktif
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-amber-300 font-semibold">
                    <span className="w-2 h-2 rounded-full bg-amber-400" />
                    Setup
                  </span>
                )
              ) : (
                <span className="text-emerald-200/60">Cek...</span>
              )}
            </div>
          </div>
        </div>
      </aside>

      {/* Mobile Top Header */}
      <header className="no-print lg:hidden sticky top-0 z-30 bg-[#0f3d26] text-white px-4 py-3 flex items-center justify-between shadow-xs">
        <Link href="/" className="flex items-center gap-2.5">
          <img
            src="/icon.svg"
            alt="Logo SiPadi"
            width={36}
            height={36}
            className="w-9 h-9 rounded-lg shadow-xs shrink-0"
          />
          <div>
            <div className="font-bold text-base leading-none">SiPadi</div>
            <div className="text-xs text-emerald-200/85 mt-0.5">
              {session?.user?.name || "Manajemen Benih Padi"}
            </div>
          </div>
        </Link>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setTestSentMessage(null);
              setNotifOpen(true);
            }}
            aria-label="Pengingat H-1 Daut"
            className="relative p-2 rounded-lg bg-white/15 hover:bg-white/25 text-white cursor-pointer"
          >
            {totalNotifCount > 0 ? (
              <BellRing className="w-4 h-4 text-amber-300" />
            ) : (
              <Bell className="w-4 h-4" />
            )}
            {totalNotifCount > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-amber-500 text-white text-[11px] font-extrabold flex items-center justify-center tabular-nums">
                {totalNotifCount}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={cycleFontScale}
            title="Ubah ukuran huruf"
            className="px-2.5 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white text-xs font-extrabold cursor-pointer"
          >
            {FONT_SCALE_OPTIONS.find((o) => o.key === fontScale)?.short || "A+"}
          </button>
          {session?.user && (
            <button
              type="button"
              onClick={handleLogout}
              disabled={signingOut}
              aria-label="Keluar"
              className="p-2 rounded-lg bg-white/10 hover:bg-rose-500/30 text-emerald-100 cursor-pointer disabled:opacity-60"
            >
              <LogOut className="w-4 h-4" />
            </button>
          )}
        </div>
      </header>

      {/* Main Content */}
      <main className="print-full flex-1 lg:ml-72 pb-24 lg:pb-8 min-w-0">
        {/* Banner Pengingat H-1 Jadwal Daut Besok */}
        {showH1Banner && notifData && (
          <div className="no-print max-w-7xl mx-auto px-4 sm:px-6 pt-4">
            <div className="rounded-2xl border-2 border-amber-400 bg-amber-50 p-4 text-amber-950 shadow-xs">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="flex items-start gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-amber-500 text-white flex items-center justify-center shrink-0">
                    <BellRing className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2 py-0.5 rounded-md bg-amber-600 text-white text-xs font-extrabold">
                        PENGINGAT H-1
                      </span>
                      <span className="font-extrabold text-sm sm:text-base text-[#14261c]">
                        Ada {notifData.h1.length} Jadwal Daut Besok (
                        {formatTanggalIndo(notifData.tomorrow, true)})
                      </span>
                    </div>
                    <p className="text-xs sm:text-sm text-amber-950/90 mt-1">
                      {notifData.h1
                        .slice(0, 3)
                        .map(
                          (o) =>
                            `${o.nama_pembeli} (${formatJumlahPesanan(o.satuan_pilihan, o.jumlah_patok, o.jumlah_bijian)} ${o.varietas || ""})`
                        )
                        .join(" • ")}
                      {notifData.h1.length > 3 ? ` (+${notifData.h1.length - 3} lainnya)` : ""}
                      {" — "}
                      <strong>Total {formatPatok(notifData.summary.patok_h1)}</strong>
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {notifPermission === "default" && (
                    <button
                      type="button"
                      onClick={handleRequestNotifPermission}
                      className="px-3 py-2 rounded-xl bg-white border border-amber-400 hover:bg-amber-100 text-amber-950 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Bell className="w-3.5 h-3.5" />
                      Aktifkan Notif HP
                    </button>
                  )}
                  <Link
                    href="/jadwal?range=besok"
                    className="px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    Lihat Jadwal Besok
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                  <button
                    type="button"
                    onClick={handleDismissH1Banner}
                    aria-label="Tutup pengingat"
                    className="p-2 rounded-xl text-amber-900 hover:bg-amber-200/70 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {dbState.checked && (!dbState.ok || !dbState.initialized) && (
          <div className="no-print max-w-7xl mx-auto px-4 sm:px-6 pt-4">
            <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-amber-950 shadow-xs">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-3">
                  <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                  <div className="text-sm">
                    <div className="font-semibold">
                      {dbState.ok
                        ? `Tabel database ${dbLabel} belum diinisialisasi`
                        : `Koneksi ${dbLabel} belum siap`}
                    </div>
                    <p className="text-amber-800 mt-0.5 text-xs sm:text-sm">
                      {dbState.error ||
                        "Klik tombol di samping untuk membuat seluruh tabel aplikasi & login secara otomatis."}
                    </p>
                    {setupMessage && (
                      <p className="mt-1.5 text-xs font-medium flex items-center gap-1.5 text-emerald-800">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {setupMessage}
                      </p>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {dbState.ok && !dbState.initialized && (
                    <button
                      onClick={handleInitTables}
                      disabled={settingUp}
                      className="px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold transition-colors disabled:opacity-60 cursor-pointer"
                    >
                      {settingUp ? "Membuat Tabel..." : "Buat Tabel Sekarang"}
                    </button>
                  )}
                  <button
                    onClick={checkHealth}
                    className="px-3 py-2 rounded-xl bg-white border border-amber-300 hover:bg-amber-100 text-amber-900 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Cek Ulang
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-5 sm:py-6">{children}</div>
      </main>

      {/* Mobile Bottom Navigation */}
      <nav className="no-print lg:hidden fixed bottom-0 inset-x-0 bg-white border-t border-[#dfe8d9] z-30 shadow-[0_-4px_16px_rgba(0,0,0,0.05)]">
        <div className="grid grid-cols-5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex flex-col items-center justify-center py-2 px-1 text-[12px] font-semibold transition-colors ${
                  active ? "text-emerald-700 font-bold" : "text-slate-600"
                }`}
              >
                <div
                  className={`p-1.5 rounded-xl mb-0.5 ${
                    active ? "bg-emerald-100 text-emerald-700" : "text-slate-500"
                  }`}
                >
                  <Icon className="w-4 h-4" />
                </div>
                <span className="truncate max-w-full">{item.shortLabel}</span>
              </Link>
            );
          })}
        </div>
      </nav>

      <DautNotifModal
        open={notifOpen}
        onClose={() => setNotifOpen(false)}
        data={notifData}
        permission={notifPermission}
        onRequestPermission={handleRequestNotifPermission}
        onSendTestNotification={handleSendTestNotification}
        testSentMessage={testSentMessage}
      />
    </div>
  );
}
