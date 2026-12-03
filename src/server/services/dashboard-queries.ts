import "server-only";

import { Prisma } from "@/generated/prisma/client";
import type { UserContext } from "@/server/auth/current-user";
import type { Tx } from "@/server/db";
import { assertSuperAdmin } from "@/server/permissions";
import { getStockLevels } from "@/server/services/stock";
import { fromDbDate, monthStartKey, previousDateKey, toDbDate, type DateKey } from "@/server/time";

export type DayReport = {
  count: "open" | "completed" | "holiday";
  countAt: string | null;
  // Laporan stok terkirim tanpa barang yang diisi.
  noChange: boolean;
};

// Dashboard Super Admin (spesifikasi 5.3): rekap stok outlet hari ini dan 7 hari terakhir, barang
// di bawah stok minimum, kiriman yang masih diantar, serta pembelian dan pengiriman bulan berjalan.
export async function getDashboard(tx: Tx, user: UserContext, today: DateKey) {
  assertSuperAdmin(user);
  const dates = [today];
  while (dates.length < 7) dates.push(previousDateKey(dates[dates.length - 1]));
  const from = toDbDate(dates[dates.length - 1]);

  const warehouses = await tx.warehouse.findMany({
    orderBy: [{ type: "asc" }, { id: "asc" }],
    select: { id: true, name: true, type: true },
  });
  const outlets = warehouses.filter((warehouse) => warehouse.type === "outlet");

  const sessions = await tx.countSession.findMany({
    where: { type: "daily", date: { gte: from } },
    select: { warehouseId: true, date: true, status: true, noChange: true, completedAt: true },
  });

  const reportOf = (warehouseId: number, date: DateKey): DayReport => {
    const session = sessions.find(
      (row) => row.warehouseId === warehouseId && fromDbDate(row.date) === date,
    );
    const holiday = session?.status === "holiday";
    return {
      count: holiday ? "holiday" : session ? "completed" : "open",
      countAt: session && !holiday ? session.completedAt.toISOString() : null,
      noChange: Boolean(session?.noChange),
    };
  };

  // Barang di bawah stok minimum per gudang (stok minimum 0 tidak dihitung).
  const lowStock = [];
  for (const warehouse of warehouses) {
    const [registered, levels] = [
      await tx.warehouseItem.findMany({
        where: { warehouseId: warehouse.id, item: { status: "active" }, minStock: { gt: 0 } },
        select: { itemId: true, minStock: true },
      }),
      await getStockLevels(tx, warehouse.id, today),
    ];
    const count = registered.filter((row) =>
      new Prisma.Decimal(levels.get(row.itemId) ?? 0).lessThan(row.minStock),
    ).length;
    lowStock.push({
      warehouseId: warehouse.id,
      name: warehouse.name,
      central: warehouse.type === "central",
      count,
    });
  }

  // Pembelian (total nota) dan pengiriman bulan berjalan, sampai hari ini.
  const monthRange = { gte: toDbDate(monthStartKey(today)), lte: toDbDate(today) };
  const [purchaseCount, purchaseSum, shipmentCount, inTransit] = await Promise.all([
    tx.purchase.count({ where: { date: monthRange } }),
    tx.purchaseReceipt.aggregate({
      where: { purchase: { date: monthRange } },
      _sum: { amount: true },
    }),
    tx.shipment.count({ where: { date: monthRange, status: { not: "cancelled" } } }),
    tx.shipment.count({ where: { status: { in: ["prepared", "in_transit"] } } }),
  ]);

  return {
    dates,
    outlets: outlets.map((outlet) => ({
      id: outlet.id,
      name: outlet.name,
      days: dates.map((date) => ({ date, ...reportOf(outlet.id, date) })),
    })),
    lowStock,
    month: {
      purchases: purchaseCount,
      purchaseTotal: purchaseSum._sum.amount?.toString() ?? "0",
      shipments: shipmentCount,
    },
    inTransit,
  };
}

export type Dashboard = Awaited<ReturnType<typeof getDashboard>>;
