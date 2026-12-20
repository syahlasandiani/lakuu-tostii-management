import { describe, expect, it } from "vitest";

import type { Tx } from "@/server/db";
import {
  correctDailyCount,
  markHoliday,
  pendingShipmentsUntil,
  setOpeningStock,
  submitDailyCount,
  warehousesWithoutOpening,
} from "@/server/services/counts";
import { getCorrectionCountSheet, getCountSheet } from "@/server/dto/counts";
import { recalculateFrom } from "@/server/services/recalc";
import { cancelShipment, createShipment, dispatchShipment } from "@/server/services/shipments";
import { getStockLevels } from "@/server/services/stock";
import { previousDateKey, todayKey, toDbDate } from "@/server/time";
import {
  addPurchaseMovement,
  createTestOutlet,
  inRollback,
  receiveSent,
  SIGNED_DISPATCH,
} from "../support/db";

const today = todayKey();
const yesterday = previousDateKey(today);

const setup = createTestOutlet;

async function movementsOf(tx: Tx, warehouseId: number, itemId: number) {
  const rows = await tx.stockMovement.findMany({
    where: { warehouseId, itemId, stockCountId: { not: null } },
    orderBy: [{ date: "asc" }, { id: "asc" }],
  });
  return rows.map((row) => ({
    type: row.type,
    quantity: row.quantity.toString(),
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
        { type: "usage", quantity: "-7" },
      ]);
      expect((await getStockLevels(tx, outlet.id, today)).get(gula.id)).toBe("5");
    });
  });

  it("sisa fisik lebih besar butuh konfirmasi lalu menjadi penyesuaian", async () => {
    await inRollback(async (tx) => {
      const { admin, outlet, gula } = await setup(tx);
      const input = { date: today, entries: [{ itemId: gula.id, physicalQuantity: "2.5" }] };
      await expect(submitDailyCount(tx, admin, input)).rejects.toMatchObject({
        code: "CONFIRM_SURPLUS",
        details: { surplus: [expect.objectContaining({ name: "Gula uji", expected: "0" })] },
      });
      await submitDailyCount(tx, admin, { ...input, confirmSurplus: true });
      expect(await movementsOf(tx, outlet.id, gula.id)).toEqual([
        { type: "adjustment", quantity: "2.5" },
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
      ).rejects.toMatchObject({
        code: "COUNT_LOCKED",
        message: expect.stringMatching(/^Laporan stok tanggal ini sudah dikirim oleh .+ pukul /),
      });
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
      expect(log.reason).toBe("Isian terlambat (H-1)");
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
        { type: "usage", quantity: "-6" },
      ]);
      await submitDailyCount(tx, admin, {
        date: yesterday,
        entries: [{ itemId: gula.id, physicalQuantity: "7" }],
      });
      // Kemarin terpakai 3, hari ini tinggal 3 (dari 7 ke 4).
      expect(await movementsOf(tx, outlet.id, gula.id)).toEqual([
        { type: "usage", quantity: "-3" },
        { type: "usage", quantity: "-3" },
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

  it("rekap ditolak selama ada kiriman yang belum diterima, lalu kiriman ikut dihitung", async () => {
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
      // Kiriman yang masih disiapkan di Pusat belum menahan rekap; yang sudah dikirim menahan.
      expect(await pendingShipmentsUntil(tx, outlet.id, today)).toBe(0);
      await dispatchShipment(tx, boss, shipment.id, SIGNED_DISPATCH);
      await expect(
        submitDailyCount(tx, admin, {
          date: today,
          entries: [{ itemId: gula.id, physicalQuantity: "6" }],
        }),
      ).rejects.toMatchObject({ code: "SHIPMENT_PENDING" });

      await receiveSent(tx, admin, shipment.id, {
        items: [{ itemId: gula.id, receivedQuantity: "10" }],
        note: null,
      });
      await submitDailyCount(tx, admin, {
        date: today,
        entries: [{ itemId: gula.id, physicalQuantity: "6" }],
      });
      expect(await movementsOf(tx, outlet.id, gula.id)).toEqual([
        { type: "usage", quantity: "-4" },
      ]);
      // Sesudah diterima, kiriman terkunci: tidak bisa dibatalkan lagi.
      await expect(cancelShipment(tx, boss, shipment.id, "Salah outlet")).rejects.toMatchObject({
        code: "SHIPMENT_RECEIVED",
      });
    });
  });
});

describe("hari libur", () => {
  it("mengirim rekap stok pada tanggal libur meminta konfirmasi lalu membatalkan libur", async () => {
    await inRollback(async (tx) => {
      const { admin } = await setup(tx);
      const session = await markHoliday(tx, admin, today);
      expect(session.status).toBe("holiday");
      // Menandai libur dua kali tidak mengubah apa pun.
      expect((await markHoliday(tx, admin, today)).id).toBe(session.id);
      await expect(
        submitDailyCount(tx, admin, { date: today, entries: [], confirmNoChange: true }),
      ).rejects.toMatchObject({ code: "CONFIRM_CANCEL_HOLIDAY" });
      const sent = await submitDailyCount(tx, admin, {
        date: today,
        entries: [],
        confirmNoChange: true,
        confirmCancelHoliday: true,
      });
      expect(sent).toMatchObject({ status: "completed", noChange: true });
      const log = await tx.auditLog.findFirstOrThrow({
        where: { tableName: "count_sessions", recordId: String(session.id), action: "delete" },
      });
      expect(log.reason).toBe("Libur dibatalkan karena laporan stok dikirim");
    });
  });

  it("libur ditolak bila tanggal itu sudah ada data", async () => {
    await inRollback(async (tx) => {
      const { admin, outlet, gula } = await setup(tx);

      // Baris hitung yang sudah tersimpan untuk tanggal itu.
      await tx.stockCount.create({
        data: {
          date: toDbDate(yesterday),
          warehouseId: outlet.id,
          itemId: gula.id,
          physicalQuantity: "1",
          createdById: admin.userId,
        },
      });
      await expect(markHoliday(tx, admin, yesterday)).rejects.toMatchObject({
        code: "HOLIDAY_REJECTED",
      });
    });
  });
});

describe("Super Admin tidak mengisi rekap stok", () => {
  it("tidak bisa menandai libur dan hanya mengoreksi laporan yang sudah dikirim", async () => {
    await inRollback(async (tx) => {
      const { admin, boss, outlet, gula } = await setup(tx);
      await expect(markHoliday(tx, boss, today)).rejects.toMatchObject({ code: "UNAUTHORIZED" });
      const correction = {
        warehouseId: outlet.id,
        date: today,
        entries: [{ itemId: gula.id, physicalQuantity: "4" }],
        reason: "Salah hitung",
      };
      // Belum dikirim: tidak ada yang bisa dikoreksi.
      await expect(correctDailyCount(tx, boss, correction)).rejects.toMatchObject({
        code: "COUNT_NOT_SENT",
      });
      // Libur juga bukan laporan berisi angka.
      await markHoliday(tx, admin, today);
      await expect(correctDailyCount(tx, boss, correction)).rejects.toMatchObject({
        code: "COUNT_NOT_SENT",
      });
      // Admin outlet tetap hanya hari ini atau kemarin.
      await expect(markHoliday(tx, admin, "2026-09-10")).rejects.toMatchObject({
        code: "COUNT_DATE_NOT_ALLOWED",
      });
    });
  });
});

describe("stok awal go-live", () => {
  it("gudang yang sudah punya mutasi tetap bisa diatur, paling lambat tanggal mutasi pertamanya", async () => {
    await inRollback(async (tx) => {
      const { boss, outlet, gula, cup } = await setup(tx);
      await addPurchaseMovement(tx, {
        userId: boss.userId,
        itemId: gula.id,
        warehouseId: outlet.id,
        quantity: "4",
        date: yesterday,
      });
      expect((await warehousesWithoutOpening(tx)).find((w) => w.id === outlet.id)).toMatchObject({
        firstMovement: yesterday,
      });
      const entries = [
        { itemId: gula.id, physicalQuantity: "4" },
        { itemId: cup.id, physicalQuantity: "0" },
      ];
      await expect(
        setOpeningStock(tx, boss, { warehouseId: outlet.id, date: today, entries }),
      ).rejects.toMatchObject({ code: "OPENING_AFTER_MOVEMENT" });
      await setOpeningStock(tx, boss, { warehouseId: outlet.id, date: yesterday, entries });
      expect((await warehousesWithoutOpening(tx)).map((w) => w.id)).not.toContain(outlet.id);
    });
  });

  it("hanya untuk gudang tanpa riwayat, semua barang wajib diisi, sisa 0 tanpa mutasi", async () => {
    await inRollback(async (tx) => {
      const { boss, admin, outlet, gula, cup } = await setup(tx);
      expect((await warehousesWithoutOpening(tx)).map((w) => w.id)).toContain(outlet.id);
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
      expect((await warehousesWithoutOpening(tx)).map((w) => w.id)).not.toContain(outlet.id);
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
        { type: "opening_stock", quantity: "3" },
        { type: "usage", quantity: "-2" },
      ]);
    });
  });

  it("koreksi Super Admin meninggalkan jejak di laporan, untuk Super Admin dan outlet", async () => {
    await inRollback(async (tx) => {
      const { admin, boss, outlet, gula } = await setup(tx);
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
      expect((await getCountSheet(tx, admin, today)).session?.correction).toBeNull();

      for (const [quantity, reason] of [
        ["4", "Salah hitung"],
        ["3", "Salah satuan"],
      ]) {
        await correctDailyCount(tx, boss, {
          warehouseId: outlet.id,
          date: today,
          entries: [{ itemId: gula.id, physicalQuantity: quantity }],
          reason,
        });
      }
      const trace = { by: "Fasya", reason: "Salah satuan", times: 2 };
      expect((await getCountSheet(tx, admin, today)).session?.correction).toMatchObject(trace);
      expect(
        (await getCorrectionCountSheet(tx, boss, outlet.id, today)).session?.correction,
      ).toMatchObject(trace);
    });
  });
});
