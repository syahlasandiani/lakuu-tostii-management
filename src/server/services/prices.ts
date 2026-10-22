import "server-only";

import { formatDateKey } from "@/lib/format";

import type { UserContext } from "@/server/auth/current-user";
import { writeAudit } from "@/server/audit";
import type { Tx } from "@/server/db";
import { BusinessError } from "@/server/errors";
import { assertSuperAdmin } from "@/server/permissions";
import { isMonthClosed } from "@/server/services/periods";
import { toDbDate, type DateKey } from "@/server/time";

// Harga yang berlaku pada tanggal tertentu: baris dengan tanggal berlaku terakhir yang tidak melewati tanggal itu.
export async function getPriceOn(tx: Tx, itemId: number, dateKey: DateKey) {
  const price = await tx.itemPrice.findFirst({
    where: { itemId, effectiveFrom: { lte: toDbDate(dateKey) } },
    orderBy: { effectiveFrom: "desc" },
    select: { pricePerUnit: true, effectiveFrom: true },
  });
  return price;
}

// Mengubah harga berarti menambah baris baru; harga lama tidak diubah (briefing: Satuan dan harga).
export async function addPrice(
  tx: Tx,
  user: UserContext,
  input: { itemId: number; pricePerUnit: string; effectiveFrom: DateKey },
) {
  assertSuperAdmin(user);
  if (await isMonthClosed(tx, input.effectiveFrom)) throw new BusinessError("PRICE_MONTH_CLOSED");

  const existing = await tx.itemPrice.findUnique({
    where: {
      itemId_effectiveFrom: { itemId: input.itemId, effectiveFrom: toDbDate(input.effectiveFrom) },
    },
    select: { id: true },
  });
  if (existing) {
    throw new BusinessError(
      "PRICE_DATE_TAKEN",
      `Sudah ada harga yang berlaku mulai ${formatDateKey(input.effectiveFrom)}. Pilih tanggal lain.`,
    );
  }

  const price = await tx.itemPrice.create({
    data: {
      itemId: input.itemId,
      pricePerUnit: input.pricePerUnit,
      effectiveFrom: toDbDate(input.effectiveFrom),
    },
  });
  await writeAudit(tx, {
    tableName: "item_prices",
    recordId: price.id,
    action: "create",
    newValues: {
      itemId: input.itemId,
      pricePerUnit: price.pricePerUnit,
      effectiveFrom: input.effectiveFrom,
    },
    userId: user.userId,
  });
  return price;
}
