"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { requireActionUser } from "@/server/auth/current-user";
import { db } from "@/server/db";
import { runAction, type ActionResult } from "@/server/errors";
import { correctDailyRevenue, submitDailyRevenue } from "@/server/services/revenues";
import { isValidDateKey } from "@/server/time";

const dateKey = z.string().refine(isValidDateKey, "Tanggal belum benar.");
const amount = z.string().regex(/^\d{1,16}$/, "Nominal belum benar.");

function invalid(error: z.ZodError): Extract<ActionResult, { ok: false }> {
  return {
    ok: false,
    code: "INVALID_INPUT",
    message: error.issues[0]?.message ?? "Isian belum benar.",
  };
}

function refresh() {
  revalidatePath("/outlet/revenue");
  revalidatePath("/outlet/home");
  revalidatePath("/super/dashboard");
  // Pemasukan ikut menentukan insentif, gaji, dan laba rugi.
  revalidatePath("/super/finance", "layout");
  revalidatePath("/super/stock", "layout");
}

const submitSchema = z.object({
  date: dateKey,
  cash: amount,
  qris: amount,
  gofood: amount.optional().default("0"),
  grabfood: amount.optional().default("0"),
  shopeefood: amount.optional().default("0"),
  confirmZero: z.boolean().optional(),
  confirmCancelHoliday: z.boolean().optional(),
});

export async function submitRevenueAction(
  input: z.input<typeof submitSchema>,
): Promise<ActionResult> {
  const parsed = submitSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const { date, cash, qris, gofood, grabfood, shopeefood, confirmZero, confirmCancelHoliday } =
    parsed.data;
  const result = await runAction(async () => {
    const user = await requireActionUser("outlet_admin");
    await db.$transaction((tx) =>
      submitDailyRevenue(tx, user, {
        date,
        amounts: { cash, qris, gofood, grabfood, shopeefood },
        confirmZero,
        confirmCancelHoliday,
      }),
    );
    return undefined;
  });
  if (result.ok) refresh();
  return result;
}

const correctSchema = z.object({
  warehouseId: z.number().int().positive(),
  date: dateKey,
  cash: amount,
  qris: amount,
  gofood: amount.optional().default("0"),
  grabfood: amount.optional().default("0"),
  shopeefood: amount.optional().default("0"),
  reason: z.string().trim().min(3, "Tulis alasan singkat. Perubahan ini tercatat di log.").max(300),
  confirmZero: z.boolean().optional(),
});

export async function correctRevenueAction(
  input: z.input<typeof correctSchema>,
): Promise<ActionResult<{ changed: boolean }>> {
  const parsed = correctSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  const { warehouseId, date, cash, qris, gofood, grabfood, shopeefood, reason, confirmZero } =
    parsed.data;
  const result = await runAction(async () => {
    const user = await requireActionUser("super_admin");
    const changed = await db.$transaction((tx) =>
      correctDailyRevenue(tx, user, {
        warehouseId,
        date,
        amounts: { cash, qris, gofood, grabfood, shopeefood },
        reason,
        confirmZero,
      }),
    );
    return { changed };
  });
  if (result.ok) refresh();
  return result;
}
