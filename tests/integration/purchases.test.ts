import { describe, expect, it } from "vitest";

import type { Tx } from "@/server/db";
import { createPurchase, updatePurchase, type PurchaseInput } from "@/server/services/purchases";
import { receiveShipment } from "@/server/services/shipments";
import { getStockLevels } from "@/server/services/stock";
import { contextFor, inRollback, SUPER_EMAIL, TOSTII_ADMIN_EMAIL } from "../support/db";

async function ids(tx: Tx) {
  const [gula, uht, pusat, tostii, fasya, ninuk] = await Promise.all([
    tx.item.findUniqueOrThrow({ where: { code: "BHN-002" } }),
    tx.item.findUniqueOrThrow({ where: { code: "BHN-001" } }),
    tx.warehouse.findUniqueOrThrow({ where: { name: "Pusat" } }),
    tx.warehouse.findUniqueOrThrow({ where: { name: "Tostii" } }),
    tx.user.findUniqueOrThrow({ where: { email: "fasya@example.com" } }),
    tx.user.findUniqueOrThrow({ where: { email: "ninuk@example.com" } }),
  ]);
  return { gula, uht, pusat, tostii, fasya, ninuk };
}

const receipt = (amount: string) => ({
  fileId: "2026-10/contoh.jpg",
  fileName: "nota.jpg",
  amount,
});

describe("pembelian", () => {
  // Kasus uji wajib 8: satu nota memuat barang untuk Pusat dan Tostii.
  it("kasus uji 8: satu nota untuk dua gudang menaikkan stok kedua gudang", async () => {
    await inRollback(async (tx) => {
      const user = await contextFor(tx, SUPER_EMAIL);
      const { gula, uht, pusat, tostii, fasya } = await ids(tx);
      const purchase = await createPurchase(tx, user, {
        date: "2026-10-10",
        paidById: fasya.id,
        note: null,
        receipts: [receipt("1250000")],
        items: [
          { itemId: gula.id, warehouseId: pusat.id, quantity: "50" },
          { itemId: uht.id, warehouseId: tostii.id, quantity: "12" },
        ],
      });
      expect((await getStockLevels(tx, pusat.id, "2026-10-10")).get(gula.id)).toBe("50");
      // Barang untuk Tostii menjadi kiriman yang menunggu diterima outlet.
      const before = (await getStockLevels(tx, tostii.id, "2026-10-10")).get(uht.id) ?? "0";
      const shipment = await tx.shipment.findFirstOrThrow({ where: { purchaseId: purchase.id } });
      await receiveShipment(tx, await contextFor(tx, TOSTII_ADMIN_EMAIL), shipment.id, {
        items: [{ itemId: uht.id, receivedQuantity: "12" }],
        note: null,
      });
      expect(
        Number((await getStockLevels(tx, tostii.id, "2026-10-10")).get(uht.id)) - Number(before),
      ).toBe(12);
      // Sebelum tanggal pembelian, stok belum bertambah.
      expect((await getStockLevels(tx, pusat.id, "2026-10-09")).get(gula.id)).toBeUndefined();
    });
  });

  it("satu mutasi per barang, bertanda plus, terhubung ke barang pembeliannya", async () => {
    await inRollback(async (tx) => {
      const user = await contextFor(tx, SUPER_EMAIL);
      const { gula, pusat, fasya } = await ids(tx);
      const purchase = await createPurchase(tx, user, {
        date: "2026-10-10",
        paidById: fasya.id,
        note: "Pasar induk",
        receipts: [receipt("900000")],
        items: [{ itemId: gula.id, warehouseId: pusat.id, quantity: "50" }],
      });
      const movements = await tx.stockMovement.findMany({
        where: { purchaseItem: { purchaseId: purchase.id } },
      });
      expect(movements).toHaveLength(1);
      expect(movements[0]).toMatchObject({ type: "purchase", warehouseId: pusat.id });
      expect(movements[0].quantity.toString()).toBe("50");
      expect(
        await tx.auditLog.count({
          where: { tableName: "purchases", recordId: String(purchase.id) },
        }),
      ).toBe(1);
    });
  });

  it("menolak pembelian tanpa nota, tanpa barang, atau bertanggal masa depan", async () => {
    await inRollback(async (tx) => {
      const user = await contextFor(tx, SUPER_EMAIL);
      const { gula, pusat, fasya } = await ids(tx);
      const base: PurchaseInput = {
        date: "2026-10-10",
        paidById: fasya.id,
        note: null,
        receipts: [receipt("100000")],
        items: [{ itemId: gula.id, warehouseId: pusat.id, quantity: "5" }],
      };
      await expect(createPurchase(tx, user, { ...base, receipts: [] })).rejects.toMatchObject({
        code: "RECEIPT_REQUIRED",
      });
      await expect(createPurchase(tx, user, { ...base, items: [] })).rejects.toMatchObject({
        code: "ITEMS_REQUIRED",
      });
      await expect(createPurchase(tx, user, { ...base, date: "2099-01-01" })).rejects.toMatchObject(
        {
          code: "FUTURE_DATE",
        },
      );
    });
  });

  it("menolak barang yang belum terdaftar di gudang tujuan", async () => {
    await inRollback(async (tx) => {
      const user = await contextFor(tx, SUPER_EMAIL);
      const { gula, tostii, fasya } = await ids(tx);
      await tx.warehouseItem.delete({
        where: { itemId_warehouseId: { itemId: gula.id, warehouseId: tostii.id } },
      });
      await expect(
        createPurchase(tx, user, {
          date: "2026-10-10",
          paidById: fasya.id,
          note: null,
          receipts: [receipt("100000")],
          items: [{ itemId: gula.id, warehouseId: tostii.id, quantity: "5" }],
        }),
      ).rejects.toMatchObject({
        code: "ITEM_NOT_REGISTERED",
        message: expect.stringContaining("Tostii"),
      });
    });
  });

  it("penalang harus Super Admin, dan admin outlet tidak boleh mencatat pembelian", async () => {
    await inRollback(async (tx) => {
      const user = await contextFor(tx, SUPER_EMAIL);
      const admin = await contextFor(tx, TOSTII_ADMIN_EMAIL);
      const { gula, pusat, fasya } = await ids(tx);
      const input: PurchaseInput = {
        date: "2026-10-10",
        paidById: admin.userId,
        note: null,
        receipts: [receipt("100000")],
        items: [{ itemId: gula.id, warehouseId: pusat.id, quantity: "5" }],
      };
      await expect(createPurchase(tx, user, input)).rejects.toMatchObject({
        code: "INVALID_PAYER",
      });
      await expect(
        createPurchase(tx, admin, { ...input, paidById: fasya.id }),
      ).rejects.toMatchObject({
        code: "UNAUTHORIZED",
      });
    });
  });

  it("mengubah pembelian membuat ulang mutasinya", async () => {
    await inRollback(async (tx) => {
      const user = await contextFor(tx, SUPER_EMAIL);
      const { gula, uht, pusat, fasya, ninuk } = await ids(tx);
      const purchase = await createPurchase(tx, user, {
        date: "2026-10-10",
        paidById: fasya.id,
        note: null,
        receipts: [receipt("900000")],
        items: [{ itemId: gula.id, warehouseId: pusat.id, quantity: "50" }],
      });
      const [kept] = await tx.purchaseReceipt.findMany({ where: { purchaseId: purchase.id } });
      await updatePurchase(tx, user, purchase.id, {
        date: "2026-10-11",
        paidById: ninuk.id,
        note: "Koreksi jumlah",
        receipts: [{ ...receipt("950000"), id: kept.id }],
        items: [
          { itemId: gula.id, warehouseId: pusat.id, quantity: "45" },
          { itemId: uht.id, warehouseId: pusat.id, quantity: "6" },
        ],
      });
      const levels = await getStockLevels(tx, pusat.id, "2026-10-11");
      expect(levels.get(gula.id)).toBe("45");
      expect(levels.get(uht.id)).toBe("6");
      expect((await getStockLevels(tx, pusat.id, "2026-10-10")).get(gula.id)).toBeUndefined();
      const after = await tx.purchase.findUniqueOrThrow({
        where: { id: purchase.id },
        include: { receipts: true },
      });
      expect(after.paidById).toBe(ninuk.id);
      expect(after.receipts.map((r) => r.amount.toString())).toEqual(["950000"]);
    });
  });

  // Kasus uji wajib 14: pembelian yang sudah direimburse ditolak saat diubah.
  it("kasus uji 14: pembelian yang sudah direimburse terkunci", async () => {
    await inRollback(async (tx) => {
      const user = await contextFor(tx, SUPER_EMAIL);
      const { gula, pusat, fasya } = await ids(tx);
      const input: PurchaseInput = {
        date: "2026-10-10",
        paidById: fasya.id,
        note: null,
        receipts: [receipt("900000")],
        items: [{ itemId: gula.id, warehouseId: pusat.id, quantity: "50" }],
      };
      const purchase = await createPurchase(tx, user, input);
      const reimbursement = await tx.reimbursement.create({
        data: {
          payeeId: fasya.id,
          month: new Date("2026-10-01T00:00:00.000Z"),
          paidOn: new Date("2026-10-31T00:00:00.000Z"),
          total: "900000",
        },
      });
      await tx.purchase.update({
        where: { id: purchase.id },
        data: { reimbursementId: reimbursement.id },
      });
      await expect(updatePurchase(tx, user, purchase.id, input)).rejects.toMatchObject({
        code: "PURCHASE_LOCKED",
      });
    });
  });

  it("pembelian pada tanggal yang sama dengan stok awal menambah stok tanpa penyesuaian negatif", async () => {
    await inRollback(async (tx) => {
      const user = await contextFor(tx, SUPER_EMAIL);
      const { gula, pusat, fasya } = await ids(tx);
      // Stok awal gula = 7 pada 2026-10-10
      await tx.countSession.create({
        data: {
          date: new Date("2026-10-10T00:00:00.000Z"),
          warehouseId: pusat.id,
          type: "opening",
          status: "completed",
          completedById: fasya.id,
          completedAt: new Date("2026-10-10T08:00:00.000Z"),
        },
      });
      const stockCount = await tx.stockCount.create({
        data: {
          date: new Date("2026-10-10T00:00:00.000Z"),
          warehouseId: pusat.id,
          itemId: gula.id,
          type: "opening",
          physicalQuantity: "7",
          createdById: fasya.id,
        },
      });
      await tx.stockMovement.create({
        data: {
          date: new Date("2026-10-10T00:00:00.000Z"),
          warehouseId: pusat.id,
          itemId: gula.id,
          type: "opening_stock",
          quantity: "7",
          stockCountId: stockCount.id,
        },
      });

      // Catat pembelian 50 gula pada tanggal yang sama
      await createPurchase(tx, user, {
        date: "2026-10-10",
        paidById: fasya.id,
        note: null,
        receipts: [receipt("900000")],
        items: [{ itemId: gula.id, warehouseId: pusat.id, quantity: "50" }],
      });

      // Stok menjadi 7 + 50 = 57
      expect((await getStockLevels(tx, pusat.id, "2026-10-10")).get(gula.id)).toBe("57");
      const adjustments = await tx.stockMovement.findMany({
        where: { warehouseId: pusat.id, itemId: gula.id, type: "adjustment" },
      });
      expect(adjustments).toHaveLength(0);
    });
  });
});
