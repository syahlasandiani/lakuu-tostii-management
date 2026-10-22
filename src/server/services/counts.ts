import "server-only";

import { Prisma } from "@/generated/prisma/client";
import type { UserContext } from "@/server/auth/current-user";
import { writeAudit } from "@/server/audit";
import type { Tx } from "@/server/db";
import { BusinessError } from "@/server/errors";
import { assertSuperAdmin, isSuperAdmin } from "@/server/permissions";
import { formatClock } from "@/lib/format";
import { isMonthClosed } from "@/server/services/periods";
import { assertQuantity } from "@/server/services/quantity-rules";
import { recalculateFrom } from "@/server/services/recalc";
import { lockPairs } from "@/server/services/stock-guard";
import { fromDbDate, previousDateKey, todayKey, toDbDate, type DateKey } from "@/server/time";

export type CountEntryInput = { itemId: number; physicalQuantity: string };

// Admin outlet boleh mengirim untuk hari ini atau kemarin (isian kemarin dicatat terlambat).
export function allowedCountDates(today: DateKey = todayKey()) {
  return [today, previousDateKey(today)];
}

// Kunci per outlet per hari (barang 0), dipakai Cek Stok, libur, dan pemasukan, supaya dua isian
// bersamaan (misalnya libur dan pemasukan) tidak sama-sama lolos.
export const dayLock = (warehouseId: number) => ({ warehouseId, itemId: 0 });

export function assertOutletAdmin(user: UserContext) {
  if (user.role !== "outlet_admin" || !user.warehouseId) throw new BusinessError("UNAUTHORIZED");
  return user.warehouseId;
}

// Tanggal boleh diisi admin outlet: hari ini atau kemarin, bulan terbuka, laporan stok belum
// dikirim. Mengembalikan sesi libur bila tanggal itu ditandai libur.
async function assertDateOpen(tx: Tx, warehouseId: number, date: DateKey) {
  if (!allowedCountDates().includes(date)) throw new BusinessError("COUNT_DATE_NOT_ALLOWED");
  if (await isMonthClosed(tx, date)) throw new BusinessError("MONTH_CLOSED");
  const session = await tx.countSession.findUnique({
    where: { date_warehouseId_type: { date: toDbDate(date), warehouseId, type: "daily" } },
    select: { id: true, status: true, completedAt: true, completedBy: { select: { name: true } } },
  });
  if (session && session.status !== "holiday") {
    throw new BusinessError(
      "COUNT_LOCKED",
      `Laporan stok tanggal ini sudah dikirim oleh ${session.completedBy.name} pukul ${formatClock(session.completedAt)}. Hubungi Super Admin untuk mengoreksi.`,
    );
  }
  return session;
}

// Mengirim laporan stok atau pemasukan pada tanggal libur (spesifikasi 3.8): minta konfirmasi dulu;
// bila disetujui, status libur dihapus (tercatat di log beserta alasannya) lalu laporan disimpan.
export async function cancelHolidayForReport(
  tx: Tx,
  user: UserContext,
  input: { warehouseId: number; date: DateKey; report: "stok" | "pemasukan"; confirm?: boolean },
) {
  const holiday = await tx.countSession.findUnique({
    where: {
      date_warehouseId_type: {
        date: toDbDate(input.date),
        warehouseId: input.warehouseId,
        type: "daily",
      },
    },
    select: { id: true, status: true },
  });
  if (holiday?.status !== "holiday") return;
  if (!input.confirm) throw new BusinessError("CONFIRM_CANCEL_HOLIDAY");
  await tx.countSession.delete({ where: { id: holiday.id } });
  await writeAudit(tx, {
    tableName: "count_sessions",
    recordId: holiday.id,
    action: "delete",
    oldValues: { date: input.date, warehouseId: input.warehouseId, status: "holiday" },
    reason: `Libur dibatalkan karena laporan ${input.report} dikirim`,
    userId: user.userId,
  });
}

// "Seharusnya ada" per barang pada akhir tanggal itu, sebelum hitung fisik tanggal itu sendiri.
export async function expectedQuantities(
  tx: Tx,
  warehouseId: number,
  date: DateKey,
  itemIds?: number[],
) {
  const rows = await tx.stockMovement.groupBy({
    by: ["itemId"],
    where: {
      warehouseId,
      date: { lte: toDbDate(date) },
      ...(itemIds ? { itemId: { in: itemIds } } : {}),
      NOT: { stockCount: { date: toDbDate(date), type: { in: ["daily", "full"] } } },
    },
    _sum: { quantity: true },
  });
  return new Map(rows.map((row) => [row.itemId, row._sum.quantity ?? new Prisma.Decimal(0)]));
}

// Barang yang diisi harus terdaftar di gudang itu, aktif, tidak dobel, dan jumlahnya valid.
async function validateEntries(tx: Tx, warehouseId: number, entries: CountEntryInput[]) {
  const seen = new Set<number>();
  const registrations = await tx.warehouseItem.findMany({
    where: { warehouseId, itemId: { in: entries.map((entry) => entry.itemId) } },
    select: { itemId: true, item: { select: { name: true, unit: true, status: true } } },
  });
  const byId = new Map(registrations.map((row) => [row.itemId, row.item]));
  for (const entry of entries) {
    if (seen.has(entry.itemId)) {
      throw new BusinessError("INVALID_INPUT", "Satu barang cukup diisi sekali.");
    }
    seen.add(entry.itemId);
    const item = byId.get(entry.itemId);
    if (!item) throw new BusinessError("ITEM_NOT_REGISTERED");
    if (item.status !== "active") {
      throw new BusinessError("ITEM_INACTIVE", `${item.name} sudah tidak aktif.`);
    }
    assertQuantity(item, entry.physicalQuantity, { allowZero: true });
  }
  return byId;
}

// Cek Stok harian: dikirim sekali per outlet per tanggal lalu terkunci untuk semua admin outlet.
// Barang yang tidak diisi dianggap tidak berubah. Pemakaian dan penyesuaian dibuat oleh hitung ulang.
export async function submitDailyCount(
  tx: Tx,
  user: UserContext,
  input: {
    date: DateKey;
    entries: CountEntryInput[];
    confirmNoChange?: boolean;
    confirmSurplus?: boolean;
    confirmCancelHoliday?: boolean;
  },
) {
  const warehouseId = assertOutletAdmin(user);
  const pairs = input.entries.map((entry) => ({ warehouseId, itemId: entry.itemId }));
  await lockPairs(tx, [dayLock(warehouseId), ...pairs]);
  await assertDateOpen(tx, warehouseId, input.date);
  await cancelHolidayForReport(tx, user, {
    warehouseId,
    date: input.date,
    report: "stok",
    confirm: input.confirmCancelHoliday,
  });
  const items = await validateEntries(tx, warehouseId, input.entries);

  if (input.entries.length === 0 && !input.confirmNoChange) {
    throw new BusinessError("CONFIRM_NO_CHANGE");
  }
  const expected = await expectedQuantities(
    tx,
    warehouseId,
    input.date,
    input.entries.map((entry) => entry.itemId),
  );
  const surplus = input.entries
    .map((entry) => ({
      itemId: entry.itemId,
      name: items.get(entry.itemId)!.name,
      unit: items.get(entry.itemId)!.unit,
      expected: (expected.get(entry.itemId) ?? new Prisma.Decimal(0)).toString(),
      physicalQuantity: entry.physicalQuantity,
    }))
    .filter((row) => new Prisma.Decimal(row.physicalQuantity).greaterThan(row.expected));
  if (surplus.length > 0 && !input.confirmSurplus) {
    throw new BusinessError("CONFIRM_SURPLUS", undefined, { surplus });
  }

  const session = await tx.countSession.create({
    data: {
      date: toDbDate(input.date),
      warehouseId,
      type: "daily",
      status: "completed",
      noChange: input.entries.length === 0,
      completedById: user.userId,
      completedAt: new Date(),
    },
  });
  if (input.entries.length > 0) {
    await tx.stockCount.createMany({
      data: input.entries.map((entry) => ({
        date: toDbDate(input.date),
        warehouseId,
        itemId: entry.itemId,
        type: "daily" as const,
        physicalQuantity: entry.physicalQuantity,
        createdById: user.userId,
      })),
    });
  }
  // Hitung ulang dari tanggal ini: membuat mutasi hari itu dan memperbaiki hitung fisik sesudahnya
  // (misalnya isian kemarin yang dikirim setelah isian hari ini).
  await recalculateFrom(tx, pairs, input.date);
  await writeAudit(tx, {
    tableName: "count_sessions",
    recordId: session.id,
    action: "create",
    newValues: {
      date: input.date,
      warehouseId,
      late: input.date < todayKey(),
      noChange: session.noChange,
      entries: input.entries,
    },
    userId: user.userId,
  });
  return session;
}

// "Hari ini libur" berlaku untuk rekap stok dan pemasukan sekaligus; ditolak bila sudah ada data.
// Admin outlet: outletnya sendiri, hari ini atau kemarin. Super Admin: outlet mana pun, tanggal
// berapa pun sampai hari ini selama bulannya belum ditutup. Menandai libur dua kali tidak
// mengubah apa pun.
export async function markHoliday(tx: Tx, user: UserContext, date: DateKey, outletId?: number) {
  const warehouseId = isSuperAdmin(user) ? (outletId ?? 0) : assertOutletAdmin(user);
  if (isSuperAdmin(user)) {
    const outlet = await tx.warehouse.findUnique({ where: { id: warehouseId } });
    if (!outlet || outlet.type !== "outlet") throw new BusinessError("NOT_FOUND");
  }
  await lockPairs(tx, [dayLock(warehouseId)]);
  if (isSuperAdmin(user)) {
    if (date > todayKey()) throw new BusinessError("FUTURE_DATE");
    if (await isMonthClosed(tx, date)) throw new BusinessError("MONTH_CLOSED");
    const session = await tx.countSession.findUnique({
      where: { date_warehouseId_type: { date: toDbDate(date), warehouseId, type: "daily" } },
    });
    if (session?.status === "holiday") return session;
    if (session) throw new BusinessError("HOLIDAY_REJECTED");
  } else {
    const holiday = await assertDateOpen(tx, warehouseId, date);
    if (holiday) return tx.countSession.findUniqueOrThrow({ where: { id: holiday.id } });
  }
  const revenue = await tx.dailyRevenue.count({ where: { date: toDbDate(date), warehouseId } });
  if (revenue > 0) throw new BusinessError("HOLIDAY_REJECTED");

  const session = await tx.countSession.create({
    data: {
      date: toDbDate(date),
      warehouseId,
      type: "daily",
      status: "holiday",
      completedById: user.userId,
      completedAt: new Date(),
    },
  });
  await writeAudit(tx, {
    tableName: "count_sessions",
    recordId: session.id,
    action: "create",
    newValues: { date, warehouseId, status: "holiday", late: date < todayKey() },
    userId: user.userId,
  });
  return session;
}

// Gudang tanpa riwayat mutasi sama sekali: hanya gudang ini yang boleh diatur stok awalnya.
export async function warehousesWithoutHistory(tx: Tx) {
  return tx.warehouse.findMany({
    where: { stockMovements: { none: {} } },
    orderBy: { id: "asc" },
    select: { id: true, name: true, type: true },
  });
}

// Stok awal go-live: semua barang terdaftar wajib diisi; sisa 0 tidak membuat mutasi.
export async function setOpeningStock(
  tx: Tx,
  user: UserContext,
  input: { warehouseId: number; date: DateKey; entries: CountEntryInput[] },
) {
  assertSuperAdmin(user);
  if (input.date > todayKey()) throw new BusinessError("FUTURE_DATE");
  if (await isMonthClosed(tx, input.date)) throw new BusinessError("MONTH_CLOSED");

  const registered = await tx.warehouseItem.findMany({
    where: { warehouseId: input.warehouseId, item: { status: "active" } },
    select: { itemId: true },
  });
  const pairs = registered.map(({ itemId }) => ({ warehouseId: input.warehouseId, itemId }));
  await lockPairs(tx, pairs);
  if ((await tx.stockMovement.count({ where: { warehouseId: input.warehouseId } })) > 0) {
    throw new BusinessError("WAREHOUSE_HAS_HISTORY");
  }
  await validateEntries(tx, input.warehouseId, input.entries);
  const filled = new Set(input.entries.map((entry) => entry.itemId));
  if (registered.length === 0 || registered.some(({ itemId }) => !filled.has(itemId))) {
    throw new BusinessError("OPENING_INCOMPLETE");
  }

  const session = await tx.countSession.create({
    data: {
      date: toDbDate(input.date),
      warehouseId: input.warehouseId,
      type: "opening",
      status: "completed",
      completedById: user.userId,
      completedAt: new Date(),
    },
  });
  for (const entry of input.entries) {
    const count = await tx.stockCount.create({
      data: {
        date: toDbDate(input.date),
        warehouseId: input.warehouseId,
        itemId: entry.itemId,
        type: "opening",
        physicalQuantity: entry.physicalQuantity,
        createdById: user.userId,
      },
    });
    if (new Prisma.Decimal(entry.physicalQuantity).greaterThan(0)) {
      await tx.stockMovement.create({
        data: {
          date: toDbDate(input.date),
          warehouseId: input.warehouseId,
          itemId: entry.itemId,
          quantity: entry.physicalQuantity,
          type: "opening_stock",
          stockCountId: count.id,
        },
      });
    }
  }
  await writeAudit(tx, {
    tableName: "count_sessions",
    recordId: session.id,
    action: "create",
    newValues: { type: "opening", ...input },
    userId: user.userId,
  });
  return session;
}

// Koreksi Cek Stok oleh Super Admin: outlet dan tanggal mana pun sampai hari ini, alasan wajib.
// physicalQuantity null menghapus hitung fisik barang itu (barang dianggap tidak berubah).
// Bila outlet belum mengirim atau tanggalnya libur, sesi dibuat/diubah menjadi selesai.
export async function correctDailyCount(
  tx: Tx,
  user: UserContext,
  input: {
    warehouseId: number;
    date: DateKey;
    entries: { itemId: number; physicalQuantity: string | null }[];
    reason: string;
  },
) {
  assertSuperAdmin(user);
  const reason = input.reason.trim();
  if (reason.length < 3) throw new BusinessError("REASON_REQUIRED");
  const outlet = await tx.warehouse.findUnique({ where: { id: input.warehouseId } });
  if (!outlet || outlet.type !== "outlet") throw new BusinessError("NOT_FOUND");
  if (input.date > todayKey()) throw new BusinessError("FUTURE_DATE");
  if (await isMonthClosed(tx, input.date)) throw new BusinessError("MONTH_CLOSED");

  const pairs = input.entries.map((entry) => ({
    warehouseId: input.warehouseId,
    itemId: entry.itemId,
  }));
  await lockPairs(tx, [dayLock(input.warehouseId), ...pairs]);
  const filled = input.entries.filter(
    (entry): entry is CountEntryInput => entry.physicalQuantity !== null,
  );
  await validateEntries(tx, input.warehouseId, filled);
  if (new Set(input.entries.map((entry) => entry.itemId)).size !== input.entries.length) {
    throw new BusinessError("INVALID_INPUT", "Satu barang cukup diisi sekali.");
  }

  const date = toDbDate(input.date);
  const existing = await tx.stockCount.findMany({
    where: { warehouseId: input.warehouseId, date, type: "daily" },
    select: { id: true, itemId: true, physicalQuantity: true },
  });
  const byItem = new Map(existing.map((row) => [row.itemId, row]));
  const changes = input.entries.filter((entry) => {
    const current = byItem.get(entry.itemId)?.physicalQuantity ?? null;
    if (entry.physicalQuantity === null) return current !== null;
    return current === null || !current.equals(entry.physicalQuantity);
  });
  const session = await tx.countSession.findUnique({
    where: { date_warehouseId_type: { date, warehouseId: input.warehouseId, type: "daily" } },
  });
  // Tanpa perubahan barang dan sesi sudah selesai: tidak ada yang disimpan.
  if (changes.length === 0 && session?.status === "completed") return false;

  for (const entry of changes) {
    const current = byItem.get(entry.itemId);
    if (entry.physicalQuantity === null) {
      // Mutasinya ikut terhapus (relasi cascade).
      await tx.stockCount.delete({ where: { id: current!.id } });
    } else if (current) {
      await tx.stockCount.update({
        where: { id: current.id },
        data: { physicalQuantity: entry.physicalQuantity },
      });
    } else {
      await tx.stockCount.create({
        data: {
          date,
          warehouseId: input.warehouseId,
          itemId: entry.itemId,
          type: "daily",
          physicalQuantity: entry.physicalQuantity,
          createdById: user.userId,
        },
      });
    }
  }

  const remaining = await tx.stockCount.count({
    where: { warehouseId: input.warehouseId, date, type: "daily" },
  });
  if (session) {
    await tx.countSession.update({
      where: { id: session.id },
      data: { status: "completed", noChange: remaining === 0 },
    });
  } else {
    await tx.countSession.create({
      data: {
        date,
        warehouseId: input.warehouseId,
        type: "daily",
        status: "completed",
        noChange: remaining === 0,
        completedById: user.userId,
        completedAt: new Date(),
      },
    });
  }

  await recalculateFrom(
    tx,
    changes.map((entry) => ({ warehouseId: input.warehouseId, itemId: entry.itemId })),
    input.date,
  );
  await writeAudit(tx, {
    tableName: "stock_counts",
    recordId: `${input.warehouseId}:${input.date}`,
    action: "update",
    oldValues: {
      status: session?.status ?? null,
      entries: changes.map((entry) => ({
        itemId: entry.itemId,
        physicalQuantity: byItem.get(entry.itemId)?.physicalQuantity.toString() ?? null,
      })),
    },
    newValues: { status: "completed", entries: changes },
    reason,
    userId: user.userId,
  });
  return true;
}

// Daftar penyesuaian plus (tanda kuning) yang belum ditinjau Super Admin.
export async function listPendingAdjustments(tx: Tx, user: UserContext) {
  assertSuperAdmin(user);
  const rows = await tx.stockMovement.findMany({
    where: { needsReview: true, reviewedAt: null },
    orderBy: [{ date: "desc" }, { id: "desc" }],
    take: 100,
    select: {
      id: true,
      date: true,
      quantity: true,
      warehouse: { select: { id: true, name: true } },
      item: { select: { code: true, name: true, unit: true } },
    },
  });
  return rows.map((row) => ({
    id: row.id,
    date: fromDbDate(row.date),
    quantity: row.quantity.toString(),
    warehouseId: row.warehouse.id,
    warehouse: row.warehouse.name,
    code: row.item.code,
    name: row.item.name,
    unit: row.item.unit,
  }));
}

// Menandai penyesuaian sudah ditinjau. Bila angkanya berubah lewat hitung ulang, tanda kuning muncul lagi.
export async function reviewAdjustment(
  tx: Tx,
  user: UserContext,
  movementId: number,
  note: string | null,
) {
  assertSuperAdmin(user);
  const movement = await tx.stockMovement.findUnique({ where: { id: movementId } });
  if (!movement || !movement.needsReview) throw new BusinessError("NOT_FOUND");
  await tx.stockMovement.update({
    where: { id: movementId },
    data: { reviewedById: user.userId, reviewedAt: new Date(), reviewNote: note },
  });
  await writeAudit(tx, {
    tableName: "stock_movements",
    recordId: movementId,
    action: "approve",
    newValues: { reviewed: true, note },
    userId: user.userId,
  });
}
