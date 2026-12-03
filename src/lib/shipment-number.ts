import { toDateKey } from "@/lib/format";

// Nomor surat jalan, misalnya "SJ-2611-0002": tahun dan bulan saat kiriman dicatat (WIB), lalu
// nomor urut kiriman. Dibentuk dari data yang tidak pernah berubah (id dan waktu dicatat), jadi
// nomor di kertas yang sudah dicetak tetap cocok walaupun tanggal kirim diubah sebelum diterima.
export function shipmentNumber(id: number, createdAt: Date) {
  const key = toDateKey(createdAt);
  return `SJ-${key.slice(2, 4)}${key.slice(5, 7)}-${String(id).padStart(4, "0")}`;
}

// Nomor permintaan stok, misalnya "PS-2611-0003": dibentuk dengan cara yang sama.
export function requestNumber(id: number, createdAt: Date) {
  const key = toDateKey(createdAt);
  return `PS-${key.slice(2, 4)}${key.slice(5, 7)}-${String(id).padStart(4, "0")}`;
}
