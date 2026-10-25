import "server-only";

import type { UserContext } from "@/server/auth/current-user";
import { writeAudit } from "@/server/audit";
import type { Tx } from "@/server/db";
import { BusinessError } from "@/server/errors";
import { assertSuperAdmin } from "@/server/permissions";
import { isMonthClosed } from "@/server/services/periods";
import { assertQuantity } from "@/server/services/quantity-rules";
import { recalculateFrom, type StockPair } from "@/server/services/recalc";
import {
  assertCentralNotNegative,
  lockPairs,
  assertNotBeforeOpening,
} from "@/server/services/stock-guard";
import { fromDbDate, todayKey, toDbDate, type DateKey } from "@/server/time";

export type ShipmentItemInput = { itemId: number; quantity: string };

export type ShipmentInput = {
  date: DateKey;
  toWarehouseId: number;
  note: string | null;
  items: ShipmentItemInput[];
};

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

// Satu barang kiriman menghasilkan dua mutasi pada tanggal yang sama (spesifikasi 3.7):
// keluar dari Pusat dan masuk ke outlet tujuan.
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
    await tx.stockMovement.createMany({
      data: [
        {
          date: toDbDate(input.date),
          warehouseId: centralId,
          itemId: line.itemId,
          quantity: `-${line.quantity}`,
          type: "shipment_out",
          shipmentItemId: created.id,
        },
        {
          date: toDbDate(input.date),
          warehouseId: input.toWarehouseId,
          itemId: line.itemId,
          quantity: line.quantity,
          type: "shipment_in",
          shipmentItemId: created.id,
        },
      ],
    });
  }
}

function pairsFor(centralId: number, warehouseIds: number[], itemIds: number[]): StockPair[] {
  const pairs = new Map<string, StockPair>();
  for (const itemId of itemIds) {
    for (const warehouseId of [centralId, ...warehouseIds]) {
      pairs.set(`${warehouseId}:${itemId}`, { warehouseId, itemId });
    }
  }
  return [...pairs.values()];
}

export async function createShipment(tx: Tx, user: UserContext, input: ShipmentInput) {
  assertSuperAdmin(user);
  await validate(tx, input);
  const central = await centralWarehouse(tx);
  const itemIds = input.items.map((line) => line.itemId);
  const pairs = pairsFor(central.id, [input.toWarehouseId], itemIds);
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
    newValues: { ...input },
    userId: user.userId,
  });
  return shipment;
}

async function loadEditable(tx: Tx, shipmentId: number) {
  const shipment = await tx.shipment.findUnique({
    where: { id: shipmentId },
    include: { items: true },
  });
  if (!shipment) throw new BusinessError("NOT_FOUND");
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
  const before = await loadEditable(tx, shipmentId);
  await validate(tx, input);
  const central = await centralWarehouse(tx);
  const itemIds = [
    ...new Set([
      ...before.items.map((line) => line.itemId),
      ...input.items.map((line) => line.itemId),
    ]),
  ];
  const pairs = pairsFor(central.id, [before.toWarehouseId, input.toWarehouseId], itemIds);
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
  const before = await loadEditable(tx, shipmentId);
  const central = await centralWarehouse(tx);
  const itemIds = before.items.map((line) => line.itemId);
  const pairs = pairsFor(central.id, [before.toWarehouseId], itemIds);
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

// Jumlah kiriman per barang, untuk menghitung "tersedia" di pesan stok Pusat kurang.
function shipped(input: ShipmentInput) {
  return new Map(input.items.map((line) => [line.itemId, line.quantity]));
}
