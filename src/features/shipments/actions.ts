"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { parseQuantity } from "@/lib/quantity";
import { requireActionUser } from "@/server/auth/current-user";
import { db } from "@/server/db";
import { BusinessError, runAction, type ActionResult } from "@/server/errors";
import {
  cancelShipment,
  createShipment,
  receiveShipment,
  resolveShortfall,
  updateShipment,
} from "@/server/services/shipments";
import { isValidDateKey } from "@/server/time";

const id = z.coerce.number().int().positive();

function fail(message: string): ActionResult {
  return { ok: false, code: "INVALID_INPUT", message };
}

// Mencatat atau mengubah pengiriman. Barang dikirim sebagai daftar sejajar (itemId, quantity).
export async function saveShipmentAction(
  _prev: ActionResult | null,
  form: FormData,
): Promise<ActionResult> {
  const shipmentId = form.get("shipmentId") ? id.safeParse(form.get("shipmentId")) : null;
  if (shipmentId && !shipmentId.success) return fail("Pengiriman tidak dikenali.");
  const date = String(form.get("date") ?? "");
  if (!isValidDateKey(date)) return fail("Tanggal belum benar.");
  const toWarehouseId = id.safeParse(form.get("toWarehouseId"));
  if (!toWarehouseId.success) return fail("Pilih outlet tujuan.");
  const note = String(form.get("note") ?? "").trim() || null;

  const itemIds = form.getAll("itemId");
  const quantities = form.getAll("quantity");
  const items = [];
  for (let index = 0; index < itemIds.length; index++) {
    const itemId = id.safeParse(itemIds[index]);
    if (!itemId.success) return fail(`Pilih barang di baris ${index + 1}.`);
    const quantity = parseQuantity(String(quantities[index] ?? ""));
    if (quantity.kind === "invalid") return fail(`Baris ${index + 1}: ${quantity.message}`);
    if (quantity.kind !== "valid" || quantity.value <= 0) {
      return fail(`Jumlah di baris ${index + 1} harus angka lebih dari 0.`);
    }
    items.push({ itemId: itemId.data, quantity: quantity.text });
  }

  let destination: string;
  try {
    const user = await requireActionUser("super_admin");
    const input = { date, toWarehouseId: toWarehouseId.data, note, items };
    if (shipmentId) {
      await db.$transaction((tx) => updateShipment(tx, user, shipmentId.data, input), {
        timeout: 20_000,
      });
      destination = `/super/stock/shipments/${shipmentId.data}`;
    } else {
      const shipment = await db.$transaction((tx) => createShipment(tx, user, input), {
        timeout: 20_000,
      });
      destination = `/super/stock/shipments/${shipment.id}?saved=1`;
    }
  } catch (error) {
    if (error instanceof BusinessError)
      return { ok: false, code: error.code, message: error.message };
    throw error;
  }
  redirect(destination);
}

export async function cancelShipmentAction(
  shipmentId: number,
  reason: string,
): Promise<ActionResult> {
  const trimmed = reason.trim();
  if (trimmed.length < 3) return fail("Tulis alasan pembatalan.");
  const result = await runAction(async () => {
    const user = await requireActionUser("super_admin");
    await db.$transaction((tx) => cancelShipment(tx, user, shipmentId, trimmed), {
      timeout: 20_000,
    });
    return undefined;
  });
  // Pengiriman yang dibatalkan dihapus, jadi kembali ke daftar.
  if (result.ok) {
    revalidatePath("/", "layout");
    redirect("/super/stock/shipments");
  }
  return result;
}

// Admin outlet menekan Diterima. Jumlah diterima per barang dikirim sebagai teks desimal baku.
export async function receiveShipmentAction(
  shipmentId: number,
  items: { itemId: number; receivedQuantity: string }[],
  note: string,
): Promise<ActionResult> {
  for (const [index, line] of items.entries()) {
    const quantity = parseQuantity(line.receivedQuantity);
    if (quantity.kind === "empty") return fail(`Isi jumlah diterima di baris ${index + 1}.`);
    if (quantity.kind === "invalid") return fail(`Baris ${index + 1}: ${quantity.message}`);
  }
  const result = await runAction(async () => {
    const user = await requireActionUser("outlet_admin");
    await db.$transaction(
      (tx) =>
        receiveShipment(tx, user, shipmentId, {
          items: items.map((line) => ({
            itemId: line.itemId,
            receivedQuantity: (parseQuantity(line.receivedQuantity) as { text: string }).text,
          })),
          note: note.trim() || null,
        }),
      { timeout: 20_000 },
    );
    return undefined;
  });
  if (result.ok) revalidatePath("/outlet", "layout");
  return result;
}

const shortfallAction = z.enum(["returned", "lost"]);

// Super Admin memutuskan selisih satu barang kiriman: kembali ke Pusat atau hilang.
export async function resolveShortfallAction(
  shipmentItemId: number,
  action: string,
  note: string,
): Promise<ActionResult> {
  const parsed = shortfallAction.safeParse(action);
  if (!parsed.success) return fail("Pilih keputusan untuk selisih ini.");
  const result = await runAction(async () => {
    const user = await requireActionUser("super_admin");
    await db.$transaction(
      (tx) =>
        resolveShortfall(tx, user, shipmentItemId, {
          action: parsed.data,
          note: note.trim() || null,
        }),
      { timeout: 20_000 },
    );
    return undefined;
  });
  if (result.ok) revalidatePath("/super", "layout");
  return result;
}
