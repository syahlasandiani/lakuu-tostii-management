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
    return [
      { source: "/", destination: "/login", permanent: false },
      // Alamat lama sebelum menu disusun ulang sesuai spesifikasi 21 Okt 2026, dan alamat modul
      // keuangan, absensi, dan gaji yang dihapus dari versi skripsi (hanya modul stok).
      ...[
        ["/super/purchases/:path*", "/super/stock/purchases/:path*"],
        ["/super/shipments/:path*", "/super/stock/shipments/:path*"],
        ["/super/master/employees/:path*", "/super/accounts"],
        ["/super/master/items/:path*", "/super/items/:path*"],
        ["/super/master/outlets", "/super/accounts"],
        ["/super/employees/:path*", "/super/accounts"],
        ["/super/finance/audit", "/super/audit"],
        ["/super/finance/:path*", "/super/dashboard"],
        ["/super/expenses", "/super/dashboard"],
        ["/super/profit-loss", "/super/dashboard"],
        ["/super/revenue", "/super/dashboard"],
        ["/super/reimbursements", "/super/dashboard"],
        ["/super/payroll", "/super/dashboard"],
        ["/super/stock/review", "/super/dashboard"],
        ["/outlet/stock", "/outlet/home"],
        ["/outlet/revenue", "/outlet/home"],
        ["/outlet/attendance", "/outlet/home"],
      ].map(([source, destination]) => ({ source, destination, permanent: false })),
      {
        source: "/super/daily",
        has: [{ type: "query", key: "warehouse", value: "(?<warehouse>\\d+)" }],
        destination: "/super/stock/correction/:warehouse",
        permanent: false,
      },
      { source: "/super/daily", destination: "/super/dashboard", permanent: false },
    ];
  },
};

export default nextConfig;
