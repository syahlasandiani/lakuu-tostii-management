// Barang tidak bergerak (Tahap 3 #13), dipakai server dan tampilan.
// "Lambat" bila tidak ada barang keluar lebih dari 14 hari (asumsi, praktik umum F&B). "Mati" bila
// lebih dari 6 bulan (180 hari; keputusan client 6 Desember 2026: barangnya pasti sudah kedaluwarsa).
export const SLOW_MOVING_DAYS = 14;
export const DEAD_STOCK_DAYS = 180;

export type IdleLevel = "slow" | "dead";

export function idleLevel(days: number): IdleLevel | null {
  if (days > DEAD_STOCK_DAYS) return "dead";
  if (days > SLOW_MOVING_DAYS) return "slow";
  return null;
}

// Batas mati dalam bulan untuk tampilan ("6 bulan").
export const DEAD_STOCK_MONTHS = DEAD_STOCK_DAYS / 30;
