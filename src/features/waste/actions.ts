"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { requireActionUser } from "@/server/auth/current-user";
import { db } from "@/server/db";
import { runAction, type ActionResult } from "@/server/errors";
import { cancelWaste, recordWaste, WASTE_REASONS } from "@/server/services/waste";
import { getWasteStock, type WasteStock } from "@/server/services/waste-queries";
import { isValidDateKey } from "@/server/time";

const wasteSchema = z.object({
  date: z.string().refine(isValidDateKey, "Tanggal belum benar."),
  warehouseId: z.number().int().positive("Pilih lokasi."),
  itemId: z.number().int().positive("Pilih barang."),
  quantity: z.string().regex(/^\d+(\.\d{1,3})?$/, "Jumlah belum benar."),
  reason: z.enum(WASTE_REASONS as [string, ...string[]], { message: "Pilih kategori waste." }),
  note: z.string().max(200, "Catatan terlalu panjang.").nullable(),
});

function refresh() {
  revalidatePath("/outlet/counts/waste");
  revalidatePath("/outlet/counts");
  revalidatePath("/outlet/dashboard");
  revalidatePath("/super/stock", "layout");
}

// Admin outlet dan Super Admin; hak akses per lokasi diperiksa di service.
export async function recordWasteAction(input: z.input<typeof wasteSchema>): Promise<ActionResult> {
  const parsed = wasteSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      code: "INVALID_INPUT",
      message: parsed.error.issues[0]?.message ?? "Isian belum benar.",
    };
  }
  const result = await runAction(async () => {
    const user = await requireActionUser();
    await db.$transaction(
      (tx) =>
        recordWaste(tx, user, {
          ...parsed.data,
          reason: parsed.data.reason as (typeof WASTE_REASONS)[number],
        }),
      { timeout: 20_000 },
    );
    return undefined;
  });
  if (result.ok) refresh();
  return result;
}

// Stok satu lokasi pada tanggal yang dipilih di form, dibaca ulang saat lokasi atau tanggal berganti.
export async function wasteStockAction(
  warehouseId: number,
  date: string,
): Promise<ActionResult<WasteStock>> {
  if (!Number.isInteger(warehouseId) || !isValidDateKey(date)) {
    return { ok: false, code: "INVALID_INPUT", message: "Isian belum benar." };
  }
  return runAction(async () => {
    const user = await requireActionUser();
    return getWasteStock(db, user, warehouseId, date);
  });
}

export async function cancelWasteAction(wasteId: number, reason: string): Promise<ActionResult> {
  if (reason.trim().length < 3) {
    return { ok: false, code: "REASON_REQUIRED", message: "Tulis alasan pembatalan." };
  }
  const result = await runAction(async () => {
    const user = await requireActionUser();
    await db.$transaction((tx) => cancelWaste(tx, user, wasteId, reason), { timeout: 20_000 });
    return undefined;
  });
  if (result.ok) refresh();
  return result;
}
