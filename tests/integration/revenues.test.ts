import { describe, expect, it } from "vitest";

import type { Tx } from "@/server/db";
import { getRevenueRecap, getRevenueSheet } from "@/server/dto/revenues";
import {
  correctDailyCount,
  listPendingAdjustments,
  markHoliday,
  reviewAdjustment,
  submitDailyCount,
} from "@/server/services/counts";
import { getDashboard } from "@/server/services/dashboard-queries";
import { correctDailyRevenue, submitDailyRevenue } from "@/server/services/revenues";
import { getStockLevels } from "@/server/services/stock";
import { previousDateKey, todayKey, toDbDate } from "@/server/time";
import { addPurchaseMovement, createTestOutlet, inRollback } from "../support/db";

const today = todayKey();
const yesterday = previousDateKey(today);

async function usageOf(tx: Tx, warehouseId: number, itemId: number) {
  const rows = await tx.stockMovement.findMany({
    where: { warehouseId, itemId, stockCountId: { not: null } },
    orderBy: [{ date: "asc" }, { id: "asc" }],
  });
  return rows.map((row) => `${row.type} ${row.quantity.toString()}`);
}

describe("pemasukan harian", () => {
  it("tunai dan QRIS dikirim sekali, total otomatis, lalu terkunci", async () => {
    await inRollback(async (tx) => {
      const { admin } = await createTestOutlet(tx);
      await submitDailyRevenue(tx, admin, {
        date: today,
        amounts: { cash: "850000", qris: "420000", gofood: "0", grabfood: "0", shopeefood: "0" },
      });
      const sheet = await getRevenueSheet(tx, admin, today);
      expect(sheet.status).toBe("submitted");
      expect(sheet.submitted).toMatchObject({
        cash: "850000",
        qris: "420000",
        gofood: "0",
        grabfood: "0",
        shopeefood: "0",
        total: "1270000",
      });
      await expect(
        submitDailyRevenue(tx, admin, {
          date: today,
          amounts: { cash: "1", qris: "0", gofood: "0", grabfood: "0", shopeefood: "0" },
        }),
      ).rejects.toMatchObject({
        code: "REVENUE_LOCKED",
        message: expect.stringMatching(
          /^Laporan pemasukan tanggal ini sudah dikirim oleh .+ pukul /,
        ),
      });
    });
  });

  it("total Rp0 butuh konfirmasi; nominal harus rupiah bulat", async () => {
    await inRollback(async (tx) => {
      const { admin } = await createTestOutlet(tx);
      const zero = {
        date: yesterday,
        amounts: { cash: "0", qris: "0", gofood: "0", grabfood: "0", shopeefood: "0" },
      };
      await expect(submitDailyRevenue(tx, admin, zero)).rejects.toMatchObject({
        code: "CONFIRM_ZERO_REVENUE",
      });
      await expect(
        submitDailyRevenue(tx, admin, {
          date: today,
          amounts: { cash: "12.5", qris: "0", gofood: "0", grabfood: "0", shopeefood: "0" },
        }),
      ).rejects.toMatchObject({ code: "INVALID_AMOUNT" });
      await submitDailyRevenue(tx, admin, { ...zero, confirmZero: true });
      const log = await tx.auditLog.findFirstOrThrow({
        where: { tableName: "daily_revenues", action: "create" },
        orderBy: { id: "desc" },
      });
      expect(log.reason).toBe("Isian terlambat (H-1)");
    });
  });

  it("pemasukan pada tanggal libur butuh konfirmasi batal libur; tanggal lama hanya lewat Super Admin", async () => {
    await inRollback(async (tx) => {
      const { admin, outlet } = await createTestOutlet(tx);
      await markHoliday(tx, admin, today);
      await expect(
        submitDailyRevenue(tx, admin, {
          date: today,
          amounts: { cash: "1000", qris: "0", gofood: "0", grabfood: "0", shopeefood: "0" },
        }),
      ).rejects.toMatchObject({ code: "CONFIRM_CANCEL_HOLIDAY" });
      await submitDailyRevenue(tx, admin, {
        date: today,
        amounts: { cash: "1000", qris: "0", gofood: "0", grabfood: "0", shopeefood: "0" },
        confirmCancelHoliday: true,
      });
      expect(
        await tx.countSession.count({
          where: { warehouseId: outlet.id, date: toDbDate(today), status: "holiday" },
        }),
      ).toBe(0);
      await expect(
        submitDailyRevenue(tx, admin, {
          date: previousDateKey(yesterday),
          amounts: { cash: "1000", qris: "0", gofood: "0", grabfood: "0", shopeefood: "0" },
        }),
      ).rejects.toMatchObject({ code: "COUNT_DATE_NOT_ALLOWED" });
    });
  });

  it("koreksi Super Admin wajib alasan, mencatat nilai lama, dan diam bila tidak berubah", async () => {
    await inRollback(async (tx) => {
      const { admin, boss, outlet } = await createTestOutlet(tx);
      await submitDailyRevenue(tx, admin, {
        date: today,
        amounts: { cash: "100000", qris: "200000", gofood: "0", grabfood: "0", shopeefood: "0" },
      });
      const input = {
        warehouseId: outlet.id,
        date: today,
        amounts: { cash: "150000", qris: "200000", gofood: "0", grabfood: "0", shopeefood: "0" },
      };
      await expect(correctDailyRevenue(tx, boss, { ...input, reason: "" })).rejects.toMatchObject({
        code: "REASON_REQUIRED",
      });
      await expect(
        correctDailyRevenue(tx, admin, { ...input, reason: "salah ketik" }),
      ).rejects.toMatchObject({ code: "UNAUTHORIZED" });
      expect(await correctDailyRevenue(tx, boss, { ...input, reason: "salah ketik" })).toBe(true);
      const log = await tx.auditLog.findFirstOrThrow({
        where: { tableName: "daily_revenues", action: "update" },
        orderBy: { id: "desc" },
      });
      expect(log).toMatchObject({
        oldValues: { cash: "100000", qris: "200000" },
        newValues: { cash: "150000", qris: "200000" },
        reason: "salah ketik",
      });
      expect(await correctDailyRevenue(tx, boss, { ...input, reason: "ulang" })).toBe(false);

      const recap = await getRevenueRecap(tx, boss, outlet.id, { from: yesterday, to: today });
      expect(recap.days.map((day) => day.status)).toEqual(["open", "submitted"]);
      expect(recap.totals).toEqual({
        cash: "150000",
        qris: "200000",
        gofood: "0",
        grabfood: "0",
        shopeefood: "0",
        total: "350000",
      });
    });
  });
});

describe("koreksi Cek Stok oleh Super Admin", () => {
  it("mengubah sisa, menghitung ulang, dan bisa mengisi tanggal yang belum dikirim", async () => {
    await inRollback(async (tx) => {
      const { admin, boss, outlet, gula } = await createTestOutlet(tx);
      await addPurchaseMovement(tx, {
        userId: boss.userId,
        itemId: gula.id,
        warehouseId: outlet.id,
        quantity: "10",
        date: previousDateKey(yesterday),
      });
      await submitDailyCount(tx, admin, {
        date: today,
        entries: [{ itemId: gula.id, physicalQuantity: "4" }],
      });
      expect(await usageOf(tx, outlet.id, gula.id)).toEqual(["usage -6"]);

      // Kemarin tidak dikirim outlet; Super Admin mengisinya belakangan.
      await correctDailyCount(tx, boss, {
        warehouseId: outlet.id,
        date: yesterday,
        entries: [{ itemId: gula.id, physicalQuantity: "8" }],
        reason: "Laporan kemarin lewat WhatsApp",
      });
      expect(await usageOf(tx, outlet.id, gula.id)).toEqual(["usage -2", "usage -4"]);

      // Sisa hari ini ternyata 5, bukan 4.
      await correctDailyCount(tx, boss, {
        warehouseId: outlet.id,
        date: today,
        entries: [{ itemId: gula.id, physicalQuantity: "5" }],
        reason: "Salah hitung",
      });
      expect(await usageOf(tx, outlet.id, gula.id)).toEqual(["usage -2", "usage -3"]);
      expect((await getStockLevels(tx, outlet.id, today)).get(gula.id)).toBe("5");

      // Menghapus hitungan hari ini: barang dianggap tidak berubah.
      await correctDailyCount(tx, boss, {
        warehouseId: outlet.id,
        date: today,
        entries: [{ itemId: gula.id, physicalQuantity: null }],
        reason: "Barang tidak dihitung",
      });
      expect(await usageOf(tx, outlet.id, gula.id)).toEqual(["usage -2"]);
      await expect(
        correctDailyCount(tx, boss, {
          warehouseId: outlet.id,
          date: today,
          entries: [],
          reason: "",
        }),
      ).rejects.toMatchObject({ code: "REASON_REQUIRED" });
    });
  });

  it("penyesuaian kuning tampil di daftar tinjauan sampai ditandai", async () => {
    await inRollback(async (tx) => {
      const { admin, boss, outlet, gula } = await createTestOutlet(tx);
      await submitDailyCount(tx, admin, {
        date: today,
        entries: [{ itemId: gula.id, physicalQuantity: "2" }],
        confirmSurplus: true,
      });
      const pending = (await listPendingAdjustments(tx, boss)).filter(
        (row) => row.warehouseId === outlet.id,
      );
      expect(pending).toEqual([expect.objectContaining({ name: "Gula uji", quantity: "2" })]);
      await reviewAdjustment(tx, boss, pending[0].id, "Barang titipan");
      expect(
        (await listPendingAdjustments(tx, boss)).filter((row) => row.warehouseId === outlet.id),
      ).toEqual([]);
    });
  });
});

describe("dashboard", () => {
  it("menampilkan status laporan per outlet untuk 7 hari", async () => {
    await inRollback(async (tx) => {
      const { admin, boss, outlet } = await createTestOutlet(tx);
      await submitDailyCount(tx, admin, { date: today, entries: [], confirmNoChange: true });
      await submitDailyRevenue(tx, admin, {
        date: today,
        amounts: { cash: "500000", qris: "0", gofood: "0", grabfood: "0", shopeefood: "0" },
      });
      await markHoliday(tx, admin, yesterday);

      const dashboard = await getDashboard(tx, boss, today);
      expect(dashboard.dates).toHaveLength(7);
      const row = dashboard.outlets.find((item) => item.id === outlet.id)!;
      expect(row.days[0]).toMatchObject({
        date: today,
        count: "completed",
        revenue: "submitted",
        revenueTotal: "500000",
      });
      expect(row.days[1]).toMatchObject({ count: "holiday", revenue: "holiday" });
      expect(row.days[2]).toMatchObject({ count: "open", revenue: "open" });
      await expect(getDashboard(tx, admin, today)).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    });
  });
});
