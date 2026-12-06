import { describe, expect, it } from "vitest";

import { isUnusualUsage } from "@/lib/usage-alert";
import type { Tx } from "@/server/db";
import { getCountSheet } from "@/server/dto/counts";
import { getAttentionItems } from "@/server/services/attention";
import { submitDailyCount } from "@/server/services/counts";
import { recalculateFrom } from "@/server/services/recalc";
import { averageDailyUsage } from "@/server/services/usage-stats";
import { previousDateKey, todayKey, toDbDate, type DateKey } from "@/server/time";
import { addPurchaseMovement, createTestOutlet, inRollback } from "../support/db";

// Tahap 3 #11: pemakaian hari ini dibandingkan dengan rata-rata harian 7 hari sebelumnya.

const today = todayKey();
const daysAgo = (count: number) => {
  let date: DateKey = today;
  for (let day = 0; day < count; day++) date = previousDateKey(date);
  return date;
};

// Rekap harian lampau langsung ke database (admin outlet hanya boleh hari ini dan kemarin).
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

async function history(tx: Tx, physicals: [number, string][]) {
  const base = await createTestOutlet(tx);
  const { admin, outlet, gula } = base;
  await addPurchaseMovement(tx, {
    userId: admin.userId,
    itemId: gula.id,
    warehouseId: outlet.id,
    quantity: "100",
    date: daysAgo(8),
  });
  for (const [ago, physical] of physicals) {
    await pastCount(tx, {
      warehouseId: outlet.id,
      itemId: gula.id,
      userId: admin.userId,
      date: daysAgo(ago),
      physical,
    });
  }
  await recalculateFrom(tx, [{ warehouseId: outlet.id, itemId: gula.id }], daysAgo(8));
  return base;
}

describe("pemakaian tidak wajar", () => {
  it("hanya pemakaian lebih dari 2× rata-rata yang diperingatkan", () => {
    expect(isUnusualUsage(4, 2)).toBe(false); // tepat 2×
    expect(isUnusualUsage(4.1, 2)).toBe(true);
    expect(isUnusualUsage(1, 2)).toBe(false);
    expect(isUnusualUsage(5, null)).toBe(false);
  });

  it("rata-rata 7 hari dihitung dari hari rekap, hari tanpa pemakaian dihitung 0", async () => {
    await inRollback(async (tx) => {
      // Rekap 7, 6, 5, dan 4 hari lalu: dipakai 2, 2, 2, lalu 0 → 6 kg / 4 hari = 1,5 kg.
      const { admin, outlet, gula } = await history(tx, [
        [7, "98"],
        [6, "96"],
        [5, "94"],
        [4, "94"],
      ]);
      const averages = await averageDailyUsage(tx, outlet.id, today);
      expect(averages.get(gula.id)?.toString()).toBe("1.5");
      const sheet = await getCountSheet(tx, admin, today);
      expect(sheet.items.find((row) => row.itemId === gula.id)?.typicalUsage).toBe("1.5");
    });
  });

  it("kurang dari 3 hari rekap: belum ada pembanding", async () => {
    await inRollback(async (tx) => {
      const { admin, gula } = await history(tx, [
        [7, "98"],
        [6, "96"],
      ]);
      const sheet = await getCountSheet(tx, admin, today);
      expect(sheet.items.find((row) => row.itemId === gula.id)?.typicalUsage).toBeNull();
    });
  });

  it("rekap yang tetap dikirim muncul di notifikasi Super Admin", async () => {
    await inRollback(async (tx) => {
      const { admin, boss, outlet, gula } = await history(tx, [
        [7, "98"],
        [6, "96"],
        [5, "94"],
      ]);
      // Rata-rata 2 kg; hari ini dipakai 6 kg (94 → 88).
      await submitDailyCount(tx, admin, {
        date: today,
        entries: [{ itemId: gula.id, physicalQuantity: "88" }],
      });
      const attention = await getAttentionItems(tx, boss, today);
      expect(attention).toContainEqual(
        expect.objectContaining({
          kind: "unusual_usage",
          outletId: outlet.id,
          date: today,
          items: [{ name: "Gula uji", unit: "kg", usage: "6", average: "2" }],
        }),
      );
    });
  });

  it("pemakaian yang masih wajar tidak masuk notifikasi", async () => {
    await inRollback(async (tx) => {
      const { admin, boss, outlet, gula } = await history(tx, [
        [7, "98"],
        [6, "96"],
        [5, "94"],
      ]);
      await submitDailyCount(tx, admin, {
        date: today,
        entries: [{ itemId: gula.id, physicalQuantity: "90" }],
      });
      const attention = await getAttentionItems(tx, boss, today);
      expect(attention).not.toContainEqual(
        expect.objectContaining({ kind: "unusual_usage", outletId: outlet.id }),
      );
    });
  });
});
