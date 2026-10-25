import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";

import type { Tx } from "@/server/db";
import { profitLossWorkbook, purchaseRecapWorkbook, toBuffer } from "@/server/exports/workbooks";
import { saveAttendance } from "@/server/services/attendance";
import { listAuditLogs } from "@/server/services/audit-queries";
import { checkImport, importItems, parseItemWorkbook } from "@/server/services/item-import";
import { createExpense, deleteExpense, updateExpense } from "@/server/services/expenses";
import { closeMonth, getFinalReport, isMonthClosed } from "@/server/services/periods";
import { computeProfitLoss, computeProfitLossAll } from "@/server/services/profit-loss";
import { recalculateFrom } from "@/server/services/recalc";
import {
  cancelReimbursement,
  getReimbursementMonth,
  markReimbursed,
} from "@/server/services/reimbursements";
import { toDbDate } from "@/server/time";
import { addPurchaseMovement, createTestOutlet, inRollback } from "../support/db";

const MONTH = "2026-09";

// Satu bulan data outlet uji: pembelian, Cek Stok, pemasukan, absensi, dan biaya operasional.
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
  // Gula terpakai 2 lalu 3 kg; cup terpakai 4 pcs tetapi belum punya harga.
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
  await tx.dailyRevenue.createMany({
    data: [
      ["cash", "500000"],
      ["qris", "300000"],
    ].map(([source, amount]) => ({
      date: toDbDate("2026-09-02"),
      warehouseId: outlet.id,
      source: source as "cash" | "qris",
      amount,
      createdById: admin.userId,
    })),
  });
  const employee = await tx.employee.findUniqueOrThrow({ where: { userId: admin.userId } });
  await saveAttendance(tx, boss, {
    employeeId: employee.id,
    date: "2026-09-02",
    checkIn: "08:00",
    checkOut: "16:00",
    reason: "Data uji",
  });
  const base = { warehouseId: outlet.id, paidById: boss.userId, date: "2026-09-05" };
  await createExpense(tx, boss, {
    ...base,
    category: "electricity",
    description: null,
    amount: "100000",
  });
  const rent = await createExpense(tx, boss, {
    ...base,
    category: "other",
    description: "Sewa",
    amount: "50000",
  });
  return { ...context, rent };
}

describe("biaya operasional", () => {
  it("lainnya wajib keterangan, nominal lebih dari 0, ubah dan hapus wajib alasan", async () => {
    await inRollback(async (tx) => {
      const { boss, admin, outlet, pusat } = await createTestOutlet(tx);
      const input = {
        date: "2026-09-05",
        warehouseId: outlet.id,
        category: "other" as const,
        description: " ",
        amount: "50000",
        paidById: boss.userId,
      };
      await expect(createExpense(tx, boss, input)).rejects.toMatchObject({
        code: "EXPENSE_DESCRIPTION_REQUIRED",
      });
      await expect(
        createExpense(tx, boss, { ...input, description: "Sewa", amount: "0" }),
      ).rejects.toMatchObject({ code: "INVALID_AMOUNT" });
      await expect(
        createExpense(tx, boss, { ...input, description: "Sewa", warehouseId: pusat.id }),
      ).rejects.toMatchObject({ code: "NOT_OUTLET" });
      await expect(
        createExpense(tx, admin, { ...input, description: "Sewa" }),
      ).rejects.toMatchObject({ code: "UNAUTHORIZED" });
      const row = await createExpense(tx, boss, { ...input, description: "Sewa" });
      // Ubah tanpa alasan boleh (spesifikasi 3.13) dan tetap tercatat di log.
      expect(await updateExpense(tx, boss, row.id, { ...input, description: "Sewa" })).toBe(false);
      expect(
        await updateExpense(tx, boss, row.id, { ...input, description: "Sewa", amount: "60000" }),
      ).toBe(true);
      expect(
        await tx.auditLog.count({
          where: { tableName: "operating_expenses", recordId: String(row.id), action: "update" },
        }),
      ).toBe(1);
      // Hapus tetap wajib alasan.
      await expect(deleteExpense(tx, boss, row.id, "")).rejects.toMatchObject({
        code: "REASON_REQUIRED",
      });
      await deleteExpense(tx, boss, row.id, "Dobel");
      expect(await tx.operatingExpense.count({ where: { warehouseId: outlet.id } })).toBe(0);
    });
  });
});

describe("laba rugi", () => {
  it("pemasukan − bahan terpakai − gaji − insentif − operasional", async () => {
    await inRollback(async (tx) => {
      const { boss, outlet } = await septemberData(tx);
      const report = await computeProfitLoss(tx, boss, { warehouseId: outlet.id, month: MONTH });
      expect(report).toMatchObject({
        revenue: { cash: "500000", qris: "300000", total: "800000" },
        // 5 kg × Rp17.000; cup belum punya harga sehingga Rp0 dan ditandai.
        materials: "85000",
        missingPrices: ["Cup uji"],
        grossProfit: "715000",
        // 8 jam × Rp7.000; pemasukan di bawah Rp1.000.000 jadi tanpa insentif.
        wages: "56000",
        incentives: "0",
        operating: { total: "150000", byCategory: { electricity: "100000", other: "50000" } },
        netProfit: "509000",
      });
    });
  });
});

describe("reimburse", () => {
  it("dibayar per penalang per bulan, mengunci pembelian, dan bisa dibatalkan dengan alasan", async () => {
    await inRollback(async (tx) => {
      const { boss, outlet, gula } = await createTestOutlet(tx);
      const purchase = await tx.purchase.create({
        data: {
          date: toDbDate("2026-09-10"),
          paidById: boss.userId,
          createdById: boss.userId,
          receipts: { create: [{ fileId: "x", fileName: "nota.jpg", amount: "120000" }] },
          items: { create: [{ itemId: gula.id, warehouseId: outlet.id, quantity: "1" }] },
        },
      });
      const before = await getReimbursementMonth(tx, boss, MONTH);
      const mine = before.payers.find((payer) => payer.id === boss.userId)!;
      expect(mine.purchases.find((row) => row.id === purchase.id)).toMatchObject({
        amount: "120000",
        paid: null,
      });

      const input = { payeeId: boss.userId, month: MONTH, paidOn: "2026-10-01", note: null };
      await expect(markReimbursed(tx, boss, { ...input, purchaseIds: [] })).rejects.toMatchObject({
        code: "NOTHING_TO_REIMBURSE",
      });
      const payment = await markReimbursed(tx, boss, { ...input, purchaseIds: [purchase.id] });
      expect(payment.total.toString()).toBe("120000");
      await expect(
        markReimbursed(tx, boss, { ...input, purchaseIds: [purchase.id] }),
      ).rejects.toMatchObject({ code: "NOTHING_TO_REIMBURSE" });

      await expect(cancelReimbursement(tx, boss, payment.id, "")).rejects.toMatchObject({
        code: "REASON_REQUIRED",
      });
      await cancelReimbursement(tx, boss, payment.id, "Salah transfer");
      expect(
        (await tx.purchase.findUniqueOrThrow({ where: { id: purchase.id } })).reimbursementId,
      ).toBeNull();
      await expect(cancelReimbursement(tx, boss, payment.id, "Lagi")).rejects.toMatchObject({
        code: "REIMBURSEMENT_CANCELLED",
      });
    });
  });
});

describe("akhiri bulan", () => {
  it("butuh konfirmasi nama bulan, mengunci data, dan menyimpan laporan final", async () => {
    await inRollback(async (tx) => {
      const { boss, outlet, rent } = await septemberData(tx);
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

      // Semua perubahan data bulan itu ditolak.
      await expect(
        createExpense(tx, boss, {
          date: "2026-09-20",
          warehouseId: outlet.id,
          category: "internet",
          description: null,
          amount: "1000",
          paidById: boss.userId,
        }),
      ).rejects.toMatchObject({ code: "MONTH_CLOSED" });
      await expect(deleteExpense(tx, boss, rent.id, "Coba hapus")).rejects.toMatchObject({
        code: "MONTH_CLOSED",
      });

      // Potret laporan tidak ikut berubah meski harga diubah sesudahnya.
      await tx.itemPrice.updateMany({ data: { pricePerUnit: "99999" } });
      const final = await getFinalReport(tx, boss, MONTH);
      const mine = final!.report.reports.find((report) => report.warehouseId === outlet.id);
      expect(mine).toMatchObject({ materials: "85000", netProfit: "509000" });
    });
  });

  it("harus berurutan sejak bulan pertama yang punya data", async () => {
    await inRollback(async (tx) => {
      const { boss, outlet } = await createTestOutlet(tx);
      await createExpense(tx, boss, {
        date: "2026-08-20",
        warehouseId: outlet.id,
        category: "internet",
        description: null,
        amount: "1000",
        paidById: boss.userId,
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
  // Spesifikasi 6.1: satu lembar per outlet, sel angka, rincian bahan terpakai.
  it("laba rugi: satu lembar per outlet berisi sel angka dan rincian bahan", async () => {
    await inRollback(async (tx) => {
      const { boss, outlet } = await septemberData(tx);
      const data = await computeProfitLossAll(tx, boss, MONTH);
      const sheet = await readBack(profitLossWorkbook(data, null), outlet.name);
      const valueOf = (title: string) => {
        let found: ExcelJS.CellValue = null;
        sheet.eachRow((row) => {
          if (row.getCell(1).value === title) found = row.getCell(2).value;
        });
        return found;
      };
      expect(sheet.getRow(1).getCell(1).value).toBe(
        `Laba Rugi ${outlet.name} September 2026 (DRAF)`,
      );
      expect(sheet.getRow(2).getCell(1).value).toBe(
        "Draf: angka masih bisa berubah sampai bulan diakhiri.",
      );
      expect(valueOf("Laba bersih")).toBe(509000);
      expect(valueOf("Bahan terpakai")).toBe(85000);
      expect(valueOf("Rincian bahan terpakai")).toBeNull();
      expect(valueOf("Gula uji")).toBe(5);
    });
  });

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
      const { boss, rent } = await septemberData(tx);
      await deleteExpense(tx, boss, rent.id, "Dobel catat");
      const page = await listAuditLogs(tx, boss, { table: "operating_expenses", action: "delete" });
      expect(page.rows[0]).toMatchObject({
        tableName: "operating_expenses",
        action: "delete",
        reason: "Dobel catat",
        changedBy: "Fasya",
      });
      expect(page.tables).toContain("operating_expenses");
    });
  });
});
