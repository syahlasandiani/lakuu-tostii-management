// Saran stok minimum dan target outlet (keputusan 6 Desember 2026, konsep par level gudang F&B).
// ASUMSI: angka hari bisa diubah setelah client mencoba.
//
//   rata-rata = pemakaian harian rata-rata 14 hari terakhir (hanya hari rekap; minimal 7 hari rekap)
//   stok minimum = rata-rata × 1 hari   (cadangan pengaman sampai kiriman berikutnya datang)
//   target       = rata-rata × 4 hari   (3 hari siklus kirim + 1 hari cadangan)
//
// Hasil dibulatkan ke atas supaya tidak kurang: pcs, gram, dan ml ke bilangan bulat; kg, liter, dan
// pack ke 1 angka desimal. Hanya saran; Super Admin tetap menentukan angkanya.
export const SUGGEST_WINDOW_DAYS = 14;
export const SUGGEST_MIN_RECAP_DAYS = 7;
export const SAFETY_DAYS = 1;
export const TARGET_DAYS = 4;

const WHOLE_UNITS = new Set(["pcs", "gram", "ml"]);

export function roundUpFor(unit: string, value: number) {
  const step = WHOLE_UNITS.has(unit) ? 1 : 10;
  // Pembulatan kecil dulu supaya galat pecahan biner (0,1 × 3) tidak menaikkan satu langkah.
  return Math.ceil(Number((value * step).toFixed(6))) / step;
}

export function suggestStockLevels(averageDaily: number, unit: string) {
  return {
    minStock: roundUpFor(unit, averageDaily * SAFETY_DAYS),
    targetStock: roundUpFor(unit, averageDaily * TARGET_DAYS),
  };
}
