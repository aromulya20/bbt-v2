"use client";

import React, { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  Eye,
  EyeOff,
  Lock,
  LogIn,
  Mail,
  Sprout,
  User,
  UserPlus,
} from "lucide-react";
import { authClient } from "@/lib/auth-client";

function LoginFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextRaw = searchParams.get("next") || "/";
  const nextPath = nextRaw.startsWith("/") && !nextRaw.startsWith("//") ? nextRaw : "/";

  const { data: session, isPending: sessionLoading } = authClient.useSession();

  const [mode, setMode] = useState<"login" | "register">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const [dbState, setDbState] = useState<{
    checked: boolean;
    ok: boolean;
    initialized: boolean;
    dialect?: string;
    error?: string;
  }>({ checked: false, ok: true, initialized: true });
  const [settingUp, setSettingUp] = useState(false);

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
        error: "Gagal memeriksa status database.",
      });
    }
  };

  useEffect(() => {
    checkHealth();
  }, []);

  useEffect(() => {
    if (!sessionLoading && session?.user) {
      router.replace(nextPath);
    }
  }, [session, sessionLoading, router, nextPath]);

  const handleInitTables = async () => {
    setSettingUp(true);
    setError(null);
    setInfo(null);
    try {
      const res = await fetch("/api/setup", { method: "POST" });
      const data = await res.json();
      if (res.ok && data.ok) {
        setInfo(data.message || "Tabel database berhasil diinisialisasi. Silakan daftar atau masuk.");
        await checkHealth();
      } else {
        setError(data.error || "Gagal membuat tabel database.");
      }
    } catch {
      setError("Gagal menghubungi endpoint setup database.");
    } finally {
      setSettingUp(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);

    if (mode === "register") {
      if (!name.trim()) {
        setError("Nama lengkap wajib diisi.");
        return;
      }
      if (password.length < 6) {
        setError("Password minimal 6 karakter.");
        return;
      }
      if (password !== confirmPassword) {
        setError("Konfirmasi password tidak cocok.");
        return;
      }
    }

    setSubmitting(true);
    try {
      if (mode === "login") {
        const res = await authClient.signIn.email({
          email: email.trim().toLowerCase(),
          password,
        });
        if (res.error) {
          setError(
            res.error.message === "Invalid email or password"
              ? "Email atau password salah."
              : res.error.message || "Gagal masuk. Periksa email dan password Anda."
          );
          return;
        }
      } else {
        const res = await authClient.signUp.email({
          name: name.trim(),
          email: email.trim().toLowerCase(),
          password,
        });
        if (res.error) {
          setError(
            res.error.message?.toLowerCase().includes("already exists")
              ? "Email ini sudah terdaftar. Silakan masuk menggunakan tab Masuk."
              : res.error.message || "Gagal mendaftarkan akun."
          );
          return;
        }
      }

      router.replace(nextPath);
      router.refresh();
    } catch {
      setError("Terjadi kesalahan jaringan saat menghubungi server login.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#f5f8f2] flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-md space-y-4">
        {/* Brand Header */}
        <div className="text-center space-y-2">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-[#0f3d26] text-emerald-300 flex items-center justify-center shadow-sm">
            <Sprout className="w-7 h-7" />
          </div>
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-[#14261c]">SiPadi</h1>
            <p className="text-xs sm:text-sm text-[#586e60]">
              Sistem Manajemen Stok & Pesanan Benih Padi
            </p>
          </div>
        </div>

        {/* Database Setup Banner jika tabel auth belum ada */}
        {dbState.checked && (!dbState.ok || !dbState.initialized) && (
          <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-amber-950 shadow-2xs space-y-2.5">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <div className="text-xs sm:text-sm">
                <div className="font-bold">
                  {dbState.ok
                    ? "Tabel database & login belum diinisialisasi"
                    : "Koneksi database belum siap"}
                </div>
                <p className="text-amber-800 mt-0.5 text-xs">
                  {dbState.error ||
                    "Klik tombol di bawah untuk membuat seluruh tabel aplikasi & akun secara otomatis (1 klik)."}
                </p>
              </div>
            </div>
            {dbState.ok && !dbState.initialized && (
              <button
                type="button"
                onClick={handleInitTables}
                disabled={settingUp}
                className="w-full py-2 px-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-60 cursor-pointer"
              >
                <Database className="w-3.5 h-3.5" />
                {settingUp ? "Membuat Tabel..." : "Buat Tabel Database Sekarang"}
              </button>
            )}
          </div>
        )}

        {/* Auth Card */}
        <div className="rounded-2xl bg-white border border-[#dfe9d8] p-5 sm:p-6 shadow-xs space-y-5">
          {/* Tabs */}
          <div className="grid grid-cols-2 gap-1.5 bg-[#f2f6ef] p-1 rounded-xl">
            <button
              type="button"
              onClick={() => {
                setMode("login");
                setError(null);
              }}
              className={`py-2 rounded-lg text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                mode === "login"
                  ? "bg-emerald-700 text-white shadow-2xs"
                  : "text-[#4a5e52] hover:text-[#14261c]"
              }`}
            >
              <LogIn className="w-4 h-4" />
              Masuk
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("register");
                setError(null);
              }}
              className={`py-2 rounded-lg text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                mode === "register"
                  ? "bg-emerald-700 text-white shadow-2xs"
                  : "text-[#4a5e52] hover:text-[#14261c]"
              }`}
            >
              <UserPlus className="w-4 h-4" />
              Daftar Akun
            </button>
          </div>

          {info && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{info}</span>
            </div>
          )}

          {error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === "register" && (
              <div>
                <label className="block text-xs font-semibold text-[#2d4235] mb-1.5">
                  Nama Lengkap
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-[#73877a] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Contoh: Admin Mulya Tani"
                    className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-[#d6e1cf] bg-white text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-600"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-[#2d4235] mb-1.5">Email</label>
              <div className="relative">
                <Mail className="w-4 h-4 text-[#73877a] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="nama@email.com"
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-[#d6e1cf] bg-white text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-600"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#2d4235] mb-1.5">Password</label>
              <div className="relative">
                <Lock className="w-4 h-4 text-[#73877a] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type={showPassword ? "text" : "password"}
                  required
                  minLength={6}
                  autoComplete={mode === "login" ? "current-password" : "new-password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimal 6 karakter"
                  className="w-full pl-10 pr-10 py-2.5 rounded-xl border border-[#d6e1cf] bg-white text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-600"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label="Tampilkan atau sembunyikan password"
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#6b7f72] hover:text-[#14261c] cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {mode === "register" && (
              <div>
                <label className="block text-xs font-semibold text-[#2d4235] mb-1.5">
                  Konfirmasi Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[#73877a] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type={showPassword ? "text" : "password"}
                    required
                    minLength={6}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Ulangi password"
                    className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-[#d6e1cf] bg-white text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-600"
                  />
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-bold shadow-xs disabled:opacity-60 inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              {mode === "login" ? (
                <>
                  <LogIn className="w-4 h-4" />
                  {submitting ? "Memproses..." : "Masuk ke Dashboard"}
                </>
              ) : (
                <>
                  <UserPlus className="w-4 h-4" />
                  {submitting ? "Mendaftarkan..." : "Daftar & Masuk"}
                </>
              )}
            </button>
          </form>

          <p className="text-center text-xs text-[#667a6e]">
            {mode === "login" ? (
              <>
                Belum punya akun?{" "}
                <button
                  type="button"
                  onClick={() => {
                    setMode("register");
                    setError(null);
                  }}
                  className="font-bold text-emerald-700 hover:underline cursor-pointer"
                >
                  Daftar di sini
                </button>
              </>
            ) : (
              <>
                Sudah punya akun?{" "}
                <button
                  type="button"
                  onClick={() => {
                    setMode("login");
                    setError(null);
                  }}
                  className="font-bold text-emerald-700 hover:underline cursor-pointer"
                >
                  Masuk sekarang
                </button>
              </>
            )}
          </p>
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#f5f8f2] flex items-center justify-center text-sm text-[#586e60]">
          Memuat halaman login...
        </div>
      }
    >
      <LoginFormContent />
    </Suspense>
  );
}

