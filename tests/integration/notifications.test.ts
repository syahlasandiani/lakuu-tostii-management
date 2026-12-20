import { describe, expect, it } from "vitest";

import { getAttentionItems, getOutletAttentionItems } from "@/server/services/attention";
import { setWarehouseItems } from "@/server/services/items";
import { correctDailyCount, submitDailyCount } from "@/server/services/counts";
import { cancelShipment, createShipment, dispatchShipment } from "@/server/services/shipments";
import { countCentralLowStock } from "@/server/services/central-low-stock";
import { createStockRequest, rejectStockRequest } from "@/server/services/stock-requests";
import { previousDateKey, todayKey, zonedDateTime } from "@/server/time";
import {
  addPurchaseMovement,
  createTestOutlet,
  inRollback,
  receiveSent,
  SIGNED_DISPATCH,
} from "../support/db";

// Notifikasi tambahan (keputusan 3 Desember 2026). Batas hari dan jam adalah asumsi di attention.ts.

const today = todayKey();
const noon = zonedDateTime(today, "12:00");
const night = zonedDateTime(today, "21:30");

describe("notifikasi Super Admin", () => {
  it("barang Pusat di bawah minimum", async () => {
    await inRollback(async (tx) => {
      const { boss, outlet, pusat, gula } = await createTestOutlet(tx);
      await setWarehouseItems(tx, boss, gula.id, [
        { warehouseId: pusat.id, minStock: "5", targetStock: "20" },
        { warehouseId: outlet.id, minStock: "0" },
      ]);
      const items = await getAttentionItems(tx, boss, today);
      const shoppingBefore = (await countCentralLowStock(tx, today)).count;
      expect(items).toContainEqual(expect.objectContaining({ kind: "shopping_needed" }));

      // Setelah dibeli sampai di atas minimum, gula uji tidak lagi dihitung.
      await addPurchaseMovement(tx, {
        userId: boss.userId,
        itemId: gula.id,
        warehouseId: pusat.id,
        quantity: "20",
        date: today,
      });
      // Barang Pusat lain di database uji bisa saja di bawah minimum; gula uji tidak lagi.
      expect((await countCentralLowStock(tx, today)).count).toBe(shoppingBefore - 1);
    });
  });

  // Opname Pusat bulanan (client, 6 Desember 2026): diingatkan mulai tanggal 25 bila bulan itu
  // belum ada opname. Memakai bulan yang belum tersentuh data pengujian lain.
  it("opname bulanan diingatkan mulai tanggal 25 sampai bulan itu diopname", async () => {
    await inRollback(async (tx) => {
      const { boss, pusat } = await createTestOutlet(tx);
      const session = (type: "opening" | "stocktake", date: string) =>
        tx.countSession.create({
          data: {
            date: new Date(`${date}T00:00:00Z`),
            warehouseId: pusat.id,
            type,
            status: "completed",
            completedById: boss.userId,
            completedAt: new Date(),
          },
        });
      const due = async (date: string) =>
        (await getAttentionItems(tx, boss, date)).find((item) => item.kind === "stocktake_due");

      // Pengingat baru ada setelah stok awal Pusat tercatat.
      const opening = await tx.countSession.findFirst({
        where: { type: "opening", warehouseId: pusat.id },
      });
      if (!opening) await session("opening", "2031-01-01");
      await session("stocktake", "2031-02-27");
      // Tanggal 24 belum diingatkan; tanggal 25 diingatkan karena Maret belum diopname.
      expect(await due("2031-03-24")).toBeUndefined();
      expect(await due("2031-03-25")).toMatchObject({ month: "2031-03", last: "2031-02-27" });
      // Setelah opname tanggal 28, pengingat hilang sampai tanggal 25 bulan berikutnya.
      await session("stocktake", "2031-03-28");
      expect(await due("2031-03-29")).toBeUndefined();
      expect(await due("2031-04-25")).toMatchObject({ month: "2031-04", last: "2031-03-28" });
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

describe("kabar kegiatan penting dan pengingat Diterima (keputusan 18 Desember 2026)", () => {
  const morning = (clock: string) => zonedDateTime(today, clock);

  it("disiapkan, permintaan disetujui, dikirim, dan pengingat mulai 08.00 besok paginya", async () => {
    await inRollback(async (tx) => {
      const { admin, boss, outlet, pusat, gula, cup } = await createTestOutlet(tx);
      const outletKinds = async (now = noon) =>
        (await getOutletAttentionItems(tx, admin, today, now)).map((item) => item.kind);
      for (const item of [gula, cup]) {
        await addPurchaseMovement(tx, {
          userId: boss.userId,
          itemId: item.id,
          warehouseId: pusat.id,
          quantity: "50",
          date: today,
        });
      }

      // Kiriman biasa disiapkan: kabar untuk outlet.
      const plain = await createShipment(tx, boss, {
        date: today,
        toWarehouseId: outlet.id,
        note: null,
        items: [{ itemId: cup.id, quantity: "5" }],
      });
      expect(await getOutletAttentionItems(tx, admin, today, noon)).toContainEqual(
        expect.objectContaining({ kind: "shipment_prepared", shipmentId: plain.id }),
      );

      // Permintaan disetujui: satu kabar yang menyebut kirimannya, tanpa kabar disiapkan ganda.
      const request = await createStockRequest(tx, admin, {
        items: [{ itemId: gula.id, quantity: "4" }],
        note: null,
      });
      const fromRequest = await createShipment(
        tx,
        boss,
        {
          date: today,
          toWarehouseId: outlet.id,
          note: null,
          items: [{ itemId: gula.id, quantity: "4" }],
        },
        { requestId: request.id },
      );
      const items = await getOutletAttentionItems(tx, admin, today, noon);
      expect(items).toContainEqual(
        expect.objectContaining({ kind: "request_approved", requestId: request.id }),
      );
      expect(items).not.toContainEqual(
        expect.objectContaining({ kind: "shipment_prepared", shipmentId: fromRequest.id }),
      );

      // Dikirim hari ini: outlet diberi tahu, belum pengingat; Super Admin belum diingatkan.
      await dispatchShipment(tx, boss, plain.id, SIGNED_DISPATCH);
      expect(await getOutletAttentionItems(tx, admin, today, noon)).toContainEqual(
        expect.objectContaining({ kind: "incoming_shipment", shipmentId: plain.id, late: false }),
      );
      expect((await getAttentionItems(tx, boss, today, noon)).map((i) => i.kind)).not.toContain(
        "shipment_pending",
      );

      // Dikirim kemarin: sebelum pukul 08.00 belum diingatkan, sesudahnya diingatkan.
      await tx.shipment.update({
        where: { id: plain.id },
        data: { shippedAt: zonedDateTime(previousDateKey(today), "15:00") },
      });
      expect(await getOutletAttentionItems(tx, admin, today, morning("07:30"))).toContainEqual(
        expect.objectContaining({ kind: "incoming_shipment", late: false }),
      );
      expect(await getOutletAttentionItems(tx, admin, today, morning("08:00"))).toContainEqual(
        expect.objectContaining({ kind: "incoming_shipment", late: true }),
      );
      expect(await getAttentionItems(tx, boss, today, morning("07:30"))).not.toContainEqual(
        expect.objectContaining({ kind: "shipment_pending", shipmentId: plain.id }),
      );
      expect(await getAttentionItems(tx, boss, today, morning("08:00"))).toContainEqual(
        expect.objectContaining({ kind: "shipment_pending", shipmentId: plain.id }),
      );

      // Diterima: kabar untuk Super Admin, pengingat hilang.
      await receiveSent(tx, admin, plain.id, {
        items: [{ itemId: cup.id, receivedQuantity: "5" }],
        note: null,
      });
      const boss9 = await getAttentionItems(tx, boss, today, morning("09:00"));
      expect(boss9).toContainEqual(
        expect.objectContaining({ kind: "shipment_received", shipmentId: plain.id, short: false }),
      );
      expect(boss9).not.toContainEqual(
        expect.objectContaining({ kind: "shipment_pending", shipmentId: plain.id }),
      );
      expect(await outletKinds()).not.toContain("incoming_shipment");
    });
  });

  it("rekap masuk untuk Super Admin, koreksi rekap untuk outlet", async () => {
    await inRollback(async (tx) => {
      const { admin, boss, outlet, gula, cup } = await createTestOutlet(tx);
      await submitDailyCount(tx, admin, {
        date: today,
        entries: [
          { itemId: gula.id, physicalQuantity: "0" },
          { itemId: cup.id, physicalQuantity: "0" },
        ],
      });
      expect(await getAttentionItems(tx, boss, today, noon)).toContainEqual(
        expect.objectContaining({ kind: "report_in", outletId: outlet.id, date: today }),
      );

      await correctDailyCount(tx, boss, {
        warehouseId: outlet.id,
        date: today,
        entries: [{ itemId: gula.id, physicalQuantity: "0.5" }],
        reason: "Salah hitung",
      });
      expect(await getOutletAttentionItems(tx, admin, today, noon)).toContainEqual(
        expect.objectContaining({
          kind: "count_corrected",
          date: today,
          itemCount: 1,
          reason: "Salah hitung",
        }),
      );
    });
  });
});
