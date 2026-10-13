import type { StockStatus } from "@/features/stock/types";

export function getStockStatus(quantity: number, minStock: number): StockStatus {
  if (quantity <= 0) return "out_of_stock";
  if (quantity < minStock) return "low_stock";
  return "in_stock";
}

export const stockStatusLabel: Record<StockStatus, string> = {
  in_stock: "Tersedia",
  low_stock: "Stok rendah",
  out_of_stock: "Habis",
};
