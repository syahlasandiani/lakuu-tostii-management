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
  // Tombol indikator Next (hanya saat pengembangan) disembunyikan: hurufnya Geist, bukan Inter.
  // Galat kompilasi dan runtime tetap muncul.
  devIndicators: false,
  // Halaman pertama adalah login. Setelah login tersedia, pengguna yang sudah masuk
  // diarahkan ke Dashboard.
  async redirects() {
    return [
      { source: "/", destination: "/login", permanent: false },
      // Alamat lama sebelum menu stok dan barang disusun ulang.
      ...[
        ["/super/purchases/:path*", "/super/stock/purchases/:path*"],
        ["/super/shipments/:path*", "/super/stock/shipments/:path*"],
        ["/super/master/items/:path*", "/super/items/:path*"],
        ["/super/items/import", "/super/items"],
        ["/super/stock/review", "/super/dashboard"],
        ["/outlet/stock", "/outlet/dashboard"],
        // Alamat lama sebelum nama route disamakan antarperan (28 Nov): satu jenis data memakai
        // nama yang sama di /super dan /outlet, bentuk jamak untuk kumpulan data.
        ["/outlet/home", "/outlet/dashboard"],
        ["/outlet/count", "/outlet/counts"],
        ["/super/stock/correction/:path*", "/super/stock/counts/:path*"],
        ["/surat-jalan/:id", "/delivery-notes/:id"],
      ].map(([source, destination]) => ({ source, destination, permanent: false })),
      // Pemakaian dulu tab di halaman Stok (?view=usage); sekarang submenu sendiri. Parameter
      // outlet dan bulan ikut terbawa.
      {
        source: "/super/stock",
        has: [{ type: "query", key: "view", value: "usage" }],
        destination: "/super/stock/usage",
        permanent: false,
      },
      {
        source: "/super/daily",
        has: [{ type: "query", key: "warehouse", value: "(?<warehouse>\\d+)" }],
        destination: "/super/stock/counts/:warehouse",
        permanent: false,
      },
      { source: "/super/daily", destination: "/super/dashboard", permanent: false },
    ];
  },
};

export default nextConfig;
