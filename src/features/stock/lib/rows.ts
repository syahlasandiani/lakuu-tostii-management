import { getStockStatus } from "@/features/stock/lib/stock-status";
import type { StockRow } from "@/features/stock/types";
import type { OutletStockRow, SuperStockRow } from "@/server/dto/stock";

// Data dari server memakai teks desimal; untuk tampilan diubah ke angka.
export function toStockRows(rows: (OutletStockRow | SuperStockRow)[]): StockRow[] {
  return rows.map((row) => {
    const quantity = Number(row.quantity);
    const minStock = Number(row.minStock);
    return {
      itemId: row.itemId,
      code: row.code,
      name: row.name,
      category: row.category,
      baseUnit: row.unit,
      quantity,
      minStock,
      status: getStockStatus(quantity, minStock),
      value: "value" in row && row.value !== null ? Number(row.value) : null,
    };
  });
}
