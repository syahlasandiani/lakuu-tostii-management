"use server";

import { redirect } from "next/navigation";
import { z } from "zod";

import { parseMoney } from "@/lib/money";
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

function money(value: FormDataEntryValue | null) {
  const parsed = parseMoney(String(value ?? ""));
  return parsed.kind === "valid" ? parsed.value : null;
}

// Satu aksi untuk mencatat dan mengubah pembelian. Isian berulang dikirim sebagai daftar sejajar:
// barang (itemId, warehouseId, quantity, lineTotal, store, expiresOn), nota baru (receiptFile, receiptAmount), dan nota lama yang
// dipertahankan saat mengubah (keptReceiptId, keptReceiptAmount).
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
  const lineTotals = form.getAll("lineTotal");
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
    const lineTotal = money(lineTotals[index] ?? null);
    if (lineTotal === null || /^0+$/.test(lineTotal)) {
      return fail(`Isi harga barang baris ${index + 1} sesuai nota.`);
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
      lineTotal,
      store,
      expiresOn,
    });
  }

  const receipts: ReceiptInput[] = [];
  const keptIds = form.getAll("keptReceiptId");
  const keptAmounts = form.getAll("keptReceiptAmount");
  for (let index = 0; index < keptIds.length; index++) {
    const receiptId = id.safeParse(keptIds[index]);
    const amount = money(keptAmounts[index]);
    if (!receiptId.success || amount === null) return fail("Nominal nota belum benar.");
    receipts.push({ id: receiptId.data, fileId: "", fileName: "", amount });
  }

  const files = form.getAll("receiptFile").filter((value): value is File => value instanceof File);
  const amounts = form.getAll("receiptAmount");
  for (const file of files) {
    if (!(await isAllowedReceipt(file)))
      return { ok: false, code: "FILE_INVALID", message: errorMessages.FILE_INVALID };
  }
  for (const [index] of files.entries()) {
    if (money(amounts[index]) === null)
      return fail(`Isi nominal nota ke-${keptIds.length + index + 1}.`);
  }

  let destination: string;
  try {
    const user = await requireActionUser("super_admin");
    // File disimpan dulu; database hanya menyimpan ID dan nama filenya.
    for (const [index, file] of files.entries()) {
      const saved = await saveReceipt(file, date.slice(0, 7));
      receipts.push({ ...saved, amount: money(amounts[index])! });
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
