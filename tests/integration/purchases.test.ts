import { describe, expect, it } from "vitest";

import type { Tx } from "@/server/db";
import { createPurchase, updatePurchase, type PurchaseInput } from "@/server/services/purchases";
import { getStockLevels } from "@/server/services/stock";
import {
  contextFor,
  inRollback,
  SUPER_EMAIL,
  TOSTII_ADMIN_EMAIL,
  receiveSent,
} from "../support/db";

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
      const { gula, uht, pusat, tostii } = await ids(tx);
      const purchase = await createPurchase(tx, user, {
        date: "2026-10-10",
        note: null,
        receipts: [receipt("1250000")],
        items: [
          {
            itemId: gula.id,
            warehouseId: pusat.id,
            quantity: "50",
            lineTotal: "5000",
            store: null,
          },
          {
            itemId: uht.id,
            expiresOn: "2027-01-31",
            warehouseId: tostii.id,
            quantity: "12",
            lineTotal: "1200",
            store: null,
          },
        ],
      });
      expect((await getStockLevels(tx, pusat.id, "2026-10-10")).get(gula.id)).toBe("50");
      // Barang untuk Tostii menjadi kiriman yang menunggu diterima outlet.
      const before = (await getStockLevels(tx, tostii.id, "2026-10-10")).get(uht.id) ?? "0";
      const shipment = await tx.shipment.findFirstOrThrow({ where: { purchaseId: purchase.id } });
      await receiveSent(tx, await contextFor(tx, TOSTII_ADMIN_EMAIL), shipment.id, {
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
      const { gula, pusat } = await ids(tx);
      const purchase = await createPurchase(tx, user, {
        date: "2026-10-10",
        note: "Pasar induk",
        receipts: [receipt("900000")],
        items: [
          {
            itemId: gula.id,
            warehouseId: pusat.id,
            quantity: "50",
            lineTotal: "5000",
            store: null,
          },
        ],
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
      const { gula, pusat } = await ids(tx);
      const base: PurchaseInput = {
        date: "2026-10-10",
        note: null,
        receipts: [receipt("100000")],
        items: [
          { itemId: gula.id, warehouseId: pusat.id, quantity: "5", lineTotal: "500", store: null },
        ],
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
      const { gula, tostii } = await ids(tx);
      await tx.warehouseItem.delete({
        where: { itemId_warehouseId: { itemId: gula.id, warehouseId: tostii.id } },
      });
      await expect(
        createPurchase(tx, user, {
          date: "2026-10-10",
          note: null,
          receipts: [receipt("100000")],
          items: [
            {
              itemId: gula.id,
              warehouseId: tostii.id,
              quantity: "5",
              lineTotal: "500",
              store: null,
            },
          ],
        }),
      ).rejects.toMatchObject({
        code: "ITEM_NOT_REGISTERED",
        message: expect.stringContaining("Tostii"),
      });
    });
  });

  it("admin outlet tidak boleh mencatat pembelian", async () => {
    await inRollback(async (tx) => {
      const admin = await contextFor(tx, TOSTII_ADMIN_EMAIL);
      const { gula, pusat } = await ids(tx);
      const input: PurchaseInput = {
        date: "2026-10-10",
        note: null,
        receipts: [receipt("100000")],
        items: [
          { itemId: gula.id, warehouseId: pusat.id, quantity: "5", lineTotal: "500", store: null },
        ],
      };
      await expect(createPurchase(tx, admin, input)).rejects.toMatchObject({
        code: "UNAUTHORIZED",
      });
    });
  });

  it("mengubah pembelian membuat ulang mutasinya", async () => {
    await inRollback(async (tx) => {
      const user = await contextFor(tx, SUPER_EMAIL);
      const { gula, uht, pusat } = await ids(tx);
      const purchase = await createPurchase(tx, user, {
        date: "2026-10-10",
        note: null,
        receipts: [receipt("900000")],
        items: [
          {
            itemId: gula.id,
            warehouseId: pusat.id,
            quantity: "50",
            lineTotal: "5000",
            store: null,
          },
        ],
      });
      const [kept] = await tx.purchaseReceipt.findMany({ where: { purchaseId: purchase.id } });
      await updatePurchase(tx, user, purchase.id, {
        date: "2026-10-11",
        note: "Koreksi jumlah",
        receipts: [{ ...receipt("950000"), id: kept.id }],
        items: [
          {
            itemId: gula.id,
            warehouseId: pusat.id,
            quantity: "45",
            lineTotal: "4500",
            store: null,
          },
          {
            itemId: uht.id,
            expiresOn: "2027-01-31",
            warehouseId: pusat.id,
            quantity: "6",
            lineTotal: "600",
            store: null,
          },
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
      expect(after.receipts.map((r) => r.amount.toString())).toEqual(["950000"]);
    });
  });

  // Barang yang dinonaktifkan setelah dibeli (misalnya matcha yang digabung) tidak boleh membuat
  // pembeliannya terkunci: nota dan harganya tetap bisa dibetulkan, tetapi barang nonaktif tidak bisa
  // ditambahkan sebagai baris baru.
  it("barang yang sudah nonaktif di pembelian lama tetap bisa disimpan saat diubah, tetapi tidak sebagai baris baru", async () => {
    await inRollback(async (tx) => {
      const user = await contextFor(tx, SUPER_EMAIL);
      const { gula, pusat, tostii } = await ids(tx);
      const gulaLine = {
        itemId: gula.id,
        warehouseId: pusat.id,
        quantity: "50",
        lineTotal: "5000",
        store: null,
      };
      const purchase = await createPurchase(tx, user, {
        date: "2026-10-10",
        note: null,
        receipts: [receipt("5000")],
        items: [gulaLine],
      });
      const [kept] = await tx.purchaseReceipt.findMany({ where: { purchaseId: purchase.id } });
      await tx.item.update({ where: { id: gula.id }, data: { status: "inactive" } });

      await updatePurchase(tx, user, purchase.id, {
        date: "2026-10-10",
        note: "Nominal nota dibetulkan",
        receipts: [{ ...receipt("5200"), id: kept.id }],
        items: [{ ...gulaLine, lineTotal: "5200" }],
      });
      expect((await tx.purchase.findUniqueOrThrow({ where: { id: purchase.id } })).note).toBe(
        "Nominal nota dibetulkan",
      );

      // Barang nonaktif ke gudang lain adalah baris baru, jadi tetap ditolak.
      await tx.warehouseItem.upsert({
        where: { itemId_warehouseId: { itemId: gula.id, warehouseId: tostii.id } },
        update: {},
        create: { itemId: gula.id, warehouseId: tostii.id, minStock: 0 },
      });
      await expect(
        updatePurchase(tx, user, purchase.id, {
          date: "2026-10-10",
          note: null,
          receipts: [{ ...receipt("5200"), id: kept.id }],
          items: [
            { ...gulaLine, lineTotal: "5200" },
            { ...gulaLine, warehouseId: tostii.id, quantity: "5", lineTotal: "500" },
          ],
        }),
      ).rejects.toMatchObject({ code: "ITEM_INACTIVE" });
      // Pembelian baru juga tidak boleh memakai barang nonaktif.
      await expect(
        createPurchase(tx, user, {
          date: "2026-10-10",
          note: null,
          receipts: [receipt("5000")],
          items: [gulaLine],
        }),
      ).rejects.toMatchObject({ code: "ITEM_INACTIVE" });
    });
  });

  // Surat jalan tidak pernah dihapus (keputusan 3 Desember 2026): mengubah pembelian memakai ulang
  // kiriman yang masih diantar, dan outlet yang dihapus dari pembelian kirimannya dibatalkan.
  it("mengubah pembelian tidak menghapus surat jalan kirimannya", async () => {
    await inRollback(async (tx) => {
      const user = await contextFor(tx, SUPER_EMAIL);
      const { gula, uht, pusat, tostii } = await ids(tx);
      const purchase = await createPurchase(tx, user, {
        date: "2026-10-10",
        note: null,
        receipts: [receipt("300000")],
        items: [
          {
            itemId: uht.id,
            expiresOn: "2027-01-31",
            warehouseId: tostii.id,
            quantity: "12",
            lineTotal: "1200",
            store: null,
          },
        ],
      });
      const first = await tx.shipment.findFirstOrThrow({ where: { purchaseId: purchase.id } });

      // Jumlah dan tanggal berubah: kiriman yang sama (nomor tetap) dengan isi baru.
      await updatePurchase(tx, user, purchase.id, {
        date: "2026-10-11",
        note: null,
        receipts: [receipt("350000")],
        items: [
          {
            itemId: uht.id,
            expiresOn: "2027-01-31",
            warehouseId: tostii.id,
            quantity: "14",
            lineTotal: "1400",
            store: null,
          },
        ],
      });
      const reused = await tx.shipment.findUniqueOrThrow({
        where: { id: first.id },
        include: { items: true },
      });
      expect(reused.status).toBe("in_transit");
      expect(reused.date.toISOString().slice(0, 10)).toBe("2026-10-11");
      expect(reused.items.map((line) => line.quantity.toString())).toEqual(["14"]);

      // Barang ke Tostii dihapus dari pembelian: kirimannya dibatalkan, isinya tetap tercatat.
      await updatePurchase(tx, user, purchase.id, {
        date: "2026-10-11",
        note: null,
        receipts: [receipt("350000")],
        items: [
          { itemId: gula.id, warehouseId: pusat.id, quantity: "5", lineTotal: "500", store: null },
        ],
      });
      const cancelled = await tx.shipment.findUniqueOrThrow({
        where: { id: first.id },
        include: { items: true },
      });
      expect(cancelled.status).toBe("cancelled");
      expect(cancelled.cancelReason).toMatch(/dihapus dari pembelian/);
      expect(cancelled.items.map((line) => line.quantity.toString())).toEqual(["14"]);

      // Tostii ditambahkan lagi: kiriman baru, kiriman yang dibatalkan tidak dihidupkan lagi.
      await updatePurchase(tx, user, purchase.id, {
        date: "2026-10-11",
        note: null,
        receipts: [receipt("350000")],
        items: [
          { itemId: gula.id, warehouseId: pusat.id, quantity: "5", lineTotal: "500", store: null },
          {
            itemId: uht.id,
            expiresOn: "2027-01-31",
            warehouseId: tostii.id,
            quantity: "3",
            lineTotal: "300",
            store: null,
          },
        ],
      });
      const shipments = await tx.shipment.findMany({
        where: { purchaseId: purchase.id },
        orderBy: { id: "asc" },
      });
      expect(shipments.map((row) => row.status)).toEqual(["cancelled", "in_transit"]);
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
        note: null,
        receipts: [receipt("900000")],
        items: [
          {
            itemId: gula.id,
            warehouseId: pusat.id,
            quantity: "50",
            lineTotal: "5000",
            store: null,
          },
        ],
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
