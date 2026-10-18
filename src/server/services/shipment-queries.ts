import "server-only";

import { Prisma } from "@/generated/prisma/client";
import type { UserContext } from "@/server/auth/current-user";
import type { Tx } from "@/server/db";
import { assertSuperAdmin } from "@/server/permissions";
import { getPriceOn } from "@/server/services/prices";
import { getStockLevels } from "@/server/services/stock";
import { fromDbDate, toDbDate, type DateKey } from "@/server/time";

// Data halaman pengiriman. Hanya Super Admin.

export type ShipmentListRow = {
  id: number;
  date: DateKey;
  effectiveDate: DateKey;
  destination: string;
  itemSummary: string;
  itemCount: number;
  createdBy: string;
  cancelled: boolean;
};

export async function listShipments(
  tx: Tx,
  user: UserContext,
  filter: { from: DateKey; to: DateKey; toWarehouseId?: number },
) {
  assertSuperAdmin(user);
  const shipments = await tx.shipment.findMany({
    where: {
      date: { gte: toDbDate(filter.from), lte: toDbDate(filter.to) },
      ...(filter.toWarehouseId ? { toWarehouseId: filter.toWarehouseId } : {}),
    },
    orderBy: [{ date: "desc" }, { id: "desc" }],
    include: {
      toWarehouse: { select: { name: true } },
      createdBy: { select: { name: true } },
      items: { select: { item: { select: { name: true } } }, orderBy: { id: "asc" } },
    },
  });
  return shipments.map((shipment): ShipmentListRow => ({
    id: shipment.id,
    date: fromDbDate(shipment.date),
    effectiveDate: fromDbDate(shipment.effectiveDate),
    destination: shipment.toWarehouse.name,
    itemSummary: shipment.items
      .slice(0, 2)
      .map((line) => line.item.name)
      .join(", "),
    itemCount: shipment.items.length,
    createdBy: shipment.createdBy.name,
    cancelled: shipment.cancelledAt !== null,
  }));
}

export type ShipmentDetail = {
  id: number;
  date: DateKey;
  effectiveDate: DateKey;
  toWarehouseId: number;
  destination: string;
  createdBy: string;
  note: string | null;
  cancelled: boolean;
  fromRequest: boolean;
  items: {
    itemId: number;
    code: string;
    name: string;
    unit: string;
    quantity: string;
    masterValue: string | null;
  }[];
  totalMasterValue: string;
};

export async function getShipmentDetail(tx: Tx, user: UserContext, shipmentId: number) {
  assertSuperAdmin(user);
  const shipment = await tx.shipment.findUnique({
    where: { id: shipmentId },
    include: {
      toWarehouse: { select: { name: true } },
      createdBy: { select: { name: true } },
      items: {
        orderBy: { id: "asc" },
        include: { item: { select: { code: true, name: true, unit: true } } },
      },
    },
  });
  if (!shipment) return null;
  const date = fromDbDate(shipment.date);

  let total = new Prisma.Decimal(0);
  const items = [];
  for (const line of shipment.items) {
    // Nilai distribusi memakai harga master yang berlaku pada tanggal kirim.
    const price = await getPriceOn(tx, line.itemId, date);
    const value = price ? price.pricePerUnit.mul(line.quantity) : null;
    if (value) total = total.add(value);
    items.push({
      itemId: line.itemId,
      code: line.item.code,
      name: line.item.name,
      unit: line.item.unit,
      quantity: line.quantity.toString(),
      masterValue: value?.toFixed(0) ?? null,
    });
  }

  const detail: ShipmentDetail = {
    id: shipment.id,
    date,
    effectiveDate: fromDbDate(shipment.effectiveDate),
    toWarehouseId: shipment.toWarehouseId,
    destination: shipment.toWarehouse.name,
    createdBy: shipment.createdBy.name,
    note: shipment.note,
    cancelled: shipment.cancelledAt !== null,
    fromRequest: shipment.stockRequestId !== null,
    items,
    totalMasterValue: total.toFixed(0),
  };
  return detail;
}

// Pilihan form: outlet tujuan, barang aktif yang terdaftar di Pusat beserta outlet tempat ia
// terdaftar, dan stok Pusat saat ini sebagai panduan.
export async function getShipmentFormOptions(tx: Tx, user: UserContext, today: DateKey) {
  assertSuperAdmin(user);
  const central = await tx.warehouse.findFirstOrThrow({
    where: { type: "central" },
    select: { id: true },
  });
  const [outlets, registrations, levels] = await Promise.all([
    tx.warehouse.findMany({
      where: { type: "outlet" },
      orderBy: { id: "asc" },
      select: { id: true, name: true },
    }),
    tx.warehouseItem.findMany({
      where: { warehouseId: central.id, item: { status: "active" } },
      orderBy: { item: { name: "asc" } },
      select: {
        item: {
          select: {
            id: true,
            code: true,
            name: true,
            unit: true,
            warehouseItems: { select: { warehouseId: true } },
          },
        },
      },
    }),
    getStockLevels(tx, central.id, today),
  ]);
  return {
    outlets,
    items: registrations.map(({ item }) => ({
      id: item.id,
      code: item.code,
      name: item.name,
      unit: item.unit,
      warehouseIds: item.warehouseItems.map((entry) => entry.warehouseId),
      centralStock: levels.get(item.id) ?? "0",
    })),
  };
}

export type ShipmentFormOptions = Awaited<ReturnType<typeof getShipmentFormOptions>>;

// Barang yang masuk ke outlet pada tanggal tertentu, untuk beranda admin outlet (jumlah saja).
export async function getIncomingToday(tx: Tx, warehouseId: number, date: DateKey) {
  const rows = await tx.stockMovement.groupBy({
    by: ["itemId"],
    where: { warehouseId, date: toDbDate(date), type: "shipment_in" },
    _sum: { quantity: true },
  });
  if (rows.length === 0) return [];
  const items = await tx.item.findMany({
    where: { id: { in: rows.map((row) => row.itemId) } },
    select: { id: true, name: true, unit: true },
  });
  const byId = new Map(items.map((item) => [item.id, item]));
  return rows
    .map((row) => ({
      name: byId.get(row.itemId)?.name ?? "",
      unit: byId.get(row.itemId)?.unit ?? "",
      quantity: row._sum.quantity?.toString() ?? "0",
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}
