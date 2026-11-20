import "server-only";

import { Prisma } from "@/generated/prisma/client";
import type { UserContext } from "@/server/auth/current-user";
import type { Tx } from "@/server/db";
import { assertSuperAdmin } from "@/server/permissions";
import { getPriceOn } from "@/server/services/prices";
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
        select: { item: { select: { name: true } }, warehouse: { select: { name: true } } },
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
    pricePerUnit: string | null;
    masterValue: string | null;
  }[];
  // Kiriman ke outlet yang dibuat dari pembelian ini, beserta statusnya.
  shipments: { id: number; destination: string; status: ShipmentDisplayStatus }[];
  totalAmount: string;
  totalMasterValue: string;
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

  let totalMasterValue = new Prisma.Decimal(0);
  const items = [];
  for (const line of purchase.items) {
    // Nilai master memakai harga yang berlaku pada tanggal pembelian.
    const price = await getPriceOn(tx, line.itemId, date);
    // Aturan B6: dibulatkan per baris, total = jumlah baris yang sudah dibulatkan.
    const value = price
      ? price.pricePerUnit.mul(line.quantity).toDecimalPlaces(0, Prisma.Decimal.ROUND_HALF_UP)
      : null;
    if (value) totalMasterValue = totalMasterValue.add(value);
    items.push({
      itemId: line.itemId,
      code: line.item.code,
      name: line.item.name,
      unit: line.item.unit,
      warehouseId: line.warehouseId,
      warehouse: line.warehouse.name,
      quantity: line.quantity.toString(),
      pricePerUnit: price?.pricePerUnit.toString() ?? null,
      masterValue: value?.toFixed(0) ?? null,
    });
  }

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
    totalMasterValue: totalMasterValue.toFixed(0),
  };
  return detail;
}

// Pilihan untuk form pembelian: barang aktif beserta gudang tempat barang itu terdaftar, dan harga
// terkini untuk perbandingan dengan nominal nota.
export async function getPurchaseFormOptions(tx: Tx, user: UserContext, date: DateKey) {
  assertSuperAdmin(user);
  const [items, warehouses] = await Promise.all([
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
  ]);
  const withPrices = await Promise.all(
    items.map(async (item) => ({
      id: item.id,
      code: item.code,
      name: item.name,
      unit: item.unit,
      warehouseIds: item.warehouseItems.map((entry) => entry.warehouseId),
      pricePerUnit: (await getPriceOn(tx, item.id, date))?.pricePerUnit.toString() ?? null,
    })),
  );
  return { items: withPrices, warehouses };
}

export type PurchaseFormOptions = Awaited<ReturnType<typeof getPurchaseFormOptions>>;
