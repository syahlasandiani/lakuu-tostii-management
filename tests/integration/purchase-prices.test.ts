import { describe, expect, it } from "vitest";

import type { Tx } from "@/server/db";
import { purchaseRecapWorkbook } from "@/server/exports/workbooks";
import { addPrice, getPriceOn } from "@/server/services/prices";
import {
  getPurchaseDetail,
  getPurchaseFormOptions,
  getPurchasePriceHistory,
} from "@/server/services/purchase-queries";
import { createPurchase, updatePurchase, type PurchaseInput } from "@/server/services/purchases";
import {
  contextFor,
  inRollback,
  receiveSent,
  SUPER_EMAIL,
  TOSTII_ADMIN_EMAIL,
} from "../support/db";

// Tahap 2 #7: harga total per baris pembelian dan tempat beli (pemasok tidak tetap).

async function ids(tx: Tx) {
  const [gula, uht, pusat, tostii] = await Promise.all([
    tx.item.findUniqueOrThrow({ where: { code: "BHN-002" } }),
    tx.item.findUniqueOrThrow({ where: { code: "BHN-001" } }),
    tx.warehouse.findUniqueOrThrow({ where: { name: "Pusat" } }),
    tx.warehouse.findUniqueOrThrow({ where: { name: "Tostii" } }),
  ]);
  return { gula, uht, pusat, tostii };
}

let receiptNo = 0;
const receipt = (amount: string) => ({
  fileId: `2026-10/harga-${++receiptNo}.jpg`,
  fileName: "nota.jpg",
  amount,
});

async function getPurchaseHistoryOn(
  tx: Tx,
  user: Awaited<ReturnType<typeof contextFor>>,
  itemId: number,
  date: string,
) {
  return (await getPurchasePriceHistory(tx, user, itemId, 200)).find((row) => row.date === date);
}

describe("harga dan tempat beli per baris pembelian", () => {
  it("menyimpan harga total dan tempat beli, harga per satuan dihitung dari jumlah", async () => {
    await inRollback(async (tx) => {
      const user = await contextFor(tx, SUPER_EMAIL);
      const { gula, pusat } = await ids(tx);
      const purchase = await createPurchase(tx, user, {
        date: "2026-10-10",
        note: null,
        receipts: [receipt("54000")],
        items: [
          {
            itemId: gula.id,
            warehouseId: pusat.id,
            quantity: "3",
            lineTotal: "54000",
            store: "  Toko   Sembako Jaya ",
          },
        ],
      });
      const detail = await getPurchaseDetail(tx, user, purchase.id);
      expect(detail?.items[0]).toMatchObject({
        lineTotal: "54000",
        unitPrice: "18000",
        store: "Toko Sembako Jaya",
      });
      expect(detail).toMatchObject({ totalLines: "54000", unpricedCount: 0 });
    });
  });

  it("menerima tempat beli baru apa saja, kosong, dan menyamakan huruf besar-kecil nama lama", async () => {
    await inRollback(async (tx) => {
      const user = await contextFor(tx, SUPER_EMAIL);
      const { gula, pusat } = await ids(tx);
      const line = (store: string | null) => ({
        itemId: gula.id,
        warehouseId: pusat.id,
        quantity: "1",
        lineTotal: "17000",
        store,
      });
      await createPurchase(tx, user, {
        date: "2026-10-10",
        note: null,
        receipts: [receipt("17000")],
        items: [line("Indomaret Tembalang")],
      });
      const second = await createPurchase(tx, user, {
        date: "2026-10-11",
        note: null,
        receipts: [receipt("17000")],
        items: [line("indomaret tembalang")],
      });
      const third = await createPurchase(tx, user, {
        date: "2026-10-12",
        note: null,
        receipts: [receipt("17000")],
        items: [line("Pedagang keliling depan kampus")],
      });
      const fourth = await createPurchase(tx, user, {
        date: "2026-10-12",
        note: null,
        receipts: [receipt("17000")],
        items: [line("   ")],
      });
      const stores = await tx.purchaseItem.findMany({
        where: { purchaseId: { in: [second.id, third.id, fourth.id] } },
        orderBy: { purchaseId: "asc" },
        select: { store: true },
      });
      expect(stores.map((row) => row.store)).toEqual([
        "Indomaret Tembalang",
        "Pedagang keliling depan kampus",
        null,
      ]);
      const options = await getPurchaseFormOptions(tx, user, "2026-10-12");
      expect(options.stores.slice(0, 2)).toEqual([
        "Pedagang keliling depan kampus",
        "Indomaret Tembalang",
      ]);
    });
  });

  it("menolak baris tanpa harga atau berharga 0, dan tempat beli lebih dari 80 karakter", async () => {
    await inRollback(async (tx) => {
      const user = await contextFor(tx, SUPER_EMAIL);
      const { gula, pusat } = await ids(tx);
      const base: PurchaseInput = {
        date: "2026-10-10",
        note: null,
        receipts: [receipt("10000")],
        items: [
          { itemId: gula.id, warehouseId: pusat.id, quantity: "1", lineTotal: "0", store: null },
        ],
      };
      await expect(createPurchase(tx, user, base)).rejects.toMatchObject({
        code: "INVALID_INPUT",
      });
      await expect(
        createPurchase(tx, user, {
          ...base,
          items: [{ ...base.items[0], lineTotal: "10000", store: "x".repeat(81) }],
        }),
      ).rejects.toMatchObject({ code: "INVALID_INPUT" });
    });
  });

  it("harga terkini memakai yang paling baru antara harga pembelian dan harga master", async () => {
    await inRollback(async (tx) => {
      const user = await contextFor(tx, SUPER_EMAIL);
      const { gula, pusat } = await ids(tx);
      // Harga master contoh: Rp17.000/kg sejak 1 Okt.
      expect((await getPriceOn(tx, gula.id, "2026-10-09"))?.source).toBe("master");
      await createPurchase(tx, user, {
        date: "2026-10-10",
        note: null,
        receipts: [receipt("90000")],
        items: [
          {
            itemId: gula.id,
            warehouseId: pusat.id,
            quantity: "5",
            lineTotal: "90000",
            store: "Pasar",
          },
        ],
      });
      // Sebelum tanggal pembelian masih harga master; sesudahnya harga pembelian.
      expect((await getPriceOn(tx, gula.id, "2026-10-09"))?.pricePerUnit.toString()).toBe("17000");
      const afterPurchase = await getPriceOn(tx, gula.id, "2026-10-10");
      expect(afterPurchase?.source).toBe("purchase");
      expect(afterPurchase?.pricePerUnit.toString()).toBe("18000");
      // Harga master yang diisi lebih baru menggantikan harga pembelian.
      await addPrice(tx, user, {
        itemId: gula.id,
        pricePerUnit: "19000",
        effectiveFrom: "2026-10-12",
      });
      expect((await getPriceOn(tx, gula.id, "2026-10-11"))?.pricePerUnit.toString()).toBe("18000");
      expect((await getPriceOn(tx, gula.id, "2026-10-12"))?.source).toBe("master");

      // Database uji bisa sudah berisi pembelian dari tes browser, jadi cari baris pembelian ini.
      const history = await getPurchaseHistoryOn(tx, user, gula.id, "2026-10-10");
      expect(history).toMatchObject({
        date: "2026-10-10",
        store: "Pasar",
        lineTotal: "90000",
        unitPrice: "18000",
      });
    });
  });

  it("harga per satuan dibulatkan ke 2 angka desimal", async () => {
    await inRollback(async (tx) => {
      const user = await contextFor(tx, SUPER_EMAIL);
      const { gula, pusat } = await ids(tx);
      const purchase = await createPurchase(tx, user, {
        date: "2026-10-10",
        note: null,
        receipts: [receipt("10000")],
        items: [
          {
            itemId: gula.id,
            warehouseId: pusat.id,
            quantity: "3",
            lineTotal: "10000",
            store: null,
          },
        ],
      });
      const detail = await getPurchaseDetail(tx, user, purchase.id);
      expect(detail?.items[0].unitPrice).toBe("3333.33");
    });
  });

  it("harga dan tempat beli barang outlet yang sudah diterima masih bisa dibetulkan", async () => {
    await inRollback(async (tx) => {
      const user = await contextFor(tx, SUPER_EMAIL);
      const { uht, tostii } = await ids(tx);
      const input: PurchaseInput = {
        date: "2026-10-10",
        note: null,
        receipts: [receipt("204000")],
        items: [
          {
            itemId: uht.id,
            expiresOn: "2027-01-31",
            warehouseId: tostii.id,
            quantity: "12",
            lineTotal: "204000",
            store: "Eceran",
          },
        ],
      };
      const purchase = await createPurchase(tx, user, input);
      const shipment = await tx.shipment.findFirstOrThrow({ where: { purchaseId: purchase.id } });
      await receiveSent(tx, await contextFor(tx, TOSTII_ADMIN_EMAIL), shipment.id, {
        items: [{ itemId: uht.id, receivedQuantity: "12" }],
        note: null,
      });
      const receipts = await tx.purchaseReceipt.findMany({ where: { purchaseId: purchase.id } });
      await updatePurchase(tx, user, purchase.id, {
        ...input,
        receipts: receipts.map((row) => ({ ...row, amount: "210000" })),
        items: [{ ...input.items[0], lineTotal: "210000", store: "Toko Susu Segar" }],
      });
      const line = await tx.purchaseItem.findFirstOrThrow({ where: { purchaseId: purchase.id } });
      expect(line.lineTotal?.toString()).toBe("210000");
      expect(line.store).toBe("Toko Susu Segar");
      // Kirimannya tetap diterima, tidak dibuat ulang.
      expect((await tx.shipment.findUniqueOrThrow({ where: { id: shipment.id } })).status).toBe(
        "received",
      );
    });
  });

  it("rekap pembelian Excel memakai harga di nota", async () => {
    await inRollback(async (tx) => {
      const user = await contextFor(tx, SUPER_EMAIL);
      const { gula, pusat } = await ids(tx);
      await createPurchase(tx, user, {
        date: "2026-10-10",
        note: null,
        receipts: [receipt("95000")],
        items: [
          {
            itemId: gula.id,
            warehouseId: pusat.id,
            quantity: "5",
            lineTotal: "95000",
            store: null,
          },
        ],
      });
      const workbook = await purchaseRecapWorkbook(tx, user, {
        month: "2026-10",
        warehouseId: pusat.id,
      });
      const sheet = workbook.worksheets[0];
      const row = [...Array(sheet.rowCount).keys()]
        .map((index) => sheet.getRow(index + 1))
        .find((candidate) => candidate.getCell(2).value === gula.name)!;
      // Kolom 4 = tanggal 1; 31 hari di Oktober, lalu Total dan Nilai.
      expect(row.getCell(5 + 31).value).toBe(95000);
    });
  });
});
