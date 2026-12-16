import "server-only";

import { requestNumber, shipmentNumber } from "@/lib/shipment-number";
import { Prisma, type StockRequestStatus } from "@/generated/prisma/client";
import type { UserContext } from "@/server/auth/current-user";
import type { Tx } from "@/server/db";
import { BusinessError } from "@/server/errors";
import { assertSuperAdmin } from "@/server/permissions";
import { displayStatus, type ShipmentDisplayStatus } from "@/server/services/shipment-queries";
import { getStockLevels } from "@/server/services/stock";
import { zonedDateTime, type DateKey } from "@/server/time";

// Data halaman permintaan stok. Tidak ada harga di sini, jadi bentuknya sama untuk kedua peran;
// yang berbeda hanya permintaan mana yang boleh dilihat dan stok gudang mana yang ditampilkan.

function assertOutlet(user: UserContext) {
  if (user.role !== "outlet_admin" || !user.warehouseId) throw new BusinessError("UNAUTHORIZED");
  return user.warehouseId;
}

const listInclude = {
  warehouse: { select: { name: true } },
  requestedBy: { select: { name: true } },
  decidedBy: { select: { name: true } },
  items: { orderBy: { id: "asc" }, select: { item: { select: { name: true } } } },
  // Status kiriman dari permintaan yang disetujui, supaya status permintaan mengikuti kirimannya.
  shipment: {
    select: {
      status: true,
      items: { select: { quantity: true, receivedQuantity: true, shortfallAction: true } },
    },
  },
} satisfies Prisma.StockRequestInclude;

type ListSource = Prisma.StockRequestGetPayload<{ include: typeof listInclude }>;

export type StockRequestRow = {
  id: number;
  number: string;
  outlet: string;
  status: StockRequestStatus;
  itemSummary: string;
  itemCount: number;
  requestedBy: string;
  createdAt: Date;
  decidedBy: string | null;
  decidedAt: Date | null;
  shipmentStatus: ShipmentDisplayStatus | null;
};

function toRow(request: ListSource): StockRequestRow {
  return {
    id: request.id,
    number: requestNumber(request.id, request.createdAt),
    outlet: request.warehouse.name,
    status: request.status,
    itemSummary: request.items
      .slice(0, 2)
      .map((line) => line.item.name)
      .join(", "),
    itemCount: request.items.length,
    requestedBy: request.requestedBy.name,
    createdAt: request.createdAt,
    decidedBy: request.decidedBy?.name ?? null,
    decidedAt: request.decidedAt,
    shipmentStatus: request.shipment ? displayStatus(request.shipment) : null,
  };
}

// Admin outlet: semua permintaan yang masih menunggu, ditambah yang dibuat 30 hari terakhir.
export async function listOutletRequests(tx: Tx, user: UserContext, today: DateKey) {
  const warehouseId = assertOutlet(user);
  const since = new Date(zonedDateTime(today, "00:00").getTime() - 30 * 24 * 60 * 60 * 1000);
  const requests = await tx.stockRequest.findMany({
    where: { warehouseId, OR: [{ status: "pending" }, { createdAt: { gte: since } }] },
    orderBy: { id: "desc" },
    include: listInclude,
  });
  return requests.map(toRow);
}

// Super Admin: semua permintaan yang menunggu keputusan, terlama dulu supaya tidak terlewat.
export async function listPendingRequests(
  tx: Tx,
  user: UserContext,
  filter: { warehouseId?: number } = {},
) {
  assertSuperAdmin(user);
  const requests = await tx.stockRequest.findMany({
    where: {
      status: "pending",
      ...(filter.warehouseId ? { warehouseId: filter.warehouseId } : {}),
    },
    orderBy: { id: "asc" },
    include: listInclude,
  });
  return requests.map(toRow);
}

export type StockRequestDetail = {
  id: number;
  number: string;
  warehouseId: number;
  outlet: string;
  status: StockRequestStatus;
  note: string | null;
  requestedBy: string;
  createdAt: Date;
  decidedBy: string | null;
  decidedAt: Date | null;
  decisionNote: string | null;
  // Siapa dan kapan permintaan dibatalkan (dari Riwayat Aktivitas); null bila tidak dibatalkan.
  cancelled: { by: string | null; at: Date } | null;
  // Kiriman yang dibuat dari permintaan ini (bila disetujui).
  shipment: { id: number; number: string; status: ShipmentDisplayStatus } | null;
  items: {
    itemId: number;
    code: string;
    name: string;
    unit: string;
    quantity: string;
    // Jumlah yang dikirim (disetujui); null bila belum disetujui, "0" bila barangnya dibuang.
    approvedQuantity: string | null;
    // Stok gudang sebagai panduan: Super Admin melihat yang tersedia di Pusat, admin outlet
    // melihat stok outletnya sendiri. null bila tidak ditampilkan (permintaan sudah selesai).
    stock: string | null;
  }[];
};

async function loadDetail(tx: Tx, where: Prisma.StockRequestWhereInput) {
  return tx.stockRequest.findFirst({
    where,
    include: {
      warehouse: { select: { name: true } },
      requestedBy: { select: { name: true } },
      decidedBy: { select: { name: true } },
      items: {
        orderBy: { id: "asc" },
        include: { item: { select: { code: true, name: true, unit: true } } },
      },
      shipment: {
        select: {
          id: true,
          createdAt: true,
          status: true,
          items: {
            select: {
              itemId: true,
              quantity: true,
              receivedQuantity: true,
              shortfallAction: true,
            },
          },
        },
      },
    },
  });
}

// Pembatalan tidak menyimpan pelakunya di tabel permintaan (kolom "diputuskan" khusus Super Admin),
// jadi nama dan waktunya dibaca dari catatan Riwayat Aktivitas saat permintaan dibatalkan.
async function findCancellation(tx: Tx, requestId: number) {
  const log = await tx.auditLog.findFirst({
    where: {
      tableName: "stock_requests",
      recordId: String(requestId),
      newValues: { path: ["status"], equals: "cancelled" },
    },
    orderBy: { changedAt: "desc" },
    select: { changedAt: true, changedBy: { select: { name: true } } },
  });
  return log ? { by: log.changedBy?.name ?? null, at: log.changedAt } : null;
}

async function toDetail(
  tx: Tx,
  request: NonNullable<Awaited<ReturnType<typeof loadDetail>>>,
  stock: ((itemId: number) => string) | null,
): Promise<StockRequestDetail> {
  const sent = new Map(
    request.shipment?.items.map((line) => [line.itemId, line.quantity.toString()]) ?? [],
  );
  return {
    id: request.id,
    number: requestNumber(request.id, request.createdAt),
    warehouseId: request.warehouseId,
    outlet: request.warehouse.name,
    status: request.status,
    note: request.note,
    requestedBy: request.requestedBy.name,
    createdAt: request.createdAt,
    decidedBy: request.decidedBy?.name ?? null,
    decidedAt: request.decidedAt,
    decisionNote: request.decisionNote,
    cancelled: request.status === "cancelled" ? await findCancellation(tx, request.id) : null,
    shipment: request.shipment
      ? {
          id: request.shipment.id,
          number: shipmentNumber(request.shipment.id, request.shipment.createdAt),
          status: displayStatus(request.shipment),
        }
      : null,
    items: request.items.map((line) => ({
      itemId: line.itemId,
      code: line.item.code,
      name: line.item.name,
      unit: line.item.unit,
      quantity: line.quantity.toString(),
      approvedQuantity: request.shipment ? (sent.get(line.itemId) ?? "0") : null,
      stock: stock ? stock(line.itemId) : null,
    })),
  };
}

// Stok Pusat yang tersedia: stok hari ini (barang kiriman sudah keluar dari Pusat saat dicatat).
async function centralAvailable(tx: Tx, today: DateKey) {
  const central = await tx.warehouse.findFirstOrThrow({
    where: { type: "central" },
    select: { id: true },
  });
  const levels = await getStockLevels(tx, central.id, today);
  return (itemId: number) => levels.get(itemId) ?? "0";
}

export async function getStockRequestDetail(
  tx: Tx,
  user: UserContext,
  requestId: number,
  today: DateKey,
) {
  assertSuperAdmin(user);
  const request = await loadDetail(tx, { id: requestId });
  if (!request) return null;
  return toDetail(
    tx,
    request,
    request.status === "pending" ? await centralAvailable(tx, today) : null,
  );
}

// Admin outlet hanya boleh membuka permintaan outletnya sendiri; yang lain dianggap tidak ada.
export async function getOutletRequest(
  tx: Tx,
  user: UserContext,
  requestId: number,
  today: DateKey,
) {
  const warehouseId = assertOutlet(user);
  const request = await loadDetail(tx, { id: requestId, warehouseId });
  if (!request) return null;
  let stock: ((itemId: number) => string) | null = null;
  if (request.status === "pending") {
    const levels = await getStockLevels(tx, warehouseId, today);
    stock = (itemId) => levels.get(itemId) ?? "0";
  }
  return toDetail(tx, request, stock);
}

// Isi awal form kiriman saat Super Admin memproses permintaan: outlet tujuan, catatan, dan barang
// beserta jumlah yang diminta. Untuk kiriman baru hanya permintaan yang masih menunggu; saat
// mengubah kiriman dari permintaan, permintaannya sudah disetujui dan dimuat sebagai rujukan.
export async function getRequestForShipment(
  tx: Tx,
  user: UserContext,
  requestId: number,
  { approved = false }: { approved?: boolean } = {},
) {
  assertSuperAdmin(user);
  const request = await tx.stockRequest.findUnique({
    where: { id: requestId },
    include: {
      warehouse: { select: { name: true } },
      items: { orderBy: { id: "asc" }, select: { itemId: true, quantity: true } },
    },
  });
  if (!request || request.status !== (approved ? "approved" : "pending")) return null;
  return {
    id: request.id,
    number: requestNumber(request.id, request.createdAt),
    warehouseId: request.warehouseId,
    outlet: request.warehouse.name,
    note: request.note,
    items: request.items.map((line) => ({
      itemId: line.itemId,
      quantity: line.quantity.toString(),
    })),
  };
}

export type RequestForShipment = NonNullable<Awaited<ReturnType<typeof getRequestForShipment>>>;

// Pilihan form permintaan: barang aktif yang terdaftar di outlet ini dan di Gudang Pusat, beserta
// stok outlet hari ini sebagai panduan. Stok Pusat tidak ditampilkan ke admin outlet.
export async function getRequestFormOptions(tx: Tx, user: UserContext, today: DateKey) {
  const warehouseId = assertOutlet(user);
  const central = await tx.warehouse.findFirstOrThrow({
    where: { type: "central" },
    select: { id: true },
  });
  const [registrations, levels] = await Promise.all([
    tx.warehouseItem.findMany({
      where: {
        warehouseId,
        item: { status: "active", warehouseItems: { some: { warehouseId: central.id } } },
      },
      orderBy: { item: { name: "asc" } },
      select: {
        targetStock: true,
        item: { select: { id: true, code: true, name: true, unit: true } },
      },
    }),
    getStockLevels(tx, warehouseId, today),
  ]);
  // Saran jumlah = target stok outlet − stok sekarang (keputusan 3 Desember 2026); null bila target
  // belum diatur atau stok sudah mencapai target.
  return registrations.map(({ item, targetStock }) => {
    const stock = levels.get(item.id) ?? "0";
    const gap = targetStock ? targetStock.sub(stock) : null;
    return {
      id: item.id,
      code: item.code,
      name: item.name,
      unit: item.unit,
      stock,
      target: targetStock?.toString() ?? null,
      suggestion: gap && gap.greaterThan(0) ? gap.toString() : null,
    };
  });
}

export type RequestFormItem = Awaited<ReturnType<typeof getRequestFormOptions>>[number];
