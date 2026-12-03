import { describe, expect, it } from "vitest";

import { db, type Tx } from "@/server/db";
import {
  cancelShipment,
  createShipment,
  receiveShipment,
  updateShipment,
} from "@/server/services/shipments";
import { getStockLevels } from "@/server/services/stock";
import { fromDbDate, todayKey } from "@/server/time";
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
    tx.warehouse.findUniqueOrThrow({ where: { name: "Tostii" } }),
    tx.warehouse.findUniqueOrThrow({ where: { name: "Lakuu" } }),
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

      // Saat dicatat (diantar), barang keluar dari Pusat pada tanggal kirim; outlet belum bertambah
      // sampai menekan Diterima (masukan bimbingan dosen).
      expect((await getStockLevels(tx, pusat.id, "2026-10-11")).get(gula.id)).toBe("40");
      expect((await getStockLevels(tx, pusat.id, "2026-10-12")).get(gula.id)).toBe("30");
      expect((await getStockLevels(tx, tostii.id, "2026-10-12")).get(gula.id)).toBeUndefined();
      const admin = await contextFor(tx, TOSTII_ADMIN_EMAIL);
      await receiveShipment(tx, admin, shipment.id, {
        items: [{ itemId: gula.id, receivedQuantity: "10" }],
        note: null,
      });
      // Diterima: outlet bertambah pada tanggal kirim; Pusat tidak berubah lagi.
      expect((await getStockLevels(tx, pusat.id, todayKey())).get(gula.id)).toBe("30");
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
          tx.warehouse.findUniqueOrThrow({ where: { name: "Tostii" } }),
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
      // Pesan spesifikasi 3.7: barang pertama dan jumlah yang tersedia.
      message: expect.stringMatching(/^Stok Pusat tidak cukup untuk Gula .+\. Tersedia 40 kg\.$/),
    });

    // Hanya mutasi pembelian yang ada; tidak ada mutasi atau dokumen pengiriman yang tertinggal.
    expect(await db.stockMovement.count({ where: { itemId } })).toBe(1);
    expect(await db.shipmentItem.count({ where: { itemId } })).toBe(0);
  });

  it("menolak kiriman bertanggal mundur yang membuat stok Pusat minus sesudahnya", async () => {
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
      // Stok Pusat tinggal 10 sejak 12 Okt, karena 30 kg sudah keluar ke Tostii.
      await expect(
        createShipment(tx, user, {
          date: "2026-10-11",
          toWarehouseId: lakuu.id,
          note: null,
          items: [{ itemId: gula.id, quantity: "20" }],
        }),
      ).rejects.toMatchObject({
        code: "CENTRAL_STOCK_SHORT",
        // Yang masih bisa dikirim hanya 40 - 30 = 10 kg.
        message: expect.stringMatching(/^Stok Pusat tidak cukup untuk .+\. Tersedia 10 kg\.$/),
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

  it("setelah diterima, keluar Pusat dan masuk outlet bertanggal sama (spesifikasi 3.7)", async () => {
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
      const shipment = await createShipment(tx, user, {
        date: today,
        toWarehouseId: tostii.id,
        note: null,
        items: [{ itemId: gula.id, quantity: "3" }],
      });
      await receiveShipment(tx, await contextFor(tx, TOSTII_ADMIN_EMAIL), shipment.id, {
        items: [{ itemId: gula.id, receivedQuantity: "3" }],
        note: null,
      });
      const movements = await tx.stockMovement.findMany({
        where: { itemId: gula.id, shipmentItemId: { not: null } },
        select: { date: true, quantity: true, type: true },
      });
      expect(movements.map((row) => fromDbDate(row.date))).toEqual([today, today]);
      expect((await getStockLevels(tx, tostii.id, today)).get(gula.id)).toBe("3");
      expect((await getStockLevels(tx, pusat.id, today)).get(gula.id)).toBe("37");
    });
  });

  it("mengubah dan membatalkan kiriman yang masih diantar mengubah keluar Pusat saja", async () => {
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
      // Keluar Pusat ikut berubah menjadi 15 kg; outlet belum bertambah karena belum diterima.
      expect((await getStockLevels(tx, pusat.id, todayKey())).get(gula.id)).toBe("25");
      expect((await getStockLevels(tx, tostii.id, "2026-10-12")).get(gula.id)).toBeUndefined();

      await cancelShipment(tx, user, shipment.id, "Salah outlet");
      expect((await getStockLevels(tx, pusat.id, todayKey())).get(gula.id)).toBe("40");
      expect(await tx.stockMovement.count({ where: { itemId: gula.id } })).toBe(1);
      expect((await getStockLevels(tx, tostii.id, "2026-10-12")).get(gula.id)).toBeUndefined();
      // Pengiriman yang dibatalkan dihapus; isinya tetap di log beserta alasannya.
      expect(await tx.shipment.count({ where: { id: shipment.id } })).toBe(0);
      const log = await tx.auditLog.findFirstOrThrow({
        where: { tableName: "shipments", recordId: String(shipment.id), action: "delete" },
      });
      expect(log.reason).toBe("Salah outlet");
      await expect(cancelShipment(tx, user, shipment.id, "lagi")).rejects.toMatchObject({
        code: "NOT_FOUND",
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
