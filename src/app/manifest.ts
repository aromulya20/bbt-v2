import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "SiPadi — Stok & Pesanan Benih Padi",
    short_name: "SiPadi",
    description:
      "Sistem manajemen stok benih padi: pencatatan tebar, umur bibit, pesanan, jadwal daut & kirim, serta laporan penghasilan.",
    start_url: "/",
    display: "standalone",
    background_color: "#f5f8f2",
    theme_color: "#0f3d26",
    lang: "id",
    icons: [
      {
        src: "/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icon-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}

