import "server-only";

import { Prisma, type ShipmentStatus, type ShortfallAction } from "@/generated/prisma/client";
import type { UserContext } from "@/server/auth/current-user";
import type { Tx } from "@/server/db";
import { BusinessError } from "@/server/errors";
import { assertSuperAdmin } from "@/server/permissions";
import { getPriceOn } from "@/server/services/prices";
import { getStockLevels } from "@/server/services/stock";
import { fromDbDate, toDbDate, type DateKey } from "@/server/time";

// Data halaman pengiriman. Hanya Super Admin.

// Status tampilan: diantar, diterima, atau diterima dengan selisih yang belum/sudah diputuskan.
export type ShipmentDisplayStatus = "in_transit" | "received" | "shortfall_open" | "shortfall_done";

type StatusSource = {
  status: ShipmentStatus;
  items: {
    quantity: Prisma.Decimal;
    receivedQuantity: Prisma.Decimal | null;
    shortfallAction: ShortfallAction | null;
  }[];
};

export function displayStatus(shipment: StatusSource): ShipmentDisplayStatus {
  if (shipment.status === "in_transit") return "in_transit";
  const short = shipment.items.filter(
    (line) => line.receivedQuantity !== null && line.quantity.greaterThan(line.receivedQuantity),
  );
  if (short.length === 0) return "received";
  return short.some((line) => line.shortfallAction === null) ? "shortfall_open" : "shortfall_done";
}

export type ShipmentListRow = {
  id: number;
  date: DateKey;
  destination: string;
  itemSummary: string;
  itemCount: number;
  createdBy: string;
  purchaseId: number | null;
  status: ShipmentDisplayStatus;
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
      items: {
        select: {
          quantity: true,
          receivedQuantity: true,
          shortfallAction: true,
          item: { select: { name: true } },
        },
        orderBy: { id: "asc" },
      },
    },
  });
  return shipments.map((shipment): ShipmentListRow => ({
    status: displayStatus(shipment),
    id: shipment.id,
    date: fromDbDate(shipment.date),
    destination: shipment.toWarehouse.name,
    itemSummary: shipment.items
      .slice(0, 2)
      .map((line) => line.item.name)
      .join(", "),
    itemCount: shipment.items.length,
    createdBy: shipment.createdBy.name,
    purchaseId: shipment.purchaseId,
  }));
}

export type ShipmentDetail = {
  id: number;
  date: DateKey;
  toWarehouseId: number;
  destination: string;
  createdBy: string;
  // Terisi bila kiriman berasal dari pembelian langsung ke outlet (tanpa lewat Gudang Pusat).
  purchaseId: number | null;
  note: string | null;
  status: ShipmentDisplayStatus;
  receivedBy: string | null;
  receivedAt: Date | null;
  receiptNote: string | null;
  items: {
    shipmentItemId: number;
    itemId: number;
    code: string;
    name: string;
    unit: string;
    quantity: string;
    receivedQuantity: string | null;
    // Dikirim − diterima; null bila belum diterima atau tidak ada selisih.
    shortfall: string | null;
    shortfallAction: ShortfallAction | null;
    shortfallNote: string | null;
    resolvedBy: string | null;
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
      receivedBy: { select: { name: true } },
      items: {
        orderBy: { id: "asc" },
        include: {
          item: { select: { code: true, name: true, unit: true } },
          resolvedBy: { select: { name: true } },
        },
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
    // Aturan B6: dibulatkan per baris, total = jumlah baris yang sudah dibulatkan.
    const value = price
      ? price.pricePerUnit.mul(line.quantity).toDecimalPlaces(0, Prisma.Decimal.ROUND_HALF_UP)
      : null;
    if (value) total = total.add(value);
    const shortfall =
      line.receivedQuantity !== null && line.quantity.greaterThan(line.receivedQuantity)
        ? line.quantity.sub(line.receivedQuantity).toString()
        : null;
    items.push({
      shipmentItemId: line.id,
      itemId: line.itemId,
      code: line.item.code,
      name: line.item.name,
      unit: line.item.unit,
      quantity: line.quantity.toString(),
      receivedQuantity: line.receivedQuantity?.toString() ?? null,
      shortfall,
      shortfallAction: line.shortfallAction,
      shortfallNote: line.shortfallNote,
      resolvedBy: line.resolvedBy?.name ?? null,
      masterValue: value?.toFixed(0) ?? null,
    });
  }

  const detail: ShipmentDetail = {
    id: shipment.id,
    date,
    toWarehouseId: shipment.toWarehouseId,
    destination: shipment.toWarehouse.name,
    createdBy: shipment.createdBy.name,
    purchaseId: shipment.purchaseId,
    note: shipment.note,
    status: displayStatus(shipment),
    // Kiriman lama (sebelum ada konfirmasi penerimaan) tidak punya nama penerima.
    receivedBy: shipment.receivedBy?.name ?? null,
    receivedAt: shipment.receivedAt,
    receiptNote: shipment.receiptNote,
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

// ───────────── Untuk admin outlet: jumlah saja, tanpa harga ─────────────

function assertOutlet(user: UserContext) {
  if (user.role !== "outlet_admin" || !user.warehouseId) throw new BusinessError("UNAUTHORIZED");
  return user.warehouseId;
}

export type IncomingShipmentRow = {
  id: number;
  purchaseId: number | null;
  date: DateKey;
  status: ShipmentDisplayStatus;
  itemSummary: string;
  itemCount: number;
  receivedAt: Date | null;
  receivedBy: string | null;
};

// Kiriman masuk outlet: semua yang masih diantar, ditambah yang diterima 14 hari terakhir.
export async function listIncomingShipments(tx: Tx, user: UserContext, today: DateKey) {
  const warehouseId = assertOutlet(user);
  const since = new Date(toDbDate(today).getTime() - 14 * 24 * 60 * 60 * 1000);
  const shipments = await tx.shipment.findMany({
    where: {
      toWarehouseId: warehouseId,
      OR: [{ status: "in_transit" }, { date: { gte: since } }],
    },
    orderBy: [{ date: "desc" }, { id: "desc" }],
    include: {
      receivedBy: { select: { name: true } },
      items: {
        orderBy: { id: "asc" },
        select: {
          quantity: true,
          receivedQuantity: true,
          shortfallAction: true,
          item: { select: { name: true } },
        },
      },
    },
  });
  return shipments.map((shipment): IncomingShipmentRow => ({
    id: shipment.id,
    date: fromDbDate(shipment.date),
    status: displayStatus(shipment),
    purchaseId: shipment.purchaseId,
    itemSummary: shipment.items
      .slice(0, 2)
      .map((line) => line.item.name)
      .join(", "),
    itemCount: shipment.items.length,
    receivedAt: shipment.receivedAt,
    receivedBy: shipment.receivedBy?.name ?? null,
  }));
}

export type IncomingShipmentDetail = {
  id: number;
  date: DateKey;
  status: ShipmentDisplayStatus;
  createdBy: string;
  // Terisi bila kiriman berasal dari pembelian langsung ke outlet.
  purchaseId: number | null;
  note: string | null;
  receivedBy: string | null;
  receivedAt: Date | null;
  receiptNote: string | null;
  items: {
    itemId: number;
    code: string;
    name: string;
    unit: string;
    quantity: string;
    receivedQuantity: string | null;
  }[];
};

export async function getIncomingShipment(tx: Tx, user: UserContext, shipmentId: number) {
  const warehouseId = assertOutlet(user);
  const shipment = await tx.shipment.findFirst({
    where: { id: shipmentId, toWarehouseId: warehouseId },
    include: {
      createdBy: { select: { name: true } },
      receivedBy: { select: { name: true } },
      items: {
        orderBy: { id: "asc" },
        include: { item: { select: { code: true, name: true, unit: true } } },
      },
    },
  });
  if (!shipment) return null;
  const detail: IncomingShipmentDetail = {
    id: shipment.id,
    date: fromDbDate(shipment.date),
    status: displayStatus(shipment),
    createdBy: shipment.createdBy.name,
    purchaseId: shipment.purchaseId,
    note: shipment.note,
    receivedBy: shipment.receivedBy?.name ?? null,
    receivedAt: shipment.receivedAt,
    receiptNote: shipment.receiptNote,
    items: shipment.items.map((line) => ({
      itemId: line.itemId,
      code: line.item.code,
      name: line.item.name,
      unit: line.item.unit,
      quantity: line.quantity.toString(),
      receivedQuantity: line.receivedQuantity?.toString() ?? null,
    })),
  };
  return detail;
}
