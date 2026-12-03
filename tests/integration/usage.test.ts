import { describe, expect, it } from "vitest";

import { getStockCard, getStockCardSummary } from "@/server/dto/stock-card";
import { submitDailyCount } from "@/server/services/counts";
import { recalculateFrom } from "@/server/services/recalc";
import { previousDateKey, todayKey } from "@/server/time";
import { addPurchaseMovement, createTestOutlet, inRollback } from "../support/db";

const today = todayKey();
const yesterday = previousDateKey(today);
const twoDaysAgo = previousDateKey(yesterday);

// Menu Pemakaian berbentuk kartu stok: pemakaian dan penyesuaian dari rekap harian tampil sebagai
// mutasi per tanggal, dan masuk ke total keluar atau masuk di ringkasan.
describe("Pemakaian (kartu stok)", () => {
  it("pemakaian dari rekap tercatat per tanggal; sisa lebih banyak menjadi penyesuaian", async () => {
    await inRollback(async (tx) => {
      const { admin, boss, outlet, gula, cup } = await createTestOutlet(tx);
      await addPurchaseMovement(tx, {
        userId: admin.userId,
        itemId: gula.id,
        warehouseId: outlet.id,
        quantity: "10",
        date: twoDaysAgo,
      });
      // Kemarin sisa 7 (terpakai 3), hari ini sisa 4 (terpakai 3), cup lebih dari catatan.
      await submitDailyCount(tx, admin, {
        date: yesterday,
        entries: [{ itemId: gula.id, physicalQuantity: "7" }],
      });
      await submitDailyCount(tx, admin, {
        date: today,
        entries: [
          { itemId: gula.id, physicalQuantity: "4" },
          { itemId: cup.id, physicalQuantity: "5" },
        ],
        confirmSurplus: true,
      });

      const gulaCard = await getStockCard(tx, boss, outlet.id, gula.id, twoDaysAgo, today);
      expect(
        gulaCard!.entries.map((entry) => [entry.label, entry.in, entry.out, entry.balance]),
      ).toEqual([
        ["Pembelian", "10", null, "10"],
        ["Pemakaian (rekap stok)", null, "3", "7"],
        ["Pemakaian (rekap stok)", null, "3", "4"],
      ]);

      const summary = await getStockCardSummary(tx, boss, outlet.id, twoDaysAgo, today);
      expect(summary.find((row) => row.itemId === gula.id)).toMatchObject({
        opening: "0",
        in: "10",
        out: "6",
        closing: "4",
      });
      expect(summary.find((row) => row.itemId === cup.id)).toMatchObject({
        in: "5",
        out: "0",
        closing: "5",
      });
      const cupCard = await getStockCard(tx, boss, outlet.id, cup.id, twoDaysAgo, today);
      expect(cupCard!.entries[0]).toMatchObject({
        type: "adjustment",
        label: "Penyesuaian, sisa lebih banyak (rekap stok)",
        in: "5",
      });
    });
  });

  it("pemakaian ikut berubah setelah pembelian bertanggal mundur", async () => {
    await inRollback(async (tx) => {
      const { admin, boss, outlet, gula } = await createTestOutlet(tx);
      await addPurchaseMovement(tx, {
        userId: admin.userId,
        itemId: gula.id,
        warehouseId: outlet.id,
        quantity: "5",
        date: twoDaysAgo,
      });
      await submitDailyCount(tx, admin, {
        date: today,
        entries: [{ itemId: gula.id, physicalQuantity: "3" }],
      });
      // Pembelian 2 kg kemarin baru dicatat setelah rekap hari ini: pemakaian 2 menjadi 4.
      await addPurchaseMovement(tx, {
        userId: admin.userId,
        itemId: gula.id,
        warehouseId: outlet.id,
        quantity: "2",
        date: yesterday,
      });
      await recalculateFrom(tx, [{ warehouseId: outlet.id, itemId: gula.id }], yesterday);

      const card = await getStockCard(tx, boss, outlet.id, gula.id, twoDaysAgo, today);
      expect(card!.entries.find((entry) => entry.type === "usage")?.out).toBe("4");
      expect(card!.closing).toBe("3");
    });
  });
});
