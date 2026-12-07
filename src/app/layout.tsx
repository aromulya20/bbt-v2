import type { Metadata, Viewport } from "next";
import "./globals.css";
import { AppShell } from "@/components/AppShell";

export const metadata: Metadata = {
  title: "SiPadi — Manajemen Stok & Pesanan Benih Padi",
  description:
    "Sistem manajemen stok benih padi responsif & ringan: pencatatan tebar, hitung umur bibit, pesanan patok/bijian & DP, jadwal daut & kirim, serta laporan penghasilan.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#15803d",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id">
      <body className="min-h-screen bg-[#f5f8f2] text-[#14261c]">
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}

