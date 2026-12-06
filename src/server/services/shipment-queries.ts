import "server-only";

import { requestNumber, shipmentNumber } from "@/lib/shipment-number";
import { Prisma, type ShipmentStatus, type ShortfallAction } from "@/generated/prisma/client";
import type { UserContext } from "@/server/auth/current-user";
import type { Tx } from "@/server/db";
import { BusinessError } from "@/server/errors";
import { assertSuperAdmin } from "@/server/permissions";
import { getAverageCosts } from "@/server/services/valuation";
import { getStockLevels } from "@/server/services/stock";
import { fromDbDate, toDbDate, type DateKey } from "@/server/time";

// Data halaman pengiriman. Hanya Super Admin.

// Status tampilan: disiapkan, dikirim, diterima, diterima dengan selisih yang belum/sudah
// diputuskan, atau dibatalkan.
export type ShipmentDisplayStatus =
  "prepared" | "in_transit" | "received" | "shortfall_open" | "shortfall_done" | "cancelled";

type StatusSource = {
  status: ShipmentStatus;
  items: {
    quantity: Prisma.Decimal;
    receivedQuantity: Prisma.Decimal | null;
    shortfallAction: ShortfallAction | null;
  }[];
};

export function displayStatus(shipment: StatusSource): ShipmentDisplayStatus {
  if (shipment.status === "prepared") return "prepared";
  if (shipment.status === "in_transit") return "in_transit";
  if (shipment.status === "cancelled") return "cancelled";
  const short = shipment.items.filter(
    (line) => line.receivedQuantity !== null && line.quantity.greaterThan(line.receivedQuantity),
  );
  if (short.length === 0) return "received";
  return short.some((line) => line.shortfallAction === null) ? "shortfall_open" : "shortfall_done";
}

// Arsip penerimaan (nama dan tanda tangan penerima), diisi admin outlet setelah kiriman diterima.
export type ReceiverArchive = { name: string; signature: string; signedAt: Date };

function receiverArchive(shipment: {
  receiverName: string | null;
  receiverSignature: string | null;
  signedAt: Date | null;
}): ReceiverArchive | null {
  return shipment.receiverName && shipment.receiverSignature && shipment.signedAt
    ? {
        name: shipment.receiverName,
        signature: shipment.receiverSignature,
        signedAt: shipment.signedAt,
      }
    : null;
}

// Pembatalan kiriman: siapa, kapan, dan alasannya. Null bila kiriman tidak dibatalkan.
export type ShipmentCancellation = { by: string | null; at: Date; reason: string };

function cancellationOf(shipment: {
  cancelledAt: Date | null;
  cancelReason: string | null;
  cancelledBy?: { name: string } | null;
}): ShipmentCancellation | null {
  return shipment.cancelledAt && shipment.cancelReason
    ? {
        by: shipment.cancelledBy?.name ?? null,
        at: shipment.cancelledAt,
        reason: shipment.cancelReason,
      }
    : null;
}

function linkedRequest(request: { id: number; createdAt: Date } | null) {
  return request ? { id: request.id, number: requestNumber(request.id, request.createdAt) } : null;
}

export type ShipmentListRow = {
  id: number;
  // Nomor surat jalan, misalnya "SJ-2611-0002".
  number: string;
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
    number: shipmentNumber(shipment.id, shipment.createdAt),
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

// Rata-rata waktu pengiriman per outlet (Tahap 3 #12). Dihitung dari kiriman bertanggal kirim di
// rentang itu yang sudah diterima:
// - Dikirim → diterima: dari tombol Kirim (shippedAt) sampai outlet menekan Terima (receivedAt).
// - Diminta → diterima: khusus kiriman dari permintaan outlet, dari permintaan dibuat sampai diterima.
// Kiriman yang dibuat otomatis dari pembelian langsung ke outlet tidak dihitung: waktu "dikirim"-nya
// adalah saat pembelian dicatat, bukan saat barang berangkat dari Pusat.
export type DurationAverage = { minutes: number; count: number };

export type DeliveryTimeRow = {
  outletId: number;
  outletName: string;
  shipped: DurationAverage | null;
  requested: DurationAverage | null;
};

const MINUTE_MS = 60 * 1000;

function averageOf(durations: number[]): DurationAverage | null {
  if (durations.length === 0) return null;
  const sum = durations.reduce((total, value) => total + value, 0);
  return { minutes: sum / durations.length / MINUTE_MS, count: durations.length };
}

export async function getDeliveryTimes(
  tx: Tx,
  user: UserContext,
  filter: { from: DateKey; to: DateKey; toWarehouseId?: number },
): Promise<DeliveryTimeRow[]> {
  assertSuperAdmin(user);
  const shipments = await tx.shipment.findMany({
    where: {
      date: { gte: toDbDate(filter.from), lte: toDbDate(filter.to) },
      status: "received",
      purchaseId: null,
      receivedAt: { not: null },
      ...(filter.toWarehouseId ? { toWarehouseId: filter.toWarehouseId } : {}),
    },
    orderBy: [{ toWarehouseId: "asc" }],
    select: {
      toWarehouseId: true,
      shippedAt: true,
      receivedAt: true,
      toWarehouse: { select: { name: true } },
      request: { select: { createdAt: true } },
    },
  });
  const byOutlet = new Map<number, { name: string; shipped: number[]; requested: number[] }>();
  for (const shipment of shipments) {
    const entry = byOutlet.get(shipment.toWarehouseId) ?? {
      name: shipment.toWarehouse.name,
      shipped: [],
      requested: [],
    };
    const receivedAt = shipment.receivedAt!.getTime();
    if (shipment.shippedAt)
      entry.shipped.push(Math.max(0, receivedAt - shipment.shippedAt.getTime()));
    if (shipment.request) {
      entry.requested.push(Math.max(0, receivedAt - shipment.request.createdAt.getTime()));
    }
    byOutlet.set(shipment.toWarehouseId, entry);
  }
  return [...byOutlet.entries()].map(([outletId, entry]) => ({
    outletId,
    outletName: entry.name,
    shipped: averageOf(entry.shipped),
    requested: averageOf(entry.requested),
  }));
}

export type ShipmentDetail = {
  id: number;
  number: string;
  carrierName: string | null;
  date: DateKey;
  toWarehouseId: number;
  destination: string;
  createdBy: string;
  // Terisi bila kiriman berasal dari pembelian langsung ke outlet (tanpa lewat Gudang Pusat).
  purchaseId: number | null;
  // Permintaan outlet yang dipenuhi kiriman ini (bila ada).
  request: { id: number; number: string } | null;
  note: string | null;
  status: ShipmentDisplayStatus;
  receivedBy: string | null;
  receivedAt: Date | null;
  receiptNote: string | null;
  receiver: ReceiverArchive | null;
  cancellation: ShipmentCancellation | null;
  shippedAt: Date | null;
  shippedBy: string | null;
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
    value: string | null;
  }[];
  totalValue: string;
};

export async function getShipmentDetail(tx: Tx, user: UserContext, shipmentId: number) {
  assertSuperAdmin(user);
  const shipment = await tx.shipment.findUnique({
    where: { id: shipmentId },
    include: {
      toWarehouse: { select: { name: true } },
      createdBy: { select: { name: true } },
      receivedBy: { select: { name: true } },
      cancelledBy: { select: { name: true } },
      shippedBy: { select: { name: true } },
      request: { select: { id: true, createdAt: true } },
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
  const costs = await getAverageCosts(
    tx,
    date,
    shipment.items.map((line) => line.itemId),
  );
  for (const line of shipment.items) {
    // Nilai distribusi memakai harga rata-rata bulan kirim. Aturan B6: dibulatkan per baris,
    // total = jumlah baris yang sudah dibulatkan.
    const value = costs.value(line.itemId, date, line.quantity);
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
      value: value?.toFixed(0) ?? null,
    });
  }

  const detail: ShipmentDetail = {
    id: shipment.id,
    number: shipmentNumber(shipment.id, shipment.createdAt),
    carrierName: shipment.carrierName,
    date,
    toWarehouseId: shipment.toWarehouseId,
    destination: shipment.toWarehouse.name,
    createdBy: shipment.createdBy.name,
    purchaseId: shipment.purchaseId,
    request: linkedRequest(shipment.request),
    note: shipment.note,
    status: displayStatus(shipment),
    // Kiriman lama (sebelum ada konfirmasi penerimaan) tidak punya nama penerima.
    receivedBy: shipment.receivedBy?.name ?? null,
    receivedAt: shipment.receivedAt,
    receiptNote: shipment.receiptNote,
    receiver: receiverArchive(shipment),
    cancellation: cancellationOf(shipment),
    shippedAt: shipment.shippedAt,
    items,
    totalValue: total.toFixed(0),
    shippedBy: shipment.shippedBy?.name ?? null,
  };
  return detail;
}

// Pilihan form: outlet tujuan, barang aktif yang terdaftar di Pusat beserta outlet tempat ia
// terdaftar, dan stok Pusat hari ini sebagai panduan. Barang kiriman lain sudah keluar dari stok
// Pusat saat dicatat, jadi angka ini sudah bersih dari barang yang sedang di jalan.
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
            warehouseItems: { select: { warehouseId: true, targetStock: true } },
          },
        },
      },
    }),
    getStockLevels(tx, central.id, today),
  ]);
  // Stok setiap outlet hari ini, supaya Super Admin melihat stok dan target outlet tujuan
  // sebelum menentukan jumlah kirim (keputusan 3 Desember 2026).
  const outletLevels = new Map<number, Map<number, string>>();
  for (const outlet of outlets) {
    outletLevels.set(outlet.id, await getStockLevels(tx, outlet.id, today));
  }
  return {
    outlets,
    items: registrations.map(({ item }) => ({
      id: item.id,
      code: item.code,
      name: item.name,
      unit: item.unit,
      warehouseIds: item.warehouseItems.map((entry) => entry.warehouseId),
      centralStock: levels.get(item.id) ?? "0",
      // Per outlet tempat barang terdaftar: stok sekarang dan target (null bila belum diatur).
      outlets: Object.fromEntries(
        item.warehouseItems
          .filter((entry) => outletLevels.has(entry.warehouseId))
          .map((entry) => [
            entry.warehouseId,
            {
              stock: outletLevels.get(entry.warehouseId)!.get(item.id) ?? "0",
              target: entry.targetStock?.toString() ?? null,
            },
          ]),
      ) as Record<number, { stock: string; target: string | null }>,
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
  number: string;
  purchaseId: number | null;
  date: DateKey;
  status: ShipmentDisplayStatus;
  itemSummary: string;
  itemCount: number;
  receivedAt: Date | null;
  receivedBy: string | null;
};

// Kiriman masuk outlet: semua yang masih disiapkan atau dikirim, ditambah yang diterima atau
// dibatalkan dalam 14 hari terakhir.
export async function listIncomingShipments(tx: Tx, user: UserContext, today: DateKey) {
  const warehouseId = assertOutlet(user);
  const since = new Date(toDbDate(today).getTime() - 14 * 24 * 60 * 60 * 1000);
  const shipments = await tx.shipment.findMany({
    where: {
      toWarehouseId: warehouseId,
      OR: [{ status: { in: ["prepared", "in_transit"] } }, { date: { gte: since } }],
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
    number: shipmentNumber(shipment.id, shipment.createdAt),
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
  number: string;
  carrierName: string | null;
  date: DateKey;
  status: ShipmentDisplayStatus;
  createdBy: string;
  // Terisi bila kiriman berasal dari pembelian langsung ke outlet.
  purchaseId: number | null;
  // Permintaan outlet yang dipenuhi kiriman ini (bila ada).
  request: { id: number; number: string } | null;
  note: string | null;
  receivedBy: string | null;
  receivedAt: Date | null;
  receiptNote: string | null;
  receiver: ReceiverArchive | null;
  cancellation: ShipmentCancellation | null;
  shippedAt: Date | null;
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
      request: { select: { id: true, createdAt: true } },
      createdBy: { select: { name: true } },
      receivedBy: { select: { name: true } },
      cancelledBy: { select: { name: true } },
      items: {
        orderBy: { id: "asc" },
        include: { item: { select: { code: true, name: true, unit: true } } },
      },
    },
  });
  if (!shipment) return null;
  const detail: IncomingShipmentDetail = {
    id: shipment.id,
    number: shipmentNumber(shipment.id, shipment.createdAt),
    carrierName: shipment.carrierName,
    date: fromDbDate(shipment.date),
    status: displayStatus(shipment),
    createdBy: shipment.createdBy.name,
    purchaseId: shipment.purchaseId,
    request: linkedRequest(shipment.request),
    note: shipment.note,
    receivedBy: shipment.receivedBy?.name ?? null,
    receivedAt: shipment.receivedAt,
    receiptNote: shipment.receiptNote,
    receiver: receiverArchive(shipment),
    cancellation: cancellationOf(shipment),
    shippedAt: shipment.shippedAt,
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

// ───────────── Surat jalan: untuk Super Admin dan admin outlet tujuan, tanpa harga ─────────────

export type DeliveryNote = {
  id: number;
  number: string;
  date: DateKey;
  origin: string;
  destination: string;
  carrierName: string | null;
  createdBy: string;
  createdAt: Date;
  purchaseId: number | null;
  note: string | null;
  status: ShipmentDisplayStatus;
  receivedBy: string | null;
  receivedAt: Date | null;
  receiptNote: string | null;
  receiver: ReceiverArchive | null;
  cancellation: ShipmentCancellation | null;
  shippedAt: Date | null;
  items: {
    code: string;
    name: string;
    unit: string;
    quantity: string;
    receivedQuantity: string | null;
  }[];
};

// Isi surat jalan satu kiriman. Super Admin boleh membuka semua; admin outlet hanya kiriman ke
// outletnya sendiri (kiriman outlet lain dianggap tidak ada). Tidak memuat harga atau nilai.
export async function getDeliveryNote(tx: Tx, user: UserContext, shipmentId: number) {
  const where =
    user.role === "super_admin"
      ? { id: shipmentId }
      : { id: shipmentId, toWarehouseId: assertOutlet(user) };
  const shipment = await tx.shipment.findFirst({
    where,
    include: {
      toWarehouse: { select: { name: true } },
      createdBy: { select: { name: true } },
      receivedBy: { select: { name: true } },
      cancelledBy: { select: { name: true } },
      items: {
        orderBy: { id: "asc" },
        include: { item: { select: { code: true, name: true, unit: true } } },
      },
    },
  });
  if (!shipment) return null;
  const central = await tx.warehouse.findFirst({
    where: { type: "central" },
    select: { name: true },
  });
  const note: DeliveryNote = {
    id: shipment.id,
    number: shipmentNumber(shipment.id, shipment.createdAt),
    date: fromDbDate(shipment.date),
    // Kiriman dari pembelian berangkat dari tempat belanja, bukan dari Gudang Pusat.
    origin: shipment.purchaseId
      ? "Langsung dari tempat belanja"
      : `Gudang ${central?.name ?? "Pusat"}`,
    destination: shipment.toWarehouse.name,
    carrierName: shipment.carrierName,
    createdBy: shipment.createdBy.name,
    createdAt: shipment.createdAt,
    purchaseId: shipment.purchaseId,
    note: shipment.note,
    status: displayStatus(shipment),
    receivedBy: shipment.receivedBy?.name ?? null,
    receivedAt: shipment.receivedAt,
    receiptNote: shipment.receiptNote,
    receiver: receiverArchive(shipment),
    cancellation: cancellationOf(shipment),
    shippedAt: shipment.shippedAt,
    items: shipment.items.map((line) => ({
      code: line.item.code,
      name: line.item.name,
      unit: line.item.unit,
      quantity: line.quantity.toString(),
      receivedQuantity: line.receivedQuantity?.toString() ?? null,
    })),
  };
  return note;
}
