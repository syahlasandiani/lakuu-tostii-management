import "server-only";

import type { Prisma } from "@/generated/prisma/client";
import type { UserContext } from "@/server/auth/current-user";
import { writeAudit } from "@/server/audit";
import type { Tx } from "@/server/db";
import { BusinessError } from "@/server/errors";
import { assertSuperAdmin } from "@/server/permissions";
import { isMonthClosed } from "@/server/services/periods";
import { assertQuantity } from "@/server/services/quantity-rules";
import { recalculateFrom, type StockPair } from "@/server/services/recalc";
import { markCancelled } from "@/server/services/shipments";
import {
  assertCentralNotNegative,
  assertNoStocktakeOn,
  lockPairs,
  assertNotBeforeOpening,
} from "@/server/services/stock-guard";
import { fromDbDate, isValidDateKey, todayKey, toDbDate, type DateKey } from "@/server/time";

export type ReceiptInput = {
  // Nota yang sudah tersimpan (saat mengubah pembelian); kosong untuk nota baru.
  id?: number;
  fileId: string;
  fileName: string;
  amount: string;
};

// lineTotal: harga total baris sesuai nota, rupiah bulat (wajib, lebih dari 0). store: tempat beli,
// teks bebas karena pemasok tidak tetap; kosong boleh.
export type PurchaseItemInput = {
  itemId: number;
  warehouseId: number;
  quantity: string;
  lineTotal: string;
  store: string | null;
  // Tanggal kedaluwarsa (Tahap 2 #10), tidak boleh sebelum tanggal belanja. Wajib untuk barang
  // bertanda requiresExpiry, opsional untuk yang lain.
  expiresOn?: DateKey | null;
};

export const STORE_MAX_LENGTH = 80;

// Tempat beli dirapikan: spasi di awal/akhir dibuang dan spasi ganda dijadikan satu.
export function normalizeStore(text: string | null | undefined) {
  const cleaned = (text ?? "").replace(/\s+/g, " ").trim();
  return cleaned === "" ? null : cleaned;
}

// Nama toko yang sudah pernah dipakai dengan huruf besar-kecil berbeda ("indomaret" dan
// "Indomaret") disamakan dengan penulisan yang terakhir dipakai, supaya riwayat harga tidak
// terpecah. Nama baru diterima apa adanya.
async function canonicalStores(tx: Tx, items: PurchaseItemInput[]) {
  const spelling = new Map<string, string>();
  for (const line of items) {
    if (!line.store) continue;
    const key = line.store.toLocaleLowerCase("id");
    if (spelling.has(key)) continue;
    const existing = await tx.purchaseItem.findFirst({
      where: { store: { equals: line.store, mode: "insensitive" } },
      orderBy: { id: "desc" },
      select: { store: true },
    });
    spelling.set(key, existing?.store ?? line.store);
  }
  return items.map((line) => ({
    ...line,
    store: line.store ? spelling.get(line.store.toLocaleLowerCase("id"))! : null,
  }));
}

export type PurchaseInput = {
  date: DateKey;
  note: string | null;
  receipts: ReceiptInput[];
  items: PurchaseItemInput[];
};

// Aturan bersama untuk membuat dan mengubah pembelian (briefing: buatPembelian).
async function validate(tx: Tx, input: PurchaseInput, purchaseId?: number) {
  if (input.receipts.length === 0) throw new BusinessError("RECEIPT_REQUIRED");
  if (input.items.length === 0) throw new BusinessError("ITEMS_REQUIRED");
  if (input.date > todayKey()) throw new BusinessError("FUTURE_DATE");
  if (await isMonthClosed(tx, input.date)) throw new BusinessError("MONTH_CLOSED");
  await assertNotBeforeOpening(
    tx,
    input.items.map((line) => line.warehouseId),
    input.date,
  );
  if (input.note && input.note.length > 500) {
    throw new BusinessError("INVALID_INPUT", "Catatan maksimal 500 karakter.");
  }

  const seen = new Set<string>();
  for (const [index, line] of input.items.entries()) {
    if (!/^\d{1,16}$/.test(line.lineTotal) || /^0+$/.test(line.lineTotal)) {
      throw new BusinessError(
        "INVALID_INPUT",
        `Harga barang baris ${index + 1} harus rupiah bulat lebih dari 0.`,
      );
    }
    if (line.expiresOn) {
      if (!isValidDateKey(line.expiresOn)) {
        throw new BusinessError(
          "INVALID_INPUT",
          `Tanggal kedaluwarsa baris ${index + 1} belum benar.`,
        );
      }
      if (line.expiresOn < input.date) {
        throw new BusinessError(
          "INVALID_INPUT",
          `Tanggal kedaluwarsa baris ${index + 1} tidak boleh sebelum tanggal belanja.`,
        );
      }
    }
    if (line.store && line.store.length > STORE_MAX_LENGTH) {
      throw new BusinessError(
        "INVALID_INPUT",
        `Tempat beli baris ${index + 1} maksimal ${STORE_MAX_LENGTH} karakter.`,
      );
    }
    const registration = await tx.warehouseItem.findUnique({
      where: { itemId_warehouseId: { itemId: line.itemId, warehouseId: line.warehouseId } },
      select: {
        item: { select: { name: true, status: true, unit: true, requiresExpiry: true } },
        warehouse: { select: { name: true } },
      },
    });
    if (!registration) {
      const [item, warehouse] = await Promise.all([
        tx.item.findUnique({ where: { id: line.itemId }, select: { name: true } }),
        tx.warehouse.findUnique({ where: { id: line.warehouseId }, select: { name: true } }),
      ]);
      throw new BusinessError(
        "ITEM_NOT_REGISTERED",
        `${item?.name ?? "Barang"} belum terdaftar di ${warehouse?.name ?? "gudang itu"}. Daftarkan dulu di rincian barang (menu Barang).`,
      );
    }
    if (registration.item.status !== "active") {
      throw new BusinessError("ITEM_INACTIVE", `${registration.item.name} sudah tidak aktif.`);
    }
    // Barang mudah basi wajib bertanggal kedaluwarsa (keputusan 6 Desember 2026).
    if (registration.item.requiresExpiry && !line.expiresOn) {
      throw new BusinessError(
        "INVALID_INPUT",
        `Tanggal kedaluwarsa ${registration.item.name} (baris ${index + 1}) wajib diisi.`,
      );
    }
    assertQuantity(registration.item, line.quantity);
    // Barang yang sama ke gudang yang sama tidak boleh dua kali (spesifikasi 3.6).
    const key = `${line.itemId}:${line.warehouseId}`;
    if (seen.has(key)) {
      throw new BusinessError(
        "INVALID_INPUT",
        `${registration.item.name} ke ${registration.warehouse.name} tercantum dua kali. Gabungkan jumlahnya.`,
      );
    }
    seen.add(key);
  }
  for (const receipt of input.receipts) {
    if (!/^\d{1,16}$/.test(receipt.amount)) {
      throw new BusinessError("INVALID_INPUT", "Rupiah harus bilangan bulat, tanpa koma.");
    }
    // Satu foto nota tidak boleh dipakai di dua pembelian.
    const used = await tx.purchaseReceipt.findFirst({
      where: { fileId: receipt.fileId, NOT: purchaseId ? { purchaseId } : undefined },
      select: { id: true },
    });
    if (used)
      throw new BusinessError("INVALID_INPUT", "Foto nota ini sudah dipakai di pembelian lain.");
  }
}

// Barang untuk Gudang Pusat langsung menambah stok Pusat (mutasi "purchase"). Barang untuk outlet
// diantar sendiri oleh pemilik, jadi dibuatkan satu kiriman per outlet berstatus diantar; stok
// outlet baru bertambah setelah admin outlet menekan Diterima (receiveShipment).
async function createItemsWithMovements(
  tx: Tx,
  purchaseId: number,
  date: DateKey,
  items: PurchaseItemInput[],
  userId: number,
  // Kiriman yang masih diantar milik pembelian ini, per outlet, untuk dipakai ulang saat diubah.
  reuse: Map<number, number> = new Map(),
) {
  const warehouses = await tx.warehouse.findMany({
    where: { id: { in: [...new Set(items.map((line) => line.warehouseId))] } },
    select: { id: true, type: true },
  });
  const typeOf = new Map(warehouses.map((warehouse) => [warehouse.id, warehouse.type]));
  const shipmentFor = new Map<number, number>();
  for (const line of items) {
    const created = await tx.purchaseItem.create({
      data: {
        purchaseId,
        itemId: line.itemId,
        warehouseId: line.warehouseId,
        quantity: line.quantity,
        lineTotal: line.lineTotal,
        store: line.store,
        expiresOn: line.expiresOn ? toDbDate(line.expiresOn) : null,
      },
    });
    if (typeOf.get(line.warehouseId) === "central") {
      await tx.stockMovement.create({
        data: {
          date: toDbDate(date),
          warehouseId: line.warehouseId,
          itemId: line.itemId,
          quantity: line.quantity,
          type: "purchase",
          purchaseItemId: created.id,
        },
      });
      continue;
    }
    let shipmentId = shipmentFor.get(line.warehouseId) ?? reuse.get(line.warehouseId);
    if (shipmentId && !shipmentFor.has(line.warehouseId)) {
      await tx.shipment.update({ where: { id: shipmentId }, data: { date: toDbDate(date) } });
      shipmentFor.set(line.warehouseId, shipmentId);
    }
    if (!shipmentId) {
      const shipment = await tx.shipment.create({
        data: {
          date: toDbDate(date),
          toWarehouseId: line.warehouseId,
          createdById: userId,
          purchaseId,
          // Barang dibawa langsung dari tempat belanja: tidak disiapkan di Pusat.
          status: "in_transit",
          shippedAt: new Date(),
          shippedById: userId,
        },
      });
      shipmentId = shipment.id;
      shipmentFor.set(line.warehouseId, shipmentId);
    }
    await tx.shipmentItem.create({
      data: {
        shipmentId,
        itemId: line.itemId,
        quantity: line.quantity,
        purchaseItemId: created.id,
      },
    });
  }
}

// Outlet yang barangnya sudah masuk stok: kiriman dari pembelian ini sudah diterima, atau pembelian
// lama (sebelum ada konfirmasi penerimaan) yang langsung menambah stok outlet tanpa kiriman.
// Barang ke outlet seperti ini tidak boleh berubah lagi lewat ubah pembelian.
async function receivedOutlets(tx: Tx, purchaseId: number) {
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
    if (!line.shipmentItem || line.shipmentItem.shipment.status === "received") {
      locked.set(line.warehouseId, line.warehouse.name);
    }
  }
  return locked;
}

function sameLines(
  before: { itemId: number; quantity: Prisma.Decimal }[],
  after: PurchaseItemInput[],
) {
  if (before.length !== after.length) return false;
  const wanted = new Map(after.map((line) => [line.itemId, line.quantity]));
  return before.every((line) => {
    const quantity = wanted.get(line.itemId);
    return quantity !== undefined && line.quantity.equals(quantity);
  });
}

function pairsOf(items: { itemId: number; warehouseId: number }[]): StockPair[] {
  const unique = new Map(items.map((line) => [`${line.warehouseId}:${line.itemId}`, line]));
  return [...unique.values()].map(({ warehouseId, itemId }) => ({ warehouseId, itemId }));
}

function snapshot(input: PurchaseInput) {
  return {
    date: input.date,
    note: input.note,
    receipts: input.receipts.map(({ fileName, amount }) => ({ fileName, amount })),
    items: input.items,
  };
}

async function prepare(tx: Tx, input: PurchaseInput): Promise<PurchaseInput> {
  const items = input.items.map((line) => ({
    ...line,
    store: normalizeStore(line.store),
    expiresOn: line.expiresOn || null,
  }));
  return { ...input, items: await canonicalStores(tx, items) };
}

// Stok Gudang Pusat langsung bertambah saat pembelian disimpan; tidak ada persetujuan. Barang untuk
// outlet menunggu diterima outlet.
export async function createPurchase(tx: Tx, user: UserContext, rawInput: PurchaseInput) {
  assertSuperAdmin(user);
  const input = await prepare(tx, rawInput);
  await validate(tx, input);
  await lockPairs(tx, pairsOf(input.items));
  await assertNoStocktakeOn(tx, pairsOf(input.items), [input.date]);

  const purchase = await tx.purchase.create({
    data: {
      date: toDbDate(input.date),
      createdById: user.userId,
      note: input.note,
      receipts: {
        create: input.receipts.map((receipt) => ({
          fileId: receipt.fileId,
          fileName: receipt.fileName,
          amount: receipt.amount,
        })),
      },
    },
  });
  await createItemsWithMovements(tx, purchase.id, input.date, input.items, user.userId);
  await recalculateFrom(tx, pairsOf(input.items), input.date);
  await writeAudit(tx, {
    tableName: "purchases",
    recordId: purchase.id,
    action: "create",
    newValues: snapshot(input),
    userId: user.userId,
  });
  return purchase;
}

// Mengubah pembelian: barang dan mutasinya dibuat ulang. Barang ke outlet yang sudah diterima tetap
// seperti semula (jumlah tidak boleh berubah); kiriman yang masih diantar dibuat ulang mengikuti
// isian baru.
export async function updatePurchase(
  tx: Tx,
  user: UserContext,
  purchaseId: number,
  rawInput: PurchaseInput,
) {
  assertSuperAdmin(user);
  const input = await prepare(tx, rawInput);
  // Kunci kirimannya dulu, supaya outlet tidak menekan Diterima di tengah perubahan.
  await tx.$queryRaw`SELECT id FROM shipments WHERE purchase_id = ${purchaseId} FOR UPDATE`;
  const before = await tx.purchase.findUnique({
    where: { id: purchaseId },
    include: { items: true, receipts: true },
  });
  if (!before) throw new BusinessError("NOT_FOUND");
  await validate(tx, input, purchaseId);
  const pairs = pairsOf([...before.items, ...input.items]);
  await lockPairs(tx, pairs);
  // Bulan pembelian lama juga harus masih terbuka.
  if (await isMonthClosed(tx, fromDbDate(before.date))) throw new BusinessError("MONTH_CLOSED");
  await assertNoStocktakeOn(tx, pairs, [fromDbDate(before.date), input.date]);

  const locked = await receivedOutlets(tx, purchaseId);
  for (const [warehouseId, name] of locked) {
    const unchanged = sameLines(
      before.items.filter((line) => line.warehouseId === warehouseId),
      input.items.filter((line) => line.warehouseId === warehouseId),
    );
    if (!unchanged) {
      throw new BusinessError(
        "PURCHASE_ITEMS_RECEIVED",
        `Barang ke ${name} sudah diterima outlet, jadi barang dan jumlahnya tidak bisa diubah. Barang yang kurang diputuskan di rincian kirimannya.`,
      );
    }
  }

  const keptIds = new Set(input.receipts.flatMap((receipt) => (receipt.id ? [receipt.id] : [])));
  for (const id of keptIds) {
    if (!before.receipts.some((receipt) => receipt.id === id)) throw new BusinessError("NOT_FOUND");
  }

  await tx.purchase.update({
    where: { id: purchaseId },
    data: { date: toDbDate(input.date), note: input.note },
  });
  await tx.purchaseReceipt.deleteMany({ where: { purchaseId, id: { notIn: [...keptIds] } } });
  for (const receipt of input.receipts) {
    if (receipt.id) {
      await tx.purchaseReceipt.update({
        where: { id: receipt.id },
        data: { amount: receipt.amount },
      });
    } else {
      await tx.purchaseReceipt.create({
        data: {
          purchaseId,
          fileId: receipt.fileId,
          fileName: receipt.fileName,
          amount: receipt.amount,
        },
      });
    }
  }

  // Kiriman yang masih diantar tidak dihapus, supaya nomor surat jalannya tetap: kiriman ke outlet
  // yang masih ada di pembelian dipakai ulang (barangnya dibuat ulang mengikuti isian baru), kiriman
  // ke outlet yang dihapus dari pembelian dibatalkan dengan isi lamanya tetap tercatat. Menghapus
  // barang pembelian lama ikut menghapus mutasi dan barang kiriman yang terhubung (relasi cascade).
  // Barang ke outlet yang sudah diterima tidak disentuh.
  const lockedIds = [...locked.keys()];
  const wantedOutlets = new Set(input.items.map((line) => line.warehouseId));
  const openShipments = await tx.shipment.findMany({
    where: { purchaseId, status: "in_transit" },
    include: { items: true },
  });
  const reuse = new Map<number, number>();
  for (const shipment of openShipments) {
    if (wantedOutlets.has(shipment.toWarehouseId)) {
      reuse.set(shipment.toWarehouseId, shipment.id);
      continue;
    }
    // Lepas dari barang pembelian supaya isi surat jalan tidak ikut terhapus.
    await tx.shipmentItem.updateMany({
      where: { shipmentId: shipment.id },
      data: { purchaseItemId: null },
    });
    await markCancelled(tx, user, shipment, "Barang untuk outlet ini dihapus dari pembelian.");
  }
  // Harga dan tempat beli tetap boleh dibetulkan pada barang yang sudah diterima outlet, karena tidak
  // mengubah stok: barisnya diperbarui di tempat.
  for (const line of input.items.filter((entry) => locked.has(entry.warehouseId))) {
    await tx.purchaseItem.updateMany({
      where: { purchaseId, warehouseId: line.warehouseId, itemId: line.itemId },
      data: {
        lineTotal: line.lineTotal,
        store: line.store,
        expiresOn: line.expiresOn ? toDbDate(line.expiresOn) : null,
      },
    });
  }
  await tx.purchaseItem.deleteMany({ where: { purchaseId, warehouseId: { notIn: lockedIds } } });
  await createItemsWithMovements(
    tx,
    purchaseId,
    input.date,
    input.items.filter((line) => !locked.has(line.warehouseId)),
    user.userId,
    reuse,
  );

  const oldDate = fromDbDate(before.date);
  const fromDate = oldDate < input.date ? oldDate : input.date;
  // Saldo Pusat tidak boleh minus karena pembelian dikurangi atau dipindah tanggalnya (spesifikasi 3.6).
  const central = await tx.warehouse.findFirstOrThrow({
    where: { type: "central" },
    select: { id: true },
  });
  await assertCentralNotNegative(
    tx,
    central.id,
    pairs.filter((pair) => pair.warehouseId === central.id).map((pair) => pair.itemId),
    fromDate,
  );
  await recalculateFrom(tx, pairs, fromDate);
  await writeAudit(tx, {
    tableName: "purchases",
    recordId: purchaseId,
    action: "update",
    oldValues: {
      date: oldDate,
      note: before.note,
      receipts: before.receipts.map(({ fileName, amount }) => ({ fileName, amount })),
      items: before.items.map(({ itemId, warehouseId, quantity, lineTotal, store, expiresOn }) => ({
        itemId,
        warehouseId,
        quantity,
        lineTotal,
        store,
        expiresOn: expiresOn ? fromDbDate(expiresOn) : null,
      })),
    },
    newValues: snapshot(input),
    userId: user.userId,
  });
}
