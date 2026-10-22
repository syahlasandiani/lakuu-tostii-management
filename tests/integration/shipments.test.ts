import { describe, expect, it } from "vitest";

import { db, type Tx } from "@/server/db";
import { cancelShipment, createShipment, updateShipment } from "@/server/services/shipments";
import { getStockLevels } from "@/server/services/stock";
import { todayKey, toDbDate } from "@/server/time";
import {
  addPurchaseMovement,
  contextFor,
  inRollback,
  SUPER_EMAIL,
  TOSTII_ADMIN_EMAIL,
} from "../support/db";

// Barang khusus tes ini, supaya tidak terpengaruh pembelian dari tes lain di database uji.
async function setup(tx: Tx) {
  const user = await contextFor(tx, SUPER_EMAIL);
  const [pusat, tostii, lakuu, category] = await Promise.all([
    tx.warehouse.findUniqueOrThrow({ where: { name: "Pusat" } }),
    tx.warehouse.findUniqueOrThrow({ where: { name: "Tostii Soedarto" } }),
    tx.warehouse.findUniqueOrThrow({ where: { name: "Lakuu FIB" } }),
    tx.category.findUniqueOrThrow({ where: { name: "Bahan" } }),
  ]);
  const gula = await tx.item.create({
    data: { code: "UJI-GULA", name: "Gula uji", categoryId: category.id, unit: "kg" },
  });
  await tx.warehouseItem.createMany({
    data: [pusat, tostii, lakuu].map((warehouse) => ({
      itemId: gula.id,
      warehouseId: warehouse.id,
    })),
  });
  return { user, pusat, tostii, lakuu, gula };
}

describe("pengiriman Pusat ke outlet", () => {
  // Kasus uji wajib 1.
  it("kasus uji 1: kirim 10 kg dari stok Pusat 40 kg", async () => {
    await inRollback(async (tx) => {
      const { user, pusat, tostii, gula } = await setup(tx);
      await addPurchaseMovement(tx, {
        userId: user.userId,
        itemId: gula.id,
        warehouseId: pusat.id,
        quantity: "40",
        date: "2026-10-10",
      });

      const shipment = await createShipment(tx, user, {
        date: "2026-10-12",
        toWarehouseId: tostii.id,
        note: null,
        items: [{ itemId: gula.id, quantity: "10" }],
      });

      expect((await getStockLevels(tx, pusat.id, "2026-10-12")).get(gula.id)).toBe("30");
      expect((await getStockLevels(tx, tostii.id, "2026-10-12")).get(gula.id)).toBe("10");
      const movements = await tx.stockMovement.findMany({
        where: { shipmentItem: { shipmentId: shipment.id } },
        orderBy: { quantity: "asc" },
      });
      expect(movements.map((m) => [m.type, m.quantity.toString()])).toEqual([
        ["shipment_out", "-10"],
        ["shipment_in", "10"],
      ]);
    });
  });

  // Kasus uji wajib 2. Memakai transaksi sungguhan (seperti aplikasi) untuk membuktikan
  // penolakan membatalkan semuanya. Barangnya unik per jalannya tes, jadi tidak perlu dihapus.
  it("kasus uji 2: kirim 50 kg dari stok Pusat 40 kg ditolak tanpa mutasi", async () => {
    const code = `UJI-${Date.now().toString(36)}`;
    const { itemId, tostiiId, user } = await db.$transaction(async (tx) => {
      const { user, pusat, tostii, category } = await (async () => {
        const [pusat, tostii, category] = await Promise.all([
          tx.warehouse.findUniqueOrThrow({ where: { name: "Pusat" } }),
          tx.warehouse.findUniqueOrThrow({ where: { name: "Tostii Soedarto" } }),
          tx.category.findUniqueOrThrow({ where: { name: "Bahan" } }),
        ]);
        return { user: await contextFor(tx, SUPER_EMAIL), pusat, tostii, category };
      })();
      const item = await tx.item.create({
        data: { code, name: `Gula ${code}`, categoryId: category.id, unit: "kg" },
      });
      await tx.warehouseItem.createMany({
        data: [pusat, tostii].map((warehouse) => ({ itemId: item.id, warehouseId: warehouse.id })),
      });
      await addPurchaseMovement(tx, {
        userId: user.userId,
        itemId: item.id,
        warehouseId: pusat.id,
        quantity: "40",
        date: "2026-10-10",
      });
      return { itemId: item.id, tostiiId: tostii.id, user };
    });

    await expect(
      db.$transaction((tx) =>
        createShipment(tx, user, {
          date: "2026-10-12",
          toWarehouseId: tostiiId,
          note: null,
          items: [{ itemId, quantity: "50" }],
        }),
      ),
    ).rejects.toMatchObject({
      code: "CENTRAL_STOCK_SHORT",
      message: expect.stringContaining("kurang 10 kg"),
    });

    // Hanya mutasi pembelian yang ada; tidak ada mutasi atau dokumen pengiriman yang tertinggal.
    expect(await db.stockMovement.count({ where: { itemId } })).toBe(1);
    expect(await db.shipmentItem.count({ where: { itemId } })).toBe(0);
  });

  it("menolak kiriman bertanggal mundur yang membuat stok Pusat minus di tanggal sesudahnya", async () => {
    await inRollback(async (tx) => {
      const { user, pusat, tostii, lakuu, gula } = await setup(tx);
      await addPurchaseMovement(tx, {
        userId: user.userId,
        itemId: gula.id,
        warehouseId: pusat.id,
        quantity: "40",
        date: "2026-10-10",
      });
      await createShipment(tx, user, {
        date: "2026-10-12",
        toWarehouseId: tostii.id,
        note: null,
        items: [{ itemId: gula.id, quantity: "30" }],
      });
      // Tanggal 11 masih ada 40, tetapi tanggal 12 akan menjadi 40 - 20 - 30 = -10.
      await expect(
        createShipment(tx, user, {
          date: "2026-10-11",
          toWarehouseId: lakuu.id,
          note: null,
          items: [{ itemId: gula.id, quantity: "20" }],
        }),
      ).rejects.toMatchObject({
        code: "CENTRAL_STOCK_SHORT",
        message: expect.stringContaining("2026-10-12"),
      });
    });
  });

  it("menolak barang yang belum terdaftar di outlet tujuan dan tujuan yang bukan outlet", async () => {
    await inRollback(async (tx) => {
      const { user, pusat, tostii, gula } = await setup(tx);
      await tx.warehouseItem.delete({
        where: { itemId_warehouseId: { itemId: gula.id, warehouseId: tostii.id } },
      });
      await expect(
        createShipment(tx, user, {
          date: "2026-10-12",
          toWarehouseId: tostii.id,
          note: null,
          items: [{ itemId: gula.id, quantity: "1" }],
        }),
      ).rejects.toMatchObject({ code: "ITEM_NOT_REGISTERED" });
      await expect(
        createShipment(tx, user, {
          date: "2026-10-12",
          toWarehouseId: pusat.id,
          note: null,
          items: [{ itemId: gula.id, quantity: "1" }],
        }),
      ).rejects.toMatchObject({ code: "NOT_OUTLET" });
    });
  });

  it("kiriman hari ini setelah outlet menekan Selesai dihitung masuk besok", async () => {
    await inRollback(async (tx) => {
      const { user, pusat, tostii, gula } = await setup(tx);
      const today = todayKey();
      await addPurchaseMovement(tx, {
        userId: user.userId,
        itemId: gula.id,
        warehouseId: pusat.id,
        quantity: "40",
        date: today,
      });
      await tx.countSession.create({
        data: {
          date: toDbDate(today),
          warehouseId: tostii.id,
          type: "daily",
          status: "completed",
          completedById: user.userId,
          completedAt: new Date(),
        },
      });

      const shipment = await createShipment(tx, user, {
        date: today,
        toWarehouseId: tostii.id,
        note: null,
        items: [{ itemId: gula.id, quantity: "3" }],
      });

      expect(shipment.effectiveDate).not.toBe(today);
      expect((await getStockLevels(tx, tostii.id, today)).get(gula.id)).toBeUndefined();
      expect((await getStockLevels(tx, pusat.id, today)).get(gula.id)).toBe("37");
      expect((await getStockLevels(tx, tostii.id, shipment.effectiveDate)).get(gula.id)).toBe("3");
    });
  });

  it("mengubah dan membatalkan pengiriman memindahkan stok kembali", async () => {
    await inRollback(async (tx) => {
      const { user, pusat, tostii, gula } = await setup(tx);
      await addPurchaseMovement(tx, {
        userId: user.userId,
        itemId: gula.id,
        warehouseId: pusat.id,
        quantity: "40",
        date: "2026-10-10",
      });
      const shipment = await createShipment(tx, user, {
        date: "2026-10-12",
        toWarehouseId: tostii.id,
        note: null,
        items: [{ itemId: gula.id, quantity: "10" }],
      });

      await updateShipment(tx, user, shipment.id, {
        date: "2026-10-12",
        toWarehouseId: tostii.id,
        note: "koreksi",
        items: [{ itemId: gula.id, quantity: "15" }],
      });
      expect((await getStockLevels(tx, pusat.id, "2026-10-12")).get(gula.id)).toBe("25");
      expect((await getStockLevels(tx, tostii.id, "2026-10-12")).get(gula.id)).toBe("15");

      await cancelShipment(tx, user, shipment.id, "Salah outlet");
      expect((await getStockLevels(tx, pusat.id, "2026-10-12")).get(gula.id)).toBe("40");
      expect((await getStockLevels(tx, tostii.id, "2026-10-12")).get(gula.id)).toBeUndefined();
      await expect(cancelShipment(tx, user, shipment.id, "lagi")).rejects.toMatchObject({
        code: "SHIPMENT_CANCELLED",
      });
    });
  });

  it("admin outlet tidak boleh mencatat pengiriman", async () => {
    await inRollback(async (tx) => {
      const { tostii, gula } = await setup(tx);
      const admin = await contextFor(tx, TOSTII_ADMIN_EMAIL);
      await expect(
        createShipment(tx, admin, {
          date: "2026-10-12",
          toWarehouseId: tostii.id,
          note: null,
          items: [{ itemId: gula.id, quantity: "1" }],
        }),
      ).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    });
  });
});
