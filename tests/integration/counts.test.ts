import { describe, expect, it } from "vitest";

import type { Tx } from "@/server/db";
import {
  markHoliday,
  setOpeningStock,
  submitDailyCount,
  warehousesWithoutHistory,
} from "@/server/services/counts";
import { recalculateFrom } from "@/server/services/recalc";
import { cancelShipment, createShipment } from "@/server/services/shipments";
import { getStockLevels } from "@/server/services/stock";
import { previousDateKey, todayKey, toDbDate } from "@/server/time";
import { addPurchaseMovement, contextFor, inRollback, SUPER_EMAIL } from "../support/db";

const today = todayKey();
const yesterday = previousDateKey(today);

// Outlet baru khusus tes ini, lengkap dengan admin dan dua barang, supaya tidak terpengaruh
// data dari pengujian browser di database uji.
async function setup(tx: Tx) {
  const lakuu = await tx.business.findUniqueOrThrow({ where: { name: "Lakuu" } });
  const outlet = await tx.warehouse.create({
    data: { name: "Outlet uji", type: "outlet", businessId: lakuu.id },
  });
  const account = await tx.user.create({
    data: {
      name: "Admin uji",
      email: "admin.uji@example.com",
      passwordHash: "x",
      role: "outlet_admin",
    },
  });
  await tx.employee.create({
    data: {
      name: "Admin uji",
      warehouseId: outlet.id,
      position: "Barista",
      startDate: toDbDate("2026-01-01"),
      userId: account.id,
    },
  });
  const category = await tx.category.findUniqueOrThrow({ where: { name: "Bahan" } });
  const gula = await tx.item.create({
    data: { code: "UJI-C-GULA", name: "Gula uji", categoryId: category.id, unit: "kg" },
  });
  const cup = await tx.item.create({
    data: { code: "UJI-C-CUP", name: "Cup uji", categoryId: category.id, unit: "pcs" },
  });
  const pusat = await tx.warehouse.findUniqueOrThrow({ where: { name: "Pusat" } });
  await tx.warehouseItem.createMany({
    data: [gula, cup].flatMap((item) => [
      { itemId: item.id, warehouseId: outlet.id },
      { itemId: item.id, warehouseId: pusat.id },
    ]),
  });
  const admin = await contextFor(tx, account.email);
  const boss = await contextFor(tx, SUPER_EMAIL);
  return { admin, boss, outlet, pusat, gula, cup };
}

async function movementsOf(tx: Tx, warehouseId: number, itemId: number) {
  const rows = await tx.stockMovement.findMany({
    where: { warehouseId, itemId, stockCountId: { not: null } },
    orderBy: [{ date: "asc" }, { id: "asc" }],
  });
  return rows.map((row) => ({
    type: row.type,
    quantity: row.quantity.toString(),
    needsReview: row.needsReview,
  }));
}

// Hitung fisik langsung ke database untuk tanggal lama (layanan hanya menerima hari ini/kemarin).
async function addCount(
  tx: Tx,
  input: { warehouseId: number; itemId: number; date: string; physical: string; userId: number },
) {
  await tx.stockCount.create({
    data: {
      date: toDbDate(input.date),
      warehouseId: input.warehouseId,
      itemId: input.itemId,
      physicalQuantity: input.physical,
      createdById: input.userId,
    },
  });
}

describe("Cek Stok harian", () => {
  it("sisa fisik lebih kecil menjadi pemakaian, dan stok sistem sama dengan sisa fisik", async () => {
    await inRollback(async (tx) => {
      const { admin, outlet, gula } = await setup(tx);
      await addPurchaseMovement(tx, {
        userId: admin.userId,
        itemId: gula.id,
        warehouseId: outlet.id,
        quantity: "12",
        date: yesterday,
      });
      await submitDailyCount(tx, admin, {
        date: today,
        entries: [{ itemId: gula.id, physicalQuantity: "5" }],
      });
      expect(await movementsOf(tx, outlet.id, gula.id)).toEqual([
        { type: "usage", quantity: "-7", needsReview: false },
      ]);
      expect((await getStockLevels(tx, outlet.id, today)).get(gula.id)).toBe("5");
    });
  });

  it("sisa fisik lebih besar butuh konfirmasi lalu menjadi penyesuaian bertanda kuning", async () => {
    await inRollback(async (tx) => {
      const { admin, outlet, gula } = await setup(tx);
      const input = { date: today, entries: [{ itemId: gula.id, physicalQuantity: "2.5" }] };
      await expect(submitDailyCount(tx, admin, input)).rejects.toMatchObject({
        code: "CONFIRM_SURPLUS",
        details: { surplus: [expect.objectContaining({ name: "Gula uji", expected: "0" })] },
      });
      await submitDailyCount(tx, admin, { ...input, confirmSurplus: true });
      expect(await movementsOf(tx, outlet.id, gula.id)).toEqual([
        { type: "adjustment", quantity: "2.5", needsReview: true },
      ]);
    });
  });

  it("tanpa isian butuh konfirmasi tanpa perubahan, lalu terkunci", async () => {
    await inRollback(async (tx) => {
      const { admin, outlet } = await setup(tx);
      await expect(submitDailyCount(tx, admin, { date: today, entries: [] })).rejects.toMatchObject(
        { code: "CONFIRM_NO_CHANGE" },
      );
      const session = await submitDailyCount(tx, admin, {
        date: today,
        entries: [],
        confirmNoChange: true,
      });
      expect(session).toMatchObject({
        warehouseId: outlet.id,
        status: "completed",
        noChange: true,
      });
      await expect(
        submitDailyCount(tx, admin, { date: today, entries: [], confirmNoChange: true }),
      ).rejects.toMatchObject({ code: "COUNT_LOCKED" });
    });
  });

  it("hanya hari ini atau kemarin; Super Admin tidak mengirim Cek Stok outlet", async () => {
    await inRollback(async (tx) => {
      const { admin, boss } = await setup(tx);
      const twoDaysAgo = previousDateKey(yesterday);
      await expect(
        submitDailyCount(tx, admin, { date: twoDaysAgo, entries: [], confirmNoChange: true }),
      ).rejects.toMatchObject({ code: "COUNT_DATE_NOT_ALLOWED" });
      await expect(
        submitDailyCount(tx, boss, { date: today, entries: [], confirmNoChange: true }),
      ).rejects.toMatchObject({ code: "UNAUTHORIZED" });
      const late = await submitDailyCount(tx, admin, {
        date: yesterday,
        entries: [],
        confirmNoChange: true,
      });
      expect(late.status).toBe("completed");
      const log = await tx.auditLog.findFirstOrThrow({
        where: { tableName: "count_sessions", recordId: String(late.id) },
      });
      expect(log.newValues).toMatchObject({ late: true });
    });
  });

  it("barang pcs menolak sisa pecahan", async () => {
    await inRollback(async (tx) => {
      const { admin, cup } = await setup(tx);
      await expect(
        submitDailyCount(tx, admin, {
          date: today,
          entries: [{ itemId: cup.id, physicalQuantity: "2.5" }],
          confirmSurplus: true,
        }),
      ).rejects.toMatchObject({ code: "QUANTITY_MUST_BE_WHOLE" });
    });
  });

  it("isian kemarin yang dikirim setelah hari ini ikut memperbaiki pemakaian hari ini", async () => {
    await inRollback(async (tx) => {
      const { admin, outlet, gula } = await setup(tx);
      await addPurchaseMovement(tx, {
        userId: admin.userId,
        itemId: gula.id,
        warehouseId: outlet.id,
        quantity: "10",
        date: previousDateKey(yesterday),
      });
      await submitDailyCount(tx, admin, {
        date: today,
        entries: [{ itemId: gula.id, physicalQuantity: "4" }],
      });
      expect(await movementsOf(tx, outlet.id, gula.id)).toEqual([
        { type: "usage", quantity: "-6", needsReview: false },
      ]);
      await submitDailyCount(tx, admin, {
        date: yesterday,
        entries: [{ itemId: gula.id, physicalQuantity: "7" }],
      });
      // Kemarin terpakai 3, hari ini tinggal 3 (dari 7 ke 4).
      expect(await movementsOf(tx, outlet.id, gula.id)).toEqual([
        { type: "usage", quantity: "-3", needsReview: false },
        { type: "usage", quantity: "-3", needsReview: false },
      ]);
      expect((await getStockLevels(tx, outlet.id, today)).get(gula.id)).toBe("4");
    });
  });
});

describe("hitung ulang mutasi dari hitung fisik", () => {
  // Contoh di spesifikasi: sisa hari ke-3 diubah dari 6 ke 5 kg, pemakaian hari ke-3 naik 1 kg,
  // hari ke-4 turun 1 kg, hari ke-5 tidak berubah.
  it("koreksi sisa hari ke-3 hanya menggeser pemakaian hari ke-3 dan ke-4", async () => {
    await inRollback(async (tx) => {
      const { admin, outlet, gula } = await setup(tx);
      const pair = { warehouseId: outlet.id, itemId: gula.id };
      await addPurchaseMovement(tx, {
        userId: admin.userId,
        itemId: gula.id,
        warehouseId: outlet.id,
        quantity: "10",
        date: "2026-09-01",
      });
      const sisa = { "2026-09-02": "8", "2026-09-03": "6", "2026-09-04": "4", "2026-09-05": "3" };
      for (const [date, physical] of Object.entries(sisa)) {
        await addCount(tx, { ...pair, date, physical, userId: admin.userId });
      }
      await recalculateFrom(tx, [pair], "2026-09-01");
      expect((await movementsOf(tx, outlet.id, gula.id)).map((row) => row.quantity)).toEqual([
        "-2",
        "-2",
        "-2",
        "-1",
      ]);

      await tx.stockCount.updateMany({
        where: { ...pair, date: toDbDate("2026-09-03") },
        data: { physicalQuantity: "5" },
      });
      await recalculateFrom(tx, [pair], "2026-09-03");
      expect((await movementsOf(tx, outlet.id, gula.id)).map((row) => row.quantity)).toEqual([
        "-2",
        "-3",
        "-1",
        "-1",
      ]);
    });
  });

  it("pembelian mundur tanggal diserap hitung fisik pertama sesudahnya", async () => {
    await inRollback(async (tx) => {
      const { admin, outlet, gula } = await setup(tx);
      const pair = { warehouseId: outlet.id, itemId: gula.id };
      await addPurchaseMovement(tx, {
        ...pair,
        userId: admin.userId,
        quantity: "5",
        date: "2026-09-01",
      });
      await addCount(tx, { ...pair, date: "2026-09-02", physical: "4", userId: admin.userId });
      await addCount(tx, { ...pair, date: "2026-09-04", physical: "3", userId: admin.userId });
      await recalculateFrom(tx, [pair], "2026-09-01");

      // Pembelian 2 kg bertanggal 3 September baru dicatat belakangan.
      await addPurchaseMovement(tx, {
        ...pair,
        userId: admin.userId,
        quantity: "2",
        date: "2026-09-03",
      });
      await recalculateFrom(tx, [pair], "2026-09-03");
      expect((await movementsOf(tx, outlet.id, gula.id)).map((row) => row.quantity)).toEqual([
        "-1",
        "-3",
      ]);
    });
  });

  it("membatalkan pengiriman membuat pemakaian yang sudah dihitung menjadi penyesuaian kuning", async () => {
    await inRollback(async (tx) => {
      const { admin, boss, outlet, pusat, gula } = await setup(tx);
      await addPurchaseMovement(tx, {
        userId: boss.userId,
        itemId: gula.id,
        warehouseId: pusat.id,
        quantity: "20",
        date: yesterday,
      });
      const shipment = await createShipment(tx, boss, {
        date: yesterday,
        toWarehouseId: outlet.id,
        note: null,
        items: [{ itemId: gula.id, quantity: "10" }],
      });
      await submitDailyCount(tx, admin, {
        date: today,
        entries: [{ itemId: gula.id, physicalQuantity: "6" }],
      });
      expect(await movementsOf(tx, outlet.id, gula.id)).toEqual([
        { type: "usage", quantity: "-4", needsReview: false },
      ]);
      await cancelShipment(tx, boss, shipment.id, "Salah outlet");
      expect(await movementsOf(tx, outlet.id, gula.id)).toEqual([
        { type: "adjustment", quantity: "6", needsReview: true },
      ]);
    });
  });
});

describe("hari libur", () => {
  it("menandai libur mengunci Cek Stok tanggal itu dan ditolak bila sudah ada data", async () => {
    await inRollback(async (tx) => {
      const { admin, outlet } = await setup(tx);
      const session = await markHoliday(tx, admin, today);
      expect(session.status).toBe("holiday");
      await expect(
        submitDailyCount(tx, admin, { date: today, entries: [], confirmNoChange: true }),
      ).rejects.toMatchObject({ code: "COUNT_LOCKED" });

      await tx.dailyRevenue.create({
        data: {
          date: toDbDate(yesterday),
          warehouseId: outlet.id,
          source: "cash",
          amount: "100000",
          createdById: admin.userId,
        },
      });
      await expect(markHoliday(tx, admin, yesterday)).rejects.toMatchObject({
        code: "HOLIDAY_REJECTED",
      });
    });
  });
});

describe("hari libur oleh Super Admin", () => {
  it("boleh untuk outlet mana pun dan tanggal lama, tapi tidak untuk Pusat atau tanggal yang sudah terisi", async () => {
    await inRollback(async (tx) => {
      const { admin, boss, outlet, pusat } = await setup(tx);
      const lastWeek = "2026-09-10";
      const session = await markHoliday(tx, boss, lastWeek, outlet.id);
      expect(session).toMatchObject({ warehouseId: outlet.id, status: "holiday" });
      await expect(markHoliday(tx, boss, lastWeek, outlet.id)).rejects.toMatchObject({
        code: "HOLIDAY_REJECTED",
      });
      await expect(markHoliday(tx, boss, today, pusat.id)).rejects.toMatchObject({
        code: "NOT_FOUND",
      });
      // Admin outlet tetap hanya hari ini atau kemarin.
      await expect(markHoliday(tx, admin, lastWeek)).rejects.toMatchObject({
        code: "COUNT_DATE_NOT_ALLOWED",
      });
    });
  });
});

describe("stok awal go-live", () => {
  it("hanya untuk gudang tanpa riwayat, semua barang wajib diisi, sisa 0 tanpa mutasi", async () => {
    await inRollback(async (tx) => {
      const { boss, admin, outlet, gula, cup } = await setup(tx);
      expect((await warehousesWithoutHistory(tx)).map((w) => w.id)).toContain(outlet.id);
      const base = { warehouseId: outlet.id, date: today };
      await expect(setOpeningStock(tx, admin, { ...base, entries: [] })).rejects.toMatchObject({
        code: "UNAUTHORIZED",
      });
      await expect(
        setOpeningStock(tx, boss, {
          ...base,
          entries: [{ itemId: gula.id, physicalQuantity: "3" }],
        }),
      ).rejects.toMatchObject({ code: "OPENING_INCOMPLETE" });

      await setOpeningStock(tx, boss, {
        ...base,
        entries: [
          { itemId: gula.id, physicalQuantity: "3" },
          { itemId: cup.id, physicalQuantity: "0" },
        ],
      });
      const levels = await getStockLevels(tx, outlet.id, today);
      expect(levels.get(gula.id)).toBe("3");
      expect(levels.has(cup.id)).toBe(false);
      expect((await warehousesWithoutHistory(tx)).map((w) => w.id)).not.toContain(outlet.id);
      await expect(
        setOpeningStock(tx, boss, {
          ...base,
          entries: [
            { itemId: gula.id, physicalQuantity: "3" },
            { itemId: cup.id, physicalQuantity: "0" },
          ],
        }),
      ).rejects.toMatchObject({ code: "WAREHOUSE_HAS_HISTORY" });

      // Cek Stok sesudahnya memakai stok awal sebagai saldo, bukan sebagai jangkar.
      await submitDailyCount(tx, admin, {
        date: today,
        entries: [{ itemId: gula.id, physicalQuantity: "1" }],
      });
      expect(await movementsOf(tx, outlet.id, gula.id)).toEqual([
        { type: "opening_stock", quantity: "3", needsReview: false },
        { type: "usage", quantity: "-2", needsReview: false },
      ]);
    });
  });
});
