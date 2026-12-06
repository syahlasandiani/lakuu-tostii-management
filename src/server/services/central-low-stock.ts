import "server-only";

import { Prisma } from "@/generated/prisma/client";
import type { Tx } from "@/server/db";
import { getStockLevels } from "@/server/services/stock";
import type { DateKey } from "@/server/time";

// Jumlah barang Gudang Pusat di bawah stok minimum, untuk lonceng notifikasi (perlu dibeli).
// Daftarnya dilihat di Stok Barang › Pusat dengan saringan Stok Rendah.
export async function countCentralLowStock(tx: Tx, today: DateKey) {
  const central = await tx.warehouse.findFirst({
    where: { type: "central" },
    select: { id: true },
  });
  if (!central) return { warehouseId: 0, count: 0 };
  const [registrations, levels] = await Promise.all([
    tx.warehouseItem.findMany({
      where: { warehouseId: central.id, item: { status: "active" }, minStock: { gt: 0 } },
      select: { itemId: true, minStock: true },
    }),
    getStockLevels(tx, central.id, today),
  ]);
  const count = registrations.filter((row) =>
    new Prisma.Decimal(levels.get(row.itemId) ?? 0).lessThan(row.minStock),
  ).length;
  return { warehouseId: central.id, count };
}
