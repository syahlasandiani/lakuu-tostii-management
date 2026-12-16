import "server-only";

import type { UserContext } from "@/server/auth/current-user";
import type { Tx } from "@/server/db";
import { assertSuperAdmin } from "@/server/permissions";
import { warehousesWithoutOpening } from "@/server/services/counts";

// Data halaman "Atur stok awal": gudang yang belum punya stok awal dan barang terdaftarnya.
export async function getOpeningStockForm(tx: Tx, user: UserContext, warehouseId?: number) {
  assertSuperAdmin(user);
  const warehouses = await warehousesWithoutOpening(tx);
  const active = warehouses.find((warehouse) => warehouse.id === warehouseId) ?? warehouses[0];
  if (!active) return { warehouses, active: null, items: [] };
  const registered = await tx.warehouseItem.findMany({
    where: { warehouseId: active.id, item: { status: "active" } },
    select: {
      item: {
        select: {
          id: true,
          code: true,
          name: true,
          unit: true,
          category: { select: { name: true } },
        },
      },
    },
    orderBy: { item: { code: "asc" } },
  });
  return {
    warehouses,
    active,
    items: registered.map(({ item }) => ({
      itemId: item.id,
      code: item.code,
      name: item.name,
      unit: item.unit,
      category: item.category.name,
    })),
  };
}

export type OpeningStockForm = Awaited<ReturnType<typeof getOpeningStockForm>>;
