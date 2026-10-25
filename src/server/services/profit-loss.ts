import "server-only";

import { Prisma, type ExpenseCategory } from "@/generated/prisma/client";
import type { UserContext } from "@/server/auth/current-user";
import type { Tx } from "@/server/db";
import { assertSuperAdmin } from "@/server/permissions";
import { computePayroll } from "@/server/services/payroll";
import { fromDbDate, monthFromParam, toDbDate, type DateKey } from "@/server/time";

// Laba rugi per outlet per bulan (spesifikasi 5.10, KF-40):
//   laba kotor  = pemasukan − bahan terpakai
//   laba bersih = laba kotor − gaji − insentif − operasional
// Bahan terpakai = mutasi "pemakaian" di outlet × harga master pada tanggal mutasinya, dibulatkan
// per baris. Penyesuaian dan stok Pusat tidak masuk. Barang tanpa harga dinilai Rp0.

const D = (value: Prisma.Decimal | string | number) => new Prisma.Decimal(value);
const zero = () => new Prisma.Decimal(0);

export type ProfitLoss = {
  warehouseId: number;
  outlet: string;
  month: string;
  revenue: {
    cash: string;
    qris: string;
    gofood: string;
    grabfood: string;
    shopeefood: string;
    total: string;
  };
  materials: string;
  // Barang terpakai yang belum punya harga pada tanggalnya (dinilai Rp0).
  missingPrices: string[];
  // Rincian bahan terpakai per barang, urut nama (spesifikasi 3.15). Laporan final lama yang
  // disimpan sebelum rincian ini ada tidak memilikinya.
  materialLines?: { name: string; quantity: string; unit: string; value: string }[];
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
  const gofood = revenueOf("gofood");
  const grabfood = revenueOf("grabfood");
  const shopeefood = revenueOf("shopeefood");
  const revenueTotal = cash.add(qris).add(gofood).add(grabfood).add(shopeefood);

  const usages = await tx.stockMovement.findMany({
    where: { warehouseId: outlet.id, type: "usage", date: range },
    select: {
      itemId: true,
      date: true,
      quantity: true,
      item: { select: { name: true, unit: true } },
    },
  });
  const itemIds = [...new Set(usages.map((row) => row.itemId))];
  const prices = await tx.itemPrice.findMany({
    where: { itemId: { in: itemIds }, effectiveFrom: { lte: toDbDate(to) } },
    orderBy: { effectiveFrom: "desc" },
  });
  let materials = zero();
  const missing = new Set<string>();
  const perItem = new Map<
    number,
    { name: string; unit: string; quantity: Prisma.Decimal; value: Prisma.Decimal }
  >();
  for (const row of usages) {
    const line = perItem.get(row.itemId) ?? {
      name: row.item.name,
      unit: row.item.unit,
      quantity: zero(),
      value: zero(),
    };
    line.quantity = line.quantity.add(row.quantity.negated());
    perItem.set(row.itemId, line);
    const price = prices.find(
      (candidate) => candidate.itemId === row.itemId && candidate.effectiveFrom <= row.date,
    );
    if (!price) {
      missing.add(row.item.name);
      continue;
    }
    // Aturan B6: dibulatkan per baris mutasi (setengah ke atas), lalu dijumlah.
    const value = price.pricePerUnit
      .mul(row.quantity.negated())
      .toDecimalPlaces(0, Prisma.Decimal.ROUND_HALF_UP);
    materials = materials.add(value);
    line.value = line.value.add(value);
  }
  const materialLines = [...perItem.values()]
    .sort((a, b) => a.name.localeCompare(b.name, "id"))
    .map((line) => ({
      name: line.name,
      quantity: line.quantity.toString(),
      unit: line.unit,
      value: line.value.toString(),
    }));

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
      gofood: gofood.toString(),
      grabfood: grabfood.toString(),
      shopeefood: shopeefood.toString(),
      total: revenueTotal.toString(),
    },
    materials: materials.toString(),
    missingPrices: [...missing].sort(),
    materialLines,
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
// Bulan punya data (spesifikasi 3.16): mutasi, hitung, pemasukan, absensi, atau operasional.
export async function monthHasData(tx: Tx, from: DateKey, to: DateKey) {
  const where = { date: { gte: toDbDate(from), lte: toDbDate(to) } };
  const counts = [
    await tx.stockMovement.count({ where, take: 1 }),
    await tx.stockCount.count({ where, take: 1 }),
    await tx.dailyRevenue.count({ where, take: 1 }),
    await tx.attendance.count({ where, take: 1 }),
    await tx.operatingExpense.count({ where, take: 1 }),
  ];
  return counts.some((count) => count > 0);
}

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
