import { describe, expect, it } from "vitest";

import { getAttentionItems, getOutletAttentionItems } from "@/server/services/attention";
import { setWarehouseItems } from "@/server/services/items";
import { cancelShipment, createShipment } from "@/server/services/shipments";
import { countShoppingItems } from "@/server/services/shopping-list";
import { createStockRequest, rejectStockRequest } from "@/server/services/stock-requests";
import { todayKey, zonedDateTime } from "@/server/time";
import { addPurchaseMovement, createTestOutlet, inRollback } from "../support/db";

// Notifikasi tambahan (keputusan 3 Desember 2026). Batas hari dan jam adalah asumsi di attention.ts.

const today = todayKey();
const noon = zonedDateTime(today, "12:00");
const night = zonedDateTime(today, "21:30");

describe("notifikasi Super Admin", () => {
  it("barang Pusat di bawah minimum dan opname yang sudah lewat 30 hari", async () => {
    await inRollback(async (tx) => {
      const { boss, outlet, pusat, gula } = await createTestOutlet(tx);
      await setWarehouseItems(tx, boss, gula.id, [
        { warehouseId: pusat.id, minStock: "5", targetStock: "20" },
        { warehouseId: outlet.id, minStock: "0" },
      ]);
      // Stok awal Pusat lama, belum pernah opname.
      await tx.countSession.create({
        data: {
          date: new Date("2026-01-01T00:00:00Z"),
          warehouseId: pusat.id,
          type: "opening",
          status: "completed",
          completedById: boss.userId,
          completedAt: new Date(),
        },
      });
      const items = await getAttentionItems(tx, boss, today);
      const shoppingBefore = await countShoppingItems(tx, today);
      expect(items).toContainEqual(expect.objectContaining({ kind: "shopping_needed" }));
      expect(items).toContainEqual(
        expect.objectContaining({ kind: "stocktake_due", since: "2026-01-01" }),
      );

      // Setelah dibeli sampai di atas minimum dan diopname hari ini, keduanya hilang.
      await addPurchaseMovement(tx, {
        userId: boss.userId,
        itemId: gula.id,
        warehouseId: pusat.id,
        quantity: "20",
        date: today,
      });
      await tx.countSession.create({
        data: {
          date: new Date(`${today}T00:00:00Z`),
          warehouseId: pusat.id,
          type: "stocktake",
          status: "completed",
          completedById: boss.userId,
          completedAt: new Date(),
        },
      });
      const after = (await getAttentionItems(tx, boss, today)).map((item) => item.kind);
      expect(after).not.toContain("stocktake_due");
      // Barang Pusat lain di database uji bisa saja di bawah minimum; gula uji tidak lagi.
      expect(await countShoppingItems(tx, today)).toBe(shoppingBefore - 1);
    });
  });
});

describe("notifikasi admin outlet", () => {
  it("pengingat Cek Stok malam, stok di bawah minimum, permintaan ditolak, dan kiriman dibatalkan", async () => {
    await inRollback(async (tx) => {
      const { admin, boss, outlet, pusat, gula, cup } = await createTestOutlet(tx);
      const kinds = async (now: Date) =>
        (await getOutletAttentionItems(tx, admin, today, now)).map((item) => item.kind);

      // Pengingat Cek Stok hanya setelah pukul 21.00.
      expect(await kinds(noon)).not.toContain("own_today_report");
      expect(await kinds(night)).toContain("own_today_report");

      // Gula dan cup di bawah minimum (stok 0); setelah gula diminta, tinggal cup.
      for (const item of [gula, cup]) {
        await setWarehouseItems(tx, boss, item.id, [
          { warehouseId: pusat.id, minStock: "0" },
          { warehouseId: outlet.id, minStock: "2", targetStock: "10" },
        ]);
      }
      const low = async () =>
        (await getOutletAttentionItems(tx, admin, today, noon)).find(
          (item) => item.kind === "own_low_stock",
        );
      expect(await low()).toMatchObject({ itemCount: 2 });
      const request = await createStockRequest(tx, admin, {
        items: [{ itemId: gula.id, quantity: "8" }],
        note: null,
      });
      expect(await low()).toMatchObject({ itemCount: 1 });

      // Permintaan ditolak: kabar beserta alasannya.
      await rejectStockRequest(tx, boss, request.id, "Stok Pusat kosong");
      expect(await getOutletAttentionItems(tx, admin, today, noon)).toContainEqual(
        expect.objectContaining({ kind: "request_rejected", reason: "Stok Pusat kosong" }),
      );

      // Kiriman dibatalkan: kabar beserta alasannya.
      await addPurchaseMovement(tx, {
        userId: boss.userId,
        itemId: cup.id,
        warehouseId: pusat.id,
        quantity: "50",
        date: today,
      });
      const shipment = await createShipment(tx, boss, {
        date: today,
        toWarehouseId: outlet.id,
        note: null,
        items: [{ itemId: cup.id, quantity: "10" }],
      });
      await cancelShipment(tx, boss, shipment.id, "Salah jumlah");
      expect(await getOutletAttentionItems(tx, admin, today, noon)).toContainEqual(
        expect.objectContaining({ kind: "shipment_cancelled", reason: "Salah jumlah" }),
      );
    });
  });
});
