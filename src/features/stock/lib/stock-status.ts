import type { StockStatus } from "@/features/stock/types";

export function getStockStatus(quantity: number, minStock: number): StockStatus {
  if (quantity <= 0) return "out_of_stock";
  if (quantity < minStock) return "low_stock";
  return "in_stock";
}

// Istilah formal (keputusan pemilik 22 Okt): Tersedia, Stok Rendah (di bawah stok minimum), Habis.
export const stockStatusLabel: Record<StockStatus, string> = {
  in_stock: "Tersedia",
  low_stock: "Stok Rendah",
  out_of_stock: "Habis",
};
