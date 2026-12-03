"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { parseQuantity } from "@/lib/quantity";
import { requireActionUser } from "@/server/auth/current-user";
import { db } from "@/server/db";
import { BusinessError, runAction, type ActionResult } from "@/server/errors";
import {
  cancelStockRequest,
  createStockRequest,
  rejectStockRequest,
} from "@/server/services/stock-requests";

function fail(message: string): ActionResult {
  return { ok: false, code: "INVALID_INPUT", message };
}

// Admin outlet mengirim permintaan stok ke Gudang Pusat. Jumlah dikirim sebagai teks seperti
// yang diketik (koma desimal boleh), lalu diubah ke teks desimal baku.
export async function createStockRequestAction(
  items: { itemId: number; quantity: string }[],
  note: string,
): Promise<ActionResult> {
  const lines: { itemId: number; quantity: string }[] = [];
  for (const [index, line] of items.entries()) {
    if (!Number.isInteger(line.itemId) || line.itemId <= 0) {
      return fail(`Pilih barang di baris ${index + 1}.`);
    }
    const quantity = parseQuantity(line.quantity);
    if (quantity.kind === "invalid") return fail(`Baris ${index + 1}: ${quantity.message}`);
    if (quantity.kind !== "valid" || quantity.value <= 0) {
      return fail(`Jumlah di baris ${index + 1} harus angka lebih dari 0.`);
    }
    lines.push({ itemId: line.itemId, quantity: quantity.text });
  }
  let requestId: number;
  try {
    const user = await requireActionUser("outlet_admin");
    const request = await db.$transaction((tx) =>
      createStockRequest(tx, user, { note: note.trim() || null, items: lines }),
    );
    requestId = request.id;
  } catch (error) {
    if (error instanceof BusinessError) {
      return { ok: false, code: error.code, message: error.message };
    }
    throw error;
  }
  revalidatePath("/", "layout");
  redirect(`/outlet/requests/${requestId}?saved=1`);
}

export async function cancelStockRequestAction(requestId: number): Promise<ActionResult> {
  const result = await runAction(async () => {
    const user = await requireActionUser("outlet_admin");
    await db.$transaction((tx) => cancelStockRequest(tx, user, requestId));
    return undefined;
  });
  if (result.ok) revalidatePath("/", "layout");
  return result;
}

export async function rejectStockRequestAction(
  requestId: number,
  reason: string,
): Promise<ActionResult> {
  if (reason.trim().length < 3) return fail("Tulis alasan penolakan.");
  const result = await runAction(async () => {
    const user = await requireActionUser("super_admin");
    await db.$transaction((tx) => rejectStockRequest(tx, user, requestId, reason));
    return undefined;
  });
  if (result.ok) revalidatePath("/", "layout");
  return result;
}
