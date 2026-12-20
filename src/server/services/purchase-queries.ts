import "server-only";

import type { UserContext } from "@/server/auth/current-user";
import type { Tx } from "@/server/db";
import { assertSuperAdmin } from "@/server/permissions";
import { shipmentNumber } from "@/lib/shipment-number";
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
};

export async function listPurchases(
  tx: Tx,
  user: UserContext,
  filter: { from: DateKey; to: DateKey; warehouseId?: number },
) {
  assertSuperAdmin(user);
  // Saring per gudang tujuan seperti rekap Excel: hanya pembelian yang punya baris ke gudang itu,
  // dan ringkasannya hanya memuat baris ke gudang itu.
  const lineFilter = filter.warehouseId ? { warehouseId: filter.warehouseId } : undefined;
  const purchases = await tx.purchase.findMany({
    where: {
      date: { gte: toDbDate(filter.from), lte: toDbDate(filter.to) },
      ...(lineFilter ? { items: { some: lineFilter } } : {}),
    },
    orderBy: [{ date: "desc" }, { id: "desc" }],
    include: {
      createdBy: { select: { name: true } },
      receipts: { select: { id: true } },
      items: {
        where: lineFilter,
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
  }));
}

// Outlet yang barangnya sudah berangkat: kiriman dari pembelian ini sudah dikirim (surat jalannya
// sudah ditandatangani pengirim dan pengantar) atau sudah diterima, atau pembelian lama (sebelum ada
// konfirmasi penerimaan) yang langsung menambah stok outlet tanpa kiriman. Barang ke outlet seperti
// ini tidak boleh berubah lagi lewat ubah pembelian, sama seperti kiriman biasa setelah Kirim.
export async function receivedOutlets(tx: Tx, purchaseId: number) {
  const lines = await tx.purchaseItem.findMany({
    where: { purchaseId, warehouse: { type: "outlet" } },
    select: {
      warehouseId: true,
      warehouse: { select: { name: true } },
      shipmentItem: { select: { shipment: { select: { status: true } } } },
    },
  });
  const locked = new Map<number, string>();
  for (const line of lines) {
    const status = line.shipmentItem?.shipment.status;
    if (!status || status === "in_transit" || status === "received") {
      locked.set(line.warehouseId, line.warehouse.name);
    }
  }
  return locked;
}

export type PurchaseDetail = {
  id: number;
  date: DateKey;
  createdBy: string;
  note: string | null;
  receipts: { id: number; fileName: string; isPdf: boolean }[];
  items: {
    itemId: number;
    code: string;
    name: string;
    unit: string;
    warehouseId: number;
    warehouse: string;
    quantity: string;
    store: string | null;
    expiresOn: DateKey | null;
  }[];
  // Kiriman ke outlet yang dibuat dari pembelian ini, beserta statusnya.
  shipments: { id: number; number: string; destination: string; status: ShipmentDisplayStatus }[];
  // Outlet yang barangnya sudah diterima: di form ubah, barang dan jumlahnya terkunci.
  receivedWarehouseIds: number[];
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

  const items = purchase.items.map((line) => {
    return {
      itemId: line.itemId,
      code: line.item.code,
      name: line.item.name,
      unit: line.item.unit,
      warehouseId: line.warehouseId,
      warehouse: line.warehouse.name,
      quantity: line.quantity.toString(),
      store: line.store,
      expiresOn: line.expiresOn ? fromDbDate(line.expiresOn) : null,
    };
  });

  const received = await receivedOutlets(tx, purchase.id);

  const detail: PurchaseDetail = {
    id: purchase.id,
    date,
    createdBy: purchase.createdBy.name,
    note: purchase.note,
    receipts: purchase.receipts.map((receipt) => ({
      id: receipt.id,
      fileName: receipt.fileName,
      isPdf: receipt.fileId.endsWith(".pdf"),
    })),
    items,
    shipments: purchase.shipments.map((shipment) => ({
      id: shipment.id,
      number: shipmentNumber(shipment.id, shipment.createdAt),
      destination: shipment.toWarehouse.name,
      status: displayStatus(shipment),
    })),
    receivedWarehouseIds: [...received.keys()],
  };
  return detail;
}

// Pilihan untuk form pembelian: barang aktif beserta gudang tempat barang itu terdaftar, serta nama
// tempat beli yang pernah dipakai sebagai saran. Saran tidak membatasi isian: tempat beli baru tetap boleh diketik.
export async function getPurchaseFormOptions(
  tx: Tx,
  user: UserContext,
  editingPurchaseId?: number,
) {
  assertSuperAdmin(user);
  const [items, warehouses, stores] = await Promise.all([
    // Barang nonaktif ikut dimuat hanya bila sudah tercatat di pembelian yang sedang diubah.
    tx.item.findMany({
      where: editingPurchaseId
        ? {
            OR: [
              { status: "active" },
              { purchaseItems: { some: { purchaseId: editingPurchaseId } } },
            ],
          }
        : { status: "active" },
      orderBy: { name: "asc" },
      select: {
        id: true,
        code: true,
        name: true,
        status: true,
        unit: true,
        requiresExpiry: true,
        warehouseItems: { select: { warehouseId: true } },
      },
    }),
    tx.warehouse.findMany({
      orderBy: [{ type: "asc" }, { name: "asc" }],
      select: { id: true, name: true },
    }),
    tx.$queryRaw<{ store: string }[]>`
      SELECT store FROM purchase_items
      WHERE store IS NOT NULL
      GROUP BY store
      ORDER BY max(id) DESC
      LIMIT 200`,
  ]);
  return {
    items: items.map((item) => {
      return {
        id: item.id,
        code: item.code,
        name: item.name,
        unit: item.unit,
        active: item.status === "active",
        // Barang mudah basi: tanggal kedaluwarsa wajib diisi.
        requiresExpiry: item.requiresExpiry,
        warehouseIds: item.warehouseItems.map((entry) => entry.warehouseId),
      };
    }),
    warehouses,
    stores: stores.map((row) => row.store),
  };
}

export type PurchaseFormOptions = Awaited<ReturnType<typeof getPurchaseFormOptions>>;

// Riwayat pembelian satu barang (rincian barang), terbaru dulu.
export type PurchaseHistoryRow = {
  purchaseId: number;
  date: DateKey;
  store: string | null;
  warehouse: string;
  quantity: string;
  expiresOn: DateKey | null;
};

export async function getPurchaseHistory(tx: Tx, user: UserContext, itemId: number, limit = 20) {
  assertSuperAdmin(user);
  const lines = await tx.purchaseItem.findMany({
    where: { itemId },
    orderBy: [{ purchase: { date: "desc" } }, { id: "desc" }],
    take: limit,
    select: {
      purchaseId: true,
      quantity: true,
      store: true,
      expiresOn: true,
      purchase: { select: { date: true } },
      warehouse: { select: { name: true } },
    },
  });
  return lines.map((line): PurchaseHistoryRow => ({
    purchaseId: line.purchaseId,
    date: fromDbDate(line.purchase.date),
    store: line.store,
    warehouse: line.warehouse.name,
    quantity: line.quantity.toString(),
    expiresOn: line.expiresOn ? fromDbDate(line.expiresOn) : null,
  }));
}
