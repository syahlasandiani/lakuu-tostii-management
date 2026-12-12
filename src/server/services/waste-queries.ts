import "server-only";

import type { WasteReason } from "@/generated/prisma/client";
import type { UserContext } from "@/server/auth/current-user";
import type { Tx } from "@/server/db";
import { BusinessError } from "@/server/errors";
import { isSuperAdmin } from "@/server/permissions";
import { getAverageCosts } from "@/server/services/valuation";
import { expectedQuantities } from "@/server/services/counts";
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
  }[];
};

// Stok per barang pada akhir tanggal itu, sebelum rekap malamnya: batas yang sama dengan yang
// diperiksa recordWaste, supaya form bisa menunjukkan dan memeriksa jumlah sebelum dikirim.
export type WasteStock = Record<string, string>;

export async function getWasteStock(
  tx: Tx,
  user: UserContext,
  warehouseId: number,
  date: DateKey,
): Promise<WasteStock> {
  if (!isSuperAdmin(user) && !(user.role === "outlet_admin" && user.warehouseId === warehouseId)) {
    throw new BusinessError("UNAUTHORIZED");
  }
  const levels = await expectedQuantities(tx, warehouseId, date);
  return Object.fromEntries([...levels].map(([itemId, quantity]) => [itemId, quantity.toString()]));
}

// Lokasi dan barang yang boleh dicatat waste-nya oleh pengguna ini.
export async function getWasteFormOptions(tx: Tx, user: UserContext): Promise<WasteLocation[]> {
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
  return warehouses.map((warehouse) => ({
    id: warehouse.id,
    name: warehouse.name,
    central: warehouse.type === "central",
    items: warehouse.warehouseItems.map(({ item }) => ({
      id: item.id,
      code: item.code,
      name: item.name,
      unit: item.unit,
      category: item.category.name,
    })),
  }));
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
  // Nilai rupiah menurut harga rata-rata bulan itu; selalu null untuk admin outlet.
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
  const costs = superAdmin ? await getAverageCosts(tx, filter.to) : null;
  for (const record of records) {
    const date = fromDbDate(record.date);
    const value = costs?.value(record.itemId, date, record.quantity)?.toFixed(0) ?? null;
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
