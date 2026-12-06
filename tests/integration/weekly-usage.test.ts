import { describe, expect, it } from "vitest";

import type { Tx } from "@/server/db";
import { getWeeklyUsage } from "@/server/dto/weekly-usage";
import { recalculateFrom } from "@/server/services/recalc";
import { recordWaste } from "@/server/services/waste";
import { toDbDate, type DateKey } from "@/server/time";
import { addPurchaseMovement, createTestOutlet, inRollback } from "../support/db";

// Tahap 3 #14: pemakaian per minggu Senin–Minggu, dipotong di batas bulan.

async function pastCount(
  tx: Tx,
  input: { warehouseId: number; itemId: number; userId: number; date: DateKey; physical: string },
) {
  await tx.countSession.create({
    data: {
      date: toDbDate(input.date),
      warehouseId: input.warehouseId,
      type: "daily",
      status: "completed",
      completedById: input.userId,
      completedAt: new Date(),
    },
  });
  await tx.stockCount.create({
    data: {
      date: toDbDate(input.date),
      warehouseId: input.warehouseId,
      itemId: input.itemId,
      type: "daily",
      physicalQuantity: input.physical,
      createdById: input.userId,
    },
  });
}

describe("pemakaian mingguan", () => {
  it("November 2026: enam minggu, nilai dari harga rata-rata", async () => {
    await inRollback(async (tx) => {
      const { admin, boss, outlet, gula } = await createTestOutlet(tx);
      await tx.itemPrice.create({
        data: {
          itemId: gula.id,
          pricePerUnit: "10000",
          effectiveFrom: new Date("2026-10-01T00:00:00.000Z"),
        },
      });
      await addPurchaseMovement(tx, {
        userId: admin.userId,
        itemId: gula.id,
        warehouseId: outlet.id,
        quantity: "100",
        date: "2026-10-31",
      });
      // Dipakai 2 (Minggu 1 Nov), 1 + 2 (Senin 2 dan Minggu 8 Nov), lalu sisa 90 pada Senin 30 Nov.
      for (const [date, physical] of [
        ["2026-11-01", "98"],
        ["2026-11-02", "97"],
        ["2026-11-08", "95"],
        ["2026-11-30", "90"],
      ]) {
        await pastCount(tx, {
          warehouseId: outlet.id,
          itemId: gula.id,
          userId: admin.userId,
          date,
          physical,
        });
      }
      await recalculateFrom(tx, [{ warehouseId: outlet.id, itemId: gula.id }], "2026-10-31");
      // Waste 1 kg tidak termasuk pemakaian: pemakaian 30 Nov = 95 − 1 − 90 = 4.
      await recordWaste(tx, boss, {
        date: "2026-11-10",
        warehouseId: outlet.id,
        itemId: gula.id,
        quantity: "1",
        reason: "spilled",
        note: null,
      });

      const result = await getWeeklyUsage(tx, boss, outlet.id, "2026-11-01", "2026-11-30");
      expect(result.weeks.map((week) => `${week.from}..${week.to}`)).toEqual([
        "2026-11-01..2026-11-01",
        "2026-11-02..2026-11-08",
        "2026-11-09..2026-11-15",
        "2026-11-16..2026-11-22",
        "2026-11-23..2026-11-29",
        "2026-11-30..2026-11-30",
      ]);
      expect(result.rows).toEqual([
        expect.objectContaining({
          itemId: gula.id,
          usage: ["2", "3", "0", "0", "0", "4"],
          values: ["20000", "30000", null, null, null, "40000"],
          total: "9",
          totalValue: "90000",
        }),
      ]);
    });
  });

  it("tanpa pemakaian: tidak ada baris", async () => {
    await inRollback(async (tx) => {
      const { boss, outlet } = await createTestOutlet(tx);
      const result = await getWeeklyUsage(tx, boss, outlet.id, "2026-11-01", "2026-11-30");
      expect(result.weeks).toHaveLength(6);
      expect(result.rows).toEqual([]);
    });
  });
});
