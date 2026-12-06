import "server-only";

import { Prisma } from "@/generated/prisma/client";
import { weekIndexOf, weeksBetween, type WeekRange } from "@/lib/weeks";
import type { UserContext } from "@/server/auth/current-user";
import type { Tx } from "@/server/db";
import { getAverageCosts } from "@/server/services/valuation";
import { fromDbDate, toDbDate, type DateKey } from "@/server/time";

// Pemakaian mingguan (Tahap 3 #14): pemakaian dari rekap harian (mutasi "usage", sama dengan kolom
// Nilai pemakaian bulanan; waste tidak termasuk) per barang per minggu Senin–Minggu, dipotong di
// batas rentang. Nilai = jumlah × harga rata-rata bulan itu, dibulatkan ke rupiah per sel.

const zero = new Prisma.Decimal(0);

export type WeeklyUsageRow = {
  itemId: number;
  code: string;
  name: string;
  category: string;
  unit: string;
  // Satu per minggu, urut sama dengan `weeks`.
  usage: string[];
  values: (string | null)[];
  total: string;
  totalValue: string | null;
};

export type WeeklyUsage = { weeks: WeekRange[]; rows: WeeklyUsageRow[] };

export async function getWeeklyUsage(
  tx: Tx,
  user: UserContext,
  warehouseId: number,
  from: DateKey,
  to: DateKey,
): Promise<WeeklyUsage> {
  if (user.role !== "super_admin") throw new Error("Hanya untuk Super Admin");
  const weeks = weeksBetween(from, to);
  const daily = await tx.stockMovement.groupBy({
    by: ["itemId", "date"],
    where: {
      warehouseId,
      type: "usage",
      date: { gte: toDbDate(from), lte: toDbDate(to) },
    },
    _sum: { quantity: true },
  });
  const itemIds = [...new Set(daily.map((row) => row.itemId))];
  if (itemIds.length === 0) return { weeks, rows: [] };
  const items = await tx.item.findMany({
    where: { id: { in: itemIds } },
    select: { id: true, code: true, name: true, unit: true, category: { select: { name: true } } },
    orderBy: { code: "asc" },
  });
  const costs = await getAverageCosts(tx, to, itemIds);

  const perItem = new Map<number, Prisma.Decimal[]>();
  for (const row of daily) {
    const index = weekIndexOf(weeks, fromDbDate(row.date));
    if (index < 0) continue;
    const list = perItem.get(row.itemId) ?? weeks.map(() => zero);
    // Disimpan negatif di buku mutasi; ditampilkan sebagai jumlah dipakai (positif).
    list[index] = list[index].add((row._sum.quantity ?? zero).neg());
    perItem.set(row.itemId, list);
  }

  const rows = items.flatMap((item): WeeklyUsageRow[] => {
    const usage = perItem.get(item.id) ?? weeks.map(() => zero);
    const total = usage.reduce((sum, value) => sum.add(value), zero);
    if (!total.greaterThan(0)) return [];
    const values = usage.map((value, index) =>
      value.isZero() ? null : (costs.value(item.id, weeks[index].to, value)?.toFixed(0) ?? null),
    );
    const priced = values.filter((value): value is string => value !== null);
    return [
      {
        itemId: item.id,
        code: item.code,
        name: item.name,
        category: item.category.name,
        unit: item.unit,
        usage: usage.map((value) => value.toString()),
        values,
        total: total.toString(),
        totalValue:
          priced.length > 0 ? priced.reduce((sum, value) => sum.add(value), zero).toFixed(0) : null,
      },
    ];
  });
  return { weeks, rows };
}
