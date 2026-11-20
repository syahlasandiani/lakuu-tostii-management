"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { parseMoney } from "@/lib/money";
import { parseQuantity } from "@/lib/quantity";
import { requireActionUser } from "@/server/auth/current-user";
import { db } from "@/server/db";
import { BusinessError, runAction, type ActionResult } from "@/server/errors";
import {
  createOutletAccount,
  deactivateOutletAccount,
  deleteOutletAccount,
  resetPassword,
  updateOutletAccount,
} from "@/server/services/accounts";
import {
  checkImport,
  importItems,
  MAX_IMPORT_BYTES,
  parseItemWorkbook,
  type CheckedRow,
  type ImportRow,
} from "@/server/services/item-import";
import {
  createCategory,
  createItem,
  deleteItem,
  renameCategory,
  setItemStatus,
  setWarehouseItems,
  updateItem,
} from "@/server/services/items";
import { addPrice } from "@/server/services/prices";
import { isValidDateKey } from "@/server/time";

const ITEMS_PATH = "/super/items";
const ACCOUNTS_PATH = "/super/accounts";

const units = ["liter", "ml", "kg", "gram", "pcs", "pack"] as const;

const text = (label: string, max = 120) =>
  z.string().trim().min(1, `${label} wajib diisi.`).max(max, `${label} terlalu panjang.`);
const id = z.coerce.number().int().positive();
const dateKey = z.string().refine((value) => isValidDateKey(value), "Tanggal belum benar.");
// Harga per satuan (spesifikasi 3.2): titik ribuan, koma desimal maks. 2 angka.
const money = z.string().transform((value, ctx) => {
  const parsed = parseMoney(value, { allowDecimals: true });
  if (parsed.kind !== "valid") {
    ctx.addIssue({
      code: "custom",
      message: parsed.kind === "invalid" ? parsed.message : "Angka belum diisi.",
    });
    return z.NEVER;
  }
  return parsed.value;
});
// Harga awal barang baru boleh kosong.
const optionalMoney = z.string().transform((value, ctx) => {
  if (value.trim() === "") return null;
  const parsed = parseMoney(value, { allowDecimals: true });
  if (parsed.kind !== "valid") {
    ctx.addIssue({ code: "custom", message: parsed.kind === "invalid" ? parsed.message : "" });
    return z.NEVER;
  }
  return parsed.value;
});
const quantity = z.string().transform((value, ctx) => {
  const parsed = parseQuantity(value === "" ? "0" : value);
  if (parsed.kind !== "valid") {
    ctx.addIssue({
      code: "custom",
      message: parsed.kind === "invalid" ? parsed.message : "Jumlah belum diisi.",
    });
    return z.NEVER;
  }
  return parsed.text;
});

function invalid(error: z.ZodError): ActionResult<never> {
  return {
    ok: false,
    code: "INVALID_INPUT",
    message: error.issues[0]?.message ?? "Isian belum benar.",
  };
}

// Menjalankan satu perubahan master dalam satu transaksi, khusus Super Admin.
async function superAction<T>(
  path: string,
  fn: (user: Awaited<ReturnType<typeof requireActionUser>>) => Promise<T>,
) {
  const result = await runAction(async () => {
    const user = await requireActionUser("super_admin");
    return fn(user);
  });
  if (result.ok) revalidatePath(path, "layout");
  return result;
}

// ───────── Barang ─────────

const itemSchema = z.object({
  code: text("Kode", 30)
    .regex(/^[A-Za-z0-9._-]+$/, "Kode hanya huruf, angka, titik, strip, dan garis bawah.")
    .transform((value) => value.toUpperCase()),
  name: text("Nama barang"),
  categoryId: id,
  unit: z.enum(units, { message: "Pilih satuan." }),
});

// Barang baru langsung bisa didaftarkan ke beberapa gudang (centang "warehouse"), stok minimum 0.
export async function createItemAction(
  _prev: ActionResult | null,
  form: FormData,
): Promise<ActionResult<{ itemId: number }>> {
  const parsed = itemSchema
    .extend({ pricePerUnit: optionalMoney, priceEffectiveFrom: dateKey })
    .safeParse(Object.fromEntries(form));
  if (!parsed.success) return invalid(parsed.error);
  const warehouseIds = form.getAll("warehouse").map(Number).filter(Number.isInteger);
  return superAction(ITEMS_PATH, async (user) => {
    const item = await db.$transaction(async (tx) => {
      const created = await createItem(tx, user, parsed.data);
      if (warehouseIds.length > 0) {
        await setWarehouseItems(
          tx,
          user,
          created.id,
          warehouseIds.map((warehouseId) => ({ warehouseId, minStock: "0" })),
        );
      }
      return created;
    });
    return { itemId: item.id };
  });
}

export async function updateItemAction(
  _prev: ActionResult | null,
  form: FormData,
): Promise<ActionResult> {
  const parsed = itemSchema.extend({ itemId: id }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return invalid(parsed.error);
  const { itemId, ...fields } = parsed.data;
  return superAction(ITEMS_PATH, async (user) => {
    await db.$transaction((tx) => updateItem(tx, user, itemId, fields));
    return undefined;
  });
}

export async function setItemActiveAction(itemId: number, active: boolean): Promise<ActionResult> {
  return superAction(ITEMS_PATH, async (user) => {
    await db.$transaction((tx) => setItemStatus(tx, user, itemId, active ? "active" : "inactive"));
    return undefined;
  });
}

export async function deleteItemAction(
  itemId: number,
): Promise<ActionResult<{ outcome: "deleted" | "deactivated" }>> {
  return superAction(ITEMS_PATH, async (user) => ({
    outcome: await db.$transaction((tx) => deleteItem(tx, user, itemId)),
  }));
}

export async function addPriceAction(
  _prev: ActionResult | null,
  form: FormData,
): Promise<ActionResult> {
  const parsed = z
    .object({ itemId: id, pricePerUnit: money, effectiveFrom: dateKey })
    .safeParse(Object.fromEntries(form));
  if (!parsed.success) return invalid(parsed.error);
  return superAction(ITEMS_PATH, async (user) => {
    await db.$transaction((tx) => addPrice(tx, user, parsed.data));
    return undefined;
  });
}

export async function setWarehouseItemsAction(
  _prev: ActionResult | null,
  form: FormData,
): Promise<ActionResult> {
  const itemId = id.safeParse(form.get("itemId"));
  if (!itemId.success)
    return { ok: false, code: "INVALID_INPUT", message: "Barang tidak dikenali." };

  // Setiap gudang yang dicentang mengirim "warehouse" berisi id-nya dan "minStock-<id>".
  const entries: { warehouseId: number; minStock: string }[] = [];
  for (const raw of form.getAll("warehouse")) {
    const warehouseId = Number(raw);
    const minStock = quantity.safeParse(String(form.get(`minStock-${warehouseId}`) ?? ""));
    if (!minStock.success) return invalid(minStock.error);
    entries.push({ warehouseId, minStock: minStock.data });
  }
  return superAction(ITEMS_PATH, async (user) => {
    await db.$transaction((tx) => setWarehouseItems(tx, user, itemId.data, entries));
    return undefined;
  });
}

export async function createCategoryAction(
  _prev: ActionResult | null,
  form: FormData,
): Promise<ActionResult> {
  const parsed = z.object({ name: text("Nama kategori", 60) }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return invalid(parsed.error);
  return superAction(ITEMS_PATH, async (user) => {
    await db.$transaction((tx) => createCategory(tx, user, parsed.data.name));
    return undefined;
  });
}

export async function renameCategoryAction(
  _prev: ActionResult | null,
  form: FormData,
): Promise<ActionResult> {
  const parsed = z
    .object({ categoryId: id, name: text("Nama kategori", 60) })
    .safeParse(Object.fromEntries(form));
  if (!parsed.success) return invalid(parsed.error);
  return superAction(ITEMS_PATH, async (user) => {
    await db.$transaction((tx) =>
      renameCategory(tx, user, parsed.data.categoryId, parsed.data.name),
    );
    return undefined;
  });
}

// ───────── Akun admin outlet ─────────

const accountSchema = z.object({ name: text("Nama", 120), warehouseId: id });
const emailSchema = z.string().trim().toLowerCase().email("Format email belum benar.");
export type IssuedPassword = { email: string; temporaryPassword: string };

export async function createAccountAction(
  _prev: ActionResult | null,
  form: FormData,
): Promise<ActionResult<IssuedPassword>> {
  const parsed = accountSchema.extend({ email: emailSchema }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return invalid(parsed.error);
  // Satu-satunya kesempatan kata sandi sementara terlihat; yang disimpan hanya hash-nya.
  return superAction(ACCOUNTS_PATH, async (user) =>
    db.$transaction((tx) => createOutletAccount(tx, user, parsed.data)),
  );
}

export async function updateAccountAction(
  _prev: ActionResult | null,
  form: FormData,
): Promise<ActionResult> {
  const parsed = accountSchema.extend({ userId: id }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return invalid(parsed.error);
  const { userId, ...fields } = parsed.data;
  return superAction(ACCOUNTS_PATH, async (user) => {
    await db.$transaction((tx) => updateOutletAccount(tx, user, userId, fields));
    return undefined;
  });
}

export async function deactivateAccountAction(userId: number): Promise<ActionResult> {
  return superAction(ACCOUNTS_PATH, async (user) => {
    await db.$transaction((tx) => deactivateOutletAccount(tx, user, userId));
    return undefined;
  });
}

export async function resetPasswordAction(
  _prev: ActionResult | null,
  form: FormData,
): Promise<ActionResult<IssuedPassword>> {
  const parsed = z.object({ userId: id }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return invalid(parsed.error);
  return superAction(ACCOUNTS_PATH, async (user) => {
    if (parsed.data.userId === user.userId) {
      throw new BusinessError("INVALID_INPUT", "Ganti kata sandi Anda sendiri lewat menu akun.");
    }
    return db.$transaction((tx) => resetPassword(tx, user, parsed.data.userId));
  });
}

export async function deleteAccountAction(
  userId: number,
): Promise<ActionResult<{ outcome: "deleted" | "deactivated" }>> {
  return superAction(ACCOUNTS_PATH, async (user) => ({
    outcome: await db.$transaction((tx) => deleteOutletAccount(tx, user, userId)),
  }));
}

// ───────── Impor master barang ─────────

// Pratinjau impor (spesifikasi 6.4): berkas .xlsx maksimal 1 MB; satu "Harga berlaku mulai"
// untuk seluruh berkas.
export async function previewImportAction(
  form: FormData,
): Promise<ActionResult<{ rows: CheckedRow[]; valid: boolean }>> {
  const file = form.get("file");
  const effectiveFrom = String(form.get("effectiveFrom") ?? "");
  if (!isValidDateKey(effectiveFrom)) {
    return { ok: false, code: "INVALID_INPUT", message: "Isi tanggal harga berlaku mulai." };
  }
  if (!(file instanceof File) || file.size === 0 || file.size > MAX_IMPORT_BYTES) {
    return {
      ok: false,
      code: "FILE_UNREADABLE",
      message:
        "Berkas tidak bisa dibaca. Unggah berkas Excel (.xlsx) sesuai format, maksimal 1 MB.",
    };
  }
  return runAction(async () => {
    const user = await requireActionUser("super_admin");
    const rows = await parseItemWorkbook(await file.arrayBuffer());
    return checkImport(db, user, rows, effectiveFrom);
  });
}

const importRow = z.object({
  row: z.number().int(),
  code: z.string().max(40),
  name: z.string().max(200),
  category: z.string().max(100),
  unit: z.string().max(40),
  price: z.string().max(40),
  priceIsNumber: z.boolean(),
  warehouses: z.string().max(500),
});

export async function importItemsAction(
  rows: ImportRow[],
  effectiveFrom: string,
): Promise<ActionResult<{ count: number }>> {
  const parsed = z.array(importRow).min(1).max(2000).safeParse(rows);
  if (!parsed.success) return invalid(parsed.error);
  if (!isValidDateKey(effectiveFrom)) {
    return { ok: false, code: "INVALID_INPUT", message: "Isi tanggal harga berlaku mulai." };
  }
  return superAction(ITEMS_PATH, async (user) => ({
    count: await db.$transaction((tx) => importItems(tx, user, parsed.data, effectiveFrom), {
      timeout: 120_000,
    }),
  }));
}
