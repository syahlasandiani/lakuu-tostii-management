"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { requireActionUser } from "@/server/auth/current-user";
import { db } from "@/server/db";
import { runAction, type ActionResult } from "@/server/errors";
import {
  correctDailyCount,
  markHoliday,
  reviewAdjustment,
  setOpeningStock,
  submitDailyCount,
} from "@/server/services/counts";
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
});

function invalid(error: z.ZodError): Extract<ActionResult, { ok: false }> {
  return {
    ok: false,
    code: "INVALID_INPUT",
    message: error.issues[0]?.message ?? "Isian belum benar.",
  };
}

function refreshOutlet() {
  revalidatePath("/outlet/count");
  revalidatePath("/outlet/home");
  revalidatePath("/outlet/stock");
  revalidatePath("/outlet/revenue");
  revalidatePath("/super/stock");
  revalidatePath("/super/dashboard");
  revalidatePath("/super/daily");
  revalidatePath("/super/revenue");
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

// Admin outlet untuk outletnya sendiri; Super Admin menyebut outletnya.
export async function markHolidayAction(date: string, outletId?: number): Promise<ActionResult> {
  const parsed = z
    .object({ date: dateKey, outletId: z.number().int().positive().optional() })
    .safeParse({ date, outletId });
  if (!parsed.success) return invalid(parsed.error);
  const result = await runAction(async () => {
    const user = await requireActionUser();
    await db.$transaction((tx) => markHoliday(tx, user, parsed.data.date, parsed.data.outletId));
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
  if (result.ok) {
    refreshOutlet();
    revalidatePath("/super/stock/opening");
  }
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

export async function reviewAdjustmentAction(
  movementId: number,
  note: string,
): Promise<ActionResult> {
  const parsed = z
    .object({ movementId: z.number().int().positive(), note: z.string().trim().max(300) })
    .safeParse({ movementId, note });
  if (!parsed.success) return invalid(parsed.error);
  const result = await runAction(async () => {
    const user = await requireActionUser("super_admin");
    await db.$transaction((tx) =>
      reviewAdjustment(tx, user, parsed.data.movementId, parsed.data.note || null),
    );
    return undefined;
  });
  if (result.ok) {
    revalidatePath("/super/stock/review");
    revalidatePath("/super/dashboard");
  }
  return result;
}
