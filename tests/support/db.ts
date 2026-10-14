import { expect } from "vitest";

import type { UserContext } from "@/server/auth/current-user";
import { db, type Tx } from "@/server/db";

class Rollback extends Error {}

// Menjalankan tes di dalam transaksi yang selalu dibatalkan, jadi database uji kembali bersih.
export async function inRollback(fn: (tx: Tx) => Promise<void>) {
  await expect(
    db.$transaction(
      async (tx) => {
        await fn(tx);
        throw new Rollback();
      },
      { timeout: 20_000 },
    ),
  ).rejects.toBeInstanceOf(Rollback);
}

export async function contextFor(tx: Tx, email: string): Promise<UserContext> {
  const user = await tx.user.findUniqueOrThrow({
    where: { email },
    include: { employee: { include: { business: { include: { warehouses: true } } } } },
  });
  const business = user.employee?.business ?? null;
  const warehouse = business?.warehouses.find((w) => w.type === "outlet") ?? null;
  return {
    userId: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    mustChangePassword: user.mustChangePassword,
    businessId: business?.id ?? null,
    businessName: business?.name ?? null,
    warehouseId: warehouse?.id ?? null,
    warehouseName: warehouse?.name ?? null,
  };
}

export const SUPER_EMAIL = "fasya@example.com";
export const TOSTII_ADMIN_EMAIL = "admin.tostii@example.com";

// Membuat satu pembelian kecil supaya barang punya mutasi stok.
export async function addPurchaseMovement(
  tx: Tx,
  input: { userId: number; itemId: number; warehouseId: number; quantity: string; date: string },
) {
  const date = new Date(`${input.date}T00:00:00.000Z`);
  const purchase = await tx.purchase.create({
    data: { date, paidById: input.userId, createdById: input.userId },
  });
  const line = await tx.purchaseItem.create({
    data: {
      purchaseId: purchase.id,
      itemId: input.itemId,
      warehouseId: input.warehouseId,
      quantity: input.quantity,
    },
  });
  await tx.stockMovement.create({
    data: {
      date,
      warehouseId: input.warehouseId,
      itemId: input.itemId,
      quantity: input.quantity,
      type: "purchase",
      purchaseItemId: line.id,
    },
  });
}
