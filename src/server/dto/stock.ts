import "server-only";

import { Prisma } from "@/generated/prisma/client";
import type { UserContext } from "@/server/auth/current-user";
import type { Tx } from "@/server/db";
import { assertWarehouseAccess } from "@/server/permissions";
import { getPriceOn } from "@/server/services/prices";
import { getStockLevels } from "@/server/services/stock";
import { previousDateKey, toDbDate, type DateKey } from "@/server/time";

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

export async function getSuperStock(tx: Tx, user: UserContext, warehouseId: number, date: DateKey) {
  if (user.role !== "super_admin") throw new Error("Hanya untuk Super Admin");
  const rows = await baseRows(tx, warehouseId, date);
  return Promise.all(
    rows.map(async (row): Promise<SuperStockRow> => {
      const price = await getPriceOn(tx, row.itemId, date);
      const pricePerUnit = price?.pricePerUnit ?? null;
      return {
        ...row,
        pricePerUnit: pricePerUnit?.toString() ?? null,
        // Aturan B6: dibulatkan ke rupiah terdekat, setengah ke atas.
        value: pricePerUnit
          ? pricePerUnit
              .mul(row.quantity)
              .toDecimalPlaces(0, Prisma.Decimal.ROUND_HALF_UP)
              .toString()
          : null,
      };
    }),
  );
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

export type StockUsageRow = {
  itemId: number;
  code: string;
  name: string;
  category: string;
  unit: string;
  // Jumlah terpakai (positif) dari mutasi pemakaian hasil rekap harian.
  usage: string;
  // Jumlah bersih penyesuaian (bisa plus atau minus).
  adjustment: string;
  // Penyesuaian yang masih bertanda kuning (belum ditinjau).
  needsReview: number;
};

// Laporan pemakaian: total mutasi pemakaian dan penyesuaian per barang di satu lokasi dalam
// rentang tanggal (inklusif). Angkanya dibaca dari mutasi hasil hitung ulang, jadi selalu sama
// dengan selisih rekap fisik terbaru, termasuk setelah ada transaksi bertanggal mundur.
export async function getStockUsage(
  tx: Tx,
  user: UserContext,
  warehouseId: number,
  from: DateKey,
  to: DateKey,
) {
  if (user.role !== "super_admin") throw new Error("Hanya untuk Super Admin");
  const range = { gte: toDbDate(from), lte: toDbDate(to) };

  // Berurutan: di dalam transaksi semua query memakai satu koneksi.
  const movements = await tx.stockMovement.findMany({
    where: { warehouseId, date: range, type: { in: ["usage", "adjustment"] } },
    select: { itemId: true, type: true, quantity: true, needsReview: true, reviewedAt: true },
  });
  const sessions = await tx.countSession.groupBy({
    by: ["status"],
    where: { warehouseId, type: "daily", date: range },
    _count: { _all: true },
  });

  // Barang terdaftar yang aktif selalu tampil (pemakaian 0 juga informasi); barang nonaktif
  // hanya tampil bila punya mutasi di rentang ini.
  const movedIds = [...new Set(movements.map((row) => row.itemId))];
  const items = await tx.item.findMany({
    where: {
      OR: [
        { status: "active", warehouseItems: { some: { warehouseId } } },
        { id: { in: movedIds } },
      ],
    },
    select: { id: true, code: true, name: true, unit: true, category: { select: { name: true } } },
    orderBy: { code: "asc" },
  });

  const zero = new Prisma.Decimal(0);
  const totals = new Map<
    number,
    { usage: Prisma.Decimal; adjustment: Prisma.Decimal; review: number }
  >();
  for (const row of movements) {
    const total = totals.get(row.itemId) ?? { usage: zero, adjustment: zero, review: 0 };
    if (row.type === "usage") total.usage = total.usage.sub(row.quantity);
    else total.adjustment = total.adjustment.add(row.quantity);
    if (row.needsReview && !row.reviewedAt) total.review += 1;
    totals.set(row.itemId, total);
  }

  const countOf = (status: string) =>
    sessions.find((row) => row.status === status)?._count._all ?? 0;

  return {
    from,
    to,
    countDays: countOf("completed"),
    holidays: countOf("holiday"),
    rows: items.map((item): StockUsageRow => {
      const total = totals.get(item.id);
      return {
        itemId: item.id,
        code: item.code,
        name: item.name,
        category: item.category.name,
        unit: item.unit,
        usage: (total?.usage ?? zero).toString(),
        adjustment: (total?.adjustment ?? zero).toString(),
        needsReview: total?.review ?? 0,
      };
    }),
  };
}
