import "server-only";

import { Prisma } from "@/generated/prisma/client";
import type { UserContext } from "@/server/auth/current-user";
import type { Tx } from "@/server/db";
import { assertSuperAdmin } from "@/server/permissions";
import { getPriceOn } from "@/server/services/prices";
import { getStockLevels } from "@/server/services/stock";
import { previousDateKey, toDbDate, type DateKey } from "@/server/time";

// Daftar belanja Gudang Pusat (min-max, keputusan 3 Desember 2026): barang yang stoknya di bawah
// stok minimum, dengan saran beli sampai stok maksimum (target Pusat). Tanpa maksimum, saran beli
// sampai minimum. Rata-rata keluar per minggu (kiriman ke outlet dan waste, 4 minggu terakhir)
// ditampilkan sebagai panduan, dan estimasi biaya memakai harga master hari ini.

const WEEKS = 4;

export type ShoppingRow = {
  itemId: number;
  code: string;
  name: string;
  category: string;
  unit: string;
  stock: string;
  minStock: string;
  targetStock: string | null;
  suggestion: string;
  weeklyOut: string;
  // Estimasi biaya saran beli menurut harga master; null bila barang belum berharga.
  estimate: string | null;
};

export async function getShoppingList(tx: Tx, user: UserContext, today: DateKey) {
  assertSuperAdmin(user);
  const central = await tx.warehouse.findFirstOrThrow({
    where: { type: "central" },
    select: { id: true },
  });
  let from = today;
  for (let day = 1; day < WEEKS * 7; day++) from = previousDateKey(from);

  const [registrations, levels, outgoing] = await Promise.all([
    tx.warehouseItem.findMany({
      where: { warehouseId: central.id, item: { status: "active" } },
      orderBy: { item: { name: "asc" } },
      select: {
        minStock: true,
        targetStock: true,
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
    }),
    getStockLevels(tx, central.id, today),
    tx.stockMovement.groupBy({
      by: ["itemId"],
      where: {
        warehouseId: central.id,
        type: { in: ["shipment_out", "waste"] },
        date: { gte: toDbDate(from), lte: toDbDate(today) },
      },
      _sum: { quantity: true },
    }),
  ]);
  const outById = new Map(
    outgoing.map((row) => [row.itemId, (row._sum.quantity ?? new Prisma.Decimal(0)).neg()]),
  );

  const rows: ShoppingRow[] = [];
  let total = new Prisma.Decimal(0);
  for (const { item, minStock, targetStock } of registrations) {
    const stock = new Prisma.Decimal(levels.get(item.id) ?? 0);
    if (!minStock.greaterThan(0) || !stock.lessThan(minStock)) continue;
    const suggestion = (targetStock ?? minStock).sub(stock);
    const price = await getPriceOn(tx, item.id, today);
    const estimate = price
      ? price.pricePerUnit.mul(suggestion).toDecimalPlaces(0, Prisma.Decimal.ROUND_HALF_UP)
      : null;
    if (estimate) total = total.add(estimate);
    rows.push({
      itemId: item.id,
      code: item.code,
      name: item.name,
      category: item.category.name,
      unit: item.unit,
      stock: stock.toString(),
      minStock: minStock.toString(),
      targetStock: targetStock?.toString() ?? null,
      suggestion: suggestion.toString(),
      weeklyOut: (outById.get(item.id) ?? new Prisma.Decimal(0))
        .div(WEEKS)
        .toDecimalPlaces(3)
        .toString(),
      estimate: estimate?.toFixed(0) ?? null,
    });
  }
  return {
    rows,
    total: total.toFixed(0),
    // Barang Pusat yang belum punya stok minimum, jadi belum bisa masuk daftar belanja.
    withoutMinimum: registrations.filter((row) => !row.minStock.greaterThan(0)).length,
  };
}

// Jumlah barang Pusat yang perlu dibeli, untuk lonceng notifikasi.
export async function countShoppingItems(tx: Tx, today: DateKey) {
  const central = await tx.warehouse.findFirst({
    where: { type: "central" },
    select: { id: true },
  });
  if (!central) return 0;
  const [registrations, levels] = await Promise.all([
    tx.warehouseItem.findMany({
      where: { warehouseId: central.id, item: { status: "active" }, minStock: { gt: 0 } },
      select: { itemId: true, minStock: true },
    }),
    getStockLevels(tx, central.id, today),
  ]);
  return registrations.filter((row) =>
    new Prisma.Decimal(levels.get(row.itemId) ?? 0).lessThan(row.minStock),
  ).length;
}
