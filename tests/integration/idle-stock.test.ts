import { describe, expect, it } from "vitest";

import { idleLevel } from "@/lib/idle-stock";
import type { Tx } from "@/server/db";
import { getSuperStock } from "@/server/dto/stock";
import { getIdleStock } from "@/server/services/idle-stock";
import { recalculateFrom } from "@/server/services/recalc";
import { recordWaste } from "@/server/services/waste";
import { previousDateKey, todayKey, toDbDate, type DateKey } from "@/server/time";
import { addPurchaseMovement, createTestOutlet, inRollback } from "../support/db";

// Tahap 3 #13: barang tidak bergerak (lambat > 14 hari, mati > 30 hari tanpa barang keluar).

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

async function setup(tx: Tx) {
  const base = await createTestOutlet(tx);
  const { admin, outlet, gula, cup } = base;
  for (const item of [gula, cup]) {
    await addPurchaseMovement(tx, {
      userId: admin.userId,
      itemId: item.id,
      warehouseId: outlet.id,
      quantity: "10",
      date: daysAgo(40),
    });
  }
  const idleRows = async () =>
    getIdleStock(
      tx,
      base.boss,
      outlet.id,
      today,
      await getSuperStock(tx, base.boss, outlet.id, today),
    );
  return { ...base, idleRows };
}

describe("barang tidak bergerak", () => {
  it("batas lambat dan mati", () => {
    expect(idleLevel(14)).toBeNull();
    expect(idleLevel(15)).toBe("slow");
    expect(idleLevel(30)).toBe("slow");
    expect(idleLevel(31)).toBe("dead");
  });

  it("dihitung dari pemakaian terakhir; yang belum pernah keluar dari mutasi pertamanya", async () => {
    await inRollback(async (tx) => {
      const { admin, outlet, gula, cup, idleRows } = await setup(tx);
      // Gula terakhir dipakai 20 hari lalu (10 → 8 kg).
      await pastCount(tx, {
        warehouseId: outlet.id,
        itemId: gula.id,
        userId: admin.userId,
        date: daysAgo(20),
        physical: "8",
      });
      await recalculateFrom(tx, [{ warehouseId: outlet.id, itemId: gula.id }], daysAgo(40));

      const rows = await idleRows();
      expect(rows.map((row) => [row.name, row.level, row.days, row.lastOut])).toEqual([
        ["Cup uji", "dead", 40, null],
        ["Gula uji", "slow", 20, daysAgo(20)],
      ]);
      expect(rows.find((row) => row.itemId === cup.id)?.quantity).toBe("10");
    });
  });

  it("barang yang baru dipakai atau stoknya habis tidak muncul", async () => {
    await inRollback(async (tx) => {
      const { admin, outlet, gula, cup, idleRows } = await setup(tx);
      await pastCount(tx, {
        warehouseId: outlet.id,
        itemId: gula.id,
        userId: admin.userId,
        date: daysAgo(3),
        physical: "9",
      });
      await pastCount(tx, {
        warehouseId: outlet.id,
        itemId: cup.id,
        userId: admin.userId,
        date: daysAgo(35),
        physical: "0",
      });
      await recalculateFrom(
        tx,
        [
          { warehouseId: outlet.id, itemId: gula.id },
          { warehouseId: outlet.id, itemId: cup.id },
        ],
        daysAgo(40),
      );
      expect(await idleRows()).toEqual([]);
    });
  });

  it("waste tidak dihitung sebagai barang keluar", async () => {
    await inRollback(async (tx) => {
      const { admin, outlet, cup, idleRows } = await setup(tx);
      await recordWaste(tx, admin, {
        date: today,
        warehouseId: outlet.id,
        itemId: cup.id,
        quantity: "2",
        reason: "damaged",
        note: null,
      });
      const row = (await idleRows()).find((entry) => entry.itemId === cup.id);
      expect(row).toMatchObject({ level: "dead", days: 40, quantity: "8" });
    });
  });
});
