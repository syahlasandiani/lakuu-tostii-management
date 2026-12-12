import { describe, expect, it } from "vitest";

import type { Tx } from "@/server/db";
import { setOpeningStock, submitDailyCount } from "@/server/services/counts";
import { getStockLevels } from "@/server/services/stock";
import { cancelWaste, recordWaste } from "@/server/services/waste";
import { getWasteStock, listWaste } from "@/server/services/waste-queries";
import { previousDateKey, todayKey } from "@/server/time";
import { contextFor, createTestOutlet, inRollback, TOSTII_ADMIN_EMAIL } from "../support/db";

// Catatan waste (keputusan 3 Desember 2026): mutasi keluar jenis waste, terpisah dari pemakaian
// yang dihitung rekap stok malam.

const today = todayKey();
const yesterday = previousDateKey(today);

async function setup(tx: Tx) {
  const base = await createTestOutlet(tx);
  await setOpeningStock(tx, base.boss, {
    warehouseId: base.outlet.id,
    date: yesterday,
    entries: [
      { itemId: base.gula.id, physicalQuantity: "10" },
      { itemId: base.cup.id, physicalQuantity: "0" },
    ],
  });
  const movements = async () =>
    (
      await tx.stockMovement.findMany({
        where: {
          warehouseId: base.outlet.id,
          itemId: base.gula.id,
          date: { gte: new Date(`${today}T00:00:00Z`) },
        },
        orderBy: { type: "asc" },
        select: { type: true, quantity: true },
      })
    ).map((row) => [row.type, row.quantity.toString()]);
  return { ...base, movements };
}

describe("waste", () => {
  it("stok di form sama dengan batas server, tanpa rekap malam tanggal itu", async () => {
    await inRollback(async (tx) => {
      const { admin, boss, outlet, gula } = await setup(tx);
      await recordWaste(tx, admin, {
        date: today,
        warehouseId: outlet.id,
        itemId: gula.id,
        quantity: "2",
        reason: "spilled",
        note: null,
      });
      expect((await getWasteStock(tx, admin, outlet.id, yesterday))[gula.id]).toBe("10");
      expect((await getWasteStock(tx, admin, outlet.id, today))[gula.id]).toBe("8");
      await submitDailyCount(tx, admin, {
        date: today,
        entries: [{ itemId: gula.id, physicalQuantity: "5" }],
      });
      // Rekap malam tanggal itu tidak ikut: batas waste tetap stok sebelum rekap.
      expect((await getWasteStock(tx, boss, outlet.id, today))[gula.id]).toBe("8");
      await expect(
        recordWaste(tx, boss, {
          date: today,
          warehouseId: outlet.id,
          itemId: gula.id,
          quantity: "8.5",
          reason: "spilled",
          note: null,
        }),
      ).rejects.toMatchObject({ code: "WASTE_EXCEEDS_STOCK" });
    });
  });

  it("outlet tidak bisa membaca stok lokasi lain", async () => {
    await inRollback(async (tx) => {
      const { admin, outlet } = await setup(tx);
      await expect(getWasteStock(tx, admin, outlet.id + 100000, today)).rejects.toMatchObject({
        code: "UNAUTHORIZED",
      });
    });
  });

  it("waste outlet terpisah dari pemakaian rekap malam", async () => {
    await inRollback(async (tx) => {
      const { admin, outlet, gula, movements } = await setup(tx);
      await recordWaste(tx, admin, {
        date: today,
        warehouseId: outlet.id,
        itemId: gula.id,
        quantity: "2",
        reason: "spilled",
        note: "Tumpah saat diisi",
      });
      await submitDailyCount(tx, admin, {
        date: today,
        entries: [{ itemId: gula.id, physicalQuantity: "5" }],
      });
      // 10 − 2 waste − 5 sisa = 3 terpakai.
      expect(await movements()).toEqual([
        ["usage", "-3"],
        ["waste", "-2"],
      ]);
      expect((await getStockLevels(tx, outlet.id, today)).get(gula.id)).toBe("5");
    });
  });

  it("setelah rekap terkirim, outlet tidak bisa menambah waste; Super Admin bisa dan pemakaian dihitung ulang", async () => {
    await inRollback(async (tx) => {
      const { admin, boss, outlet, gula, movements } = await setup(tx);
      await submitDailyCount(tx, admin, {
        date: today,
        entries: [{ itemId: gula.id, physicalQuantity: "5" }],
      });
      const input = {
        date: today,
        warehouseId: outlet.id,
        itemId: gula.id,
        quantity: "1",
        reason: "expired" as const,
        note: null,
      };
      await expect(recordWaste(tx, admin, input)).rejects.toMatchObject({
        code: "WASTE_COUNT_SENT",
      });
      const record = await recordWaste(tx, boss, input);
      expect(await movements()).toEqual([
        ["usage", "-4"],
        ["waste", "-1"],
      ]);

      // Dibatalkan: catatan tetap ada, mutasinya hilang, pemakaian kembali 5.
      await cancelWaste(tx, boss, record.id, "Salah barang");
      expect(await movements()).toEqual([["usage", "-5"]]);
      const saved = await tx.wasteRecord.findUniqueOrThrow({ where: { id: record.id } });
      expect(saved.cancelReason).toBe("Salah barang");
      await expect(cancelWaste(tx, boss, record.id, "lagi")).rejects.toMatchObject({
        code: "WASTE_CANCELLED",
      });
    });
  });

  it("waste tidak boleh melebihi stok tercatat, dan admin outlet hanya untuk outletnya hari ini atau kemarin", async () => {
    await inRollback(async (tx) => {
      const { admin, outlet, pusat, gula } = await setup(tx);
      const input = {
        date: today,
        warehouseId: outlet.id,
        itemId: gula.id,
        quantity: "11",
        reason: "damaged" as const,
        note: null,
      };
      await expect(recordWaste(tx, admin, input)).rejects.toMatchObject({
        code: "WASTE_EXCEEDS_STOCK",
      });
      await expect(
        recordWaste(tx, admin, { ...input, quantity: "1", warehouseId: pusat.id }),
      ).rejects.toMatchObject({ code: "UNAUTHORIZED" });
      await expect(
        recordWaste(tx, admin, { ...input, quantity: "1", date: previousDateKey(yesterday) }),
      ).rejects.toMatchObject({ code: "COUNT_DATE_NOT_ALLOWED" });
      const other = await contextFor(tx, TOSTII_ADMIN_EMAIL);
      await expect(recordWaste(tx, other, { ...input, quantity: "1" })).rejects.toMatchObject({
        code: "UNAUTHORIZED",
      });
    });
  });

  it("daftar waste outlet tanpa nilai rupiah, Super Admin dengan nilai", async () => {
    await inRollback(async (tx) => {
      const { admin, boss, outlet, gula } = await setup(tx);
      await tx.itemPrice.create({
        data: { itemId: gula.id, pricePerUnit: "17000", effectiveFrom: new Date("2026-01-01") },
      });
      await recordWaste(tx, admin, {
        date: today,
        warehouseId: outlet.id,
        itemId: gula.id,
        quantity: "0.5",
        reason: "tester",
        note: null,
      });
      const [own] = await listWaste(tx, admin, { from: today, to: today });
      expect(own).toMatchObject({ quantity: "0.5", reason: "tester", value: null });
      const [all] = await listWaste(tx, boss, {
        warehouseId: outlet.id,
        from: today,
        to: today,
      });
      expect(all.value).toBe("8500");
    });
  });
});
