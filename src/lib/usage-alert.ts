// Peringatan pemakaian tidak wajar (Tahap 3 #11, 5 Desember 2026). Dipakai di form Cek Stok
// (browser) dan notifikasi Super Admin (server), supaya aturannya satu.
//
// Pembanding: rata-rata pemakaian harian barang itu di outlet yang sama selama USAGE_WINDOW_DAYS
// hari sebelumnya, dihitung dari hari yang rekapnya terkirim (hari libur tidak dihitung; hari
// tanpa pemakaian dihitung 0). Hanya bila ada minimal USAGE_MIN_DAYS hari rekap. Pemakaian hari
// ini lebih dari UNUSUAL_USAGE_RATIO × rata-rata → diperingatkan. Pemakaian yang lebih sedikit tidak
// diperingatkan (sudah ditangkap peringatan "stok lebih"). ASUMSI: angka-angka ini menunggu client.
export const UNUSUAL_USAGE_RATIO = 2;
export const USAGE_WINDOW_DAYS = 7;
export const USAGE_MIN_DAYS = 3;

export function isUnusualUsage(usage: number, average: number | null | undefined) {
  if (!average || average <= 0 || !(usage > 0)) return false;
  return usage > UNUSUAL_USAGE_RATIO * average;
}
