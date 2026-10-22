import "server-only";

import ExcelJS from "exceljs";

import type { Unit } from "@/generated/prisma/client";
import { parseMoney } from "@/lib/money";
import type { UserContext } from "@/server/auth/current-user";
import { writeAudit } from "@/server/audit";
import type { Tx } from "@/server/db";
import { BusinessError } from "@/server/errors";
import { assertSuperAdmin } from "@/server/permissions";
import { createItem, setWarehouseItems } from "@/server/services/items";
import { todayKey } from "@/server/time";

// Impor master barang dari Excel (spesifikasi KF-38): kolom Kode, Nama, Kategori, Satuan, Harga,
// Gudang, dan Stok minimum (opsional). Pratinjau dulu; disimpan semua atau tidak sama sekali.

export const IMPORT_COLUMNS = [
  "Kode",
  "Nama",
  "Kategori",
  "Satuan",
  "Harga",
  "Gudang",
  "Stok minimum",
] as const;

export type ImportRow = {
  row: number;
  code: string;
  name: string;
  category: string;
  unit: string;
  price: string;
  warehouses: string;
  minStock: string;
};

export type CheckedRow = ImportRow & {
  errors: string[];
  newCategory: boolean;
  unitValue: Unit | null;
  priceValue: string | null;
  warehouseIds: number[];
};

const UNITS: Record<string, Unit> = {
  liter: "liter",
  l: "liter",
  lt: "liter",
  ml: "ml",
  mililiter: "ml",
  kg: "kg",
  kilogram: "kg",
  gram: "gram",
  gr: "gram",
  g: "gram",
  pcs: "pcs",
  pc: "pcs",
  buah: "pcs",
  pack: "pack",
  pak: "pack",
};

function cellText(value: ExcelJS.CellValue): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "object") {
    if ("result" in value) return cellText(value.result as ExcelJS.CellValue);
    if ("text" in value) return String(value.text);
    if ("richText" in value) return value.richText.map((part) => part.text).join("");
  }
  return String(value).trim();
}

// Membaca baris-baris dari lembar pertama. Baris pertama harus judul kolom.
export async function parseItemWorkbook(data: ArrayBuffer): Promise<ImportRow[]> {
  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(data);
  } catch {
    throw new BusinessError("IMPORT_INVALID", "Berkas bukan Excel (.xlsx) yang bisa dibaca.");
  }
  const sheet = workbook.worksheets[0];
  if (!sheet) throw new BusinessError("IMPORT_INVALID", "Berkas tidak punya lembar.");
  const header = (sheet.getRow(1).values as ExcelJS.CellValue[]).slice(1).map(cellText);
  const index = (name: string) =>
    header.findIndex((value) => value.toLowerCase() === name.toLowerCase());
  const missing = IMPORT_COLUMNS.slice(0, 6).filter((name) => index(name) === -1);
  if (missing.length > 0) {
    throw new BusinessError(
      "IMPORT_INVALID",
      `Kolom belum ada: ${missing.join(", ")}. Pakai templat.`,
    );
  }
  const rows: ImportRow[] = [];
  sheet.eachRow((row, number) => {
    if (number === 1) return;
    const get = (name: string) => {
      const column = index(name);
      return column === -1 ? "" : cellText(row.getCell(column + 1).value);
    };
    const entry = {
      row: number,
      code: get("Kode").toUpperCase(),
      name: get("Nama"),
      category: get("Kategori"),
      unit: get("Satuan"),
      price: get("Harga"),
      warehouses: get("Gudang"),
      minStock: get("Stok minimum"),
    };
    if (Object.values(entry).some((value) => typeof value === "string" && value !== "")) {
      rows.push(entry);
    }
  });
  if (rows.length === 0) throw new BusinessError("IMPORT_INVALID", "Tidak ada baris barang.");
  if (rows.length > 1000)
    throw new BusinessError("IMPORT_INVALID", "Paling banyak 1.000 barang sekali impor.");
  return rows;
}

// Memeriksa setiap baris tanpa menyimpan apa pun.
export async function checkImport(tx: Tx, user: UserContext, rows: ImportRow[]) {
  assertSuperAdmin(user);
  const [categories, warehouses, existing] = [
    await tx.category.findMany({ select: { id: true, name: true } }),
    await tx.warehouse.findMany({ select: { id: true, name: true } }),
    await tx.item.findMany({
      where: { code: { in: rows.map((row) => row.code) } },
      select: { code: true },
    }),
  ];
  const taken = new Set(existing.map((item) => item.code));
  const seen = new Set<string>();
  const categoryNames = new Set(categories.map((category) => category.name.toLowerCase()));

  const checked: CheckedRow[] = rows.map((row) => {
    const errors: string[] = [];
    if (!/^[A-Z0-9-]{1,20}$/.test(row.code))
      errors.push("Kode wajib, huruf/angka/tanda hubung, maks. 20.");
    else if (taken.has(row.code)) errors.push("Kode sudah dipakai barang lain.");
    else if (seen.has(row.code)) errors.push("Kode muncul dua kali di berkas.");
    seen.add(row.code);
    if (!row.name || row.name.length > 100) errors.push("Nama wajib, maks. 100 karakter.");
    if (!row.category) errors.push("Kategori wajib.");
    const unitValue = UNITS[row.unit.toLowerCase()] ?? null;
    if (!unitValue) errors.push("Satuan harus liter, ml, kg, gram, pcs, atau pack.");
    const money = parseMoney(row.price.replace(/\.0+$/, ""), { allowDecimals: true });
    const priceValue = money.kind === "valid" ? money.value : null;
    if (!priceValue) errors.push("Harga harus angka rupiah, misalnya 17.000.");
    const names =
      row.warehouses.toLowerCase() === "semua"
        ? warehouses.map((warehouse) => warehouse.name)
        : row.warehouses
            .split(",")
            .map((name) => name.trim())
            .filter(Boolean);
    const warehouseIds: number[] = [];
    for (const name of names) {
      const found = warehouses.find(
        (warehouse) => warehouse.name.toLowerCase() === name.toLowerCase(),
      );
      if (found) warehouseIds.push(found.id);
      else errors.push(`Gudang "${name}" tidak dikenal.`);
    }
    if (names.length === 0) errors.push('Gudang wajib, pisahkan dengan koma atau tulis "Semua".');
    if (row.minStock && !/^\d+([.,]\d{1,3})?$/.test(row.minStock))
      errors.push("Stok minimum harus angka.");
    return {
      ...row,
      errors,
      newCategory: row.category !== "" && !categoryNames.has(row.category.toLowerCase()),
      unitValue,
      priceValue,
      warehouseIds,
    };
  });
  return {
    rows: checked,
    valid: checked.every((row) => row.errors.length === 0),
    newCategories: [
      ...new Set(checked.filter((row) => row.newCategory).map((row) => row.category)),
    ],
  };
}

// Menyimpan semua baris dalam satu transaksi; satu baris salah membatalkan semuanya.
export async function importItems(tx: Tx, user: UserContext, rows: ImportRow[]) {
  const result = await checkImport(tx, user, rows);
  if (!result.valid) throw new BusinessError("IMPORT_INVALID", undefined, { rows: result.rows });
  const categoryIds = new Map(
    (await tx.category.findMany()).map((category) => [category.name.toLowerCase(), category.id]),
  );
  for (const name of result.newCategories) {
    const category = await tx.category.create({ data: { name } });
    categoryIds.set(name.toLowerCase(), category.id);
  }
  for (const row of result.rows) {
    const item = await createItem(tx, user, {
      code: row.code,
      name: row.name,
      categoryId: categoryIds.get(row.category.toLowerCase())!,
      unit: row.unitValue!,
      pricePerUnit: row.priceValue!,
      priceEffectiveFrom: todayKey(),
    });
    await setWarehouseItems(
      tx,
      user,
      item.id,
      row.warehouseIds.map((warehouseId) => ({
        warehouseId,
        minStock: (row.minStock || "0").replace(",", "."),
      })),
    );
  }
  await writeAudit(tx, {
    tableName: "items",
    recordId: "import",
    action: "create",
    newValues: { count: result.rows.length, codes: result.rows.map((row) => row.code) },
    userId: user.userId,
  });
  return result.rows.length;
}

// Templat kosong dengan satu contoh baris.
export function itemTemplateWorkbook() {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Barang");
  sheet.addRow([...IMPORT_COLUMNS]).font = { bold: true };
  sheet.addRow(["BHN-101", "Susu UHT 1 L", "Bahan", "liter", 17000, "Semua", 3]);
  sheet.columns.forEach((column) => (column.width = 18));
  return workbook;
}
