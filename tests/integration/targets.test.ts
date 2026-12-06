import { describe, expect, it } from "vitest";

import { setWarehouseItems } from "@/server/services/items";
import { getShipmentFormOptions } from "@/server/services/shipment-queries";
import { getRequestFormOptions } from "@/server/services/stock-request-queries";
import { todayKey } from "@/server/time";
import { createTestOutlet, inRollback } from "../support/db";

// Target stok outlet (keputusan 3 Desember 2026) untuk saran jumlah permintaan stok.

const today = todayKey();

describe("target stok", () => {
  it("target tidak boleh di bawah stok minimum, dan boleh dikosongkan", async () => {
    await inRollback(async (tx) => {
      const { boss, outlet, pusat, gula } = await createTestOutlet(tx);
      await expect(
        setWarehouseItems(tx, boss, gula.id, [
          { warehouseId: pusat.id, minStock: "10", targetStock: "5" },
        ]),
      ).rejects.toMatchObject({ code: "INVALID_INPUT" });
      await setWarehouseItems(tx, boss, gula.id, [
        { warehouseId: pusat.id, minStock: "10", targetStock: "40" },
        { warehouseId: outlet.id, minStock: "0", targetStock: null },
      ]);
      const rows = await tx.warehouseItem.findMany({
        where: { itemId: gula.id },
        orderBy: { warehouseId: "asc" },
      });
      expect(
        rows.map((row) => [row.minStock.toString(), row.targetStock?.toString() ?? null]),
      ).toEqual(
        expect.arrayContaining([
          ["10", "40"],
          ["0", null],
        ]),
      );
    });
  });

  it("saran jumlah permintaan outlet = target − stok, dan Super Admin melihat stok serta target outlet", async () => {
    await inRollback(async (tx) => {
      const { admin, boss, outlet, pusat, gula, cup } = await createTestOutlet(tx);
      await setWarehouseItems(tx, boss, gula.id, [
        { warehouseId: pusat.id, minStock: "0" },
        { warehouseId: outlet.id, minStock: "2", targetStock: "6" },
      ]);
      const options = await getRequestFormOptions(tx, admin, today);
      expect(options.find((item) => item.id === gula.id)).toMatchObject({
        stock: "0",
        target: "6",
        suggestion: "6",
      });
      // Tanpa target: tidak ada saran.
      expect(options.find((item) => item.id === cup.id)).toMatchObject({
        target: null,
        suggestion: null,
      });

      const shipmentOptions = await getShipmentFormOptions(tx, boss, today);
      expect(shipmentOptions.items.find((item) => item.id === gula.id)?.outlets[outlet.id]).toEqual(
        { stock: "0", target: "6" },
      );
    });
  });
});
