import { describe, expect, it } from "vitest";

import type { Tx } from "@/server/db";
import { correctDailyCount } from "@/server/services/counts";
import { createPurchase } from "@/server/services/purchases";
import { createShipment } from "@/server/services/shipments";
import { getStockLevels } from "@/server/services/stock";
import { submitStocktake } from "@/server/services/stocktakes";
import {
  addPurchaseMovement,
  contextFor,
  inRollback,
  SUPER_EMAIL,
  TOSTII_ADMIN_EMAIL,
} from "../support/db";

// Opname Gudang Pusat (keputusan 3 Desember 2026): sisa fisik di akhir hari, selisih menjadi
// penyesuaian, catatan wajib bila ada selisih, satu per tanggal.

async function setup(tx: Tx) {
  const user = await contextFor(tx, SUPER_EMAIL);
  const [pusat, tostii, category] = await Promise.all([
    tx.warehouse.findUniqueOrThrow({ where: { name: "Pusat" } }),
    tx.warehouse.findUniqueOrThrow({ where: { name: "Tostii" } }),
    tx.category.findUniqueOrThrow({ where: { name: "Bahan Kering" } }),
  ]);
  const [gula, kopi] = await Promise.all([
    tx.item.create({
      data: { code: "UJI-OPN-GULA", name: "Gula opname", categoryId: category.id, unit: "kg" },
    }),
    tx.item.create({
      data: { code: "UJI-OPN-KOPI", name: "Kopi opname", categoryId: category.id, unit: "kg" },
    }),
  ]);
  await tx.warehouseItem.createMany({
    data: [gula, kopi].flatMap((item) =>
      [pusat, tostii].map((warehouse) => ({ itemId: item.id, warehouseId: warehouse.id })),
    ),
  });
  // Stok awal Pusat sudah tercatat sebelum semua tanggal uji (tanpa barang, cukup sesinya).
  await tx.countSession.create({
    data: {
      date: new Date("2026-10-01T00:00:00.000Z"),
      warehouseId: pusat.id,
      type: "opening",
      status: "completed",
      completedById: user.userId,
      completedAt: new Date(),
    },
  });
  for (const [itemId, quantity] of [
    [gula.id, "40"],
    [kopi.id, "10"],
  ] as const) {
    await addPurchaseMovement(tx, {
      userId: user.userId,
      itemId,
      warehouseId: pusat.id,
      quantity,
      date: "2026-10-05",
    });
  }
  return { user, pusat, tostii, gula, kopi };
}

const level = async (tx: Tx, warehouseId: number, itemId: number, date: string) =>
  (await getStockLevels(tx, warehouseId, date)).get(itemId);

describe("opname Gudang Pusat", () => {
  it("sisa kurang dan lebih menjadi penyesuaian, stok sama dengan sisa fisik", async () => {
    await inRollback(async (tx) => {
      const { user, pusat, gula, kopi } = await setup(tx);
      const { differences } = await submitStocktake(tx, user, {
        date: "2026-10-10",
        note: "Opname awal bulan",
        entries: [
          { itemId: gula.id, physicalQuantity: "37" },
          { itemId: kopi.id, physicalQuantity: "12" },
        ],
      });
      expect(differences).toBe(2);
      expect(await level(tx, pusat.id, gula.id, "2026-10-10")).toBe("37");
      expect(await level(tx, pusat.id, kopi.id, "2026-10-10")).toBe("12");
      const movements = await tx.stockMovement.findMany({
        where: { warehouseId: pusat.id, stockCount: { type: "stocktake" } },
        orderBy: { itemId: "asc" },
        select: { itemId: true, type: true, quantity: true },
      });
      expect(movements.map((row) => [row.type, row.quantity.toString()])).toEqual([
        ["adjustment", "-3"],
        ["adjustment", "2"],
      ]);
    });
  });

  it("catatan wajib bila ada selisih, dan hanya satu opname per tanggal", async () => {
    await inRollback(async (tx) => {
      const { user, gula, kopi } = await setup(tx);
      await expect(
        submitStocktake(tx, user, {
          date: "2026-10-10",
          note: null,
          entries: [{ itemId: gula.id, physicalQuantity: "39" }],
        }),
      ).rejects.toMatchObject({ code: "STOCKTAKE_NOTE_REQUIRED" });
      // Semua sesuai catatan: boleh tanpa catatan, dan tidak ada mutasi penyesuaian.
      const { differences } = await submitStocktake(tx, user, {
        date: "2026-10-10",
        note: null,
        entries: [{ itemId: kopi.id, physicalQuantity: "10" }],
      });
      expect(differences).toBe(0);
      expect(await tx.stockMovement.count({ where: { stockCount: { itemId: kopi.id } } })).toBe(0);
      await expect(
        submitStocktake(tx, user, {
          date: "2026-10-10",
          note: "lagi",
          entries: [{ itemId: gula.id, physicalQuantity: "40" }],
        }),
      ).rejects.toMatchObject({ code: "STOCKTAKE_EXISTS" });
    });
  });

  it("barang masuk atau keluar Pusat bertanggal opname ditolak, tanggal sesudahnya boleh", async () => {
    await inRollback(async (tx) => {
      const { user, pusat, tostii, gula } = await setup(tx);
      await submitStocktake(tx, user, {
        date: "2026-10-10",
        note: "Opname",
        entries: [{ itemId: gula.id, physicalQuantity: "38" }],
      });
      const shipment = (date: string) =>
        createShipment(tx, user, {
          date,
          toWarehouseId: tostii.id,
          note: null,
          items: [{ itemId: gula.id, quantity: "5" }],
        });
      await expect(shipment("2026-10-10")).rejects.toMatchObject({
        code: "STOCKTAKE_DAY_LOCKED",
      });
      await expect(
        createPurchase(tx, user, {
          date: "2026-10-10",
          note: null,
          receipts: [{ fileId: "2026-10/opname.jpg", fileName: "nota.jpg", amount: "10000" }],
          items: [
            {
              itemId: gula.id,
              warehouseId: pusat.id,
              quantity: "1",
              lineTotal: "100",
              store: null,
            },
          ],
        }),
      ).rejects.toMatchObject({ code: "STOCKTAKE_DAY_LOCKED" });
      await shipment("2026-10-11");
      expect(await level(tx, pusat.id, gula.id, "2026-10-11")).toBe("33");
    });
  });

  it("barang bertanggal sebelum opname sudah termasuk dalam hasil opname", async () => {
    await inRollback(async (tx) => {
      const { user, pusat, gula } = await setup(tx);
      await submitStocktake(tx, user, {
        date: "2026-10-10",
        note: "Opname",
        entries: [{ itemId: gula.id, physicalQuantity: "37" }],
      });
      // Pembelian 8 Oktober yang baru dicatat: barangnya sudah ikut dihitung saat opname.
      await createPurchase(tx, user, {
        date: "2026-10-08",
        note: null,
        receipts: [{ fileId: "2026-10/telat.jpg", fileName: "nota.jpg", amount: "10000" }],
        items: [
          { itemId: gula.id, warehouseId: pusat.id, quantity: "5", lineTotal: "500", store: null },
        ],
      });
      expect(await level(tx, pusat.id, gula.id, "2026-10-08")).toBe("45");
      expect(await level(tx, pusat.id, gula.id, "2026-10-10")).toBe("37");
    });
  });

  it("opname bertanggal mundur yang membuat stok minus sesudahnya ditolak", async () => {
    await inRollback(async (tx) => {
      const { user, tostii, gula } = await setup(tx);
      await createShipment(tx, user, {
        date: "2026-10-12",
        toWarehouseId: tostii.id,
        note: null,
        items: [{ itemId: gula.id, quantity: "30" }],
      });
      await expect(
        submitStocktake(tx, user, {
          date: "2026-10-10",
          note: "Opname",
          entries: [{ itemId: gula.id, physicalQuantity: "20" }],
        }),
      ).rejects.toMatchObject({ code: "STOCKTAKE_NEGATIVE" });
    });
  });

  it("koreksi opname dengan alasan menghitung ulang stok Pusat", async () => {
    await inRollback(async (tx) => {
      const { user, pusat, gula } = await setup(tx);
      const correct = (date: string) =>
        correctDailyCount(tx, user, {
          warehouseId: pusat.id,
          date,
          entries: [{ itemId: gula.id, physicalQuantity: "35" }],
          reason: "Salah hitung",
        });
      await expect(correct("2026-10-10")).rejects.toMatchObject({ code: "STOCKTAKE_NOT_FOUND" });
      await submitStocktake(tx, user, {
        date: "2026-10-10",
        note: "Opname",
        entries: [{ itemId: gula.id, physicalQuantity: "37" }],
      });
      expect(await correct("2026-10-10")).toBe(true);
      expect(await level(tx, pusat.id, gula.id, "2026-10-10")).toBe("35");
      const log = await tx.auditLog.findFirstOrThrow({
        where: { tableName: "stock_counts", recordId: `${pusat.id}:2026-10-10` },
      });
      expect(log.newValues).toMatchObject({ type: "stocktake" });
    });
  });

  it("hanya Super Admin yang boleh opname", async () => {
    await inRollback(async (tx) => {
      const { gula } = await setup(tx);
      const admin = await contextFor(tx, TOSTII_ADMIN_EMAIL);
      await expect(
        submitStocktake(tx, admin, {
          date: "2026-10-10",
          note: null,
          entries: [{ itemId: gula.id, physicalQuantity: "40" }],
        }),
      ).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    });
  });
});
