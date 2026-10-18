import "server-only";

import { Prisma } from "@/generated/prisma/client";
import type { Tx } from "@/server/db";
import type { StockPair } from "@/server/services/recalc";
import { fromDbDate, toDbDate, type DateKey } from "@/server/time";

// Mengunci pasangan gudang-barang sampai transaksi selesai, supaya dua perubahan bersamaan
// tidak sama-sama lolos pemeriksaan stok. Urutan kunci selalu sama untuk mencegah kebuntuan.
export async function lockPairs(tx: Tx, pairs: StockPair[]) {
  const sorted = [...pairs].sort((a, b) => a.warehouseId - b.warehouseId || a.itemId - b.itemId);
  for (const pair of sorted) {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(${pair.warehouseId}::int, ${pair.itemId}::int)`;
  }
}

// Saldo terendah sejak tanggal tertentu (termasuk semua mutasi yang sudah tercatat), beserta
// tanggal saat saldo itu terjadi. Dipakai untuk memastikan stok tidak pernah minus pada tanggal
// mana pun sesudah perubahan bertanggal mundur.
export async function lowestBalanceFrom(
  tx: Tx,
  warehouseId: number,
  itemId: number,
  fromDate: DateKey,
) {
  // Berurutan: di dalam transaksi semua query memakai satu koneksi.
  const opening = await tx.stockMovement.aggregate({
    where: { warehouseId, itemId, date: { lt: toDbDate(fromDate) } },
    _sum: { quantity: true },
  });
  const daily = await tx.stockMovement.groupBy({
    by: ["date"],
    where: { warehouseId, itemId, date: { gte: toDbDate(fromDate) } },
    _sum: { quantity: true },
    orderBy: { date: "asc" },
  });

  let balance = opening._sum.quantity ?? new Prisma.Decimal(0);
  let lowest = { balance, date: fromDate };
  for (const day of daily) {
    balance = balance.add(day._sum.quantity ?? 0);
    if (balance.lessThan(lowest.balance)) lowest = { balance, date: fromDbDate(day.date) };
  }
  return lowest;
}
