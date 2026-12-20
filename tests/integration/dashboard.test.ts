import { describe, expect, it } from "vitest";

import type { Tx } from "@/server/db";
import { getDashboard } from "@/server/services/dashboard-queries";
import { recalculateFrom } from "@/server/services/recalc";
import {
  monthStartKey,
  previousDateKey,
  samePeriodLastMonth,
  toDbDate,
  todayKey,
  type DateKey,
} from "@/server/time";
import { addPurchaseMovement, createTestOutlet, inRollback, pastCount } from "../support/db";

// Dashboard sebagai kesimpulan (arahan dosen 17 Desember 2026): habis per gudang, perkiraan habis,
// pergerakan bulan ini, dan kiriman di jalan.

const today = todayKey();
const daysAgo = (count: number) => {
  let date: DateKey = today;
  for (let day = 0; day < count; day++) date = previousDateKey(date);
  return date;
};

async function opening(tx: Tx, warehouseId: number, userId: number, date: DateKey) {
  await tx.countSession.create({
    data: {
      date: toDbDate(date),
      warehouseId,
      type: "opening",
      status: "completed",
      completedById: userId,
      completedAt: new Date(),
    },
  });
}

async function addItem(tx: Tx, code: string, name: string, warehouseIds: number[]) {
  const category = await tx.category.findUniqueOrThrow({ where: { name: "Bahan Kering" } });
  const item = await tx.item.create({ data: { code, name, categoryId: category.id, unit: "kg" } });
  await tx.warehouseItem.createMany({
    data: warehouseIds.map((warehouseId) => ({ itemId: item.id, warehouseId })),
  });
  return item;
}

// Pemakaian langsung ke buku mutasi (asalnya rekap harian), cukup untuk menghitung pergerakan.
async function usage(
  tx: Tx,
  input: { warehouseId: number; itemId: number; userId: number; date: DateKey; quantity: string },
) {
  const count = await tx.stockCount.create({
    data: {
      date: toDbDate(input.date),
      warehouseId: input.warehouseId,
      itemId: input.itemId,
      physicalQuantity: "0",
      createdById: input.userId,
    },
  });
  await tx.stockMovement.create({
    data: {
      date: toDbDate(input.date),
      warehouseId: input.warehouseId,
      itemId: input.itemId,
      quantity: `-${input.quantity}`,
      type: "usage",
      stockCountId: count.id,
    },
  });
}

describe("dashboard", () => {
  it("barang habis di outlet dipecah: bisa dikirim Pusat atau harus dibeli", async () => {
    await inRollback(async (tx) => {
      const { admin, boss, outlet, pusat, gula } = await createTestOutlet(tx);
      await opening(tx, outlet.id, admin.userId, daysAgo(20));
      const teh = await addItem(tx, "UJI-D-TEH", "Teh uji", [outlet.id]);
      await tx.warehouseItem.update({
        where: { itemId_warehouseId: { itemId: teh.id, warehouseId: outlet.id } },
        data: { minStock: "5" },
      });
      // Gula dan cup habis di outlet; gula masih ada di Pusat. Teh tersisa 2, di bawah minimum 5.
      await addPurchaseMovement(tx, {
        userId: boss.userId,
        itemId: gula.id,
        warehouseId: pusat.id,
        quantity: "10",
        date: daysAgo(3),
      });
      await addPurchaseMovement(tx, {
        userId: boss.userId,
        itemId: teh.id,
        warehouseId: outlet.id,
        quantity: "2",
        date: daysAgo(3),
      });

      const data = await getDashboard(tx, boss, today);
      const summary = data.stock.find((row) => row.id === outlet.id)!;
      expect(summary).toMatchObject({
        opened: true,
        out: 2,
        low: 1,
        available: 0,
        sendable: 1,
        toBuy: 1,
        // Nama barang habis disebut menurut abjad, supaya terbaca barang apa yang habis.
        outNames: ["Cup uji", "Gula uji"],
      });
      expect(data.stock.find((row) => row.central)?.sendable).toBeNull();
      // Rekap hari ini ditulis per outlet; outlet uji belum mengirim.
      expect(data.reports.find((row) => row.id === outlet.id)).toEqual({
        id: outlet.id,
        name: outlet.name,
        status: null,
      });
    });
  });

  it("gudang tanpa stok awal belum dihitung", async () => {
    await inRollback(async (tx) => {
      const { boss, outlet } = await createTestOutlet(tx);
      const data = await getDashboard(tx, boss, today, outlet.id);
      expect(data.stock.find((row) => row.id === outlet.id)).toMatchObject({
        opened: false,
        out: 0,
      });
      expect(data.detail).toMatchObject({ opened: false, runningOut: [], movement: null });
    });
  });

  it("perkiraan habis dari rata-rata 14 hari rekap, urut dari yang paling cepat habis", async () => {
    await inRollback(async (tx) => {
      const { admin, boss, outlet, gula, cup } = await createTestOutlet(tx);
      await opening(tx, outlet.id, admin.userId, daysAgo(20));
      for (const item of [gula, cup]) {
        await addPurchaseMovement(tx, {
          userId: admin.userId,
          itemId: item.id,
          warehouseId: outlet.id,
          quantity: "100",
          date: daysAgo(15),
        });
      }
      // Gula dipakai 2 kg per hari selama 8 hari rekap (sisa 84 → habis dalam 42 hari). Cup tidak
      // dipakai, jadi tanpa perkiraan dan berada di bawah gula.
      for (let ago = 8; ago >= 1; ago--) {
        await pastCount(tx, {
          warehouseId: outlet.id,
          itemId: gula.id,
          userId: admin.userId,
          date: daysAgo(ago),
          physical: String(100 - 2 * (9 - ago)),
        });
      }
      await recalculateFrom(tx, [{ warehouseId: outlet.id, itemId: gula.id }], daysAgo(15));

      const summary = (await getDashboard(tx, boss, today, outlet.id)).detail!;
      expect(summary.forecastReady).toBe(true);
      expect(summary.runningOut.map((row) => [row.name, row.daily, row.daysLeft])).toEqual([
        ["Gula uji", "2", 42],
        ["Cup uji", "0", null],
      ]);
    });
  });

  it("kurang dari 7 hari rekap: perkiraan belum ditampilkan", async () => {
    await inRollback(async (tx) => {
      const { admin, boss, outlet, gula } = await createTestOutlet(tx);
      await opening(tx, outlet.id, admin.userId, daysAgo(20));
      await addPurchaseMovement(tx, {
        userId: admin.userId,
        itemId: gula.id,
        warehouseId: outlet.id,
        quantity: "10",
        date: daysAgo(15),
      });
      for (let ago = 3; ago >= 1; ago--) {
        await pastCount(tx, {
          warehouseId: outlet.id,
          itemId: gula.id,
          userId: admin.userId,
          date: daysAgo(ago),
          physical: String(10 - (4 - ago)),
        });
      }
      await recalculateFrom(tx, [{ warehouseId: outlet.id, itemId: gula.id }], daysAgo(15));

      const summary = (await getDashboard(tx, boss, today, outlet.id)).detail!;
      expect(summary.forecastReady).toBe(false);
      expect(summary.runningOut[0]).toMatchObject({
        name: "Gula uji",
        daily: null,
        daysLeft: null,
      });
    });
  });

  it("Pusat: perkiraan dari kiriman keluar per hari sejak stok awal", async () => {
    await inRollback(async (tx) => {
      const { boss, outlet, pusat, gula } = await createTestOutlet(tx);
      await opening(tx, pusat.id, boss.userId, "2026-01-01");
      await addPurchaseMovement(tx, {
        userId: boss.userId,
        itemId: gula.id,
        warehouseId: pusat.id,
        quantity: "50",
        date: daysAgo(20),
      });
      // 28 kg dikirim dalam 14 hari → 2 kg per hari; sisa 22 → habis dalam 11 hari.
      const shipment = await tx.shipment.create({
        data: {
          date: toDbDate(daysAgo(5)),
          toWarehouseId: outlet.id,
          createdById: boss.userId,
          status: "in_transit",
          shippedAt: new Date(),
          shippedById: boss.userId,
          items: { create: { itemId: gula.id, quantity: "28" } },
        },
        include: { items: true },
      });
      await tx.stockMovement.create({
        data: {
          date: toDbDate(daysAgo(5)),
          warehouseId: pusat.id,
          itemId: gula.id,
          quantity: "-28",
          type: "shipment_out",
          shipmentItemId: shipment.items[0].id,
        },
      });

      const summary = (await getDashboard(tx, boss, today, pusat.id)).detail!;
      expect(summary.forecastReady).toBe(true);
      expect(summary.runningOut.find((row) => row.itemId === gula.id)).toMatchObject({
        daily: "2",
        daysLeft: 11,
      });
    });
  });

  it("paling sering dan paling jarang keluar bulan ini, dari banyaknya hari keluar", async () => {
    await inRollback(async (tx) => {
      const { admin, boss, outlet, gula, cup } = await createTestOutlet(tx);
      await addItem(tx, "UJI-D-TEH", "Teh uji", [outlet.id]);
      const last = samePeriodLastMonth(today);
      await opening(tx, outlet.id, admin.userId, previousDateKey(last.from));
      // Bulan lalu: gula 2, cup 4. Bulan ini: gula 3 sekali, cup di tanggal 1 dan hari ini (bila hari
      // ini bukan tanggal 1), teh tidak dipakai.
      const use = (itemId: number, date: DateKey, quantity: string) =>
        usage(tx, { warehouseId: outlet.id, itemId, userId: admin.userId, date, quantity });
      const firstDay = today === monthStartKey(today);
      await use(gula.id, last.from, "2");
      await use(cup.id, last.from, "4");
      await use(gula.id, monthStartKey(today), "3");
      await use(cup.id, monthStartKey(today), "1");
      if (!firstDay) await use(cup.id, today, "1");
      // Sesudah tanggal yang sama bulan lalu: di luar pembanding.
      if (last.to < previousDateKey(monthStartKey(today))) {
        await use(cup.id, previousDateKey(monthStartKey(today)), "9");
      }

      const movement = (await getDashboard(tx, boss, today, outlet.id)).detail?.movement;
      expect(movement).toMatchObject({ moving: 2, previousMoving: 2, idle: 1 });
      // Cup keluar lebih sering (2 hari) walau jumlahnya lebih kecil dari gula; pada tanggal 1
      // keduanya sama-sama sehari dan urutannya menurut abjad.
      expect(movement?.frequent.map(({ name, days, total }) => ({ name, days, total }))).toEqual([
        { name: "Cup uji", days: firstDay ? 1 : 2, total: firstDay ? "1" : "2" },
        { name: "Gula uji", days: 1, total: "3" },
      ]);
      // Paling jarang: barang yang tidak keluar sama sekali, tanpa yang sudah ada di daftar sering.
      expect(movement?.rare).toEqual([
        expect.objectContaining({ name: "Teh uji", days: 0, total: "0" }),
      ]);
    });
  });

  it("kiriman di jalan yang paling lama dihitung sejak diberangkatkan", async () => {
    await inRollback(async (tx) => {
      const { boss, outlet } = await createTestOutlet(tx);
      const shipment = await tx.shipment.create({
        data: {
          date: toDbDate("2026-01-02"),
          toWarehouseId: outlet.id,
          createdById: boss.userId,
          status: "in_transit",
          shippedAt: new Date("2026-01-02T03:00:00.000Z"),
          shippedById: boss.userId,
        },
      });
      const { shipments } = await getDashboard(tx, boss, "2026-01-05");
      expect(shipments.oldest).toEqual({
        id: shipment.id,
        to: "Outlet uji",
        date: "2026-01-02",
        days: 3,
      });
      expect(shipments.inTransit).toBeGreaterThanOrEqual(1);
    });
  });
});
