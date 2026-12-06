import "server-only";

import { idleLevel, type IdleLevel } from "@/lib/idle-stock";
import type { UserContext } from "@/server/auth/current-user";
import type { Tx } from "@/server/db";
import type { SuperStockRow } from "@/server/dto/stock";
import { fromDbDate, toDbDate, type DateKey } from "@/server/time";

// Barang tidak bergerak per lokasi (Tahap 3 #13). "Keluar" = pemakaian (rekap harian outlet) dan
// kiriman keluar (Pusat ke outlet). Waste dan penyesuaian opname tidak dihitung sebagai keluar:
// barang yang hanya terbuang atau dibetulkan jumlahnya tetap tidak laku dipakai.
// Lama diam dihitung dari tanggal terakhir keluar; barang yang belum pernah keluar dihitung dari
// mutasi pertamanya di lokasi itu. Hanya barang yang stoknya masih ada.

const DAY_MS = 24 * 60 * 60 * 1000;

export type IdleStockRow = {
  itemId: number;
  code: string;
  name: string;
  category: string;
  unit: string;
  quantity: string;
  // Tanggal terakhir barang keluar; null bila belum pernah.
  lastOut: DateKey | null;
  days: number;
  level: IdleLevel;
  value: string | null;
};

export async function getIdleStock(
  tx: Tx,
  user: UserContext,
  warehouseId: number,
  today: DateKey,
  stock: SuperStockRow[],
): Promise<IdleStockRow[]> {
  if (user.role !== "super_admin") throw new Error("Hanya untuk Super Admin");
  const inStock = stock.filter((row) => Number(row.quantity) > 0);
  if (inStock.length === 0) return [];
  const todayDate = toDbDate(today);
  const dates = await tx.$queryRaw<{ item_id: number; last_out: Date | null; first_seen: Date }[]>`
    SELECT item_id,
           max(date) FILTER (WHERE type IN ('usage', 'shipment_out') AND quantity < 0) AS last_out,
           min(date) AS first_seen
    FROM stock_movements
    WHERE warehouse_id = ${warehouseId} AND date <= ${todayDate}
    GROUP BY item_id`;
  const byItem = new Map(dates.map((row) => [row.item_id, row]));
  const rows: IdleStockRow[] = [];
  for (const row of inStock) {
    const found = byItem.get(row.itemId);
    if (!found) continue;
    const since = found.last_out ?? found.first_seen;
    const days = Math.round((todayDate.getTime() - since.getTime()) / DAY_MS);
    const level = idleLevel(days);
    if (!level) continue;
    rows.push({
      itemId: row.itemId,
      code: row.code,
      name: row.name,
      category: row.category,
      unit: row.unit,
      quantity: row.quantity,
      lastOut: found.last_out ? fromDbDate(found.last_out) : null,
      days,
      level,
      value: row.value,
    });
  }
  // Yang paling lama diam di atas.
  return rows.sort((a, b) => b.days - a.days || a.name.localeCompare(b.name, "id"));
}
