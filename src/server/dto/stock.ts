import "server-only";

import type { UserContext } from "@/server/auth/current-user";
import type { Tx } from "@/server/db";
import { assertWarehouseAccess } from "@/server/permissions";
import { AverageCosts, getAverageCosts, valueOf } from "@/server/services/valuation";
import { getStockLevels } from "@/server/services/stock";
import { previousDateKey, type DateKey } from "@/server/time";

// Bentuk data stok per peran. Admin outlet memakai daftar kolom tetap tanpa harga dan nilai,
// sehingga datanya memang tidak pernah dikirim ke browser admin (bukan sekadar disembunyikan).

export type OutletStockRow = {
  itemId: number;
  code: string;
  name: string;
  category: string;
  unit: string;
  quantity: string;
  minStock: string;
};

export type SuperStockRow = OutletStockRow & {
  // Harga pokok rata-rata tertimbang bulan itu (Tahap 2 #9), bukan harga terakhir.
  pricePerUnit: string | null;
  value: string | null;
};

async function baseRows(tx: Tx, warehouseId: number, date: DateKey): Promise<OutletStockRow[]> {
  const [registered, levels] = await Promise.all([
    tx.warehouseItem.findMany({
      where: { warehouseId, item: { status: "active" } },
      select: {
        minStock: true,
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
      orderBy: { item: { code: "asc" } },
    }),
    getStockLevels(tx, warehouseId, date),
  ]);
  return registered.map(({ item, minStock }) => ({
    itemId: item.id,
    code: item.code,
    name: item.name,
    category: item.category.name,
    unit: item.unit,
    quantity: levels.get(item.id) ?? "0",
    minStock: minStock.toString(),
  }));
}

export async function getOutletStock(
  tx: Tx,
  user: UserContext,
  warehouseId: number,
  date: DateKey,
) {
  assertWarehouseAccess(user, warehouseId);
  const rows = await baseRows(tx, warehouseId, date);
  // Daftar putih kolom: objek baru tanpa kunci lain.
  return rows.map((row): OutletStockRow => ({
    itemId: row.itemId,
    code: row.code,
    name: row.name,
    category: row.category,
    unit: row.unit,
    quantity: row.quantity,
    minStock: row.minStock,
  }));
}

// costs: rata-rata yang sudah dihitung, supaya halaman yang memuat banyak lokasi cukup menghitung
// sekali.
export async function getSuperStock(
  tx: Tx,
  user: UserContext,
  warehouseId: number,
  date: DateKey,
  costs?: AverageCosts,
) {
  if (user.role !== "super_admin") throw new Error("Hanya untuk Super Admin");
  const rows = await baseRows(tx, warehouseId, date);
  const averages = costs ?? (await getAverageCosts(tx, date));
  return rows.map((row): SuperStockRow => {
    const average = averages.on(row.itemId, date);
    return {
      ...row,
      pricePerUnit: average?.toString() ?? null,
      // Aturan B6: dibulatkan ke rupiah terdekat, setengah ke atas.
      value: average ? valueOf(average, row.quantity).toString() : null,
    };
  });
}

// "Bandingkan 3 hari terakhir" (KF-12): stok akhir H-3, H-2, H-1, dan hari ini per barang.
export async function getStockComparison(
  tx: Tx,
  user: UserContext,
  warehouseId: number,
  today: DateKey,
) {
  if (user.role !== "super_admin") throw new Error("Hanya untuk Super Admin");
  const dates = [today];
  while (dates.length < 4) dates.unshift(previousDateKey(dates[0]));
  const rows = await baseRows(tx, warehouseId, today);
  const levels: Map<number, string>[] = [];
  for (const date of dates) levels.push(await getStockLevels(tx, warehouseId, date));
  return {
    dates,
    rows: rows.map((row) => ({
      itemId: row.itemId,
      code: row.code,
      name: row.name,
      category: row.category,
      unit: row.unit,
      minStock: row.minStock,
      quantities: levels.map((level) => level.get(row.itemId) ?? "0"),
    })),
  };
}
