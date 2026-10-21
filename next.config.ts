import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  experimental: {
    // Foto nota dikirim lewat Server Action. Gambar sudah diperkecil di browser (sekitar 1 MB per
    // foto), jadi 15 MB cukup untuk beberapa nota sekaligus.
    serverActions: { bodySizeLimit: "15mb" },
  },
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  allowedDevOrigins: ["192.168.1.2"],
  // Tombol indikator Next (hanya saat pengembangan) dipindah ke kanan supaya tidak menutupi
  // profil di pojok kiri bawah sidebar.
  devIndicators: { position: "bottom-right" },
  // Halaman pertama adalah login. Setelah login tersedia, pengguna yang sudah masuk
  // diarahkan ke Dashboard.
  async redirects() {
    return [{ source: "/", destination: "/login", permanent: false }];
  },
};

export default nextConfig;
