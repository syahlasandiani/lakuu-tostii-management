import { describe, expect, it } from "vitest";

import type { UserContext } from "@/server/auth/current-user";
import type { Tx } from "@/server/db";
import { getSuperStock } from "@/server/dto/stock";
import { getStockCardSummary } from "@/server/dto/stock-card";
import { createPurchase } from "@/server/services/purchases";
import { getAverageCosts } from "@/server/services/valuation";
import { recordWaste } from "@/server/services/waste";
import { listWaste } from "@/server/services/waste-queries";
import { getShipmentDetail } from "@/server/services/shipment-queries";
import { createShipment } from "@/server/services/shipments";
import {
  contextFor,
  inRollback,
  receiveSent,
  SUPER_EMAIL,
  TOSTII_ADMIN_EMAIL,
} from "../support/db";

// Tahap 2 #9: harga pokok rata-rata tertimbang per bulan, satu harga untuk semua lokasi.
// Angka mengikuti contoh yang disetujui user (5 Desember 2026), dihitung ulang dengan tangan.

let receiptNo = 0;

async function setup(tx: Tx) {
  const user = await contextFor(tx, SUPER_EMAIL);
  const [pusat, category] = await Promise.all([
    tx.warehouse.findUniqueOrThrow({ where: { name: "Pusat" } }),
    tx.category.findFirstOrThrow(),
  ]);
  const item = await tx.item.create({
    data: { code: "UJI-RATA", name: "Gula uji rata-rata", categoryId: category.id, unit: "kg" },
  });
  await tx.warehouseItem.create({ data: { itemId: item.id, warehouseId: pusat.id } });
  const buy = (date: string, quantity: string, lineTotal: string | null) =>
    lineTotal === null
      ? tx.purchase
          .create({
            data: {
              date: new Date(`${date}T00:00:00.000Z`),
              createdById: user.userId,
              items: { create: { itemId: item.id, warehouseId: pusat.id, quantity } },
            },
            include: { items: true },
          })
          .then((purchase) =>
            tx.stockMovement.create({
              data: {
                date: purchase.date,
                warehouseId: pusat.id,
                itemId: item.id,
                quantity,
                type: "purchase",
                purchaseItemId: purchase.items[0].id,
              },
            }),
          )
      : createPurchase(tx, user, {
          date,
          note: null,
          receipts: [
            { fileId: `2026-09/rata-${++receiptNo}.jpg`, fileName: "nota.jpg", amount: lineTotal },
          ],
          items: [{ itemId: item.id, warehouseId: pusat.id, quantity, lineTotal, store: null }],
        });
  return { user, pusat, item, buy };
}

async function standardMonths(
  tx: Tx,
  user: UserContext,
  buy: Awaited<ReturnType<typeof setup>>["buy"],
  itemId: number,
  pusatId: number,
) {
  // Agustus: 10 kg × Rp17.000 menjadi stok awal September.
  await buy("2026-08-20", "10", "170000");
  // September: 20 kg × Rp18.000 dan 10 kg × Rp20.000, lalu waste 1 kg.
  await buy("2026-09-03", "20", "360000");
  await buy("2026-09-17", "10", "200000");
  await recordWaste(tx, user, {
    date: "2026-09-20",
    warehouseId: pusatId,
    itemId,
    quantity: "1",
    reason: "damaged",
    note: null,
  });
}

describe("nilai persediaan rata-rata tertimbang", () => {
  it("contoh gula: (170.000 + 360.000 + 200.000) / 40 kg = Rp18.250/kg", async () => {
    await inRollback(async (tx) => {
      const { user, pusat, item, buy } = await setup(tx);
      await standardMonths(tx, user, buy, item.id, pusat.id);

      const costs = await getAverageCosts(tx, "2026-09-30");
      expect(costs.ofMonth(item.id, "2026-08")?.toString()).toBe("17000");
      expect(costs.ofMonth(item.id, "2026-09")?.toString()).toBe("18250");

      // Kartu stok Pusat September: stok awal 10 kg dinilai rata-rata Agustus, waste 1 kg dan
      // sisa 39 kg dinilai rata-rata September.
      const summary = await getStockCardSummary(tx, user, pusat.id, "2026-09-01", "2026-09-30");
      expect(summary.find((row) => row.itemId === item.id)).toMatchObject({
        opening: "10",
        closing: "39",
        waste: "1",
        openingValue: "170000",
        wasteValue: "18250",
        closingValue: "711750",
      });

      const waste = await listWaste(tx, user, {
        warehouseId: pusat.id,
        from: "2026-09-01",
        to: "2026-09-30",
      });
      expect(waste.find((row) => row.itemName === item.name)?.value).toBe("18250");
    });
  });

  it("stok akhir bulan menjadi stok awal bulan berikutnya dengan rata-rata lamanya", async () => {
    await inRollback(async (tx) => {
      const { user, pusat, item, buy } = await setup(tx);
      await standardMonths(tx, user, buy, item.id, pusat.id);
      // Oktober: (39 × 18.250 + 21.250) / 40 = 733.000 / 40 = 18.325.
      await buy("2026-10-05", "1", "21250");
      const costs = await getAverageCosts(tx, "2026-10-31");
      expect(costs.ofMonth(item.id, "2026-10")?.toString()).toBe("18325");
      const stock = await getSuperStock(tx, user, pusat.id, "2026-10-31", costs);
      expect(stock.find((row) => row.itemId === item.id)).toMatchObject({
        quantity: "40",
        pricePerUnit: "18325",
        value: "733000",
      });
    });
  });

  it("bulan tanpa pembelian memakai rata-rata bulan sebelumnya", async () => {
    await inRollback(async (tx) => {
      const { user, pusat, item, buy } = await setup(tx);
      await standardMonths(tx, user, buy, item.id, pusat.id);
      const costs = await getAverageCosts(tx, "2026-11-30");
      expect(costs.ofMonth(item.id, "2026-10")?.toString()).toBe("18250");
      expect(costs.ofMonth(item.id, "2026-11")?.toString()).toBe("18250");
    });
  });

  it("pembelian lama tanpa harga dinilai dengan harga master; tanpa harga sama sekali belum berharga", async () => {
    await inRollback(async (tx) => {
      const { user, pusat, item, buy } = await setup(tx);
      await buy("2026-09-03", "10", null);
      expect((await getAverageCosts(tx, "2026-09-30")).ofMonth(item.id, "2026-09")).toBeNull();
      const stock = await getSuperStock(tx, user, pusat.id, "2026-09-30");
      expect(stock.find((row) => row.itemId === item.id)?.value).toBeNull();

      await tx.itemPrice.create({
        data: {
          itemId: item.id,
          pricePerUnit: "15000",
          effectiveFrom: new Date("2026-09-01T00:00:00.000Z"),
        },
      });
      // (10 × 15.000 + 10 × 18.000) / 20 = 16.500.
      await buy("2026-09-10", "10", "180000");
      expect(
        (await getAverageCosts(tx, "2026-09-30")).ofMonth(item.id, "2026-09")?.toString(),
      ).toBe("16500");
    });
  });

  it("kiriman ke outlet tidak mengubah rata-rata dan nilainya ikut harga rata-rata", async () => {
    await inRollback(async (tx) => {
      const { user, item, buy } = await setup(tx);
      await buy("2026-08-20", "10", "170000");
      await buy("2026-09-03", "30", "570000");
      // Memindahkan barang antarlokasi (mutasi kiriman) tidak masuk perhitungan rata-rata.
      const tostii = await tx.warehouse.findUniqueOrThrow({ where: { name: "Tostii" } });
      await tx.warehouseItem.create({ data: { itemId: item.id, warehouseId: tostii.id } });
      const before = (await getAverageCosts(tx, "2026-09-30")).ofMonth(item.id, "2026-09");
      const shipment = await createShipment(tx, user, {
        date: "2026-09-10",
        toWarehouseId: tostii.id,
        note: null,
        items: [{ itemId: item.id, quantity: "5" }],
      });
      await receiveSent(tx, await contextFor(tx, TOSTII_ADMIN_EMAIL), shipment.id, {
        items: [{ itemId: item.id, receivedQuantity: "5" }],
        note: null,
      });
      const after = (await getAverageCosts(tx, "2026-09-30")).ofMonth(item.id, "2026-09");
      const detail = await getShipmentDetail(tx, user, shipment.id);
      expect(detail?.items[0].value).toBe("92500");
      // (10 × 17.000 + 570.000) / 40 = 18.500, tetap sama.
      expect(before?.toString()).toBe("18500");
      expect(after?.toString()).toBe("18500");
    });
  });
});
