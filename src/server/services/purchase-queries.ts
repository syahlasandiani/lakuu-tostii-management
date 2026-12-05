import "server-only";

import { Prisma } from "@/generated/prisma/client";
import type { UserContext } from "@/server/auth/current-user";
import type { Tx } from "@/server/db";
import { assertSuperAdmin } from "@/server/permissions";
import { lastPurchasePrices, unitPriceOf } from "@/server/services/prices";
import { displayStatus, type ShipmentDisplayStatus } from "@/server/services/shipment-queries";
import { fromDbDate, toDbDate, type DateKey } from "@/server/time";

// Data halaman pembelian. Hanya Super Admin; semua angka dikirim sebagai teks desimal.

export type PurchaseListRow = {
  id: number;
  date: DateKey;
  createdBy: string;
  itemSummary: string;
  itemCount: number;
  warehouses: string[];
  stores: string[];
  receiptCount: number;
  totalAmount: string;
};

export async function listPurchases(
  tx: Tx,
  user: UserContext,
  filter: { from: DateKey; to: DateKey },
) {
  assertSuperAdmin(user);
  const purchases = await tx.purchase.findMany({
    where: {
      date: { gte: toDbDate(filter.from), lte: toDbDate(filter.to) },
    },
    orderBy: [{ date: "desc" }, { id: "desc" }],
    include: {
      createdBy: { select: { name: true } },
      receipts: { select: { amount: true } },
      items: {
        select: {
          store: true,
          item: { select: { name: true } },
          warehouse: { select: { name: true } },
        },
        orderBy: { id: "asc" },
      },
    },
  });
  return purchases.map((purchase): PurchaseListRow => ({
    id: purchase.id,
    date: fromDbDate(purchase.date),
    createdBy: purchase.createdBy.name,
    itemSummary: purchase.items
      .slice(0, 2)
      .map((line) => line.item.name)
      .join(", "),
    itemCount: purchase.items.length,
    warehouses: [...new Set(purchase.items.map((line) => line.warehouse.name))],
    stores: [...new Set(purchase.items.flatMap((line) => (line.store ? [line.store] : [])))],
    receiptCount: purchase.receipts.length,
    totalAmount: purchase.receipts
      .reduce((sum, receipt) => sum.add(receipt.amount), new Prisma.Decimal(0))
      .toFixed(0),
  }));
}

export type PurchaseDetail = {
  id: number;
  date: DateKey;
  createdBy: string;
  note: string | null;
  receipts: { id: number; fileName: string; amount: string; isPdf: boolean }[];
  items: {
    itemId: number;
    code: string;
    name: string;
    unit: string;
    warehouseId: number;
    warehouse: string;
    quantity: string;
    // Harga total baris sesuai nota dan harga per satuan turunannya; kosong pada pembelian lama.
    lineTotal: string | null;
    unitPrice: string | null;
    store: string | null;
  }[];
  // Kiriman ke outlet yang dibuat dari pembelian ini, beserta statusnya.
  shipments: { id: number; destination: string; status: ShipmentDisplayStatus }[];
  totalAmount: string;
  // Jumlah harga semua baris yang berharga, dan banyaknya baris tanpa harga (pembelian lama).
  totalLines: string;
  unpricedCount: number;
};

export async function getPurchaseDetail(tx: Tx, user: UserContext, purchaseId: number) {
  assertSuperAdmin(user);
  const purchase = await tx.purchase.findUnique({
    where: { id: purchaseId },
    include: {
      createdBy: { select: { name: true } },
      receipts: { orderBy: { id: "asc" } },
      items: {
        orderBy: { id: "asc" },
        include: {
          item: { select: { code: true, name: true, unit: true } },
          warehouse: { select: { name: true } },
        },
      },
      shipments: {
        orderBy: { id: "asc" },
        include: {
          toWarehouse: { select: { name: true } },
          items: { select: { quantity: true, receivedQuantity: true, shortfallAction: true } },
        },
      },
    },
  });
  if (!purchase) return null;
  const date = fromDbDate(purchase.date);

  let totalLines = new Prisma.Decimal(0);
  let unpricedCount = 0;
  const items = purchase.items.map((line) => {
    if (line.lineTotal) totalLines = totalLines.add(line.lineTotal);
    else unpricedCount++;
    return {
      itemId: line.itemId,
      code: line.item.code,
      name: line.item.name,
      unit: line.item.unit,
      warehouseId: line.warehouseId,
      warehouse: line.warehouse.name,
      quantity: line.quantity.toString(),
      lineTotal: line.lineTotal?.toFixed(0) ?? null,
      unitPrice: line.lineTotal ? unitPriceOf(line.lineTotal, line.quantity).toString() : null,
      store: line.store,
    };
  });

  const detail: PurchaseDetail = {
    id: purchase.id,
    date,
    createdBy: purchase.createdBy.name,
    note: purchase.note,
    receipts: purchase.receipts.map((receipt) => ({
      id: receipt.id,
      fileName: receipt.fileName,
      amount: receipt.amount.toFixed(0),
      isPdf: receipt.fileId.endsWith(".pdf"),
    })),
    items,
    shipments: purchase.shipments.map((shipment) => ({
      id: shipment.id,
      destination: shipment.toWarehouse.name,
      status: displayStatus(shipment),
    })),
    totalAmount: purchase.receipts
      .reduce((sum, receipt) => sum.add(receipt.amount), new Prisma.Decimal(0))
      .toFixed(0),
    totalLines: totalLines.toFixed(0),
    unpricedCount,
  };
  return detail;
}

// Pilihan untuk form pembelian: barang aktif beserta gudang tempat barang itu terdaftar dan harga
// pembelian terakhirnya (sebagai panduan saat mengisi harga), serta nama tempat beli yang pernah
// dipakai sebagai saran. Saran tidak membatasi isian: tempat beli baru tetap boleh diketik.
export async function getPurchaseFormOptions(
  tx: Tx,
  user: UserContext,
  date: DateKey,
  editingPurchaseId?: number,
) {
  assertSuperAdmin(user);
  const [items, warehouses, lastPrices, stores] = await Promise.all([
    tx.item.findMany({
      where: { status: "active" },
      orderBy: { name: "asc" },
      select: {
        id: true,
        code: true,
        name: true,
        unit: true,
        warehouseItems: { select: { warehouseId: true } },
      },
    }),
    tx.warehouse.findMany({
      orderBy: [{ type: "asc" }, { id: "asc" }],
      select: { id: true, name: true },
    }),
    lastPurchasePrices(tx, date, editingPurchaseId),
    tx.$queryRaw<{ store: string }[]>`
      SELECT store FROM purchase_items
      WHERE store IS NOT NULL
      GROUP BY store
      ORDER BY max(id) DESC
      LIMIT 200`,
  ]);
  return {
    items: items.map((item) => {
      const last = lastPrices.get(item.id);
      return {
        id: item.id,
        code: item.code,
        name: item.name,
        unit: item.unit,
        warehouseIds: item.warehouseItems.map((entry) => entry.warehouseId),
        lastPrice: last
          ? {
              pricePerUnit: last.pricePerUnit.toString(),
              date: last.effectiveFrom,
              store: last.store,
            }
          : null,
      };
    }),
    warehouses,
    stores: stores.map((row) => row.store),
  };
}

export type PurchaseFormOptions = Awaited<ReturnType<typeof getPurchaseFormOptions>>;

// Riwayat harga pembelian satu barang (rincian barang), terbaru dulu. Terbentuk otomatis dari baris
// pembelian yang berharga.
export type PurchasePriceHistoryRow = {
  purchaseId: number;
  date: DateKey;
  store: string | null;
  warehouse: string;
  quantity: string;
  lineTotal: string;
  unitPrice: string;
};

export async function getPurchasePriceHistory(
  tx: Tx,
  user: UserContext,
  itemId: number,
  limit = 20,
) {
  assertSuperAdmin(user);
  const lines = await tx.purchaseItem.findMany({
    where: { itemId, lineTotal: { not: null } },
    orderBy: [{ purchase: { date: "desc" } }, { id: "desc" }],
    take: limit,
    select: {
      purchaseId: true,
      quantity: true,
      lineTotal: true,
      store: true,
      purchase: { select: { date: true } },
      warehouse: { select: { name: true } },
    },
  });
  return lines.map((line): PurchasePriceHistoryRow => ({
    purchaseId: line.purchaseId,
    date: fromDbDate(line.purchase.date),
    store: line.store,
    warehouse: line.warehouse.name,
    quantity: line.quantity.toString(),
    lineTotal: line.lineTotal!.toFixed(0),
    unitPrice: unitPriceOf(line.lineTotal!, line.quantity).toString(),
  }));
}
