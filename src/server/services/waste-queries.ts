import "server-only";

import { Prisma, type WasteReason } from "@/generated/prisma/client";
import type { UserContext } from "@/server/auth/current-user";
import type { Tx } from "@/server/db";
import { BusinessError } from "@/server/errors";
import { isSuperAdmin } from "@/server/permissions";
import { getPriceOn } from "@/server/services/prices";
import { getStockLevels } from "@/server/services/stock";
import { fromDbDate, toDbDate, type DateKey } from "@/server/time";

// Data halaman waste. Super Admin melihat semua lokasi beserta nilai rupiah (harga master pada
// tanggal kejadian); admin outlet hanya outletnya sendiri, tanpa harga.

export type WasteLocation = {
  id: number;
  name: string;
  central: boolean;
  items: {
    id: number;
    code: string;
    name: string;
    unit: string;
    category: string;
    // Stok tercatat saat ini, sebagai panduan di form.
    stock: string;
  }[];
};

// Lokasi dan barang yang boleh dicatat waste-nya oleh pengguna ini.
export async function getWasteFormOptions(
  tx: Tx,
  user: UserContext,
  today: DateKey,
): Promise<WasteLocation[]> {
  const where = isSuperAdmin(user)
    ? {}
    : user.role === "outlet_admin" && user.warehouseId
      ? { id: user.warehouseId }
      : null;
  if (!where) throw new BusinessError("UNAUTHORIZED");
  const warehouses = await tx.warehouse.findMany({
    where,
    orderBy: [{ type: "asc" }, { id: "asc" }],
    select: {
      id: true,
      name: true,
      type: true,
      warehouseItems: {
        where: { item: { status: "active" } },
        orderBy: { item: { name: "asc" } },
        select: {
          item: {
            select: {
              id: true,
              code: true,
              name: true,
              unit: true,
              category: { select: { name: true } },
            },
          },
        },
      },
    },
  });
  const result: WasteLocation[] = [];
  for (const warehouse of warehouses) {
    const levels = await getStockLevels(tx, warehouse.id, today);
    result.push({
      id: warehouse.id,
      name: warehouse.name,
      central: warehouse.type === "central",
      items: warehouse.warehouseItems.map(({ item }) => ({
        id: item.id,
        code: item.code,
        name: item.name,
        unit: item.unit,
        category: item.category.name,
        stock: levels.get(item.id) ?? "0",
      })),
    });
  }
  return result;
}

export type WasteRow = {
  id: number;
  date: DateKey;
  warehouseId: number;
  warehouseName: string;
  itemName: string;
  itemCode: string;
  unit: string;
  quantity: string;
  reason: WasteReason;
  note: string | null;
  createdBy: string;
  createdAt: Date;
  cancellation: { by: string | null; at: Date; reason: string } | null;
  // Nilai rupiah menurut harga master; selalu null untuk admin outlet.
  value: string | null;
};

export async function listWaste(
  tx: Tx,
  user: UserContext,
  filter: { warehouseId?: number; from: DateKey; to: DateKey },
): Promise<WasteRow[]> {
  const superAdmin = isSuperAdmin(user);
  const warehouseId = superAdmin ? filter.warehouseId : user.warehouseId;
  if (!superAdmin && (user.role !== "outlet_admin" || !warehouseId)) {
    throw new BusinessError("UNAUTHORIZED");
  }
  const records = await tx.wasteRecord.findMany({
    where: {
      ...(warehouseId ? { warehouseId } : {}),
      date: { gte: toDbDate(filter.from), lte: toDbDate(filter.to) },
    },
    orderBy: [{ date: "desc" }, { id: "desc" }],
    include: {
      warehouse: { select: { name: true } },
      item: { select: { name: true, code: true, unit: true } },
      createdBy: { select: { name: true } },
      cancelledBy: { select: { name: true } },
    },
  });
  const rows: WasteRow[] = [];
  for (const record of records) {
    const date = fromDbDate(record.date);
    let value: string | null = null;
    if (superAdmin) {
      const price = await getPriceOn(tx, record.itemId, date);
      value = price
        ? price.pricePerUnit
            .mul(record.quantity)
            .toDecimalPlaces(0, Prisma.Decimal.ROUND_HALF_UP)
            .toFixed(0)
        : null;
    }
    rows.push({
      id: record.id,
      date,
      warehouseId: record.warehouseId,
      warehouseName: record.warehouse.name,
      itemName: record.item.name,
      itemCode: record.item.code,
      unit: record.item.unit,
      quantity: record.quantity.toString(),
      reason: record.reason,
      note: record.note,
      createdBy: record.createdBy.name,
      createdAt: record.createdAt,
      cancellation:
        record.cancelledAt && record.cancelReason
          ? {
              by: record.cancelledBy?.name ?? null,
              at: record.cancelledAt,
              reason: record.cancelReason,
            }
          : null,
      value,
    });
  }
  return rows;
}
