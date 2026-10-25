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
  revenue: "open" | "submitted" | "holiday";
  revenueTotal: string | null;
};

// Dashboard Super Admin (spesifikasi 5.3): laporan outlet hari ini dan 7 hari terakhir, barang di
// bawah stok minimum, dan reimburse belum dibayar. Penyesuaian yang perlu ditinjau tetap dihitung
// walau tidak ditampilkan.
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
  const revenues = await tx.dailyRevenue.groupBy({
    by: ["warehouseId", "date"],
    where: { date: { gte: from } },
    _sum: { amount: true },
  });

  const reportOf = (warehouseId: number, date: DateKey): DayReport => {
    const session = sessions.find(
      (row) => row.warehouseId === warehouseId && fromDbDate(row.date) === date,
    );
    const revenue = revenues.find(
      (row) => row.warehouseId === warehouseId && fromDbDate(row.date) === date,
    );
    const holiday = session?.status === "holiday";
    return {
      count: holiday ? "holiday" : session ? "completed" : "open",
      countAt: session && !holiday ? session.completedAt.toISOString() : null,
      noChange: Boolean(session?.noChange),
      revenue: holiday ? "holiday" : revenue ? "submitted" : "open",
      revenueTotal: revenue?._sum.amount?.toString() ?? null,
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
    lowStock.push({ warehouseId: warehouse.id, name: warehouse.name, count });
  }

  // Reimburse belum dibayar: jumlah nominal nota pembelian bulan ini per orang yang membayar.
  const payers = await tx.user.findMany({
    where: { role: "super_admin" },
    orderBy: { id: "asc" },
    select: { id: true, name: true },
  });
  const unpaid = [];
  for (const payer of payers) {
    const sum = await tx.purchaseReceipt.aggregate({
      where: {
        purchase: {
          paidById: payer.id,
          reimbursementId: null,
          date: { gte: toDbDate(monthStartKey(today)), lte: toDbDate(today) },
        },
      },
      _sum: { amount: true },
    });
    unpaid.push({ name: payer.name, amount: sum._sum.amount?.toString() ?? "0" });
  }

  const needsReview = await tx.stockMovement.count({
    where: { needsReview: true, reviewedAt: null },
  });
  // Absen yang belum ditutup sebelum hari ini (lupa absen pulang); perlu dikoreksi Super Admin.
  const openAttendances = (
    await tx.attendance.findMany({
      where: { checkOutAt: null, date: { lt: toDbDate(today) } },
      orderBy: { date: "desc" },
      take: 20,
      select: { date: true, employee: { select: { id: true, name: true } } },
    })
  ).map((row) => ({
    employeeId: row.employee.id,
    name: row.employee.name,
    date: fromDbDate(row.date),
  }));

  return {
    dates,
    outlets: outlets.map((outlet) => ({
      id: outlet.id,
      name: outlet.name,
      days: dates.map((date) => ({ date, ...reportOf(outlet.id, date) })),
    })),
    lowStock,
    unpaid,
    needsReview,
    openAttendances,
  };
}

export type Dashboard = Awaited<ReturnType<typeof getDashboard>>;

// Total pemasukan semua outlet dari tanggal sampai tanggal (inklusif), untuk perbandingan dengan
// periode yang sama bulan lalu di Dashboard.
export async function revenueBetween(tx: Tx, user: UserContext, from: DateKey, to: DateKey) {
  assertSuperAdmin(user);
  const sum = await tx.dailyRevenue.aggregate({
    where: { date: { gte: toDbDate(from), lte: toDbDate(to) } },
    _sum: { amount: true },
  });
  return Number(sum._sum.amount ?? 0);
}
