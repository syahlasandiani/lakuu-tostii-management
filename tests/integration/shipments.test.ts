import { describe, expect, it } from "vitest";

import { db, type Tx } from "@/server/db";
import {
  cancelShipment,
  createShipment,
  dispatchShipment,
  receiveShipment,
  updateShipment,
} from "@/server/services/shipments";
import { getStockLevels } from "@/server/services/stock";
import { fromDbDate, todayKey, toDbDate } from "@/server/time";
import {
  addPurchaseMovement,
  contextFor,
  inRollback,
  SUPER_EMAIL,
  TOSTII_ADMIN_EMAIL,
  receiveSent,
  RECEIVER,
  SIGNATURE,
} from "../support/db";

// Barang khusus tes ini, supaya tidak terpengaruh pembelian dari tes lain di database uji.
async function setup(tx: Tx) {
  const user = await contextFor(tx, SUPER_EMAIL);
  const [pusat, tostii, lakuu, category] = await Promise.all([
    tx.warehouse.findUniqueOrThrow({ where: { name: "Pusat" } }),
    tx.warehouse.findUniqueOrThrow({ where: { name: "Tostii" } }),
    tx.warehouse.findUniqueOrThrow({ where: { name: "Lakuu" } }),
    tx.category.findUniqueOrThrow({ where: { name: "Bahan Kering" } }),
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
      await receiveSent(tx, admin, shipment.id, {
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
          tx.category.findUniqueOrThrow({ where: { name: "Bahan Kering" } }),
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
        // Hari ini, supaya selalu sesudah penanda stok awal dari persiapan uji e2e (tes ini memakai
        // transaksi sungguhan, jadi penanda itu tidak bisa dibuang seperti di inRollback).
        date: todayKey(),
      });
      return { itemId: item.id, tostiiId: tostii.id, user };
    });

    await expect(
      db.$transaction((tx) =>
        createShipment(tx, user, {
          date: todayKey(),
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

  it("menyebut semua barang yang stok Pusat-nya kurang dalam satu pesan", async () => {
    await inRollback(async (tx) => {
      const { user, pusat, tostii, lakuu, gula } = await setup(tx);
      const kopi = await tx.item.create({
        data: { code: "UJI-KOPI", name: "Kopi uji", categoryId: gula.categoryId, unit: "kg" },
      });
      await tx.warehouseItem.createMany({
        data: [pusat, tostii, lakuu].map((warehouse) => ({
          itemId: kopi.id,
          warehouseId: warehouse.id,
        })),
      });
      await addPurchaseMovement(tx, {
        userId: user.userId,
        itemId: gula.id,
        warehouseId: pusat.id,
        quantity: "5",
        date: "2026-10-10",
      });
      await expect(
        createShipment(tx, user, {
          date: "2026-10-12",
          toWarehouseId: tostii.id,
          note: null,
          items: [
            { itemId: gula.id, quantity: "8" },
            { itemId: kopi.id, quantity: "1" },
          ],
        }),
      ).rejects.toMatchObject({
        code: "CENTRAL_STOCK_SHORT",
        message:
          "Stok Pusat tidak cukup untuk Gula uji (tersedia 5 kg) dan Kopi uji (tersedia 0 kg).",
      });
    });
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
      // Rekap Tostii hari ini bisa sudah dikirim lewat pengujian browser, dan barang kiriman lalu
      // masuk besok (keputusan 13 Oktober). Tes ini memeriksa hari yang sama, jadi rekap itu dibuang
      // di dalam transaksi ini.
      await tx.countSession.deleteMany({
        where: { warehouseId: tostii.id, type: "daily", date: toDbDate(today) },
      });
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
      await receiveSent(tx, await contextFor(tx, TOSTII_ADMIN_EMAIL), shipment.id, {
        items: [{ itemId: gula.id, receivedQuantity: "3" }],
        note: null,
      });
      // Hanya mutasi kiriman ini: database uji bisa berisi kiriman gula lain dari pengujian browser.
      const movements = await tx.stockMovement.findMany({
        where: { itemId: gula.id, shipmentItem: { shipmentId: shipment.id } },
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
      // Surat jalan yang dibatalkan tidak dihapus: status, siapa, kapan, alasan, dan isinya tetap.
      const cancelled = await tx.shipment.findUniqueOrThrow({
        where: { id: shipment.id },
        include: { items: true },
      });
      expect(cancelled.status).toBe("cancelled");
      expect(cancelled.cancelReason).toBe("Salah outlet");
      expect(cancelled.cancelledById).toBe(user.userId);
      expect(cancelled.cancelledAt).not.toBeNull();
      expect(cancelled.items.map((line) => line.quantity.toString())).toEqual(["15"]);
      const log = await tx.auditLog.findFirstOrThrow({
        where: { tableName: "shipments", recordId: String(shipment.id), action: "update" },
        orderBy: { id: "desc" },
      });
      expect(log.reason).toBe("Salah outlet");
      expect(log.newValues).toMatchObject({ status: "cancelled" });
      // Kiriman yang dibatalkan terkunci: tidak bisa dibatalkan lagi, diubah, atau diterima.
      await expect(cancelShipment(tx, user, shipment.id, "lagi")).rejects.toMatchObject({
        code: "SHIPMENT_CANCELLED",
      });
      await expect(
        updateShipment(tx, user, shipment.id, {
          date: "2026-10-12",
          toWarehouseId: tostii.id,
          note: null,
          items: [{ itemId: gula.id, quantity: "1" }],
        }),
      ).rejects.toMatchObject({ code: "SHIPMENT_CANCELLED" });
      const admin = await contextFor(tx, TOSTII_ADMIN_EMAIL);
      await expect(
        receiveSent(tx, admin, shipment.id, {
          items: [{ itemId: gula.id, receivedQuantity: "15" }],
          note: null,
        }),
      ).rejects.toMatchObject({ code: "SHIPMENT_CANCELLED" });
    });
  });

  // Alur diminta → disetujui → disiapkan → dikirim → diterima (keputusan 3 Desember 2026).
  it("kiriman dimulai disiapkan, isi terkunci setelah dikirim, baru bisa diterima outlet", async () => {
    await inRollback(async (tx) => {
      const { user, pusat, tostii, gula } = await setup(tx);
      await addPurchaseMovement(tx, {
        userId: user.userId,
        itemId: gula.id,
        warehouseId: pusat.id,
        quantity: "40",
        date: "2026-10-10",
      });
      const input = (quantity: string) => ({
        date: "2026-10-12",
        toWarehouseId: tostii.id,
        note: null,
        items: [{ itemId: gula.id, quantity }],
      });
      const shipment = await createShipment(tx, user, input("10"));
      expect(shipment.status).toBe("prepared");
      // Stok Pusat sudah berkurang saat disiapkan.
      expect((await getStockLevels(tx, pusat.id, "2026-10-12")).get(gula.id)).toBe("30");
      const admin = await contextFor(tx, TOSTII_ADMIN_EMAIL);
      const receive = () =>
        receiveShipment(tx, admin, shipment.id, {
          items: [{ itemId: gula.id, receivedQuantity: "12" }],
          note: null,
          receiver: RECEIVER,
        });
      await expect(receive()).rejects.toMatchObject({ code: "SHIPMENT_NOT_SENT" });
      await updateShipment(tx, user, shipment.id, input("12"));

      // Tanpa tanda tangan pengirim atau pengantar, barang tidak bisa berangkat.
      const signed = { sender: { name: "Fasya", signature: SIGNATURE }, carrier: null };
      await expect(
        dispatchShipment(tx, user, shipment.id, {
          ...signed,
          sender: { name: "Fasya", signature: "" },
        }),
      ).rejects.toMatchObject({ code: "INVALID_INPUT" });
      await expect(
        dispatchShipment(tx, user, shipment.id, {
          ...signed,
          carrier: { name: "Budi", signature: "" },
        }),
      ).rejects.toMatchObject({ code: "INVALID_INPUT" });

      await dispatchShipment(tx, user, shipment.id, {
        ...signed,
        carrier: { name: "Budi", signature: SIGNATURE },
      });
      const sent = await tx.shipment.findUniqueOrThrow({ where: { id: shipment.id } });
      expect(sent).toMatchObject({
        status: "in_transit",
        senderName: "Fasya",
        senderSignature: SIGNATURE,
        carrierName: "Budi",
        carrierSignature: SIGNATURE,
      });
      expect(sent.shippedAt).not.toBeNull();
      expect(sent.shippedById).toBe(user.userId);
      await expect(updateShipment(tx, user, shipment.id, input("5"))).rejects.toMatchObject({
        code: "SHIPMENT_SENT",
      });
      await expect(dispatchShipment(tx, user, shipment.id, signed)).rejects.toMatchObject({
        code: "SHIPMENT_SENT",
      });
      await receive();
      expect((await getStockLevels(tx, tostii.id, "2026-10-12")).get(gula.id)).toBe("12");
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
