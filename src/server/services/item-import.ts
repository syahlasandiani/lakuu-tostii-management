import "server-only";

import ExcelJS from "exceljs";

import { Prisma, type Unit } from "@/generated/prisma/client";
import { parseMoney } from "@/lib/money";
import type { UserContext } from "@/server/auth/current-user";
import { writeAudit } from "@/server/audit";
import type { Tx } from "@/server/db";
import { BusinessError } from "@/server/errors";
import { assertSuperAdmin } from "@/server/permissions";
import { createItem, ITEM_CODE_PATTERN, updateItem } from "@/server/services/items";
import { isMonthClosed } from "@/server/services/periods";
import { addPrice, getPriceOn } from "@/server/services/prices";
import { type DateKey } from "@/server/time";

// Impor master barang dari Excel (spesifikasi 6.4). Kolom: kode, nama, kategori, satuan, harga,
// gudang (tanpa membedakan huruf besar-kecil dan urutan). Pratinjau tidak menyimpan apa pun;
// Simpan impor menyimpan semua baris dalam satu transaksi, satu baris salah membatalkan semuanya.

export const IMPORT_COLUMNS = ["kode", "nama", "kategori", "satuan", "harga", "gudang"] as const;
export const MAX_IMPORT_BYTES = 1024 * 1024;
const MAX_IMPORT_ROWS = 2000;

export type ImportRow = {
  row: number;
  code: string;
  name: string;
  category: string;
  unit: string;
  // Teks harga seperti di sel; priceIsNumber bila selnya sel angka (dipakai apa adanya).
  price: string;
  priceIsNumber: boolean;
  warehouses: string;
};

export type ImportStatus = "new" | "updated" | "unchanged";

export type CheckedRow = ImportRow & {
  status: ImportStatus;
  errors: string[];
  warnings: string[];
};

// Satuan yang diterima (spesifikasi 3.3, ditambah ml untuk data Tostii).
const UNITS: readonly Unit[] = ["liter", "ml", "kg", "gram", "pcs", "pack"];

function cellText(value: ExcelJS.CellValue): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "object") {
    if ("result" in value) return cellText(value.result as ExcelJS.CellValue);
    if ("text" in value) return String(value.text).trim();
    if ("richText" in value)
      return value.richText
        .map((part) => part.text)
        .join("")
        .trim();
  }
  return String(value).trim();
}

function isNumberCell(value: ExcelJS.CellValue): boolean {
  if (typeof value === "number") return true;
  return typeof value === "object" && value !== null && "result" in value
    ? typeof value.result === "number"
    : false;
}

// Membaca baris dari lembar pertama. Baris pertama adalah kepala kolom; baris kosong dilewati.
export async function parseItemWorkbook(data: ArrayBuffer): Promise<ImportRow[]> {
  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(data);
  } catch {
    throw new BusinessError("FILE_UNREADABLE");
  }
  const sheet = workbook.worksheets[0];
  if (!sheet) throw new BusinessError("FILE_UNREADABLE");
  const header = (sheet.getRow(1).values as ExcelJS.CellValue[])
    .slice(1)
    .map((value) => cellText(value).toLowerCase());
  const missing = IMPORT_COLUMNS.filter((name) => !header.includes(name));
  if (missing.length > 0) {
    throw new BusinessError(
      "FILE_UNREADABLE",
      `Kolom yang belum ada di baris pertama: ${missing.join(", ")}.`,
    );
  }
  const column = (name: string) => header.indexOf(name) + 1;
  const rows: ImportRow[] = [];
  sheet.eachRow((row, number) => {
    if (number === 1) return;
    const get = (name: string) => cellText(row.getCell(column(name)).value);
    const entry: ImportRow = {
      row: number,
      code: get("kode").toUpperCase(),
      name: get("nama"),
      category: get("kategori"),
      unit: get("satuan").toLowerCase(),
      price: get("harga"),
      priceIsNumber: isNumberCell(row.getCell(column("harga")).value),
      warehouses: get("gudang"),
    };
    const filled = [
      entry.code,
      entry.name,
      entry.category,
      entry.unit,
      entry.price,
      entry.warehouses,
    ];
    if (filled.some((value) => value !== "")) rows.push(entry);
  });
  if (rows.length === 0) throw new BusinessError("FILE_UNREADABLE", "Berkas tidak berisi barang.");
  if (rows.length > MAX_IMPORT_ROWS) {
    throw new BusinessError("FILE_UNREADABLE", "Berkas maksimal 2000 baris barang.");
  }
  return rows;
}

// Harga dari sel: sel angka dipakai apa adanya, sel teks dibaca dengan aturan harga (3.2).
function readPrice(row: ImportRow): { value: string | null; error: string | null } {
  if (row.price === "") return { value: null, error: null };
  if (row.priceIsNumber) {
    const value = new Prisma.Decimal(row.price);
    if (value.isNegative()) return { value: null, error: "Angka tidak boleh kurang dari 0." };
    if (value.decimalPlaces() > 2) {
      return { value: null, error: "Paling banyak 2 angka di belakang koma, misalnya 530,5." };
    }
    return { value: value.toString(), error: null };
  }
  const parsed = parseMoney(row.price, { allowDecimals: true });
  if (parsed.kind === "valid") return { value: parsed.value, error: null };
  return { value: null, error: parsed.kind === "invalid" ? parsed.message : null };
}

type Plan = {
  row: CheckedRow;
  itemId: number | null;
  categoryId: number | null;
  unit: Unit | null;
  price: string | null;
  priceChanged: boolean;
  newWarehouseIds: number[];
  allWarehouseIds: number[];
};

async function plan(tx: Tx, rows: ImportRow[], effectiveFrom: DateKey) {
  const [categories, warehouses, existing] = [
    await tx.category.findMany({ select: { id: true, name: true } }),
    await tx.warehouse.findMany({ select: { id: true, name: true } }),
    await tx.item.findMany({
      where: { code: { in: rows.map((row) => row.code), mode: "insensitive" } },
      include: { warehouseItems: { select: { warehouseId: true } } },
    }),
  ];
  const firstRow = new Map<string, number>();
  const plans: Plan[] = [];
  for (const row of rows) {
    const errors: string[] = [];
    const warnings: string[] = [];

    if (!row.code) errors.push("Kode wajib diisi.");
    else if (!ITEM_CODE_PATTERN.test(row.code)) {
      errors.push("Kode maksimal 30 karakter: huruf, angka, titik, strip, atau garis bawah.");
    } else if (firstRow.has(row.code)) {
      errors.push(`Kode ${row.code} sudah ada di baris ${firstRow.get(row.code)}.`);
    }
    if (row.code && !firstRow.has(row.code)) firstRow.set(row.code, row.row);
    const item = existing.find((candidate) => candidate.code.toUpperCase() === row.code) ?? null;

    if (!row.name) errors.push("Nama wajib diisi.");
    else if (row.name.length > 120) errors.push("Nama maksimal 120 karakter.");

    const category =
      categories.find((candidate) => candidate.name.toLowerCase() === row.category.toLowerCase()) ??
      null;
    if (!row.category) errors.push("Kategori wajib diisi.");
    else if (!category) {
      errors.push(
        `Kategori "${row.category}" belum ada. Tambahkan dulu di menu Barang › Kategori.`,
      );
    }

    const unit = (UNITS as readonly string[]).includes(row.unit) ? (row.unit as Unit) : null;
    if (!unit) errors.push("Satuan harus liter, ml, kg, gram, pcs, atau pack.");
    else if (item && item.unit !== unit) {
      errors.push(`Satuan harus sama dengan satuan barang yang ada (${item.unit}).`);
    }

    const price = readPrice(row);
    if (price.error) errors.push(price.error);
    if (price.value === null && !price.error && !item) warnings.push("Belum ada harga.");
    if (price.value !== null && new Prisma.Decimal(price.value).lessThan(100)) {
      warnings.push(
        "Harga di bawah Rp100. Periksa apakah harga terbaca benar (misalnya 37.000 terbaca 37).",
      );
    }
    let priceChanged = price.value !== null;
    if (item && price.value !== null) {
      const current = await getPriceOn(tx, item.id, effectiveFrom);
      priceChanged = !current || !current.pricePerUnit.equals(price.value);
    }

    // Nama gudang dipisah koma (nama pendek diterima) atau "semua".
    const names =
      row.warehouses.toLowerCase() === "semua"
        ? warehouses.map((warehouse) => warehouse.name)
        : row.warehouses
            .split(",")
            .map((name) => name.trim().replace(/^gudang\s+/i, ""))
            .filter(Boolean);
    const allWarehouseIds: number[] = [];
    for (const name of names) {
      const found = warehouses.find(
        (warehouse) => warehouse.name.toLowerCase() === name.toLowerCase(),
      );
      if (found) allWarehouseIds.push(found.id);
      else errors.push(`Gudang "${name}" tidak dikenal.`);
    }
    if (names.length === 0) warnings.push("Belum terdaftar di gudang mana pun.");
    const registered = new Set(item?.warehouseItems.map((entry) => entry.warehouseId) ?? []);
    const newWarehouseIds = allWarehouseIds.filter((id) => !registered.has(id));

    const changed =
      !item ||
      item.name !== row.name ||
      (category !== null && item.categoryId !== category.id) ||
      priceChanged ||
      newWarehouseIds.length > 0;
    const status: ImportStatus = !item ? "new" : changed ? "updated" : "unchanged";
    plans.push({
      row: { ...row, status, errors, warnings },
      itemId: item?.id ?? null,
      categoryId: category?.id ?? null,
      unit,
      price: price.value,
      priceChanged,
      newWarehouseIds,
      allWarehouseIds,
    });
  }
  return plans;
}

// Pratinjau: tidak menyimpan apa pun.
export async function checkImport(
  tx: Tx,
  user: UserContext,
  rows: ImportRow[],
  effectiveFrom: DateKey,
) {
  assertSuperAdmin(user);
  if (await isMonthClosed(tx, effectiveFrom)) throw new BusinessError("PRICE_MONTH_CLOSED");
  const plans = await plan(tx, rows, effectiveFrom);
  const checked = plans.map((entry) => entry.row);
  return { rows: checked, valid: checked.every((row) => row.errors.length === 0) };
}

// Menyimpan semua baris dalam satu transaksi; satu baris salah membatalkan semuanya.
export async function importItems(
  tx: Tx,
  user: UserContext,
  rows: ImportRow[],
  effectiveFrom: DateKey,
) {
  assertSuperAdmin(user);
  if (await isMonthClosed(tx, effectiveFrom)) throw new BusinessError("PRICE_MONTH_CLOSED");
  const plans = await plan(tx, rows, effectiveFrom);
  if (plans.some((entry) => entry.row.errors.length > 0)) {
    throw new BusinessError("IMPORT_INVALID", undefined, {
      rows: plans.map((entry) => entry.row),
    });
  }
  let count = 0;
  for (const entry of plans) {
    if (entry.row.status === "unchanged") continue;
    count += 1;
    let itemId = entry.itemId;
    if (itemId === null) {
      const created = await createItem(tx, user, {
        code: entry.row.code,
        name: entry.row.name,
        categoryId: entry.categoryId!,
        unit: entry.unit!,
        pricePerUnit: entry.price,
        priceEffectiveFrom: effectiveFrom,
      });
      itemId = created.id;
    } else {
      await updateItem(tx, user, itemId, {
        code: entry.row.code,
        name: entry.row.name,
        categoryId: entry.categoryId!,
        unit: entry.unit!,
      });
      // Untuk kode lama, harga ditambah sebagai baris baru hanya bila berbeda.
      if (entry.price !== null && entry.priceChanged) {
        await addPrice(tx, user, { itemId, pricePerUnit: entry.price, effectiveFrom });
      }
    }
    // Pendaftaran gudang baru diberi stok minimum 0; pendaftaran lama tidak diubah.
    if (entry.newWarehouseIds.length > 0) {
      await tx.warehouseItem.createMany({
        data: entry.newWarehouseIds.map((warehouseId) => ({
          itemId: itemId!,
          warehouseId,
          minStock: 0,
        })),
      });
      await writeAudit(tx, {
        tableName: "warehouse_items",
        recordId: itemId,
        action: "create",
        newValues: { warehouseIds: entry.newWarehouseIds, minStock: "0" },
        userId: user.userId,
      });
    }
  }
  return count;
}

// Templat kosong dengan satu contoh baris.
export function itemTemplateWorkbook() {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Barang");
  sheet.addRow([...IMPORT_COLUMNS]).font = { bold: true };
  sheet.addRow(["BHN-201", "Susu UHT 1 L", "Bahan", "liter", 17000, "semua"]);
  sheet.columns.forEach((column) => (column.width = 18));
  return workbook;
}
