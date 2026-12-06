import { describe, expect, it } from "vitest";

import type { Tx } from "@/server/db";
import { getAttentionItems } from "@/server/services/attention";
import { getExpiryAlerts } from "@/server/services/expiry";
import { getPurchaseDetail } from "@/server/services/purchase-queries";
import { createPurchase } from "@/server/services/purchases";
import { createShipment } from "@/server/services/shipments";
import { updateItem } from "@/server/services/items";
import { recordWaste } from "@/server/services/waste";
import {
  contextFor,
  inRollback,
  receiveSent,
  SUPER_EMAIL,
  TOSTII_ADMIN_EMAIL,
} from "../support/db";

// Tahap 2 #10: kedaluwarsa versi ringan, sisa pembelian diperkirakan dengan FIFO atas stok gabungan
// semua lokasi. Contoh mengikuti rancangan yang disetujui user (5 Desember 2026).

let receiptNo = 0;

async function setup(tx: Tx) {
  const user = await contextFor(tx, SUPER_EMAIL);
  const [pusat, tostii, category] = await Promise.all([
    tx.warehouse.findUniqueOrThrow({ where: { name: "Pusat" } }),
    tx.warehouse.findUniqueOrThrow({ where: { name: "Tostii" } }),
    tx.category.findFirstOrThrow(),
  ]);
  const item = await tx.item.create({
    data: { code: "UJI-BASI", name: "UHT uji", categoryId: category.id, unit: "liter" },
  });
  await tx.warehouseItem.createMany({
    data: [
      { itemId: item.id, warehouseId: pusat.id },
      { itemId: item.id, warehouseId: tostii.id },
    ],
  });
  const buy = (date: string, quantity: string, expiresOn: string | null) =>
    createPurchase(tx, user, {
      date,
      note: null,
      receipts: [
        { fileId: `2026-10/basi-${++receiptNo}.jpg`, fileName: "nota.jpg", amount: "204000" },
      ],
      items: [
        {
          itemId: item.id,
          warehouseId: pusat.id,
          quantity,
          lineTotal: "204000",
          store: null,
          expiresOn,
        },
      ],
    });
  const waste = (date: string, quantity: string) =>
    recordWaste(tx, user, {
      date,
      warehouseId: pusat.id,
      itemId: item.id,
      quantity,
      reason: "spilled",
      note: null,
    });
  const alertsOn = async (today: string) =>
    (await getExpiryAlerts(tx, today)).filter((alert) => alert.itemId === item.id);
  return { user, pusat, tostii, item, buy, waste, alertsOn };
}

describe("kedaluwarsa versi ringan (FIFO)", () => {
  it("contoh UHT: stok 18 liter = 12 liter pembelian 5 Okt + 6 liter sisa pembelian 1 Okt", async () => {
    await inRollback(async (tx) => {
      const { buy, waste, alertsOn } = await setup(tx);
      const first = await buy("2026-10-01", "12", "2026-10-10");
      await buy("2026-10-05", "12", "2026-10-20");
      await waste("2026-10-06", "6");

      const alerts = await alertsOn("2026-10-07");
      expect(alerts).toHaveLength(1);
      expect(alerts[0]).toMatchObject({
        purchaseId: first.id,
        expiresOn: "2026-10-10",
        daysLeft: 3,
        quantity: "6",
        locations: [{ name: "Pusat", quantity: "18" }],
      });
    });
  });

  it("peringatan hilang saat sisa pembelian lama dianggap habis", async () => {
    await inRollback(async (tx) => {
      const { buy, waste, alertsOn } = await setup(tx);
      await buy("2026-10-01", "12", "2026-10-10");
      await buy("2026-10-05", "12", "2026-10-20");
      await waste("2026-10-06", "12");
      // Stok 12 liter seluruhnya dianggap dari pembelian 5 Okt (kedaluwarsa 20 Okt, belum H-7).
      expect(await alertsOn("2026-10-07")).toEqual([]);
    });
  });

  it("H-7 masih peringatan, yang sudah lewat tetap diingatkan selama stoknya dianggap ada", async () => {
    await inRollback(async (tx) => {
      const { buy, waste, alertsOn } = await setup(tx);
      await buy("2026-10-01", "12", "2026-10-10");
      await buy("2026-10-05", "12", "2026-10-20");
      await waste("2026-10-06", "6");
      const alerts = await alertsOn("2026-10-13");
      expect(alerts.map((alert) => [alert.expiresOn, alert.daysLeft])).toEqual([
        ["2026-10-10", -3],
        ["2026-10-20", 7],
      ]);
      // Lebih dari 7 hari sebelum kedaluwarsa: belum ada peringatan.
      expect((await alertsOn("2026-10-12")).map((alert) => alert.expiresOn)).toEqual([
        "2026-10-10",
      ]);
    });
  });

  it("pembelian tanpa tanggal kedaluwarsa ikut menghabiskan jatah stok", async () => {
    await inRollback(async (tx) => {
      const { buy, alertsOn } = await setup(tx);
      await buy("2026-10-01", "12", "2026-10-10");
      await buy("2026-10-05", "12", null);
      await buy("2026-10-06", "12", null);
      // Stok 36: dua pembelian terbaru (24) tanpa tanggal, sisanya 12 dari pembelian 1 Okt.
      expect((await alertsOn("2026-10-07"))[0]?.quantity).toBe("12");
    });
  });

  it("stok yang sudah dikirim ke outlet tetap dihitung dan lokasinya disebutkan", async () => {
    await inRollback(async (tx) => {
      const { user, tostii, item, buy, alertsOn } = await setup(tx);
      await buy("2026-10-01", "12", "2026-10-10");
      const shipment = await createShipment(tx, user, {
        date: "2026-10-02",
        toWarehouseId: tostii.id,
        note: null,
        items: [{ itemId: item.id, quantity: "4" }],
      });
      await receiveSent(tx, await contextFor(tx, TOSTII_ADMIN_EMAIL), shipment.id, {
        items: [{ itemId: item.id, receivedQuantity: "4" }],
        note: null,
      });
      const [alert] = await alertsOn("2026-10-07");
      expect(alert.quantity).toBe("12");
      expect(alert.locations).toEqual([
        { name: "Pusat", quantity: "8" },
        { name: "Tostii", quantity: "4" },
      ]);
      const attention = await getAttentionItems(tx, user, "2026-10-07");
      expect(attention).toContainEqual(
        expect.objectContaining({ kind: "expiry", itemId: item.id, daysLeft: 3 }),
      );
    });
  });

  it("tanggal kedaluwarsa tersimpan dan tidak boleh sebelum tanggal belanja", async () => {
    await inRollback(async (tx) => {
      const { user, buy } = await setup(tx);
      await expect(buy("2026-10-05", "12", "2026-10-04")).rejects.toMatchObject({
        code: "INVALID_INPUT",
      });
      const purchase = await buy("2026-10-05", "12", "2026-10-05");
      expect((await getPurchaseDetail(tx, user, purchase.id))?.items[0].expiresOn).toBe(
        "2026-10-05",
      );
    });
  });

  it("barang bertanda wajib kedaluwarsa ditolak tanpa tanggal (keputusan 6 Desember 2026)", async () => {
    await inRollback(async (tx) => {
      const { user, item, buy } = await setup(tx);
      await updateItem(tx, user, item.id, {
        code: "UJI-BASI",
        name: "UHT uji",
        categoryId: item.categoryId,
        unit: "liter",
        requiresExpiry: true,
      });
      await expect(buy("2026-10-05", "12", null)).rejects.toMatchObject({
        code: "INVALID_INPUT",
        message: expect.stringContaining("wajib diisi"),
      });
      await expect(buy("2026-10-05", "12", "2026-10-20")).resolves.toBeDefined();
      // Mengubah data lain tanpa menyebut tanda tidak mematikannya.
      await updateItem(tx, user, item.id, {
        code: "UJI-BASI",
        name: "UHT uji 1 liter",
        categoryId: item.categoryId,
        unit: "liter",
      });
      expect((await tx.item.findUniqueOrThrow({ where: { id: item.id } })).requiresExpiry).toBe(
        true,
      );
    });
  });
});
