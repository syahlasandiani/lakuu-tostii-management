import "server-only";

import type { UserContext } from "@/server/auth/current-user";
import { writeAudit } from "@/server/audit";
import type { Tx } from "@/server/db";
import { BusinessError } from "@/server/errors";
import { assertSuperAdmin } from "@/server/permissions";
import { assertOutletAdmin } from "@/server/services/counts";
import { assertQuantity } from "@/server/services/quantity-rules";

// Permintaan stok: admin outlet meminta barang dari Gudang Pusat, Super Admin memutuskan.
// Menyetujui = membuat kiriman dari permintaan (lihat createShipment dengan requestId), jadi jumlah
// boleh diubah dan barang boleh dibuang di form kiriman. Stok tidak berubah karena permintaan;
// stok baru berpindah saat kirimannya diterima outlet.

export type StockRequestInput = {
  note: string | null;
  items: { itemId: number; quantity: string }[];
};

const NOTE_MAX_LENGTH = 300;

// Barang yang boleh diminta: aktif, terdaftar di outlet peminta dan di Gudang Pusat (barang yang
// tidak dikelola Pusat tidak bisa dikirim dari Pusat).
async function validate(tx: Tx, warehouseId: number, input: StockRequestInput) {
  if (input.items.length === 0) throw new BusinessError("ITEMS_REQUIRED");
  if (input.note && input.note.length > NOTE_MAX_LENGTH) {
    throw new BusinessError("INVALID_INPUT", `Catatan paling banyak ${NOTE_MAX_LENGTH} huruf.`);
  }
  const central = await tx.warehouse.findFirstOrThrow({
    where: { type: "central" },
    select: { id: true },
  });
  const seen = new Set<number>();
  for (const line of input.items) {
    if (seen.has(line.itemId)) {
      throw new BusinessError("INVALID_INPUT", "Satu barang cukup ditulis sekali per permintaan.");
    }
    seen.add(line.itemId);
    const item = await tx.item.findUnique({
      where: { id: line.itemId },
      select: {
        name: true,
        unit: true,
        status: true,
        warehouseItems: {
          where: { warehouseId: { in: [warehouseId, central.id] } },
          select: { warehouseId: true },
        },
      },
    });
    if (!item) throw new BusinessError("NOT_FOUND");
    if (item.status !== "active") {
      throw new BusinessError("ITEM_INACTIVE", `${item.name} sudah tidak aktif.`);
    }
    const at = new Set(item.warehouseItems.map((entry) => entry.warehouseId));
    if (!at.has(warehouseId) || !at.has(central.id)) {
      throw new BusinessError(
        "ITEM_NOT_REGISTERED",
        `${item.name} tidak bisa diminta dari Gudang Pusat. Hubungi Super Admin.`,
      );
    }
    assertQuantity(item, line.quantity);
  }
}

export async function createStockRequest(tx: Tx, user: UserContext, input: StockRequestInput) {
  const warehouseId = assertOutletAdmin(user);
  await validate(tx, warehouseId, input);
  const request = await tx.stockRequest.create({
    data: {
      warehouseId,
      requestedById: user.userId,
      note: input.note,
      items: {
        create: input.items.map((line) => ({ itemId: line.itemId, quantity: line.quantity })),
      },
    },
  });
  await writeAudit(tx, {
    tableName: "stock_requests",
    recordId: request.id,
    action: "create",
    warehouseId,
    newValues: { ...input, status: "pending" },
    userId: user.userId,
  });
  return request;
}

// Kunci baris permintaan sampai transaksi selesai, supaya batal, tolak, dan setuju tidak bersamaan.
async function lockRequest(tx: Tx, requestId: number) {
  await tx.$queryRaw`SELECT id FROM stock_requests WHERE id = ${requestId} FOR UPDATE`;
  return tx.stockRequest.findUnique({ where: { id: requestId } });
}

// Admin outlet membatalkan permintaannya sendiri (atau rekan seoutlet) selama belum diputuskan.
export async function cancelStockRequest(tx: Tx, user: UserContext, requestId: number) {
  const warehouseId = assertOutletAdmin(user);
  const request = await lockRequest(tx, requestId);
  // Permintaan outlet lain diperlakukan seperti tidak ada.
  if (!request || request.warehouseId !== warehouseId) throw new BusinessError("NOT_FOUND");
  if (request.status !== "pending") throw new BusinessError("REQUEST_DECIDED");
  await tx.stockRequest.update({ where: { id: requestId }, data: { status: "cancelled" } });
  await writeAudit(tx, {
    tableName: "stock_requests",
    recordId: requestId,
    action: "update",
    warehouseId,
    oldValues: { status: "pending" },
    newValues: { status: "cancelled" },
    userId: user.userId,
  });
}

// Super Admin menolak permintaan. Alasan wajib (minimal 3 huruf) dan tampil di layar outlet.
export async function rejectStockRequest(
  tx: Tx,
  user: UserContext,
  requestId: number,
  reason: string,
) {
  assertSuperAdmin(user);
  const note = reason.trim();
  if (note.length < 3) throw new BusinessError("INVALID_INPUT", "Tulis alasan penolakan.");
  if (note.length > NOTE_MAX_LENGTH) {
    throw new BusinessError("INVALID_INPUT", `Alasan paling banyak ${NOTE_MAX_LENGTH} huruf.`);
  }
  const request = await lockRequest(tx, requestId);
  if (!request) throw new BusinessError("NOT_FOUND");
  if (request.status !== "pending") throw new BusinessError("REQUEST_DECIDED");
  await tx.stockRequest.update({
    where: { id: requestId },
    data: {
      status: "rejected",
      decidedById: user.userId,
      decidedAt: new Date(),
      decisionNote: note,
    },
  });
  await writeAudit(tx, {
    tableName: "stock_requests",
    recordId: requestId,
    action: "update",
    warehouseId: request.warehouseId,
    oldValues: { status: "pending" },
    newValues: { status: "rejected" },
    reason: note,
    userId: user.userId,
  });
}

// Dipanggil createShipment di transaksi yang sama: permintaan yang masih menunggu ditandai
// disetujui dan ditautkan ke kiriman baru. Outlet tujuan kiriman harus outlet peminta.
export async function approveStockRequest(
  tx: Tx,
  user: UserContext,
  requestId: number,
  shipment: { id: number; toWarehouseId: number; items: { itemId: number; quantity: string }[] },
) {
  assertSuperAdmin(user);
  const request = await lockRequest(tx, requestId);
  if (!request) throw new BusinessError("NOT_FOUND");
  if (request.status !== "pending") throw new BusinessError("REQUEST_DECIDED");
  if (request.warehouseId !== shipment.toWarehouseId) {
    throw new BusinessError(
      "INVALID_INPUT",
      "Kiriman untuk permintaan ini harus ke outlet yang meminta.",
    );
  }
  const requested = await tx.stockRequestItem.findMany({
    where: { requestId },
    select: { itemId: true, quantity: true },
  });
  await tx.stockRequest.update({
    where: { id: requestId },
    data: {
      status: "approved",
      decidedById: user.userId,
      decidedAt: new Date(),
      shipmentId: shipment.id,
    },
  });
  // Rincian log: jumlah disetujui (dikirim) per barang yang diminta, 0 bila barangnya dibuang.
  const sent = new Map(shipment.items.map((line) => [line.itemId, line.quantity]));
  await writeAudit(tx, {
    tableName: "stock_requests",
    recordId: requestId,
    action: "update",
    warehouseId: request.warehouseId,
    oldValues: { status: "pending" },
    newValues: {
      status: "approved",
      shipmentId: shipment.id,
      items: requested.map((line) => ({
        itemId: line.itemId,
        quantity: line.quantity,
        approvedQuantity: sent.get(line.itemId) ?? "0",
      })),
    },
    userId: user.userId,
  });
}

// Dipanggil cancelShipment sebelum kiriman dihapus: permintaan yang dipenuhi kiriman itu kembali
// menunggu, supaya Super Admin bisa membuat kiriman lain atau menolaknya.
export async function reopenRequestOfShipment(
  tx: Tx,
  user: UserContext,
  shipmentId: number,
  reason: string,
) {
  const request = await tx.stockRequest.findUnique({
    where: { shipmentId },
    select: { id: true, warehouseId: true },
  });
  if (!request) return;
  await tx.stockRequest.update({
    where: { id: request.id },
    data: { status: "pending", decidedById: null, decidedAt: null, shipmentId: null },
  });
  await writeAudit(tx, {
    tableName: "stock_requests",
    recordId: request.id,
    action: "update",
    warehouseId: request.warehouseId,
    oldValues: { status: "approved", shipmentId },
    newValues: { status: "pending" },
    reason: `Kiriman dibatalkan: ${reason}`,
    userId: user.userId,
  });
}

// Kiriman dari permintaan tidak boleh dipindah ke outlet lain.
export async function assertRequestDestination(tx: Tx, shipmentId: number, toWarehouseId: number) {
  const request = await tx.stockRequest.findUnique({
    where: { shipmentId },
    select: { warehouseId: true },
  });
  if (request && request.warehouseId !== toWarehouseId) {
    throw new BusinessError(
      "INVALID_INPUT",
      "Kiriman ini memenuhi permintaan outlet, jadi outlet tujuannya tidak bisa diganti.",
    );
  }
}
