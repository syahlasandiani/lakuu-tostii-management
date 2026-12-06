import "server-only";

import { Prisma } from "@/generated/prisma/client";
import { USAGE_MIN_DAYS, USAGE_WINDOW_DAYS } from "@/lib/usage-alert";
import type { Tx } from "@/server/db";
import { previousDateKey, toDbDate, type DateKey } from "@/server/time";

// Rata-rata pemakaian harian per barang di satu outlet selama `window.days` hari sebelum tanggal itu
// (bawaan USAGE_WINDOW_DAYS, Tahap 3 #11). Hanya hari dengan rekap harian terkirim yang dihitung
// (libur tidak); hari tanpa pemakaian barang itu dihitung 0. Kosong bila hari rekapnya kurang dari
// `window.minDays` (bawaan USAGE_MIN_DAYS). Juga dipakai saran stok minimum dan target.
export async function averageDailyUsage(
  tx: Tx,
  warehouseId: number,
  date: DateKey,
  itemIds?: number[],
  window: { days: number; minDays: number } = {
    days: USAGE_WINDOW_DAYS,
    minDays: USAGE_MIN_DAYS,
  },
) {
  let start = date;
  for (let day = 0; day < window.days; day++) start = previousDateKey(start);
  const end = previousDateKey(date);
  const sessions = await tx.countSession.findMany({
    where: {
      warehouseId,
      type: "daily",
      status: "completed",
      date: { gte: toDbDate(start), lte: toDbDate(end) },
    },
    select: { date: true },
  });
  const averages = new Map<number, Prisma.Decimal>();
  if (sessions.length < window.minDays) return averages;
  const usage = await tx.stockMovement.groupBy({
    by: ["itemId"],
    where: {
      warehouseId,
      type: "usage",
      date: { in: sessions.map((session) => session.date) },
      ...(itemIds ? { itemId: { in: itemIds } } : {}),
    },
    _sum: { quantity: true },
  });
  for (const row of usage) {
    const total = (row._sum.quantity ?? new Prisma.Decimal(0)).neg();
    if (total.greaterThan(0)) {
      averages.set(row.itemId, total.div(sessions.length).toDecimalPlaces(3));
    }
  }
  return averages;
}
