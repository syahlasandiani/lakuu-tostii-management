import "server-only";

import type { Tx } from "@/server/db";
import { toDbDate, type DateKey } from "@/server/time";

// Stok = jumlah semua mutasi untuk barang dan gudang itu sampai akhir tanggal tertentu.
// Hasil berupa Map itemId -> jumlah dalam bentuk teks desimal (tanpa float).
export async function getStockLevels(tx: Tx, warehouseId: number, untilDate: DateKey) {
  const rows = await tx.stockMovement.groupBy({
    by: ["itemId"],
    where: { warehouseId, date: { lte: toDbDate(untilDate) } },
    _sum: { quantity: true },
  });
  return new Map(rows.map((row) => [row.itemId, row._sum.quantity?.toString() ?? "0"]));
}
