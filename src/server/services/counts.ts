import "server-only";

import { Prisma } from "@/generated/prisma/client";
import type { UserContext } from "@/server/auth/current-user";
import { writeAudit } from "@/server/audit";
import type { Tx } from "@/server/db";
import { BusinessError } from "@/server/errors";
import { assertSuperAdmin } from "@/server/permissions";
import { formatClock, formatDateKey } from "@/lib/format";
import { isMonthClosed } from "@/server/services/periods";
import { assertQuantity } from "@/server/services/quantity-rules";
import { recalculateFrom } from "@/server/services/recalc";
import {
  assertNotBeforeOpening,
  lockPairs,
  lowestBalanceFrom,
} from "@/server/services/stock-guard";
import { fromDbDate, previousDateKey, todayKey, toDbDate, type DateKey } from "@/server/time";

export type CountEntryInput = { itemId: number; physicalQuantity: string };

// Admin outlet boleh mengirim untuk hari ini atau kemarin (isian kemarin dicatat terlambat).
// Rekap stok kemarin yang belum dikirim (bukan libur), untuk Dashboard dan lonceng outlet. Hari
// sebelum stok awal outlet tercatat tidak dihitung: rekapnya memang tidak bisa dikirim, misalnya
// pada hari pertama sistem dipakai.
export async function missedYesterdayReport(
  tx: Tx,
  warehouseId: number,
  today: DateKey,
): Promise<DateKey | null> {
  const yesterday = previousDateKey(today);
  const [session, opening] = await Promise.all([
    tx.countSession.findUnique({
      where: { date_warehouseId_type: { date: toDbDate(yesterday), warehouseId, type: "daily" } },
      select: { id: true },
    }),
    tx.countSession.findFirst({
      where: { warehouseId, type: "opening", date: { lte: toDbDate(yesterday) } },
      select: { id: true },
    }),
  ]);
  return !session && opening ? yesterday : null;
}

export function allowedCountDates(today: DateKey = todayKey()) {
  return [today, previousDateKey(today)];
}

// Isian karyawan untuk kemarin dicatat di log dengan alasan otomatis (spesifikasi 3.18).
export function lateReason(user: UserContext, date: DateKey) {
  return user.role === "outlet_admin" && date < todayKey() ? "Isian terlambat (H-1)" : null;
}

// Kunci per outlet per hari (barang 0), dipakai Cek Stok, libur, dan penerimaan kiriman, supaya dua
// isian bersamaan (misalnya libur dan rekap stok) tidak sama-sama lolos.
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

// Mengirim laporan stok pada tanggal libur (spesifikasi 3.8): minta konfirmasi dulu; bila disetujui,
// status libur dihapus (tercatat di log beserta alasannya) lalu laporan disimpan.
async function cancelHolidayForReport(
  tx: Tx,
  user: UserContext,
  input: { warehouseId: number; date: DateKey; confirm?: boolean },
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
    warehouseId: input.warehouseId,
    recordId: holiday.id,
    action: "delete",
    oldValues: { date: input.date, warehouseId: input.warehouseId, status: "holiday" },
    reason: "Libur dibatalkan karena laporan stok dikirim",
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
    warehouseId: warehouseId,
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
      // Stok awal pada tanggal yang sama tetap dihitung: rekap harian dan opname dihitung sesudahnya.
      NOT: { stockCount: { date: toDbDate(date), type: { in: ["daily", "stocktake"] } } },
    },
    _sum: { quantity: true },
  });
  return new Map(rows.map((row) => [row.itemId, row._sum.quantity ?? new Prisma.Decimal(0)]));
}

// Barang yang diisi harus terdaftar di gudang itu, aktif, tidak dobel, dan jumlahnya valid.
export async function validateEntries(tx: Tx, warehouseId: number, entries: CountEntryInput[]) {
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
    warehouseId: warehouseId,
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

// "Hari ini libur": rekap stok tanggal itu tidak perlu dikirim; ditolak bila sudah ada data.
// Hanya admin outlet, untuk outletnya sendiri, hari ini atau kemarin. Super Admin tidak mengisi
// rekap stok (termasuk menandai libur); ia hanya mengoreksi laporan yang sudah dikirim dan bisa
// membatalkan libur yang salah. Menandai libur dua kali tidak mengubah apa pun.
export async function markHoliday(tx: Tx, user: UserContext, date: DateKey) {
  const warehouseId = assertOutletAdmin(user);
  await lockPairs(tx, [dayLock(warehouseId)]);
  if (!allowedCountDates().includes(date)) {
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
  // Ditolak bila sudah ada laporan stok terkirim atau baris hitung (spesifikasi 3.8).
  const filled =
    existing !== null ||
    (await tx.stockCount.count({ where: { date: toDbDate(date), warehouseId, type: "daily" } })) >
      0;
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
    warehouseId: warehouseId,
    recordId: session.id,
    action: "create",
    newValues: { date, warehouseId, status: "holiday" },
    reason: lateReason(user, date),
    userId: user.userId,
  });
  return session;
}

// Gudang yang belum punya stok awal. Mutasi yang sudah ada (misalnya pembelian Pusat yang dicatat
// lebih dulu) tidak menutup jalan: stok awal tetap bisa diatur paling lambat pada tanggal mutasi
// pertamanya (firstMovement).
export async function warehousesWithoutOpening(tx: Tx) {
  const warehouses = await tx.warehouse.findMany({
    where: { countSessions: { none: { type: "opening" } } },
    orderBy: [{ type: "asc" }, { name: "asc" }],
    select: { id: true, name: true, type: true },
  });
  if (warehouses.length === 0) return [];
  const first = await tx.stockMovement.groupBy({
    by: ["warehouseId"],
    where: { warehouseId: { in: warehouses.map((warehouse) => warehouse.id) } },
    _min: { date: true },
  });
  const firstById = new Map(
    first.map((row) => [row.warehouseId, row._min.date ? fromDbDate(row._min.date) : null]),
  );
  return warehouses.map((warehouse) => ({
    ...warehouse,
    firstMovement: firstById.get(warehouse.id) ?? null,
  }));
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
  // Stok awal hanya sekali per gudang.
  const opened = await tx.countSession.count({
    where: { warehouseId: input.warehouseId, type: "opening" },
  });
  if (opened > 0) throw new BusinessError("WAREHOUSE_HAS_HISTORY");
  // Spesifikasi 3.5: ditolak bila gudang sudah punya mutasi bertanggal sebelum tanggal stok awal.
  const earliest = await tx.stockMovement.findFirst({
    where: { warehouseId: input.warehouseId, date: { lt: toDbDate(input.date) } },
    orderBy: { date: "asc" },
    select: { date: true },
  });
  if (earliest) {
    throw new BusinessError(
      "OPENING_AFTER_MOVEMENT",
      `Tanggal hitung paling lambat ${formatDateKey(fromDbDate(earliest.date))}, hari pertama ada catatan stok di gudang ini.`,
    );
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
  // Selisih sisa dengan stok tercatat: positif menjadi stok awal, negatif menjadi penyesuaian,
  // nol tanpa mutasi (spesifikasi 3.5).
  await recalculateFrom(tx, pairs, input.date);
  await writeAudit(tx, {
    tableName: "count_sessions",
    warehouseId: input.warehouseId,
    recordId: session.id,
    action: "create",
    newValues: { type: "opening", ...input },
    userId: user.userId,
  });
  return session;
}

// Koreksi rekap stok oleh Super Admin: hanya laporan yang sudah dikirim admin outlet (bukan libur),
// alasan wajib. Super Admin tidak mengisi laporan yang belum dikirim; tanpa koreksi, laporan
// dianggap benar. physicalQuantity null menghapus hitung fisik barang itu. Untuk Gudang Pusat,
// yang dikoreksi adalah opname tanggal itu (harus sudah ada), dan stok Pusat tidak boleh menjadi
// minus pada tanggal mana pun sesudahnya.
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
  const warehouse = await tx.warehouse.findUnique({ where: { id: input.warehouseId } });
  if (!warehouse) throw new BusinessError("NOT_FOUND");
  const central = warehouse.type === "central";
  const type = central ? ("stocktake" as const) : ("daily" as const);
  if (input.date > todayKey()) throw new BusinessError("FUTURE_DATE");
  if (await isMonthClosed(tx, input.date)) throw new BusinessError("MONTH_CLOSED");
  await assertNotBeforeOpening(tx, [input.warehouseId], input.date);
  const session = await tx.countSession.findUnique({
    where: {
      date_warehouseId_type: {
        date: toDbDate(input.date),
        warehouseId: input.warehouseId,
        type,
      },
    },
  });
  if (session?.status !== "completed") {
    throw new BusinessError(central ? "STOCKTAKE_NOT_FOUND" : "COUNT_NOT_SENT");
  }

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
    where: { warehouseId: input.warehouseId, date, type },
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
          type,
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
  if (central) {
    await assertStocktakeKeepsCentralPositive(
      tx,
      input.warehouseId,
      changes.map((entry) => entry.itemId),
      input.date,
    );
  }
  await writeAudit(tx, {
    tableName: "stock_counts",
    warehouseId: input.warehouseId,
    recordId: `${input.warehouseId}:${input.date}`,
    action: "update",
    oldValues: {
      entries: changes.map((entry) => ({
        itemId: entry.itemId,
        physicalQuantity: byItem.get(entry.itemId)?.physicalQuantity.toString() ?? null,
      })),
    },
    newValues: { ...(central ? { type } : {}), entries: changes },
    reason,
    userId: user.userId,
  });
  return true;
}

// Opname bertanggal mundur menjadi saldo baru Pusat; kiriman sesudahnya tetap mengurangi saldo itu.
// Bila akibatnya stok Pusat minus pada suatu tanggal, opname ditolak dengan pesan yang menyebut
// tanggalnya, karena berarti tanggal opname atau isiannya keliru.
export async function assertStocktakeKeepsCentralPositive(
  tx: Tx,
  centralId: number,
  itemIds: number[],
  date: DateKey,
) {
  for (const itemId of [...new Set(itemIds)]) {
    const lowest = await lowestBalanceFrom(tx, centralId, itemId, date);
    if (!lowest.balance.isNegative()) continue;
    const item = await tx.item.findUniqueOrThrow({ where: { id: itemId }, select: { name: true } });
    throw new BusinessError(
      "STOCKTAKE_NEGATIVE",
      `Dengan hasil opname ini, stok ${item.name} di Pusat menjadi minus pada ${formatDateKey(lowest.date)} karena barang yang dikirim sesudahnya. Periksa lagi tanggal opname atau isiannya.`,
    );
  }
}
