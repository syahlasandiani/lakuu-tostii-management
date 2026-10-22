import "server-only";

import ExcelJS from "exceljs";

import { Prisma } from "@/generated/prisma/client";
import { formatDateKey, formatRupiah } from "@/lib/format";
import type { UserContext } from "@/server/auth/current-user";
import type { Tx } from "@/server/db";
import { assertSuperAdmin } from "@/server/permissions";
import { listExpenses } from "@/server/services/expenses";
import { listIncentiveDays } from "@/server/services/payroll";
import type { ProfitLossMonth } from "@/server/services/profit-loss";
import { fromDbDate, monthFromParam, toDbDate } from "@/server/time";

// Berkas Excel untuk Super Admin. Semua angka disimpan sebagai sel angka (bukan teks),
// dengan format ribuan Indonesia, supaya bisa langsung dijumlah di Excel.

const RUPIAH = '"Rp"#,##0';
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

// Laba rugi per outlet dan total untuk satu bulan (KF-42), draf atau final.
export function profitLossWorkbook(data: ProfitLossMonth, options: { final: boolean }) {
  const { label } = monthFromParam(data.month);
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Laba Rugi");
  sheet.addRow([`Laporan laba rugi ${label}`]).font = { bold: true, size: 14 };
  sheet.addRow([
    options.final ? "Laporan final (bulan sudah diakhiri)" : "Draf (bulan masih terbuka)",
  ]);
  sheet.addRow([]);
  styleHeader(sheet.addRow(["", ...data.reports.map((report) => report.outlet), "Total"]));

  const line = (title: string, values: string[], total: string, bold = false) => {
    const row = sheet.addRow([title, ...values.map(Number), Number(total)]);
    if (bold) row.font = { bold: true };
    for (let column = 2; column <= data.reports.length + 2; column++) {
      row.getCell(column).numFmt = RUPIAH;
    }
  };
  const sum = (values: string[]) =>
    values.reduce((total, value) => total.add(value), new Prisma.Decimal(0)).toString();
  const pick = (fn: (report: ProfitLossMonth["reports"][number]) => string) => {
    const values = data.reports.map(fn);
    return [values, sum(values)] as const;
  };

  line("Pemasukan tunai", ...pick((r) => r.revenue.cash));
  line("Pemasukan QRIS", ...pick((r) => r.revenue.qris));
  line("Pemasukan lain (data lama)", ...pick((r) => r.revenue.other));
  line("Total pemasukan", ...pick((r) => r.revenue.total), true);
  line("Bahan terpakai", ...pick((r) => r.materials));
  line("Laba kotor", ...pick((r) => r.grossProfit), true);
  line("Gaji", ...pick((r) => r.wages));
  line("Insentif", ...pick((r) => r.incentives));
  for (const [category, title] of Object.entries(categoryLabel)) {
    line(
      `Operasional: ${title}`,
      ...pick((r) => r.operating.byCategory[category as keyof typeof categoryLabel]),
    );
  }
  line("Total operasional", ...pick((r) => r.operating.total));
  line("Laba bersih", ...pick((r) => r.netProfit), true);

  const missing = data.reports.flatMap((report) =>
    report.missingPrices.map((name) => `${report.outlet}: ${name}`),
  );
  if (missing.length > 0) {
    sheet.addRow([]);
    sheet.addRow(["Barang terpakai tanpa harga (dinilai Rp0):"]).font = { italic: true };
    for (const text of missing) sheet.addRow([text]);
  }
  sheet.getColumn(1).width = 28;
  for (let column = 2; column <= data.reports.length + 2; column++) {
    sheet.getColumn(column).width = 18;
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
    if (price) row.value = row.value.add(price.pricePerUnit.mul(line.quantity).toDecimalPlaces(0));
    rows.set(line.itemId, row);
  }

  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Rekap pembelian");
  sheet.addRow([`Rekap pembelian ${label}`]).font = { bold: true, size: 14 };
  sheet.addRow([]);
  styleHeader(
    sheet.addRow([
      "Kode",
      "Barang",
      "Satuan",
      ...Array.from({ length: days }, (_, index) => index + 1),
      "Total",
      "Nilai (harga master)",
    ]),
  );
  const sorted = [...rows.values()].sort((a, b) => a.code.localeCompare(b.code));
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
    "",
    "Total",
    "",
    ...Array(days + 1).fill(null),
    grandValue.toNumber(),
  ]);
  footer.font = { bold: true };
  footer.getCell(days + 5).numFmt = RUPIAH;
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
