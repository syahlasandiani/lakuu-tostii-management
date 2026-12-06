import "server-only";

import ExcelJS from "exceljs";

import { Prisma } from "@/generated/prisma/client";
import type { UserContext } from "@/server/auth/current-user";
import type { Tx } from "@/server/db";
import { assertSuperAdmin } from "@/server/permissions";
import { getSuperStock } from "@/server/dto/stock";
import { getStockCard, getStockCardSummary } from "@/server/dto/stock-card";
import { getStockStatus, stockStatusLabel } from "@/features/stock/lib/stock-status";
import { fromDbDate, monthFromParam, toDbDate, todayKey, type DateKey } from "@/server/time";

// Berkas Excel untuk Super Admin. Semua angka disimpan sebagai sel angka (bukan teks),
// dengan format ribuan Indonesia, supaya bisa langsung dijumlah di Excel.

// Format angka spesifikasi Bab 6: rupiah "#,##0", jumlah "#,##0.###".
const RUPIAH = "#,##0";
const QUANTITY = "#,##0.###";

function styleHeader(row: ExcelJS.Row) {
  row.font = { bold: true };
  row.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF5F5F4" } };
}

// Huruf berkas sama dengan aplikasi: Inter. Excel memakai huruf pengganti bila Inter tidak terpasang.
const FONT = "Inter";

export async function toBuffer(workbook: ExcelJS.Workbook) {
  workbook.eachSheet((sheet) => {
    sheet.eachRow({ includeEmpty: true }, (row) => {
      row.eachCell({ includeEmpty: true }, (cell) => {
        cell.font = { ...cell.font, name: FONT };
      });
    });
  });
  return Buffer.from(await workbook.xlsx.writeBuffer());
}

// Rekap pembelian bulanan (KF-19): baris barang, kolom tanggal 1–31, total jumlah, dan nilai.
// Nilai memakai harga total baris pembelian; pembelian lama tanpa harga dinilai menurut harga
// master pada tanggal pembeliannya.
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
    if (line.lineTotal) {
      row.value = row.value.add(line.lineTotal);
    } else if (price) {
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
    "Jumlah dibeli per tanggal (semua gudang); nilai = harga di nota (pembelian lama: harga master).",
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
      `Belum punya harga (dinilai Rp0): ${[...missing].sort((a, b) => a.localeCompare(b, "id")).join(", ")}`,
    ]);
  }
  sheet.getColumn(2).width = 26;
  for (let column = 4; column <= days + 3; column++) sheet.getColumn(column).width = 6;
  sheet.getColumn(days + 5).width = 20;
  sheet.views = [{ state: "frozen", xSplit: 3, ySplit: 3 }];
  return workbook;
}

// Pemakaian (kartu stok) satu gudang satu bulan, bulan berjalan sampai hari ini. Lembar
// "Ringkasan": stok awal, masuk, keluar, dan stok akhir per barang. Lembar "Mutasi": setiap mutasi
// dengan stok sesudahnya (hanya barang terpilih bila itemId diisi), supaya bisa diolah di Excel.
export async function stockCardWorkbook(
  tx: Tx,
  user: UserContext,
  input: { month: string; warehouseId: number; itemId?: number },
) {
  assertSuperAdmin(user);
  const period = monthFromParam(input.month);
  const today = todayKey();
  const from = period.from as DateKey;
  const to = (period.to < today ? period.to : today) as DateKey;
  const warehouse = await tx.warehouse.findUniqueOrThrow({
    where: { id: input.warehouseId },
    select: { name: true },
  });
  const summary = await getStockCardSummary(tx, user, input.warehouseId, from, to);

  const workbook = new ExcelJS.Workbook();
  const overview = workbook.addWorksheet("Ringkasan");
  overview.addRow([`Pemakaian ${warehouse.name} ${period.label}`]).font = { bold: true, size: 14 };
  overview.addRow([
    `Periode ${from} sampai ${to}. Jumlah dalam satuan barang; nilai menurut harga rata-rata tertimbang bulanan.`,
  ]);
  styleHeader(
    overview.addRow([
      "Kode",
      "Barang",
      "Kategori",
      "Satuan",
      "Stok awal",
      "Masuk",
      "Keluar",
      "Stok akhir",
      "Pemakaian",
      "Barang terbuang",
      "Nilai stok awal",
      "Nilai pemakaian",
      "Nilai barang terbuang",
      "Nilai stok akhir",
    ]),
  );
  const money = (value: string | null) => (value === null ? null : Number(value));
  for (const row of summary) {
    const added = overview.addRow([
      row.code,
      row.name,
      row.category,
      row.unit,
      Number(row.opening),
      Number(row.in),
      Number(row.out),
      Number(row.closing),
      Number(row.usage),
      Number(row.waste),
      money(row.openingValue),
      money(row.usageValue),
      money(row.wasteValue),
      money(row.closingValue),
    ]);
    for (let column = 5; column <= 10; column++) added.getCell(column).numFmt = QUANTITY;
    for (let column = 11; column <= 14; column++) added.getCell(column).numFmt = RUPIAH;
  }
  overview.columns.forEach((column, index) => {
    column.width = [12, 32, 16, 10, 12, 12, 12, 12, 12, 12, 16, 16, 16, 16][index] ?? 12;
  });

  const ledger = workbook.addWorksheet("Mutasi");
  styleHeader(
    ledger.addRow([
      "Tanggal",
      "Kode",
      "Barang",
      "Satuan",
      "Keterangan",
      "Referensi",
      "Masuk",
      "Keluar",
      "Stok",
    ]),
  );
  const chosen = input.itemId
    ? summary.filter((row) => row.itemId === input.itemId)
    : summary.filter((row) => row.movements > 0);
  for (const row of chosen) {
    const card = await getStockCard(tx, user, input.warehouseId, row.itemId, from, to);
    if (!card) continue;
    const opening = ledger.addRow([
      from,
      row.code,
      row.name,
      row.unit,
      "Stok awal",
      null,
      null,
      null,
      Number(card.opening),
    ]);
    opening.getCell(9).numFmt = QUANTITY;
    for (const entry of card.entries) {
      const added = ledger.addRow([
        entry.date,
        row.code,
        row.name,
        row.unit,
        entry.label,
        entry.reference,
        entry.in === null ? null : Number(entry.in),
        entry.out === null ? null : Number(entry.out),
        Number(entry.balance),
      ]);
      for (let column = 7; column <= 9; column++) added.getCell(column).numFmt = QUANTITY;
    }
  }
  ledger.columns.forEach((column, index) => {
    column.width = [12, 12, 28, 10, 40, 18, 12, 12, 12][index] ?? 12;
  });
  return workbook;
}

// Stok saat ini satu gudang (menu Stok Barang): stok, stok minimum, status, harga rata-rata bulan
// ini, dan nilai.
export async function stockWorkbook(tx: Tx, user: UserContext, input: { warehouseId: number }) {
  assertSuperAdmin(user);
  const today = todayKey();
  const warehouse = await tx.warehouse.findUniqueOrThrow({
    where: { id: input.warehouseId },
    select: { name: true },
  });
  const rows = await getSuperStock(tx, user, input.warehouseId, today);

  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Stok");
  sheet.addRow([`Stok ${warehouse.name} per ${today}`]).font = { bold: true, size: 14 };
  styleHeader(
    sheet.addRow([
      "Kode",
      "Barang",
      "Kategori",
      "Satuan",
      "Stok",
      "Stok minimum",
      "Status",
      "Harga rata-rata",
      "Nilai",
    ]),
  );
  for (const row of rows) {
    const quantity = Number(row.quantity);
    const minStock = Number(row.minStock);
    const added = sheet.addRow([
      row.code,
      row.name,
      row.category,
      row.unit,
      quantity,
      minStock,
      stockStatusLabel[getStockStatus(quantity, minStock)],
      row.pricePerUnit === null ? null : Number(row.pricePerUnit),
      row.value === null ? null : Number(row.value),
    ]);
    added.getCell(5).numFmt = QUANTITY;
    added.getCell(6).numFmt = QUANTITY;
    added.getCell(8).numFmt = RUPIAH;
    added.getCell(9).numFmt = RUPIAH;
  }
  sheet.columns.forEach((column, index) => {
    column.width = [12, 32, 16, 10, 12, 14, 14, 16, 16][index] ?? 12;
  });
  return workbook;
}
