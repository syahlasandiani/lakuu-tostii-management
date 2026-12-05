// Peringatan kenaikan harga (Tahap 2 #8, 5 Desember 2026). Dipakai di browser (form pembelian) dan
// di server (rincian pembelian, notifikasi), supaya aturannya satu.
//
// Pembanding: rata-rata tertimbang harga per satuan barang itu (total rupiah / total jumlah) dari
// pembelian lain dalam PRICE_AVERAGE_DAYS hari sampai tanggal pembelian. Peringatan muncul bila
// harga per satuan lebih dari PRICE_INCREASE_RATIO di atas rata-rata itu. Hanya kenaikan yang
// diperingatkan; harga turun tidak. ASUMSI: ambang 20% dan jendela 90 hari menunggu client.
export const PRICE_INCREASE_RATIO = 0.2;
export const PRICE_AVERAGE_DAYS = 90;

// Kenaikan sebagai pecahan (0,25 = naik 25%), atau null bila tidak perlu diperingatkan.
export function priceIncrease(unitPrice: number, average: number | null | undefined) {
  if (!average || average <= 0 || !(unitPrice > 0)) return null;
  const ratio = unitPrice / average - 1;
  // Pembulatan kecil supaya tepat 20% tidak ikut diperingatkan karena galat pecahan.
  return Math.round(ratio * 10_000) / 10_000 > PRICE_INCREASE_RATIO ? ratio : null;
}

export function formatIncrease(ratio: number) {
  return `${Math.round(ratio * 100)}%`;
}
