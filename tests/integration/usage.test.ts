import { describe, expect, it } from "vitest";

import { getStockUsage } from "@/server/dto/stock";
import { submitDailyCount } from "@/server/services/counts";
import { recalculateFrom } from "@/server/services/recalc";
import { previousDateKey, todayKey } from "@/server/time";
import { addPurchaseMovement, createTestOutlet, inRollback } from "../support/db";

const today = todayKey();
const yesterday = previousDateKey(today);
const twoDaysAgo = previousDateKey(yesterday);

describe("Laporan pemakaian", () => {
  it("menjumlah pemakaian dan penyesuaian per barang beserta jumlah hari rekap", async () => {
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

      const report = await getStockUsage(tx, boss, outlet.id, twoDaysAgo, today);
      expect(report.countDays).toBe(2);
      expect(report.rows.find((row) => row.itemId === gula.id)).toMatchObject({
        usage: "6",
        adjustment: "0",
        needsReview: 0,
      });
      expect(report.rows.find((row) => row.itemId === cup.id)).toMatchObject({
        usage: "0",
        adjustment: "5",
        needsReview: 1,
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

      const report = await getStockUsage(tx, boss, outlet.id, twoDaysAgo, today);
      expect(report.rows.find((row) => row.itemId === gula.id)?.usage).toBe("4");
    });
  });

  it("hanya untuk Super Admin", async () => {
    await inRollback(async (tx) => {
      const { admin, outlet } = await createTestOutlet(tx);
      await expect(getStockUsage(tx, admin, outlet.id, today, today)).rejects.toThrow();
    });
  });
});
