import "server-only";

import { Prisma, type RevenueSource } from "@/generated/prisma/client";
import type { UserContext } from "@/server/auth/current-user";
import { writeAudit } from "@/server/audit";
import type { Tx } from "@/server/db";
import { BusinessError } from "@/server/errors";
import { assertSuperAdmin } from "@/server/permissions";
import {
  allowedCountDates,
  assertOutletAdmin,
  cancelHolidayForReport,
  dayLock,
  lateReason,
} from "@/server/services/counts";
import { formatClock } from "@/lib/format";
import { isMonthClosed } from "@/server/services/periods";
import { lockPairs } from "@/server/services/stock-guard";
import { todayKey, toDbDate, type DateKey } from "@/server/time";

// Sumber pemasukan yang dipakai sekarang (spesifikasi 5.7). Transfer dan online tetap ada di
// database untuk data lama, tetapi tidak diisi lagi.
export const ACTIVE_SOURCES = ["cash", "qris"] as const satisfies readonly RevenueSource[];

export type RevenueAmounts = { cash: string; qris: string };

function assertAmount(value: string) {
  if (!/^\d{1,16}$/.test(value)) throw new BusinessError("INVALID_AMOUNT");
}

async function isHoliday(tx: Tx, warehouseId: number, date: DateKey) {
  const session = await tx.countSession.findUnique({
    where: { date_warehouseId_type: { date: toDbDate(date), warehouseId, type: "daily" } },
    select: { status: true },
  });
  return session?.status === "holiday";
}

async function currentAmounts(tx: Tx, warehouseId: number, date: DateKey) {
  const rows = await tx.dailyRevenue.findMany({
    where: { warehouseId, date: toDbDate(date) },
    select: { source: true, amount: true },
  });
  return rows;
}

// Pemasukan harian dari admin outlet: tunai dan QRIS, dikirim sekali lalu terkunci.
// Boleh untuk hari ini atau kemarin; total Rp0 butuh konfirmasi.
export async function submitDailyRevenue(
  tx: Tx,
  user: UserContext,
  input: {
    date: DateKey;
    amounts: RevenueAmounts;
    confirmZero?: boolean;
    confirmCancelHoliday?: boolean;
  },
) {
  const warehouseId = assertOutletAdmin(user);
  for (const source of ACTIVE_SOURCES) assertAmount(input.amounts[source]);
  await lockPairs(tx, [dayLock(warehouseId)]);
  if (!allowedCountDates().includes(input.date)) {
    throw new BusinessError(
      "COUNT_DATE_NOT_ALLOWED",
      "Laporan hanya bisa dikirim untuk hari ini atau kemarin. Hubungi Super Admin.",
    );
  }
  if (await isMonthClosed(tx, input.date)) throw new BusinessError("MONTH_CLOSED");
  const first = await tx.dailyRevenue.findFirst({
    where: { warehouseId, date: toDbDate(input.date) },
    orderBy: { createdAt: "asc" },
    select: { createdAt: true, createdBy: { select: { name: true } } },
  });
  if (first) {
    throw new BusinessError(
      "REVENUE_LOCKED",
      `Laporan pemasukan tanggal ini sudah dikirim oleh ${first.createdBy.name} pukul ${formatClock(first.createdAt)}. Hubungi Super Admin untuk mengoreksi.`,
    );
  }
  await cancelHolidayForReport(tx, user, {
    warehouseId,
    date: input.date,
    report: "pemasukan",
    confirm: input.confirmCancelHoliday,
  });
  const total = ACTIVE_SOURCES.reduce(
    (sum, source) => sum.add(input.amounts[source]),
    new Prisma.Decimal(0),
  );
  if (total.isZero() && !input.confirmZero) throw new BusinessError("CONFIRM_ZERO_REVENUE");

  await tx.dailyRevenue.createMany({
    data: ACTIVE_SOURCES.map((source) => ({
      date: toDbDate(input.date),
      warehouseId,
      source,
      amount: input.amounts[source],
      createdById: user.userId,
    })),
  });
  await writeAudit(tx, {
    tableName: "daily_revenues",
    recordId: `${warehouseId}:${input.date}`,
    action: "create",
    newValues: { date: input.date, warehouseId, ...input.amounts },
    reason: lateReason(user, input.date),
    userId: user.userId,
  });
}

// Koreksi oleh Super Admin: outlet dan tanggal mana pun sampai hari ini, alasan wajib.
// Menyimpan tanpa perubahan tidak menulis apa pun.
export async function correctDailyRevenue(
  tx: Tx,
  user: UserContext,
  input: {
    warehouseId: number;
    date: DateKey;
    amounts: RevenueAmounts;
    reason: string;
    confirmZero?: boolean;
  },
) {
  assertSuperAdmin(user);
  const reason = input.reason.trim();
  if (reason.length < 3) throw new BusinessError("REASON_REQUIRED");
  for (const source of ACTIVE_SOURCES) assertAmount(input.amounts[source]);
  const outlet = await tx.warehouse.findUnique({ where: { id: input.warehouseId } });
  if (!outlet || outlet.type !== "outlet") throw new BusinessError("NOT_FOUND");
  if (input.date > todayKey()) throw new BusinessError("FUTURE_DATE");
  if (await isMonthClosed(tx, input.date)) throw new BusinessError("MONTH_CLOSED");
  await lockPairs(tx, [dayLock(input.warehouseId)]);
  if (await isHoliday(tx, input.warehouseId, input.date)) {
    throw new BusinessError("DAY_IS_HOLIDAY");
  }

  const before = await currentAmounts(tx, input.warehouseId, input.date);
  const oldValues = Object.fromEntries(before.map((row) => [row.source, row.amount.toString()]));
  const changed = ACTIVE_SOURCES.some((source) => oldValues[source] !== input.amounts[source]);
  if (!changed) return false;
  // Total hari itu setelah koreksi (termasuk sumber data lama) menjadi 0: minta konfirmasi dulu.
  const legacy = before
    .filter((row) => !(ACTIVE_SOURCES as readonly string[]).includes(row.source))
    .reduce((sum, row) => sum.add(row.amount), new Prisma.Decimal(0));
  const total = ACTIVE_SOURCES.reduce((sum, source) => sum.add(input.amounts[source]), legacy);
  if (total.isZero() && !input.confirmZero) throw new BusinessError("CONFIRM_ZERO_REVENUE");

  for (const source of ACTIVE_SOURCES) {
    await tx.dailyRevenue.upsert({
      where: {
        date_warehouseId_source: {
          date: toDbDate(input.date),
          warehouseId: input.warehouseId,
          source,
        },
      },
      update: { amount: input.amounts[source], createdById: user.userId },
      create: {
        date: toDbDate(input.date),
        warehouseId: input.warehouseId,
        source,
        amount: input.amounts[source],
        createdById: user.userId,
      },
    });
  }
  await writeAudit(tx, {
    tableName: "daily_revenues",
    recordId: `${input.warehouseId}:${input.date}`,
    action: before.length > 0 ? "update" : "create",
    oldValues: before.length > 0 ? oldValues : null,
    newValues: { ...input.amounts },
    reason,
    userId: user.userId,
  });
  return true;
}
