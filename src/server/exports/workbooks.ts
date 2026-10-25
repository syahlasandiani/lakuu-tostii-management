import "server-only";

import ExcelJS from "exceljs";

import { Prisma } from "@/generated/prisma/client";
import { formatClock, formatDateKey, formatRupiah, toDateKey } from "@/lib/format";
import type { UserContext } from "@/server/auth/current-user";
import type { Tx } from "@/server/db";
import { assertSuperAdmin } from "@/server/permissions";
import { listExpenses } from "@/server/services/expenses";
import { listIncentiveDays } from "@/server/services/payroll";
import type { ProfitLossMonth } from "@/server/services/profit-loss";
import { fromDbDate, monthFromParam, toDbDate } from "@/server/time";

// Berkas Excel untuk Super Admin. Semua angka disimpan sebagai sel angka (bukan teks),
// dengan format ribuan Indonesia, supaya bisa langsung dijumlah di Excel.

// Format angka spesifikasi Bab 6: rupiah "#,##0", jumlah "#,##0.###".
const RUPIAH = "#,##0";
const QUANTITY = "#,##0.###";

function styleHeader(row: ExcelJS.Row) {
  row.font = { bold: true };
  row.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF5F5F4" } };
}

export async function toBuffer(workbook: ExcelJS.Workbook) {
  return Buffer.from(await workbook.xlsx.writeBuffer());
}

const categoryLabel = {
  electricity: "Listrik",
  dues: "Iuran",
  internet: "Internet",
  other: "Lain-lain",
} as const;

export type FinalInfo = { closedBy: string | null; closedAt: string | null };

// Laba rugi (spesifikasi 6.1): satu lembar per outlet (urutan Tostii, Lakuu), nama lembar = nama
// usaha. Bila bulan sudah diakhiri, isinya dari potret final.
export function profitLossWorkbook(data: ProfitLossMonth, final: FinalInfo | null) {
  const { label } = monthFromParam(data.month);
  const workbook = new ExcelJS.Workbook();
  for (const report of data.reports) {
    const sheet = workbook.addWorksheet(report.outlet);
    sheet.addRow([`Laba Rugi ${report.outlet} ${label} (${final ? "FINAL" : "DRAF"})`]).font = {
      bold: true,
      size: 14,
    };
    if (final) {
      const at = final.closedAt ? new Date(final.closedAt) : null;
      sheet.addRow([
        `Diakhiri oleh ${final.closedBy ?? "-"}${at ? `, ${formatDateKey(toDateKey(at))} pukul ${formatClock(at)}` : ""}.`,
      ]);
    } else {
      sheet.addRow(["Draf: angka masih bisa berubah sampai bulan diakhiri."]);
    }
    sheet.addRow([]);

    const line = (title: string, value: string, bold = false) => {
      const row = sheet.addRow([title, Number(value)]);
      row.getCell(2).numFmt = RUPIAH;
      if (bold) row.font = { bold: true };
    };
    line("Tunai", report.revenue.cash);
    line("QRIS", report.revenue.qris);
    line("GoFood", report.revenue.gofood);
    line("GrabFood", report.revenue.grabfood);
    line("ShopeeFood", report.revenue.shopeefood);
    line("Pemasukan", report.revenue.total, true);
    line("Bahan terpakai", report.materials);
    line("Laba kotor", report.grossProfit, true);
    sheet.addRow([]);
    line("Gaji", report.wages);
    line("Insentif", report.incentives);
    for (const [category, title] of Object.entries(categoryLabel)) {
      line(title, report.operating.byCategory[category as keyof typeof categoryLabel]);
    }
    const totalCosts = new Prisma.Decimal(report.wages)
      .add(report.incentives)
      .add(report.operating.total)
      .toString();
    line("Total biaya", totalCosts, true);
    sheet.addRow([]);
    line("Laba bersih", report.netProfit, true);

    sheet.addRow([]);
    sheet.addRow(["Rincian bahan terpakai"]).font = { bold: true };
    styleHeader(sheet.addRow(["Barang", "Jumlah", "Satuan", "Nilai"]));
    for (const material of report.materialLines ?? []) {
      const row = sheet.addRow([
        material.name,
        Number(material.quantity),
        material.unit,
        Number(material.value),
      ]);
      row.getCell(2).numFmt = QUANTITY;
      row.getCell(4).numFmt = RUPIAH;
    }
    if (report.missingPrices.length > 0) {
      sheet.addRow([]);
      sheet.addRow([`Belum punya harga master (dinilai Rp0): ${report.missingPrices.join(", ")}`]);
    }
    [28, 18, 10, 18].forEach((width, index) => {
      sheet.getColumn(index + 1).width = width;
    });
  }
  return workbook;
}

// Rekap pembelian bulanan (KF-19): baris barang, kolom tanggal 1–31, total jumlah, dan nilai
// menurut harga master pada tanggal pembeliannya.
export async function purchaseRecapWorkbook(
  tx: Tx,
  user: UserContext,
  input: { month: string; warehouseId?: number },
) {
  assertSuperAdmin(user);
  const { from, to, label } = monthFromParam(input.month);
  const lines = await tx.purchaseItem.findMany({
    where: {
      purchase: { date: { gte: toDbDate(from), lte: toDbDate(to) } },
      ...(input.warehouseId ? { warehouseId: input.warehouseId } : {}),
    },
    include: {
      purchase: { select: { date: true } },
      item: { select: { id: true, code: true, name: true, unit: true } },
    },
  });
  const prices = await tx.itemPrice.findMany({
    where: { itemId: { in: [...new Set(lines.map((line) => line.itemId))] } },
    orderBy: { effectiveFrom: "desc" },
  });
  const days = Number(to.slice(8, 10));
  const rows = new Map<
    number,
    { code: string; name: string; unit: string; perDay: Prisma.Decimal[]; value: Prisma.Decimal }
  >();
  const missing = new Set<string>();
  for (const line of lines) {
    const row = rows.get(line.itemId) ?? {
      code: line.item.code,
      name: line.item.name,
      unit: line.item.unit,
      perDay: Array.from({ length: days }, () => new Prisma.Decimal(0)),
      value: new Prisma.Decimal(0),
    };
    const day = Number(fromDbDate(line.purchase.date).slice(8, 10));
    row.perDay[day - 1] = row.perDay[day - 1].add(line.quantity);
    const price = prices.find(
      (candidate) =>
        candidate.itemId === line.itemId && candidate.effectiveFrom <= line.purchase.date,
    );
    // Aturan B6: nilai per baris pembelian dibulatkan, lalu dijumlah.
    if (price) {
      row.value = row.value.add(
        price.pricePerUnit.mul(line.quantity).toDecimalPlaces(0, Prisma.Decimal.ROUND_HALF_UP),
      );
    } else {
      missing.add(line.item.name);
    }
    rows.set(line.itemId, row);
  }

  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Rekap pembelian");
  sheet.addRow([`Rekap pembelian ${label}`]).font = { bold: true, size: 14 };
  sheet.addRow([
    "Jumlah dibeli per tanggal (semua gudang); nilai memakai harga master pada tanggal pembelian.",
  ]);
  styleHeader(
    sheet.addRow([
      "Kode",
      "Barang",
      "Satuan",
      ...Array.from({ length: days }, (_, index) => index + 1),
      "Total",
      "Nilai",
    ]),
  );
  const sorted = [...rows.values()].sort((a, b) => a.name.localeCompare(b.name, "id"));
  let grandValue = new Prisma.Decimal(0);
  for (const row of sorted) {
    const total = row.perDay.reduce((sum, value) => sum.add(value), new Prisma.Decimal(0));
    grandValue = grandValue.add(row.value);
    const added = sheet.addRow([
      row.code,
      row.name,
      row.unit,
      ...row.perDay.map((value) => (value.isZero() ? null : value.toNumber())),
      total.toNumber(),
      row.value.toNumber(),
    ]);
    for (let column = 4; column <= days + 4; column++) added.getCell(column).numFmt = QUANTITY;
    added.getCell(days + 5).numFmt = RUPIAH;
  }
  const footer = sheet.addRow([
    "Total",
    "",
    "",
    ...Array(days + 1).fill(null),
    grandValue.toNumber(),
  ]);
  footer.font = { bold: true };
  footer.getCell(days + 5).numFmt = RUPIAH;
  if (missing.size > 0) {
    sheet.addRow([]);
    sheet.addRow([
      `Belum punya harga master (dinilai Rp0): ${[...missing].sort((a, b) => a.localeCompare(b, "id")).join(", ")}`,
    ]);
  }
  sheet.getColumn(2).width = 26;
  for (let column = 4; column <= days + 3; column++) sheet.getColumn(column).width = 6;
  sheet.getColumn(days + 5).width = 20;
  sheet.views = [{ state: "frozen", xSplit: 3, ySplit: 3 }];
  return workbook;
}

// Biaya operasional satu bulan (spesifikasi 6.3): semua outlet, termasuk insentif otomatis,
// urut tanggal naik, lalu total semua dan total per outlet.
export async function expensesWorkbook(tx: Tx, user: UserContext, month: string) {
  assertSuperAdmin(user);
  const { from, to, label } = monthFromParam(month);
  const [expenses, incentives] = await Promise.all([
    listExpenses(tx, user, { from, to }),
    listIncentiveDays(tx, user, { from, to }),
  ]);
  const rows = [
    ...expenses.map((row) => ({
      date: row.date,
      outlet: row.outlet,
      category: categoryLabel[row.category],
      description: row.description ?? "",
      paidBy: row.paidBy,
      amount: new Prisma.Decimal(row.amount),
      automatic: false,
    })),
    ...incentives.map((row) => ({
      date: row.date,
      outlet: row.outlet,
      category: "Insentif karyawan",
      description: `${row.people} karyawan tetap, pemasukan ${formatRupiah(Number(row.revenue))}`,
      paidBy: "Otomatis",
      amount: new Prisma.Decimal(row.amount),
      automatic: true,
    })),
  ].sort(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      Number(a.automatic) - Number(b.automatic) ||
      a.outlet.localeCompare(b.outlet),
  );

  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Operasional");
  sheet.addRow([`Biaya operasional ${label}`]).font = { bold: true, size: 14 };
  sheet.addRow(["Insentif dihitung otomatis dari absensi dan pemasukan."]);
  styleHeader(
    sheet.addRow(["Tanggal", "Outlet", "Kategori", "Keterangan", "Dibayar oleh", "Nominal"]),
  );
  const perOutlet = new Map<string, Prisma.Decimal>();
  let total = new Prisma.Decimal(0);
  for (const row of rows) {
    total = total.add(row.amount);
    perOutlet.set(row.outlet, (perOutlet.get(row.outlet) ?? new Prisma.Decimal(0)).add(row.amount));
    const added = sheet.addRow([
      formatDateKey(row.date),
      row.outlet,
      row.category,
      row.description,
      row.paidBy,
      row.amount.toNumber(),
    ]);
    added.getCell(6).numFmt = RUPIAH;
  }
  const footer = sheet.addRow(["Total", "", "", "", "", total.toNumber()]);
  footer.font = { bold: true };
  footer.getCell(6).numFmt = RUPIAH;
  sheet.addRow([]);
  for (const [outlet, amount] of perOutlet) {
    sheet.addRow([`Total ${outlet}`, "", "", "", "", amount.toNumber()]).getCell(6).numFmt = RUPIAH;
  }
  [14, 12, 20, 36, 14, 16].forEach((width, index) => {
    sheet.getColumn(index + 1).width = width;
  });
  return workbook;
}
