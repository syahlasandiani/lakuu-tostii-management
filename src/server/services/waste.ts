import "server-only";

import { Prisma, type WasteReason } from "@/generated/prisma/client";
import { formatQuantity } from "@/lib/format";
import type { UserContext } from "@/server/auth/current-user";
import { writeAudit } from "@/server/audit";
import type { Tx } from "@/server/db";
import { BusinessError } from "@/server/errors";
import { isSuperAdmin } from "@/server/permissions";
import { allowedCountDates, dayLock, expectedQuantities } from "@/server/services/counts";
import { isMonthClosed } from "@/server/services/periods";
import { assertQuantity } from "@/server/services/quantity-rules";
import { recalculateFrom } from "@/server/services/recalc";
import {
  assertCentralNotNegative,
  assertNoStocktakeOn,
  assertNotBeforeOpening,
  lockPairs,
} from "@/server/services/stock-guard";
import { fromDbDate, todayKey, toDbDate, type DateKey } from "@/server/time";

// Catatan waste (keputusan 3 Desember 2026): barang terbuang per kejadian dengan kategori. Satu
// catatan = satu mutasi keluar jenis waste bertanggal kejadian. Rekap stok malam menghitung
// pemakaian dari "seharusnya ada" yang sudah dikurangi waste, jadi waste tidak tercampur pemakaian.
//
// Siapa dan kapan:
// - Admin outlet: hanya outletnya, hari ini atau kemarin, selama rekap stok tanggal itu belum
//   dikirim (rekap yang terkirim terkunci).
// - Super Admin: lokasi mana pun termasuk Gudang Pusat, tanggal sampai hari ini, bulan terbuka.
//   Untuk Pusat, tanggal yang sudah diopname ditolak dan stok Pusat tidak boleh minus sesudahnya.
// Jumlah waste tidak boleh melebihi stok tercatat pada tanggal itu. Tanpa persetujuan.

export const WASTE_REASONS: WasteReason[] = [
  "expired",
  "damaged",
  "spilled",
  "production_error",
  "tester",
  "staff_meal",
];

export type WasteInput = {
  date: DateKey;
  warehouseId: number;
  itemId: number;
  quantity: string;
  reason: WasteReason;
  note: string | null;
};

// Admin outlet hanya boleh hari ini atau kemarin, dan rekap tanggal itu belum dikirim.
async function assertOutletDayOpen(tx: Tx, warehouseId: number, date: DateKey) {
  if (!allowedCountDates().includes(date)) {
    throw new BusinessError(
      "COUNT_DATE_NOT_ALLOWED",
      "Barang terbuang hanya bisa dicatat untuk hari ini atau kemarin. Hubungi Super Admin untuk tanggal lain.",
    );
  }
  const sent = await tx.countSession.findUnique({
    where: { date_warehouseId_type: { date: toDbDate(date), warehouseId, type: "daily" } },
    select: { status: true },
  });
  if (sent?.status === "completed") throw new BusinessError("WASTE_COUNT_SENT");
}

function assertAccess(user: UserContext, warehouseId: number) {
  if (isSuperAdmin(user)) return;
  if (user.role !== "outlet_admin" || user.warehouseId !== warehouseId) {
    throw new BusinessError("UNAUTHORIZED");
  }
}

export async function recordWaste(tx: Tx, user: UserContext, input: WasteInput) {
  assertAccess(user, input.warehouseId);
  if (!WASTE_REASONS.includes(input.reason)) {
    throw new BusinessError("INVALID_INPUT", "Pilih kategori.");
  }
  const pair = { warehouseId: input.warehouseId, itemId: input.itemId };
  await lockPairs(tx, [dayLock(input.warehouseId), pair]);

  if (input.date > todayKey()) throw new BusinessError("FUTURE_DATE");
  if (await isMonthClosed(tx, input.date)) throw new BusinessError("MONTH_CLOSED");
  if (!isSuperAdmin(user)) await assertOutletDayOpen(tx, input.warehouseId, input.date);
  await assertNotBeforeOpening(tx, [input.warehouseId], input.date);
  await assertNoStocktakeOn(tx, [pair], [input.date]);

  const registration = await tx.warehouseItem.findUnique({
    where: { itemId_warehouseId: { itemId: input.itemId, warehouseId: input.warehouseId } },
    select: {
      item: { select: { name: true, unit: true, status: true } },
      warehouse: { select: { name: true, type: true } },
    },
  });
  if (!registration) throw new BusinessError("ITEM_NOT_REGISTERED");
  const { item, warehouse } = registration;
  if (item.status !== "active") {
    throw new BusinessError("ITEM_INACTIVE", `${item.name} sudah tidak aktif.`);
  }
  assertQuantity(item, input.quantity);

  // Stok tercatat pada akhir tanggal itu (sebelum rekap malamnya): waste tidak boleh melebihi.
  const available =
    (await expectedQuantities(tx, input.warehouseId, input.date, [input.itemId])).get(
      input.itemId,
    ) ?? new Prisma.Decimal(0);
  if (available.lessThan(input.quantity)) {
    throw new BusinessError(
      "WASTE_EXCEEDS_STOCK",
      `Stok ${item.name} di ${warehouse.name} tercatat ${formatQuantity(Number(available), item.unit)}. Jumlah barang terbuang tidak bisa lebih dari itu.`,
    );
  }

  const note = input.note?.trim() || null;
  const record = await tx.wasteRecord.create({
    data: {
      date: toDbDate(input.date),
      warehouseId: input.warehouseId,
      itemId: input.itemId,
      quantity: input.quantity,
      reason: input.reason,
      note,
      createdById: user.userId,
    },
  });
  await tx.stockMovement.create({
    data: {
      date: toDbDate(input.date),
      warehouseId: input.warehouseId,
      itemId: input.itemId,
      quantity: new Prisma.Decimal(input.quantity).neg(),
      type: "waste",
      wasteRecordId: record.id,
    },
  });
  // Rekap stok pada atau sesudah tanggal ini dihitung ulang: pemakaiannya berkurang sebesar waste.
  await recalculateFrom(tx, [pair], input.date);
  if (warehouse.type === "central") {
    await assertCentralNotNegative(tx, input.warehouseId, [input.itemId], input.date);
  }
  await writeAudit(tx, {
    tableName: "waste_records",
    warehouseId: input.warehouseId,
    recordId: record.id,
    action: "create",
    newValues: { ...input, note },
    userId: user.userId,
  });
  return record;
}

// Membatalkan catatan waste yang salah: catatan tetap ada beserta alasan pembatalan, mutasinya
// dihapus sehingga stok dan pemakaian kembali seperti sebelum dicatat. Aturan tanggal dan akses
// sama dengan saat mencatat.
export async function cancelWaste(tx: Tx, user: UserContext, wasteId: number, reason: string) {
  const trimmed = reason.trim();
  if (trimmed.length < 3) throw new BusinessError("REASON_REQUIRED");
  const record = await tx.wasteRecord.findUnique({ where: { id: wasteId } });
  // Catatan outlet lain diperlakukan seperti tidak ada.
  if (!record || (!isSuperAdmin(user) && user.warehouseId !== record.warehouseId)) {
    throw new BusinessError("NOT_FOUND");
  }
  assertAccess(user, record.warehouseId);
  const pair = { warehouseId: record.warehouseId, itemId: record.itemId };
  await lockPairs(tx, [dayLock(record.warehouseId), pair]);
  const date = fromDbDate(record.date);
  if (record.cancelledAt) throw new BusinessError("WASTE_CANCELLED");
  if (await isMonthClosed(tx, date)) throw new BusinessError("MONTH_CLOSED");
  if (!isSuperAdmin(user)) await assertOutletDayOpen(tx, record.warehouseId, date);
  await assertNoStocktakeOn(tx, [pair], [date]);

  await tx.stockMovement.deleteMany({ where: { wasteRecordId: record.id } });
  await tx.wasteRecord.update({
    where: { id: record.id },
    data: { cancelledAt: new Date(), cancelledById: user.userId, cancelReason: trimmed },
  });
  await recalculateFrom(tx, [pair], date);
  await writeAudit(tx, {
    tableName: "waste_records",
    warehouseId: record.warehouseId,
    recordId: record.id,
    action: "update",
    oldValues: {
      date,
      warehouseId: record.warehouseId,
      itemId: record.itemId,
      quantity: record.quantity,
      reason: record.reason,
    },
    newValues: { cancelled: true },
    reason: trimmed,
    userId: user.userId,
  });
}
