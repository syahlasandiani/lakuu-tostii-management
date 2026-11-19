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
import { lockPairs, assertNotBeforeOpening } from "@/server/services/stock-guard";
import { fromDbDate, previousDateKey, todayKey, toDbDate, type DateKey } from "@/server/time";

export type CountEntryInput = { itemId: number; physicalQuantity: string };

// Admin outlet boleh mengirim untuk hari ini atau kemarin (isian kemarin dicatat terlambat).
export function allowedCountDates(today: DateKey = todayKey()) {
  return [today, previousDateKey(today)];
}

// Isian karyawan untuk kemarin dicatat di log dengan alasan otomatis (spesifikasi 3.18).
export function lateReason(user: UserContext, date: DateKey) {
  return user.role === "outlet_admin" && date < todayKey() ? "Isian terlambat (H-1)" : null;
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
  await assertNotBeforeOpening(tx, [warehouseId], date);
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

// Super Admin membatalkan status libur suatu outlet pada tanggal tertentu dengan alasan.
export async function cancelHoliday(
  tx: Tx,
  user: UserContext,
  warehouseId: number,
  date: DateKey,
  reason: string,
) {
  assertSuperAdmin(user);
  await lockPairs(tx, [dayLock(warehouseId)]);
  if (await isMonthClosed(tx, date)) throw new BusinessError("MONTH_CLOSED");
  const holiday = await tx.countSession.findUnique({
    where: {
      date_warehouseId_type: {
        date: toDbDate(date),
        warehouseId,
        type: "daily",
      },
    },
    select: { id: true, status: true },
  });
  if (holiday?.status !== "holiday") {
    throw new BusinessError("NOT_FOUND", "Tanggal ini tidak ditandai libur.");
  }
  await tx.countSession.delete({ where: { id: holiday.id } });
  await writeAudit(tx, {
    tableName: "count_sessions",
    recordId: holiday.id,
    action: "delete",
    oldValues: { date, warehouseId, status: "holiday" },
    reason: reason.trim() || "Status libur dibatalkan oleh Super Admin",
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
      // Stok awal pada tanggal yang sama tetap dihitung: rekap harian dihitung sesudahnya.
      NOT: { stockCount: { date: toDbDate(date), type: "daily" } },
    },
    _sum: { quantity: true },
  });
  return new Map(rows.map((row) => [row.itemId, row._sum.quantity ?? new Prisma.Decimal(0)]));
}

// Barang yang diisi harus terdaftar di gudang itu, aktif, tidak dobel, dan jumlahnya valid.
async function validateEntries(tx: Tx, warehouseId: number, entries: CountEntryInput[]) {
  const seen = new Set<number>();
  const warehouse = await tx.warehouse.findUnique({
    where: { id: warehouseId },
    select: { name: true },
  });
  const registrations = await tx.warehouseItem.findMany({
    where: { warehouseId, itemId: { in: entries.map((entry) => entry.itemId) } },
    select: { itemId: true, item: { select: { name: true, unit: true, status: true } } },
  });
  const byId = new Map(registrations.map((row) => [row.itemId, row.item]));
  for (const entry of entries) {
    if (seen.has(entry.itemId)) {
      throw new BusinessError("INVALID_INPUT", "Satu barang hanya boleh diisi sekali.");
    }
    seen.add(entry.itemId);
    const item = byId.get(entry.itemId);
    if (!item) {
      const other = await tx.item.findUnique({
        where: { id: entry.itemId },
        select: { name: true },
      });
      throw new BusinessError(
        "ITEM_NOT_REGISTERED",
        `${other?.name ?? "Barang"} belum terdaftar di ${warehouse?.name ?? "gudang ini"}. Daftarkan dulu di rincian barang (menu Barang).`,
      );
    }
    if (item.status !== "active") {
      throw new BusinessError("ITEM_INACTIVE", `${item.name} sudah tidak aktif.`);
    }
    assertQuantity(item, entry.physicalQuantity, { allowZero: true });
  }
  return byId;
}

// Kiriman yang bertanggal sampai hari rekap harus sudah diterima dulu: barangnya ikut terhitung di
// "seharusnya ada", jadi rekap tanpa barang itu akan salah menghitung pemakaian.
export async function pendingShipmentsUntil(tx: Tx, warehouseId: number, date: DateKey) {
  return tx.shipment.count({
    where: { toWarehouseId: warehouseId, status: "in_transit", date: { lte: toDbDate(date) } },
  });
}

async function assertNoPendingShipment(tx: Tx, warehouseId: number, date: DateKey) {
  if ((await pendingShipmentsUntil(tx, warehouseId, date)) > 0) {
    throw new BusinessError("SHIPMENT_PENDING");
  }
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
  await assertNoPendingShipment(tx, warehouseId, input.date);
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
      noChange: session.noChange,
      entries: input.entries,
    },
    reason: lateReason(user, input.date),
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
  } else if (!allowedCountDates().includes(date)) {
    throw new BusinessError(
      "COUNT_DATE_NOT_ALLOWED",
      "Libur hanya bisa ditandai untuk hari ini atau kemarin. Hubungi Super Admin.",
    );
  }
  if (await isMonthClosed(tx, date)) throw new BusinessError("MONTH_CLOSED");
  const existing = await tx.countSession.findUnique({
    where: { date_warehouseId_type: { date: toDbDate(date), warehouseId, type: "daily" } },
  });
  // Menandai libur dua kali tidak mengubah apa pun.
  if (existing?.status === "holiday") return existing;
  // Ditolak bila sudah ada laporan stok terkirim, baris hitung, atau pemasukan (spesifikasi 3.8).
  const filled =
    existing !== null ||
    (await tx.stockCount.count({ where: { date: toDbDate(date), warehouseId, type: "daily" } })) >
      0 ||
    (await tx.dailyRevenue.count({ where: { date: toDbDate(date), warehouseId } })) > 0;
  if (filled) throw new BusinessError("HOLIDAY_REJECTED");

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
    newValues: { date, warehouseId, status: "holiday" },
    reason: lateReason(user, date),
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
  // Spesifikasi 3.5: ditolak bila gudang sudah punya mutasi bertanggal sebelum tanggal stok awal.
  const earlier = await tx.stockMovement.count({
    where: { warehouseId: input.warehouseId, date: { lt: toDbDate(input.date) } },
  });
  // Stok awal hanya sekali per gudang.
  const opened = await tx.countSession.count({
    where: { warehouseId: input.warehouseId, type: "opening" },
  });
  if (earlier > 0 || opened > 0) throw new BusinessError("WAREHOUSE_HAS_HISTORY");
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
  await tx.stockCount.createMany({
    data: input.entries.map((entry) => ({
      date: toDbDate(input.date),
      warehouseId: input.warehouseId,
      itemId: entry.itemId,
      type: "opening" as const,
      physicalQuantity: entry.physicalQuantity,
      createdById: user.userId,
    })),
  });
  // Selisih sisa dengan stok tercatat: positif menjadi stok awal, negatif menjadi penyesuaian
  // bertanda kuning, nol tanpa mutasi (spesifikasi 3.5).
  await recalculateFrom(tx, pairs, input.date);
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
  await assertNotBeforeOpening(tx, [input.warehouseId], input.date);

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
    throw new BusinessError("INVALID_INPUT", "Satu barang hanya boleh diisi sekali.");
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
  // Tanpa perubahan barang: tidak ada yang disimpan dan tidak ada log.
  if (changes.length === 0) return false;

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

  // Koreksi tidak mengubah status laporan (spesifikasi 3.8): laporan karyawan tetap terkunci, dan
  // bila karyawan belum mengirim, statusnya tetap "belum".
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
      entries: changes.map((entry) => ({
        itemId: entry.itemId,
        physicalQuantity: byItem.get(entry.itemId)?.physicalQuantity.toString() ?? null,
      })),
    },
    newValues: { entries: changes },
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
    action: "update",
    newValues: { reviewed: true, note },
    userId: user.userId,
  });
}
