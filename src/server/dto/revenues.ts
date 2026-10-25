import "server-only";

import { Prisma } from "@/generated/prisma/client";
import type { UserContext } from "@/server/auth/current-user";
import type { Tx } from "@/server/db";
import { BusinessError } from "@/server/errors";
import { assertSuperAdmin } from "@/server/permissions";
import { allowedCountDates } from "@/server/services/counts";
import { ACTIVE_SOURCES } from "@/server/services/revenues";
import { fromDbDate, nextDateKey, todayKey, toDbDate, type DateKey } from "@/server/time";

// Pemasukan adalah satu-satunya angka rupiah yang boleh diterima admin outlet (pemasukan outletnya).

export type RevenueDayStatus = "open" | "submitted" | "holiday";

export type SubmittedRevenue = Record<(typeof ACTIVE_SOURCES)[number], string> & {
  total: string;
  createdAt: string;
  createdBy: string;
};

async function loadDays(tx: Tx, warehouseId: number, from: DateKey, to: DateKey) {
  const [rows, holidays] = await Promise.all([
    tx.dailyRevenue.findMany({
      where: { warehouseId, date: { gte: toDbDate(from), lte: toDbDate(to) } },
      orderBy: { createdAt: "asc" },
      select: {
        date: true,
        source: true,
        amount: true,
        createdAt: true,
        createdBy: { select: { name: true } },
      },
    }),
    tx.countSession.findMany({
      where: {
        warehouseId,
        type: "daily",
        status: "holiday",
        date: { gte: toDbDate(from), lte: toDbDate(to) },
      },
      select: { date: true },
    }),
  ]);
  const holidaySet = new Set(holidays.map((row) => fromDbDate(row.date)));
  const byDate = new Map<DateKey, SubmittedRevenue>();
  for (const row of rows) {
    const key = fromDbDate(row.date);
    const day = byDate.get(key) ?? {
      cash: "0",
      qris: "0",
      gofood: "0",
      grabfood: "0",
      shopeefood: "0",
      total: "0",
      createdAt: row.createdAt.toISOString(),
      createdBy: row.createdBy.name,
    };
    if ((ACTIVE_SOURCES as readonly string[]).includes(row.source)) {
      day[row.source as (typeof ACTIVE_SOURCES)[number]] = row.amount.toString();
    }
    day.total = new Prisma.Decimal(day.total).add(row.amount).toString();
    byDate.set(key, day);
  }
  const statusOf = (key: DateKey): RevenueDayStatus =>
    holidaySet.has(key) ? "holiday" : byDate.has(key) ? "submitted" : "open";
  return { byDate, statusOf };
}

// Halaman Pemasukan admin outlet: hari ini atau kemarin.
export async function getRevenueSheet(tx: Tx, user: UserContext, date: DateKey) {
  const warehouseId = user.warehouseId;
  if (user.role !== "outlet_admin" || !warehouseId) throw new BusinessError("UNAUTHORIZED");
  const dates = allowedCountDates();
  if (!dates.includes(date)) throw new BusinessError("COUNT_DATE_NOT_ALLOWED");
  const [today, yesterday] = dates;
  const { byDate, statusOf } = await loadDays(tx, warehouseId, yesterday, today);
  return {
    date,
    late: date < todayKey(),
    status: statusOf(date),
    submitted: byDate.get(date) ?? null,
    days: dates.map((key) => ({ date: key, status: statusOf(key) })),
  };
}

// Satu hari satu outlet untuk halaman koreksi Super Admin.
export async function getRevenueDay(tx: Tx, user: UserContext, warehouseId: number, date: DateKey) {
  assertSuperAdmin(user);
  const { byDate, statusOf } = await loadDays(tx, warehouseId, date, date);
  return { status: statusOf(date), submitted: byDate.get(date) ?? null };
}

// Rekap bulanan per outlet: satu baris per tanggal sampai hari ini, beserta total per sumber.
export async function getRevenueRecap(
  tx: Tx,
  user: UserContext,
  warehouseId: number,
  range: { from: DateKey; to: DateKey },
) {
  assertSuperAdmin(user);
  const today = todayKey();
  const to = range.to < today ? range.to : today;
  const { byDate, statusOf } = await loadDays(tx, warehouseId, range.from, to);
  const days = [];
  const totals: Record<(typeof ACTIVE_SOURCES)[number], Prisma.Decimal> = {
    cash: new Prisma.Decimal(0),
    qris: new Prisma.Decimal(0),
    gofood: new Prisma.Decimal(0),
    grabfood: new Prisma.Decimal(0),
    shopeefood: new Prisma.Decimal(0),
  };
  let grandTotal = new Prisma.Decimal(0);
  for (let key = range.from; key <= to; key = nextDateKey(key)) {
    const day = byDate.get(key) ?? null;
    if (day) {
      for (const source of ACTIVE_SOURCES) {
        totals[source] = totals[source].add(day[source]);
      }
      grandTotal = grandTotal.add(day.total);
    }
    days.push({ date: key, status: statusOf(key), revenue: day });
  }
  return {
    days,
    sources: ACTIVE_SOURCES,
    totals: {
      cash: totals.cash.toString(),
      qris: totals.qris.toString(),
      gofood: totals.gofood.toString(),
      grabfood: totals.grabfood.toString(),
      shopeefood: totals.shopeefood.toString(),
      total: grandTotal.toString(),
    },
  };
}
