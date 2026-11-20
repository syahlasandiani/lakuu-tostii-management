import "server-only";

import ExcelJS from "exceljs";

import { Prisma } from "@/generated/prisma/client";
import type { UserContext } from "@/server/auth/current-user";
import type { Tx } from "@/server/db";
import { assertSuperAdmin } from "@/server/permissions";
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
