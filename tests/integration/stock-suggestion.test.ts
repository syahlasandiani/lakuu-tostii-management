import { describe, expect, it } from "vitest";

import { getMasterItem } from "@/server/services/master-queries";
import { recalculateFrom } from "@/server/services/recalc";
import { previousDateKey, todayKey, type DateKey } from "@/server/time";
import { addPurchaseMovement, createTestOutlet, inRollback, pastCount } from "../support/db";

// Saran stok minimum (1 hari) dan target (4 hari) dari pemakaian 14 hari terakhir, minimal 7 hari
// rekap (keputusan 6 Desember 2026).

const today = todayKey();
const daysAgo = (count: number) => {
  let date: DateKey = today;
  for (let day = 0; day < count; day++) date = previousDateKey(date);
  return date;
};

async function withRecaps(recapDays: number) {
  return async (tx: Parameters<Parameters<typeof inRollback>[0]>[0]) => {
    const base = await createTestOutlet(tx);
    const { admin, outlet, gula } = base;
    await addPurchaseMovement(tx, {
      userId: admin.userId,
      itemId: gula.id,
      warehouseId: outlet.id,
      quantity: "100",
      date: daysAgo(15),
    });
    // Dipakai 2 kg setiap hari rekap.
    for (let index = 0; index < recapDays; index++) {
      await pastCount(tx, {
        warehouseId: outlet.id,
        itemId: gula.id,
        userId: admin.userId,
        date: daysAgo(14 - index),
        physical: String(98 - 2 * index),
      });
    }
    await recalculateFrom(tx, [{ warehouseId: outlet.id, itemId: gula.id }], daysAgo(15));
    return (await getMasterItem(tx, base.boss, gula.id, today))!.suggestions.filter(
      (entry) => entry.warehouseId === outlet.id,
    );
  };
}

describe("saran stok minimum dan target", () => {
  it("rata-rata 2 kg/hari: minimum 2 kg, target 8 kg", async () => {
    await inRollback(async (tx) => {
      const suggestions = await (await withRecaps(7))(tx);
      expect(suggestions).toEqual([
        expect.objectContaining({ averageDaily: "2", minStock: "2", targetStock: "8" }),
      ]);
    });
  });

  it("kurang dari 7 hari rekap: belum ada saran", async () => {
    await inRollback(async (tx) => {
      expect(await (await withRecaps(6))(tx)).toEqual([]);
    });
  });
});
