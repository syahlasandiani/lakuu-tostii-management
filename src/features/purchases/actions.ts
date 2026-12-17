"use server";

import { redirect } from "next/navigation";
import { z } from "zod";

import { parseQuantity } from "@/lib/quantity";
import { requireActionUser } from "@/server/auth/current-user";
import { db } from "@/server/db";
import { BusinessError, errorMessages, type ActionResult } from "@/server/errors";
import {
  createPurchase,
  normalizeStore,
  STORE_MAX_LENGTH,
  updatePurchase,
  type ReceiptInput,
} from "@/server/services/purchases";
import { isAllowedReceipt, saveReceipt } from "@/server/storage/receipts";
import { isValidDateKey } from "@/server/time";

const id = z.coerce.number().int().positive();

function fail(message: string): ActionResult {
  return { ok: false, code: "INVALID_INPUT", message };
}

// Satu aksi untuk mencatat dan mengubah pembelian. Isian berulang dikirim sebagai daftar sejajar:
// barang (itemId, warehouseId, quantity, store, expiresOn), nota baru (receiptFile), dan nota lama
// yang dipertahankan saat mengubah (keptReceiptId).
export async function savePurchaseAction(
  _prev: ActionResult | null,
  form: FormData,
): Promise<ActionResult> {
  const purchaseId = form.get("purchaseId") ? id.safeParse(form.get("purchaseId")) : null;
  if (purchaseId && !purchaseId.success) return fail("Pembelian tidak dikenali.");

  const date = String(form.get("date") ?? "");
  if (!isValidDateKey(date)) return fail("Tanggal belum benar.");
  const note = String(form.get("note") ?? "").trim() || null;

  const itemIds = form.getAll("itemId");
  const warehouseIds = form.getAll("warehouseId");
  const quantities = form.getAll("quantity");
  const stores = form.getAll("store");
  const expiries = form.getAll("expiresOn");
  const items = [];
  for (let index = 0; index < itemIds.length; index++) {
    const itemId = id.safeParse(itemIds[index]);
    const warehouseId = id.safeParse(warehouseIds[index]);
    if (!itemId.success || !warehouseId.success)
      return fail(`Barang baris ${index + 1} belum lengkap.`);
    const quantity = parseQuantity(String(quantities[index] ?? ""));
    if (quantity.kind === "invalid") return fail(`Baris ${index + 1}: ${quantity.message}`);
    if (quantity.kind !== "valid" || quantity.value <= 0) {
      return fail(`Jumlah barang baris ${index + 1} harus angka lebih dari 0.`);
    }
    const store = normalizeStore(String(stores[index] ?? ""));
    if (store && store.length > STORE_MAX_LENGTH) {
      return fail(`Tempat beli baris ${index + 1} maksimal ${STORE_MAX_LENGTH} karakter.`);
    }
    const expiresOn = String(expiries[index] ?? "").trim() || null;
    if (expiresOn && !isValidDateKey(expiresOn)) {
      return fail(`Tanggal kedaluwarsa baris ${index + 1} belum benar.`);
    }
    items.push({
      itemId: itemId.data,
      warehouseId: warehouseId.data,
      quantity: quantity.text,
      store,
      expiresOn,
    });
  }

  const receipts: ReceiptInput[] = [];
  const keptIds = form.getAll("keptReceiptId");
  for (const keptId of keptIds) {
    const receiptId = id.safeParse(keptId);
    if (!receiptId.success) return fail("Nota tidak dikenali.");
    receipts.push({ id: receiptId.data, fileId: "", fileName: "" });
  }

  const files = form.getAll("receiptFile").filter((value): value is File => value instanceof File);
  for (const file of files) {
    if (!(await isAllowedReceipt(file)))
      return { ok: false, code: "FILE_INVALID", message: errorMessages.FILE_INVALID };
  }

  let destination: string;
  try {
    const user = await requireActionUser("super_admin");
    // File disimpan dulu; database hanya menyimpan ID dan nama filenya.
    for (const file of files) {
      receipts.push(await saveReceipt(file, date.slice(0, 7)));
    }
    const input = { date, note, receipts, items };
    if (purchaseId) {
      await db.$transaction((tx) => updatePurchase(tx, user, purchaseId.data, input), {
        timeout: 20_000,
      });
      destination = `/super/stock/purchases/${purchaseId.data}?saved=updated`;
    } else {
      const purchase = await db.$transaction((tx) => createPurchase(tx, user, input), {
        timeout: 20_000,
      });
      destination = `/super/stock/purchases/${purchase.id}?saved=1`;
    }
  } catch (error) {
    if (error instanceof BusinessError)
      return { ok: false, code: error.code, message: error.message };
    throw error;
  }
  redirect(destination);
}
