import { describe, expect, it } from "vitest";

import type { Tx } from "@/server/db";
import { getDeliveryTimes } from "@/server/services/shipment-queries";
import { cancelShipment, createShipment } from "@/server/services/shipments";
import { addPurchaseMovement, createTestOutlet, inRollback, receiveSent } from "../support/db";

// Tahap 3 #12: rata-rata waktu pengiriman per outlet per bulan.

const at = (text: string) => new Date(`${text}+07:00`);

async function setup(tx: Tx) {
  const base = await createTestOutlet(tx);
  await addPurchaseMovement(tx, {
    userId: base.boss.userId,
    itemId: base.gula.id,
    warehouseId: base.pusat.id,
    quantity: "100",
    date: "2026-03-01",
  });
  // Kiriman diterima dengan jam kirim, jam terima, dan (bila ada) jam permintaan yang ditentukan.
  const delivered = async (
    date: string,
    times: { requested?: string; shipped: string; received: string },
  ) => {
    const shipment = await createShipment(tx, base.boss, {
      date,
      toWarehouseId: base.outlet.id,
      note: null,
      items: [{ itemId: base.gula.id, quantity: "1" }],
    });
    await receiveSent(tx, base.admin, shipment.id, {
      items: [{ itemId: base.gula.id, receivedQuantity: "1" }],
      note: null,
    });
    await tx.shipment.update({
      where: { id: shipment.id },
      data: { shippedAt: at(times.shipped), receivedAt: at(times.received) },
    });
    if (times.requested) {
      await tx.stockRequest.create({
        data: {
          warehouseId: base.outlet.id,
          requestedById: base.admin.userId,
          status: "approved",
          decidedById: base.boss.userId,
          decidedAt: at(times.shipped),
          shipmentId: shipment.id,
          createdAt: at(times.requested),
        },
      });
    }
    return shipment;
  };
  const timesOf = async (from: string, to: string) =>
    (await getDeliveryTimes(tx, base.boss, { from, to, toWarehouseId: base.outlet.id }))[0];
  return { ...base, delivered, timesOf };
}

describe("rata-rata waktu pengiriman", () => {
  it("dikirim → diterima dan diminta → diterima dirata-ratakan per outlet", async () => {
    await inRollback(async (tx) => {
      const { delivered, timesOf, outlet } = await setup(tx);
      // 1 jam dan 3 jam → rata-rata 2 jam.
      await delivered("2026-03-02", { shipped: "2026-03-02T09:00", received: "2026-03-02T10:00" });
      // Dari permintaan: diminta kemarin sore, diterima 26 jam kemudian.
      await delivered("2026-03-05", {
        requested: "2026-03-04T08:00",
        shipped: "2026-03-05T07:00",
        received: "2026-03-05T10:00",
      });
      expect(await timesOf("2026-03-01", "2026-03-31")).toEqual({
        outletId: outlet.id,
        outletName: "Outlet uji",
        shipped: { minutes: 120, count: 2 },
        requested: { minutes: 26 * 60, count: 1 },
      });
    });
  });

  it("kiriman bulan lain, belum diterima, dan dibatalkan tidak dihitung", async () => {
    await inRollback(async (tx) => {
      const { delivered, timesOf, boss, outlet, gula } = await setup(tx);
      await delivered("2026-03-02", { shipped: "2026-03-02T09:00", received: "2026-03-02T10:00" });
      await delivered("2026-04-01", { shipped: "2026-04-01T09:00", received: "2026-04-01T19:00" });
      // Masih disiapkan (belum diterima).
      await createShipment(tx, boss, {
        date: "2026-03-03",
        toWarehouseId: outlet.id,
        note: null,
        items: [{ itemId: gula.id, quantity: "1" }],
      });
      const cancelled = await createShipment(tx, boss, {
        date: "2026-03-04",
        toWarehouseId: outlet.id,
        note: null,
        items: [{ itemId: gula.id, quantity: "1" }],
      });
      await cancelShipment(tx, boss, cancelled.id, "Salah tujuan");
      expect((await timesOf("2026-03-01", "2026-03-31"))?.shipped).toEqual({
        minutes: 60,
        count: 1,
      });
      expect((await timesOf("2026-03-01", "2026-03-31"))?.requested).toBeNull();
    });
  });

  it("bulan tanpa kiriman diterima: tidak ada baris", async () => {
    await inRollback(async (tx) => {
      const { timesOf } = await setup(tx);
      expect(await timesOf("2026-03-01", "2026-03-31")).toBeUndefined();
    });
  });
});
