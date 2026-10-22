import type { StockStatus } from "@/features/stock/types";

export function getStockStatus(quantity: number, minStock: number): StockStatus {
  if (quantity <= 0) return "out_of_stock";
  if (quantity < minStock) return "low_stock";
  return "in_stock";
}

// Label sesuai spesifikasi 5.3: Aman dan Menipis (di bawah stok minimum), ditambah Habis.
export const stockStatusLabel: Record<StockStatus, string> = {
  in_stock: "Aman",
  low_stock: "Menipis",
  out_of_stock: "Habis",
};
