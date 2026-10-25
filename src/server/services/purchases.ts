import "server-only";

import type { UserContext } from "@/server/auth/current-user";
import { writeAudit } from "@/server/audit";
import type { Tx } from "@/server/db";
import { BusinessError } from "@/server/errors";
import { assertSuperAdmin } from "@/server/permissions";
import { isMonthClosed } from "@/server/services/periods";
import { assertQuantity } from "@/server/services/quantity-rules";
import { recalculateFrom, type StockPair } from "@/server/services/recalc";
import {
  assertCentralNotNegative,
  lockPairs,
  assertNotBeforeOpening,
} from "@/server/services/stock-guard";
import { fromDbDate, todayKey, toDbDate, type DateKey } from "@/server/time";

export type ReceiptInput = {
  // Nota yang sudah tersimpan (saat mengubah pembelian); kosong untuk nota baru.
  id?: number;
  fileId: string;
  fileName: string;
  amount: string;
};

export type PurchaseItemInput = { itemId: number; warehouseId: number; quantity: string };

export type PurchaseInput = {
  date: DateKey;
  paidById: number;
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

  const payer = await tx.user.findUnique({
    where: { id: input.paidById },
    select: { role: true, isActive: true },
  });
  if (!payer || payer.role !== "super_admin" || !payer.isActive)
    throw new BusinessError("INVALID_PAYER");

  const seen = new Set<string>();
  for (const line of input.items) {
    const registration = await tx.warehouseItem.findUnique({
      where: { itemId_warehouseId: { itemId: line.itemId, warehouseId: line.warehouseId } },
      select: {
        item: { select: { name: true, status: true, unit: true } },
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

// Setiap barang pembelian menghasilkan satu mutasi "purchase" bertanda plus di gudang tujuannya.
async function createItemsWithMovements(
  tx: Tx,
  purchaseId: number,
  date: DateKey,
  items: PurchaseItemInput[],
) {
  for (const line of items) {
    const created = await tx.purchaseItem.create({
      data: {
        purchaseId,
        itemId: line.itemId,
        warehouseId: line.warehouseId,
        quantity: line.quantity,
      },
    });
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
  }
}

function pairsOf(items: { itemId: number; warehouseId: number }[]): StockPair[] {
  const unique = new Map(items.map((line) => [`${line.warehouseId}:${line.itemId}`, line]));
  return [...unique.values()].map(({ warehouseId, itemId }) => ({ warehouseId, itemId }));
}

function snapshot(input: PurchaseInput) {
  return {
    date: input.date,
    paidById: input.paidById,
    note: input.note,
    receipts: input.receipts.map(({ fileName, amount }) => ({ fileName, amount })),
    items: input.items,
  };
}

// Stok langsung bertambah saat pembelian disimpan; tidak ada persetujuan (briefing: Pembelian dan reimburse).
export async function createPurchase(tx: Tx, user: UserContext, input: PurchaseInput) {
  assertSuperAdmin(user);
  await validate(tx, input);
  await lockPairs(tx, pairsOf(input.items));

  const purchase = await tx.purchase.create({
    data: {
      date: toDbDate(input.date),
      paidById: input.paidById,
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
  await createItemsWithMovements(tx, purchase.id, input.date, input.items);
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

// Mengubah pembelian: barang dan mutasinya dibuat ulang. Ditolak bila sudah direimburse.
export async function updatePurchase(
  tx: Tx,
  user: UserContext,
  purchaseId: number,
  input: PurchaseInput,
) {
  assertSuperAdmin(user);
  const before = await tx.purchase.findUnique({
    where: { id: purchaseId },
    include: { items: true, receipts: true },
  });
  if (!before) throw new BusinessError("NOT_FOUND");
  if (before.reimbursementId !== null) throw new BusinessError("PURCHASE_LOCKED");
  await validate(tx, input, purchaseId);
  const pairs = pairsOf([...before.items, ...input.items]);
  await lockPairs(tx, pairs);
  // Bulan pembelian lama juga harus masih terbuka.
  if (await isMonthClosed(tx, fromDbDate(before.date))) throw new BusinessError("MONTH_CLOSED");

  const keptIds = new Set(input.receipts.flatMap((receipt) => (receipt.id ? [receipt.id] : [])));
  for (const id of keptIds) {
    if (!before.receipts.some((receipt) => receipt.id === id)) throw new BusinessError("NOT_FOUND");
  }

  await tx.purchase.update({
    where: { id: purchaseId },
    data: { date: toDbDate(input.date), paidById: input.paidById, note: input.note },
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

  // Menghapus barang lama ikut menghapus mutasinya (relasi cascade).
  await tx.purchaseItem.deleteMany({ where: { purchaseId } });
  await createItemsWithMovements(tx, purchaseId, input.date, input.items);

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
      paidById: before.paidById,
      note: before.note,
      receipts: before.receipts.map(({ fileName, amount }) => ({ fileName, amount })),
      items: before.items.map(({ itemId, warehouseId, quantity }) => ({
        itemId,
        warehouseId,
        quantity,
      })),
    },
    newValues: snapshot(input),
    userId: user.userId,
  });
}
