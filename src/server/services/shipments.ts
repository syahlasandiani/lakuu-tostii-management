import "server-only";

import { Prisma, type ShipmentStatus, type ShortfallAction } from "@/generated/prisma/client";
import type { UserContext } from "@/server/auth/current-user";
import { writeAudit } from "@/server/audit";
import type { Tx } from "@/server/db";
import { BusinessError } from "@/server/errors";
import { assertSuperAdmin } from "@/server/permissions";
import { assertOutletAdmin, dayLock } from "@/server/services/counts";
import { isMonthClosed } from "@/server/services/periods";
import { assertQuantity } from "@/server/services/quantity-rules";
import { recalculateFrom, type StockPair } from "@/server/services/recalc";
import {
  assertCentralNotNegative,
  assertNoStocktakeOn,
  lockPairs,
  assertNotBeforeOpening,
} from "@/server/services/stock-guard";
import {
  approveStockRequest,
  assertRequestDestination,
  reopenRequestOfShipment,
} from "@/server/services/stock-requests";
import { fromDbDate, nextDateKey, todayKey, toDbDate, type DateKey } from "@/server/time";

export type ShipmentItemInput = { itemId: number; quantity: string };

export type ShipmentInput = {
  date: DateKey;
  toWarehouseId: number;
  note: string | null;
  // Pengantar barang (surat jalan); kosong untuk kiriman yang dibuat dari pembelian.
  carrierName?: string | null;
  items: ShipmentItemInput[];
};

export type ReceiptLineInput = { itemId: number; receivedQuantity: string };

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

// Barang keluar dari Gudang Pusat saat kiriman dicatat (status diantar): stok Pusat langsung
// berkurang sebesar jumlah dikirim pada tanggal kirim, sesuai isi rak. Stok outlet baru bertambah
// setelah admin outlet memeriksa barang lalu menekan Diterima (receiveShipment). Selama di jalan,
// barang tidak tercatat di gudang mana pun.
async function createItems(tx: Tx, shipmentId: number, centralId: number, input: ShipmentInput) {
  for (const line of input.items) {
    const created = await tx.shipmentItem.create({
      data: { shipmentId, itemId: line.itemId, quantity: line.quantity },
    });
    await tx.stockMovement.create({
      data: {
        date: toDbDate(input.date),
        warehouseId: centralId,
        itemId: line.itemId,
        quantity: `-${line.quantity}`,
        type: "shipment_out",
        shipmentItemId: created.id,
      },
    });
  }
}

function centralPairs(centralId: number, itemIds: number[]): StockPair[] {
  return [...new Set(itemIds)].map((itemId) => ({ warehouseId: centralId, itemId }));
}

// requestId: kiriman ini memenuhi permintaan stok outlet (permintaan itu sekaligus disetujui).
export async function createShipment(
  tx: Tx,
  user: UserContext,
  input: ShipmentInput,
  options: { requestId?: number } = {},
) {
  assertSuperAdmin(user);
  await validate(tx, input);
  const central = await centralWarehouse(tx);
  const itemIds = input.items.map((line) => line.itemId);
  const pairs = centralPairs(central.id, itemIds);
  await lockPairs(tx, pairs);
  await assertNoStocktakeOn(tx, pairs, [input.date]);

  const shipment = await tx.shipment.create({
    data: {
      date: toDbDate(input.date),
      toWarehouseId: input.toWarehouseId,
      createdById: user.userId,
      note: input.note,
      carrierName: input.carrierName ?? null,
      status: "prepared",
    },
  });
  await createItems(tx, shipment.id, central.id, input);
  // Stok Pusat tidak boleh minus pada tanggal kirim maupun sesudahnya (kiriman bertanggal mundur).
  await assertCentralNotNegative(tx, central.id, itemIds, input.date, shipped(input));
  await recalculateFrom(tx, pairs, input.date);
  await writeAudit(tx, {
    tableName: "shipments",
    warehouseId: input.toWarehouseId,
    recordId: shipment.id,
    action: "create",
    newValues: { ...input, status: "prepared", requestId: options.requestId ?? null },
    userId: user.userId,
  });
  if (options.requestId) {
    await approveStockRequest(tx, user, options.requestId, {
      id: shipment.id,
      toWarehouseId: input.toWarehouseId,
      items: input.items,
    });
  }
  return shipment;
}

// Kiriman yang masih disiapkan boleh diubah; yang disiapkan atau sudah dikirim boleh dibatalkan.
// Setelah diterima outlet, isinya terkunci; barang yang kurang diputuskan lewat resolveShortfall.
async function loadEditable(tx: Tx, shipmentId: number, purpose: "update" | "cancel") {
  const shipment = await tx.shipment.findUnique({
    where: { id: shipmentId },
    include: { items: true },
  });
  if (!shipment) throw new BusinessError("NOT_FOUND");
  if (shipment.purchaseId !== null) throw new BusinessError("SHIPMENT_FROM_PURCHASE");
  if (shipment.status === "cancelled") throw new BusinessError("SHIPMENT_CANCELLED");
  if (shipment.status === "received") throw new BusinessError("SHIPMENT_RECEIVED");
  if (purpose === "update" && shipment.status !== "prepared") {
    throw new BusinessError("SHIPMENT_SENT");
  }
  if (await isMonthClosed(tx, fromDbDate(shipment.date))) throw new BusinessError("MONTH_CLOSED");
  return shipment;
}

// Koreksi pengiriman hanya oleh Super Admin, selama belum diterima. Barang beserta mutasi keluar
// Pusat dibuat ulang, lalu stok Pusat diperiksa lagi sejak tanggal terawal (lama atau baru).
export async function updateShipment(
  tx: Tx,
  user: UserContext,
  shipmentId: number,
  input: ShipmentInput,
) {
  assertSuperAdmin(user);
  // Kunci baris kiriman dulu supaya tidak bersamaan dengan admin outlet yang menekan Diterima.
  await lockShipment(tx, shipmentId);
  const before = await loadEditable(tx, shipmentId, "update");
  await validate(tx, input);
  await assertRequestDestination(tx, shipmentId, input.toWarehouseId);
  const central = await centralWarehouse(tx);
  const itemIds = [
    ...new Set([
      ...before.items.map((line) => line.itemId),
      ...input.items.map((line) => line.itemId),
    ]),
  ];
  const pairs = centralPairs(central.id, itemIds);
  await lockPairs(tx, pairs);

  const oldDate = fromDbDate(before.date);
  await assertNoStocktakeOn(tx, pairs, [oldDate, input.date]);

  await tx.shipmentItem.deleteMany({ where: { shipmentId } });
  await tx.shipment.update({
    where: { id: shipmentId },
    data: {
      date: toDbDate(input.date),
      toWarehouseId: input.toWarehouseId,
      note: input.note,
      carrierName: input.carrierName ?? null,
    },
  });
  // Menghapus barang lama ikut menghapus mutasinya (relasi cascade).
  await createItems(tx, shipmentId, central.id, input);
  const fromDate = oldDate < input.date ? oldDate : input.date;
  await assertCentralNotNegative(tx, central.id, itemIds, fromDate, shipped(input));
  await recalculateFrom(tx, pairs, fromDate);
  await writeAudit(tx, {
    tableName: "shipments",
    warehouseId: input.toWarehouseId,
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

// Membatalkan pengiriman: surat jalan tidak dihapus, statusnya menjadi dibatalkan beserta siapa,
// kapan, dan alasannya (keputusan 3 Desember 2026; sebelumnya dihapus). Barangnya tetap tercatat
// sebagai isi surat jalan, tetapi mutasi keluar Pusat dihapus, jadi stok Pusat kembali seperti
// sebelum dikirim. Stok outlet belum berubah karena belum diterima. Alasan wajib, minimal 3 karakter.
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
  await lockShipment(tx, shipmentId);
  const before = await loadEditable(tx, shipmentId, "cancel");
  const central = await centralWarehouse(tx);
  const pairs = centralPairs(
    central.id,
    before.items.map((line) => line.itemId),
  );
  await lockPairs(tx, pairs);
  await assertNoStocktakeOn(tx, pairs, [fromDbDate(before.date)]);

  await reopenRequestOfShipment(tx, user, shipmentId, reason.trim());
  await markCancelled(tx, user, before, reason.trim());
  await recalculateFrom(tx, pairs, fromDbDate(before.date));
}

// Menandai kiriman dibatalkan dan menghapus mutasinya. Dipakai juga oleh ubah pembelian untuk
// kiriman ke outlet yang dihapus dari pembelian. Pemanggil yang menghitung ulang stok.
export async function markCancelled(
  tx: Tx,
  user: UserContext,
  shipment: {
    id: number;
    status: ShipmentStatus;
    date: Date;
    toWarehouseId: number;
    note: string | null;
    items: { id: number; itemId: number; quantity: Prisma.Decimal }[];
  },
  reason: string,
) {
  await tx.stockMovement.deleteMany({
    where: { shipmentItemId: { in: shipment.items.map((line) => line.id) } },
  });
  await tx.shipment.update({
    where: { id: shipment.id },
    data: {
      status: "cancelled",
      cancelledById: user.userId,
      cancelledAt: new Date(),
      cancelReason: reason,
    },
  });
  await writeAudit(tx, {
    tableName: "shipments",
    warehouseId: shipment.toWarehouseId,
    recordId: shipment.id,
    action: "update",
    oldValues: {
      status: shipment.status,
      date: fromDbDate(shipment.date),
      toWarehouseId: shipment.toWarehouseId,
      note: shipment.note,
      items: shipment.items.map(({ itemId, quantity }) => ({ itemId, quantity })),
    },
    newValues: { status: "cancelled" },
    reason,
    userId: user.userId,
  });
}

// Tanda tangan saat menekan Kirim: pengirim wajib, pengantar wajib kecuali pengirim mengantar
// sendiri (carrier null), dan tanda tangan pengantar lalu sama dengan pengirim.
export type DispatchInput = {
  sender: { name: string; signature: string };
  carrier: { name: string; signature: string } | null;
};

// Super Admin memberangkatkan kiriman yang sudah disiapkan: status menjadi dikirim, waktu dan
// pengirimnya dicatat, dan isinya terkunci (hanya bisa dibatalkan). Barang baru boleh berangkat
// setelah pengirim dan pengantar menandatangani (keputusan 18 Desember 2026), sama seperti penerima
// wajib menandatangani sebelum Diterima. Stok tidak berubah: stok Pusat sudah berkurang saat
// disiapkan, stok outlet bertambah saat diterima.
export async function dispatchShipment(
  tx: Tx,
  user: UserContext,
  shipmentId: number,
  input: DispatchInput,
) {
  assertSuperAdmin(user);
  const sender = checkedSignature(input.sender, "pengirim");
  const carrier = input.carrier ? checkedSignature(input.carrier, "pengantar") : sender;
  await lockShipment(tx, shipmentId);
  const shipment = await tx.shipment.findUnique({
    where: { id: shipmentId },
    select: { status: true, toWarehouseId: true },
  });
  if (!shipment) throw new BusinessError("NOT_FOUND");
  if (shipment.status === "cancelled") throw new BusinessError("SHIPMENT_CANCELLED");
  if (shipment.status !== "prepared") throw new BusinessError("SHIPMENT_SENT");
  const carrierName = carrier.name;
  const shippedAt = new Date();
  await tx.shipment.update({
    where: { id: shipmentId },
    data: {
      status: "in_transit",
      shippedAt,
      shippedById: user.userId,
      senderName: sender.name,
      senderSignature: sender.signature,
      carrierName,
      carrierSignature: carrier.signature,
    },
  });
  await writeAudit(tx, {
    tableName: "shipments",
    warehouseId: shipment.toWarehouseId,
    recordId: shipmentId,
    action: "update",
    oldValues: { status: "prepared" },
    newValues: {
      status: "in_transit",
      toWarehouseId: shipment.toWarehouseId,
      senderName: sender.name,
      carrierName,
      shippedAt,
    },
    userId: user.userId,
  });
}

// Admin outlet memeriksa barang yang datang bersama surat jalan lalu menekan Diterima. Jumlah
// diterima boleh kurang dari yang dikirim (alasan wajib), tidak boleh lebih. Saat ini stok outlet
// bertambah sebesar jumlah diterima pada tanggal kirim (lihat stockInDate). Stok Pusat sudah
// berkurang saat kiriman dicatat; selisihnya diputuskan Super Admin (resolveShortfall). Sesudah
// diterima, kiriman terkunci untuk semua orang.
export async function receiveShipment(
  tx: Tx,
  user: UserContext,
  shipmentId: number,
  // receiver: nama dan tanda tangan orang yang menerima barang, disimpan bersama penerimaan. Wajib
  // (keputusan 12 dan 18 Desember 2026): tanpa tanda tangan, barang tidak bisa diterima.
  input: {
    items: ReceiptLineInput[];
    note: string | null;
    receiver: { name: string; signature: string };
  },
) {
  const warehouseId = assertOutletAdmin(user);
  const receiver = checkedSignature(input.receiver, "penerima");
  await lockShipment(tx, shipmentId);
  const shipment = await tx.shipment.findUnique({
    where: { id: shipmentId },
    include: { items: { include: { item: { select: { name: true, unit: true } } } } },
  });
  // Kiriman ke outlet lain diperlakukan seperti tidak ada.
  if (!shipment || shipment.toWarehouseId !== warehouseId) throw new BusinessError("NOT_FOUND");
  if (shipment.status === "cancelled") throw new BusinessError("SHIPMENT_CANCELLED");
  if (shipment.status === "prepared") throw new BusinessError("SHIPMENT_NOT_SENT");
  if (shipment.status !== "in_transit") throw new BusinessError("SHIPMENT_ALREADY_RECEIVED");

  const byItem = new Map(input.items.map((line) => [line.itemId, line.receivedQuantity]));
  if (byItem.size !== input.items.length || byItem.size !== shipment.items.length) {
    throw new BusinessError("INVALID_INPUT", "Isi jumlah diterima untuk setiap barang.");
  }
  let short = false;
  for (const line of shipment.items) {
    const received = byItem.get(line.itemId);
    if (received === undefined) {
      throw new BusinessError("INVALID_INPUT", "Isi jumlah diterima untuk setiap barang.");
    }
    assertQuantity(line.item, received, { allowZero: true });
    if (line.quantity.lessThan(received)) {
      throw new BusinessError(
        "INVALID_QUANTITY",
        `${line.item.name} diterima tidak boleh lebih dari yang dikirim. Bila memang ada barang tambahan, minta Super Admin mencatat kiriman baru.`,
      );
    }
    if (line.quantity.greaterThan(received)) short = true;
  }
  const note = input.note?.trim() || null;
  if (short && (!note || note.length < 3)) throw new BusinessError("SHORTFALL_NOTE_REQUIRED");

  const pairs = shipment.items.map((line) => ({ warehouseId, itemId: line.itemId }));
  // Sama dengan kunci rekap stok harian, supaya rekap tidak terkirim di tengah penerimaan.
  await lockPairs(tx, [dayLock(warehouseId), ...pairs]);
  const date = await stockInDate(tx, warehouseId, fromDbDate(shipment.date));
  if (await isMonthClosed(tx, date)) throw new BusinessError("MONTH_CLOSED");

  for (const line of shipment.items) {
    const received = new Prisma.Decimal(byItem.get(line.itemId)!);
    await tx.shipmentItem.update({
      where: { id: line.id },
      data: { receivedQuantity: received },
    });
    if (received.isZero()) continue;
    await tx.stockMovement.create({
      data: {
        date: toDbDate(date),
        warehouseId,
        itemId: line.itemId,
        quantity: received,
        type: "shipment_in",
        shipmentItemId: line.id,
      },
    });
  }
  await tx.shipment.update({
    where: { id: shipmentId },
    data: {
      status: "received",
      receivedById: user.userId,
      receivedAt: new Date(),
      receiptNote: short ? note : null,
      receiverName: receiver.name,
      receiverSignature: receiver.signature,
      signedAt: new Date(),
    },
  });
  // Rekap pada tanggal kirim dan sesudahnya dihitung ulang dengan barang yang baru masuk.
  await recalculateFrom(tx, pairs, date);
  await writeAudit(tx, {
    tableName: "shipments",
    warehouseId: warehouseId,
    recordId: shipmentId,
    action: "update",
    oldValues: { status: "in_transit" },
    newValues: {
      status: "received",
      stockDate: date,
      items: shipment.items.map((line) => ({
        itemId: line.itemId,
        quantity: line.quantity,
        receivedQuantity: byItem.get(line.itemId),
      })),
      receiverName: receiver.name,
    },
    reason: short ? note : "Diterima outlet",
    userId: user.userId,
  });
}

const shortfallLabel: Record<ShortfallAction, string> = {
  returned: "Selisih dibawa kembali ke Gudang Pusat",
  lost: "Selisih dicatat hilang atau rusak",
};

// Super Admin memutuskan barang kiriman yang diterima kurang. Selisihnya tidak tercatat di gudang
// mana pun (sudah keluar dari Pusat saat dikirim, atau dari pembelian langsung yang tidak lewat
// Pusat), jadi aturannya sama untuk semua kiriman: "Kembali ke Pusat" menambah stok Pusat sebesar
// selisih pada hari keputusan, "Hilang" tidak mengubah stok dan hanya tercatat di log. Alasan
// wajib untuk "Hilang".
export async function resolveShortfall(
  tx: Tx,
  user: UserContext,
  shipmentItemId: number,
  input: { action: ShortfallAction; note: string | null },
) {
  assertSuperAdmin(user);
  const line = await tx.shipmentItem.findUnique({
    where: { id: shipmentItemId },
    include: { shipment: true, item: { select: { name: true } } },
  });
  if (!line || line.shipment.status !== "received" || line.receivedQuantity === null) {
    throw new BusinessError("NOT_FOUND");
  }
  const shortfall = line.quantity.sub(line.receivedQuantity);
  if (!shortfall.greaterThan(0)) throw new BusinessError("NOT_FOUND");
  const note = input.note?.trim() || null;
  if (input.action === "lost" && (!note || note.length < 3)) {
    throw new BusinessError("REASON_REQUIRED");
  }
  const date = todayKey();
  if (await isMonthClosed(tx, date)) throw new BusinessError("MONTH_CLOSED");

  const central = await centralWarehouse(tx);
  const pair = { warehouseId: central.id, itemId: line.itemId };
  // Kiriman dari pembelian langsung bisa berisi barang yang tidak terdaftar di Gudang Pusat.
  if (input.action === "returned") {
    const registered = await tx.warehouseItem.findUnique({
      where: { itemId_warehouseId: { itemId: line.itemId, warehouseId: central.id } },
      select: { itemId: true },
    });
    if (!registered) {
      throw new BusinessError(
        "ITEM_NOT_REGISTERED",
        `${line.item.name} belum terdaftar di ${central.name}. Daftarkan dulu di rincian barang (menu Barang), atau catat sebagai hilang.`,
      );
    }
  }
  await lockPairs(tx, [pair]);
  if (input.action === "returned") await assertNoStocktakeOn(tx, [pair], [date]);
  // Hanya satu keputusan per barang, juga bila dua Super Admin menekan bersamaan.
  const updated = await tx.shipmentItem.updateMany({
    where: { id: shipmentItemId, shortfallAction: null },
    data: {
      shortfallAction: input.action,
      shortfallNote: note,
      resolvedById: user.userId,
      resolvedAt: new Date(),
    },
  });
  if (updated.count === 0) throw new BusinessError("SHORTFALL_RESOLVED");

  // Hanya barang yang kembali yang masuk buku stok lagi (lihat penjelasan di atas).
  if (input.action === "returned") {
    await tx.stockMovement.create({
      data: {
        date: toDbDate(date),
        warehouseId: central.id,
        itemId: line.itemId,
        quantity: shortfall,
        type: "shipment_in",
        shipmentItemId: line.id,
      },
    });
    await recalculateFrom(tx, [pair], date);
  }
  await writeAudit(tx, {
    tableName: "shipments",
    warehouseId: line.shipment.toWarehouseId,
    recordId: line.shipmentId,
    action: "update",
    newValues: {
      itemId: line.itemId,
      shortfall,
      shortfallAction: input.action,
    },
    reason: note ? `${shortfallLabel[input.action]}: ${note}` : shortfallLabel[input.action],
    userId: user.userId,
  });
}

// Tanggal barang kiriman masuk stok outlet: tanggal kirim, kecuali rekap stok tanggal itu sudah
// dikirim (barang sampai setelah outlet menghitung sisa). Maka barang masuk hari sesudahnya, supaya
// barang yang belum sampai tidak terhitung sebagai pemakaian (keputusan 13 Okt). Rekap sesudah
// tanggal kirim tidak bisa dikirim selama kiriman belum diterima, jadi paling jauh besok.
async function stockInDate(tx: Tx, warehouseId: number, shipmentDate: DateKey) {
  let date = shipmentDate;
  for (;;) {
    const counted = await tx.countSession.findUnique({
      where: { date_warehouseId_type: { date: toDbDate(date), warehouseId, type: "daily" } },
      select: { status: true },
    });
    if (counted?.status !== "completed") return date;
    date = nextDateKey(date);
  }
}

// Kunci baris kiriman sampai transaksi selesai (ubah, batal, dan terima tidak boleh bersamaan).
async function lockShipment(tx: Tx, shipmentId: number) {
  await tx.$queryRaw`SELECT id FROM shipments WHERE id = ${shipmentId} FOR UPDATE`;
}

// Jumlah kiriman per barang, untuk menghitung "tersedia" di pesan stok Pusat kurang.
function shipped(input: ShipmentInput) {
  return new Map(input.items.map((line) => [line.itemId, line.quantity]));
}

// Batas gambar tanda tangan (data URL PNG). Coretan tangan di kanvas biasanya 5–40 KB.
const SIGNATURE_MAX_LENGTH = 400_000;

// Nama (2–80 huruf) dan gambar tanda tangan PNG yang masuk akal ukurannya, untuk pengirim,
// pengantar, dan penerima.
function checkedSignature(input: { name: string; signature: string }, who: string) {
  const name = input.name.trim();
  if (name.length < 2 || name.length > 80) {
    throw new BusinessError("INVALID_INPUT", `Isi nama ${who} (2–80 huruf).`);
  }
  if (
    !input.signature.startsWith("data:image/png;base64,") ||
    input.signature.length > SIGNATURE_MAX_LENGTH
  ) {
    throw new BusinessError(
      "INVALID_INPUT",
      `Tanda tangan ${who} belum terbaca. Coba tanda tangani lagi.`,
    );
  }
  return { name, signature: input.signature };
}

// Arsip penerimaan oleh admin outlet untuk kiriman lama yang diterima tanpa tanda tangan: nama orang yang menerima barang
// dan tanda tangannya. Hanya untuk kiriman ke outletnya sendiri, dan hanya sekali (arsip tidak
// diubah). Gambar tanda tangan tidak ikut dicatat di Riwayat Aktivitas, cukup nama dan waktunya.
export async function signShipmentReceipt(
  tx: Tx,
  user: UserContext,
  shipmentId: number,
  input: { name: string; signature: string },
) {
  const warehouseId = assertOutletAdmin(user);
  const shipment = await tx.shipment.findUnique({
    where: { id: shipmentId },
    select: { toWarehouseId: true, status: true, signedAt: true },
  });
  // Kiriman ke outlet lain diperlakukan seperti tidak ada.
  if (!shipment || shipment.toWarehouseId !== warehouseId) throw new BusinessError("NOT_FOUND");
  if (shipment.status !== "received") {
    throw new BusinessError("INVALID_INPUT", "Tekan Diterima dulu sebelum mengisi tanda tangan.");
  }
  const { name, signature } = checkedSignature(input, "penerima");
  const signedAt = new Date();
  const updated = await tx.shipment.updateMany({
    where: { id: shipmentId, signedAt: null },
    data: { receiverName: name, receiverSignature: signature, signedAt },
  });
  if (updated.count === 0) {
    throw new BusinessError("INVALID_INPUT", "Tanda tangan penerima sudah tersimpan sebelumnya.");
  }
  await writeAudit(tx, {
    tableName: "shipments",
    warehouseId: warehouseId,
    recordId: shipmentId,
    action: "update",
    newValues: { receiverName: name, signedAt },
    reason: "Tanda tangan penerima disimpan",
    userId: user.userId,
  });
}
