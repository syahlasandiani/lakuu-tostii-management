// Barang tidak bergerak (Tahap 3 #13), dipakai server dan tampilan.
// ASUMSI (menunggu client): "lambat" bila tidak ada barang keluar lebih dari 14 hari, "mati" bila
// lebih dari 30 hari.
export const SLOW_MOVING_DAYS = 14;
export const DEAD_STOCK_DAYS = 30;

export type IdleLevel = "slow" | "dead";

export function idleLevel(days: number): IdleLevel | null {
  if (days > DEAD_STOCK_DAYS) return "dead";
  if (days > SLOW_MOVING_DAYS) return "slow";
  return null;
}
