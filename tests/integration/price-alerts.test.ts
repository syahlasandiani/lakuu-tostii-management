import { describe, expect, it } from "vitest";

import type { UserContext } from "@/server/auth/current-user";
import type { Tx } from "@/server/db";
import { getAttentionItems } from "@/server/services/attention";
import { averagePurchasePrices } from "@/server/services/prices";
import { getPurchaseDetail, getPurchaseFormOptions } from "@/server/services/purchase-queries";
import { createPurchase } from "@/server/services/purchases";
import { contextFor, inRollback, SUPER_EMAIL } from "../support/db";

// Tahap 2 #8: harga per satuan lebih dari 20% di atas rata-rata tertimbang pembelian 90 hari.

let receiptNo = 0;

async function buy(tx: Tx, user: UserContext, date: string, quantity: string, lineTotal: string) {
  const [gula, pusat] = await Promise.all([
    tx.item.findUniqueOrThrow({ where: { code: "BHN-002" } }),
    tx.warehouse.findUniqueOrThrow({ where: { name: "Pusat" } }),
  ]);
  const purchase = await createPurchase(tx, user, {
    date,
    note: null,
    receipts: [
      { fileId: `2026-08/naik-${++receiptNo}.jpg`, fileName: "nota.jpg", amount: lineTotal },
    ],
    items: [{ itemId: gula.id, warehouseId: pusat.id, quantity, lineTotal, store: null }],
  });
  return { purchase, gula };
}

describe("peringatan kenaikan harga", () => {
  it("rata-rata tertimbang memakai jumlah, bukan rata-rata biasa", async () => {
    await inRollback(async (tx) => {
      const user = await contextFor(tx, SUPER_EMAIL);
      // 10 kg × 16.000 dan 2 kg × 22.000 → (160.000 + 44.000) / 12 = 17.000.
      await buy(tx, user, "2026-08-01", "10", "160000");
      const { gula } = await buy(tx, user, "2026-08-02", "2", "44000");
      const averages = await averagePurchasePrices(tx, "2026-08-03", 0, [gula.id]);
      expect(averages.get(gula.id)?.average.toString()).toBe("17000");
    });
  });

  it("pembelian yang naik lebih dari 20% ditandai di rincian dan notifikasi", async () => {
    await inRollback(async (tx) => {
      const user = await contextFor(tx, SUPER_EMAIL);
      await buy(tx, user, "2026-08-01", "5", "85000"); // 17.000/kg
      const { purchase: high } = await buy(tx, user, "2026-08-05", "5", "106250"); // 21.250/kg
      const { purchase: normal } = await buy(tx, user, "2026-08-06", "5", "90000"); // 18.000/kg

      const highDetail = await getPurchaseDetail(tx, user, high.id);
      expect(highDetail?.items[0].averagePrice).toBe("17000");
      expect(highDetail?.items[0].increase).toBeCloseTo(0.25);
      // Pembanding pembelian 6 Agustus memuat pembelian lain (termasuk 5 Agustus), bukan dirinya.
      const normalDetail = await getPurchaseDetail(tx, user, normal.id);
      expect(normalDetail?.items[0].increase).toBeNull();

      const attention = await getAttentionItems(tx, user, "2026-08-06");
      expect(attention).toContainEqual(
        expect.objectContaining({
          kind: "price_increase",
          purchaseId: high.id,
          items: [expect.objectContaining({ name: "Gula pasir" })],
        }),
      );
      expect(attention).not.toContainEqual(
        expect.objectContaining({ kind: "price_increase", purchaseId: normal.id }),
      );
      // Notifikasi hanya untuk pembelian yang dicatat 3 hari terakhir.
      const later = await getAttentionItems(
        tx,
        user,
        "2026-08-06",
        new Date(Date.now() + 4 * 24 * 60 * 60 * 1000),
      );
      expect(later).not.toContainEqual(
        expect.objectContaining({ kind: "price_increase", purchaseId: high.id }),
      );
    });
  });

  it("pembelian lebih dari 90 hari sebelumnya tidak ikut pembanding", async () => {
    await inRollback(async (tx) => {
      const user = await contextFor(tx, SUPER_EMAIL);
      await buy(tx, user, "2026-04-01", "5", "50000"); // 10.000/kg, sudah lewat 90 hari
      const { purchase } = await buy(tx, user, "2026-08-01", "5", "85000");
      const detail = await getPurchaseDetail(tx, user, purchase.id);
      expect(detail?.items[0].averagePrice).toBeNull();
      expect(detail?.items[0].increase).toBeNull();
    });
  });

  it("form pembelian menerima rata-rata sebagai pembanding, tanpa pembelian yang sedang diubah", async () => {
    await inRollback(async (tx) => {
      const user = await contextFor(tx, SUPER_EMAIL);
      await buy(tx, user, "2026-08-01", "5", "85000");
      const { purchase, gula } = await buy(tx, user, "2026-08-05", "5", "106250");
      const editing = await getPurchaseFormOptions(tx, user, "2026-08-05", purchase.id);
      expect(editing.items.find((item) => item.id === gula.id)?.averagePrice).toBe("17000");
    });
  });
});
