"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { requireActionUser } from "@/server/auth/current-user";
import { db } from "@/server/db";
import { runAction, type ActionResult } from "@/server/errors";
import { createExpense, deleteExpense, updateExpense } from "@/server/services/expenses";
import {
  checkImport,
  importItems,
  MAX_IMPORT_BYTES,
  parseItemWorkbook,
  type CheckedRow,
  type ImportRow,
} from "@/server/services/item-import";
import { closeMonth } from "@/server/services/periods";
import { cancelReimbursement, markReimbursed } from "@/server/services/reimbursements";
import { isValidDateKey } from "@/server/time";

const dateKey = z.string().refine(isValidDateKey, "Tanggal belum benar.");
const month = z.string().regex(/^\d{4}-\d{2}$/, "Bulan belum benar.");
const reason = z.string().trim().min(3, "Tulis alasan.").max(300);
const id = z.number().int().positive();

function invalid(error: z.ZodError): Extract<ActionResult, { ok: false }> {
  return {
    ok: false,
    code: "INVALID_INPUT",
    message: error.issues[0]?.message ?? "Isian belum benar.",
  };
}

function refreshFinance() {
  revalidatePath("/super/expenses");
  revalidatePath("/super/dashboard");
  revalidatePath("/super/finance", "layout");
  revalidatePath("/super/stock", "layout");
}

async function superRun<T>(
  fn: (user: Awaited<ReturnType<typeof requireActionUser>>) => Promise<T>,
) {
  const result = await runAction(async () => fn(await requireActionUser("super_admin")));
  if (result.ok) refreshFinance();
  return result;
}

// ───────── Biaya operasional ─────────

const expenseSchema = z.object({
  date: dateKey,
  warehouseId: id,
  category: z.enum(["electricity", "dues", "internet", "other"], { message: "Pilih kategori." }),
  description: z.string().trim().max(200).nullable(),
  amount: z.string().regex(/^[1-9]\d{0,12}$/, "Nominal harus lebih dari 0."),
  paidById: id,
});

export async function saveExpenseAction(
  input: z.input<typeof expenseSchema> & { expenseId?: number },
): Promise<ActionResult> {
  const parsed = expenseSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  return superRun(async (user) => {
    await db.$transaction(async (tx) => {
      if (input.expenseId) {
        await updateExpense(tx, user, input.expenseId, parsed.data);
      } else {
        await createExpense(tx, user, parsed.data);
      }
    });
    return undefined;
  });
}

export async function deleteExpenseAction(expenseId: number, why: string): Promise<ActionResult> {
  const parsed = z.object({ expenseId: id, why: reason }).safeParse({ expenseId, why });
  if (!parsed.success) return invalid(parsed.error);
  return superRun(async (user) => {
    await db.$transaction((tx) => deleteExpense(tx, user, expenseId, parsed.data.why));
    return undefined;
  });
}

// ───────── Reimburse ─────────

const paySchema = z.object({
  payeeId: id,
  month,
  purchaseIds: z.array(id).min(1, "Pilih minimal satu pembelian."),
  paidOn: dateKey,
  note: z.string().trim().max(200).nullable(),
});

export async function markReimbursedAction(
  input: z.input<typeof paySchema>,
): Promise<ActionResult> {
  const parsed = paySchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  return superRun(async (user) => {
    await db.$transaction((tx) => markReimbursed(tx, user, parsed.data));
    return undefined;
  });
}

export async function cancelReimbursementAction(
  reimbursementId: number,
  why: string,
): Promise<ActionResult> {
  const parsed = z.object({ reimbursementId: id, why: reason }).safeParse({ reimbursementId, why });
  if (!parsed.success) return invalid(parsed.error);
  return superRun(async (user) => {
    await db.$transaction((tx) => cancelReimbursement(tx, user, reimbursementId, parsed.data.why));
    return undefined;
  });
}

// ───────── Akhiri bulan ─────────

export async function closeMonthAction(input: {
  month: string;
  confirmation: string;
}): Promise<ActionResult> {
  const parsed = z.object({ month, confirmation: z.string().max(40) }).safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const result = await superRun(async (user) => {
    await db.$transaction((tx) => closeMonth(tx, user, parsed.data), { timeout: 60_000 });
    return undefined;
  });
  // Semua halaman yang memakai data bulan itu menjadi terkunci.
  if (result.ok) revalidatePath("/", "layout");
  return result;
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
  const result = await runAction(async () => {
    const user = await requireActionUser("super_admin");
    const count = await db.$transaction((tx) => importItems(tx, user, parsed.data, effectiveFrom), {
      timeout: 120_000,
    });
    return { count };
  });
  if (result.ok) revalidatePath("/super/items", "layout");
  return result;
}
