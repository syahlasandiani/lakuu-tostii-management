import "server-only";

import type { UserContext } from "@/server/auth/current-user";
import { writeAudit } from "@/server/audit";
import type { Tx } from "@/server/db";
import { BusinessError } from "@/server/errors";
import { assertSuperAdmin } from "@/server/permissions";
import { isMonthClosed } from "@/server/services/periods";
import { assertQuantity } from "@/server/services/quantity-rules";
import { recalculateFrom, type StockPair } from "@/server/services/recalc";
import { lockPairs, lowestBalanceFrom } from "@/server/services/stock-guard";
import { fromDbDate, nextDateKey, todayKey, toDbDate, type DateKey } from "@/server/time";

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

// Kiriman bertanggal hari ini yang dicatat setelah outlet tujuan menekan Selesai dihitung masuk besok,
// supaya barang yang belum sampai tidak terhitung sebagai pemakaian (docs/decisions.md, 2026-10-13).
async function effectiveDateFor(tx: Tx, date: DateKey, toWarehouseId: number) {
  if (date !== todayKey()) return date;
  const session = await tx.countSession.findUnique({
    where: {
      date_warehouseId_type: { date: toDbDate(date), warehouseId: toWarehouseId, type: "daily" },
    },
    select: { status: true },
  });
  return session?.status === "completed" ? nextDateKey(date) : date;
}

async function validate(tx: Tx, input: ShipmentInput) {
  if (input.items.length === 0) throw new BusinessError("ITEMS_REQUIRED");
  if (input.date > todayKey()) throw new BusinessError("FUTURE_DATE");
  if (await isMonthClosed(tx, input.date)) throw new BusinessError("MONTH_CLOSED");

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
        `${item?.name ?? "Barang"} belum terdaftar di ${destination.name}. Daftarkan dulu di Master data.`,
      );
    }
    if (registration.item.status !== "active") {
      throw new BusinessError("ITEM_INACTIVE", `${registration.item.name} sudah tidak aktif.`);
    }
    assertQuantity(registration.item, line.quantity);
  }
}

// Setelah mutasi ditulis: stok Pusat tidak boleh minus pada tanggal mana pun sejak `fromDate`.
// Semua barang yang kurang dikumpulkan dalam satu pesan.
async function assertCentralNotNegative(
  tx: Tx,
  centralId: number,
  itemIds: number[],
  fromDate: DateKey,
) {
  const problems: string[] = [];
  for (const itemId of itemIds) {
    const lowest = await lowestBalanceFrom(tx, centralId, itemId, fromDate);
    if (lowest.balance.isNegative()) {
      const item = await tx.item.findUniqueOrThrow({
        where: { id: itemId },
        select: { name: true, unit: true },
      });
      const shortBy = lowest.balance.negated().toString();
      problems.push(
        `${item.name}: kurang ${shortBy.replace(".", ",")} ${item.unit} pada ${lowest.date}`,
      );
    }
  }
  if (problems.length > 0) {
    throw new BusinessError(
      "CENTRAL_STOCK_SHORT",
      `Stok Pusat tidak cukup. ${problems.join("; ")}. Catat pembelian dulu atau kurangi jumlah kiriman.`,
      { problems },
    );
  }
}

// Satu barang kiriman menghasilkan dua mutasi: keluar dari Pusat pada tanggal kirim,
// masuk ke outlet pada tanggal berlaku.
async function createItemsWithMovements(
  tx: Tx,
  shipmentId: number,
  centralId: number,
  input: ShipmentInput,
  effectiveDate: DateKey,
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
          date: toDbDate(effectiveDate),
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

  const effectiveDate = await effectiveDateFor(tx, input.date, input.toWarehouseId);
  const shipment = await tx.shipment.create({
    data: {
      date: toDbDate(input.date),
      effectiveDate: toDbDate(effectiveDate),
      toWarehouseId: input.toWarehouseId,
      createdById: user.userId,
      note: input.note,
    },
  });
  await createItemsWithMovements(tx, shipment.id, central.id, input, effectiveDate);
  await assertCentralNotNegative(tx, central.id, itemIds, input.date);
  await recalculateFrom(tx, pairs, input.date);
  await writeAudit(tx, {
    tableName: "shipments",
    recordId: shipment.id,
    action: "create",
    newValues: { ...input, effectiveDate },
    userId: user.userId,
  });
  return { ...shipment, effectiveDate };
}

async function loadEditable(tx: Tx, shipmentId: number) {
  const shipment = await tx.shipment.findUnique({
    where: { id: shipmentId },
    include: { items: true },
  });
  if (!shipment) throw new BusinessError("NOT_FOUND");
  if (shipment.cancelledAt) throw new BusinessError("SHIPMENT_CANCELLED");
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
  const effectiveDate =
    input.date === oldDate && input.toWarehouseId === before.toWarehouseId
      ? fromDbDate(before.effectiveDate)
      : await effectiveDateFor(tx, input.date, input.toWarehouseId);

  await tx.shipmentItem.deleteMany({ where: { shipmentId } });
  await tx.shipment.update({
    where: { id: shipmentId },
    data: {
      date: toDbDate(input.date),
      effectiveDate: toDbDate(effectiveDate),
      toWarehouseId: input.toWarehouseId,
      note: input.note,
    },
  });
  await createItemsWithMovements(tx, shipmentId, central.id, input, effectiveDate);

  const fromDate = oldDate < input.date ? oldDate : input.date;
  await assertCentralNotNegative(tx, central.id, itemIds, fromDate);
  await recalculateFrom(tx, pairs, fromDate);
  await writeAudit(tx, {
    tableName: "shipments",
    recordId: shipmentId,
    action: "update",
    oldValues: {
      date: oldDate,
      effectiveDate: fromDbDate(before.effectiveDate),
      toWarehouseId: before.toWarehouseId,
      note: before.note,
      items: before.items.map(({ itemId, quantity }) => ({ itemId, quantity })),
    },
    newValues: { ...input, effectiveDate },
    userId: user.userId,
  });
}

// Membatalkan pengiriman menghapus mutasinya; catatan pengiriman tetap ada dengan tanda dibatalkan.
export async function cancelShipment(
  tx: Tx,
  user: UserContext,
  shipmentId: number,
  reason: string,
) {
  assertSuperAdmin(user);
  const before = await loadEditable(tx, shipmentId);
  const central = await centralWarehouse(tx);
  const itemIds = before.items.map((line) => line.itemId);
  const pairs = pairsFor(central.id, [before.toWarehouseId], itemIds);
  await lockPairs(tx, pairs);

  await tx.stockMovement.deleteMany({ where: { shipmentItem: { shipmentId } } });
  await tx.shipment.update({ where: { id: shipmentId }, data: { cancelledAt: new Date() } });
  await recalculateFrom(tx, pairs, fromDbDate(before.date));
  await writeAudit(tx, {
    tableName: "shipments",
    recordId: shipmentId,
    action: "cancel",
    oldValues: { items: before.items.map(({ itemId, quantity }) => ({ itemId, quantity })) },
    reason,
    userId: user.userId,
  });
}
