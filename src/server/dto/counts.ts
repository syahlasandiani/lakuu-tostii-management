import "server-only";

import type { UserContext } from "@/server/auth/current-user";
import type { Tx } from "@/server/db";
import { BusinessError } from "@/server/errors";
import { assertSuperAdmin } from "@/server/permissions";
import { allowedCountDates, expectedQuantities } from "@/server/services/counts";
import { averageDailyUsage } from "@/server/services/usage-stats";
import { todayKey, toDbDate, type DateKey } from "@/server/time";

// Data halaman Cek Stok untuk admin outlet: daftar kolom tetap, tanpa harga atau nilai.

export type CountSheetItem = {
  itemId: number;
  code: string;
  name: string;
  category: string;
  unit: string;
  // "Seharusnya ada" menurut sistem, sebelum hitung fisik tanggal itu.
  expected: string;
  // Sisa fisik yang sudah dikirim; null bila barang itu tidak diisi.
  physicalQuantity: string | null;
  // Rata-rata pemakaian harian 7 hari sebelumnya (Tahap 3 #11); null bila datanya belum cukup.
  // Hanya jumlah barang, tanpa harga, jadi aman untuk admin outlet.
  typicalUsage: string | null;
};

export type CountCorrectionTrace = {
  by: string;
  at: string;
  reason: string | null;
  // Berapa kali laporan ini dikoreksi; yang ditampilkan hanya yang terakhir.
  times: number;
};

export type CountDayStatus = "open" | "completed" | "holiday";

export type CountSheet = {
  date: DateKey;
  late: boolean;
  session: {
    status: "completed" | "holiday";
    noChange: boolean;
    completedAt: string;
    completedBy: string;
    // Catatan opname Pusat; null untuk rekap harian.
    note: string | null;
    // Koreksi Super Admin terakhir atas laporan ini (dari Riwayat Aktivitas); null bila belum pernah.
    correction: CountCorrectionTrace | null;
  } | null;
  days: { date: DateKey; status: CountDayStatus }[];
  items: CountSheetItem[];
};

export async function getCountSheet(tx: Tx, user: UserContext, date: DateKey): Promise<CountSheet> {
  const warehouseId = user.warehouseId;
  if (user.role !== "outlet_admin" || !warehouseId) throw new BusinessError("UNAUTHORIZED");
  const dates = allowedCountDates();
  if (!dates.includes(date)) throw new BusinessError("COUNT_DATE_NOT_ALLOWED");
  return buildCountSheet(tx, warehouseId, date, dates);
}

// Halaman koreksi Super Admin: outlet dan tanggal mana pun sampai hari ini.
export async function getCorrectionCountSheet(
  tx: Tx,
  user: UserContext,
  warehouseId: number,
  date: DateKey,
) {
  assertSuperAdmin(user);
  return buildCountSheet(tx, warehouseId, date, [date]);
}

// Halaman Opname Pusat: barang terdaftar di Gudang Pusat dengan catatan sistem pada akhir tanggal
// itu dan hasil opname (bila sudah ada).
export async function getStocktakeSheet(tx: Tx, user: UserContext, date: DateKey) {
  assertSuperAdmin(user);
  const central = await tx.warehouse.findFirstOrThrow({
    where: { type: "central" },
    select: { id: true },
  });
  return {
    warehouseId: central.id,
    ...(await buildCountSheet(tx, central.id, date, [date], "stocktake")),
  };
}

async function buildCountSheet(
  tx: Tx,
  warehouseId: number,
  date: DateKey,
  dates: DateKey[],
  type: "daily" | "stocktake" = "daily",
): Promise<CountSheet> {
  const [registered, expected, counts, sessions, typical] = await Promise.all([
    tx.warehouseItem.findMany({
      where: { warehouseId, item: { status: "active" } },
      select: {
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
      orderBy: { item: { code: "asc" } },
    }),
    expectedQuantities(tx, warehouseId, date),
    tx.stockCount.findMany({
      where: { warehouseId, date: toDbDate(date), type },
      select: { itemId: true, physicalQuantity: true },
    }),
    tx.countSession.findMany({
      where: { warehouseId, type, date: { in: dates.map(toDbDate) } },
      select: {
        date: true,
        status: true,
        noChange: true,
        note: true,
        completedAt: true,
        completedBy: { select: { name: true } },
      },
    }),
    type === "daily"
      ? averageDailyUsage(tx, warehouseId, date)
      : Promise.resolve(new Map<number, never>()),
  ]);

  const physical = new Map(counts.map((row) => [row.itemId, row.physicalQuantity.toString()]));
  const sessionOf = (key: DateKey) =>
    sessions.find((session) => session.date.getTime() === toDbDate(key).getTime()) ?? null;
  const current = sessionOf(date);
  const correction =
    current?.status === "completed" ? await latestCorrection(tx, warehouseId, date) : null;

  return {
    date,
    late: date < todayKey(),
    session: current
      ? {
          status: current.status,
          noChange: current.noChange,
          completedAt: current.completedAt.toISOString(),
          completedBy: current.completedBy.name,
          note: current.note,
          correction,
        }
      : null,
    days: dates.map((key) => ({ date: key, status: sessionOf(key)?.status ?? "open" })),
    items: registered.map(({ item }) => ({
      itemId: item.id,
      code: item.code,
      name: item.name,
      category: item.category.name,
      unit: item.unit,
      expected: (expected.get(item.id) ?? 0).toString(),
      physicalQuantity: physical.get(item.id) ?? null,
      typicalUsage: typical.get(item.id)?.toString() ?? null,
    })),
  };
}

// Jejak koreksi pada laporan itu sendiri, supaya angka yang diganti Super Admin tidak tampak berubah
// tanpa sebab. Log koreksi (stock_counts) memakai recordId "gudang:tanggal" (lihat correctDailyCount).
async function latestCorrection(
  tx: Tx,
  warehouseId: number,
  date: DateKey,
): Promise<CountCorrectionTrace | null> {
  const where = { tableName: "stock_counts", recordId: `${warehouseId}:${date}` };
  const [latest, times] = await Promise.all([
    tx.auditLog.findFirst({
      where,
      orderBy: { id: "desc" },
      select: { changedAt: true, reason: true, changedBy: { select: { name: true } } },
    }),
    tx.auditLog.count({ where }),
  ]);
  if (!latest) return null;
  return {
    by: latest.changedBy?.name ?? "Sistem",
    at: latest.changedAt.toISOString(),
    reason: latest.reason,
    times,
  };
}
