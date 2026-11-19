import "server-only";

import { Prisma, type ShortfallAction } from "@/generated/prisma/client";
import type { UserContext } from "@/server/auth/current-user";
import { writeAudit } from "@/server/audit";
import type { Tx } from "@/server/db";
import { BusinessError } from "@/server/errors";
import { assertSuperAdmin } from "@/server/permissions";
import { assertOutletAdmin, dayLock } from "@/server/services/counts";
import { isMonthClosed } from "@/server/services/periods";
import { assertQuantity } from "@/server/services/quantity-rules";
import { recalculateFrom, type StockPair } from "@/server/services/recalc";
import {
  assertCentralNotNegative,
  lockPairs,
  assertNotBeforeOpening,
} from "@/server/services/stock-guard";
import { fromDbDate, nextDateKey, todayKey, toDbDate, type DateKey } from "@/server/time";

export type ShipmentItemInput = { itemId: number; quantity: string };

export type ShipmentInput = {
  date: DateKey;
  toWarehouseId: number;
  note: string | null;
  items: ShipmentItemInput[];
};

export type ReceiptLineInput = { itemId: number; receivedQuantity: string };

async function centralWarehouse(tx: Tx) {
  return tx.warehouse.findFirstOrThrow({
    where: { type: "central" },
    select: { id: true, name: true },
  });
}

async function validate(tx: Tx, input: ShipmentInput) {
  if (input.items.length === 0) throw new BusinessError("ITEMS_REQUIRED");
  if (input.date > todayKey()) throw new BusinessError("FUTURE_DATE");
  if (await isMonthClosed(tx, input.date)) throw new BusinessError("MONTH_CLOSED");
  const central = await centralWarehouse(tx);
  await assertNotBeforeOpening(tx, [central.id, input.toWarehouseId], input.date);

  const destination = await tx.warehouse.findUnique({
    where: { id: input.toWarehouseId },
    select: { type: true, name: true },
  });
  if (!destination || destination.type !== "outlet") throw new BusinessError("NOT_OUTLET");

  const seen = new Set<number>();
  for (const line of input.items) {
    if (!(Number(line.quantity) > 0)) throw new BusinessError("INVALID_QUANTITY");
    if (seen.has(line.itemId)) {
      throw new BusinessError("INVALID_INPUT", "Satu barang cukup ditulis sekali per pengiriman.");
    }
    seen.add(line.itemId);
    const registration = await tx.warehouseItem.findUnique({
      where: { itemId_warehouseId: { itemId: line.itemId, warehouseId: input.toWarehouseId } },
      select: { item: { select: { name: true, status: true, unit: true } } },
    });
    if (!registration) {
      const item = await tx.item.findUnique({ where: { id: line.itemId }, select: { name: true } });
      throw new BusinessError(
        "ITEM_NOT_REGISTERED",
        `${item?.name ?? "Barang"} belum terdaftar di ${destination.name}. Daftarkan dulu di rincian barang (menu Barang).`,
      );
    }
    if (registration.item.status !== "active") {
      throw new BusinessError("ITEM_INACTIVE", `${registration.item.name} sudah tidak aktif.`);
    }
    assertQuantity(registration.item, line.quantity);
  }
}

// Saat dicatat, barang hanya keluar dari Gudang Pusat (status diantar). Mutasi masuk ke outlet
// baru dibuat ketika admin outlet menekan Diterima (receiveShipment).
async function createItemsWithMovements(
  tx: Tx,
  shipmentId: number,
  centralId: number,
  input: ShipmentInput,
) {
  for (const line of input.items) {
    const created = await tx.shipmentItem.create({
      data: { shipmentId, itemId: line.itemId, quantity: line.quantity },
    });
    await tx.stockMovement.create({
      data: {
        date: toDbDate(input.date),
        warehouseId: centralId,
        itemId: line.itemId,
        quantity: `-${line.quantity}`,
        type: "shipment_out",
        shipmentItemId: created.id,
      },
    });
  }
}

function centralPairs(centralId: number, itemIds: number[]): StockPair[] {
  return [...new Set(itemIds)].map((itemId) => ({ warehouseId: centralId, itemId }));
}

export async function createShipment(tx: Tx, user: UserContext, input: ShipmentInput) {
  assertSuperAdmin(user);
  await validate(tx, input);
  const central = await centralWarehouse(tx);
  const itemIds = input.items.map((line) => line.itemId);
  const pairs = centralPairs(central.id, itemIds);
  await lockPairs(tx, pairs);

  const shipment = await tx.shipment.create({
    data: {
      date: toDbDate(input.date),
      toWarehouseId: input.toWarehouseId,
      createdById: user.userId,
      note: input.note,
    },
  });
  await createItemsWithMovements(tx, shipment.id, central.id, input);
  await assertCentralNotNegative(tx, central.id, itemIds, input.date, shipped(input));
  await recalculateFrom(tx, pairs, input.date);
  await writeAudit(tx, {
    tableName: "shipments",
    recordId: shipment.id,
    action: "create",
    newValues: { ...input, status: "in_transit" },
    userId: user.userId,
  });
  return shipment;
}

// Hanya kiriman yang masih diantar yang boleh diubah atau dibatalkan. Setelah diterima outlet,
// isinya terkunci; barang yang kurang diputuskan lewat resolveShortfall.
async function loadEditable(tx: Tx, shipmentId: number) {
  const shipment = await tx.shipment.findUnique({
    where: { id: shipmentId },
    include: { items: true },
  });
  if (!shipment) throw new BusinessError("NOT_FOUND");
  if (shipment.purchaseId !== null) throw new BusinessError("SHIPMENT_FROM_PURCHASE");
  if (shipment.status !== "in_transit") throw new BusinessError("SHIPMENT_RECEIVED");
  if (await isMonthClosed(tx, fromDbDate(shipment.date))) throw new BusinessError("MONTH_CLOSED");
  return shipment;
}

// Koreksi pengiriman hanya oleh Super Admin. Mutasinya dibuat ulang lalu stok Pusat diperiksa lagi.
export async function updateShipment(
  tx: Tx,
  user: UserContext,
  shipmentId: number,
  input: ShipmentInput,
) {
  assertSuperAdmin(user);
  // Kunci baris kiriman dulu supaya tidak bersamaan dengan admin outlet yang menekan Diterima.
  await lockShipment(tx, shipmentId);
  const before = await loadEditable(tx, shipmentId);
  await validate(tx, input);
  const central = await centralWarehouse(tx);
  const itemIds = [
    ...new Set([
      ...before.items.map((line) => line.itemId),
      ...input.items.map((line) => line.itemId),
    ]),
  ];
  const pairs = centralPairs(central.id, itemIds);
  await lockPairs(tx, pairs);

  const oldDate = fromDbDate(before.date);

  await tx.shipmentItem.deleteMany({ where: { shipmentId } });
  await tx.shipment.update({
    where: { id: shipmentId },
    data: {
      date: toDbDate(input.date),
      toWarehouseId: input.toWarehouseId,
      note: input.note,
    },
  });
  await createItemsWithMovements(tx, shipmentId, central.id, input);

  const fromDate = oldDate < input.date ? oldDate : input.date;
  await assertCentralNotNegative(tx, central.id, itemIds, fromDate, shipped(input));
  await recalculateFrom(tx, pairs, fromDate);
  await writeAudit(tx, {
    tableName: "shipments",
    recordId: shipmentId,
    action: "update",
    oldValues: {
      date: oldDate,
      toWarehouseId: before.toWarehouseId,
      note: before.note,
      items: before.items.map(({ itemId, quantity }) => ({ itemId, quantity })),
    },
    newValues: { ...input },
    userId: user.userId,
  });
}

// Membatalkan pengiriman (spesifikasi 3.7): baris pengiriman dan mutasinya dihapus, isinya tetap
// tersimpan di log beserta alasannya. Alasan wajib, minimal 3 karakter.
export async function cancelShipment(
  tx: Tx,
  user: UserContext,
  shipmentId: number,
  reason: string,
) {
  assertSuperAdmin(user);
  if (reason.trim().length < 3) {
    throw new BusinessError("INVALID_INPUT", "Tulis alasan pembatalan.");
  }
  await lockShipment(tx, shipmentId);
  const before = await loadEditable(tx, shipmentId);
  const central = await centralWarehouse(tx);
  const pairs = centralPairs(
    central.id,
    before.items.map((line) => line.itemId),
  );
  await lockPairs(tx, pairs);

  // Barang dan mutasinya ikut terhapus (relasi cascade).
  await tx.shipment.delete({ where: { id: shipmentId } });
  await recalculateFrom(tx, pairs, fromDbDate(before.date));
  await writeAudit(tx, {
    tableName: "shipments",
    recordId: shipmentId,
    action: "delete",
    oldValues: {
      date: fromDbDate(before.date),
      toWarehouseId: before.toWarehouseId,
      note: before.note,
      items: before.items.map(({ itemId, quantity }) => ({ itemId, quantity })),
    },
    reason: reason.trim(),
    userId: user.userId,
  });
}

// Admin outlet memeriksa barang yang diantar pemilik lalu menekan Diterima. Jumlah diterima
// boleh kurang dari yang dikirim (alasan wajib), tidak boleh lebih. Stok outlet bertambah
// sebesar jumlah diterima, bertanggal tanggal kirim (lihat stockInDate). Sesudah diterima,
// kiriman terkunci untuk semua orang.
export async function receiveShipment(
  tx: Tx,
  user: UserContext,
  shipmentId: number,
  input: { items: ReceiptLineInput[]; note: string | null },
) {
  const warehouseId = assertOutletAdmin(user);
  await lockShipment(tx, shipmentId);
  const shipment = await tx.shipment.findUnique({
    where: { id: shipmentId },
    include: { items: { include: { item: { select: { name: true, unit: true } } } } },
  });
  // Kiriman ke outlet lain diperlakukan seperti tidak ada.
  if (!shipment || shipment.toWarehouseId !== warehouseId) throw new BusinessError("NOT_FOUND");
  if (shipment.status !== "in_transit") throw new BusinessError("SHIPMENT_ALREADY_RECEIVED");

  const byItem = new Map(input.items.map((line) => [line.itemId, line.receivedQuantity]));
  if (byItem.size !== input.items.length || byItem.size !== shipment.items.length) {
    throw new BusinessError("INVALID_INPUT", "Isi jumlah diterima untuk setiap barang.");
  }
  let short = false;
  for (const line of shipment.items) {
    const received = byItem.get(line.itemId);
    if (received === undefined) {
      throw new BusinessError("INVALID_INPUT", "Isi jumlah diterima untuk setiap barang.");
    }
    assertQuantity(line.item, received, { allowZero: true });
    if (line.quantity.lessThan(received)) {
      throw new BusinessError(
        "INVALID_QUANTITY",
        `${line.item.name} diterima tidak boleh lebih dari yang dikirim. Bila memang ada barang tambahan, minta Super Admin mencatat kiriman baru.`,
      );
    }
    if (line.quantity.greaterThan(received)) short = true;
  }
  const note = input.note?.trim() || null;
  if (short && (!note || note.length < 3)) throw new BusinessError("SHORTFALL_NOTE_REQUIRED");

  const pairs = shipment.items.map((line) => ({ warehouseId, itemId: line.itemId }));
  // Sama dengan kunci rekap stok harian, supaya rekap tidak terkirim di tengah penerimaan.
  await lockPairs(tx, [dayLock(warehouseId), ...pairs]);
  const date = await stockInDate(tx, warehouseId, fromDbDate(shipment.date));
  if (await isMonthClosed(tx, date)) throw new BusinessError("MONTH_CLOSED");

  for (const line of shipment.items) {
    const received = new Prisma.Decimal(byItem.get(line.itemId)!);
    await tx.shipmentItem.update({
      where: { id: line.id },
      data: { receivedQuantity: received },
    });
    if (received.isZero()) continue;
    await tx.stockMovement.create({
      data: {
        date: toDbDate(date),
        warehouseId,
        itemId: line.itemId,
        quantity: received,
        type: "shipment_in",
        shipmentItemId: line.id,
      },
    });
  }
  await tx.shipment.update({
    where: { id: shipmentId },
    data: {
      status: "received",
      receivedById: user.userId,
      receivedAt: new Date(),
      receiptNote: short ? note : null,
    },
  });
  // Rekap pada tanggal kirim dan sesudahnya dihitung ulang dengan barang yang baru masuk.
  await recalculateFrom(tx, pairs, date);
  await writeAudit(tx, {
    tableName: "shipments",
    recordId: shipmentId,
    action: "update",
    oldValues: { status: "in_transit" },
    newValues: {
      status: "received",
      stockDate: date,
      items: shipment.items.map((line) => ({
        itemId: line.itemId,
        quantity: line.quantity,
        receivedQuantity: byItem.get(line.itemId),
      })),
    },
    reason: short ? note : "Diterima outlet",
    userId: user.userId,
  });
}

const shortfallLabel: Record<ShortfallAction, string> = {
  returned: "Selisih dibawa kembali ke Gudang Pusat",
  lost: "Selisih dicatat hilang atau rusak",
};

// Super Admin memutuskan barang kiriman yang diterima kurang. "Kembali ke Pusat" mengembalikan
// selisihnya ke stok Gudang Pusat pada tanggal kirim (barang tidak jadi keluar, atau untuk kiriman
// dari pembelian: dibawa pulang dan disimpan di Pusat). "Hilang" tidak mengubah stok: barang sudah
// keluar Pusat (atau tidak pernah masuk Pusat) dan tidak pernah masuk outlet. Alasan wajib.
export async function resolveShortfall(
  tx: Tx,
  user: UserContext,
  shipmentItemId: number,
  input: { action: ShortfallAction; note: string | null },
) {
  assertSuperAdmin(user);
  const line = await tx.shipmentItem.findUnique({
    where: { id: shipmentItemId },
    include: { shipment: true, item: { select: { name: true } } },
  });
  if (!line || line.shipment.status !== "received" || line.receivedQuantity === null) {
    throw new BusinessError("NOT_FOUND");
  }
  const shortfall = line.quantity.sub(line.receivedQuantity);
  if (!shortfall.greaterThan(0)) throw new BusinessError("NOT_FOUND");
  const note = input.note?.trim() || null;
  if (input.action === "lost" && (!note || note.length < 3)) {
    throw new BusinessError("REASON_REQUIRED");
  }
  const date = fromDbDate(line.shipment.date);
  if (await isMonthClosed(tx, date)) throw new BusinessError("MONTH_CLOSED");

  const central = await centralWarehouse(tx);
  const pair = { warehouseId: central.id, itemId: line.itemId };
  // Kiriman dari pembelian langsung bisa berisi barang yang tidak terdaftar di Gudang Pusat.
  if (input.action === "returned") {
    const registered = await tx.warehouseItem.findUnique({
      where: { itemId_warehouseId: { itemId: line.itemId, warehouseId: central.id } },
      select: { itemId: true },
    });
    if (!registered) {
      throw new BusinessError(
        "ITEM_NOT_REGISTERED",
        `${line.item.name} belum terdaftar di ${central.name}. Daftarkan dulu di rincian barang (menu Barang), atau catat sebagai hilang.`,
      );
    }
  }
  await lockPairs(tx, [pair]);
  // Hanya satu keputusan per barang, juga bila dua Super Admin menekan bersamaan.
  const updated = await tx.shipmentItem.updateMany({
    where: { id: shipmentItemId, shortfallAction: null },
    data: {
      shortfallAction: input.action,
      shortfallNote: note,
      resolvedById: user.userId,
      resolvedAt: new Date(),
    },
  });
  if (updated.count === 0) throw new BusinessError("SHORTFALL_RESOLVED");

  if (input.action === "returned") {
    await tx.stockMovement.create({
      data: {
        date: line.shipment.date,
        warehouseId: central.id,
        itemId: line.itemId,
        quantity: shortfall,
        type: "shipment_in",
        shipmentItemId: line.id,
      },
    });
    await recalculateFrom(tx, [pair], date);
  }
  await writeAudit(tx, {
    tableName: "shipments",
    recordId: line.shipmentId,
    action: "update",
    newValues: {
      itemId: line.itemId,
      shortfall,
      shortfallAction: input.action,
    },
    reason: note ? `${shortfallLabel[input.action]}: ${note}` : shortfallLabel[input.action],
    userId: user.userId,
  });
}

// Tanggal barang kiriman masuk stok outlet: tanggal kirim, kecuali rekap stok tanggal itu sudah
// dikirim (barang sampai setelah outlet menghitung sisa). Maka barang masuk hari sesudahnya, supaya
// barang yang belum sampai tidak terhitung sebagai pemakaian (keputusan 13 Okt). Rekap sesudah
// tanggal kirim tidak bisa dikirim selama kiriman belum diterima, jadi paling jauh besok.
async function stockInDate(tx: Tx, warehouseId: number, shipmentDate: DateKey) {
  let date = shipmentDate;
  for (;;) {
    const counted = await tx.countSession.findUnique({
      where: { date_warehouseId_type: { date: toDbDate(date), warehouseId, type: "daily" } },
      select: { status: true },
    });
    if (counted?.status !== "completed") return date;
    date = nextDateKey(date);
  }
}

// Kunci baris kiriman sampai transaksi selesai (ubah, batal, dan terima tidak boleh bersamaan).
async function lockShipment(tx: Tx, shipmentId: number) {
  await tx.$queryRaw`SELECT id FROM shipments WHERE id = ${shipmentId} FOR UPDATE`;
}

// Jumlah kiriman per barang, untuk menghitung "tersedia" di pesan stok Pusat kurang.
function shipped(input: ShipmentInput) {
  return new Map(input.items.map((line) => [line.itemId, line.quantity]));
}
