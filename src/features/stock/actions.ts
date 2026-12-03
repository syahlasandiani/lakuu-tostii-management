"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { requireActionUser } from "@/server/auth/current-user";
import { db } from "@/server/db";
import { runAction, type ActionResult } from "@/server/errors";
import {
  cancelHoliday,
  correctDailyCount,
  markHoliday,
  setOpeningStock,
  submitDailyCount,
} from "@/server/services/counts";
import { closeMonth } from "@/server/services/periods";
import { submitStocktake } from "@/server/services/stocktakes";
import { isValidDateKey } from "@/server/time";

const dateKey = z.string().refine(isValidDateKey, "Tanggal belum benar.");
// Jumlah sudah dibaca di browser (titik/koma, angka ambigu), jadi di sini berupa angka biasa.
const quantity = z.string().regex(/^\d+(\.\d{1,3})?$/, "Jumlah belum benar.");
const entries = z
  .array(z.object({ itemId: z.number().int().positive(), physicalQuantity: quantity }))
  .max(500);

const countSchema = z.object({
  date: dateKey,
  entries,
  confirmNoChange: z.boolean().optional(),
  confirmSurplus: z.boolean().optional(),
  confirmCancelHoliday: z.boolean().optional(),
});

function invalid(error: z.ZodError): Extract<ActionResult, { ok: false }> {
  return {
    ok: false,
    code: "INVALID_INPUT",
    message: error.issues[0]?.message ?? "Isian belum benar.",
  };
}

function refreshOutlet() {
  revalidatePath("/outlet/counts");
  revalidatePath("/outlet/dashboard");
  // Stok, koreksi rekap stok, dan stok awal.
  revalidatePath("/super/stock", "layout");
  revalidatePath("/super/dashboard");
}

export async function submitCountAction(input: z.input<typeof countSchema>): Promise<ActionResult> {
  const parsed = countSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const result = await runAction(async () => {
    const user = await requireActionUser("outlet_admin");
    await db.$transaction((tx) => submitDailyCount(tx, user, parsed.data), { timeout: 20_000 });
    return undefined;
  });
  if (result.ok) refreshOutlet();
  return result;
}

// Admin outlet untuk outletnya sendiri (Super Admin tidak menandai libur).
export async function markHolidayAction(date: string): Promise<ActionResult> {
  const parsed = z.object({ date: dateKey }).safeParse({ date });
  if (!parsed.success) return invalid(parsed.error);
  const result = await runAction(async () => {
    const user = await requireActionUser();
    await db.$transaction((tx) => markHoliday(tx, user, parsed.data.date));
    return undefined;
  });
  if (result.ok) refreshOutlet();
  return result;
}

export async function cancelHolidayAction(
  warehouseId: number,
  date: string,
  reason: string,
): Promise<ActionResult> {
  const parsed = z
    .object({
      warehouseId: z.number().int().positive(),
      date: dateKey,
      reason: z.string().trim().min(3, "Tulis alasan singkat.").max(300),
    })
    .safeParse({ warehouseId, date, reason });
  if (!parsed.success) return invalid(parsed.error);
  const result = await runAction(async () => {
    const user = await requireActionUser("super_admin");
    await db.$transaction((tx) =>
      cancelHoliday(tx, user, parsed.data.warehouseId, parsed.data.date, parsed.data.reason),
    );
    return undefined;
  });
  if (result.ok) refreshOutlet();
  return result;
}

const openingSchema = z.object({
  warehouseId: z.number().int().positive(),
  date: dateKey,
  entries,
});

export async function setOpeningStockAction(
  input: z.input<typeof openingSchema>,
): Promise<ActionResult> {
  const parsed = openingSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const result = await runAction(async () => {
    const user = await requireActionUser("super_admin");
    await db.$transaction((tx) => setOpeningStock(tx, user, parsed.data), { timeout: 30_000 });
    return undefined;
  });
  if (result.ok) refreshOutlet();
  return result;
}

const correctionSchema = z.object({
  warehouseId: z.number().int().positive(),
  date: dateKey,
  entries: z
    .array(z.object({ itemId: z.number().int().positive(), physicalQuantity: quantity.nullable() }))
    .max(500),
  reason: z.string().trim().min(3, "Tulis alasan koreksi.").max(300),
});

export async function correctCountAction(
  input: z.input<typeof correctionSchema>,
): Promise<ActionResult<{ changed: boolean }>> {
  const parsed = correctionSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const result = await runAction(async () => {
    const user = await requireActionUser("super_admin");
    const changed = await db.$transaction((tx) => correctDailyCount(tx, user, parsed.data), {
      timeout: 30_000,
    });
    return { changed };
  });
  if (result.ok) refreshOutlet();
  return result;
}

// ───────── Opname Gudang Pusat ─────────

const stocktakeSchema = z.object({
  date: dateKey,
  entries: entries.min(1, "Isi sisa fisik minimal satu barang."),
  note: z.string().max(300, "Catatan terlalu panjang.").nullable(),
});

export async function submitStocktakeAction(
  input: z.input<typeof stocktakeSchema>,
): Promise<ActionResult<{ differences: number }>> {
  const parsed = stocktakeSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const result = await runAction(async () => {
    const user = await requireActionUser("super_admin");
    const { differences } = await db.$transaction((tx) => submitStocktake(tx, user, parsed.data), {
      timeout: 30_000,
    });
    return { differences };
  });
  if (result.ok) refreshOutlet();
  return result;
}

// ───────── Akhiri bulan ─────────

export async function closeMonthAction(input: {
  month: string;
  confirmation: string;
}): Promise<ActionResult> {
  const parsed = z
    .object({
      month: z.string().regex(/^\d{4}-\d{2}$/, "Bulan belum benar."),
      confirmation: z.string().max(40),
    })
    .safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const result = await runAction(async () => {
    const user = await requireActionUser("super_admin");
    await db.$transaction((tx) => closeMonth(tx, user, parsed.data), { timeout: 60_000 });
    return undefined;
  });
  // Semua halaman yang memakai data bulan itu menjadi terkunci.
  if (result.ok) revalidatePath("/", "layout");
  return result;
}
