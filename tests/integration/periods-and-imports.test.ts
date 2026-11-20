import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";

import type { Tx } from "@/server/db";
import { purchaseRecapWorkbook, toBuffer } from "@/server/exports/workbooks";
import { listAuditLogs } from "@/server/services/audit-queries";
import { correctDailyCount, markHoliday } from "@/server/services/counts";
import { checkImport, importItems, parseItemWorkbook } from "@/server/services/item-import";
import { closeMonth, isMonthClosed } from "@/server/services/periods";
import { recalculateFrom } from "@/server/services/recalc";
import { toDbDate } from "@/server/time";
import { addPurchaseMovement, createTestOutlet, inRollback } from "../support/db";

const MONTH = "2026-09";

// Satu bulan data stok outlet uji: pembelian dan Cek Stok.
async function septemberData(tx: Tx) {
  const context = await createTestOutlet(tx);
  const { boss, admin, outlet, gula, cup } = context;
  await tx.itemPrice.create({
    data: { itemId: gula.id, pricePerUnit: "17000", effectiveFrom: toDbDate("2026-01-01") },
  });
  for (const itemId of [gula.id, cup.id]) {
    await addPurchaseMovement(tx, {
      userId: boss.userId,
      itemId,
      warehouseId: outlet.id,
      quantity: "10",
      date: "2026-09-01",
    });
  }
  // Gula terpakai 2 lalu 3 kg; cup terpakai 4 pcs.
  for (const [itemId, date, physical] of [
    [gula.id, "2026-09-02", "8"],
    [gula.id, "2026-09-03", "5"],
    [cup.id, "2026-09-03", "6"],
  ] as const) {
    await tx.stockCount.create({
      data: {
        date: toDbDate(date),
        warehouseId: outlet.id,
        itemId,
        physicalQuantity: physical,
        createdById: admin.userId,
      },
    });
  }
  await recalculateFrom(
    tx,
    [gula.id, cup.id].map((itemId) => ({ warehouseId: outlet.id, itemId })),
    "2026-09-01",
  );
  return context;
}

describe("akhiri bulan", () => {
  it("butuh konfirmasi nama bulan dan mengunci data stok bulan itu", async () => {
    await inRollback(async (tx) => {
      const { boss, outlet, gula } = await septemberData(tx);
      await expect(
        closeMonth(tx, boss, { month: MONTH, confirmation: "september" }),
      ).rejects.toMatchObject({
        code: "MONTH_CONFIRM_MISMATCH",
        message: "Ketik September 2026 untuk mengakhiri bulan.",
      });
      await expect(
        closeMonth(tx, boss, { month: "2099-01", confirmation: "Januari 2099" }),
      ).rejects.toMatchObject({
        code: "MONTH_NOT_ENDED",
        message:
          "Bulan Januari 2099 belum berakhir. Bulan ini bisa diakhiri mulai 31 Januari 2099.",
      });

      await closeMonth(tx, boss, { month: MONTH, confirmation: "September 2026" });
      expect(await isMonthClosed(tx, "2026-09-15")).toBe(true);
      await expect(
        closeMonth(tx, boss, { month: MONTH, confirmation: "September 2026" }),
      ).rejects.toMatchObject({ code: "MONTH_CLOSED" });

      // Perubahan data stok bulan itu ditolak.
      await expect(markHoliday(tx, boss, "2026-09-20", outlet.id)).rejects.toMatchObject({
        code: "MONTH_CLOSED",
      });
      await expect(
        correctDailyCount(tx, boss, {
          warehouseId: outlet.id,
          date: "2026-09-03",
          entries: [{ itemId: gula.id, physicalQuantity: "4" }],
          reason: "Salah hitung",
        }),
      ).rejects.toMatchObject({ code: "MONTH_CLOSED" });
    });
  });

  it("harus berurutan sejak bulan pertama yang punya data", async () => {
    await inRollback(async (tx) => {
      const { boss, outlet, gula } = await createTestOutlet(tx);
      await addPurchaseMovement(tx, {
        userId: boss.userId,
        itemId: gula.id,
        warehouseId: outlet.id,
        quantity: "1",
        date: "2026-08-20",
      });
      await expect(
        closeMonth(tx, boss, { month: MONTH, confirmation: "September 2026" }),
      ).rejects.toMatchObject({ code: "MONTH_ORDER", message: "Akhiri dulu bulan Agustus 2026." });
    });
  });
});

async function readBack(workbook: ExcelJS.Workbook, sheetName?: string) {
  const copy = new ExcelJS.Workbook();
  const buffer = await toBuffer(workbook);
  await copy.xlsx.load(
    buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength) as ArrayBuffer,
  );
  return sheetName ? copy.getWorksheet(sheetName)! : copy.worksheets[0];
}

describe("ekspor Excel", () => {
  it("rekap pembelian: baris barang, kolom tanggal, total, dan nilai harga master", async () => {
    await inRollback(async (tx) => {
      const { boss, outlet } = await septemberData(tx);
      const sheet = await readBack(
        await purchaseRecapWorkbook(tx, boss, { month: MONTH, warehouseId: outlet.id }),
      );
      const row = [...Array(sheet.rowCount).keys()]
        .map((index) => sheet.getRow(index + 1))
        .find((candidate) => candidate.getCell(2).value === "Gula uji")!;
      // Kolom 4 = tanggal 1; 30 hari di September, lalu Total dan Nilai.
      expect(row.getCell(4).value).toBe(10);
      expect(row.getCell(4 + 30).value).toBe(10);
      expect(row.getCell(5 + 30).value).toBe(170000);
    });
  });
});

async function itemFile(rows: (string | number)[][]) {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Barang");
  // Urutan dan huruf besar-kecil kepala kolom bebas (spesifikasi 6.4).
  sheet.addRow(["Kode", "NAMA", "kategori", "Satuan", "Gudang", "Harga"]);
  for (const row of rows) sheet.addRow(row);
  const buffer = await toBuffer(workbook);
  return buffer.buffer.slice(
    buffer.byteOffset,
    buffer.byteOffset + buffer.byteLength,
  ) as ArrayBuffer;
}

const IMPORT_DATE = "2026-10-01";

describe("impor master barang (spesifikasi 6.4)", () => {
  it("pratinjau menandai galat dan peringatan; satu baris salah membatalkan semuanya", async () => {
    await inRollback(async (tx) => {
      const { boss } = await createTestOutlet(tx);
      const rows = await parseItemWorkbook(
        await itemFile([
          ["IMP-001", "Teh celup", "Bahan", "pcs", "Pusat, Tostii", "1.500"],
          ["IMP-002", "Sirup baru", "Sirup", "botol", "semua", 25000],
          ["imp-001", "Teh dobel", "Bahan", "pcs", "Gudang X", 37],
          ["IMP-003", "Gelas", "Kemasan", "pcs", "", ""],
        ]),
      );
      const checked = await checkImport(tx, boss, rows, IMPORT_DATE);
      expect(checked.valid).toBe(false);
      expect(checked.rows[0]).toMatchObject({ status: "new", errors: [], warnings: [] });
      expect(checked.rows[1].errors).toEqual([
        'Kategori "Sirup" belum ada. Tambahkan dulu di menu Barang › Kategori.',
        "Satuan harus liter, ml, kg, gram, pcs, atau pack.",
      ]);
      expect(checked.rows[2].errors).toEqual([
        "Kode IMP-001 sudah ada di baris 2.",
        'Gudang "X" tidak dikenal.',
      ]);
      expect(checked.rows[2].warnings).toEqual([
        "Harga di bawah Rp100. Periksa apakah harga terbaca benar (misalnya 37.000 terbaca 37).",
      ]);
      expect(checked.rows[3].warnings).toEqual([
        "Belum ada harga.",
        "Belum terdaftar di gudang mana pun.",
      ]);
      await expect(importItems(tx, boss, rows, IMPORT_DATE)).rejects.toMatchObject({
        code: "IMPORT_INVALID",
      });
      expect(await tx.item.count({ where: { code: { in: ["IMP-001", "IMP-003"] } } })).toBe(0);
    });
  });

  it("barang baru disimpan; kode lama memperbarui nama, harga (bila berbeda), dan gudang", async () => {
    await inRollback(async (tx) => {
      const { boss, gula } = await createTestOutlet(tx);
      const rows = await parseItemWorkbook(
        await itemFile([
          ["IMP-001", "Teh celup", "Bahan", "pcs", "Pusat, Tostii", "1.500"],
          [gula.code, "Gula uji baru", "Bahan", "kg", "Pusat", 18000],
        ]),
      );
      const preview = await checkImport(tx, boss, rows, IMPORT_DATE);
      expect(preview.rows.map((row) => row.status)).toEqual(["new", "updated"]);
      expect(await importItems(tx, boss, rows, IMPORT_DATE)).toBe(2);

      const teh = await tx.item.findUniqueOrThrow({
        where: { code: "IMP-001" },
        include: { prices: true, warehouseItems: { include: { warehouse: true } } },
      });
      expect(teh.prices.map((row) => row.pricePerUnit.toString())).toEqual(["1500"]);
      expect(
        teh.warehouseItems.map((row) => [row.warehouse.name, row.minStock.toString()]),
      ).toEqual(
        expect.arrayContaining([
          ["Pusat", "0"],
          ["Tostii", "0"],
        ]),
      );
      const updated = await tx.item.findUniqueOrThrow({
        where: { id: gula.id },
        include: { prices: true },
      });
      expect(updated.name).toBe("Gula uji baru");
      expect(updated.prices.map((row) => row.pricePerUnit.toString())).toContain("18000");

      // Diimpor lagi tanpa perubahan: Tidak berubah, tidak ada yang disimpan.
      const again = await checkImport(tx, boss, rows, IMPORT_DATE);
      expect(again.rows.map((row) => row.status)).toEqual(["unchanged", "unchanged"]);
      expect(await importItems(tx, boss, rows, IMPORT_DATE)).toBe(0);
    });
  });

  it("kepala kolom yang hilang disebutkan", async () => {
    const workbook = new ExcelJS.Workbook();
    workbook.addWorksheet("Barang").addRow(["kode", "nama", "satuan"]);
    const buffer = await toBuffer(workbook);
    await expect(
      parseItemWorkbook(
        buffer.buffer.slice(
          buffer.byteOffset,
          buffer.byteOffset + buffer.byteLength,
        ) as ArrayBuffer,
      ),
    ).rejects.toMatchObject({
      message: "Kolom yang belum ada di baris pertama: kategori, harga, gudang.",
    });
  });
});

describe("riwayat perubahan", () => {
  it("bisa disaring per tabel dan memuat alasan", async () => {
    await inRollback(async (tx) => {
      const { boss, outlet, gula } = await septemberData(tx);
      await correctDailyCount(tx, boss, {
        warehouseId: outlet.id,
        date: "2026-09-03",
        entries: [{ itemId: gula.id, physicalQuantity: "4" }],
        reason: "Salah hitung",
      });
      const page = await listAuditLogs(tx, boss, { table: "stock_counts", action: "update" });
      expect(page.rows[0]).toMatchObject({
        tableName: "stock_counts",
        action: "update",
        reason: "Salah hitung",
        changedBy: "Fasya",
      });
      expect(page.tables).toContain("stock_counts");
    });
  });
});
