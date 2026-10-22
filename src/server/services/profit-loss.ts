import "server-only";

import { Prisma, type ExpenseCategory } from "@/generated/prisma/client";
import type { UserContext } from "@/server/auth/current-user";
import type { Tx } from "@/server/db";
import { assertSuperAdmin } from "@/server/permissions";
import { computePayroll } from "@/server/services/payroll";
import { fromDbDate, monthFromParam, toDbDate } from "@/server/time";

// Laba rugi per outlet per bulan (spesifikasi 5.10, KF-40):
//   laba kotor  = pemasukan − bahan terpakai
//   laba bersih = laba kotor − gaji − insentif − operasional
// Bahan terpakai = mutasi "pemakaian" di outlet × harga master pada tanggal mutasinya, dibulatkan
// per baris. Penyesuaian, rusak, dan stok Pusat tidak masuk. Barang tanpa harga dinilai Rp0.

const D = (value: Prisma.Decimal | string | number) => new Prisma.Decimal(value);
const zero = () => new Prisma.Decimal(0);

export type ProfitLoss = {
  warehouseId: number;
  outlet: string;
  month: string;
  revenue: { cash: string; qris: string; other: string; total: string };
  materials: string;
  // Barang terpakai yang belum punya harga pada tanggalnya (dinilai Rp0).
  missingPrices: string[];
  grossProfit: string;
  wages: string;
  incentives: string;
  operating: { byCategory: Record<ExpenseCategory, string>; total: string };
  netProfit: string;
};

export async function computeProfitLoss(
  tx: Tx,
  user: UserContext,
  input: { warehouseId: number; month: string },
): Promise<ProfitLoss> {
  assertSuperAdmin(user);
  const { month, from, to } = monthFromParam(input.month);
  const range = { gte: toDbDate(from), lte: toDbDate(to) };
  const outlet = await tx.warehouse.findUniqueOrThrow({ where: { id: input.warehouseId } });

  const revenues = await tx.dailyRevenue.groupBy({
    by: ["source"],
    where: { warehouseId: outlet.id, date: range },
    _sum: { amount: true },
  });
  const revenueOf = (source: string) =>
    revenues.find((row) => row.source === source)?._sum.amount ?? zero();
  const cash = revenueOf("cash");
  const qris = revenueOf("qris");
  // Transfer dan online hanya ada di data lama, tetap dihitung sebagai pemasukan.
  const other = revenueOf("transfer").add(revenueOf("online"));
  const revenueTotal = cash.add(qris).add(other);

  const usages = await tx.stockMovement.findMany({
    where: { warehouseId: outlet.id, type: "usage", date: range },
    select: { itemId: true, date: true, quantity: true, item: { select: { name: true } } },
  });
  const itemIds = [...new Set(usages.map((row) => row.itemId))];
  const prices = await tx.itemPrice.findMany({
    where: { itemId: { in: itemIds }, effectiveFrom: { lte: toDbDate(to) } },
    orderBy: { effectiveFrom: "desc" },
  });
  let materials = zero();
  const missing = new Set<string>();
  for (const row of usages) {
    const price = prices.find(
      (candidate) => candidate.itemId === row.itemId && candidate.effectiveFrom <= row.date,
    );
    if (!price) {
      missing.add(row.item.name);
      continue;
    }
    materials = materials.add(price.pricePerUnit.mul(row.quantity.negated()).toDecimalPlaces(0));
  }

  const payroll = await computePayroll(tx, user, { from, to, warehouseId: outlet.id });
  const wages = payroll.reduce((sum, row) => sum.add(row.wage), zero());
  const incentives = payroll.reduce((sum, row) => sum.add(row.incentive), zero());

  const expenses = await tx.operatingExpense.groupBy({
    by: ["category"],
    where: { warehouseId: outlet.id, date: range },
    _sum: { amount: true },
  });
  const categories: ExpenseCategory[] = ["electricity", "dues", "internet", "other"];
  const byCategory = Object.fromEntries(
    categories.map((category) => [
      category,
      (expenses.find((row) => row.category === category)?._sum.amount ?? zero()).toString(),
    ]),
  ) as Record<ExpenseCategory, string>;
  const operating = expenses.reduce((sum, row) => sum.add(row._sum.amount ?? 0), zero());

  const grossProfit = revenueTotal.sub(materials);
  const netProfit = grossProfit.sub(wages).sub(incentives).sub(operating);
  return {
    warehouseId: outlet.id,
    outlet: outlet.name,
    month,
    revenue: {
      cash: cash.toString(),
      qris: qris.toString(),
      other: other.toString(),
      total: revenueTotal.toString(),
    },
    materials: materials.toString(),
    missingPrices: [...missing].sort(),
    grossProfit: grossProfit.toString(),
    wages: wages.toString(),
    incentives: incentives.toString(),
    operating: { byCategory, total: operating.toString() },
    netProfit: netProfit.toString(),
  };
}

// Semua outlet untuk satu bulan, beserta jumlahnya.
export async function computeProfitLossAll(tx: Tx, user: UserContext, month: string) {
  assertSuperAdmin(user);
  const outlets = await tx.warehouse.findMany({
    where: { type: "outlet" },
    orderBy: { id: "asc" },
    select: { id: true },
  });
  const reports: ProfitLoss[] = [];
  for (const outlet of outlets) {
    reports.push(await computeProfitLoss(tx, user, { warehouseId: outlet.id, month }));
  }
  const sum = (pick: (report: ProfitLoss) => string) =>
    reports.reduce((total, report) => total.add(D(pick(report))), zero()).toString();
  return {
    month: monthFromParam(month).month,
    reports,
    total: {
      revenue: sum((report) => report.revenue.total),
      materials: sum((report) => report.materials),
      grossProfit: sum((report) => report.grossProfit),
      wages: sum((report) => report.wages),
      incentives: sum((report) => report.incentives),
      operating: sum((report) => report.operating.total),
      netProfit: sum((report) => report.netProfit),
    },
  };
}

export type ProfitLossMonth = Awaited<ReturnType<typeof computeProfitLossAll>>;

// Tanggal pertama data apa pun; bulan-bulan sejak itu harus diakhiri berurutan.
export async function earliestDataDate(tx: Tx) {
  const select = { date: true } as const;
  const orderBy = { date: "asc" } as const;
  const candidates = [
    await tx.stockMovement.findFirst({ orderBy, select }),
    await tx.dailyRevenue.findFirst({ orderBy, select }),
    await tx.attendance.findFirst({ orderBy, select }),
    await tx.operatingExpense.findFirst({ orderBy, select }),
    await tx.purchase.findFirst({ orderBy, select }),
  ];
  const dates = candidates.flatMap((row) => (row ? [fromDbDate(row.date)] : []));
  return dates.sort()[0] ?? null;
}
