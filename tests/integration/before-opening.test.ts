import { describe, expect, it } from "vitest";

import { setOpeningStock, submitDailyCount, correctDailyCount } from "@/server/services/counts";
import { createShipment } from "@/server/services/shipments";
import { previousDateKey, todayKey } from "@/server/time";
import { createTestOutlet, inRollback } from "../support/db";

const today = todayKey();
const yesterday = previousDateKey(today);

// Stok dihitung mulai stok awal; mutasi bertanggal sebelumnya akan tertelan, jadi ditolak.
describe("mutasi sebelum stok awal", () => {
  it("rekap stok, koreksi, dan pengiriman sebelum tanggal stok awal ditolak", async () => {
    await inRollback(async (tx) => {
      const { admin, boss, outlet, gula, cup } = await createTestOutlet(tx);
      await setOpeningStock(tx, boss, {
        warehouseId: outlet.id,
        date: today,
        entries: [
          { itemId: gula.id, physicalQuantity: "3" },
          { itemId: cup.id, physicalQuantity: "0" },
        ],
      });
      await expect(
        submitDailyCount(tx, admin, {
          date: yesterday,
          entries: [{ itemId: gula.id, physicalQuantity: "2" }],
        }),
      ).rejects.toMatchObject({ code: "BEFORE_OPENING" });
      await expect(
        correctDailyCount(tx, boss, {
          warehouseId: outlet.id,
          date: yesterday,
          entries: [{ itemId: gula.id, physicalQuantity: "2" }],
          reason: "Uji",
        }),
      ).rejects.toMatchObject({ code: "BEFORE_OPENING" });
      await expect(
        createShipment(tx, boss, {
          date: yesterday,
          toWarehouseId: outlet.id,
          note: null,
          items: [{ itemId: gula.id, quantity: "1" }],
        }),
      ).rejects.toMatchObject({ code: "BEFORE_OPENING" });
    });
  });
});
