import "server-only";

import type { UserContext } from "@/server/auth/current-user";
import type { Tx } from "@/server/db";
import { assertSuperAdmin } from "@/server/permissions";
import { fromDbDate, type DateKey } from "@/server/time";

// Data halaman master. Hanya Super Admin; semua angka dikirim sebagai teks desimal.

export type MasterItem = {
  id: number;
  code: string;
  name: string;
  categoryId: number;
  category: string;
  unit: string;
  status: string;
  hasMovements: boolean;
  currentPrice: { pricePerUnit: string; effectiveFrom: DateKey } | null;
  prices: { pricePerUnit: string; effectiveFrom: DateKey }[];
  warehouses: { warehouseId: number; name: string; minStock: string }[];
};

export async function getMasterItems(tx: Tx, user: UserContext, today: DateKey) {
  assertSuperAdmin(user);
  const [items, categories, warehouses, movementCounts] = await Promise.all([
    tx.item.findMany({
      where: { status: { in: ["active", "inactive"] } },
      orderBy: { code: "asc" },
      include: {
        category: { select: { name: true } },
        prices: { orderBy: { effectiveFrom: "desc" } },
        warehouseItems: {
          include: { warehouse: { select: { name: true } } },
          orderBy: { warehouseId: "asc" },
        },
      },
    }),
    tx.category.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
    tx.warehouse.findMany({
      orderBy: [{ type: "asc" }, { id: "asc" }],
      select: { id: true, name: true },
    }),
    tx.stockMovement.groupBy({ by: ["itemId"], _count: { _all: true } }),
  ]);
  const withMovements = new Set(movementCounts.map((row) => row.itemId));

  const rows: MasterItem[] = items.map((item) => {
    const prices = item.prices.map((price) => ({
      pricePerUnit: price.pricePerUnit.toString(),
      effectiveFrom: fromDbDate(price.effectiveFrom),
    }));
    return {
      id: item.id,
      code: item.code,
      name: item.name,
      categoryId: item.categoryId,
      category: item.category.name,
      unit: item.unit,
      status: item.status,
      hasMovements: withMovements.has(item.id),
      currentPrice: prices.find((price) => price.effectiveFrom <= today) ?? null,
      prices,
      warehouses: item.warehouseItems.map((entry) => ({
        warehouseId: entry.warehouseId,
        name: entry.warehouse.name,
        minStock: entry.minStock.toString(),
      })),
    };
  });
  return { items: rows, categories, warehouses };
}

export type MasterEmployee = {
  id: number;
  userId: number;
  name: string;
  email: string;
  warehouseId: number;
  outlet: string;
  position: string;
  type: "permanent" | "intern";
  startDate: DateKey;
  status: "active" | "inactive";
  mustChangePassword: boolean;
};

export async function getMasterEmployees(tx: Tx, user: UserContext) {
  assertSuperAdmin(user);
  const [employees, outlets] = await Promise.all([
    tx.employee.findMany({
      orderBy: [{ status: "asc" }, { name: "asc" }],
      include: {
        warehouse: { select: { name: true } },
        user: { select: { email: true, mustChangePassword: true } },
      },
    }),
    tx.warehouse.findMany({
      where: { type: "outlet" },
      orderBy: { id: "asc" },
      select: { id: true, name: true },
    }),
  ]);
  const rows: MasterEmployee[] = employees.map((employee) => ({
    id: employee.id,
    userId: employee.userId,
    name: employee.name,
    email: employee.user.email,
    warehouseId: employee.warehouseId,
    outlet: employee.warehouse.name,
    position: employee.position,
    type: employee.type,
    startDate: fromDbDate(employee.startDate),
    status: employee.status,
    mustChangePassword: employee.user.mustChangePassword,
  }));
  return { employees: rows, outlets };
}
